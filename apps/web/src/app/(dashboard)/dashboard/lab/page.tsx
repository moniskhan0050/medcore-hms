import type { LabOrderDto } from '@medcore/types';
import type { Metadata } from 'next';
import { LabQueue } from '@/components/modules/lab';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Laboratory' };

export default async function LabPage() {
  const user = await requireRole(['LAB_TECHNICIAN', 'DOCTOR', 'HOSPITAL_ADMIN', 'RECEPTIONIST']);
  const initial = await serverPage<LabOrderDto>('/lab-orders?page=1&limit=10');
  return (
    <>
      <PageHeader title="Laboratory" description="Abnormal values are flagged automatically; reports reach patients only after senior approval." />
      <LabQueue initial={initial} role={user.role} userId={user.id} />
    </>
  );
}
