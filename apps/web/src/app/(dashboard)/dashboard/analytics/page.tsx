import type { KpiReport, RevenueReport } from '@medcore/types';
import type { Metadata } from 'next';
import { RoleDashboard } from '@/components/modules/dashboards';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Analytics' };

export default async function AnalyticsPage() {
  const user = await requireRole(['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT']);
  const from = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const [kpis, revenue] = await Promise.all([serverGet<KpiReport>('/analytics/kpis'), serverGet<RevenueReport>(`/analytics/revenue?from=${from}`)]);
  return (
    <>
      <PageHeader title="Analytics" description={user.role === 'SUPER_ADMIN' ? 'Platform-wide KPIs and revenue (90 days).' : 'Hospital KPIs, bed occupancy and revenue (90 days).'} />
      <RoleDashboard user={user} data={{ kpis, revenue }} />
    </>
  );
}
