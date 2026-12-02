import { Injectable } from '@nestjs/common';
import { Prisma, type AppointmentStatus, type Role } from '@prisma/client';
import type { KpiReport, RevenueReport, SearchResults, SearchType } from '@medcore/types';
import { env } from '../../common/env';
import { PrismaService } from '../../common/prisma.service';
import { zonedInfo, zonedToUtc } from '../../common/time';

const DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Paid revenue in [from, to]; SUPER_ADMIN without hospitalId sees the whole platform. */
  async revenue(hospitalId: string | undefined, from: Date, to: Date): Promise<RevenueReport> {
    const invoiceWhere: Prisma.InvoiceWhereInput = { status: 'PAID', paidAt: { gte: from, lte: to }, ...(hospitalId ? { hospitalId } : {}) };
    const [total, byDepartment, daily] = await Promise.all([
      this.prisma.invoice.aggregate({ where: invoiceWhere, _sum: { totalAmount: true } }),
      this.prisma.invoiceItem.groupBy({ by: ['department'], where: { invoice: invoiceWhere }, _sum: { lineTotal: true } }),
      this.prisma.$queryRaw<{ date: string; total: number }[]>`
        SELECT to_char(("paidAt" AT TIME ZONE 'UTC') AT TIME ZONE ${env.hospitalTz}, 'YYYY-MM-DD') AS date,
               SUM("totalAmount")::float8 AS total
        FROM "Invoice"
        WHERE status = 'PAID' AND "paidAt" BETWEEN ${from} AND ${to}
        ${hospitalId ? Prisma.sql`AND "hospitalId" = ${hospitalId}` : Prisma.empty}
        GROUP BY 1 ORDER BY 1`,
    ]);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      total: (total._sum.totalAmount ?? new Prisma.Decimal(0)).toFixed(2),
      byDepartment: byDepartment.map((d) => ({ department: d.department, total: (d._sum.lineTotal ?? new Prisma.Decimal(0)).toFixed(2) })),
      daily: daily.map((d) => ({ date: d.date, total: Number(d.total) })),
    };
  }

  async kpis(hospitalId: string | undefined): Promise<KpiReport> {
    const scope = hospitalId ? { hospitalId } : {};
    const today = zonedInfo(new Date(), env.hospitalTz).date;
    const dayStart = zonedToUtc(today, 0, env.hospitalTz);
    const monthStart = zonedToUtc(`${today.slice(0, 8)}01`, 0, env.hospitalTz);
    const now = new Date();

    const dayEnd = new Date(dayStart.getTime() + DAY);
    const weekStart = new Date(dayStart.getTime() - 6 * DAY);
    const [y, m] = today.split('-').map(Number);
    const growthStart = zonedToUtc(new Date(Date.UTC(y, m - 6, 1)).toISOString().slice(0, 10), 0, env.hospitalTz);
    const tenantSql = hospitalId ? Prisma.sql`AND "hospitalId" = ${hospitalId}` : Prisma.empty;
    const notCancelled = { notIn: ['CANCELLED', 'NO_SHOW'] as AppointmentStatus[] };

    const [patientsToday, revenueToday, activeDoctors, last7, roomGroups, growth, activity] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { ...scope, deletedAt: null, status: notCancelled, scheduledAt: { gte: dayStart, lt: dayEnd } },
        distinct: ['patientId'],
        select: { patientId: true },
      }),
      this.prisma.invoice.aggregate({ where: { ...scope, status: 'PAID', paidAt: { gte: dayStart, lt: dayEnd } }, _sum: { totalAmount: true } }),
      this.prisma.doctor.count({ where: { ...scope, deletedAt: null, availabilities: { some: { dayOfWeek: zonedInfo(now, env.hospitalTz).weekday } } } }),
      this.prisma.$queryRaw<{ date: string; count: number }[]>`
        SELECT to_char(("scheduledAt" AT TIME ZONE 'UTC') AT TIME ZONE ${env.hospitalTz}, 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
        FROM "Appointment"
        WHERE "deletedAt" IS NULL AND "scheduledAt" >= ${weekStart} AND "scheduledAt" < ${dayEnd} ${tenantSql}
        GROUP BY 1 ORDER BY 1`,
      this.prisma.room.groupBy({ by: ['departmentId', 'isOccupied'], where: { ...scope, type: { in: ['WARD', 'ICU'] } }, _count: true }),
      this.prisma.$queryRaw<{ month: string; count: number }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${env.hospitalTz}, 'YYYY-MM') AS month, COUNT(*)::int AS count
        FROM "Patient"
        WHERE "deletedAt" IS NULL AND "createdAt" >= ${growthStart} ${tenantSql}
        GROUP BY 1 ORDER BY 1`,
      this.prisma.auditLog.findMany({
        where: scope,
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: { id: true, action: true, entityType: true, createdAt: true, user: { select: { fullName: true } } },
      }),
    ]);

    // Ward/ICU beds per department; names merged so the platform view (SUPER_ADMIN) aggregates like departments.
    const deptNames = new Map(
      (await this.prisma.department.findMany({ where: { id: { in: [...new Set(roomGroups.map((g) => g.departmentId))] } }, select: { id: true, name: true } })).map((d) => [d.id, d.name]),
    );
    const occupancy = new Map<string, { department: string; occupied: number; total: number }>();
    for (const g of roomGroups) {
      const name = deptNames.get(g.departmentId) ?? 'Unassigned';
      const row = occupancy.get(name) ?? { department: name, occupied: 0, total: 0 };
      row.total += g._count;
      if (g.isOccupied) row.occupied += g._count;
      occupancy.set(name, row);
    }

    const [hospitals, patients, doctors, appointmentsToday, totalBeds, occupiedBeds, pendingLabOrders, medicines, revenue, byStatus] =
      await Promise.all([
        hospitalId ? Promise.resolve(1) : this.prisma.hospital.count(),
        this.prisma.patient.count({ where: { ...scope, deletedAt: null } }),
        this.prisma.doctor.count({ where: { ...scope, deletedAt: null } }),
        this.prisma.appointment.count({ where: { ...scope, deletedAt: null, scheduledAt: { gte: dayStart, lt: new Date(dayStart.getTime() + DAY) } } }),
        this.prisma.room.count({ where: { ...scope, type: { in: ['WARD', 'ICU'] } } }),
        this.prisma.room.count({ where: { ...scope, type: { in: ['WARD', 'ICU'] }, isOccupied: true } }),
        this.prisma.labOrder.count({ where: { ...scope, status: { not: 'APPROVED' } } }),
        this.prisma.medicine.findMany({
          where: scope,
          select: { reorderLevel: true, batches: { where: { quantity: { gt: 0 }, expiryDate: { gt: now } }, select: { quantity: true } } },
        }),
        this.prisma.invoice.aggregate({ where: { ...scope, status: 'PAID', paidAt: { gte: monthStart } }, _sum: { totalAmount: true } }),
        this.prisma.appointment.groupBy({ by: ['status'], where: { ...scope, deletedAt: null, scheduledAt: { gte: new Date(now.getTime() - 30 * DAY) } }, _count: true }),
      ]);

    return {
      hospitals,
      patients,
      doctors,
      appointmentsToday,
      totalBeds,
      occupiedBeds,
      bedOccupancyPct: totalBeds ? Math.round((occupiedBeds / totalBeds) * 1000) / 10 : 0,
      pendingLabOrders,
      lowStockMedicines: medicines.filter((m) => m.batches.reduce((s, b) => s + b.quantity, 0) < m.reorderLevel).length,
      revenueThisMonth: (revenue._sum.totalAmount ?? new Prisma.Decimal(0)).toFixed(2),
      appointmentsByStatus: byStatus.map((s) => ({ status: s.status, count: s._count })),
      patientsToday: patientsToday.length,
      revenueToday: (revenueToday._sum.totalAmount ?? new Prisma.Decimal(0)).toFixed(2),
      activeDoctors,
      appointmentsLast7Days: Array.from({ length: 7 }, (_, i) => {
        const date = zonedInfo(new Date(weekStart.getTime() + i * DAY + DAY / 2), env.hospitalTz).date;
        return { date, count: last7.find((r) => r.date === date)?.count ?? 0 };
      }),
      departmentOccupancy: [...occupancy.values()].sort((a, b) => a.department.localeCompare(b.department)),
      patientGrowth: Array.from({ length: 6 }, (_, i) => {
        const month = new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7);
        return { month, count: growth.find((r) => r.month === month)?.count ?? 0 };
      }),
      recentActivity: activity.map((a) => ({ id: a.id, action: a.action, entityType: a.entityType, createdAt: a.createdAt.toISOString(), user: a.user.fullName })),
    };
  }

  /**
   * Global search across patients, doctors and medicines, filtered to what the role may see.
   * `type` narrows it to one entity; `page`/`limit` page through each searched entity.
   */
  async search(
    hospitalId: string | undefined,
    role: Role,
    opts: { q: string; type?: SearchType; page: number; limit: number },
  ): Promise<SearchResults> {
    const q = opts.q.trim();
    const empty: SearchResults = { patients: [], doctors: [], medicines: [], totals: { patients: 0, doctors: 0, medicines: 0 }, page: opts.page, limit: opts.limit };
    if (q.length < 2) return empty;
    const scope = hospitalId ? { hospitalId } : {};
    const contains = { contains: q, mode: 'insensitive' as const };
    const want = (t: SearchType) => !opts.type || opts.type === t;
    const page = { skip: (opts.page - 1) * opts.limit, take: opts.limit };
    const none = Promise.resolve([[], 0] as const);

    const patientWhere: Prisma.PatientWhereInput = { ...scope, deletedAt: null, user: { OR: [{ fullName: contains }, { email: contains }, { phone: { contains: q } }] } };
    const doctorWhere: Prisma.DoctorWhereInput = { ...scope, deletedAt: null, OR: [{ user: { fullName: contains } }, { specialisation: contains }] };
    const medicineWhere: Prisma.MedicineWhereInput = { ...scope, OR: [{ name: contains }, { genericName: contains }] };
    const [[patients, patientTotal], [doctors, doctorTotal], [medicines, medicineTotal]] = await Promise.all([
      role !== 'SUPER_ADMIN' && want('patients')
        ? Promise.all([
            this.prisma.patient.findMany({ where: patientWhere, select: { id: true, user: { select: { fullName: true, email: true } } }, orderBy: { user: { fullName: 'asc' } }, ...page }),
            this.prisma.patient.count({ where: patientWhere }),
          ])
        : none,
      want('doctors')
        ? Promise.all([
            this.prisma.doctor.findMany({ where: doctorWhere, select: { id: true, specialisation: true, user: { select: { fullName: true } } }, orderBy: { user: { fullName: 'asc' } }, ...page }),
            this.prisma.doctor.count({ where: doctorWhere }),
          ])
        : none,
      ['HOSPITAL_ADMIN', 'DOCTOR', 'PHARMACIST'].includes(role) && want('medicines')
        ? Promise.all([
            this.prisma.medicine.findMany({ where: medicineWhere, select: { id: true, name: true, genericName: true }, orderBy: { name: 'asc' }, ...page }),
            this.prisma.medicine.count({ where: medicineWhere }),
          ])
        : none,
    ]);
    return {
      patients: patients.map((p) => ({ id: p.id, fullName: p.user.fullName, email: p.user.email })),
      doctors: doctors.map((d) => ({ id: d.id, fullName: d.user.fullName, specialisation: d.specialisation })),
      medicines: [...medicines],
      totals: { patients: patientTotal, doctors: doctorTotal, medicines: medicineTotal },
      page: opts.page,
      limit: opts.limit,
    };
  }
}
