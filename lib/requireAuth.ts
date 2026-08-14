import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, isValidSessionToken } from './auth';

/** Returns null if the request is authenticated, otherwise a 401 response
 * to return immediately from the route handler. Belt-and-suspenders check
 * in addition to middleware.ts. */
export async function requireAuth(): Promise<NextResponse | null> {
  const token = cookies().get(AUTH_COOKIE_NAME)?.value;
  const valid = await isValidSessionToken(token);
  if (!valid) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}
