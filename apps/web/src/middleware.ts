import { NextResponse, type NextRequest } from 'next/server';
import { PROTECTED_PREFIXES as PROTECTED } from '@/constants';

/**
 * Edge guard: protected pages need the short-lived `at` cookie. Without it the user goes through
 * /refresh, which rotates the httpOnly refresh token (scoped to /api/auth) or falls back to /login.
 * Also forwards the current path so Server Components can build redirect targets.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isProtected = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isProtected && !req.cookies.get('at')) {
    const url = req.nextUrl.clone();
    url.pathname = '/refresh';
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  const headers = new Headers(req.headers);
  headers.set('x-pathname', pathname + search);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ['/((?!api|socket.io|_next/static|_next/image|favicon.ico).*)'] };
