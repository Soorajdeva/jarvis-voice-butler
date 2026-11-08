import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { createBackup, restoreBackup } from '@/lib/memory-db';

export const dynamic = 'force-dynamic';

async function checkAuth() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  return sessionCookie?.value ? await verifySessionToken(sessionCookie.value) : null;
}

export async function GET() {
  try {
    const user = await checkAuth();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: Security clearance required.' },
        { status: 401 }
      );
    }

    const backup = createBackup();
    return new NextResponse(JSON.stringify(backup, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="jarvis-backup-${Date.now()}.json"`,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await checkAuth();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: Security clearance required.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { backup_data, merge_mode = 'merge' } = body;

    if (!backup_data || typeof backup_data !== 'object') {
      return NextResponse.json(
        { error: 'Valid backup_data payload is required.' },
        { status: 400 }
      );
    }

    const result = restoreBackup(backup_data, merge_mode);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed restoring backup:', err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
