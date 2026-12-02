import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { AppException, forbidden, notFound } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { Paginated, PaginationQueryDto, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import { AuthService, hashPassword } from '../auth/auth.service';
import type { RegisterPatientDto, UpdatePatientDto } from './users.dto';

export const patientInclude = {
  user: { select: { fullName: true, email: true, phone: true } },
  address: true,
} satisfies Prisma.PatientInclude;

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  /** Front-desk registration; the patient receives a link to set their own portal password. */
  async register(hospitalId: string, dto: RegisterPatientDto) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new AppException('CONFLICT', 'A patient with this email already exists', HttpStatus.CONFLICT);
    }
    const passwordHash = await hashPassword(randomBytes(24).toString('base64url'));
    const patient = await this.prisma.$transaction(async (tx) => {
      const address = dto.address ? await tx.address.create({ data: dto.address }) : null;
      return tx.patient.create({
        data: {
          hospital: { connect: { id: hospitalId } },
          ...(address ? { address: { connect: { id: address.id } } } : {}),
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
          gender: dto.gender,
          bloodGroup: dto.bloodGroup,
          allergies: (dto.allergies ?? []) as unknown as Prisma.InputJsonValue,
          familyHistory: (dto.familyHistory ?? {}) as Prisma.InputJsonValue,
          user: {
            create: { hospitalId, email, fullName: dto.fullName, phone: dto.phone, passwordHash, role: 'PATIENT', isEmailVerified: true },
          },
        },
        include: patientInclude,
      });
    });
    await this.auth.sendResetLink(patient.userId, email, 'Welcome to the MedCore patient portal');
    return patient;
  }

  async list(hospitalId: string, q: PaginationQueryDto) {
    const where: Prisma.PatientWhereInput = {
      hospitalId,
      deletedAt: null,
      ...(q.search
        ? {
            user: {
              OR: [
                { fullName: { contains: q.search, mode: 'insensitive' } },
                { email: { contains: q.search, mode: 'insensitive' } },
                { phone: { contains: q.search } },
              ],
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.patient.findMany({ where, include: patientInclude, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.patient.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  /** Staff of the same hospital, or the patient themself. */
  async get(user: AuthContext, hospitalId: string, id: string) {
    const patient = await this.prisma.patient.findFirst({ where: { id, hospitalId, deletedAt: null }, include: patientInclude });
    if (!patient) throw notFound('Patient');
    if (user.role === 'PATIENT' && patient.userId !== user.id) throw forbidden('Patients can only access their own record');
    return patient;
  }

  async mine(user: AuthContext) {
    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id }, include: patientInclude });
    if (!patient) throw notFound('Patient profile');
    return patient;
  }

  async update(hospitalId: string, id: string, dto: UpdatePatientDto) {
    const patient = await this.prisma.patient.findFirst({ where: { id, hospitalId, deletedAt: null } });
    if (!patient) throw notFound('Patient');
    return this.prisma.patient.update({
      where: { id },
      data: {
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender,
        bloodGroup: dto.bloodGroup,
        allergies: dto.allergies as unknown as Prisma.InputJsonValue | undefined,
        familyHistory: dto.familyHistory as Prisma.InputJsonValue | undefined,
        ...(dto.phone ? { user: { update: { phone: dto.phone, isPhoneVerified: false } } } : {}),
      },
      include: patientInclude,
    });
  }

  /** Resolves the Patient row of a PATIENT user (used for own-record scoping). */
  async patientIdFor(user: AuthContext): Promise<string> {
    const p = await this.prisma.patient.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!p) throw notFound('Patient profile');
    return p.id;
  }
}
