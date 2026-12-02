'use client';

import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDebounce } from '@/hooks/useDebounce';
import type { Page } from '@/lib/api';
import { usePaged } from '@/services/hooks';
import { EmptyState } from './empty-state';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

interface Props<T> {
  resource: string;
  path: string;
  columns: Column<T>[];
  filters?: Record<string, string | undefined>;
  initial?: Page<T>;
  searchable?: boolean;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  emptyText?: string;
  rowKey?: (row: T) => string;
  limit?: number;
}

/** Server-paginated table with debounced search; the first page can be pre-rendered by a Server Component. */
export function DataTable<T extends { id?: string }>({
  resource,
  path,
  columns,
  filters = {},
  initial,
  searchable = true,
  searchPlaceholder = 'Search…',
  toolbar,
  emptyText,
  rowKey = (r) => r.id ?? JSON.stringify(r),
  limit = 10,
}: Props<T>) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search);
  const params = { page, limit, ...(debounced ? { search: debounced } : {}), ...filters };
  const initialParams = { page: 1, limit, ...filters };
  const { data, isFetching, isLoading } = usePaged<T>(resource, path, params, initial ? { page: initial, params: initialParams } : undefined);
  const meta = data?.meta;

  return (
    <div className="space-y-3">
      {(searchable || toolbar) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {searchable ? (
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                className="pl-9"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          ) : (
            <span />
          )}
          {toolbar && <div className="flex flex-wrap gap-2">{toolbar}</div>}
        </div>
      )}
      <div className="overflow-hidden rounded-lg border bg-card shadow-card">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.header} className={c.className}>
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading
              ? Array.from({ length: 4 }, (_, i) => (
                  <TableRow key={i}>
                    {columns.map((c) => (
                      <TableCell key={c.header}>
                        <Skeleton className="h-4 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : data?.data.map((row) => (
                  <TableRow key={rowKey(row)}>
                    {columns.map((c) => (
                      <TableCell key={c.header} className={c.className}>
                        {c.cell(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
        {!isLoading && !data?.data.length && <EmptyState title={emptyText ?? 'No records found'} />}
      </div>
      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px] text-muted-foreground">
          <span className="tabular-nums">
            Page {meta.page} of {meta.totalPages} · {meta.total} records {isFetching && '· updating…'}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
              <ChevronLeft /> Prev
            </Button>
            <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
              Next <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
