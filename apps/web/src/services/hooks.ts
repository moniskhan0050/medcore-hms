'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError, qs, type Page } from '@/lib/api';

type Params = Record<string, string | number | boolean | undefined>;

/** Paginated list. Server-fetched `initial` seeds the cache only for the params it was fetched with. */
export function usePaged<T>(resource: string, path: string, params: Params, initial?: { page: Page<T>; params: Params }) {
  const isInitial = !!initial && JSON.stringify(initial.params) === JSON.stringify(params);
  return useQuery({
    queryKey: [resource, 'list', params],
    queryFn: () => api.page<T>(path + qs(params)),
    initialData: isInitial ? initial!.page : undefined,
    // Server-rendered data is fresh: don't refetch it immediately on hydration.
    staleTime: isInitial ? 30_000 : undefined,
    placeholderData: keepPreviousData,
  });
}

export function useResource<T>(key: readonly unknown[], path: string | null, initial?: T) {
  return useQuery({ queryKey: key, queryFn: () => api.get<T>(path!), enabled: !!path, initialData: initial });
}

/** Mutation with toast feedback and cache invalidation for the given resource roots. */
export function useMutate<V, R = unknown>(fn: (vars: V) => Promise<R>, opts: { invalidate: string[]; success?: string; onSuccess?: (r: R) => void }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      if (opts.success) toast.success(opts.success);
      for (const key of opts.invalidate) qc.invalidateQueries({ queryKey: [key] });
      opts.onSuccess?.(r);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Something went wrong'),
  });
}
