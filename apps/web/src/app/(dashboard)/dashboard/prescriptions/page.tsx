import type { PrescriptionDto } from '@medcore/types';
import type { Metadata } from 'next';
import { DispenseQueue } from '@/components/modules/pharmacy';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Prescriptions' };

export default async function PrescriptionsPage() {
  const user = await requireRole(['DOCTOR', 'PHARMACIST']);
  const initial = await serverPage<PrescriptionDto>('/prescriptions?page=1&limit=10');
  return (
    <>
      <PageHeader title="Prescriptions" description={user.role === 'PHARMACIST' ? 'Dispense FIFO from the oldest non-expired batch; expired stock is blocked.' : 'Prescriptions you have issued.'} />
      <DispenseQueue initial={initial} role={user.role} />
    </>
  );
}
