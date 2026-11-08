import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { type TaskView, createTask, listTasks } from '@/lib/tasks-db';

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
    const view = (searchParams.get('view') || 'all') as TaskView;
    const project_id = searchParams.get('project_id') || undefined;
    const category = searchParams.get('category') || undefined;
    const priority = searchParams.get('priority') || undefined;
    const search = searchParams.get('search') || undefined;
    const is_archived = searchParams.get('is_archived') === 'true';
    const sort_by = (searchParams.get('sort_by') || 'due_date') as
      'due_date' | 'priority' | 'title' | 'created_at';
    const sort_order = (searchParams.get('sort_order') || 'asc') as 'asc' | 'desc';

    const tasks = listTasks({
      view,
      project_id,
      category,
      priority,
      search,
      is_archived,
      sort_by,
      sort_order,
    });

    return NextResponse.json({ ok: true, tasks });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed fetching tasks:', err);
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
    const {
      title,
      description,
      project_id,
      project_name,
      category,
      priority,
      due_date,
      recurring,
      subtasks,
      create_reminder,
      reminder_time,
    } = body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return NextResponse.json({ error: 'Task title is required.' }, { status: 400 });
    }

    const task = createTask({
      title,
      description,
      project_id,
      project_name,
      category,
      priority,
      due_date,
      recurring,
      subtasks,
      create_reminder,
      reminder_time,
    });

    return NextResponse.json({ ok: true, task }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed creating task:', err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
