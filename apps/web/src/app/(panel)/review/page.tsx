import Link from 'next/link';
import { ReportMap, type MapPoint } from '@/components/map/report-map';
import { ApiErrorPanel } from '@/components/ui/api-error-panel';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { getReport, getReviewQueue } from '@/lib/api-client';
import { requireReviewer } from '@/lib/auth/server';
import { VIOLATION_LABELS, formatAge, formatDateTime, formatScore } from '@/lib/format';
import { matchesSelectedReport, parseReviewOffset, recordedDecisionLabel, selectionHref, stalePageRecoveryOffset } from '@/lib/review-workspace';
import { VIOLATION_TYPES, type ReportSummaryDto, type ViolationType } from '@/lib/types';

export const metadata = { title: 'Belediye inceleme çalışma alanı' };
export const dynamic = 'force-dynamic';
type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => Array.isArray(v) ? v[0] : v;
const pickViolation = (v: string | undefined): ViolationType | undefined => v && (VIOLATION_TYPES as readonly string[]).includes(v) ? v as ViolationType : undefined;
const pickScore = (v: string | undefined): number | undefined => { const n = v ? Number(v.replace(',', '.')) : NaN; return Number.isFinite(n) && n >= 0 && n <= 1 ? n : undefined; };
function aiLabel(report: Pick<ReportSummaryDto, 'analysisStatus'>): string {
  switch (report.analysisStatus) {
    case 'failed': return 'AI analizi başarısız';
    case 'not_requested': return 'AI analizi istenmedi';
    case 'pending': return 'AI bekliyor';
    case 'running': return 'AI analiz ediyor';
    case 'succeeded': return 'AI tamamlandı';
    default: return 'AI durumu bilinmiyor';
  }
}

