import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import {
  completeReminder,
  deleteReminder,
  getReminderById,
  snoozeReminder,
  updateReminder,
} from '@/lib/reminders-db';

export const dynamic = 'force-dynamic';

async function checkAuth() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  return sessionCookie?.value ? await verifySessionToken(sessionCookie.value) : null;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await checkAuth();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: Security clearance required.' },
        { status: 401 }
      );
    }

    const { id } = await params;
    const reminder = getReminderById(id);
    if (!reminder) {
      return NextResponse.json({ error: 'Reminder not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, reminder });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await checkAuth();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: Security clearance required.' },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await req.json();
    const action = body.action || 'edit';

    if (action === 'snooze') {
      const minutes = typeof body.minutes === 'number' ? body.minutes : 10;
      const updated = snoozeReminder(id, minutes);
      if (!updated) {
        return NextResponse.json({ error: 'Reminder not found.' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, reminder: updated });
    }

    if (action === 'complete') {
      const updated = completeReminder(id);
      if (!updated) {
        return NextResponse.json({ error: 'Reminder not found.' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, reminder: updated });
    }

    // Default: update details
    const { title, description, remind_at, category, priority, recurring } = body;
    const updated = updateReminder(id, {
      title,
      description,
      remind_at,
      category,
      priority,
      recurring,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Reminder not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, reminder: updated });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed updating reminder:', err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await checkAuth();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: Security clearance required.' },
        { status: 401 }
      );
    }

    const { id } = await params;
    const deleted = deleteReminder(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Reminder not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed deleting reminder:', err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
