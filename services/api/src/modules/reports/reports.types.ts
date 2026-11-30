import type { ReportIntegrity } from '../../shared/integrity.js';

export const VIOLATION_TYPES = [
  'kaldirim_isgali',
  'yaya_gecidi_ihlali',
  'sabit_engel',
  'yuzey_bozulmasi',
  'gecici_engel',
] as const;

export type ViolationType = (typeof VIOLATION_TYPES)[number];

export const REPORT_STATUSES = [
  'draft',
  'queued',
  'processing',
  'auto_approved',
  'pending_review',
  'auto_rejected',
  'approved',
  'rejected',
  'failed',
] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number];

/**
 * Operasyon durumu: sahadaki çözüm sürecini anlatır. AI inceleme durumu
 * (`ReportStatus`) ile karıştırılmamalıdır; `auto_approved` çözüldü demek değildir.
 */
export const WORKFLOW_STATUSES = [
  'received',
  'under_review',
  'assigned',
  'in_progress',
  'resolved',
  'closed',
  'duplicate',
] as const;

export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

/** Vatandaşa gösterilen sade durum etiketleri. */
export const CITIZEN_STATUS_LABELS: Record<WorkflowStatus, string> = {
  received: 'Alındı',
  under_review: 'İnceleniyor',
  assigned: 'Ekibe atandı',
  in_progress: 'Çalışma başladı',
  resolved: 'Çözüldü',
  closed: 'Kapatıldı',
  duplicate: 'Birleştirildi',
};

export function citizenStatusLabel(status: WorkflowStatus): string {
  return CITIZEN_STATUS_LABELS[status];
}

export const DECISION_OUTCOMES = [
  'auto_accept',
  'manual_review',
  'auto_reject',
  'manual_accept',
  'manual_reject',
] as const;

export type DecisionOutcome = (typeof DECISION_OUTCOMES)[number];

export const GPS_SOURCES = ['device', 'exif', 'manual'] as const;
export type GpsSource = (typeof GPS_SOURCES)[number];

