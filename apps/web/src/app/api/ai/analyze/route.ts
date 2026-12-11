import { NextResponse, type NextRequest } from 'next/server';

import { getSessionUser } from '@/lib/auth/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AI_URL = (
  process.env.AI_SERVICE_URL ??
  process.env.EXPO_PUBLIC_AI_URL ??
  'http://localhost:8001'
).replace(/\/+$/u, '');

/** Panelden yüklenen görseli AI servisine iletir (tarayıcı CORS'una takılmadan). */
export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Oturum gerekli' }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Geçersiz form verisi' }, { status: 400 });
  }

  const image = form.get('image');
  if (!(image instanceof File)) {
    return NextResponse.json({ error: 'Görsel gerekli' }, { status: 400 });
  }

  const body = new FormData();
  body.append('image', image, image.name || 'upload.jpg');
  body.append('includeMask', 'false');

  try {
    const response = await fetch(`${AI_URL}/v1/analyze`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(30_000),
    });
    const text = await response.text();
    return new NextResponse(text, {
      status: response.status,
      headers: {
        'content-type': response.headers.get('content-type') ?? 'application/json',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'AI servisine ulaşılamadı. Servisin çalıştığını kontrol edin.' },
      { status: 502 },
    );
  }
}
