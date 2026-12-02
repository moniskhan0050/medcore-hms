import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { forbidden, notFound } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { Paginated, skipTake } from '../../common/pagination';
import { PdfService } from '../../common/pdf.service';
import { PgCryptoService } from '../../common/pgcrypto.service';
import { PrismaService } from '../../common/prisma.service';
import { QueueService } from '../../common/queue.service';
import { StorageService } from '../../common/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PatientsService } from '../users/patients.service';
import { ageFrom, prescriptionHtml } from './prescription-template';
import type { CreatePrescriptionDto, PrescriptionQueryDto } from './prescriptions.dto';

export const prescriptionInclude = {
  items: { include: { medicine: { select: { name: true, genericName: true, form: true } } } },
  medicalRecord: {
    select: {
      id: true,
      patientId: true,
      appointmentId: true,
      patient: { select: { id: true, userId: true, user: { select: { fullName: true } } } },
      doctor: { select: { userId: true, user: { select: { fullName: true } } } },
    },
  },
} satisfies Prisma.PrescriptionInclude;

@Injectable()
export class PrescriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly patients: PatientsService,
    private readonly notifications: NotificationsService,
    private readonly queue: QueueService,
    private readonly storage: StorageService,
    private readonly pdf: PdfService,
    private readonly crypto: PgCryptoService,
  ) {}

  async create(user: AuthContext, hospitalId: string, dto: CreatePrescriptionDto) {
    const record = await this.prisma.medicalRecord.findFirst({
      where: { id: dto.medicalRecordId, hospitalId },
      include: { doctor: { select: { userId: true } }, patient: { select: { userId: true } } },
    });
    if (!record) throw notFound('Medical record');
    if (record.doctor.userId !== user.id) throw forbidden('Only the treating doctor can prescribe on this record');
    const medicineIds = [...new Set(dto.items.map((i) => i.medicineId))];
    if ((await this.prisma.medicine.count({ where: { id: { in: medicineIds }, hospitalId } })) !== medicineIds.length) {
      throw notFound('Medicine');
    }
    const rx = await this.prisma.prescription.create({
      data: { hospitalId, medicalRecordId: record.id, items: { create: dto.items } },
      include: prescriptionInclude,
    });
    await this.queue.add('prescription-pdf', { prescriptionId: rx.id });
    await this.notifications.notify({
      userIds: [record.patient.userId],
      hospitalId,
      entityType: 'Prescription',
      entityId: rx.id,
      message: 'A new prescription is available in your portal',
    });
    return rx;
  }

  async list(user: AuthContext, hospitalId: string, q: PrescriptionQueryDto) {
    const where: Prisma.PrescriptionWhereInput = { hospitalId, ...(await this.scope(user)) };
    if (q.status) where.isDispensed = q.status === 'dispensed';
    if (q.patientId && user.role !== 'PATIENT') where.medicalRecord = { ...(where.medicalRecord as object), patientId: q.patientId };
    if (q.search) where.medicalRecord = { ...(where.medicalRecord as object), patient: { user: { fullName: { contains: q.search, mode: 'insensitive' } } } };
    const [rows, total] = await Promise.all([
      this.prisma.prescription.findMany({ where, include: prescriptionInclude, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.prescription.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  async get(user: AuthContext, hospitalId: string, id: string) {
    const rx = await this.prisma.prescription.findFirst({ where: { id, hospitalId, ...(await this.scope(user)) }, include: prescriptionInclude });
    if (!rx) throw notFound('Prescription');
    return rx;
  }

  /** Returns the stored PDF, generating it on demand if the background job has not run yet. */
  async pdfFor(user: AuthContext, hospitalId: string, id: string) {
    const rx = await this.get(user, hospitalId, id);
    const url = rx.pdfUrl ?? (await this.generatePdf(rx.id));
    const file = await this.storage.get(this.storage.keyFromUrl(url));
    return { ...file, filename: `prescription-${rx.id}.pdf` };
  }

  /** BullMQ job: render with Puppeteer, overlay the doctor's signature, store, and link it. */
  async generatePdf(prescriptionId: string): Promise<string> {
    const rx = await this.prisma.prescription.findUniqueOrThrow({
      where: { id: prescriptionId },
      include: {
        items: { include: { medicine: true } },
        medicalRecord: {
          include: {
            patient: { include: { user: { select: { fullName: true } } } },
            doctor: { include: { user: { select: { fullName: true } }, hospital: { include: { address: true } } } },
          },
        },
      },
    });
    const { patient, doctor } = rx.medicalRecord;
    const [diagnosis] = await this.crypto.decrypt([rx.medicalRecord.diagnosis]);
    let signatureDataUrl: string | null = null;
    if (doctor.signatureUrl) {
      const sig = await this.storage.get(this.storage.keyFromUrl(doctor.signatureUrl)).catch(() => null);
      if (sig) signatureDataUrl = `data:${sig.contentType};base64,${sig.body.toString('base64')}`;
    }
    const a = doctor.hospital.address;
    const html = prescriptionHtml({
      id: rx.id,
      createdAt: rx.createdAt,
      hospital: {
        name: doctor.hospital.name,
        phone: doctor.hospital.phone,
        email: doctor.hospital.email,
        address: a ? [a.line1, a.line2, a.city, a.state, a.postalCode].filter(Boolean).join(', ') : null,
      },
      doctor: { fullName: doctor.user.fullName, specialisation: doctor.specialisation, licenseNumber: doctor.licenseNumber, signatureDataUrl },
      patient: {
        fullName: patient.user.fullName,
        gender: patient.gender,
        age: ageFrom(patient.dateOfBirth),
        bloodGroup: patient.bloodGroup,
        allergies: Array.isArray(patient.allergies)
          ? (patient.allergies as { allergen?: string }[]).map((x) => x.allergen ?? '').filter(Boolean)
          : [],
      },
      icd10Code: rx.medicalRecord.icd10Code,
      diagnosis,
      items: rx.items.map((i) => ({
        medicine: i.medicine.name,
        genericName: i.medicine.genericName,
        form: i.medicine.form,
        dosage: i.dosage,
        frequency: i.frequency,
        durationDays: i.durationDays,
        instructions: i.instructions,
      })),
    });
    const buffer = await this.pdf.render(html);
    const pdfUrl = await this.storage.put(rx.hospitalId, 'prescriptions', { buffer, ext: '.pdf', contentType: 'application/pdf' });
    await this.prisma.prescription.update({ where: { id: rx.id }, data: { pdfUrl } });
    return pdfUrl;
  }

  private async scope(user: AuthContext): Promise<Prisma.PrescriptionWhereInput> {
    if (user.role === 'PATIENT') return { medicalRecord: { patientId: await this.patients.patientIdFor(user) } };
    if (user.role === 'DOCTOR') return { medicalRecord: { doctor: { userId: user.id } } };
    return {};
  }
}
