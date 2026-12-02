import type { AppointmentDto, PatientChartDto } from '@medcore/types';
import type { Metadata } from 'next';
import { EncounterWorkspace } from '@/components/modules/encounter';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverGet } from '@/lib/server-api';
import { formatDateTime } from '@/lib/utils';

export const metadata: Metadata = { title: 'Encounter' };

export default async function EncounterPage({ params }: { params: Promise<{ appointmentId: string }> }) {
  const { appointmentId } = await params;
  await requireRole(['DOCTOR']);
  const appointment = await serverGet<AppointmentDto>(`/appointments/${appointmentId}`);
  const chart = await serverGet<PatientChartDto>(`/medical-records/${appointment.patientId}`);
  return (
    <>
      <PageHeader title={`Encounter · ${appointment.patient.user.fullName}`} description={`${formatDateTime(appointment.scheduledAt)} · ${appointment.department.name}`} />
      <EncounterWorkspace appointment={appointment} chart={chart} />
    </>
  );
}
