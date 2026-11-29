import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';

import { buildApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import type { AppContext } from '../src/context.js';
import type { Pool } from '../src/db/pool.js';
import { AnalyticsService } from '../src/modules/analytics/analytics.service.js';
import type { ReportsRepository } from '../src/modules/reports/reports.repository.js';
import { ReportsService } from '../src/modules/reports/reports.service.js';
import type { ReportDto } from '../src/modules/reports/reports.types.js';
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

function makeReport(overrides: Partial<ReportDto> = {}): ReportDto {
  return {
    id: REPORT_ID,
    clientReportId: '3f5d1f9e-6f9f-4b3f-9d3b-6d1f9a2c4b7e',
    trackingCode: 'YY-7K3M9Q',
    workflowStatus: 'assigned',
    statusLabel: 'Ekibe atandı',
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
    assignedUnit: 'Fen İşleri',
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

function makeApp(report: ReportDto | null): {
  app: Promise<FastifyInstance>;
  repository: ReportsRepository;
} {
  const repository = {
    findByClientReportId: vi.fn(async () => null),
    findById: vi.fn(async () => null),
    findByTrackingCode: vi.fn(async () => report),
    list: vi.fn(async () => ({ items: [], total: 0, limit: 20, offset: 0 })),
    listNearby: vi.fn(async () => [
      {
        id: REPORT_ID,
        violationType: 'kaldirim_isgali' as const,
        violationLabel: 'Kaldırım İşgali',
        status: 'assigned' as const,
        statusLabel: 'Ekibe atandı',
        location: { latitude: 41.008, longitude: 28.978 },
        distanceBucket: '50 m içinde',
        createdAt: '2026-03-15T12:00:00.000Z',
        thumbnailUrl: `/v1/public/reports/${REPORT_ID}/thumbnail`,
      },
    ]),
    listPublicEvents: vi.fn(async () => [
      {
        status: 'received' as const,
        label: 'Alındı',
        at: '2026-03-15T12:00:00.000Z',
        note: 'İhbar bize ulaştı.',
      },
      {
        status: 'assigned' as const,
        label: 'Ekibe atandı',
        at: '2026-03-15T12:05:00.000Z',
        note: null,
      },
    ]),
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

describe('Kamuya açık takip ve harita uçları', () => {
  let app: FastifyInstance | null = null;

  afterEach(async () => {
    await app?.close();
    app = null;
  });

  it('takip koduyla güvenli özet ve zaman çizelgesi döner', async () => {
    const built = makeApp(makeReport());
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: '/v1/public/reports/yy-7k3m9q',
    });

    expect(response.statusCode).toBe(200);
    const data = response.json().data;
    expect(data).toMatchObject({
      trackingCode: 'YY-7K3M9Q',
      status: 'assigned',
      statusLabel: 'Ekibe atandı',
      areaLabel: 'Kadıköy',
    });
    // Tam koordinat ve AI skoru asla dönmemeli.
    expect(JSON.stringify(data)).not.toContain('41.0082');
    expect(JSON.stringify(data)).not.toContain('confidenceScore');
    expect(data.timeline).toHaveLength(2);
    expect(built.repository.findByTrackingCode).toHaveBeenCalledWith('YY-7K3M9Q');
  });

  it('bilinmeyen takip kodunda 404 döner', async () => {
    const built = makeApp(null);
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: '/v1/public/reports/YY-XXXXXX',
    });

    expect(response.statusCode).toBe(404);
  });

  it('yakındaki ihbarları yuvarlanmış konumla döner', async () => {
    const built = makeApp(makeReport());
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: '/v1/public/reports/nearby?latitude=41.0082&longitude=28.9784&filter=open',
    });

    expect(response.statusCode).toBe(200);
    const items = response.json().data.items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: REPORT_ID,
      distanceBucket: '50 m içinde',
      statusLabel: 'Ekibe atandı',
    });
    // Kesin mesafe kamuya açık yanıtta yer almaz.
    expect(JSON.stringify(items)).not.toContain('distanceM');
    expect(built.repository.listNearby).toHaveBeenCalledWith(
      expect.objectContaining({ radiusM: 150, windowDays: 30, filter: 'open' }),
    );
  });

  it('geçersiz yakınlık parametresini 422 ile reddeder', async () => {
    const built = makeApp(makeReport());
    app = await built.app;
    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: '/v1/public/reports/nearby?latitude=41&longitude=29&radiusM=5000',
    });

    expect(response.statusCode).toBe(422);
  });
});
