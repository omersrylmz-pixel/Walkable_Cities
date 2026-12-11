import { NextResponse } from 'next/server';

import { getSessionUser } from '@/lib/auth/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AI_URL = (
  process.env.AI_SERVICE_URL ??
  process.env.EXPO_PUBLIC_AI_URL ??
  'http://localhost:8001'
).replace(/\/+$/u, '');

/** Yüklü model durumu (backend, sürüm, sınıf şeması). */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Oturum gerekli' }, { status: 401 });
  }

  try {
    const response = await fetch(`${AI_URL}/v1/models`, {
      signal: AbortSignal.timeout(10_000),
    });
    const text = await response.text();
    return new NextResponse(text, {
      status: response.status,
      headers: {
        'content-type': response.headers.get('content-type') ?? 'application/json',
      },
    });
  } catch {
    return NextResponse.json({ error: 'AI servisine ulaşılamadı' }, { status: 502 });
  }
}
