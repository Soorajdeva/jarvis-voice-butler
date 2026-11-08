import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { deleteMemory, getMemory, updateMemory } from '@/lib/memory-db';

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
    const memory = getMemory(id);
    if (!memory) {
      return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, memory });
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

    const updated = updateMemory(id, {
      key: body.key,
      content: body.content,
      category: body.category,
      permanence: body.permanence,
      importance: body.importance,
      confidence: body.confidence,
      is_sensitive: body.is_sensitive,
      tags: body.tags,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, memory: updated });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed updating memory:', err);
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
    const success = deleteMemory(id);
    if (!success) {
      return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed deleting memory:', err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
