import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AppException, forbidden, notFound } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { validateUpload } from '../../common/file-validation';
import { Paginated, PaginationQueryDto, skipTake } from '../../common/pagination';
import { escapeHtml as e, PdfService } from '../../common/pdf.service';
import { PrismaService } from '../../common/prisma.service';
import { StorageService } from '../../common/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PatientsService } from '../users/patients.service';
import type { CreateLabOrderDto, CreateLabTestDto, LabOrderQueryDto, LabResultsDto } from './lab.dto';
import { isAbnormal } from './reference-range';

const orderInclude = {
  items: { include: { labTest: true } },
  medicalRecord: {
    select: {
      id: true,
      patientId: true,
      patient: { select: { id: true, userId: true, gender: true, user: { select: { fullName: true } } } },
      doctor: { select: { userId: true, user: { select: { fullName: true } } } },
    },
  },
} satisfies Prisma.LabOrderInclude;

@Injectable()
export class LabService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly patients: PatientsService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly pdf: PdfService,
  ) {}

  async listTests(hospitalId: string, q: PaginationQueryDto) {
    const where: Prisma.LabTestWhereInput = { hospitalId, ...(q.search ? { name: { contains: q.search, mode: 'insensitive' } } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.labTest.findMany({ where, orderBy: { name: 'asc' }, ...skipTake(q) }),
      this.prisma.labTest.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  createTest(hospitalId: string, dto: CreateLabTestDto) {
    return this.prisma.labTest.create({ data: { ...dto, hospitalId } });
  }

  async createOrder(user: AuthContext, hospitalId: string, dto: CreateLabOrderDto) {
    const record = await this.prisma.medicalRecord.findFirst({
      where: { id: dto.medicalRecordId, hospitalId },
      include: { doctor: { select: { userId: true } } },
    });
    if (!record) throw notFound('Medical record');
    if (record.doctor.userId !== user.id) throw forbidden('Only the treating doctor can order tests on this record');
    const testIds = [...new Set(dto.labTestIds)];
    if ((await this.prisma.labTest.count({ where: { id: { in: testIds }, hospitalId } })) !== testIds.length) throw notFound('Lab test');
    const order = await this.prisma.labOrder.create({
      data: { hospitalId, medicalRecordId: record.id, items: { create: testIds.map((labTestId) => ({ labTestId })) } },
      include: orderInclude,
    });
    await this.notifications.notify({
      userIds: await this.notifications.usersWithRoles(hospitalId, ['LAB_TECHNICIAN']),
      hospitalId,
      entityType: 'LabOrder',
      entityId: order.id,
      message: `New lab order for ${order.medicalRecord.patient.user.fullName} (${testIds.length} test${testIds.length > 1 ? 's' : ''})`,
    });
    return order;
  }

  async list(user: AuthContext, hospitalId: string, q: LabOrderQueryDto) {
    const where: Prisma.LabOrderWhereInput = { hospitalId, ...(await this.scope(user)) };
    if (q.status && user.role !== 'PATIENT') where.status = q.status;
    if (q.patientId && user.role !== 'PATIENT') where.medicalRecord = { ...(where.medicalRecord as object), patientId: q.patientId };
    const [rows, total] = await Promise.all([
      this.prisma.labOrder.findMany({ where, include: orderInclude, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.labOrder.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  async get(user: AuthContext, hospitalId: string, id: string) {
    const order = await this.prisma.labOrder.findFirst({ where: { id, hospitalId, ...(await this.scope(user)) }, include: orderInclude });
    if (!order) throw notFound('Lab order');
    return order;
  }

  async updateStatus(user: AuthContext, hospitalId: string, id: string, status: 'SAMPLE_COLLECTED' | 'PROCESSING') {
    if (user.role === 'RECEPTIONIST' && status !== 'SAMPLE_COLLECTED') throw forbidden('Reception can only record sample collection');
    const order = await this.get(user, hospitalId, id);
    const allowed = status === 'SAMPLE_COLLECTED' ? ['ORDERED'] : ['SAMPLE_COLLECTED'];
    if (!allowed.includes(order.status)) {
      throw new AppException('INVALID_STATUS_TRANSITION', `Cannot move lab order from ${order.status} to ${status}`, HttpStatus.CONFLICT);
    }
    return this.prisma.labOrder.update({ where: { id }, data: { status }, include: orderInclude });
  }

  /** Records values and auto-flags each one against the patient's sex-specific reference range. */
  async enterResults(user: AuthContext, hospitalId: string, id: string, dto: LabResultsDto) {
    const order = await this.get(user, hospitalId, id);
    if (!['SAMPLE_COLLECTED', 'PROCESSING'].includes(order.status)) {
      throw new AppException('INVALID_STATUS_TRANSITION', 'Collect the sample before entering results', HttpStatus.CONFLICT);
    }
    const gender = order.medicalRecord.patient.gender;
    const byId = new Map(order.items.map((i) => [i.id, i]));
    for (const r of dto.results) if (!byId.has(r.labTestItemId)) throw notFound(`Lab item ${r.labTestItemId}`);
    await this.prisma.$transaction([
      ...dto.results.map((r) =>
        this.prisma.labTestItem.update({
          where: { id: r.labTestItemId },
          data: { resultValue: r.resultValue, isAbnormal: isAbnormal(r.resultValue, byId.get(r.labTestItemId)!.labTest, gender) },
        }),
      ),
      this.prisma.labOrder.update({ where: { id }, data: { status: 'PROCESSING', resultedByUserId: user.id, approvedByUserId: null } }),
    ]);
    return this.get(user, hospitalId, id);
  }

  /**
   * Senior sign-off: a different lab technician (or the hospital admin) must approve.
   * Only then does the report become visible to the patient.
   */
  async approve(user: AuthContext, hospitalId: string, id: string) {
    const order = await this.get(user, hospitalId, id);
    if (order.status !== 'PROCESSING') throw new AppException('INVALID_STATUS_TRANSITION', 'Only processed orders can be approved', HttpStatus.CONFLICT);
    if (order.items.some((i) => i.resultValue === null)) throw new AppException('VALIDATION_ERROR', 'All tests need a result before approval');
    if (user.role !== 'HOSPITAL_ADMIN' && order.resultedByUserId === user.id) {
      throw forbidden('Senior approval must come from a different technician than the one who entered results');
    }
    const reportPdfUrl = order.reportPdfUrl ?? (await this.renderReport(hospitalId, order));
    const approved = await this.prisma.labOrder.update({
      where: { id },
      data: { status: 'APPROVED', approvedByUserId: user.id, reportPdfUrl },
      include: orderInclude,
    });
    const abnormal = approved.items.filter((i) => i.isAbnormal).length;
    await this.notifications.notify({
      userIds: [approved.medicalRecord.doctor.userId],
      hospitalId,
      entityType: 'LabOrder',
      entityId: id,
      message: `Lab results approved for ${approved.medicalRecord.patient.user.fullName}${abnormal ? ` — ${abnormal} abnormal value(s)` : ''}`,
      sms: abnormal > 0,
    });
    await this.notifications.notify({
      userIds: [approved.medicalRecord.patient.userId],
      hospitalId,
      entityType: 'LabOrder',
      entityId: id,
      message: 'Your lab report is ready in the patient portal',
      email: { subject: 'Your lab report is ready' },
    });
    return approved;
  }

  async uploadReport(user: AuthContext, hospitalId: string, id: string, file: Express.Multer.File | undefined) {
    await this.get(user, hospitalId, id);
    const clean = await validateUpload(file, ['.pdf']);
    const reportPdfUrl = await this.storage.put(hospitalId, 'lab-reports', clean);
    return this.prisma.labOrder.update({ where: { id }, data: { reportPdfUrl }, include: orderInclude });
  }

  async reportFile(user: AuthContext, hospitalId: string, id: string) {
    const order = await this.get(user, hospitalId, id);
    let url = order.reportPdfUrl;
    // Approved orders whose PDF was never rendered (imported/seeded data, a failed render) get it on first download.
    if (!url && order.status === 'APPROVED') {
      url = await this.renderReport(hospitalId, order);
      await this.prisma.labOrder.update({ where: { id }, data: { reportPdfUrl: url } });
    }
    if (!url) throw notFound('Lab report');
    return this.storage.get(this.storage.keyFromUrl(url));
  }

  private async renderReport(hospitalId: string, order: Prisma.LabOrderGetPayload<{ include: typeof orderInclude }>) {
    const hospital = await this.prisma.hospital.findUniqueOrThrow({ where: { id: hospitalId } });
    const gender = order.medicalRecord.patient.gender;
    const rows = order.items
      .map((i) => {
        const range = gender === 'FEMALE' ? i.labTest.referenceRangeFemale : i.labTest.referenceRangeMale;
        return `<tr${i.isAbnormal ? ' style="color:#b91c1c;font-weight:bold"' : ''}><td>${e(i.labTest.name)}</td><td>${e(i.resultValue)}</td><td>${e(i.labTest.unit)}</td><td>${e(range)}</td><td>${i.isAbnormal ? 'ABNORMAL' : 'Normal'}</td></tr>`;
      })
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial;font-size:12px;color:#0f172a}
h1{color:#0f766e;margin:0}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #cbd5e1;padding:6px;text-align:left}th{background:#f1f5f9}</style></head>
<body><h1>${e(hospital.name)} — Laboratory Report</h1><p>Patient: <strong>${e(order.medicalRecord.patient.user.fullName)}</strong> · Sex: ${e(gender ?? '—')}<br>
Ordered by: Dr. ${e(order.medicalRecord.doctor.user.fullName)} · Order: ${e(order.id)} · Date: ${e(order.createdAt.toISOString().slice(0, 10))}</p>
<table><thead><tr><th>Test</th><th>Result</th><th>Unit</th><th>Reference range</th><th>Flag</th></tr></thead><tbody>${rows}</tbody></table>
<p style="margin-top:30px;color:#64748b">Results verified and approved by a senior laboratory technician.</p></body></html>`;
    const buffer = await this.pdf.render(html);
    return this.storage.put(hospitalId, 'lab-reports', { buffer, ext: '.pdf', contentType: 'application/pdf' });
  }

  /** Doctors: own patients' orders · patients: own APPROVED orders only · lab/admin: whole hospital. */
  private async scope(user: AuthContext): Promise<Prisma.LabOrderWhereInput> {
    if (user.role === 'PATIENT') return { status: 'APPROVED', medicalRecord: { patientId: await this.patients.patientIdFor(user) } };
    if (user.role === 'DOCTOR') return { medicalRecord: { doctor: { userId: user.id } } };
    // Reception only receives new orders; results stay with clinical and lab staff.
    if (user.role === 'RECEPTIONIST') return { status: 'ORDERED' };
    return {};
  }
}
