import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AppException, forbidden, notFound } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { validateUpload } from '../../common/file-validation';
import { PgCryptoService } from '../../common/pgcrypto.service';
import { PrismaService } from '../../common/prisma.service';
import { StorageService } from '../../common/storage.service';
import { patientInclude, PatientsService } from '../users/patients.service';
import { computeBmi, ICD10_CODES } from './clinical';
import type { CreateMedicalRecordDto, CreateVaccinationDto } from './emr.dto';

const recordInclude = {
  doctor: { select: { specialisation: true, user: { select: { fullName: true } } } },
  prescriptions: { include: { items: { include: { medicine: { select: { name: true, genericName: true, form: true } } } } } },
  labOrders: { include: { items: { include: { labTest: true } } }, orderBy: { createdAt: 'desc' } },
} satisfies Prisma.MedicalRecordInclude;

type RecordRow = Prisma.MedicalRecordGetPayload<{ include: typeof recordInclude }>;

@Injectable()
export class EmrService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: PgCryptoService,
    private readonly storage: StorageService,
    private readonly patients: PatientsService,
  ) {}

  /** Append-only: one record per appointment, never updated (DB trigger enforces it too). */
  async create(user: AuthContext, hospitalId: string, dto: CreateMedicalRecordDto) {
    const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
    if (!doctor || doctor.hospitalId !== hospitalId) throw forbidden('Only the treating doctor can write this record');
    const appt = await this.prisma.appointment.findFirst({
      where: { id: dto.appointmentId, hospitalId, doctorId: doctor.id, deletedAt: null },
      include: { medicalRecord: { select: { id: true } } },
    });
    if (!appt) throw notFound('Appointment');
    if (appt.medicalRecord) throw new AppException('CONFLICT', 'A medical record already exists for this visit', HttpStatus.CONFLICT);
    if (!['IN_PROGRESS', 'COMPLETED'].includes(appt.status)) {
      throw new AppException('INVALID_STATUS_TRANSITION', 'Start the consultation (IN_PROGRESS) before writing the record', HttpStatus.CONFLICT);
    }
    const attachments = dto.attachments ?? [];
    for (const url of attachments) {
      const key = this.storage.keyFromUrl(url);
      if (!key.startsWith(`${hospitalId}/attachments/`)) throw forbidden('Attachment does not belong to this hospital');
    }
    const vitals = { ...dto.vitals, bmi: computeBmi(dto.vitals.heightCm, dto.vitals.weightKg) };

    const id = await this.prisma.$transaction(async (tx) => {
      const [diagnosis, treatmentPlan, differentialDiagnosis] = await this.crypto.encrypt<string | null>(
        [dto.diagnosis, dto.treatmentPlan, dto.differentialDiagnosis ?? null],
        tx,
      );
      const rec = await tx.medicalRecord.create({
        data: {
          hospitalId,
          appointmentId: appt.id,
          patientId: appt.patientId,
          doctorId: doctor.id,
          vitals: vitals as Prisma.InputJsonValue,
          chiefComplaint: dto.chiefComplaint,
          symptoms: dto.symptoms,
          icd10Code: dto.icd10Code,
          diagnosis: diagnosis!,
          treatmentPlan: treatmentPlan!,
          differentialDiagnosis,
          attachments,
        },
      });
      return rec.id;
    });
    return this.getRecord(hospitalId, id);
  }

  async getRecord(hospitalId: string, id: string) {
    const rec = await this.prisma.medicalRecord.findFirst({ where: { id, hospitalId }, include: recordInclude });
    if (!rec) throw notFound('Medical record');
    const [decrypted] = await this.decryptAll([rec]);
    return decrypted;
  }

  /** Full chart. Patients may only read their own; unapproved lab results are hidden from them. */
  async chart(user: AuthContext, hospitalId: string, patientId: string) {
    if (user.role === 'PATIENT' && (await this.patients.patientIdFor(user)) !== patientId) {
      throw forbidden('Patients can only access their own medical records');
    }
    const patient = await this.prisma.patient.findFirst({ where: { id: patientId, hospitalId, deletedAt: null }, include: patientInclude });
    if (!patient) throw notFound('Patient');
    const [vaccinations, records] = await Promise.all([
      this.prisma.vaccinationRecord.findMany({ where: { patientId }, orderBy: { administeredAt: 'desc' } }),
      this.prisma.medicalRecord.findMany({ where: { patientId, hospitalId }, include: recordInclude, orderBy: { createdAt: 'desc' } }),
    ]);
    const decrypted = await this.decryptAll(records);
    const visible =
      user.role === 'PATIENT' ? decrypted.map((r) => ({ ...r, labOrders: r.labOrders.filter((o) => o.status === 'APPROVED') })) : decrypted;
    return { patient, vaccinations, records: visible };
  }

  async uploadAttachment(hospitalId: string, file: Express.Multer.File | undefined) {
    const clean = await validateUpload(file, ['.pdf', '.png', '.jpg', '.jpeg', '.webp']);
    return { url: await this.storage.put(hospitalId, 'attachments', clean), size: clean.buffer.length, contentType: clean.contentType };
  }

  async addVaccination(hospitalId: string, dto: CreateVaccinationDto) {
    if (!(await this.prisma.patient.count({ where: { id: dto.patientId, hospitalId, deletedAt: null } }))) throw notFound('Patient');
    return this.prisma.vaccinationRecord.create({
      data: {
        patientId: dto.patientId,
        vaccineName: dto.vaccineName,
        batchNumber: dto.batchNumber,
        administeredAt: new Date(dto.administeredAt),
        nextDueDate: dto.nextDueDate ? new Date(dto.nextDueDate) : null,
      },
    });
  }

  searchIcd10(term = '') {
    const t = term.trim().toLowerCase();
    return ICD10_CODES.filter((c) => !t || c.code.toLowerCase().startsWith(t) || c.description.toLowerCase().includes(t)).slice(0, 20);
  }

  private async decryptAll(records: RecordRow[]) {
    const plain = await this.crypto.decrypt<string | null>(records.flatMap((r) => [r.diagnosis, r.treatmentPlan, r.differentialDiagnosis]));
    return records.map((r, i) => ({ ...r, diagnosis: plain[i * 3]!, treatmentPlan: plain[i * 3 + 1]!, differentialDiagnosis: plain[i * 3 + 2] }));
  }
}
