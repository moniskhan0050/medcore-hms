import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { QueueService } from '../../common/queue.service';
import { NotificationsGateway } from './notifications.gateway';
import { emailTemplate } from './transports';

export interface NotifyInput {
  userIds: string[];
  hospitalId: string | null;
  entityType: 'Appointment' | 'LabOrder' | 'Invoice' | 'MedicineBatch' | 'Prescription' | 'InsuranceClaim';
  entityId: string;
  message: string;
  /** Also fan out by email (via BullMQ → Resend). */
  email?: { subject: string; lines?: string[]; cta?: { label: string; url: string } };
  /** Also fan out by SMS (via BullMQ → Twilio) to users with a phone number. */
  sms?: boolean;
}

/** Event-bus style fan-out: in-app row + Socket.IO push + queued email/SMS. */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly gateway: NotificationsGateway,
  ) {}

  async notify(input: NotifyInput) {
    const userIds = [...new Set(input.userIds)].filter(Boolean);
    if (!userIds.length) return;
    await this.prisma.notification.createMany({
      data: userIds.map((userId) => ({
        userId,
        hospitalId: input.hospitalId,
        entityType: input.entityType,
        entityId: input.entityId,
        message: input.message,
      })),
    });
    this.gateway.emitToUsers(userIds, 'notification', {
      entityType: input.entityType,
      entityId: input.entityId,
      message: input.message,
      createdAt: new Date().toISOString(),
    });

    if (!input.email && !input.sms) return;
    const users = await this.prisma.user.findMany({ where: { id: { in: userIds }, deletedAt: null }, select: { email: true, phone: true } });
    for (const u of users) {
      if (input.email) {
        const html = emailTemplate(input.email.subject, input.email.lines ?? [input.message], input.email.cta);
        await this.queue.add('email', { to: u.email, subject: input.email.subject, html });
      }
      if (input.sms && u.phone) await this.queue.add('sms', { to: u.phone, body: `MedCore: ${input.message}` });
    }
  }

  async usersWithRoles(hospitalId: string, roles: ('HOSPITAL_ADMIN' | 'PHARMACIST' | 'LAB_TECHNICIAN' | 'ACCOUNTANT')[]) {
    const users = await this.prisma.user.findMany({ where: { hospitalId, role: { in: roles }, deletedAt: null }, select: { id: true } });
    return users.map((u) => u.id);
  }
}
