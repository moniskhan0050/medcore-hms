import { HttpStatus, Injectable } from '@nestjs/common';
import type { AppointmentStatus, Prisma, Role } from '@prisma/client';
import { AppException, forbidden, notFound } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { env } from '../../common/env';
import { Paginated, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import { QueueService } from '../../common/queue.service';
import { matchingSlot, zonedInfo, zonedToUtc, type AvailabilityWindow } from '../../common/time';
import { ACTIVE_APPOINTMENT_STATUSES, DoctorsService } from '../hospitals/doctors.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PatientsService } from '../users/patients.service';
import type { AppointmentQueryDto, CreateAppointmentDto } from './appointments.dto';

const DEFAULT_DURATION_MIN = 30;
const HOUR = 60 * 60 * 1000;

export const STATUS_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

const ROLE_STATUS_RIGHTS: Partial<Record<Role, AppointmentStatus[]>> = {
  DOCTOR: ['IN_PROGRESS', 'COMPLETED', 'NO_SHOW'],
  RECEPTIONIST: ['CONFIRMED', 'CANCELLED', 'NO_SHOW'],
  PATIENT: ['CANCELLED'],
};

export const appointmentInclude = {
  doctor: { select: { id: true, specialisation: true, userId: true, user: { select: { fullName: true } } } },
  patient: { select: { id: true, userId: true, user: { select: { fullName: true, phone: true } } } },
  department: { select: { id: true, name: true } },
  medicalRecord: { select: { id: true } },
  invoice: { select: { id: true, status: true } },
} satisfies Prisma.AppointmentInclude;

const fmt = (d: Date) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: env.hospitalTz, dateStyle: 'medium', timeStyle: 'short' }).format(d);

