import type { PaginationMeta } from '@medcore/types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface Page<T> {
  data: T[];
  meta: PaginationMeta & { unread?: number };
}

const readCookie = (name: string) =>
  typeof document === 'undefined' ? '' : (document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.split('=')[1] ?? '');

let refreshing: Promise<boolean> | null = null;

/** Rotates the httpOnly refresh cookie once, even if many requests 401 at the same time. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'x-csrf-token': readCookie('csrf') } })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  form?: FormData;
}

async function request<T>(path: string, opts: RequestOptions = {}, retry = true): Promise<{ data: T; meta?: Page<unknown>['meta']; message?: string }> {
  const headers: Record<string, string> = { 'x-csrf-token': readCookie('csrf') };
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(`/api${path}`, { method: opts.method ?? 'GET', credentials: 'include', headers, body });
  if (res.status === 401 && retry && !path.startsWith('/auth/login')) {
    if (await refreshSession()) return request<T>(path, opts, false);
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
    throw new ApiError(401, 'UNAUTHORIZED', 'Your session has expired');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new ApiError(res.status, json?.error?.code ?? 'ERROR', json?.error?.message ?? res.statusText ?? 'Request failed');
  }
  return json;
}

export const api = {
  get: <T>(path: string) => request<T>(path).then((r) => r.data),
  page: <T>(path: string) => request<T[]>(path).then((r) => ({ data: r.data, meta: r.meta! }) as Page<T>),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }).then((r) => r.data),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }).then((r) => r.data),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }).then((r) => r.data),
  upload: <T>(path: string, file: File, method: 'POST' | 'PUT' = 'POST') => {
    const form = new FormData();
    form.append('file', file);
    return request<T>(path, { method, form }).then((r) => r.data);
  },
};

/** Builds a query string, skipping empty values. */
export function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}
