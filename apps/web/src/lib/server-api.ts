import 'server-only';
import type { AuthUser, PaginationMeta, Role } from '@medcore/types';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { API_INTERNAL_URL as API, homeFor } from '@/constants';


async function toRefresh(): Promise<never> {
  const path = (await headers()).get('x-pathname') ?? '/dashboard';
  redirect(`/refresh?next=${encodeURIComponent(path)}`);
}

/**
 * Server Component data fetch: forwards the httpOnly access cookie as a Bearer token to the API.
 * An expired session bounces through /refresh and comes straight back.
 */
export async function serverFetch<T>(path: string): Promise<{ data: T; meta?: PaginationMeta }> {
  const token = (await cookies()).get('at')?.value;
  if (!token) return toRefresh();
  const res = await fetch(`${API}/api${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (res.status === 401) return toRefresh();
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.error?.message ?? `API ${res.status} for ${path}`);
  return json;
}

export const serverGet = async <T>(path: string) => (await serverFetch<T>(path)).data;
export const serverPage = async <T>(path: string) => {
  const r = await serverFetch<T[]>(path);
  return { data: r.data, meta: r.meta! };
};

export const getSessionUser = () => serverGet<AuthUser>('/auth/me');

/** Page-level role gate mirroring the API's @Roles (the API still enforces it independently). */
export async function requireRole(roles: Role[]): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}
