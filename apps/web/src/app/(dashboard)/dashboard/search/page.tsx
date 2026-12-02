import { rolesFor, SEARCH_TYPES, type Role, type SearchType } from '@medcore/types';
import type { Metadata } from 'next';
import { SearchView } from '@/components/modules/search';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Search' };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  await requireRole(rolesFor('search.global') as Role[]);
  const { q = '', type } = await searchParams;
  const initialType = (SEARCH_TYPES as readonly string[]).includes(type ?? '') ? (type as SearchType) : undefined;
  return (
    <>
      <PageHeader title="Search" description="Patients, doctors and medicines across your hospital." />
      <SearchView initialQ={q.slice(0, 100)} initialType={initialType} />
    </>
  );
}
