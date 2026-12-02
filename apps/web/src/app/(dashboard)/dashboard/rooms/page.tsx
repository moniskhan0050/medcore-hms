import type { RoomDto } from '@medcore/types';
import type { Metadata } from 'next';
import { RoomsBoard } from '@/components/modules/ward';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Wards & beds' };

export default async function RoomsPage() {
  const user = await requireRole(['HOSPITAL_ADMIN', 'NURSE', 'RECEPTIONIST']);
  const initial = await serverPage<RoomDto>('/rooms?page=1&limit=100');
  return (
    <>
      <PageHeader title="Wards & beds" description="Live bed occupancy across OPD, wards, ICU and OT." />
      <RoomsBoard initial={initial} role={user.role} hospitalId={user.hospitalId!} />
    </>
  );
}
