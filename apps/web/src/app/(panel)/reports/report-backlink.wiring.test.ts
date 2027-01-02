import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: 'a' }));
vi.mock('@/lib/auth/server', () => ({ requireUser: vi.fn(async () => ({ role: 'viewer' })) }));
vi.mock('@/lib/api-client', () => ({ listReports: vi.fn(), getReport: vi.fn(), getAudit: vi.fn(), getMeta: vi.fn(), listReportEvents: vi.fn() }));

import ReportsPage from './page';
import ReportDetailPage from './[id]/page';
import { getAudit, getMeta, getReport, listReportEvents, listReports } from '@/lib/api-client';

const summary = { id: 'report/1', trackingCode: 'YY-1', violationType: 'kaldirim_isgali', status: 'approved', workflowStatus: 'resolved', statusLabel: 'Çözüldü', decision: 'manual_accept', confidenceScore: 0, severity: 1, description: 'synthetic', capturedAt: '2026-01-01T00:00:00Z', receivedAt: '2026-01-01T00:00:00Z', location: { latitude: 41, longitude: 29, accuracyM: null, source: 'device' }, addressText: null, areaLabel: 'Kadıköy', assignedUnit: null, slaDueAt: null, resolvedAt: null, publicVisibility: true, source: 'test', h3: { cell: null, resolution: 8 }, modelVersion: null, aiMetadata: null, duplicateOf: null, duplicateScore: null, anonymizedAt: null, retentionExpiresAt: '2027-01-01T00:00:00Z', integrity: null, imageCount: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', analysisStatus: 'succeeded' };
const detail = { ...summary, clientReportId: 'client-1', violationLabel: null, images: [{ id: 'image-1', kind: 'anonymized', storagePath: 'synthetic', mimeType: 'image/png', byteSize: 1, width: 1, height: 1, sha256: 'x', blurApplied: true, createdAt: '2026-01-01T00:00:00Z' }], integrity: null };
const flatten = (root: any): any[] => {
  const seen = new Set<object>();
  const visit = (node: any): any[] => {
    if (!node || typeof node !== 'object' || seen.has(node)) return [];
    seen.add(node);
    return [node, ...Object.values(node).flatMap(visit)];
  };
  return visit(root);
};

describe('reports detail backlink wiring', () => {
  it('renders list detail href with recognized filters and recovered offset', async () => {
    vi.mocked(listReports).mockResolvedValue({ items: [summary], pagination: { total: 41, limit: 20, offset: 40 } } as never);
    const tree = await ReportsPage({ searchParams: Promise.resolve({ status: 'approved', search: 'YY / 1', sort: 'score', minScore: '0', maxScore: '1', offset: '40', ok: '1', token: 'secret' }) });
    const links = flatten(tree).filter((node) => typeof node.props?.href === 'string');
    const detailLink = links.find((node) => String(node.props.href).startsWith('/reports/'));
    expect(detailLink?.props.href).toBe('/reports/report%2F1?status=approved&search=YY+%2F+1&sort=score&minScore=0&maxScore=1&offset=40');
    expect(detailLink?.props.href).not.toContain('token');
  });

  it('renders safe plain reports fallback for direct detail access', async () => {
    vi.mocked(getReport).mockResolvedValue(detail as never);
    vi.mocked(getAudit).mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 } as never);
    vi.mocked(getMeta).mockResolvedValue({ thresholds: { autoAccept: .85, manualReview: .6 }, violationTypes: [] } as never);
    vi.mocked(listReportEvents).mockResolvedValue([]);
    const tree = await ReportDetailPage({ params: Promise.resolve({ id: 'report/1' }), searchParams: Promise.resolve({ ok: '1', token: 'secret', returnTo: 'https://evil.test' }) });
    const back = flatten(tree).find((node) => node.props?.href === '/reports' || String(node.props?.children).includes('Listeye dön'));
    expect(back?.props?.href).toBe('/reports');
  });
});
