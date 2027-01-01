import type {
  AnalyticsRange,
  AnalyticsResolution,
  AnalyticsStatusGroup,
  ApplyDecisionResult,
  AuditPage,
  DecisionThresholds,
  H3Analytics,
  ListReportsQuery,
  ManualDecision,
  MediaKind,
  Pagination,
  PrivacySettings,
  ReportDto,
  ReportStatus,
  ReportSummaryDto,
  ReviewQueueQuery,
  ReviewQueueResponse,
  SettingsMutationResult,
  StaffTimelineEvent,
  SystemAuditEntry,
  SystemAuditPage,
  SystemSettings,
  ViolationTypeMeta,
  WorkflowActionInput,
} from './types';

/**
 * Panel yalnızca sunucu tarafından API'ye bağlanır; tarayıcı CORS ile uğraşmaz.
 * Docker/Compose içinde `API_INTERNAL_URL=http://api:3000` kullanılabilir.
 */
const API_URL = (
  process.env.API_INTERNAL_URL ??
  process.env.API_BASE_URL ??
  'http://localhost:3001'
).replace(/\/+$/u, '');

const DEFAULT_TIMEOUT_MS = 10_000;
export const REPORT_PAGE_READ_CONCURRENCY = 4;

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface Envelope<T> {
  data: T;
}

interface ListEnvelopeWithPagination<T> extends Envelope<T[]> {
  pagination: Pagination;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const envelope = await requestEnvelope<T>(path, init);
  return envelope.data;
}

async function requestEnvelope<T>(path: string, init: RequestInit = {}): Promise<Envelope<T>> {
  return requestJson<Envelope<T>>(path, init);
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'bilinmeyen hata';
    throw new ApiError(
      503,
      'API_UNAVAILABLE',
      `API servisine ulaşılamadı (${API_URL}). Servisin çalıştığını kontrol edin. Ayrıntı: ${reason}`,
    );
  }

  if (!response.ok) {
    let code = `HTTP_${response.status}`;
    let message = `API isteği başarısız oldu (HTTP ${response.status})`;
    let details: ApiErrorDetail[] = [];

    try {
      const problem = (await response.json()) as {
        code?: string;
        detail?: string;
        errors?: ApiErrorDetail[];
      };
      code = problem.code ?? code;
      message = problem.detail ?? message;
      details = problem.errors ?? [];
    } catch {
      // Gövde JSON değilse varsayılan mesaj kullanılır.
    }

    throw new ApiError(response.status, code, message, details);
  }

  return (await response.json()) as T;
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export function getApiBaseUrl(): string {
  return API_URL;
}

/** API'nin yönetici uçları için panel oturumundaki kullanıcıyı taşır. */
function actorHeader(actorId: string): Record<string, string> {
  return { 'x-actor-id': actorId };
}

export async function getMeta(): Promise<{
  violationTypes: ViolationTypeMeta[];
  thresholds: DecisionThresholds;
}> {
  return request('/v1/meta');
}

export async function getSettings(actorId: string): Promise<SystemSettings> {
  return request('/v1/settings', { headers: actorHeader(actorId) });
}

export async function updateThresholds(
  actorId: string,
  input: { autoAccept: number; manualReview: number },
): Promise<SettingsMutationResult> {
  return request('/v1/settings/thresholds', {
    method: 'PATCH',
    headers: actorHeader(actorId),
    body: JSON.stringify(input),
  });
}

export async function updatePrivacy(
  actorId: string,
  input: PrivacySettings,
): Promise<SettingsMutationResult> {
  return request('/v1/settings/privacy', {
    method: 'PATCH',
    headers: actorHeader(actorId),
    body: JSON.stringify(input),
  });
}

export async function getSystemAudit(
  actorId: string,
  options: { limit?: number; offset?: number } = {},
): Promise<SystemAuditPage> {
  const envelope = await requestJson<ListEnvelopeWithPagination<SystemAuditEntry>>(
    `/v1/settings/audit${toQuery({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
    })}`,
    { headers: actorHeader(actorId) },
  );

  return {
    items: envelope.data,
    total: envelope.pagination.total,
    limit: envelope.pagination.limit,
    offset: envelope.pagination.offset,
  };
}

export async function getH3Analytics(query: {
  resolution?: AnalyticsResolution;
  range?: AnalyticsRange;
  violationType?: ViolationTypeMeta['code'];
  statusGroup?: AnalyticsStatusGroup;
}): Promise<H3Analytics> {
  return request(
    `/v1/analytics/h3${toQuery({
      resolution: query.resolution,
      range: query.range,
      violationType: query.violationType,
      statusGroup: query.statusGroup,
    })}`,
  );
}

export async function listReports(
  query: ListReportsQuery = {},
): Promise<{ items: ReportSummaryDto[]; pagination: Pagination }> {
  const envelope = await requestJson<ListEnvelopeWithPagination<ReportSummaryDto>>(
    `/v1/reports${toQuery({
      status: query.status,
      violationType: query.violationType,
      workflowStatus: query.workflowStatus,
      search: query.search,
      sort: query.sort,
      minScore: query.minScore,
      maxScore: query.maxScore,
      from: query.from,
      to: query.to,
      limit: query.limit ?? 20,
      offset: query.offset ?? 0,
    })}`,
  );
  return { items: envelope.data, pagination: envelope.pagination };
}

