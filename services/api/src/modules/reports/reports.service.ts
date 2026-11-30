import { randomUUID } from 'node:crypto';

import type { AnalysisResult, Analyzer } from '../../clients/analysis-client.js';
import type { AnonymizedImage, Anonymizer } from '../../clients/privacy-client.js';
import {
  notFound,
  payloadTooLarge,
  unavailable,
  unprocessable,
  unsupportedMedia,
} from '../../shared/errors.js';
import { heuristicScore } from '../../shared/heuristic-score.js';
import { detectImageType, sha256Buffer } from '../../shared/image.js';
import {
  evaluateExifIntegrity,
  type AnonymizationRecord,
  type ReportIntegrity,
} from '../../shared/integrity.js';
import type { StorageAdapter, StoredObject, StoredObjectData } from '../../storage/types.js';
import { generateTrackingCode, normalizeTrackingCode } from '../../shared/tracking-code.js';
import type { ReportsRepository } from './reports.repository.js';
import { parseReportMetadata, type ReportMetadata } from './reports.schemas.js';
import type {
  CreateReportOutcome,
  ListReportsQuery,
  NewReportEvaluationInput,
  NewReportImageInput,
  NewReportInput,
  PaginatedReports,
  PublicNearbyQuery,
  PublicNearbyReportDto,
  PublicReportDto,
  ReportDto,
  ReportImageRecord,
  StaffTimelineEvent,
  WorkflowActionInput,
  WorkflowStatus,
} from './reports.types.js';
import { citizenStatusLabel } from './reports.types.js';

/**
 * Panelde izin verilen operasyon durumu geçişleri.
 * Aynı duruma tekrar geçiş (not eklemek için) her zaman serbesttir.
 */
const WORKFLOW_TRANSITIONS: Partial<Record<WorkflowStatus, WorkflowStatus[]>> = {
  received: ['under_review', 'assigned', 'closed'],
  under_review: ['assigned', 'closed'],
  assigned: ['in_progress', 'resolved', 'closed'],
  in_progress: ['resolved', 'closed'],
  resolved: ['closed'],
  closed: ['under_review', 'assigned'],
  duplicate: [],
};

export interface CreateReportInput {
  metadata: unknown;
  image: {
    buffer: Buffer;
    declaredMimeType: string;
  };
}

export interface ReportsServiceDeps {
  repository: ReportsRepository;
  storage: StorageAdapter;
  maxUploadBytes: number;
  /** KVKK anonimleştirici; tanımlı değilse anonim kopya üretilmez. */
  anonymizer?: Anonymizer;
  /** Görsel analiz istemcisi; tanımlı değilse kural tabanlı skor kullanılır. */
  analyzer?: Analyzer;
  /** AI analizi başarısızsa ihbarı reddet (üretimde önerilir). */
  analysisRequired?: boolean;
  /** Anonimleştirme başarısızsa ihbarı reddet (üretimde önerilir). */
  anonymizationRequired?: boolean;
  /** KVKK saklama süresi (gün). */
  retentionDays?: number;
  /**
   * Panelden güncellenen KVKK politikasını okur. Tanımlı değilse env
   * değerleri (anonimlikRequired, retentionDays) kullanılır.
   */
  privacyProvider?: () => Promise<{ retentionDays: number; anonymizationRequired: boolean }>;
  now?: () => Date;
}

/** Yakın mükerrer eşiği: bu skorun altındaki benzerlikler mükerrer sayılmaz. */
export const NEAR_DUPLICATE_THRESHOLD = 0.7;

const NEAR_DUPLICATE_RADIUS_M = 75;
const NEAR_DUPLICATE_WINDOW_HOURS = 6;

/**
 * Mesafe ve zaman yakınlığından 0–1 arası mükerrerlik skoru üretir.
 * Ağırlık: %60 konum, %40 zaman.
 */
export function nearDuplicateScore(
  distanceM: number,
  ageSeconds: number,
  radiusM = NEAR_DUPLICATE_RADIUS_M,
  windowHours = NEAR_DUPLICATE_WINDOW_HOURS,
): number {
  const safeDistance = Math.min(Math.max(distanceM, 0), radiusM);
  const safeAge = Math.min(Math.abs(ageSeconds), windowHours * 3600);

  const distanceFactor = 1 - safeDistance / radiusM;
  const ageFactor = 1 - safeAge / (windowHours * 3600);

  return Math.round((0.6 * distanceFactor + 0.4 * ageFactor) * 1000) / 1000;
}

