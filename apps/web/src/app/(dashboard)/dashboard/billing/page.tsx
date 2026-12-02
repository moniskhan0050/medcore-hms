import type { InvoiceDto } from '@medcore/types';
import type { Metadata } from 'next';
import { InvoicesView } from '@/components/modules/billing';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Billing' };

export default async function BillingPage() {
  const user = await requireRole(['HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT']);
  const initial = await serverPage<InvoiceDto>('/invoices?page=1&limit=10');
  return (
    <>
      <PageHeader title="Billing" description="One invoice per visit: consultation, lab, pharmacy and room charges." />
      <InvoicesView initial={initial} role={user.role} />
    </>
  );
}