function durationOf(at: Date, windows: AvailabilityWindow[]) {
  return matchingSlot(at, windows, env.hospitalTz)?.durationMin ?? DEFAULT_DURATION_MIN;
}

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly doctors: DoctorsService,
    private readonly patients: PatientsService,
    private readonly notifications: NotificationsService,
    private readonly queue: QueueService,
  ) {}

  async create(user: AuthContext, hospitalId: string, dto: CreateAppointmentDto) {
    const isEmergency = !!dto.isEmergency;
    if (isEmergency && user.role !== 'RECEPTIONIST') throw forbidden('Emergency bookings are handled by the front desk');

    const doctor = await this.prisma.doctor.findFirst({
      where: { id: dto.doctorId, hospitalId, deletedAt: null },
      include: { availabilities: true, user: { select: { id: true, fullName: true } }, additionalDepartments: { select: { id: true } } },
    });
    if (!doctor) throw notFound('Doctor');
    const departmentId = dto.departmentId ?? doctor.departmentId;
    if (departmentId !== doctor.departmentId && !doctor.additionalDepartments.some((d) => d.id === departmentId)) {
      throw new AppException('VALIDATION_ERROR', 'The doctor does not work in that department');
    }

    const patientId = user.role === 'PATIENT' ? await this.patients.patientIdFor(user) : dto.patientId;
    if (!patientId) throw new AppException('VALIDATION_ERROR', 'patientId is required');
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, hospitalId, deletedAt: null },
      include: { user: { select: { id: true, fullName: true } } },
    });
    if (!patient) throw notFound('Patient');

    const start = new Date(dto.scheduledAt);
    let durationMin = DEFAULT_DURATION_MIN;
    if (!isEmergency) {
      if (start.getTime() <= Date.now()) throw new AppException('VALIDATION_ERROR', 'Cannot book an appointment in the past');
      const slot = matchingSlot(start, doctor.availabilities, env.hospitalTz);
      if (!slot) throw new AppException('OUTSIDE_AVAILABILITY', 'The selected time is not one of the doctor’s slots');
      durationMin = slot.durationMin;
    }
    const end = new Date(start.getTime() + durationMin * 60_000);

    const appointment = await this.prisma.$transaction(
      async (tx) => {
        // Row locks serialise concurrent bookings for the same doctor and the same patient.
        // Lock order (doctor → patient) is fixed, so two bookings can never deadlock.
        await tx.$queryRaw`SELECT id FROM "Doctor" WHERE id = ${doctor.id} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM "Patient" WHERE id = ${patient.id} FOR UPDATE`;

        if (!isEmergency) {
          const clash = await tx.appointment.findFirst({
            where: {
              doctorId: doctor.id,
              deletedAt: null,
              status: { in: ACTIVE_APPOINTMENT_STATUSES },
              scheduledAt: { gt: new Date(start.getTime() - durationMin * 60_000), lt: end },
            },
            select: { id: true },
          });
          if (clash) throw new AppException('SLOT_UNAVAILABLE', 'This slot has just been booked', HttpStatus.CONFLICT);

          const nearby = await tx.appointment.findMany({
            where: {
              patientId: patient.id,
              deletedAt: null,
              status: { in: ['PENDING', 'CONFIRMED', 'IN_PROGRESS'] },
              scheduledAt: { gt: new Date(start.getTime() - 4 * HOUR), lt: end },
            },
            include: { doctor: { select: { availabilities: true } } },
          });
          const overlaps = nearby.some(
            (a) => a.scheduledAt < end && a.scheduledAt.getTime() + durationOf(a.scheduledAt, a.doctor.availabilities) * 60_000 > start.getTime(),
          );
          if (overlaps) {
            throw new AppException('PATIENT_OVERLAP', 'The patient already has an appointment at this time', HttpStatus.CONFLICT);
          }
        }

        return tx.appointment.create({
          data: {
            hospitalId,
            doctorId: doctor.id,
            patientId: patient.id,
            departmentId,
            scheduledAt: start,
            status: 'CONFIRMED',
            isEmergency,
            notes: dto.notes,
          },
          include: appointmentInclude,
        });
      },
      { timeout: 15_000, maxWait: 15_000 },
    );

    await this.doctors.invalidateSlots(doctor.id, zonedInfo(start, env.hospitalTz).date);
    await this.afterBooking(appointment.id, hospitalId, start, isEmergency, doctor.user, patient.user);
    return appointment;
  }

  private async afterBooking(
    id: string,
    hospitalId: string,
    start: Date,
    isEmergency: boolean,
    doctor: { id: string; fullName: string },
    patient: { id: string; fullName: string },
  ) {
    const when = fmt(start);
    await this.notifications.notify({
      userIds: [patient.id],
      hospitalId,
      entityType: 'Appointment',
      entityId: id,
      message: `Appointment confirmed with Dr. ${doctor.fullName} on ${when}`,
      email: { subject: 'Appointment confirmed', lines: [`Your appointment with Dr. ${doctor.fullName} is confirmed for ${when}.`] },
      sms: true,
    });
    await this.notifications.notify({
      userIds: [doctor.id],
      hospitalId,
      entityType: 'Appointment',
      entityId: id,
      message: isEmergency ? `EMERGENCY: ${patient.fullName} needs to be seen now` : `New appointment: ${patient.fullName} on ${when}`,
      sms: isEmergency,
    });
    if (!isEmergency) {
      for (const [kind, before] of [['24h', 24 * HOUR], ['1h', HOUR]] as const) {
        const delayMs = start.getTime() - before - Date.now();
        if (delayMs > 0) await this.queue.add('appointment-reminder', { appointmentId: id, kind }, { delayMs, jobId: `reminder-${kind}-${id}` });
      }
    }
  }

  async list(user: AuthContext, hospitalId: string, q: AppointmentQueryDto) {
    const where: Prisma.AppointmentWhereInput = { hospitalId, deletedAt: null, ...(await this.scope(user)) };
    if (q.status) where.status = q.status;
    if (q.doctorId) where.doctorId = where.doctorId ?? q.doctorId;
    if (q.patientId) where.patientId = where.patientId ?? q.patientId;
    if (q.date) {
      const from = zonedToUtc(q.date, 0, env.hospitalTz);
      where.scheduledAt = { gte: from, lt: new Date(from.getTime() + 24 * HOUR) };
    } else if (q.when === 'upcoming') where.scheduledAt = { gte: new Date() };
    else if (q.when === 'past') where.scheduledAt = { lt: new Date() };
    if (q.search) where.patient = { user: { fullName: { contains: q.search, mode: 'insensitive' } } };

    const [rows, total] = await Promise.all([
      this.prisma.appointment.findMany({
        where,
        include: appointmentInclude,
        orderBy: { scheduledAt: q.date || q.when === 'upcoming' ? 'asc' : 'desc' },
        ...skipTake(q),
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  async get(user: AuthContext, hospitalId: string, id: string) {
    const appt = await this.prisma.appointment.findFirst({
      where: { id, hospitalId, deletedAt: null, ...(await this.scope(user)) },
      include: appointmentInclude,
    });
    if (!appt) throw notFound('Appointment');
    return appt;
  }

  async updateStatus(user: AuthContext, hospitalId: string, id: string, next: AppointmentStatus) {
    const appt = await this.get(user, hospitalId, id);
    if (!ROLE_STATUS_RIGHTS[user.role]?.includes(next)) throw forbidden(`Your role cannot set status ${next}`);
    if (!STATUS_TRANSITIONS[appt.status].includes(next)) {
      throw new AppException('INVALID_STATUS_TRANSITION', `Cannot move from ${appt.status} to ${next}`, HttpStatus.CONFLICT);
    }
    const updated = await this.prisma.appointment.update({ where: { id }, data: { status: next }, include: appointmentInclude });
    await this.doctors.invalidateSlots(appt.doctorId, zonedInfo(appt.scheduledAt, env.hospitalTz).date);
    if (next === 'CANCELLED') {
      await this.notifications.notify({
        userIds: [appt.patient.userId, appt.doctor.userId],
        hospitalId,
        entityType: 'Appointment',
        entityId: id,
        message: `Appointment on ${fmt(appt.scheduledAt)} was cancelled`,
        email: { subject: 'Appointment cancelled' },
      });
    }
    return updated;
  }

  /** BullMQ reminder job (24h / 1h before). Skips cancelled or completed visits. */
  async sendReminder(appointmentId: string, kind: '24h' | '1h') {
    const appt = await this.prisma.appointment.findUnique({ where: { id: appointmentId }, include: appointmentInclude });
    if (!appt || appt.deletedAt || !['PENDING', 'CONFIRMED'].includes(appt.status)) return;
    await this.notifications.notify({
      userIds: [appt.patient.userId],
      hospitalId: appt.hospitalId,
      entityType: 'Appointment',
      entityId: appt.id,
      message: `Reminder (${kind}): appointment with Dr. ${appt.doctor.user.fullName} at ${fmt(appt.scheduledAt)}`,
      email: { subject: `Appointment reminder — ${kind === '24h' ? 'tomorrow' : 'in 1 hour'}` },
      sms: true,
    });
  }

  /** Patients see only their own visits; doctors only the visits they conduct. */
  private async scope(user: AuthContext): Promise<Prisma.AppointmentWhereInput> {
    if (user.role === 'PATIENT') return { patientId: await this.patients.patientIdFor(user) };
    if (user.role === 'DOCTOR') return { doctor: { userId: user.id } };
    return {};
  }
}
