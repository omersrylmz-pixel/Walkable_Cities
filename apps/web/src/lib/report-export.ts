import { toCsv, type CsvValue } from './csv';
import { VIOLATION_LABELS, WORKFLOW_STATUS_LABELS, formatDateTime } from './format';
import type { ReportSummaryDto } from './types';

/** Tek bir dışa aktarmada en fazla bu kadar kayıt indirilir. */
export const REPORT_EXPORT_MAX_ROWS = 5_000;

export function analysisStatusLabel(status: ReportSummaryDto['analysisStatus']): string {
  switch (status) {
    case 'succeeded': return 'Tamamlandı';
    case 'failed': return 'Başarısız';
    case 'not_requested': return 'İstenmedi';
    case 'pending': return 'Bekliyor';
    case 'running': return 'Çalışıyor';
    case 'unknown': return 'Bilinmiyor';
    default: return 'Bilinmiyor';
  }
}

export const REPORT_CSV_HEADERS = [
  'İhbar No',
  'Takip kodu',
  'Operasyon durumu',
  'Sorumlu birim',
  'Bölge',
  'İhlal türü',
  'AI durumu',
  'Güven skoru',
  'Şiddet',
  'Enlem',
  'Boylam',
  'H3 hücresi',
  'Açıklama',
  'Yakalandı',
  'Alındı',
  'Görsel sayısı',
  'Karar',
  'Mükerrer kayıt',
] as const;

/** Panelde gösterilen özet kayıtları, belediye personeli için CSV'ye çevirir. */
export function buildReportsCsv(items: readonly ReportSummaryDto[]): string {
  const rows: CsvValue[][] = items.map((report) => [
    report.id,
    report.trackingCode,
    WORKFLOW_STATUS_LABELS[report.workflowStatus],
    report.assignedUnit,
    report.areaLabel,
    VIOLATION_LABELS[report.violationType],
    analysisStatusLabel(report.analysisStatus),
    report.confidenceScore,
    report.severity,
    report.location.latitude,
    report.location.longitude,
    report.h3.cell,
    report.description,
    formatDateTime(report.capturedAt),
    formatDateTime(report.receivedAt),
    report.imageCount,
    report.decision,
    report.duplicateOf,
  ]);

  return toCsv(REPORT_CSV_HEADERS, rows);
}
