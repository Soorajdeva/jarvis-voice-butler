import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { addSubtask, deleteSubtask, getTask, toggleSubtask } from '@/lib/tasks-db';

export const dynamic = 'force-dynamic';

async function checkAuth() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  return sessionCookie?.value ? await verifySessionToken(sessionCookie.value) : null;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
    const { title } = body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return NextResponse.json({ error: 'Subtask title is required.' }, { status: 400 });
    }

    const subtask = addSubtask(id, title.trim());
    const task = getTask(id);
    return NextResponse.json({ ok: true, subtask, task });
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
    const { subtask_id, is_completed } = body;

    if (!subtask_id) {
      return NextResponse.json({ error: 'subtask_id is required.' }, { status: 400 });
    }

    const subtask = toggleSubtask(subtask_id, is_completed);
    const task = getTask(id);
    return NextResponse.json({ ok: true, subtask, task });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await checkAuth();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: Security clearance required.' },
        { status: 401 }
      );
    }

    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const subtask_id = searchParams.get('subtask_id');

    if (!subtask_id) {
      return NextResponse.json({ error: 'subtask_id query is required.' }, { status: 400 });
    }

    deleteSubtask(subtask_id);
    const task = getTask(id);
    return NextResponse.json({ ok: true, task });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
