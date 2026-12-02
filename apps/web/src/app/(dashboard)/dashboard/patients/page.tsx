import { rolesFor, type PatientDto, type Role } from '@medcore/types';
import type { Metadata } from 'next';
import { PatientsView } from '@/components/modules/patients';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Patients' };

export default async function PatientsPage() {
  const user = await requireRole(rolesFor('patients.read') as Role[]);
  const initial = await serverPage<PatientDto>('/patients?page=1&limit=10');
  return (
    <>
      <PageHeader title="Patients" description="Registered patients of your hospital." />
      <PatientsView initial={initial} role={user.role} />
    </>
  );
}
