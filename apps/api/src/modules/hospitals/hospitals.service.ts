import { HttpStatus, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AppException, notFound } from '../../common/app-exception';
import { Paginated, PaginationQueryDto, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import { AuthService, hashPassword } from '../auth/auth.service';
import type { CreateDepartmentDto, CreateHospitalDto } from './hospitals.dto';

@Injectable()
export class HospitalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  listPublic() {
    return this.prisma.hospital.findMany({
      where: { isVerified: true },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });
  }

  async list(q: PaginationQueryDto) {
    const where = q.search ? { name: { contains: q.search, mode: 'insensitive' as const } } : {};
    const [rows, total] = await Promise.all([
      this.prisma.hospital.findMany({
        where,
        include: { address: true, _count: { select: { doctors: true, patients: true, users: true } } },
        orderBy: { createdAt: 'desc' },
        ...skipTake(q),
      }),
      this.prisma.hospital.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  /** SUPER_ADMIN onboarding: hospital + address + first HOSPITAL_ADMIN in one transaction. */
  async create(dto: CreateHospitalDto) {
    if (await this.prisma.user.findUnique({ where: { email: dto.admin.email } })) {
      throw new AppException('CONFLICT', 'Admin email is already registered', HttpStatus.CONFLICT);
    }
    const passwordHash = await hashPassword(dto.admin.password ?? randomBytes(24).toString('base64url'));
    const hospital = await this.prisma.$transaction(async (tx) => {
      const address = dto.address ? await tx.address.create({ data: dto.address }) : null;
      const h = await tx.hospital.create({
        data: { name: dto.name, slug: dto.slug, phone: dto.phone, email: dto.email, addressId: address?.id, isVerified: false },
      });
      const admin = await tx.user.create({
        data: {
          hospitalId: h.id,
          email: dto.admin.email,
          fullName: dto.admin.fullName,
          phone: dto.admin.phone,
          passwordHash,
          role: 'HOSPITAL_ADMIN',
          isEmailVerified: true,
        },
      });
      return { ...h, adminUserId: admin.id };
    });
    if (!dto.admin.password) await this.auth.sendResetLink(hospital.adminUserId, dto.admin.email, `Welcome to MedCore — ${dto.name}`);
    return hospital;
  }

  async setVerified(id: string, isVerified: boolean) {
    await this.ensureExists(id);
    return this.prisma.hospital.update({ where: { id }, data: { isVerified } });
  }

  async departments(hospitalId: string) {
    await this.ensureExists(hospitalId);
    return this.prisma.department.findMany({
      where: { hospitalId },
      include: { _count: { select: { doctors: true, rooms: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async createDepartment(hospitalId: string, dto: CreateDepartmentDto) {
    await this.ensureExists(hospitalId);
    return this.prisma.department.create({ data: { hospitalId, name: dto.name, description: dto.description } });
  }

  private async ensureExists(id: string) {
    if (!(await this.prisma.hospital.count({ where: { id } }))) throw notFound('Hospital');
  }
}