export default async function ReviewWorkspace({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireReviewer('/review');
  const params = await searchParams;
  const violationType = pickViolation(first(params.violationType));
  const minScore = pickScore(first(params.minScore));
  const maxScore = pickScore(first(params.maxScore));
  const requestedOffset = parseReviewOffset(first(params.offset));
  const loadQueue = (pageOffset: number) => getReviewQueue({ violationType, minScore, maxScore, limit: 20, offset: pageOffset });
  let queue;
  try {
    queue = await loadQueue(requestedOffset);
    const recoveryOffset = stalePageRecoveryOffset(requestedOffset, queue.total, queue.limit, queue.items.length);
    if (recoveryOffset !== null) {
      queue = await loadQueue(recoveryOffset);
    }
  } catch (error) {
    return <><PageHeader title="İnceleme" description="Manuel karar bekleyen ihbarlar." /><ApiErrorPanel error={error} title="İnceleme kuyruğu alınamadı" /></>;
  }
  const offset = queue.offset;
  const selectedId = first(params.selected);
  const filterBase = `/review?violationType=${encodeURIComponent(violationType ?? '')}&minScore=${encodeURIComponent(String(minScore ?? ''))}&maxScore=${encodeURIComponent(String(maxScore ?? ''))}`;
  const summary = queue.items.find((item) => item.id === selectedId) ?? queue.items[0] ?? null;
  let report = null;
  let detailError: unknown = null;
  if (summary) { try { const loaded = await getReport(summary.id); if (matchesSelectedReport(summary.id, loaded.id)) report = loaded; else detailError = new Error('Seçili kayıt doğrulanamadı.'); } catch (error) { detailError = error; } }
  const image = report?.images.find((item) => item.kind === 'anonymized');
  const points: MapPoint[] = queue.items.map((item) => ({ id: item.id, lat: item.location.latitude, lng: item.location.longitude, violationType: item.violationType, status: item.status, score: item.confidenceScore, capturedAt: item.capturedAt, cell: item.h3.cell }));

  return <>
    <PageHeader eyebrow="Belediye çalışma alanı" title="İnceleme" description="Harita, kuyruk ve anonim kanıt aynı ekranda." />
    {detailError ? <div className="mb-3"><ApiErrorPanel error={detailError} title="Seçili ihbarın kanıtı alınamadı" /></div> : null}
    <nav className="mb-3 flex gap-2 overflow-x-auto rounded-[3px] border border-border bg-card p-2 lg:hidden" aria-label="İnceleme bölümleri">
      <a href="#review-queue" className={buttonVariants({ size: 'sm', variant: 'outline' })}>Kuyruk</a><a href="#review-map" className={buttonVariants({ size: 'sm', variant: 'outline' })}>Harita</a><a href="#review-evidence" className={buttonVariants({ size: 'sm', variant: 'outline' })}>Kanıt</a>
    </nav>
    <div className="grid gap-3 xl:grid-cols-[18rem_minmax(0,1fr)_22rem]">
      <Card id="review-queue" className="order-2 xl:order-1"><CardHeader className="pb-2"><CardTitle className="text-base">İnceleme kuyruğu <span className="font-mono text-xs text-muted-foreground">{queue.total}</span></CardTitle></CardHeader><CardContent className="max-h-[42rem] space-y-1.5 overflow-y-auto p-2"><form className="mb-2 grid gap-2" method="get"><label className="text-[11px] text-muted-foreground" htmlFor="workspace-violation">İhlal türü</label><select id="workspace-violation" name="violationType" defaultValue={violationType ?? ''} className="h-8 rounded border bg-card px-2 text-xs"><option value="">Tüm ihlaller</option>{VIOLATION_TYPES.map((v) => <option key={v} value={v}>{VIOLATION_LABELS[v]}</option>)}</select><div className="grid grid-cols-2 gap-2"><label className="text-[11px] text-muted-foreground">Min skor<input name="minScore" type="number" min="0" max="1" step=".05" defaultValue={minScore} placeholder="0.00" className="mt-1 h-8 w-full rounded border px-2 font-mono text-xs" /></label><label className="text-[11px] text-muted-foreground">Max skor<input name="maxScore" type="number" min="0" max="1" step=".05" defaultValue={maxScore} placeholder="1.00" className="mt-1 h-8 w-full rounded border px-2 font-mono text-xs" /></label></div><button className={buttonVariants({ size: 'sm' })}>Filtrele</button></form>{queue.items.length === 0 ? <EmptyState title="Kuyruk temiz" description="Bekleyen ihbar bulunmuyor." /> : queue.items.map((item) => <Link key={item.id} href={selectionHref(`${filterBase}&offset=${offset}`, item.id)} aria-current={item.id === summary?.id ? 'true' : undefined} className={`block rounded-[3px] border p-2.5 ${item.id === summary?.id ? 'border-primary bg-primary/5' : 'border-transparent hover:border-border'}`}><div className="flex justify-between gap-2 text-[13px]"><span className="font-medium">{VIOLATION_LABELS[item.violationType]}</span><span className="font-mono text-[11px]">{formatScore(item.confidenceScore)}</span></div><div className="mt-1 flex justify-between gap-2 text-[11px] text-muted-foreground"><span>{aiLabel(item)}</span><span>{formatAge(item.capturedAt)}</span></div></Link>)}{queue.total > 0 ? <div className="flex justify-between pt-2 text-xs">{offset > 0 ? <Link className={buttonVariants({ size: 'sm', variant: 'ghost' })} href={`${filterBase}&offset=${Math.max(0, offset - queue.limit)}`}>Önceki</Link> : <span />}{offset + queue.items.length < queue.total ? <Link className={buttonVariants({ size: 'sm', variant: 'ghost' })} href={`${filterBase}&offset=${offset + queue.limit}`}>Sonraki</Link> : <span />}</div> : null}</CardContent></Card>
      <Card id="review-map" className="order-1 min-w-0 xl:order-2"><CardHeader className="pb-2"><CardTitle className="text-base">Harita</CardTitle></CardHeader><CardContent className="p-2"><ReportMap points={points} canReview h3={null} selectionBase={`${filterBase}&offset=${encodeURIComponent(String(offset))}`} /></CardContent></Card>
      <Card id="review-evidence" className="order-3 self-start xl:sticky xl:top-16"><CardHeader className="pb-2"><CardTitle className="text-base">Kanıt ve özet</CardTitle></CardHeader><CardContent className="space-y-3 p-3">{report && image ? <img src={`/api/reports/${report.id}/images/anonymized`} alt="Anonimleştirilmiş ihbar kanıtı" className="aspect-[4/3] w-full rounded-[3px] border border-border object-cover" /> : <div className="flex aspect-[4/3] items-center justify-center rounded-[3px] border border-dashed border-border bg-muted/30 p-4 text-center text-[12px] text-muted-foreground">Anonimleştirilmiş kanıt bulunamadı. Orijinal görsel bu çalışma alanında gösterilmez.</div>}{report ? <><div><p className="font-mono text-[11px] text-muted-foreground">{report.trackingCode}</p><h2 className="mt-1 font-semibold">{VIOLATION_LABELS[report.violationType]}</h2><p className="text-[12px] text-muted-foreground">{formatDateTime(report.capturedAt)}</p></div><dl className="divide-y divide-border border-y text-[12px]"><div className="flex justify-between gap-2 py-2"><dt>AI durumu</dt><dd className="font-medium">{aiLabel(report)}</dd></div><div className="flex justify-between gap-2 py-2"><dt>Skor</dt><dd className="font-mono">{formatScore(report.confidenceScore)}</dd></div><div className="flex justify-between gap-2 py-2"><dt>Kayıtlı karar</dt><dd className="font-medium">{recordedDecisionLabel(report.decision)}</dd></div></dl><Link href={`/review/${report.id}`} className={buttonVariants({ className: 'w-full' })}>Ayrıntılı incelemeye git</Link></> : <p className="text-[13px] text-muted-foreground">Kuyruktan bir ihbar seçin.</p>}</CardContent></Card>
    </div>
  </>;
}
