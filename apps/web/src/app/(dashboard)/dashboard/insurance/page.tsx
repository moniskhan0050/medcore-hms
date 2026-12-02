import type { InsuranceClaimDto } from '@medcore/types';
import type { Metadata } from 'next';
import { ClaimsView } from '@/components/modules/billing';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Insurance claims' };

export default async function InsurancePage() {
  const user = await requireRole(['HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT']);
  const initial = await serverPage<InsuranceClaimDto>('/insurance-claims?page=1&limit=10');
  return (
    <>
      <PageHeader title="Insurance (TPA) claims" description="Submitted → Under review → Approved / Rejected. A fully approved claim settles the invoice." />
      <ClaimsView initial={initial} role={user.role} />
    </>
  );
}