export class ReportsService {
  private readonly now: () => Date;
  private readonly anonymizationRequired: boolean;
  private readonly analysisRequired: boolean;
  private readonly retentionDays: number;

  constructor(private readonly deps: ReportsServiceDeps) {
    this.now = deps.now ?? (() => new Date());
    this.anonymizationRequired = deps.anonymizationRequired ?? false;
    this.analysisRequired = deps.analysisRequired ?? false;
    this.retentionDays = deps.retentionDays ?? 730;
  }

  async createReport(input: CreateReportInput): Promise<CreateReportOutcome> {
    const metadata = parseReportMetadata(input.metadata, this.now());

    // 1) Idempotency: aynı clientReportId daha önce işlendiyse mevcut kaydı döndür.
    const existing = await this.deps.repository.findByClientReportId(metadata.clientReportId);
    if (existing) {
      return { report: existing, replayed: true };
    }

    // 2) Görsel doğrulama (boyut + gerçek tür + SHA-256)
    if (input.image.buffer.byteLength === 0) {
      throw unprocessable('Görsel dosyası boş olamaz');
    }
    if (input.image.buffer.byteLength > this.deps.maxUploadBytes) {
      throw payloadTooLarge(
        `Görsel boyutu en fazla ${Math.round(this.deps.maxUploadBytes / (1024 * 1024))} MB olabilir`,
      );
    }

    const detected = detectImageType(input.image.buffer);
    if (!detected) {
      throw unsupportedMedia('Yalnızca JPEG, PNG veya WebP görseller kabul edilir');
    }

    const declared = input.image.declaredMimeType.toLowerCase();
    const declaredMatches =
      declared === detected.mimeType ||
      (declared === 'image/jpg' && detected.mimeType === 'image/jpeg') ||
      declared === 'application/octet-stream';

    if (!declaredMatches) {
      throw unsupportedMedia(
        `Bildirilen içerik türü (${input.image.declaredMimeType}) ile dosya içeriği uyuşmuyor`,
      );
    }

    const sha256 = sha256Buffer(input.image.buffer);
    const capturedAt = new Date(metadata.capturedAt);

    // 3) Mükerrer kontrolü: önce birebir aynı görsel, sonra konum+zaman yakınlığı.
    let duplicateOf: string | null = null;
    let duplicateScore: number | null = null;

    const exact = await this.deps.repository.findExactImageDuplicate(sha256);
    if (exact) {
      duplicateOf = exact.reportId;
      duplicateScore = 1;
    } else {
      const near = await this.deps.repository.findNearDuplicate({
        violationType: metadata.violationType,
        latitude: metadata.location.latitude,
        longitude: metadata.location.longitude,
        capturedAt,
        radiusM: NEAR_DUPLICATE_RADIUS_M,
        windowHours: NEAR_DUPLICATE_WINDOW_HOURS,
      });

      if (near) {
        const score = nearDuplicateScore(near.distanceM, near.ageSeconds);
        if (score >= NEAR_DUPLICATE_THRESHOLD) {
          duplicateOf = near.reportId;
          duplicateScore = score;
        }
      }
    }

    // 4) EXIF çapraz doğrulaması + KVKK anonimleştirmesi (DB yazımından önce).
    const policy = await this.resolvePrivacyPolicy();

    const [exifIntegrity, anonymization] = await Promise.all([
      evaluateExifIntegrity(input.image.buffer, {
        capturedAt,
        capturedAtOffsetMinutes: metadata.capturedAtOffsetMinutes,
        latitude: metadata.location.latitude,
        longitude: metadata.location.longitude,
      }),
      this.anonymize(input.image.buffer, detected.mimeType, policy.anonymizationRequired),
    ]);

    const checkedAt = this.now();
    const integrity: ReportIntegrity = {
      ...exifIntegrity,
      anonymization: anonymization.record,
      checkedAt: checkedAt.toISOString(),
    };

    // 5) AI analizi (veya kural tabanlı yedek). Skor, DB tetikleyicisinin
    //    otomatik kararı üretmesi için ihbar kaydıyla birlikte yazılır.
    const analysis = await this.analyzeImage({
      buffer: input.image.buffer,
      mimeType: detected.mimeType,
      extension: detected.extension,
      metadata,
      integrity,
      duplicateOf,
    });

    // 6) Görselleri depola; DB yazımı başarısız olursa geri al (compensation).
    const originalKey = buildStorageKey(capturedAt, detected.extension);
    const storedKeys: string[] = [];
    let storedOriginal: StoredObject;
    let storedAnonymized: StoredObject | null = null;

    try {
      storedOriginal = await this.deps.storage.put({
        key: originalKey,
        body: input.image.buffer,
        contentType: detected.mimeType,
      });
      storedKeys.push(storedOriginal.key);

      if (anonymization.image) {
        storedAnonymized = await this.deps.storage.put({
          key: buildStorageKey(capturedAt, 'png'),
          body: anonymization.image.body,
          contentType: anonymization.image.mimeType,
        });
        storedKeys.push(storedAnonymized.key);
      }
    } catch (error) {
      await deleteStoredKeys(this.deps.storage, storedKeys);
      throw error;
    }

    const images: NewReportImageInput[] = [
      {
        kind: 'original',
        storagePath: storedOriginal.key,
        sha256,
        mimeType: detected.mimeType,
        byteSize: storedOriginal.byteSize,
        width: anonymization.image?.width ?? null,
        height: anonymization.image?.height ?? null,
        blurApplied: false,
        facesBlurred: 0,
        platesBlurred: 0,
        exifRemoved: false,
      },
    ];

    if (storedAnonymized && anonymization.image) {
      images.push({
        kind: 'anonymized',
        storagePath: storedAnonymized.key,
        sha256: sha256Buffer(anonymization.image.body),
        mimeType: 'image/png',
        byteSize: storedAnonymized.byteSize,
        width: anonymization.image.width,
        height: anonymization.image.height,
        blurApplied: true,
        facesBlurred: anonymization.image.facesBlurred,
        platesBlurred: anonymization.image.platesBlurred,
        exifRemoved: true,
      });
    }

    try {
      const report = await this.createReportWithTrackingCode({
        clientReportId: metadata.clientReportId,
        violationType: metadata.violationType,
        capturedAt,
        latitude: metadata.location.latitude,
        longitude: metadata.location.longitude,
        accuracyM: metadata.location.accuracyM ?? null,
        gpsSource: metadata.location.source,
        description: metadata.description ?? null,
        addressText: metadata.addressText ?? null,
        publicAreaLabel: metadata.addressText ? firstAddressPart(metadata.addressText) : null,
        source: metadata.source,
        severity: metadata.severity ?? analysis.severity,
        deviceInfo: {
          platform: metadata.device.platform,
          osVersion: metadata.device.osVersion ?? null,
          appVersion: metadata.device.appVersion ?? null,
          clockDriftSeconds: metadata.device.clockDriftSeconds ?? null,
        },
        duplicateOf,
        duplicateScore,
        anonymizedAt: anonymization.image ? checkedAt : null,
        retentionExpiresAt: new Date(
          checkedAt.getTime() + policy.retentionDays * 24 * 60 * 60 * 1000,
        ),
        integrity,
        images,
        confidenceScore: analysis.confidenceScore,
        modelVersion: analysis.modelVersion,
        aiMetadata: analysis.aiMetadata,
        evaluation: analysis.evaluation,
      });

      return { report, replayed: false };
    } catch (error) {
      await deleteStoredKeys(this.deps.storage, storedKeys);

      // Eşzamanlı iki istek aynı clientReportId ile geldiyse unique ihlali oluşur.
      if (isUniqueViolation(error)) {
        const raced = await this.deps.repository.findByClientReportId(metadata.clientReportId);
        if (raced) {
          return { report: raced, replayed: true };
        }
      }

      throw error;
    }
  }

