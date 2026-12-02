import { rolesFor, type AppointmentDto, type Role } from '@medcore/types';
import type { Metadata } from 'next';
import { AppointmentsView } from '@/components/modules/appointments';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Appointments' };

export default async function AppointmentsPage() {
  const user = await requireRole(rolesFor('appointments.read') as Role[]);
  const initial = await serverPage<AppointmentDto>('/appointments?page=1&limit=10');
  return (
    <>
      <PageHeader title="Appointments" description="Bookings are slot-locked in the database — two people can never take the same slot." />
      <AppointmentsView initial={initial} role={user.role} />
    </>
  );
}
