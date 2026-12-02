import type { NursingNoteDto } from '@medcore/types';
import type { Metadata } from 'next';
import { NursingView } from '@/components/modules/ward';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Nursing notes' };

export default async function NursingPage() {
  await requireRole(['DOCTOR', 'NURSE']);
  const initial = await serverPage<NursingNoteDto>('/nursing-notes?page=1&limit=10');
  return (
    <>
      <PageHeader title="Nursing notes" description="Ward vitals and medication administration." />
      <NursingView initial={initial} />
    </>
  );
}
