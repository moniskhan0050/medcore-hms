import type { PatientChartDto } from '@medcore/types';
import type { Metadata } from 'next';
import { PatientChartView } from '@/components/modules/patients';
import { PageHeader } from '@/components/shared/page-header';
import { getSessionUser, serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Health records' };

export default async function PortalRecordsPage() {
  const user = await getSessionUser();
  const chart = await serverGet<PatientChartDto>(`/medical-records/${user.patientId}`);
  return (
    <>
      <PageHeader title="My health records" description="Visits, prescriptions (PDF) and approved lab reports." />
      <PatientChartView chart={chart} role="PATIENT" />
    </>
  );
}
