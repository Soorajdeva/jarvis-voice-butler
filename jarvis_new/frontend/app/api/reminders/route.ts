import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { type ReminderView, createReminder, listReminders } from '@/lib/reminders-db';

export const dynamic = 'force-dynamic';

async function checkAuth() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  return sessionCookie?.value ? await verifySessionToken(sessionCookie.value) : null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await checkAuth();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: Security clearance required.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const view = (searchParams.get('view') || 'all') as ReminderView;
    const category = searchParams.get('category') || undefined;
    const priority = searchParams.get('priority') || undefined;
    const search = searchParams.get('search') || undefined;

    const reminders = listReminders({ view, category, priority, search });
    return NextResponse.json({ ok: true, reminders });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed fetching reminders:', err);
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
    const { title, remind_at, description, category, priority, recurring } = body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return NextResponse.json({ error: 'Reminder title is required.' }, { status: 400 });
    }

    if (!remind_at || typeof remind_at !== 'string') {
      return NextResponse.json(
        { error: 'Valid remind_at ISO timestamp is required.' },
        { status: 400 }
      );
    }

    const reminder = createReminder({
      title,
      remind_at,
      description,
      category,
      priority,
      recurring,
    });

    return NextResponse.json({ ok: true, reminder }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed creating reminder:', err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
