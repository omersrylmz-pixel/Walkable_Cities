import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';

import { buildApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import type { AppContext } from '../src/context.js';
import type { Pool } from '../src/db/pool.js';
import { AnalyticsService } from '../src/modules/analytics/analytics.service.js';
import type { ReportsRepository } from '../src/modules/reports/reports.repository.js';
import { ReportsService } from '../src/modules/reports/reports.service.js';
import type {
  ReportDto,
  StaffTimelineEvent,
  WorkflowActionInput,
} from '../src/modules/reports/reports.types.js';
import { SettingsService } from '../src/modules/settings/settings.service.js';
import type { StorageAdapter } from '../src/storage/types.js';

const env = loadEnv({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  API_PORT: '3999',
  DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
  CORS_ORIGINS: 'http://localhost:8081',
});

const REPORT_ID = '11111111-1111-4111-8111-111111111111';
const ACTOR_ID = '22222222-2222-4222-8222-222222222222';

function makeReport(overrides: Partial<ReportDto> = {}): ReportDto {
  return {
    id: REPORT_ID,
    clientReportId: '3f5d1f9e-6f9f-4b3f-9d3b-6d1f9a2c4b7e',
    trackingCode: 'YY-7K3M9Q',
    workflowStatus: 'received',
    statusLabel: 'Alındı',
    violationType: 'kaldirim_isgali',
    violationLabel: 'Kaldırım İşgali',
    status: 'auto_approved',
    decision: 'auto_accept',
    confidenceScore: 0.9,
    severity: 4,
    description: null,
    capturedAt: '2026-03-15T11:58:00.000Z',
    receivedAt: '2026-03-15T12:00:00.000Z',
    location: { latitude: 41.0082, longitude: 28.9784, accuracyM: 8.5, source: 'device' },
    addressText: null,
    areaLabel: 'Kadıköy',
    assignedUnit: null,
    slaDueAt: null,
    resolvedAt: null,
    publicVisibility: true,
    source: 'mobile',
    h3: { cell: null, resolution: 9 },
    modelVersion: null,
    aiMetadata: null,
    duplicateOf: null,
    duplicateScore: null,
    anonymizedAt: null,
    retentionExpiresAt: '2028-03-14T12:00:00.000Z',
    integrity: null,
    images: [],
    createdAt: '2026-03-15T12:00:00.000Z',
    updatedAt: '2026-03-15T12:05:00.000Z',
    ...overrides,
  };
}

const EVENTS: StaffTimelineEvent[] = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    eventType: 'status_changed',
    fromStatus: null,
    toStatus: 'received',
    actorType: 'system',
    actorId: null,
    publicNote: 'İhbar bize ulaştı.',
    internalNote: null,
    visibleToCitizen: true,
    createdAt: '2026-03-15T12:00:00.000Z',
  },
];

function makeApp(report: ReportDto | null, updated: ReportDto | null = null): {
  app: Promise<FastifyInstance>;
  repository: ReportsRepository;
} {
  const repository = {
    findByClientReportId: vi.fn(async () => null),
    findById: vi.fn(async () => report),
    findByTrackingCode: vi.fn(async () => null),
    list: vi.fn(async () => ({ items: [], total: 0, limit: 20, offset: 0 })),
    listNearby: vi.fn(async () => []),
    listPublicEvents: vi.fn(async () => []),
    listStaffEvents: vi.fn(async () => EVENTS),
    advanceWorkflow: vi.fn(async () => updated),
    create: vi.fn(),
    findExactImageDuplicate: vi.fn(async () => null),
    findNearDuplicate: vi.fn(async () => null),
    getImage: vi.fn(async () => null),
    getPublicImage: vi.fn(async () => null),
    getViolationTypes: vi.fn(async () => []),
    getThresholds: vi.fn(async () => ({ autoAccept: 0.85, manualReview: 0.6 })),
  } as unknown as ReportsRepository;

  const storage = {
    driver: 'local' as const,
    put: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
  } as unknown as StorageAdapter;

  const context: AppContext = {
    env,
    db: { end: vi.fn(async () => undefined), query: vi.fn() } as unknown as Pool,
    storage,
    reports: new ReportsService({ repository, storage, maxUploadBytes: 1024 }),
    decisions: {} as AppContext['decisions'],
    settings: new SettingsService({ repository: {} as never }),
    analytics: new AnalyticsService({ repository: { h3Density: vi.fn() } as never }),
  };

  return { app: buildApp(env, { context }), repository };
}

function actionBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    status: 'assigned',
    assignedUnit: 'Fen İşleri',
    note: 'Ekip yönlendirildi.',
    actorId: ACTOR_ID,
    actorName: 'Mert Demir',
    ...overrides,
  };
}

describe('Personel iş akışı uçları', () => {
  let app: FastifyInstance | null = null;

  afterEach(async () => {
    await app?.close();
    app = null;
  });

  it('listede workflowStatus ve search filtrelerini servise iletir', async () => {
    const built = makeApp(makeReport());
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: '/v1/reports?workflowStatus=assigned&search=yy-7k3m9q&limit=10&offset=10',
    });

    expect(response.statusCode).toBe(200);
    expect(built.repository.list).toHaveBeenCalledWith(
      expect.objectContaining({
        workflowStatus: 'assigned',
        search: 'yy-7k3m9q',
        limit: 10,
        offset: 10,
      }),
    );
  });

  it('personel zaman çizelgesini döner', async () => {
    const built = makeApp(makeReport());
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: `/v1/reports/${REPORT_ID}/events`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().data).toHaveLength(1);
    expect(built.repository.listStaffEvents).toHaveBeenCalledWith(REPORT_ID);
  });

  it('geçerli geçişte durumu günceller ve aktörü iletir', async () => {
    const updated = makeReport({
      workflowStatus: 'assigned',
      statusLabel: 'Ekibe atandı',
      assignedUnit: 'Fen İşleri',
    });
    const built = makeApp(makeReport(), updated);
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/reports/${REPORT_ID}/workflow`,
      payload: actionBody(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({
      workflowStatus: 'assigned',
      assignedUnit: 'Fen İşleri',
    });
    expect(built.repository.advanceWorkflow).toHaveBeenCalledWith(
      REPORT_ID,
      expect.objectContaining<Partial<WorkflowActionInput>>({
        status: 'assigned',
        assignedUnit: 'Fen İşleri',
        actorId: ACTOR_ID,
        actorName: 'Mert Demir',
      }),
    );
  });

  it('izin verilmeyen durum geçişini 422 ile reddeder', async () => {
    const built = makeApp(makeReport({ workflowStatus: 'received' }));
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/reports/${REPORT_ID}/workflow`,
      payload: actionBody({ status: 'resolved', note: 'Çözüldü' }),
    });

    expect(response.statusCode).toBe(422);
    expect(built.repository.advanceWorkflow).not.toHaveBeenCalled();
  });

  it('atama için birim zorunludur', async () => {
    const built = makeApp(makeReport({ workflowStatus: 'under_review' }));
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/reports/${REPORT_ID}/workflow`,
      payload: actionBody({ status: 'assigned', assignedUnit: null }),
    });

    expect(response.statusCode).toBe(422);
    expect(built.repository.advanceWorkflow).not.toHaveBeenCalled();
  });

  it('çözüldü için vatandaş notu zorunludur', async () => {
    const built = makeApp(makeReport({ workflowStatus: 'assigned', assignedUnit: 'Fen İşleri' }));
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/reports/${REPORT_ID}/workflow`,
      payload: actionBody({ status: 'resolved', note: '   ' }),
    });

    expect(response.statusCode).toBe(422);
    expect(built.repository.advanceWorkflow).not.toHaveBeenCalled();
  });

  it('aynı duruma not eklemeyi kabul eder', async () => {
    const report = makeReport({ workflowStatus: 'in_progress', assignedUnit: 'Fen İşleri' });
    const built = makeApp(report, report);
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/reports/${REPORT_ID}/workflow`,
      payload: actionBody({ status: 'in_progress', note: 'Ekip sahada.' }),
    });

    expect(response.statusCode).toBe(200);
    expect(built.repository.advanceWorkflow).toHaveBeenCalled();
  });

  it('geçersiz gövdeyi 422 ile reddeder', async () => {
    const built = makeApp(makeReport());
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/reports/${REPORT_ID}/workflow`,
      payload: { status: 'assigned' },
    });

    expect(response.statusCode).toBe(422);
  });
});
