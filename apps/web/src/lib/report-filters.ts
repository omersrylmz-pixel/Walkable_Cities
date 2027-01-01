import {
  REPORT_STATUSES,
  VIOLATION_TYPES,
  WORKFLOW_STATUSES,
  type ListSort,
  type ReportStatus,
  type ViolationType,
  type WorkflowStatus,
} from './types';

/** Sayfa ve CSV dışa aktarma tarafından paylaşılan ihbar filtreleri. */
export interface ReportFilters {
  status?: ReportStatus;
  violationType?: ViolationType;
  workflowStatus?: WorkflowStatus;
  /** Takip kodu, parçası veya ihbar kimliği. */
  search?: string;
  sort: ListSort;
  minScore?: number;
  maxScore?: number;
}
const REPORT_LIST_KEYS = ['status', 'violationType', 'workflowStatus', 'search', 'sort', 'minScore', 'maxScore'] as const;
export function buildReportListHref(filters: ReportFilters, offset = 0): string {
  const query = new URLSearchParams();
  for (const key of REPORT_LIST_KEYS) { const value = filters[key]; if (value !== undefined && value !== '' && !(key === 'sort' && value === 'recent')) query.set(key, String(value)); }
  if (offset > 0) query.set('offset', String(offset));
  const encoded = query.toString(); return encoded ? `/reports?${encoded}` : '/reports';
}
export function reportDetailHref(id: string, filters: ReportFilters, offset = 0): string {
  const query = buildReportListHref(filters, offset).split('?')[1];
  return query ? `/reports/${encodeURIComponent(id)}?${query}` : `/reports/${encodeURIComponent(id)}`;
}

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function pickStatus(value: string | undefined): ReportStatus | undefined {
  return value && (REPORT_STATUSES as readonly string[]).includes(value)
    ? (value as ReportStatus)
    : undefined;
}

export function pickViolation(value: string | undefined): ViolationType | undefined {
  return value && (VIOLATION_TYPES as readonly string[]).includes(value)
    ? (value as ViolationType)
    : undefined;
}

export function pickSort(value: string | undefined): ListSort {
  return value === 'score' ? 'score' : 'recent';
}

export function pickWorkflowStatus(value: string | undefined): WorkflowStatus | undefined {
  return value && (WORKFLOW_STATUSES as readonly string[]).includes(value)
    ? (value as WorkflowStatus)
    : undefined;
}

/** Arama metnini API sınırlarına sığdırır; çok kısa girdiler yok sayılır. */
export function pickSearch(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.length < 2) return undefined;
  return trimmed.slice(0, 40);
}

export function pickScore(value: string | undefined): number | undefined {
  const raw = value?.trim();
  if (!raw || !/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/u.test(raw)) return undefined;
  const parsed = Number(raw.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return undefined;
  return parsed;
}

export function pickOffset(value: string | undefined): number {
  if (!value || !/^\d+$/u.test(value)) return 0;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) return 0;
  return parsed;
}

/**
 * Adres çubuğu veya sorgu dizesindeki ham değerlerden doğrulanmış filtre
 * üretir. Geçersiz değerler sessizce yok sayılır; böylece elle düzenlenen
 * bağlantılar API'de 422 hatasına yol açmaz.
 */
export function parseReportFilters(get: (key: string) => string | undefined): ReportFilters {
  const minScore = pickScore(get('minScore'));
  const maxScore = pickScore(get('maxScore'));
  return {
    status: pickStatus(get('status')),
    violationType: pickViolation(get('violationType')),
    workflowStatus: pickWorkflowStatus(get('workflowStatus')),
    search: pickSearch(get('search')),
    sort: pickSort(get('sort')),
    minScore: minScore !== undefined && maxScore !== undefined && minScore > maxScore ? maxScore : minScore,
    maxScore: minScore !== undefined && maxScore !== undefined && minScore > maxScore ? minScore : maxScore,
  };
}
