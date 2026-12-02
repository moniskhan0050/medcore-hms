import { HttpStatus, Injectable } from '@nestjs/common';
import type { AppointmentStatus, Prisma } from '@prisma/client';
import type { SlotDto } from '@medcore/types';
import { randomBytes } from 'node:crypto';
import { AppException, forbidden, notFound } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { env } from '../../common/env';
import { validateUpload } from '../../common/file-validation';
import { Paginated, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import { RedisService } from '../../common/redis.service';
import { StorageService } from '../../common/storage.service';
import { slotsForDate, toMinutes, zonedToUtc } from '../../common/time';
import { AuthService, hashPassword } from '../auth/auth.service';
import type { CreateDoctorDto, DoctorQueryDto, SetAvailabilityDto, UpdateDoctorDto } from './hospitals.dto';

export const ACTIVE_APPOINTMENT_STATUSES: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'];
export const SLOT_CACHE_TTL_SEC = 60;
export const slotCacheKey = (doctorId: string, date: string) => `slots:${doctorId}:${date}`;

const doctorInclude = {
  user: { select: { fullName: true, email: true, phone: true } },
  department: { select: { id: true, name: true } },
  additionalDepartments: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
  availabilities: { select: { dayOfWeek: true, startTime: true, endTime: true, slotDurationMin: true }, orderBy: { dayOfWeek: 'asc' } },
} satisfies Prisma.DoctorInclude;

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
    private readonly auth: AuthService,
  ) {}

  async list(hospitalId: string | undefined, q: DoctorQueryDto) {
    const where: Prisma.DoctorWhereInput = {
      deletedAt: null,
      ...(hospitalId ? { hospitalId } : {}),
      ...(q.departmentId ? { OR: [{ departmentId: q.departmentId }, { additionalDepartments: { some: { id: q.departmentId } } }] } : {}),
      ...(q.specialisation ? { specialisation: { contains: q.specialisation, mode: 'insensitive' } } : {}),
      ...(q.search ? { user: { fullName: { contains: q.search, mode: 'insensitive' } } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.doctor.findMany({ where, include: doctorInclude, orderBy: { user: { fullName: 'asc' } }, ...skipTake(q) }),
      this.prisma.doctor.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  async get(hospitalId: string | undefined, id: string) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, deletedAt: null, ...(hospitalId ? { hospitalId } : {}) },
      include: doctorInclude,
    });
    if (!doctor) throw notFound('Doctor');
    return doctor;
  }

  async create(hospitalId: string, dto: CreateDoctorDto) {
    const dept = await this.prisma.department.findFirst({ where: { id: dto.departmentId, hospitalId } });
    if (!dept) throw notFound('Department');
    const additional = await this.ownDepartments(hospitalId, dto.additionalDepartmentIds, dto.departmentId);
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
      throw new AppException('CONFLICT', 'Email is already registered', HttpStatus.CONFLICT);
    }
    const passwordHash = await hashPassword(dto.password ?? randomBytes(24).toString('base64url'));
    const doctor = await this.prisma.doctor.create({
      data: {
        hospital: { connect: { id: hospitalId } },
        department: { connect: { id: dto.departmentId } },
        additionalDepartments: { connect: additional },
        specialisation: dto.specialisation,
        licenseNumber: dto.licenseNumber,
        consultationFee: dto.consultationFee,
        user: {
          create: {
            hospitalId,
            email: dto.email,
            fullName: dto.fullName,
            phone: dto.phone,
            passwordHash,
            role: 'DOCTOR',
            isEmailVerified: true,
          },
        },
      },
      include: doctorInclude,
    });
    if (!dto.password) await this.auth.sendResetLink(doctor.userId, dto.email, 'Your MedCore doctor account');
    return doctor;
  }

  async update(hospitalId: string, id: string, { additionalDepartmentIds, ...dto }: UpdateDoctorDto) {
    const current = await this.get(hospitalId, id);
    if (dto.departmentId && !(await this.prisma.department.count({ where: { id: dto.departmentId, hospitalId } }))) {
      throw notFound('Department');
    }
    const additional = additionalDepartmentIds && (await this.ownDepartments(hospitalId, additionalDepartmentIds, dto.departmentId ?? current.departmentId));
    return this.prisma.doctor.update({
      where: { id },
      data: { ...dto, ...(additional ? { additionalDepartments: { set: additional } } : {}) },
      include: doctorInclude,
    });
  }

  /** Tenant check for extra departments; the primary department is never duplicated as an extra. */
  private async ownDepartments(hospitalId: string, ids: string[] | undefined, primaryId: string) {
    const unique = [...new Set(ids ?? [])].filter((d) => d !== primaryId);
    if (unique.length && (await this.prisma.department.count({ where: { id: { in: unique }, hospitalId } })) !== unique.length) {
      throw notFound('Department');
    }
    return unique.map((d) => ({ id: d }));
  }

  /** Replaces the weekly schedule; doctors may only edit their own. */
  async setAvailability(hospitalId: string, user: AuthContext, doctorId: string, dto: SetAvailabilityDto) {
    const doctor = await this.get(hospitalId, doctorId);
    if (user.role === 'DOCTOR' && doctor.userId !== user.id) throw forbidden('Doctors can only edit their own schedule');
    for (const s of dto.slots) {
      if (toMinutes(s.startTime) + s.slotDurationMin > toMinutes(s.endTime)) {
        throw new AppException('VALIDATION_ERROR', `Window ${s.startTime}-${s.endTime} is shorter than one slot`);
      }
    }
    for (let day = 0; day < 7; day++) {
      const windows = dto.slots.filter((s) => s.dayOfWeek === day).sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
      for (let i = 1; i < windows.length; i++) {
        if (toMinutes(windows[i].startTime) < toMinutes(windows[i - 1].endTime)) {
          throw new AppException('VALIDATION_ERROR', `Overlapping availability windows on day ${day}`);
        }
      }
    }
    await this.prisma.$transaction([
      this.prisma.doctorAvailability.deleteMany({ where: { doctorId } }),
      this.prisma.doctorAvailability.createMany({ data: dto.slots.map((s) => ({ ...s, doctorId })) }),
    ]);
    await this.invalidateSlots(doctorId);
    return this.get(hospitalId, doctorId);
  }

  /** Bookable slots for a date, cached in Redis for 60 seconds. */
  async slots(hospitalId: string | undefined, doctorId: string, date: string): Promise<SlotDto[]> {
    const cached = await this.redis.getJson<SlotDto[]>(slotCacheKey(doctorId, date));
    if (cached) return cached;
    const doctor = await this.get(hospitalId, doctorId);
    const dayStart = zonedToUtc(date, 0, env.hospitalTz);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const booked = await this.prisma.appointment.findMany({
      where: { doctorId, deletedAt: null, status: { in: ACTIVE_APPOINTMENT_STATUSES }, scheduledAt: { gte: dayStart, lt: dayEnd } },
      select: { scheduledAt: true },
    });
    const taken = new Set(booked.map((b) => b.scheduledAt.getTime()));
    const now = Date.now();
    const result = slotsForDate(date, doctor.availabilities, env.hospitalTz).map((s) => ({
      start: s.start.toISOString(),
      end: s.end.toISOString(),
      available: s.start.getTime() > now && !taken.has(s.start.getTime()),
    }));
    await this.redis.setJson(slotCacheKey(doctorId, date), result, SLOT_CACHE_TTL_SEC);
    return result;
  }

  invalidateSlots(doctorId: string, date?: string) {
    return date ? this.redis.client.del(slotCacheKey(doctorId, date)).then(() => undefined) : this.redis.deletePattern(`slots:${doctorId}:*`);
  }

  async uploadSignature(user: AuthContext, file: Express.Multer.File | undefined) {
    const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
    if (!doctor) throw notFound('Doctor profile');
    const clean = await validateUpload(file, ['.png', '.jpg', '.jpeg', '.svg']);
    const signatureUrl = await this.storage.put(doctor.hospitalId, 'signatures', clean);
    return this.prisma.doctor.update({ where: { id: doctor.id }, data: { signatureUrl }, include: doctorInclude });
  }
}
