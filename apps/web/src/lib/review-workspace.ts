export function selectionHref(base: string, id: string): string {
  return `${base}${base.includes('?') ? '&' : '?'}selected=${encodeURIComponent(id)}`;
}
export function matchesSelectedReport(selectedId: string | undefined, reportId: string | undefined): boolean {
  return Boolean(selectedId && reportId && selectedId === reportId);
}
export function recordedDecisionLabel(decision: string | null | undefined): string {
  return decision ?? 'Kayıtlı karar yok';
}
