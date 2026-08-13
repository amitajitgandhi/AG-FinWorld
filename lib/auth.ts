export const AUTH_COOKIE_NAME = 'nwt_session';

/**
 * Computes the expected session cookie value: sha256(password + SESSION_SECRET).
 * Uses Web Crypto (available in both Node.js runtime and Edge middleware),
 * so this module works in both contexts without extra dependencies.
 */
export async function computeSessionToken(password: string, sessionSecret: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + sessionSecret);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function isValidSessionToken(token: string | undefined | null): Promise<boolean> {
  if (!token) return false;
  const appPassword = process.env.APP_PASSWORD;
  const sessionSecret = process.env.SESSION_SECRET;
  if (!appPassword || !sessionSecret) return false;
  const expected = await computeSessionToken(appPassword, sessionSecret);
  return token === expected;
}
