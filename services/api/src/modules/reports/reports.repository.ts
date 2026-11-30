import type { Pool } from 'pg';

import type { ReportIntegrity } from '../../shared/integrity.js';
import type {
  DecisionOutcome,
  DecisionThresholds,
  GpsSource,
  ImageDuplicateMatch,
  ListReportsQuery,
  NearDuplicateMatch,
  NewReportInput,
  PaginatedReports,
  PublicNearbyQuery,
  PublicNearbyReportDto,
  PublicTimelineEvent,
  ReportDto,
  ReportImageDto,
  ReportImageRecord,
  ReportStatus,
  ReportSummaryDto,
  StaffTimelineEvent,
  ViolationType,
  ViolationTypeMeta,
  WorkflowActionInput,
  WorkflowStatus,
} from './reports.types.js';
import { citizenStatusLabel } from './reports.types.js';

export interface ReportsRepository {
  findByClientReportId(clientReportId: string): Promise<ReportDto | null>;
  findById(id: string): Promise<ReportDto | null>;
  findByTrackingCode(trackingCode: string): Promise<ReportDto | null>;
  list(query: ListReportsQuery): Promise<PaginatedReports>;
  listNearby(query: PublicNearbyQuery): Promise<PublicNearbyReportDto[]>;
  listPublicEvents(reportId: string): Promise<PublicTimelineEvent[]>;
  listStaffEvents(reportId: string): Promise<StaffTimelineEvent[]>;
  advanceWorkflow(
    reportId: string,
    input: WorkflowActionInput,
  ): Promise<ReportDto | null>;
  create(input: NewReportInput): Promise<ReportDto>;
  findExactImageDuplicate(sha256: Buffer): Promise<ImageDuplicateMatch | null>;
  findNearDuplicate(input: {
    violationType: ViolationType;
    latitude: number;
    longitude: number;
    capturedAt: Date;
    radiusM?: number;
    windowHours?: number;
  }): Promise<NearDuplicateMatch | null>;
  getImage(reportId: string, kind: string): Promise<ReportImageRecord | null>;
  getPublicImage(reportId: string): Promise<ReportImageRecord | null>;
  getViolationTypes(): Promise<ViolationTypeMeta[]>;
  getThresholds(): Promise<DecisionThresholds>;
}

const REPORT_COLUMNS = `
  r.id,
  r.client_report_id,
  r.tracking_code,
  r.workflow_status,
  r.violation_type,
  r.status,
  r.decision,
  r.confidence_score,
  r.severity,
  r.description,
  r.captured_at,
  r.received_at,
  r.gps_accuracy_m,
  r.gps_source,
  r.address_text,
  r.public_area_label,
  r.assigned_unit,
  r.sla_due_at,
  r.resolved_at,
  r.public_visibility,
  r.source,
  r.h3_cell,
  r.h3_resolution,
  r.model_version,
  r.ai_metadata,
  r.duplicate_of,
  r.duplicate_score,
  r.anonymized_at,
  r.retention_expires_at,
  r.integrity,
  r.created_at,
  r.updated_at,
  ST_Y(r.location) AS latitude,
  ST_X(r.location) AS longitude,
  c.label_tr
`;

interface ReportRow {
  id: string;
  client_report_id: string;
  tracking_code: string;
  workflow_status: WorkflowStatus;
  violation_type: ViolationType;
  status: ReportStatus;
  decision: DecisionOutcome | null;
  confidence_score: string | null;
  severity: number | null;
  description: string | null;
  captured_at: Date;
  received_at: Date;
  gps_accuracy_m: string | null;
  gps_source: GpsSource;
  address_text: string | null;
  public_area_label: string | null;
  assigned_unit: string | null;
  sla_due_at: Date | null;
  resolved_at: Date | null;
  public_visibility: boolean;
  source: string;
  h3_cell: string | null;
  h3_resolution: number;
  model_version: string | null;
  ai_metadata: Record<string, unknown> | null;
  duplicate_of: string | null;
  duplicate_score: string | null;
  anonymized_at: Date | null;
  retention_expires_at: Date;
  integrity: unknown;
  latitude: number;
  longitude: number;
  created_at: Date;
  updated_at: Date;
  label_tr: string | null;
}

interface ReportSummaryRow extends ReportRow {
  image_count: number;
}

