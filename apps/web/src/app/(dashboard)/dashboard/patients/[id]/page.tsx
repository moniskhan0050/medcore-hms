import { can, rolesFor, type PatientChartDto, type PatientDto, type Role } from '@medcore/types';
import type { Metadata } from 'next';
import { PatientChartView } from '@/components/modules/patients';
import { NursingView } from '@/components/modules/ward';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Patient chart' };

export default async function PatientChartPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireRole(rolesFor('patients.read') as Role[]);
  // Clinical chart for doctors/nurses; other staff see demographics only (EMR is not in their scope).
  const chart: PatientChartDto = can(user.role, 'emr.read')
    ? await serverGet<PatientChartDto>(`/medical-records/${id}`)
    : { patient: await serverGet<PatientDto>(`/patients/${id}`), vaccinations: [], records: [] };
  return (
    <>
      <PageHeader title={chart.patient.user.fullName} description="Patient chart" />
      <PatientChartView chart={chart} role={user.role} />
      {can(user.role, 'nursing.read') && (
        <div className="mt-8">
          <h2 className="mb-3 text-lg font-medium">Nursing notes</h2>
          <NursingView patientId={id} />
        </div>
      )}
    </>
  );
}
