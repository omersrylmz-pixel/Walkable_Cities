import { Platform } from 'react-native';

import { API_URL, APP_VERSION } from './config';
import type {
  CreateReportResponse,
  NearbyReport,
  PublicReport,
  QueueItem,
} from './types';

/**
 * API'den dönen hata. `retryable` false ise istek aynı gövdeyle tekrar
 * denenmemelidir (doğrulama hatası gibi).
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly retryable: boolean,
    readonly code: string | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Ağ/timeout hataları yeniden denenebilir; 4xx hataları genellikle değildir. */
function isRetryableStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

/**
 * İhbarı `multipart/form-data` olarak gönderir.
 * Sunucu idempotent olduğu için aynı `clientReportId` ile tekrar denemek güvenlidir.
 */
export async function postReport(item: QueueItem): Promise<CreateReportResponse['data']> {
  const form = new FormData();

  form.append(
    'report',
    JSON.stringify({
      clientReportId: item.clientReportId,
      violationType: item.violationType,
      capturedAt: item.capturedAt,
      location: {
        latitude: item.latitude,
        longitude: item.longitude,
        accuracyM: item.accuracyM,
        source: item.gpsSource ?? 'device',
      },
      device: {
        platform: detectPlatform(),
        appVersion: APP_VERSION,
        clockDriftSeconds: item.clockDriftSeconds ?? undefined,
      },
      description: item.description ?? undefined,
      addressText: item.addressText ?? undefined,
      source: Platform.OS === 'web' ? 'web' : 'mobile',
    }),
  );

  // React Native FormData dosya parçası: { uri, name, type }
  await appendImage(form, item);

  let response: Response;
  try {
    response = await fetch(`${API_URL}/v1/reports`, {
      method: 'POST',
      body: form,
      headers: { accept: 'application/json' },
    });
  } catch (error) {
    throw new ApiError(
      `Sunucuya ulaşılamadı: ${describeError(error)}`,
      null,
      true,
      'NETWORK_ERROR',
    );
  }

  const payload = await safeJson(response);

  if (!response.ok) {
    const detail =
      (payload as { detail?: string } | null)?.detail ?? `HTTP ${response.status}`;
    const code = (payload as { code?: string } | null)?.code ?? null;
    throw new ApiError(detail, response.status, isRetryableStatus(response.status), code);
  }

  const data = (payload as CreateReportResponse | null)?.data;
  if (!data?.id) {
    throw new ApiError('Sunucu yanıtı beklenen biçimde değil', response.status, true);
  }

  return data;
}

/**
 * Görseli multipart gövdesine ekler.
 *
 * React Native `{ uri, name, type }` nesnesini kabul eder; tarayıcı FormData'sı
 * ise gerçek bir `Blob`/`File` bekler. Web'de kuyrukta saklanan data URL
 * `fetch` ile Blob'a çevrilir, böylece aynı gönderim yolu iki platformda çalışır.
 */
async function appendImage(form: FormData, item: QueueItem): Promise<void> {
  const filename = `${item.clientReportId}.jpg`;

  if (Platform.OS !== 'web') {
    form.append('image', {
      uri: item.imageUri,
      name: filename,
      type: item.mimeType,
    } as unknown as Blob);
    return;
  }

  let blob: Blob;
  try {
    const response = await fetch(item.imageUri);
    blob = await response.blob();
  } catch (error) {
    throw new ApiError(
      `Görsel okunamadı: ${describeError(error)}`,
      null,
      false,
      'IMAGE_READ_FAILED',
    );
  }

  form.append('image', blob, filename);
}

/**
 * Sunucu `Date` başlığı ile cihaz saati arasındaki farkı saniye cinsinden
 * ölçer. Başlık saniye çözünürlüğündedir; ağ gecikmesi hesaba katılmaz.
 */
export async function measureClockDriftSeconds(): Promise<number | null> {
  try {
    const response = await fetch(`${API_URL}/health`, { method: 'GET' });
    const header = response.headers.get('date');
    if (!header) {
      return null;
    }

    const serverMs = Date.parse(header);
    if (Number.isNaN(serverMs)) {
      return null;
    }

    return Math.round((serverMs - Date.now()) / 1000);
  } catch {
    return null;
  }
}

/** Harita için yakındaki kamuya açık ihbarları getirir. */
export async function getNearbyReports(input: {
  latitude: number;
  longitude: number;
  filter?: 'all' | 'open' | 'resolved';
  radiusM?: number;
  windowDays?: number;
}): Promise<NearbyReport[]> {
  const params = new URLSearchParams({
    latitude: String(input.latitude),
    longitude: String(input.longitude),
    filter: input.filter ?? 'all',
    radiusM: String(input.radiusM ?? 300),
    windowDays: String(input.windowDays ?? 30),
    limit: '60',
  });

  const payload = await getJson(`/v1/public/reports/nearby?${params.toString()}`);
  return (payload as { data?: { items?: NearbyReport[] } }).data?.items ?? [];
}

/** Takip koduyla ihbar durumunu ve zaman çizelgesini getirir. */
export async function getPublicReport(trackingCode: string): Promise<PublicReport | null> {
  const encoded = encodeURIComponent(trackingCode.trim());
  try {
    const payload = await getJson(`/v1/public/reports/${encoded}`);
    return (payload as { data?: PublicReport }).data ?? null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

async function getJson(path: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: { accept: 'application/json' },
    });
  } catch (error) {
    throw new ApiError(
      `Sunucuya ulaşılamadı: ${describeError(error)}`,
      null,
      true,
      'NETWORK_ERROR',
    );
  }

  const payload = await safeJson(response);
  if (!response.ok) {
    const detail = (payload as { detail?: string } | null)?.detail ?? `HTTP ${response.status}`;
    throw new ApiError(detail, response.status, isRetryableStatus(response.status));
  }
  return payload;
}

function detectPlatform(): 'android' | 'ios' | 'web' | 'unknown' {
  const os = Platform.OS;
  if (os === 'android' || os === 'ios' || os === 'web') {
    return os;
  }
  return 'unknown';
}

async function safeJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : 'bilinmeyen hata';
}
