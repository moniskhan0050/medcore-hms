import type { HospitalDto } from '@medcore/types';
import type { Metadata } from 'next';
import { HospitalsAdmin } from '@/components/modules/admin';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Hospitals' };

export default async function HospitalsPage() {
  await requireRole(['SUPER_ADMIN']);
  const initial = await serverPage<HospitalDto>('/hospitals?page=1&limit=10');
  return (
    <>
      <PageHeader title="Hospitals" description="Tenant onboarding and verification." />
      <HospitalsAdmin initial={initial} />
    </>
  );
}
