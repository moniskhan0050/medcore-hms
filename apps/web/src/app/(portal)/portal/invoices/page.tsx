import type { InvoiceDto } from '@medcore/types';
import type { Metadata } from 'next';
import { InvoicesView } from '@/components/modules/billing';
import { PageHeader } from '@/components/shared/page-header';
import { serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Bills & payments' };

export default async function PortalInvoicesPage() {
  const initial = await serverPage<InvoiceDto>('/invoices?page=1&limit=10');
  return (
    <>
      <PageHeader title="Bills & payments" description="Pay securely by card (Stripe) or UPI (Razorpay)." />
      <InvoicesView initial={initial} role="PATIENT" portal />
    </>
  );
}
