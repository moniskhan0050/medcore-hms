import type { Response } from 'express';
import { env } from '../../common/env';

export interface TokenBundle {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

/** at: 15m access JWT · rt: 7d refresh JWT scoped to /api/auth · csrf: readable double-submit token. */
export function setAuthCookies(res: Response, t: TokenBundle) {
  const base = { sameSite: 'strict' as const, secure: env.cookieSecure };
  res.cookie('at', t.accessToken, { ...base, httpOnly: true, path: '/', maxAge: env.accessTtlSec * 1000 });
  res.cookie('rt', t.refreshToken, { ...base, httpOnly: true, path: '/api/auth', maxAge: env.refreshTtlSec * 1000 });
  res.cookie('csrf', t.csrfToken, { ...base, httpOnly: false, path: '/', maxAge: env.refreshTtlSec * 1000 });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie('at', { path: '/' });
  res.clearCookie('rt', { path: '/api/auth' });
  res.clearCookie('csrf', { path: '/' });
}
