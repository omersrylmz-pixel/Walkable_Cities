import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth/server', () => ({ getSessionUser: vi.fn() }));
vi.mock('@/lib/api-client', () => ({ fetchReportImage: vi.fn() }));

import { fetchReportImage } from '@/lib/api-client';
import { getSessionUser } from '@/lib/auth/server';
import { GET } from './route';

const ID = '3f5d1f9e-6f9f-4b3f-9d3b-6d1f9a2c4b7e';
const call = (kind: string, id = ID) => GET(new Request('http://local.test'), { params: Promise.resolve({ id, kind }) });

describe('report image proxy privacy boundary', () => {
  beforeEach(() => vi.clearAllMocks());
  it('returns 401 without a session and does not call upstream', async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    const response = await call('anonymized');
    expect(response.status).toBe(401);
    expect(fetchReportImage).not.toHaveBeenCalled();
  });

  it('blocks viewer access to original imagery before upstream', async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ role: 'viewer' } as never);
    const response = await call('original');
    expect(response.status).toBe(403);
    expect(fetchReportImage).not.toHaveBeenCalled();
  });

  it('serves only the requested anonymized kind with private safety headers', async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ role: 'viewer' } as never);
    vi.mocked(fetchReportImage).mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/png', 'content-length': '3' } }));
    const response = await call('anonymized');
    expect(response.status).toBe(200);
    expect(await response.arrayBuffer()).toEqual(new Uint8Array([1, 2, 3]).buffer);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('cache-control')).toBe('private, max-age=0, no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-disposition')).toBe('inline');
    expect(fetchReportImage).toHaveBeenCalledWith(ID, 'anonymized');
  });

  it('rejects malformed IDs and kinds before upstream', async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ role: 'viewer' } as never);
    expect((await call('anonymized', 'not-a-uuid')).status).toBe(400);
    expect((await call('original-kind')).status).toBe(400);
    expect(fetchReportImage).not.toHaveBeenCalled();
  });
});
