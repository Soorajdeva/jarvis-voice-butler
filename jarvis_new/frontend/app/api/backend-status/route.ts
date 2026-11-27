import { NextResponse } from 'next/server';

export async function GET() {
  const backendUrl = process.env.JARVIS_NEW_URL;
  if (!backendUrl) {
    return NextResponse.json({
      status: 'standalone',
      message: 'JARVIS_NEW_URL binding not configured (running in local or standalone mode)',
      backendUrl: null,
    });
  }

  try {
    const targetUrl = new URL('/', backendUrl);
    const res = await fetch(targetUrl, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return NextResponse.json(
        {
          status: 'error',
          statusCode: res.status,
          message: `Backend service responded with HTTP ${res.status}`,
        },
        { status: 502 }
      );
    }
    const data = await res.json();
    return NextResponse.json({
      status: 'connected',
      backend: data,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        status: 'unreachable',
        message: err instanceof Error ? err.message : 'Failed to reach internal python service',
      },
      { status: 502 }
    );
  }
}
