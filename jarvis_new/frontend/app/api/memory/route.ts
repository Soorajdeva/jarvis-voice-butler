import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { type Memory, listMemories, remember } from '@/lib/memory-db';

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
    const category = searchParams.get('category') || undefined;
    const search = searchParams.get('search') || undefined;
    const permanence = searchParams.get('permanence') || undefined;
    const includeSensitive = searchParams.get('include_sensitive') !== 'false';

    const memories = listMemories({ category, search, permanence, includeSensitive });
    return NextResponse.json({ ok: true, memories });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed fetching memories:', err);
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
      key,
      content,
      category,
      permanence,
      importance,
      confidence,
      is_sensitive,
      source,
      tags,
    } = body;

    if (!key || typeof key !== 'string' || !key.trim()) {
      return NextResponse.json({ error: 'Memory key or topic is required.' }, { status: 400 });
    }

    if (!content || typeof content !== 'string' || !content.trim()) {
      return NextResponse.json({ error: 'Memory content cannot be empty.' }, { status: 400 });
    }

    const mem = remember({
      key,
      content,
      category: category as Memory['category'],
      permanence: permanence as Memory['permanence'],
      importance: importance as Memory['importance'],
      confidence: typeof confidence === 'number' ? confidence : 1.0,
      is_sensitive: Boolean(is_sensitive),
      source: source || 'manual',
      tags: Array.isArray(tags) ? tags : [],
    });

    return NextResponse.json({ ok: true, memory: mem }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Failed storing memory:', err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
