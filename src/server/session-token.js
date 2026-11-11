import { createHmac, timingSafeEqual } from 'node:crypto';

// Stateless session token: base64url(claims) + '.' + HMAC-SHA256(claims, SESSION_SECRET).
// No server-side session store, so a server restart does not log users out. Tokens expire after 24 hours.
const sessionLifetimeMs = 86_400_000;
const tokenPattern = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/;

function signingKey() {
  const value = process.env.SESSION_SECRET?.trim();
  return value && value.length >= 32 && !value.startsWith('replace_') ? value : null;
}

function sign(payload, key) {
  return createHmac('sha256', key).update(payload).digest('base64url');
}

// Returns null when SESSION_SECRET is not configured.
export function issueSessionToken({ email, role }) {
  const key = signingKey();
  if (!key) return null;
  const payload = Buffer.from(JSON.stringify({ e: email, r: role, x: Date.now() + sessionLifetimeMs })).toString('base64url');
  return payload + '.' + sign(payload, key);
}

// Returns { email, role } for a correctly signed, unexpired token; otherwise null.
export function readSessionToken(token) {
  const key = signingKey();
  const match = typeof token === 'string' ? tokenPattern.exec(token) : null;
  if (!key || !match) return null;
  const [, payload, signature] = match;
  const expected = Buffer.from(sign(payload, key));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  let claims;
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof claims?.e !== 'string' || typeof claims?.x !== 'number' || claims.x <= Date.now()) return null;
  return { email: claims.e, role: claims.r === 'admin' ? 'admin' : 'user' };
}
