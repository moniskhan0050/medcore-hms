import type { AppointmentDto } from '@medcore/types';
import type { Metadata } from 'next';
import { AppointmentsView } from '@/components/modules/appointments';
import { PageHeader } from '@/components/shared/page-header';
import { serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'My appointments' };

export default async function PortalAppointmentsPage() {
  const initial = await serverPage<AppointmentDto>('/appointments?page=1&limit=10');
  return (
    <>
      <PageHeader title="My appointments" description="Book a slot or cancel an upcoming visit. Reminders are sent 24h and 1h before." />
      <AppointmentsView initial={initial} role="PATIENT" portal />
    </>
  );
}
