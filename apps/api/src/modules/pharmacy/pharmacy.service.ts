import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppException, notFound } from '../../common/app-exception';
import { Paginated, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import { RedisService } from '../../common/redis.service';
import { NotificationsService } from '../notifications/notifications.service';
import { allocateFifo, unitsNeeded } from './fifo';
import type { CreateBatchDto, CreateMedicineDto, CreateSupplierDto, MedicineQueryDto } from './pharmacy.dto';

const DAY = 24 * 60 * 60 * 1000;
const STOCK_CACHE_TTL_SEC = 60;
const stockCacheKey = (hospitalId: string) => `stock:${hospitalId}`;

@Injectable()
export class PharmacyService {
  private readonly logger = new Logger('Pharmacy');

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly redis: RedisService,
  ) {}

  /**
   * medicineId → non-expired units in stock. Read on every inventory view but written only by
   * stock-in and dispense, so it is cached for 60 s and dropped whenever either happens.
   */
  async stockLevels(hospitalId: string): Promise<Record<string, number>> {
    const cached = await this.redis.getJson<Record<string, number>>(stockCacheKey(hospitalId));
    if (cached) return cached;
    const rows = await this.prisma.medicineBatch.groupBy({
      by: ['medicineId'],
      where: { medicine: { hospitalId }, quantity: { gt: 0 }, expiryDate: { gt: new Date() } },
      _sum: { quantity: true },
    });
    const levels = Object.fromEntries(rows.map((r) => [r.medicineId, r._sum.quantity ?? 0]));
    await this.redis.setJson(stockCacheKey(hospitalId), levels, STOCK_CACHE_TTL_SEC);
    return levels;
  }

  /** Medicines with live stock = sum of non-expired batch quantities. */
  async listMedicines(hospitalId: string, q: MedicineQueryDto) {
    const where: Prisma.MedicineWhereInput = {
      hospitalId,
      ...(q.search
        ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { genericName: { contains: q.search, mode: 'insensitive' } }] }
        : {}),
    };
    const [all, levels] = await Promise.all([
      this.prisma.medicine.findMany({
        where,
        include: {
          batches: { where: { quantity: { gt: 0 } }, orderBy: { expiryDate: 'asc' }, include: { supplier: { select: { name: true } } } },
        },
        orderBy: { name: 'asc' },
      }),
      this.stockLevels(hospitalId),
    ]);
    const withStock = all.map((m) => ({ ...m, stock: levels[m.id] ?? 0 }));
    const filtered = q.lowStock ? withStock.filter((m) => m.stock < m.reorderLevel) : withStock;
    const { skip, take } = skipTake(q);
    return Paginated.of(filtered.slice(skip, skip + take), filtered.length, q);
  }

  async getMedicine(hospitalId: string, id: string) {
    const m = await this.prisma.medicine.findFirst({ where: { id, hospitalId }, include: { batches: { orderBy: { mfgDate: 'asc' } } } });
    if (!m) throw notFound('Medicine');
    const now = new Date();
    return { ...m, stock: m.batches.filter((b) => b.expiryDate > now).reduce((s, b) => s + b.quantity, 0) };
  }

  createMedicine(hospitalId: string, dto: CreateMedicineDto) {
    return this.prisma.medicine.create({ data: { ...dto, hospitalId } });
  }

  async addBatch(hospitalId: string, medicineId: string, dto: CreateBatchDto) {
    await this.getMedicine(hospitalId, medicineId);
    const mfgDate = new Date(dto.mfgDate);
    const expiryDate = new Date(dto.expiryDate);
    if (expiryDate <= mfgDate) throw new AppException('VALIDATION_ERROR', 'Expiry date must be after manufacture date');
    // Tenant boundary: a batch may only name a supplier of the same hospital.
    if (dto.supplierId && !(await this.prisma.supplier.findFirst({ where: { id: dto.supplierId, hospitalId }, select: { id: true } }))) {
      throw notFound('Supplier');
    }
    const batch = await this.prisma.medicineBatch.create({ data: { ...dto, medicineId, mfgDate, expiryDate } });
    await this.redis.client.del(stockCacheKey(hospitalId));
    return batch;
  }

  listSuppliers(hospitalId: string) {
    return this.prisma.supplier.findMany({
      where: { hospitalId },
      include: { address: true, _count: { select: { batches: true } } },
      orderBy: { name: 'asc' },
    });
  }

  /** Supplier and its address in one transaction (Address is the model shared with Hospital and Patient). */
  createSupplier(hospitalId: string, { address, ...dto }: CreateSupplierDto) {
    return this.prisma.$transaction(async (tx) => {
      const addr = address ? await tx.address.create({ data: address }) : null;
      return tx.supplier.create({ data: { ...dto, hospitalId, addressId: addr?.id }, include: { address: true } });
    });
  }

  async expiring(hospitalId: string | undefined, days: number, includeExpired = false) {
    const now = new Date();
    return this.prisma.medicineBatch.findMany({
      where: {
        quantity: { gt: 0 },
        expiryDate: { ...(includeExpired ? {} : { gt: now }), lte: new Date(now.getTime() + days * DAY) },
        ...(hospitalId ? { medicine: { hospitalId } } : {}),
      },
      include: { medicine: { select: { name: true, hospitalId: true } } },
      orderBy: { expiryDate: 'asc' },
    });
  }

  /**
   * Dispenses a prescription atomically. Prescription and candidate batch rows are locked
   * (SELECT … FOR UPDATE) so concurrent dispenses cannot oversell or double-dispense.
   */
  async dispense(hospitalId: string, prescriptionId: string) {
    const now = new Date();
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Prescription" WHERE id = ${prescriptionId} AND "hospitalId" = ${hospitalId} FOR UPDATE`;
        const rx = await tx.prescription.findFirst({
          where: { id: prescriptionId, hospitalId },
          include: {
            items: { include: { medicine: { select: { id: true, name: true, hospitalId: true } } } },
            medicalRecord: { select: { patient: { select: { userId: true } } } },
          },
        });
        if (!rx) throw notFound('Prescription');
        if (rx.isDispensed) throw new AppException('ALREADY_DISPENSED', 'This prescription has already been dispensed', HttpStatus.CONFLICT);

        const need = new Map<string, { name: string; units: number }>();
        for (const item of rx.items) {
          const cur = need.get(item.medicineId) ?? { name: item.medicine.name, units: 0 };
          cur.units += unitsNeeded(item.frequency, item.durationDays);
          need.set(item.medicineId, cur);
        }
        const medicineIds = [...need.keys()];
        await tx.$queryRaw`SELECT id FROM "MedicineBatch" WHERE "medicineId" IN (${Prisma.join(medicineIds)}) FOR UPDATE`;
        const batches = await tx.medicineBatch.findMany({ where: { medicineId: { in: medicineIds } } });

        const dispensed: { medicine: string; batchNumber: string; quantity: number; mrp: Prisma.Decimal; expiryDate: Date }[] = [];
        let amount = new Prisma.Decimal(0);
        for (const [medicineId, { name, units }] of need) {
          const own = batches.filter((b) => b.medicineId === medicineId);
          const allocation = allocateFifo(own, units, now);
          if (!allocation) {
            const available = own.filter((b) => b.expiryDate > now).reduce((s, b) => s + b.quantity, 0);
            const expired = own.filter((b) => b.expiryDate <= now).reduce((s, b) => s + b.quantity, 0);
            throw new AppException(
              'INSUFFICIENT_NON_EXPIRED_STOCK',
              `Cannot dispense ${name}: need ${units}, non-expired stock ${available}` + (expired ? ` (${expired} expired units blocked)` : ''),
              HttpStatus.BAD_REQUEST,
            );
          }
          for (const a of allocation) {
            const batch = own.find((b) => b.id === a.batchId)!;
            await tx.medicineBatch.update({ where: { id: a.batchId }, data: { quantity: { decrement: a.take } } });
            amount = amount.add(batch.mrp.mul(a.take));
            dispensed.push({ medicine: name, batchNumber: batch.batchNumber, quantity: a.take, mrp: batch.mrp, expiryDate: batch.expiryDate });
          }
        }
        const updated = await tx.prescription.update({
          where: { id: rx.id },
          data: { isDispensed: true, dispensedAt: now, dispensedAmount: amount.toDecimalPlaces(2) },
        });
        return { prescription: updated, dispensed, amount: amount.toDecimalPlaces(2), medicineIds, patientUserId: rx.medicalRecord.patient.userId };
      },
      { timeout: 15_000, maxWait: 15_000 },
    );
    await this.redis.client.del(stockCacheKey(hospitalId));
    await this.notifications.notify({
      userIds: [result.patientUserId],
      hospitalId,
      entityType: 'Prescription',
      entityId: result.prescription.id,
      message: 'Your prescription is ready for collection at the pharmacy',
      sms: true,
    });
    await this.alertLowStock(hospitalId, result.medicineIds);
    return { id: result.prescription.id, prescription: result.prescription, dispensed: result.dispensed, amount: result.amount };
  }

  private async alertLowStock(hospitalId: string, medicineIds: string[]) {
    const now = new Date();
    const meds = await this.prisma.medicine.findMany({
      where: { id: { in: medicineIds } },
      include: { batches: { where: { quantity: { gt: 0 }, expiryDate: { gt: now } } } },
    });
    const low = meds.filter((m) => m.batches.reduce((s, b) => s + b.quantity, 0) < m.reorderLevel);
    if (!low.length) return;
    await this.notifications.notify({
      userIds: await this.notifications.usersWithRoles(hospitalId, ['PHARMACIST', 'HOSPITAL_ADMIN']),
      hospitalId,
      entityType: 'MedicineBatch',
      entityId: low[0].id,
      message: `Low stock: ${low.map((m) => m.name).join(', ')} below reorder level`,
      email: { subject: 'Low stock alert' },
    });
  }

  /** Nightly BullMQ cron: alert pharmacists/admins about stocked batches expiring within 30 days. */
  async expiryScan() {
    const batches = await this.expiring(undefined, 30);
    const byHospital = new Map<string, typeof batches>();
    for (const b of batches) byHospital.set(b.medicine.hospitalId, [...(byHospital.get(b.medicine.hospitalId) ?? []), b]);
    for (const [hospitalId, list] of byHospital) {
      const names = [...new Set(list.map((b) => `${b.medicine.name} (${b.batchNumber})`))].slice(0, 10).join(', ');
      await this.notifications.notify({
        userIds: await this.notifications.usersWithRoles(hospitalId, ['PHARMACIST', 'HOSPITAL_ADMIN']),
        hospitalId,
        entityType: 'MedicineBatch',
        entityId: list[0].id,
        message: `${list.length} batch(es) expire within 30 days: ${names}`,
        email: { subject: 'Medicine expiry alert (30 days)' },
      });
    }
    this.logger.log(`Expiry scan: ${batches.length} batches across ${byHospital.size} hospital(s)`);
    return { batches: batches.length, hospitals: byHospital.size };
  }
}
