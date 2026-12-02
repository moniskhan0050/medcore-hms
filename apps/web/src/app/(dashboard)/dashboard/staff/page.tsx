import type { DepartmentDto, UserDto } from '@medcore/types';
import type { Metadata } from 'next';
import { StaffAdmin } from '@/components/modules/admin';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverGet, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Staff & departments' };

export default async function StaffPage() {
  const user = await requireRole(['HOSPITAL_ADMIN']);
  const [initial, departments] = await Promise.all([
    serverPage<UserDto>('/users?page=1&limit=10'),
    serverGet<DepartmentDto[]>(`/hospitals/${user.hospitalId}/departments`),
  ]);
  return (
    <>
      <PageHeader title="Staff & departments" description="New staff receive an email link to set their own password." />
      <StaffAdmin initial={initial} hospitalId={user.hospitalId!} departments={departments} />
    </>
  );
}
