import { can, type AppointmentDto, type KpiReport, type LabOrderDto, type MedicineBatchDto, type MedicineDto, type PrescriptionDto, type RevenueReport } from '@medcore/types';
import type { Metadata } from 'next';
import { RoleDashboard, type DashboardData } from '@/components/modules/dashboards';
import { PageHeader } from '@/components/shared/page-header';
import { getSessionUser, serverGet, serverPage } from '@/lib/server-api';
import { titleCase, todayInHospital } from '@/lib/utils';

export const metadata: Metadata = { title: 'Overview' };

/** Server Component: fetches only the widgets the signed-in role is allowed to see. */
export default async function DashboardPage() {
  const user = await getSessionUser();
  const r = user.role;
  const doctor = r === 'DOCTOR';
  const [kpis, revenue, today, labQueue, expiring, pendingRx, upcoming, doctorLabs, followUps, recentRx, lowStock] = await Promise.all([
    can(r, 'analytics.read') ? serverGet<KpiReport>('/analytics/kpis') : undefined,
    can(r, 'analytics.read') ? serverGet<RevenueReport>('/analytics/revenue') : undefined,
    ['DOCTOR', 'RECEPTIONIST', 'NURSE', 'HOSPITAL_ADMIN'].includes(r) ? serverPage<AppointmentDto>(`/appointments?date=${todayInHospital()}&limit=8`).then((p) => p.data) : undefined,
    ['LAB_TECHNICIAN', 'HOSPITAL_ADMIN'].includes(r) ? serverPage<LabOrderDto>('/lab-orders?limit=20').then((p) => p.data.filter((o) => o.status !== 'APPROVED').slice(0, 6)) : undefined,
    ['PHARMACIST', 'HOSPITAL_ADMIN'].includes(r) ? serverGet<MedicineBatchDto[]>('/pharmacy/expiring?days=30') : undefined,
    r === 'PHARMACIST' ? serverPage<PrescriptionDto>('/prescriptions?status=pending&limit=6').then((p) => p.data) : undefined,
    doctor ? serverPage<AppointmentDto>('/appointments?when=upcoming&status=CONFIRMED&limit=5').then((p) => p.data) : undefined,
    doctor ? serverPage<LabOrderDto>('/lab-orders?limit=30').then((p) => p.data) : undefined,
    doctor ? serverPage<AppointmentDto>('/appointments?when=upcoming&limit=100').then((p) => p.data) : undefined,
    doctor ? serverPage<PrescriptionDto>('/prescriptions?limit=5').then((p) => p.data) : undefined,
    ['PHARMACIST', 'HOSPITAL_ADMIN'].includes(r) ? serverPage<MedicineDto>('/medicines?lowStock=true&limit=6').then((p) => p.data) : undefined,
  ]);
  const data: DashboardData = {
    kpis,
    revenue,
    today,
    labQueue,
    expiring,
    pendingRx,
    upcoming,
    labResults: doctorLabs?.filter((o) => o.status === 'APPROVED').slice(0, 5),
    labPending: doctorLabs?.filter((o) => o.status !== 'APPROVED').length,
    followUps,
    recentRx,
    lowStock,
  };
  return (
    <>
      <PageHeader
        title="Overview"
        description={`${new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date())} · ${titleCase(r)}${user.hospitalName ? ` · ${user.hospitalName}` : ' · all hospitals'}`}
      />
      <RoleDashboard user={user} data={data} />
    </>
  );
}
