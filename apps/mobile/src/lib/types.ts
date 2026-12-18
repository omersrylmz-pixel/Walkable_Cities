export const VIOLATION_TYPES = [
  {
    code: 'kaldirim_isgali',
    label: 'Kaldırım İşgali',
    description: 'Araç, motosiklet, masa-sandalye veya eşya kaldırımı kapatmış',
    icon: 'car-outline',
  },
  {
    code: 'yaya_gecidi_ihlali',
    label: 'Yaya Geçidi İhlali',
    description: 'Araç veya engel yaya geçidini kapatmış',
    icon: 'walk-outline',
  },
  {
    code: 'sabit_engel',
    label: 'Sabit Engel',
    description: 'Bank, çöp kutusu, direk, saksı gibi kalıcı engel',
    icon: 'ban-outline',
  },
  {
    code: 'yuzey_bozulmasi',
    label: 'Yüzey Bozulması',
    description: 'Çukur, çatlak, kırık taş veya çökme',
    icon: 'warning-outline',
  },
  {
    code: 'gecici_engel',
    label: 'Geçici Engel',
    description: 'Bariyer, trafik konisi, inşaat malzemesi veya moloz',
    icon: 'construct-outline',
  },
] as const;

export type ViolationType = (typeof VIOLATION_TYPES)[number]['code'];

export function violationLabel(code: ViolationType): string {
  return VIOLATION_TYPES.find((item) => item.code === code)?.label ?? code;
}

export function violationMeta(code: ViolationType) {
  return VIOLATION_TYPES.find((item) => item.code === code) ?? VIOLATION_TYPES[0];
}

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

export const STATUS_LABELS: Record<WorkflowStatus, string> = {
  received: 'Alındı',
  under_review: 'İnceleniyor',
  assigned: 'Ekibe atandı',
  in_progress: 'Çalışma başladı',
  resolved: 'Çözüldü',
  closed: 'Kapatıldı',
  duplicate: 'Birleştirildi',
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status as WorkflowStatus] ?? 'Alındı';
}

export function isOpenStatus(status: string): boolean {
  return ['received', 'under_review', 'assigned', 'in_progress'].includes(status);
}

export type QueueStatus = 'pending' | 'uploading' | 'failed';

/**
 * Cihazda kalıcı olarak saklanan ihbar taslağı. Görsel, belge dizinindeki
 * `ihbar-kuyrugu/` klasöründe tutulur; başarılı yüklemede silinir.
 */
export interface QueueItem {
  clientReportId: string;
  violationType: ViolationType;
  capturedAt: string;
  createdAt: string;
  latitude: number;
  longitude: number;
  accuracyM: number;
  gpsSource: 'device' | 'manual' | 'exif';
  clockDriftSeconds: number | null;
  description: string | null;
  addressText: string | null;
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  mimeType: 'image/jpeg';
  status: QueueStatus;
  /** Kalıcı hata (4xx): otomatik yeniden denenmez. */
  retryable: boolean;
  attempts: number;
  lastError: string | null;
}

export interface CreateReportResponse {
  data: {
    id: string;
    clientReportId: string;
    trackingCode: string;
    workflowStatus: WorkflowStatus;
    statusLabel: string;
    createdAt: string;
    duplicateOf: string | null;
  };
}

/** Cihazda tutulan gönderilmiş ihbar kaydı (İhbarlarım). */
export interface LocalReport {
  clientReportId: string;
  reportId: string;
  trackingCode: string;
  violationType: ViolationType;
  capturedAt: string;
  createdAt: string;
  status: WorkflowStatus;
  statusLabel: string;
  areaLabel: string | null;
  description: string | null;
  updatedAt: string;
}

export interface PublicTimelineEvent {
  status: WorkflowStatus;
  label: string;
  at: string;
  note: string | null;
}

export interface PublicReport {
  trackingCode: string;
  violationType: ViolationType;
  violationLabel: string | null;
  status: WorkflowStatus;
  statusLabel: string;
  reviewStatus: string;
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

export interface NearbyReport {
  id: string;
  violationType: ViolationType;
  violationLabel: string | null;
  status: WorkflowStatus;
  statusLabel: string;
  location: { latitude: number; longitude: number };
  distanceBucket: string;
  createdAt: string;
  thumbnailUrl: string | null;
}

export interface GeoFix {
  latitude: number;
  longitude: number;
  accuracyM: number;
}
