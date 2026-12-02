import type { Role } from '@medcore/types';

/** App routes the code navigates to by name. */
export const ROUTES = {
  login: '/login',
  dashboard: '/dashboard',
  portal: '/portal',
  search: '/dashboard/search',
} as const;

/** Route prefixes that require a session (checked in middleware). */
export const PROTECTED_PREFIXES = [ROUTES.dashboard, ROUTES.portal];

/** Browsers call the API on the same origin (`/api`, proxied by Next or nginx); Server Components call it directly. */
export const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:3001';

/** Socket.IO endpoint: same origin unless overridden. */
export const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? undefined;
export const SOCKET_PATH = '/socket.io';

/** Patients land in the self-service portal; every staff role lands on the dashboard. */
export const homeFor = (role: Role) => (role === 'PATIENT' ? ROUTES.portal : ROUTES.dashboard);