export const MEDIA_KINDS = ['original', 'anonymized', 'thumbnail'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export interface ReportImageDto {
  id: string;
  kind: MediaKind;
  storagePath: string;
  mimeType: string;
  byteSize: number | null;
  width: number | null;
  height: number | null;
  sha256: string;
  blurApplied: boolean;
  createdAt: string;
}

export interface ReportDto {
  id: string;
  clientReportId: string;
  trackingCode: string;
  workflowStatus: WorkflowStatus;
  statusLabel: string;
  violationType: ViolationType;
  violationLabel: string | null;
  status: ReportStatus;
  decision: DecisionOutcome | null;
  confidenceScore: number | null;
  severity: number | null;
  description: string | null;
  capturedAt: string;
  receivedAt: string;
  location: {
    latitude: number;
    longitude: number;
    accuracyM: number | null;
    source: GpsSource;
  };
  addressText: string | null;
  areaLabel: string | null;
  assignedUnit: string | null;
  slaDueAt: string | null;
  resolvedAt: string | null;
  publicVisibility: boolean;
  source: string;
  h3: {
    cell: string | null;
    resolution: number;
  };
  modelVersion: string | null;
  /** AI analiz özeti: kaynak, tespit sayısı, gerekçeler. */
  aiMetadata: Record<string, unknown> | null;
  duplicateOf: string | null;
  duplicateScore: number | null;
  anonymizedAt: string | null;
  retentionExpiresAt: string;
  integrity: ReportIntegrity | null;
  images: ReportImageDto[];
  createdAt: string;
  updatedAt: string;
}

export interface ReportSummaryDto extends Omit<ReportDto, 'images'> {
  imageCount: number;
}

export interface NewReportInput {
  clientReportId: string;
  trackingCode: string;
  violationType: ViolationType;
  capturedAt: Date;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  gpsSource: GpsSource;
  description: string | null;
  addressText: string | null;
  publicAreaLabel: string | null;
  source: string;
  severity: number | null;
  deviceInfo: Record<string, unknown>;
  duplicateOf: string | null;
  duplicateScore: number | null;
  anonymizedAt: Date | null;
  retentionExpiresAt: Date;
  integrity: ReportIntegrity;
  images: NewReportImageInput[];
  /** AI veya kural tabanlı güven skoru; DB tetikleyicisi kararı bundan üretir. */
  confidenceScore: number | null;
  modelVersion: string | null;
  aiMetadata: Record<string, unknown>;
  evaluation: NewReportEvaluationInput | null;
}

export interface NewReportEvaluationInput {
  detectorName: string;
  detectorVersion: string | null;
  segmenterName: string | null;
  segmenterVersion: string | null;
  detectorConfidence: number | null;
  overlapRatio: number | null;
  walkableAreaRatio: number | null;
  detections: unknown[];
  thresholds: Record<string, unknown>;
  latencyMs: number | null;
  score: number;
}

export interface NewReportImageInput {
  kind: MediaKind;
  storagePath: string;
  sha256: Buffer;
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  blurApplied: boolean;
  facesBlurred: number;
  platesBlurred: number;
  exifRemoved: boolean;
}

export interface ImageDuplicateMatch {
  reportId: string;
}

export interface NearDuplicateMatch {
  reportId: string;
  distanceM: number;
  ageSeconds: number;
}

export const LIST_SORTS = ['recent', 'score'] as const;
export type ListSort = (typeof LIST_SORTS)[number];

export interface ListReportsQuery {
  status?: ReportStatus;
  violationType?: ViolationType;
  /** Sahadaki operasyon durumu (vatandaşın gördüğü katman). */
  workflowStatus?: WorkflowStatus;
  /**
   * Takip kodu, parçası veya müşteri kimliğiyle arama. Sunucu tarafında
   * normalleştirilir (büyük harf, tiresiz).
   */
  search?: string;
  /** `score`: güven skoru azalan (inceleme kuyruğu); `recent`: yakalanma zamanı azalan. */
  sort?: ListSort;
  minScore?: number;
  maxScore?: number;
  /** ISO-8601; yalnızca bu andan sonra yakalanan ihbarlar (dahil). */
  from?: string;
  /** ISO-8601; yalnızca bu andan önce yakalanan ihbarlar (hariç). */
  to?: string;
  limit: number;
  offset: number;
}

/** Personel görünümünde zaman çizelgesi olayı (iç notlar dahil). */
export interface StaffTimelineEvent {
  id: string;
  eventType: string;
  fromStatus: WorkflowStatus | null;
  toStatus: WorkflowStatus | null;
  actorType: string;
  actorId: string | null;
  publicNote: string | null;
  internalNote: string | null;
  visibleToCitizen: boolean;
  createdAt: string;
}

/** Panelden yapılabilecek operasyon aksiyonu. */
export interface WorkflowActionInput {
  status: WorkflowStatus;
  /** `assigned`/`in_progress` için sorumlu birim. */
  assignedUnit?: string | null;
  /** Vatandaşa gösterilecek not (çözüm açıklaması vb.). */
  note?: string | null;
  /** Yalnızca personel için iç not. */
  internalNote?: string | null;
  /** Atama anında hedef çözüm süresi (saat). */
  slaHours?: number | null;
  /** Denetim kaydı için işlemi yapan personel. */
  actorId: string;
  actorName: string;
}

export interface PaginatedReports {
  items: ReportSummaryDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface ViolationTypeMeta {
  code: ViolationType;
  labelTr: string;
  description: string | null;
  defaultSeverity: number;
}

export interface DecisionThresholds {
  autoAccept: number;
  manualReview: number;
}

export interface ReportImageRecord {
  storagePath: string;
  mimeType: string;
}

/**
 * İhbar oluşturma sonucu.
 * `replayed`, aynı `clientReportId` ile daha önce kayıt oluşturulduğunu
 * (idempotent tekrar) belirtir; bu durumda HTTP 200 döner.
 */
export interface CreateReportOutcome {
  report: ReportDto;
  replayed: boolean;
}

/** Vatandaş zaman çizelgesindeki tek olay. */
export interface PublicTimelineEvent {
  status: WorkflowStatus;
  label: string;
  at: string;
  note: string | null;
}

/** Hesapsız takip kodunun döndürdüğü güvenli kayıt. */
export interface PublicReportDto {
  trackingCode: string;
  violationType: ViolationType;
  violationLabel: string | null;
  status: WorkflowStatus;
  statusLabel: string;
  reviewStatus: ReportStatus;
  createdAt: string;
  updatedAt: string;
  areaLabel: string | null;
  timeline: PublicTimelineEvent[];
  resolution: {
    resolvedAt: string;
    note: string | null;
    afterImageUrl: string | null;
  } | null;
  canConfirm: boolean;
}

export type PublicNearbyFilter = 'all' | 'open' | 'resolved';

export interface PublicNearbyQuery {
  latitude: number;
  longitude: number;
  radiusM: number;
  windowDays: number;
  limit: number;
  filter: PublicNearbyFilter;
}

/** Kamuya açık harita öğesi; tam koordinat yerine yuvarlanmış konum döner. */
export interface PublicNearbyReportDto {
  id: string;
  violationType: ViolationType;
  violationLabel: string | null;
  status: WorkflowStatus;
  statusLabel: string;
  location: {
    latitude: number;
    longitude: number;
  };
  distanceBucket: string;
  createdAt: string;
  thumbnailUrl: string | null;
}
