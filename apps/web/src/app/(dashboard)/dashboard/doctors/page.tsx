import type { DoctorDto } from '@medcore/types';
import type { Metadata } from 'next';
import { DoctorsView } from '@/components/modules/admin';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Doctors' };

export default async function DoctorsPage() {
  const user = await requireRole(['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'RECEPTIONIST', 'NURSE', 'DOCTOR']);
  const initial = await serverPage<DoctorDto>('/doctors?page=1&limit=10');
  return (
    <>
      <PageHeader title="Doctors" description="Directory, specialisations and weekly schedules." />
      <DoctorsView initial={initial} role={user.role} hospitalId={user.hospitalId} myDoctorId={user.doctorId} />
    </>
  );
}
