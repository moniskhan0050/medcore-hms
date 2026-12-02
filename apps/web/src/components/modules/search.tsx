'use client';

import type { SearchResults, SearchType } from '@medcore/types';
import { Pill, Search, Stethoscope, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/useDebounce';
import { qs } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useResource } from '@/services/hooks';

const PAGE_SIZE = 10;
const GROUPS: { type: SearchType; label: string; icon: typeof UserRound }[] = [
  { type: 'patients', label: 'Patients', icon: UserRound },
  { type: 'doctors', label: 'Doctors', icon: Stethoscope },
  { type: 'medicines', label: 'Medicines', icon: Pill },
];

function rowsOf(data: SearchResults, type: SearchType) {
  if (type === 'patients') return data.patients.map((p) => ({ id: p.id, title: p.fullName, meta: p.email, href: `/dashboard/patients/${p.id}` }));
  if (type === 'doctors') return data.doctors.map((d) => ({ id: d.id, title: d.fullName, meta: d.specialisation, href: '/dashboard/doctors' }));
  return data.medicines.map((m) => ({ id: m.id, title: m.name, meta: m.genericName ?? 'Medicine', href: '/dashboard/pharmacy' }));
}

/** Full global search: type filter + pagination over patients, doctors and medicines. */
export function SearchView({ initialQ, initialType }: { initialQ: string; initialType?: SearchType }) {
  const router = useRouter();
  const [term, setTerm] = useState(initialQ);
  const [type, setType] = useState<SearchType | undefined>(initialType);
  const [page, setPage] = useState(1);
  const q = useDebounce(term).trim();
  const params = { q, type, page, limit: type ? PAGE_SIZE : 5 };
  const { data, isFetching } = useResource<SearchResults>(['search', 'page', params], q.length >= 2 ? `/search${qs(params)}` : null);

  const select = (next?: SearchType) => {
    setType(next);
    setPage(1);
    router.replace(`/dashboard/search${qs({ q, type: next })}`, { scroll: false });
  };
  const total = data ? GROUPS.reduce((s, g) => s + data.totals[g.type], 0) : 0;
  const pages = data && type ? Math.max(1, Math.ceil(data.totals[type] / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-4">
      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          autoFocus
          aria-label="Search patients, doctors and medicines"
          placeholder="Name, email, phone, specialisation or medicine"
          className="pl-9"
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter results">
        {[{ type: undefined, label: 'All' }, ...GROUPS].map((g) => (
          <Button
            key={g.label}
            role="tab"
            aria-selected={type === g.type}
            size="sm"
            variant={type === g.type ? 'default' : 'outline'}
            onClick={() => select(g.type)}
          >
            {g.label}
            {data && <span className="tabular-nums opacity-70">{g.type ? data.totals[g.type] : total}</span>}
          </Button>
        ))}
      </div>

      {q.length < 2 ? (
        <EmptyState title="Type at least two characters" description="Search across every patient, doctor and medicine you are allowed to see." />
      ) : data && !total ? (
        <EmptyState title={`No matches for “${q}”`} />
      ) : (
        data && (
          <div className={cn('space-y-4 transition-opacity', isFetching && 'opacity-60')}>
            {GROUPS.filter((g) => (!type || type === g.type) && data.totals[g.type] > 0).map((g) => (
              <Card key={g.type}>
                <div className="flex items-center justify-between border-b px-4 py-2.5">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <g.icon className="h-4 w-4 text-muted-foreground" aria-hidden /> {g.label}
                    <span className="tabular-nums text-muted-foreground">{data.totals[g.type]}</span>
                  </p>
                  {!type && data.totals[g.type] > rowsOf(data, g.type).length && (
                    <Button size="sm" variant="link" onClick={() => select(g.type)}>Show all</Button>
                  )}
                </div>
                <ul className="divide-y">
                  {rowsOf(data, g.type).map((r) => (
                    <li key={r.id}>
                      <Link href={r.href} className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                        <span className="truncate font-medium">{r.title}</span>
                        <span className="ml-auto truncate text-xs text-muted-foreground">{r.meta}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
            {type && pages > 1 && (
              <nav className="flex items-center justify-end gap-2 text-sm" aria-label="Pagination">
                <span className="text-muted-foreground tabular-nums">Page {page} of {pages}</span>
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </nav>
            )}
          </div>
        )
      )}
    </div>
  );
}
