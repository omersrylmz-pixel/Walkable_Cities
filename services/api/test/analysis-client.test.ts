import { afterEach, describe, expect, it, vi } from 'vitest';

import { AnalysisClient } from '../src/clients/analysis-client.js';

function analyzePayload(): Record<string, unknown> {
  return {
    requestId: 'req-1',
    backend: 'onnx',
    deterministic: true,
    models: [
      {
        role: 'detector',
        name: 'detector',
        version: 'abc123',
        loaded: true,
        path: '/app/models/detector.onnx',
        inputSize: 640,
        error: null,
      },
      {
        role: 'segmenter',
        name: 'segmenter',
        version: 'def456',
        loaded: true,
        path: '/app/models/segmenter.onnx',
        inputSize: 512,
        error: null,
      },
      {
        role: 'crosswalk',
        name: 'crosswalk',
        version: 'ghi789',
        loaded: true,
        path: '/app/models/crosswalk.onnx',
        inputSize: 512,
        error: null,
      },
      {
        role: 'surface_classifier',
        name: 'surface_classifier',
        version: 'jkl012',
        loaded: true,
        path: '/app/models/surface_classifier.onnx',
        inputSize: 224,
        error: null,
      },
    ],
    image: {
      width: 640,
      height: 480,
      originalWidth: 640,
      originalHeight: 480,
      mimeType: 'image/jpeg',
      sha256: 'a'.repeat(64),
      byteSize: 1234,
    },
    detections: [
      {
        label: 'surface_defect',
        classId: 3,
        confidence: 0.98,
        box: { x: 96, y: 72, width: 448, height: 336 },
        overlapRatio: 0.05,
        crosswalkOverlapRatio: 0,
        severity: 3,
        violationType: 'yuzey_bozulmasi',
      },
    ],
    segmentation: {
      walkableAreaRatio: 0.04,
      sidewalkRatio: 0.04,
      crosswalkRatio: 0,
      obstacleRatio: 0,
    },
    metrics: {
      overlapRatio: 0.05,
      obstructionRatio: 0.02,
      topConfidence: 0.98,
      detectionCount: 1,
    },
    score: { raw: 0.76, calibrated: 0.76, temperature: 1 },
    decision: {
      outcome: 'manual_review',
      status: 'pending_review',
      reason: 'Skor 0.76 manuel inceleme bandında (0.60–0.85)',
      thresholds: { autoAccept: 0.85, manualReview: 0.6 },
    },
    latency: {
      preprocessMs: 12,
      detectorMs: 400,
      segmenterMs: 600,
      surfaceClassifierMs: 300,
      postprocessMs: 5,
      totalMs: 1317,
    },
    modelVersion:
      'detector@abc123+segmenter@def456+crosswalk@ghi789+surface_classifier@jkl012',
    analyzedAt: '2026-12-22T00:00:00Z',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AnalysisClient', () => {
  it('crosswalk ve surface_classifier rolleriyle gelen yanıtı ayrıştırır', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(analyzePayload()), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await new AnalysisClient('http://ai-service:8000', 5_000).analyze({
      buffer: Buffer.from('jpeg-bytes'),
      mimeType: 'image/jpeg',
      requestId: 'req-1',
    });

    expect(result.outcome).toBe('manual_review');
    expect(result.score).toBeCloseTo(0.76, 6);
    expect(result.detectorName).toBe('detector');
    expect(result.segmenterName).toBe('segmenter');
    expect(result.detections[0]?.label).toBe('surface_defect');
    expect(result.latencyMs).toBe(1317);
  });

  it('bilinmeyen model rolünde sözleşme hatası verir', async () => {
    const payload = analyzePayload();
    (payload.models as Array<Record<string, unknown>>)[3]!.role = 'unknown_role';
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify(payload), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    );

    await expect(
      new AnalysisClient('http://ai-service:8000', 5_000).analyze({
        buffer: Buffer.from('jpeg-bytes'),
        mimeType: 'image/jpeg',
      }),
    ).rejects.toThrow(/beklenen sözleşmeye uymuyor/u);
  });
});
