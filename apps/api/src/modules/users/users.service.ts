import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { AppException, forbidden, notFound } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { Paginated, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import { RedisService } from '../../common/redis.service';
import { AuthService, hashPassword } from '../auth/auth.service';
import type { CreateStaffDto, UpdateProfileDto, UserQueryDto } from './users.dto';

export const safeUserSelect = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  hospitalId: true,
  isEmailVerified: true,
  isPhoneVerified: true,
  createdAt: true,
  deletedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly auth: AuthService,
  ) {}

  /** SA: anyone · HA: anyone in own hospital · everyone else: only themselves. */
  async get(requester: AuthContext, id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: safeUserSelect });
    if (!user) throw notFound('User');
    if (requester.role === 'SUPER_ADMIN') return user;
    if (requester.role === 'HOSPITAL_ADMIN' && user.hospitalId === requester.hospitalId) return user;
    if (requester.id === id) return user;
    throw forbidden('You can only view your own profile');
  }

  async list(hospitalId: string | undefined, q: UserQueryDto) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      role: q.role ? q.role : { notIn: ['PATIENT'] },
      ...(hospitalId ? { hospitalId } : {}),
      ...(q.search
        ? { OR: [{ fullName: { contains: q.search, mode: 'insensitive' } }, { email: { contains: q.search, mode: 'insensitive' } }] }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({ where, select: safeUserSelect, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.user.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  async createStaff(requester: AuthContext, tenantId: string | undefined, dto: CreateStaffDto) {
    if (dto.role === 'HOSPITAL_ADMIN' && requester.role !== 'SUPER_ADMIN') throw forbidden('Only SUPER_ADMIN can create hospital admins');
    if (!tenantId) throw new AppException('VALIDATION_ERROR', 'hospitalId is required');
    if (!(await this.prisma.hospital.count({ where: { id: tenantId } }))) throw notFound('Hospital');
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
      throw new AppException('CONFLICT', 'Email is already registered', HttpStatus.CONFLICT);
    }
    const user = await this.prisma.user.create({
      data: {
        hospitalId: tenantId,
        email: dto.email,
        fullName: dto.fullName,
        phone: dto.phone,
        role: dto.role,
        isEmailVerified: true,
        passwordHash: await hashPassword(dto.password ?? randomBytes(24).toString('base64url')),
      },
      select: safeUserSelect,
    });
    if (!dto.password) await this.auth.sendResetLink(user.id, user.email, 'Your MedCore staff account');
    return user;
  }

  updateProfile(userId: string, dto: UpdateProfileDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { ...dto, ...(dto.phone ? { isPhoneVerified: false } : {}) },
      select: safeUserSelect,
    });
  }

  /** Soft delete + immediate session revocation. */
  async deactivate(requester: AuthContext, tenantId: string | undefined, id: string) {
    if (id === requester.id) throw forbidden('You cannot deactivate your own account');
    const user = await this.prisma.user.findFirst({ where: { id, ...(tenantId ? { hospitalId: tenantId } : {}) } });
    if (!user) throw notFound('User');
    if (user.role === 'SUPER_ADMIN') throw forbidden();
    const updated = await this.prisma.user.update({ where: { id }, data: { deletedAt: new Date() }, select: safeUserSelect });
    await this.redis.deletePattern(`rt:${id}:*`);
    return updated;
  }
}
