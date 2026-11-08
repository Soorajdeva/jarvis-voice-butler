import { type NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  checkLockout,
  recordFailedAttempt,
  resetLockout,
  signSessionToken,
} from '@/lib/auth';
import { hasAdminAccount, verifyAdminCredentials } from '@/lib/auth-db';

function getClientIdentifier(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }
  return 'default-client';
}

export async function POST(req: NextRequest) {
  try {
    // 1. Check if an administrator account has been created
    if (!hasAdminAccount()) {
      return NextResponse.json(
        {
          error: 'No administrator account configured. Please complete initial setup first.',
          setupRequired: true,
        },
        { status: 400 }
      );
    }

    const clientId = getClientIdentifier(req);

    // 2. Check account lockout state
    const lockout = checkLockout(clientId);
    if (lockout.locked) {
      return NextResponse.json(
        {
          error: `Security lockout active. Too many failed attempts. Try again in ${lockout.remainingSeconds} seconds.`,
          locked: true,
          remainingSeconds: lockout.remainingSeconds,
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const rememberMe = Boolean(body.rememberMe);

    if (!username || !password) {
      return NextResponse.json({ error: 'Username and password are required.' }, { status: 400 });
    }

    // 3. Verify credentials against hashed backend database
    const verifyResult = await verifyAdminCredentials(username, password);

    if (!verifyResult.success || !verifyResult.username) {
      const attemptResult = recordFailedAttempt(clientId);
      if (attemptResult.locked) {
        return NextResponse.json(
          {
            error: `Security lockout activated. Too many failed attempts. Try again in ${attemptResult.remainingSeconds} seconds.`,
            locked: true,
            remainingSeconds: attemptResult.remainingSeconds,
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          error: `Invalid credentials. ${attemptResult.attemptsLeft} attempt(s) remaining before security lockout.`,
          attemptsLeft: attemptResult.attemptsLeft,
        },
        { status: 401 }
      );
    }

    // 4. Clear failed attempts upon successful login
    resetLockout(clientId);

    // 5. Generate secure JWT and set HTTP-only cookie
    const { token, maxAgeSeconds } = await signSessionToken(verifyResult.username, rememberMe);

    const response = NextResponse.json({
      success: true,
      user: { username: verifyResult.username },
    });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: maxAgeSeconds,
      path: '/',
    });

    return response;
  } catch (error) {
    console.error('Authentication error:', error);
    return NextResponse.json(
      { error: 'Internal authentication error. Please try again.' },
      { status: 500 }
    );
  }
}
