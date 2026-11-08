import { type NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { hasAdminAccount } from '@/lib/auth-db';

export async function GET(req: NextRequest) {
  const isSetupRequired = !hasAdminAccount();
  const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME);

  if (!sessionCookie || !sessionCookie.value) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      setupRequired: isSetupRequired,
    });
  }

  const user = await verifySessionToken(sessionCookie.value);
  if (!user) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      setupRequired: isSetupRequired,
    });
  }

  return NextResponse.json({
    authenticated: true,
    user: { username: user.username },
    setupRequired: false,
  });
}
