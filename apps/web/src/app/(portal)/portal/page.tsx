import type { AppointmentDto, InvoiceDto, LabOrderDto } from '@medcore/types';
import type { Metadata } from 'next';
import { PortalHome } from '@/components/modules/portal';
import { getSessionUser, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'My health' };

export default async function PortalHomePage() {
  const user = await getSessionUser();
  const [upcoming, invoices, labs] = await Promise.all([
    serverPage<AppointmentDto>('/appointments?when=upcoming&limit=5'),
    serverPage<InvoiceDto>('/invoices?limit=20'),
    serverPage<LabOrderDto>('/lab-orders?limit=5'),
  ]);
  return <PortalHome user={user} upcoming={upcoming.data} invoices={invoices.data} labs={labs.data} />;
}
