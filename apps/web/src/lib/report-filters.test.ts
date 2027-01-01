import { describe, expect, it } from 'vitest';

import { buildReportListHref, firstParam, parseReportFilters, pickOffset, pickScore, reportDetailHref } from './report-filters';

function fromValues(values: Record<string, string>) {
  return (key: string): string | undefined => values[key];
}

describe('İhbar filtreleri', () => {
  it('geçerli değerleri API sorgusuna çevirir', () => {
    const filters = parseReportFilters(
      fromValues({
        status: 'approved',
        violationType: 'kaldirim_isgali',
        sort: 'score',
        minScore: '0,75',
        maxScore: '1',
      }),
    );

    expect(filters).toEqual({
      status: 'approved',
      violationType: 'kaldirim_isgali',
      workflowStatus: undefined,
      search: undefined,
      sort: 'score',
      minScore: 0.75,
      maxScore: 1,
    });
  });

  it('operasyon durumu ve takip kodu aramasını ayrıştırır', () => {
    const filters = parseReportFilters(
      fromValues({
        workflowStatus: 'assigned',
        search: '  yy-7k3m9q  ',
        sort: 'recent',
      }),
    );

    expect(filters.workflowStatus).toBe('assigned');
    expect(filters.search).toBe('yy-7k3m9q');
  });

  it('geçersiz operasyon durumunu ve çok kısa aramayı yok sayar', () => {
    const filters = parseReportFilters(
      fromValues({
        workflowStatus: 'bilinmeyen',
        search: 'y',
      }),
    );

    expect(filters.workflowStatus).toBeUndefined();
    expect(filters.search).toBeUndefined();
  });

  it('geçersiz değerleri yok sayar ve sıralamayı en yeniye çeker', () => {
    const filters = parseReportFilters(
      fromValues({
        status: 'bilinmeyen',
        violationType: 'x',
        sort: 'abc',
        minScore: '2',
        maxScore: '-1',
      }),
    );

    expect(filters).toEqual({
      status: undefined,
      violationType: undefined,
      sort: 'recent',
      minScore: undefined,
      maxScore: undefined,
    });
  });

  it('ilk parametreyi ve geçerli offseti seçer', () => {
    expect(firstParam(['a', 'b'])).toBe('a');
    expect(firstParam(undefined)).toBeUndefined();
    expect(pickOffset('-3')).toBe(0);
    expect(pickOffset('1e3')).toBe(0);
    expect(pickOffset('9007199254740992')).toBe(0);
    expect(pickOffset('40')).toBe(40);
    expect(pickScore('0,85')).toBe(0.85);
  });

  it('skor sınırlarını sıkı doğrular ve ters çifti yükselen aralığa çevirir', () => {
    expect(pickScore(' 0,85 ')).toBe(0.85);
    expect(pickScore('')).toBeUndefined();
    expect(pickScore('1e-1')).toBeUndefined();
    expect(pickScore('0x1')).toBeUndefined();
    expect(parseReportFilters(fromValues({ minScore: '0.9', maxScore: '0.2', sort: 'recent' }))).toMatchObject({ minScore: 0.2, maxScore: 0.9 });
    expect(parseReportFilters(fromValues({ minScore: '0.4', sort: 'recent' }))).toMatchObject({ minScore: 0.4, maxScore: undefined });
  });
  it('builds an allowlisted encoded detail backlink', () => {
    const filters = parseReportFilters(fromValues({ status: 'approved', search: 'YY / 1', sort: 'score', minScore: '0', maxScore: '1', unknown: 'token' }));
    expect(reportDetailHref('id/1', filters, 40)).toBe('/reports/id%2F1?status=approved&search=YY+%2F+1&sort=score&minScore=0&maxScore=1&offset=40');
    expect(buildReportListHref(parseReportFilters(() => undefined))).toBe('/reports');
  });
});