interface ImageRow {
  id: string;
  kind: ReportImageDto['kind'];
  storage_path: string;
  mime_type: string;
  byte_size: string | null;
  width: number | null;
  height: number | null;
  sha256: Buffer;
  blur_applied: boolean;
  created_at: Date;
}

export class PgReportsRepository implements ReportsRepository {
  constructor(private readonly pool: Pool) {}

  async findByClientReportId(clientReportId: string): Promise<ReportDto | null> {
    const { rows } = await this.pool.query<ReportRow>(
      `SELECT ${REPORT_COLUMNS}
         FROM reports r
         LEFT JOIN violation_type_catalog c ON c.code = r.violation_type
        WHERE r.client_report_id = $1
        LIMIT 1`,
      [clientReportId],
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    return this.hydrate(row);
  }

  async findById(id: string): Promise<ReportDto | null> {
    const { rows } = await this.pool.query<ReportRow>(
      `SELECT ${REPORT_COLUMNS}
         FROM reports r
         LEFT JOIN violation_type_catalog c ON c.code = r.violation_type
        WHERE r.id = $1
        LIMIT 1`,
      [id],
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    return this.hydrate(row);
  }

  async findByTrackingCode(trackingCode: string): Promise<ReportDto | null> {
    const { rows } = await this.pool.query<ReportRow>(
      `SELECT ${REPORT_COLUMNS}
         FROM reports r
         LEFT JOIN violation_type_catalog c ON c.code = r.violation_type
        WHERE r.tracking_code = $1
        LIMIT 1`,
      [trackingCode],
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    return this.hydrate(row);
  }

  async list(query: ListReportsQuery): Promise<PaginatedReports> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.status) {
      params.push(query.status);
      conditions.push(`r.status = $${params.length}::report_status`);
    }

    if (query.violationType) {
      params.push(query.violationType);
      conditions.push(`r.violation_type = $${params.length}::violation_type`);
    }

    if (query.workflowStatus) {
      params.push(query.workflowStatus);
      conditions.push(`r.workflow_status = $${params.length}::workflow_status`);
    }

    if (query.search) {
      // Takip kodu tiresiz/büyük harf, kimlik (UUID) ise küçük harf karşılaştırılır.
      const compact = query.search.trim().replace(/\s|-/g, '');
      params.push(compact.toUpperCase());
      const codeParam = params.length;
      params.push(compact.toLowerCase());
      const idParam = params.length;
      conditions.push(
        `(upper(replace(r.tracking_code, '-', '')) LIKE $${codeParam} || '%'
          OR r.id::text LIKE $${idParam} || '%')`,
      );
    }

    if (query.minScore !== undefined) {
      params.push(query.minScore);
      conditions.push(`r.confidence_score >= $${params.length}`);
    }

    if (query.maxScore !== undefined) {
      params.push(query.maxScore);
      conditions.push(`r.confidence_score <= $${params.length}`);
    }

    if (query.from) {
      params.push(query.from);
      conditions.push(`r.captured_at >= $${params.length}::timestamptz`);
    }

    if (query.to) {
      params.push(query.to);
      conditions.push(`r.captured_at < $${params.length}::timestamptz`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await this.pool.query<{ total: string }>(
      `SELECT count(*)::text AS total FROM reports r ${where}`,
      params,
    );

    const limitParam = params.length + 1;
    const offsetParam = params.length + 2;

    const { rows } = await this.pool.query<ReportSummaryRow>(
      `SELECT ${REPORT_COLUMNS},
              (SELECT count(*)::int FROM report_images i WHERE i.report_id = r.id) AS image_count
         FROM reports r
         LEFT JOIN violation_type_catalog c ON c.code = r.violation_type
         ${where}
        ORDER BY ${query.sort === 'score'
          ? 'r.confidence_score DESC NULLS LAST, r.captured_at DESC, r.id DESC'
          : 'r.captured_at DESC, r.id DESC'}
        LIMIT $${limitParam} OFFSET $${offsetParam}`,
      [...params, query.limit, query.offset],
    );

    return {
      items: rows.map((row) => this.toSummary(row, Number(row.image_count ?? 0))),
      total: Number(countResult.rows[0]?.total ?? 0),
      limit: query.limit,
      offset: query.offset,
    };
  }

  async listNearby(query: PublicNearbyQuery): Promise<PublicNearbyReportDto[]> {
    const conditions = [
      'r.public_visibility',
      'r.duplicate_of IS NULL',
      'r.retention_expires_at > now()',
      `r.captured_at >= now() - ($4::text || ' days')::interval`,
      `ST_DWithin(
         r.location::geography,
         ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
         $3
       )`,
    ];

    if (query.filter === 'open') {
      conditions.push(
        `r.workflow_status IN ('received', 'under_review', 'assigned', 'in_progress')`,
      );
    } else if (query.filter === 'resolved') {
      conditions.push(`r.workflow_status = 'resolved'`);
    } else {
      conditions.push(
        `r.workflow_status IN ('received', 'under_review', 'assigned', 'in_progress', 'resolved')`,
      );
    }

    const { rows } = await this.pool.query<{
      id: string;
      violation_type: ViolationType;
      label_tr: string | null;
      workflow_status: WorkflowStatus;
      captured_at: Date;
      latitude: number;
      longitude: number;
      distance_m: number;
      has_thumbnail: boolean;
    }>(
      `SELECT r.id,
              r.violation_type,
              c.label_tr,
              r.workflow_status,
              r.captured_at,
              round(ST_Y(r.location)::numeric, 3)::float8 AS latitude,
              round(ST_X(r.location)::numeric, 3)::float8 AS longitude,
              ST_Distance(
                r.location::geography,
                ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
              )::float8 AS distance_m,
              EXISTS (
                SELECT 1 FROM report_images i
                 WHERE i.report_id = r.id AND i.kind = 'anonymized'
              ) AS has_thumbnail
         FROM reports r
         LEFT JOIN violation_type_catalog c ON c.code = r.violation_type
        WHERE ${conditions.join(' AND ')}
        ORDER BY distance_m ASC, r.captured_at DESC
        LIMIT $5`,
      [query.longitude, query.latitude, query.radiusM, query.windowDays, query.limit],
    );

    return rows.map((row) => ({
      id: row.id,
      violationType: row.violation_type,
      violationLabel: row.label_tr,
      status: row.workflow_status,
      statusLabel: citizenStatusLabel(row.workflow_status),
      location: { latitude: row.latitude, longitude: row.longitude },
      distanceBucket: distanceBucket(row.distance_m),
      createdAt: row.captured_at.toISOString(),
      thumbnailUrl: row.has_thumbnail
        ? `/v1/public/reports/${row.id}/thumbnail`
        : null,
    }));
  }

  async listPublicEvents(reportId: string): Promise<PublicTimelineEvent[]> {
    const { rows } = await this.pool.query<{
      to_status: WorkflowStatus;
      public_note: string | null;
      created_at: Date;
    }>(
      `SELECT to_status, public_note, created_at
         FROM report_events
        WHERE report_id = $1
          AND visible_to_citizen
          AND to_status IS NOT NULL
        ORDER BY created_at ASC, id ASC`,
      [reportId],
    );

    return rows.map((row) => ({
      status: row.to_status,
      label: citizenStatusLabel(row.to_status),
      at: row.created_at.toISOString(),
      note: row.public_note,
    }));
  }

  /** Panel zaman çizelgesi: iç notlar ve aktör bilgisi dahil tüm olaylar. */
  async listStaffEvents(reportId: string): Promise<StaffTimelineEvent[]> {
    const { rows } = await this.pool.query<{
      id: string;
      event_type: string;
      from_status: WorkflowStatus | null;
      to_status: WorkflowStatus | null;
      actor_type: string;
      actor_id: string | null;
      public_note: string | null;
      internal_note: string | null;
      visible_to_citizen: boolean;
      created_at: Date;
    }>(
      `SELECT id::text AS id, event_type, from_status, to_status, actor_type,
              actor_id, public_note, internal_note, visible_to_citizen, created_at
         FROM report_events
        WHERE report_id = $1
        ORDER BY created_at ASC, id ASC`,
      [reportId],
    );

    return rows.map((row) => ({
      id: row.id,
      eventType: row.event_type,
      fromStatus: row.from_status,
      toStatus: row.to_status,
      actorType: row.actor_type,
      actorId: row.actor_id,
      publicNote: row.public_note,
      internalNote: row.internal_note,
      visibleToCitizen: row.visible_to_citizen,
      createdAt: row.created_at.toISOString(),
    }));
  }

  /**
   * Panel aksiyonu: operasyon durumunu ilerletir ve vatandaş zaman
   * çizelgesine aktör/notla yazar.
   *
   * Aktör bilgisi `SET LOCAL` ile transaction'a bağlanır; `0008` migration'ı
   * tetikleyicide bu ayarları okur. Böylece bağlantı havuzunda sızıntı olmaz.
   */
  async advanceWorkflow(
    reportId: string,
    input: WorkflowActionInput,
  ): Promise<ReportDto | null> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      const current = await client.query<{
        workflow_status: WorkflowStatus;
        assigned_unit: string | null;
      }>(
        `SELECT workflow_status, assigned_unit FROM reports WHERE id = $1 FOR UPDATE`,
        [reportId],
      );

      const row = current.rows[0];
      if (!row) {
        await client.query('ROLLBACK');
        return null;
      }

      await client.query(`SELECT set_config('yaya.actor_type', $1, true)`, ['staff']);
      await client.query(`SELECT set_config('yaya.actor_id', $1, true)`, [input.actorId]);
      await client.query(`SELECT set_config('yaya.public_note', $1, true)`, [
        input.note ?? '',
      ]);

      const unit =
        input.assignedUnit === undefined ? row.assigned_unit : input.assignedUnit;

      await client.query(
        `UPDATE reports
            SET workflow_status = $2::workflow_status,
                assigned_unit = $3,
                sla_due_at = CASE
                    WHEN $4::int IS NULL THEN sla_due_at
                    ELSE now() + ($4::int || ' hours')::interval
                END,
                resolved_at = CASE
                    WHEN $2::workflow_status = 'resolved' THEN now()
                    WHEN $2::workflow_status IN ('received', 'under_review', 'assigned', 'in_progress')
                        THEN NULL
                    ELSE resolved_at
                END,
                updated_at = now()
          WHERE id = $1`,
        [reportId, input.status, unit, input.slaHours ?? null],
      );

      // Tetikleyici durum değişimini yazdı; iç notu ayrı olay olarak ekle.
      if (input.internalNote && input.internalNote.trim().length > 0) {
        await client.query(
          `INSERT INTO report_events (
              report_id, event_type, from_status, to_status, actor_type, actor_id,
              public_note, internal_note, visible_to_citizen
           ) VALUES ($1, 'internal_note', NULL, NULL, 'staff', $2, NULL, $3, false)`,
          [reportId, input.actorId, input.internalNote.trim()],
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    return this.findById(reportId);
  }

  async create(input: NewReportInput): Promise<ReportDto> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO reports (
            client_report_id, tracking_code, violation_type, captured_at, location,
            gps_accuracy_m, gps_source, address_text, public_area_label, source,
            description, severity,
            duplicate_of, duplicate_score, device_info,
            anonymized_at, retention_expires_at, integrity,
            confidence_score, model_version, ai_metadata
         ) VALUES (
            $1, $2, $3::violation_type, $4, ST_SetSRID(ST_MakePoint($5, $6), 4326),
            $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17, $18, $19::jsonb,
            $20, $21, $22::jsonb
         )
         RETURNING id`,
        [
          input.clientReportId,
          input.trackingCode,
          input.violationType,
          input.capturedAt,
          input.longitude,
          input.latitude,
          input.accuracyM,
          input.gpsSource,
          input.addressText,
          input.publicAreaLabel,
          input.source,
          input.description,
          input.severity,
          input.duplicateOf,
          input.duplicateScore,
          JSON.stringify(input.deviceInfo),
          input.anonymizedAt,
          input.retentionExpiresAt,
          JSON.stringify(input.integrity),
          input.confidenceScore,
          input.modelVersion,
          JSON.stringify(input.aiMetadata),
        ],
      );

      const reportId = rows[0]?.id;
      if (!reportId) {
        throw new Error('İhbar kaydı oluşturulamadı');
      }

      for (const image of input.images) {
        await client.query(
          `INSERT INTO report_images (
              report_id, kind, storage_path, mime_type, byte_size, sha256,
              width, height, blur_applied, faces_blurred, plates_blurred, exif_removed
           ) VALUES (
              $1, $2::media_kind, $3, $4, $5, $6,
              $7, $8, $9, $10, $11, $12
           )`,
          [
            reportId,
            image.kind,
            image.storagePath,
            image.mimeType,
            image.byteSize,
            image.sha256,
            image.width,
            image.height,
            image.blurApplied,
            image.facesBlurred,
            image.platesBlurred,
            image.exifRemoved,
          ],
        );
      }

      if (input.evaluation) {
        const evaluation = input.evaluation;
        await client.query(
          `INSERT INTO report_evaluations (
              report_id, detector_name, detector_version, segmenter_name,
              segmenter_version, detector_confidence, overlap_ratio,
              walkable_area_ratio, detections, thresholds, outcome, latency_ms
           ) VALUES (
              $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb,
              decision_for_score($11), $12
           )`,
          [
            reportId,
            evaluation.detectorName,
            evaluation.detectorVersion,
            evaluation.segmenterName,
            evaluation.segmenterVersion,
            evaluation.detectorConfidence,
            evaluation.overlapRatio,
            evaluation.walkableAreaRatio,
            JSON.stringify(evaluation.detections),
            JSON.stringify(evaluation.thresholds),
            evaluation.score,
            evaluation.latencyMs,
          ],
        );
      }

      await client.query('COMMIT');

      const created = await this.findById(reportId);
      if (!created) {
        throw new Error('Oluşturulan ihbar kaydı okunamadı');
      }
      return created;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async findExactImageDuplicate(sha256: Buffer): Promise<ImageDuplicateMatch | null> {
    const { rows } = await this.pool.query<{ report_id: string }>(
      `SELECT i.report_id
         FROM report_images i
        WHERE i.sha256 = $1
        ORDER BY i.created_at ASC
        LIMIT 1`,
      [sha256],
    );

    const row = rows[0];
    return row ? { reportId: row.report_id } : null;
  }

  async findNearDuplicate(input: {
    violationType: ViolationType;
    latitude: number;
    longitude: number;
    capturedAt: Date;
    radiusM?: number;
    windowHours?: number;
  }): Promise<NearDuplicateMatch | null> {
    const radiusM = input.radiusM ?? 75;
    const windowHours = input.windowHours ?? 6;

    const { rows } = await this.pool.query<{
      id: string;
      distance_m: number;
      age_seconds: number;
    }>(
      `SELECT r.id,
              ST_Distance(
                r.location::geography,
                ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography
              )::float8 AS distance_m,
              EXTRACT(EPOCH FROM (r.captured_at - $4::timestamptz))::float8 AS age_seconds
         FROM reports r
        WHERE r.violation_type = $1::violation_type
          AND r.duplicate_of IS NULL
          AND r.status <> 'failed'
          AND r.captured_at BETWEEN $4::timestamptz - ($5::text || ' hours')::interval
                                AND $4::timestamptz + ($5::text || ' hours')::interval
          AND ST_DWithin(
                r.location::geography,
                ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
                $6
              )
        ORDER BY r.captured_at DESC
        LIMIT 1`,
      [input.violationType, input.longitude, input.latitude, input.capturedAt, windowHours, radiusM],
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    return {
      reportId: row.id,
      distanceM: row.distance_m,
      ageSeconds: row.age_seconds,
    };
  }

  async getImage(reportId: string, kind: string): Promise<ReportImageRecord | null> {
    const { rows } = await this.pool.query<{ storage_path: string; mime_type: string }>(
      `SELECT storage_path, mime_type
         FROM report_images
        WHERE report_id = $1 AND kind = $2::media_kind
        LIMIT 1`,
      [reportId, kind],
    );

    const row = rows[0];
    return row ? { storagePath: row.storage_path, mimeType: row.mime_type } : null;
  }

  /**
   * Kamuya açık görsel: yalnızca anonimleştirilmiş kopya döner. Anonim kopya
   * yoksa orijinal asla kamuya açılmaz (`null`).
   */
  async getPublicImage(reportId: string): Promise<ReportImageRecord | null> {
    const { rows } = await this.pool.query<{ storage_path: string; mime_type: string }>(
      `SELECT storage_path, mime_type
         FROM report_images
        WHERE report_id = $1 AND kind = 'anonymized'
        LIMIT 1`,
      [reportId],
    );

    const row = rows[0];
    return row ? { storagePath: row.storage_path, mimeType: row.mime_type } : null;
  }

  async getViolationTypes(): Promise<ViolationTypeMeta[]> {
    const { rows } = await this.pool.query<{
      code: ViolationType;
      label_tr: string;
      description: string | null;
      default_severity: number;
    }>(
      `SELECT code, label_tr, description, default_severity
         FROM violation_type_catalog
        WHERE is_active
        ORDER BY default_severity DESC, code ASC`,
    );

    return rows.map((row) => ({
      code: row.code,
      labelTr: row.label_tr,
      description: row.description,
      defaultSeverity: row.default_severity,
    }));
  }

  async getThresholds(): Promise<DecisionThresholds> {
    const { rows } = await this.pool.query<{
      value: { auto_accept?: number; manual_review?: number };
    }>(`SELECT value FROM system_setting WHERE key = 'decision.thresholds'`);

    const value = rows[0]?.value;
    return {
      autoAccept: Number(value?.auto_accept ?? 0.85),
      manualReview: Number(value?.manual_review ?? 0.6),
    };
  }

  private async hydrate(row: ReportRow): Promise<ReportDto> {
    const { rows: imageRows } = await this.pool.query<ImageRow>(
      `SELECT id, kind, storage_path, mime_type, byte_size, width, height, sha256, blur_applied, created_at
         FROM report_images
        WHERE report_id = $1
        ORDER BY created_at ASC`,
      [row.id],
    );

    return {
      ...this.toBase(row),
      images: imageRows.map(mapImage),
    };
  }

  private toSummary(row: ReportRow, imageCount = 0): ReportSummaryDto {
    return {
      ...this.toBase(row),
      imageCount,
    };
  }

  private toBase(row: ReportRow): Omit<ReportSummaryDto, 'imageCount'> {
    return {
      id: row.id,
      clientReportId: row.client_report_id,
      trackingCode: row.tracking_code,
      workflowStatus: row.workflow_status,
      statusLabel: citizenStatusLabel(row.workflow_status),
      violationType: row.violation_type,
      violationLabel: row.label_tr,
      status: row.status,
      decision: row.decision,
      confidenceScore: row.confidence_score === null ? null : Number(row.confidence_score),
      severity: row.severity,
      description: row.description,
      capturedAt: row.captured_at.toISOString(),
      receivedAt: row.received_at.toISOString(),
      location: {
        latitude: row.latitude,
        longitude: row.longitude,
        accuracyM: row.gps_accuracy_m === null ? null : Number(row.gps_accuracy_m),
        source: row.gps_source,
      },
      addressText: row.address_text,
      areaLabel: row.public_area_label,
      assignedUnit: row.assigned_unit,
      slaDueAt: row.sla_due_at?.toISOString() ?? null,
      resolvedAt: row.resolved_at?.toISOString() ?? null,
      publicVisibility: row.public_visibility,
      source: row.source,
      h3: {
        cell: row.h3_cell,
        resolution: row.h3_resolution,
      },
      modelVersion: row.model_version,
      aiMetadata:
        row.ai_metadata && Object.keys(row.ai_metadata).length > 0 ? row.ai_metadata : null,
      duplicateOf: row.duplicate_of,
      duplicateScore: row.duplicate_score === null ? null : Number(row.duplicate_score),
      anonymizedAt: row.anonymized_at?.toISOString() ?? null,
      retentionExpiresAt: row.retention_expires_at.toISOString(),
      integrity: asReportIntegrity(row.integrity),
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  }
}

function asReportIntegrity(value: unknown): ReportIntegrity | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  // Eski kayıtlarda kolon boş nesne olabilir; yalnızca doğrulanmış kayıtları döndür.
  return 'checkedAt' in value ? (value as ReportIntegrity) : null;
}

function mapImage(row: ImageRow): ReportImageDto {
  return {
    id: row.id,
    kind: row.kind,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
    byteSize: row.byte_size === null ? null : Number(row.byte_size),
    width: row.width,
    height: row.height,
    sha256: row.sha256.toString('hex'),
    blurApplied: row.blur_applied,
    createdAt: row.created_at.toISOString(),
  };
}

/**
 * KVKK: kamuya açık mesafe yalnızca kaba kovalarla döner; kesin metre
 * vatandaş ekranında gösterilmez.
 */
function distanceBucket(distanceM: number): string {
  if (distanceM < 50) {
    return '50 m içinde';
  }
  if (distanceM < 150) {
    return '50-150 m';
  }
  if (distanceM < 300) {
    return '150-300 m';
  }
  return '300 m üzeri';
}