  /**
   * Takip kodunu üretip kaydı oluşturur. Kod çakışırsa (çok düşük olasılık)
   * yeni kodla en fazla 5 kez dener.
   */
  private async createReportWithTrackingCode(
    input: Omit<NewReportInput, 'trackingCode'>,
  ): Promise<ReportDto> {
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        return await this.deps.repository.create({
          ...input,
          trackingCode: generateTrackingCode(),
        });
      } catch (error) {
        lastError = error;
        if (!isUniqueViolation(error)) {
          throw error;
        }
        // clientReportId çakışması kod değil kayıt düzeyinde ele alınır.
        const existing = await this.deps.repository.findByClientReportId(input.clientReportId);
        if (existing) {
          throw error;
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error('Takip kodu üretilemedi');
  }

  /** Takip koduyla hesapsız sorgulama; güvenli, koordinatsız DTO döner. */
  async getPublicReport(trackingCode: string): Promise<PublicReportDto> {
    const normalized = normalizeTrackingCode(trackingCode);
    if (!normalized) {
      throw notFound('Takip kodu bulunamadı');
    }

    const report = await this.deps.repository.findByTrackingCode(normalized);
    if (!report) {
      throw notFound('Takip kodu bulunamadı');
    }

    const timeline = await this.deps.repository.listPublicEvents(report.id);

    const resolution =
      report.workflowStatus === 'resolved' && report.resolvedAt
        ? {
            resolvedAt: report.resolvedAt,
            note: null,
            afterImageUrl: null,
          }
        : null;

    return {
      trackingCode: report.trackingCode,
      violationType: report.violationType,
      violationLabel: report.violationLabel,
      status: report.workflowStatus,
      statusLabel: report.statusLabel,
      reviewStatus: report.status,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
      areaLabel: report.areaLabel,
      timeline:
        timeline.length > 0
          ? timeline
          : [
              {
                status: report.workflowStatus,
                label: report.statusLabel,
                at: report.createdAt,
                note: null,
              },
            ],
      resolution,
      canConfirm: report.workflowStatus === 'resolved',
    };
  }

  /** Uygulama içi harita: yakındaki kamuya açık ihbarlar (yuvarlanmış konum). */
  async listNearby(query: PublicNearbyQuery): Promise<PublicNearbyReportDto[]> {
    return this.deps.repository.listNearby(query);
  }

  /** Kamuya açık görsel: yalnızca anonimleştirilmiş kopya. */
  async getPublicImage(
    reportId: string,
  ): Promise<{ record: ReportImageRecord; data: StoredObjectData }> {
    const record = await this.deps.repository.getPublicImage(reportId);
    if (!record) {
      throw notFound('Görsel bulunamadı');
    }

    const data = await this.deps.storage.get(record.storagePath);
    return { record, data };
  }

  /**
   * Görseli AI servisine gönderir; servis kapalıysa veya yalnızca model
   * yüklenmemiş sezgisel hattı döndürürse kural tabanlı skora düşer.
   *
   * AI'nın `heuristic` arka ucu gerçek model çalıştırmadığı için skor olarak
   * kullanılmaz; tanılama bilgisi `aiMetadata` altında saklanır. Böylece model
   * ağırlıkları yokken bile panelde anlamlı bir skor ve karar oluşur.
   */
  private async analyzeImage(input: {
    buffer: Buffer;
    mimeType: string;
    extension: string;
    metadata: ReportMetadata;
    integrity: ReportIntegrity;
    duplicateOf: string | null;
  }): Promise<{
    confidenceScore: number;
    modelVersion: string;
    aiMetadata: Record<string, unknown>;
    evaluation: NewReportEvaluationInput;
    severity: number | null;
  }> {
    const heuristic = heuristicScore({
      violationType: input.metadata.violationType,
      severity: input.metadata.severity ?? null,
      description: input.metadata.description ?? null,
      integrity: input.integrity,
      duplicateOf: input.duplicateOf,
    });

    let ai: AnalysisResult | null = null;
    let aiError: string | null = null;

    if (this.deps.analyzer) {
      try {
        ai = await this.deps.analyzer.analyze({
          buffer: input.buffer,
          mimeType: input.mimeType,
          filename: `report.${input.extension}`,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (this.analysisRequired) {
          throw unavailable(`AI analizi tamamlanamadı: ${message}`, 'ANALYSIS_FAILED');
        }
        aiError = message.slice(0, 500);
      }
    }

    const onnx = ai && ai.backend === 'onnx' ? ai : null;
    const confidenceScore = onnx ? onnx.score : heuristic.score;

    const reasons = [...heuristic.reasons];
    if (onnx) {
      reasons.push(`AI modeli kullanıldı (${onnx.modelVersion})`);
    } else if (ai) {
      reasons.push('AI modeli yüklü olmadığı için kural tabanlı skor kullanıldı');
    } else if (aiError) {
      reasons.push(`AI servisi kullanılamadı: ${aiError}`);
    } else {
      reasons.push('AI analizi kapalı; kural tabanlı skor kullanıldı');
    }

    const severity =
      input.metadata.severity ?? ai?.detections[0]?.severity ?? null;

    const aiMetadata: Record<string, unknown> = {
      source: onnx ? 'ai' : 'heuristic',
      backend: ai?.backend ?? null,
      aiScore: ai?.score ?? null,
      aiReason: ai?.reason ?? null,
      modelVersion: ai?.modelVersion ?? null,
      error: aiError,
      reasons,
      detectionCount: ai?.detections.length ?? 0,
      detections: (ai?.detections ?? []).slice(0, 10).map((detection) => ({
        label: detection.label,
        violationType: detection.violationType,
        confidence: detection.confidence,
        overlapRatio: detection.overlapRatio,
        severity: detection.severity,
      })),
      latencyMs: ai?.latencyMs ?? null,
      analyzedAt: ai?.analyzedAt ?? this.now().toISOString(),
    };

    const evaluation: NewReportEvaluationInput = {
      detectorName: onnx ? onnx.detectorName : 'heuristic-metadata',
      detectorVersion: onnx ? onnx.modelVersion : 'v1',
      segmenterName: ai?.segmenterName ?? null,
      segmenterVersion: ai?.modelVersion ?? null,
      detectorConfidence: ai?.metrics.topConfidence ?? null,
      overlapRatio: ai?.metrics.overlapRatio ?? null,
      walkableAreaRatio: ai?.segmentation.walkableAreaRatio ?? null,
      detections: ai?.detections ?? [],
      thresholds: ai
        ? { auto_accept: ai.thresholds.autoAccept, manual_review: ai.thresholds.manualReview }
        : {},
      latencyMs: ai?.latencyMs ?? null,
      score: confidenceScore,
    };

    return {
      confidenceScore,
      modelVersion: onnx ? onnx.modelVersion : ai ? `${ai.modelVersion}+heuristic` : 'heuristic-v1',
      aiMetadata,
      evaluation,
      severity,
    };
  }

  /**
   * Yüz/plaka anonimleştirmesi. Anonimleştirici yoksa veya başarısız olursa
   * `anonymizationRequired` açıkken ihbar reddedilir; aksi hâlde durum
   * `integrity.anonymization` altında `failed` olarak kaydedilir.
   */
  private async anonymize(
    buffer: Buffer,
    mimeType: string,
    anonymizationRequired: boolean,
  ): Promise<{ image: AnonymizedImage | null; record: AnonymizationRecord }> {
    const anonymizer = this.deps.anonymizer;

    if (!anonymizer) {
      return { image: null, record: { ...emptyAnonymization('skipped'), error: null } };
    }

    try {
      const image = await anonymizer.anonymize({ buffer, mimeType });
      return {
        image,
        record: {
          status: 'applied',
          backend: image.backend,
          facesBlurred: image.facesBlurred,
          platesBlurred: image.platesBlurred,
          error: null,
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      if (anonymizationRequired) {
        throw unavailable(
          `KVKK anonimleştirmesi tamamlanamadı: ${message}`,
          'ANONYMIZATION_FAILED',
        );
      }

      return {
        image: null,
        record: { ...emptyAnonymization('failed'), error: message.slice(0, 500) },
      };
    }
  }

  private async resolvePrivacyPolicy(): Promise<{
    retentionDays: number;
    anonymizationRequired: boolean;
  }> {
    if (this.deps.privacyProvider) {
      try {
        return await this.deps.privacyProvider();
      } catch {
        // Politika okunamazsa env varsayılanlarıyla devam et; ihbar kaybı olmasın.
      }
    }

    return {
      retentionDays: this.retentionDays,
      anonymizationRequired: this.anonymizationRequired,
    };
  }

  async getReport(id: string): Promise<ReportDto> {
    const report = await this.deps.repository.findById(id);
    if (!report) {
      throw notFound('İhbar bulunamadı');
    }
    return report;
  }

  async listReports(query: ListReportsQuery): Promise<PaginatedReports> {
    return this.deps.repository.list(query);
  }

  /** Panel detay ekranı için zaman çizelgesi (iç notlar dahil). */
  async listStaffEvents(reportId: string): Promise<StaffTimelineEvent[]> {
    await this.getReport(reportId);
    return this.deps.repository.listStaffEvents(reportId);
  }

  /**
   * Panelden operasyon durumunu ilerletir.
   *
   * İzin verilen geçişler dışındaki istekler 422 ile reddedilir; böylece
   * örneğin çözülmüş bir ihbar sessizce yeniden "Alındı"ya dönmez.
   */
  async advanceWorkflow(
    reportId: string,
    input: WorkflowActionInput,
  ): Promise<ReportDto> {
    const report = await this.getReport(reportId);

    const current = report.workflowStatus;
    const allowed = WORKFLOW_TRANSITIONS[current] ?? [];
    if (input.status !== current && !allowed.includes(input.status)) {
      throw unprocessable('Bu durum geçişine izin verilmiyor', [
        {
          path: 'status',
          message: `"${citizenStatusLabel(current)}" durumundan "${citizenStatusLabel(
            input.status,
          )}" durumuna geçilemez.`,
        },
      ]);
    }

    const needsUnit = input.status === 'assigned' || input.status === 'in_progress';
    const unit = input.assignedUnit?.trim() ?? report.assignedUnit;
    if (needsUnit && !unit) {
      throw unprocessable('Görevlendirme için birim gerekli', [
        { path: 'assignedUnit', message: 'Sorumlu birim seçilmeli.' },
      ]);
    }

    if (input.status === 'resolved' && !input.note?.trim()) {
      throw unprocessable('Çözüm notu gerekli', [
        {
          path: 'note',
          message: 'Vatandaşa gösterilecek kısa bir çözüm notu yazılmalı.',
        },
      ]);
    }

    const updated = await this.deps.repository.advanceWorkflow(reportId, {
      ...input,
      assignedUnit: unit ?? null,
    });

    if (!updated) {
      throw notFound('İhbar bulunamadı');
    }
    return updated;
  }

  async getImage(
    reportId: string,
    kind: string,
  ): Promise<{ record: ReportImageRecord; data: StoredObjectData }> {
    const record = await this.deps.repository.getImage(reportId, kind);
    if (!record) {
      throw notFound('Görsel bulunamadı');
    }

    const data = await this.deps.storage.get(record.storagePath);
    return { record, data };
  }

  async getMeta(): Promise<{
    violationTypes: Awaited<ReturnType<ReportsRepository['getViolationTypes']>>;
    thresholds: Awaited<ReturnType<ReportsRepository['getThresholds']>>;
  }> {
    const [violationTypes, thresholds] = await Promise.all([
      this.deps.repository.getViolationTypes(),
      this.deps.repository.getThresholds(),
    ]);

    return { violationTypes, thresholds };
  }
}

function buildStorageKey(capturedAt: Date, extension: string): string {
  const year = capturedAt.getUTCFullYear();
  const month = String(capturedAt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(capturedAt.getUTCDate()).padStart(2, '0');
  return `reports/${year}/${month}/${day}/${randomUUID()}.${extension}`;
}

async function deleteStoredKeys(storage: StorageAdapter, keys: string[]): Promise<void> {
  await Promise.all(keys.map((key) => storage.delete(key).catch(() => undefined)));
}

function emptyAnonymization(
  status: AnonymizationRecord['status'],
): Omit<AnonymizationRecord, 'error'> {
  return {
    status,
    backend: null,
    facesBlurred: 0,
    platesBlurred: 0,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === '23505'
  );
}

/**
 * Adres metninden kamuya açık yaklaşık bölge etiketi üretir.
 * "Caferağa Mah., Kadıköy, İstanbul" -> "Kadıköy"
 */
function firstAddressPart(addressText: string): string | null {
  const parts = addressText
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  return parts[1] ?? parts[0] ?? null;
}
