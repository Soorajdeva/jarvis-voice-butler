import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE_NAME = 'jarvis_session';

// Max failed login attempts before lockout
const MAX_ATTEMPTS = 5;
// Lockout duration: 5 minutes in milliseconds
const LOCKOUT_DURATION_MS = 5 * 60 * 1000;

interface LockoutRecord {
  attempts: number;
  lockedUntil: number | null;
}

// In-memory lockout tracking keyed by client IP or identifier
const lockoutMap = new Map<string, LockoutRecord>();

function getAuthSecretKey(): Uint8Array {
  const secret =
    process.env.JARVIS_AUTH_SECRET ||
    'default_jarvis_stark_industries_secret_key_change_in_production_2026';
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(
  username: string,
  rememberMe: boolean
): Promise<{ token: string; maxAgeSeconds: number }> {
  const secretKey = getAuthSecretKey();
  // 30 days if rememberMe, 24 hours otherwise
  const maxAgeSeconds = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
  const expirationTime = rememberMe ? '30d' : '24h';

  const token = await new SignJWT({ username, role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expirationTime)
    .sign(secretKey);

  return { token, maxAgeSeconds };
}

export async function verifySessionToken(token: string): Promise<{ username: string } | null> {
  try {
    const secretKey = getAuthSecretKey();
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ['HS256'],
    });

    if (typeof payload.username === 'string') {
      return { username: payload.username };
    }
    return null;
  } catch {
    return null;
  }
}

export function checkLockout(identifier: string): { locked: boolean; remainingSeconds: number } {
  const record = lockoutMap.get(identifier);
  if (!record || !record.lockedUntil) {
    return { locked: false, remainingSeconds: 0 };
  }

  const now = Date.now();
  if (now >= record.lockedUntil) {
    // Lockout expired, reset
    lockoutMap.delete(identifier);
    return { locked: false, remainingSeconds: 0 };
  }

  const remainingSeconds = Math.ceil((record.lockedUntil - now) / 1000);
  return { locked: true, remainingSeconds };
}

export function recordFailedAttempt(identifier: string): {
  locked: boolean;
  remainingSeconds: number;
  attemptsLeft: number;
} {
  const now = Date.now();
  let record = lockoutMap.get(identifier);

  if (!record || (record.lockedUntil && now >= record.lockedUntil)) {
    record = { attempts: 0, lockedUntil: null };
  }

  record.attempts += 1;

  if (record.attempts >= MAX_ATTEMPTS) {
    record.lockedUntil = now + LOCKOUT_DURATION_MS;
    lockoutMap.set(identifier, record);
    return {
      locked: true,
      remainingSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      attemptsLeft: 0,
    };
  }

  lockoutMap.set(identifier, record);
  return {
    locked: false,
    remainingSeconds: 0,
    attemptsLeft: MAX_ATTEMPTS - record.attempts,
  };
}

export function resetLockout(identifier: string): void {
  lockoutMap.delete(identifier);
}