export async function getReport(id: string): Promise<ReportDto> {
  return request(`/v1/reports/${encodeURIComponent(id)}`);
}

/** Personel zaman çizelgesi (iç notlar dahil). */
export async function listReportEvents(reportId: string): Promise<StaffTimelineEvent[]> {
  return request(`/v1/reports/${encodeURIComponent(reportId)}/events`);
}

/** Operasyon durumunu ilerletir; vatandaş zaman çizelgesine yansır. */
export async function advanceWorkflow(
  reportId: string,
  input: WorkflowActionInput,
): Promise<ReportDto> {
  return request(`/v1/reports/${encodeURIComponent(reportId)}/workflow`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function getReviewQueue(query: ReviewQueueQuery = {}): Promise<ReviewQueueResponse> {
  const body = await requestJson<{
    data: ReportSummaryDto[];
    pagination: Pagination;
    thresholds: ReviewQueueResponse['thresholds'];
  }>(
    `/v1/review-queue${toQuery({
      violationType: query.violationType,
      minScore: query.minScore,
      maxScore: query.maxScore,
      limit: query.limit ?? 20,
      offset: query.offset ?? 0,
    })}`,
  );
  return {
    items: body.data,
    total: body.pagination.total,
    limit: body.pagination.limit,
    offset: body.pagination.offset,
    thresholds: body.thresholds,
  };
}

export async function getAudit(
  reportId: string,
  options: { limit?: number; offset?: number } = {},
): Promise<AuditPage> {
  const envelope = await requestJson<ListEnvelopeWithPagination<AuditPage['items'][number]>>(
    `/v1/reports/${encodeURIComponent(reportId)}/audit${toQuery({
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
    })}`,
  );
  return {
    items: envelope.data,
    total: envelope.pagination.total,
    limit: envelope.pagination.limit,
    offset: envelope.pagination.offset,
  };
}

export async function applyDecision(
  reportId: string,
  input: { decision: ManualDecision; note?: string; actorId?: string; override?: boolean },
): Promise<ApplyDecisionResult> {
  return request(`/v1/reports/${encodeURIComponent(reportId)}/decision`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

/**
 * Sayfalı listeyi toplayarak tek bir diziye indirger. API tek istekte en çok
 * 100 kayıt döndürür; üst sınır yapılandırılabilir (harita için varsayılan
 * 2.000, CSV dışa aktarma için 5.000).
 *
 * Filtreler (`status`, `violationType`, `from`/`to`, skor aralığı) sunucu
 * tarafında uygulanır; böylece kayıt sınırı dolmadan önce alakasız kayıtlar
 * elenmez.
 */
export async function getAllReportSummaries(
  maxRecords = 2_000,
  filters: Omit<ListReportsQuery, 'limit' | 'offset'> = {},
): Promise<ReportSummaryDto[]> {
  const pageSize = 100;
  const maxPages = Math.max(1, Math.ceil(maxRecords / pageSize));
  const baseQuery = { ...filters, sort: filters.sort ?? 'recent' };

  const first = await listReports({ ...baseQuery, limit: pageSize, offset: 0 });
  const items = [...first.items];
  const pages = Math.min(maxPages, Math.ceil(first.pagination.total / pageSize));

  for (let start = 1; start < pages; start += REPORT_PAGE_READ_CONCURRENCY) {
    const batch = Array.from(
      { length: Math.min(REPORT_PAGE_READ_CONCURRENCY, pages - start) },
      (_, index) => listReports({ ...baseQuery, limit: pageSize, offset: (start + index) * pageSize }),
    );
    const results = await Promise.all(batch);
    for (const result of results) items.push(...result.items);
  }

  return items.slice(0, maxRecords);
}

/**
 * Birden çok durumu tek listede toplar. Haritada durum grubu seçildiğinde
 * nokta katmanının H3 yoğunluğuyla aynı kayıtları göstermesini sağlar.
 * Sonuçlar yakalanma zamanına göre yeniden sıralanıp üst sınırla kesilir.
 */
export async function getAllReportSummariesForStatuses(
  maxRecords: number,
  filters: Omit<ListReportsQuery, 'limit' | 'offset' | 'status'>,
  statuses: readonly ReportStatus[],
): Promise<ReportSummaryDto[]> {
  if (statuses.length === 0) {
    return getAllReportSummaries(maxRecords, filters);
  }

  const groups = await Promise.all(
    statuses.map((status) => getAllReportSummaries(maxRecords, { ...filters, status })),
  );

  return groups
    .flat()
    .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))
    .slice(0, maxRecords);
}

/** Görsel proxy'si için API yanıtını olduğu gibi döndürür. */
export async function fetchReportImage(id: string, kind: MediaKind): Promise<Response> {
  return fetch(`${API_URL}/v1/reports/${encodeURIComponent(id)}/images/${kind}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
}
