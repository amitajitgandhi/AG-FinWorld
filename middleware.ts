import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, isValidSessionToken } from './lib/auth';

export const config = {
  matcher: [
    /*
     * Match all paths except:
     * - /login
     * - /api/auth (login/logout endpoints)
     * - Next.js internals and static assets
     */
    '/((?!login|api/auth|_next/static|_next/image|favicon.ico).*)',
  ],
};

export async function middleware(req: NextRequest) {
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const valid = await isValidSessionToken(token);

  if (!valid) {
    if (req.nextUrl.pathname.startsWith('/api')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('next', req.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}
