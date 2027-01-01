import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children, ...props }: any) => ({ type: 'a', props: { ...props, children } }) }));
vi.mock('@/lib/auth/server', () => ({ requireReviewer: vi.fn(async () => ({ role: 'moderator' })) }));
vi.mock('@/lib/api-client', () => ({ getReviewQueue: vi.fn(), getReport: vi.fn() }));
vi.mock('@/components/map/report-map', () => ({ ReportMap: () => ({ type: 'map', props: {} }) }));

import ReviewWorkspace from './page';
import { getReport, getReviewQueue } from '@/lib/api-client';

const summary = (id: string) => ({ id, trackingCode: id, violationType: 'kaldirim_isgali', status: 'pending_review', analysisStatus: 'failed', decision: null, confidenceScore: null, location: { latitude: 41, longitude: 29 }, capturedAt: '2026-01-01T00:00:00Z', h3: { cell: null }, imageCount: 1 });
const detail = (id: string, kinds: Array<'original' | 'anonymized'>) => ({ ...summary(id), clientReportId: id, statusLabel: 'İncelemede', workflowStatus: 'under_review', violationLabel: null, severity: null, description: null, receivedAt: '2026-01-01T00:00:00Z', location: { latitude: 41, longitude: 29, accuracyM: null, source: 'device' }, addressText: null, areaLabel: null, assignedUnit: null, slaDueAt: null, resolvedAt: null, publicVisibility: true, source: 'mobile', h3: { cell: null, resolution: 8 }, modelVersion: null, aiMetadata: null, duplicateOf: null, duplicateScore: null, anonymizedAt: null, retentionExpiresAt: '2027-01-01T00:00:00Z', integrity: null, images: kinds.map((kind, i) => ({ id: `${id}-${i}`, kind, storagePath: `${id}-${kind}`, mimeType: 'image/png', byteSize: 1, width: 10, height: 10, sha256: 'x', blurApplied: kind === 'anonymized', createdAt: '2026-01-01T00:00:00Z' })), createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' });
const nodes = (node: any): any[] => !node || typeof node !== 'object' ? [] : [node, ...(Array.isArray(node.props?.children) ? node.props.children : [node.props?.children]).flatMap(nodes)];
async function render(selected: string, loaded: any, items = [summary('A'), summary('B')]) { vi.mocked(getReviewQueue).mockResolvedValue({ items, total: items.length, limit: 20, offset: 0, thresholds: { autoAccept: .85, manualReview: .6 } } as never); vi.mocked(getReport).mockResolvedValue(loaded as never); return ReviewWorkspace({ searchParams: Promise.resolve({ selected }) }); }

describe('ReviewWorkspace evidence binding', () => {
  it('renders matching B anonymized evidence only', async () => { const tree = await render('B', detail('B', ['anonymized', 'original'])); const images = nodes(tree).filter((node) => node.type === 'img'); expect(images).toHaveLength(1); expect(images[0].props.src).toBe('/api/reports/B/images/anonymized'); });
  it('rejects mismatched A detail when B is selected', async () => { const tree = await render('B', detail('A', ['anonymized'])); expect(nodes(tree).some((node) => node.type === 'img')).toBe(false); });
  it('suppresses original-only evidence', async () => { const tree = await render('A', detail('A', ['original']), [summary('A')]); expect(nodes(tree).some((node) => node.type === 'img')).toBe(false); });
});
