export function selectionHref(base: string, id: string): string {
  const url = new URL(base, 'http://review.local');
  url.searchParams.delete('selected');
  url.searchParams.set('selected', id);
  return `${url.pathname}${url.search}${url.hash}`;
}
export function parseReviewOffset(value: string | undefined): number {
  if (!value || !/^\d+$/u.test(value)) return 0;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}
export function lastReviewOffset(total: number, limit: number): number {
  return total > 0 && limit > 0 ? Math.floor((total - 1) / limit) * limit : 0;
}
export function stalePageRecoveryOffset(requested: number, total: number, limit: number, itemCount: number): number | null {
  if (itemCount !== 0 || total <= 0 || requested < total) return null;
  const candidate = lastReviewOffset(total, limit);
  return candidate === requested ? null : candidate;
}
export function matchesSelectedReport(selectedId: string | undefined, reportId: string | undefined): boolean {
  return Boolean(selectedId && reportId && selectedId === reportId);
}
export function recordedDecisionLabel(decision: string | null | undefined): string {
  return decision ?? 'Kayıtlı karar yok';
}
