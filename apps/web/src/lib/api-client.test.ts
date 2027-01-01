import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAllReportSummaries, REPORT_PAGE_READ_CONCURRENCY } from './api-client';

const response = (offset: number, total: number) => new Response(JSON.stringify({ data: Array.from({ length: 100 }, (_, i) => ({ id: `${offset + i}` })), pagination: { total, limit: 100, offset, hasMore: offset + 100 < total } }), { status: 200, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('getAllReportSummaries page reads', () => {
  it('bounds follow-up concurrency and preserves page order, filters, and cap', async () => {
    let active = 0;
    let maxActive = 0;
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(url); active += 1; maxActive = Math.max(maxActive, active);
      const parsed = new URL(url);
      await new Promise((resolve) => setTimeout(resolve, parsed.searchParams.get('offset') === '0' ? 0 : 10 - Number(parsed.searchParams.get('offset')) / 100)); active -= 1;
      return response(Number(parsed.searchParams.get('offset')), 700);
    }));
    const result = await getAllReportSummaries(650, { violationType: 'kaldirim_isgali', minScore: .2, maxScore: .8 });
    expect(maxActive).toBe(REPORT_PAGE_READ_CONCURRENCY);
    expect(calls).toHaveLength(7);
    expect(result).toHaveLength(650);
    expect(result[0].id).toBe('0');
    expect(result[649].id).toBe('649');
    expect(calls.every((url) => url.includes('violationType=kaldirim_isgali') && url.includes('minScore=0.2') && url.includes('maxScore=0.8'))).toBe(true);
  });

  it('rejects on a page failure instead of returning partial rows', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Number(new URL(url).searchParams.get('offset')) === 100 ? new Response('failure', { status: 503 }) : response(0, 200)));
    await expect(getAllReportSummaries(200)).rejects.toThrow();
  });
});
