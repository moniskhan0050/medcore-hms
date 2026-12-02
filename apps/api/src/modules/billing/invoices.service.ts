import { HttpStatus, Injectable } from '@nestjs/common';
import type { PaymentProvider, Prisma } from '@prisma/client';
import { AppException, notFound } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { Paginated, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PatientsService } from '../users/patients.service';
import type { CreateInvoiceDto, InvoiceQueryDto } from './billing.dto';
import { buildLines, sumLines, type LineInput } from './invoice-lines';

export const invoiceInclude = {
  items: true,
  patient: { select: { id: true, userId: true, user: { select: { fullName: true, email: true } } } },
  insuranceClaim: true,
  appointment: { select: { id: true, scheduledAt: true, doctor: { select: { user: { select: { fullName: true } } } } } },
} satisfies Prisma.InvoiceInclude;

type BillableVisit = Prisma.AppointmentGetPayload<{
  include: {
    doctor: { include: { user: { select: { fullName: true } } } };
    medicalRecord: { include: { labOrders: { include: { items: { include: { labTest: true } } } }; prescriptions: true } };
  };
}>;

/** Consultation + every ordered lab test + every dispensed prescription of the visit. */
function serviceLines(appt: BillableVisit): LineInput[] {
  const inputs: LineInput[] = [
    { department: 'CONSULTATION', description: `Consultation — Dr. ${appt.doctor.user.fullName}`, quantity: 1, unitPrice: appt.doctor.consultationFee },
  ];
  for (const order of appt.medicalRecord?.labOrders ?? []) {
    for (const item of order.items) inputs.push({ department: 'LAB', description: `Lab — ${item.labTest.name}`, quantity: 1, unitPrice: item.labTest.price });
  }
  for (const rx of appt.medicalRecord?.prescriptions ?? []) {
    if (rx.dispensedAmount) {
      inputs.push({ department: 'PHARMACY', description: `Pharmacy — Rx ${rx.id.slice(-6).toUpperCase()}`, quantity: 1, unitPrice: rx.dispensedAmount });
    }
  }
  return inputs;
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly patients: PatientsService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Opens the visit's single DRAFT invoice with the services rendered so far
   * (Consultation + Lab + dispensed Pharmacy, plus an optional Room stay).
   */
  async create(hospitalId: string, dto: CreateInvoiceDto) {
    const appt = await this.visit(hospitalId, dto.appointmentId);
    if (appt.invoice) throw new AppException('INVOICE_EXISTS', 'An invoice already exists for this visit', HttpStatus.CONFLICT);
    if (!['IN_PROGRESS', 'COMPLETED'].includes(appt.status)) {
      throw new AppException('INVALID_STATUS_TRANSITION', 'Only seen (in-progress/completed) visits can be billed', HttpStatus.CONFLICT);
    }
    const inputs = serviceLines(appt);
    if (dto.roomId) {
      const room = await this.prisma.room.findFirst({ where: { id: dto.roomId, hospitalId } });
      if (!room) throw notFound('Room');
      inputs.push({ department: 'ROOM', description: `Room ${room.roomNumber} (${room.type})`, quantity: dto.roomDays ?? 1, unitPrice: room.dailyRate });
    }
    const lines = buildLines(inputs);
    return this.prisma.invoice.create({
      data: { hospitalId, appointmentId: appt.id, patientId: appt.patientId, totalAmount: sumLines(lines), status: 'DRAFT', items: { create: lines } },
      include: invoiceInclude,
    });
  }

  /**
   * Finalises a draft: re-aggregates everything rendered since it was opened (lab tests ordered,
   * prescriptions dispensed later), keeps its room charge, issues it and shares it with the patient.
   */
  async finalize(hospitalId: string, id: string) {
    const draft = await this.prisma.invoice.findFirst({ where: { id, hospitalId }, include: { items: { where: { department: 'ROOM' } } } });
    if (!draft) throw notFound('Invoice');
    if (draft.status !== 'DRAFT') throw new AppException('INVALID_STATUS_TRANSITION', `Invoice is already ${draft.status}`, HttpStatus.CONFLICT);
    const appt = await this.visit(hospitalId, draft.appointmentId);
    const room = draft.items.map(({ department, description, quantity, unitPrice }) => ({ department, description, quantity, unitPrice }));
    const lines = buildLines([...serviceLines(appt), ...room]);

    const issued = await this.prisma.$transaction(async (tx) => {
      // Conditional update: a concurrent finalise loses instead of duplicating lines.
      const { count } = await tx.invoice.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'ISSUED', totalAmount: sumLines(lines) } });
      if (!count) throw new AppException('INVALID_STATUS_TRANSITION', 'Invoice was finalised concurrently', HttpStatus.CONFLICT);
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await tx.invoiceItem.createMany({ data: lines.map((l) => ({ ...l, invoiceId: id })) });
      return tx.invoice.findUniqueOrThrow({ where: { id }, include: invoiceInclude });
    });
    await this.notifications.notify({
      userIds: [issued.patient.userId],
      hospitalId,
      entityType: 'Invoice',
      entityId: issued.id,
      message: `Invoice generated: ₹${issued.totalAmount.toFixed(2)} for your visit. Pay online in the patient portal.`,
      email: {
        subject: 'Your invoice is ready',
        lines: [...issued.items.map((i) => `${i.description}: ₹${i.lineTotal.toFixed(2)}`), `Total: ₹${issued.totalAmount.toFixed(2)}`],
      },
    });
    return issued;
  }

  private async visit(hospitalId: string, appointmentId: string) {
    const appt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, hospitalId, deletedAt: null },
      include: {
        invoice: { select: { id: true } },
        doctor: { include: { user: { select: { fullName: true } } } },
        medicalRecord: {
          include: {
            labOrders: { include: { items: { include: { labTest: true } } } },
            prescriptions: { where: { isDispensed: true } },
          },
        },
      },
    });
    if (!appt) throw notFound('Appointment');
    return appt;
  }

  async list(user: AuthContext, hospitalId: string, q: InvoiceQueryDto) {
    // Scope goes in AND so a ?status filter can narrow it but never widen it (patients never see drafts).
    const where: Prisma.InvoiceWhereInput = { hospitalId, AND: [await this.scope(user)] };
    if (q.status) where.status = q.status;
    if (q.patientId && user.role !== 'PATIENT') where.patientId = q.patientId;
    if (q.search) where.patient = { user: { fullName: { contains: q.search, mode: 'insensitive' } } };
    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({ where, include: invoiceInclude, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.invoice.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  async get(user: AuthContext, hospitalId: string, id: string) {
    const inv = await this.prisma.invoice.findFirst({ where: { id, hospitalId, ...(await this.scope(user)) }, include: invoiceInclude });
    if (!inv) throw notFound('Invoice');
    return inv;
  }

  async payCash(user: AuthContext, hospitalId: string, id: string) {
    const inv = await this.get(user, hospitalId, id);
    return this.markPaid(inv.id, 'CASH', `cash-${Date.now()}`);
  }

  /** Idempotent: a second success event for an already-paid invoice is a no-op. */
  async markPaid(invoiceId: string, provider: PaymentProvider, externalPaymentId: string) {
    const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId }, include: invoiceInclude });
    if (!inv) throw notFound('Invoice');
    if (inv.status === 'PAID') return inv;
    if (!['ISSUED', 'FAILED'].includes(inv.status)) {
      throw new AppException('INVALID_STATUS_TRANSITION', `Invoice in status ${inv.status} cannot be paid`, HttpStatus.CONFLICT);
    }
    const paid = await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: { status: 'PAID', paymentProvider: provider, externalPaymentId, paidAt: new Date() },
      include: invoiceInclude,
    });
    await this.notifications.notify({
      userIds: [paid.patient.userId],
      hospitalId: paid.hospitalId,
      entityType: 'Invoice',
      entityId: paid.id,
      message: `Payment received: ₹${paid.totalAmount.toFixed(2)} (${provider}). Thank you!`,
      email: { subject: 'Payment receipt', lines: [`We received ₹${paid.totalAmount.toFixed(2)} for invoice ${paid.id}.`, `Method: ${provider}`] },
      sms: true,
    });
    return paid;
  }

  async markFailed(invoiceId: string, provider: PaymentProvider, externalPaymentId: string) {
    const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!inv || inv.status === 'PAID') return inv;
    return this.prisma.invoice.update({ where: { id: invoiceId }, data: { status: 'FAILED', paymentProvider: provider, externalPaymentId } });
  }

  /** Patients see only their own invoices, and only once a draft has been finalised and shared. */
  private async scope(user: AuthContext): Promise<Prisma.InvoiceWhereInput> {
    return user.role === 'PATIENT' ? { patientId: await this.patients.patientIdFor(user), status: { not: 'DRAFT' } } : {};
  }
}
