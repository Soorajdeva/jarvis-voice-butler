import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { archiveTask, completeTask, deleteTask, getTask, updateTask } from '@/lib/tasks-db';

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
    const task = getTask(id);
    if (!task) {
      return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, task });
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

    if (action === 'complete') {
      const completed = completeTask(id);
      if (!completed) {
        return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, task: completed });
    }

    if (action === 'archive') {
      const isArchived = body.is_archived !== undefined ? Boolean(body.is_archived) : true;
      const updated = archiveTask(id, isArchived);
      if (!updated) {
        return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, task: updated });
    }

    // Default: Edit task fields
    const { title, description, project_id, category, priority, status, due_date, recurring } =
      body;

    const updated = updateTask(id, {
      title,
      description,
      project_id,
      category,
      priority,
      status,
      due_date,
      recurring,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, task: updated });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed updating task:', err);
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
    const success = deleteTask(id);
    if (!success) {
      return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed deleting task:', err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
