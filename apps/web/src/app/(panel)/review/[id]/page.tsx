import { ImageOff } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { CitizenTimeline } from '@/components/reports/citizen-timeline';
import { ReportImage } from '@/components/reports/report-image';
import { StatusBadge } from '@/components/reports/status-badge';
import { WorkflowBadge } from '@/components/reports/workflow-badge';
import { WorkflowForm } from '@/components/reports/workflow-form';
import { ApiErrorPanel } from '@/components/ui/api-error-panel';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ApiError, getAudit, getMeta, getReport, listReportEvents } from '@/lib/api-client';
import { DEV_USERS } from '@/lib/auth/dev-users';
import { canViewOriginal } from '@/lib/auth/roles';
import { requireReviewer } from '@/lib/auth/server';
import {
  DECISION_LABELS,
  STATUS_LABELS,
  VIOLATION_LABELS,
  formatAge,
  formatDateTime,
  formatPercent,
  formatScore,
} from '@/lib/format';
import type { AuditEntry } from '@/lib/types';
import { cn } from '@/lib/utils';

import { DecisionForm } from './decision-form';

export const metadata = { title: 'İhbar incelemesi' };
export const dynamic = 'force-dynamic';

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const DEV_ACTOR_NAMES = new Map<string, string>(
  Object.values(DEV_USERS).map((user) => [user.sub, user.name]),
);

const ACTION_LABELS: Record<string, string> = {
  'report.created': 'İhbar oluşturuldu',
  'report.status_changed': 'Durum değişti',
  'report.decision.manual': 'Manuel karar',
  'report.decision.auto': 'Otomatik karar',
  'report.anonymized': 'Anonimleştirildi',
  'report.retention_purged': 'Saklama süresi doldu',
};

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

function payloadSummary(entry: AuditEntry): string {
  const payload = entry.payload ?? {};
  const note = typeof payload.note === 'string' ? payload.note : null;
  if (note) return note;
  const keys = Object.keys(payload);
  if (keys.length === 0) return '—';
  return JSON.stringify(payload);
}

function actorLabel(actorId: string | null): string {
  if (!actorId) return 'Sistem';
  return DEV_ACTOR_NAMES.get(actorId) ?? `${actorId.slice(0, 8)}…`;
}

/** AI analiz hattının tanılama özetini (kaynak, tespit, gerekçe) çıkarır. */
function aiSummary(report: {
  modelVersion: string | null;
  aiMetadata: Record<string, unknown> | null;
}): { source: string; detections: string; reasons: string } {
  const meta = report.aiMetadata ?? {};
  const source = typeof meta.source === 'string' ? meta.source : 'bilinmiyor';
  const detections = Array.isArray(meta.detections)
    ? `${meta.detections.length} tespit`
    : '—';
  const reasons = Array.isArray(meta.reasons) && meta.reasons.length > 0
    ? meta.reasons.map((reason) => String(reason)).join(', ')
    : '—';

  return { source, detections, reasons };
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 px-4 py-2">
      <dt className="font-mono text-[10px] uppercase leading-5 tracking-[0.1em] text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 text-[13px] leading-5">{children}</dd>
    </div>
  );
}

export default async function ReviewDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireReviewer();
  const { id } = await params;
  const sp = await searchParams;
  const success = first(sp.ok) === '1';

  let report: Awaited<ReturnType<typeof getReport>>;
  let audit: Awaited<ReturnType<typeof getAudit>>;
  let meta: Awaited<ReturnType<typeof getMeta>>;
  let events: Awaited<ReturnType<typeof listReportEvents>>;

  try {
    [report, audit, meta, events] = await Promise.all([
      getReport(id),
      getAudit(id, { limit: 50 }),
      getMeta(),
      listReportEvents(id),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return (
      <>
        <PageHeader title="İhbar incelemesi" />
        <ApiErrorPanel error={error} title="İhbar yüklenemedi" />
      </>
    );
  }

  const privileged = canViewOriginal(user.role);
  const requestedView = first(sp.view) === 'original' ? 'original' : 'anonymized';
  const originalImage = report.images.find((image) => image.kind === 'original');
  const anonymizedImage = report.images.find((image) => image.kind === 'anonymized');
  const view = requestedView === 'original' && privileged && originalImage ? 'original' : 'anonymized';
  const image = view === 'original' ? originalImage : anonymizedImage;
  const imageKind = view === 'original' ? 'original' : 'anonymized';
  const ai = aiSummary(report);
  const osmHref = `https://www.openstreetmap.org/?mlat=${report.location.latitude}&mlon=${report.location.longitude}#map=18/${report.location.latitude}/${report.location.longitude}`;

  return (
    <>
      <PageHeader
        eyebrow="Karar ekranı"
        title="İhbar incelemesi"
        description={`${report.trackingCode} · ${VIOLATION_LABELS[report.violationType]} · ${formatDateTime(report.capturedAt)}`}
        actions={
          <Link href="/review" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            ← Kuyruğa dön
          </Link>
        }
      />

      {success ? (
        <div
          role="status"
          className="mb-4 rounded-[3px] border border-emerald-300 border-l-[3px] border-l-emerald-600 bg-emerald-50 px-3 py-2.5 text-[13px] text-emerald-950"
        >
          İşlem kaydedildi. Vatandaş takip kodunda güncel durumu görür.
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden xl:sticky xl:top-[4rem] xl:self-start">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <CardTitle>Görsel</CardTitle>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                {view === 'original' ? 'Orijinal · KVKK kısıtlı' : 'Anonimleştirilmiş'}
              </span>
            </div>
            <div className="flex items-center overflow-hidden rounded-[3px] border border-border">
              <Link
                href={`/review/${report.id}`}
                aria-current={view === 'anonymized' ? 'true' : undefined}
                className={cn(
                  'inline-flex h-7 items-center px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors',
                  view === 'anonymized'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-card text-muted-foreground hover:bg-muted',
                )}
              >
                Anonim
              </Link>
              {privileged && originalImage ? (
                <Link
                  href={`/review/${report.id}?view=original`}
                  aria-current={view === 'original' ? 'true' : undefined}
                  className={cn(
                    'inline-flex h-7 items-center border-l border-border px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors',
                    view === 'original'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-card text-muted-foreground hover:bg-muted',
                  )}
                >
                  Orijinal
                </Link>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 p-3">
            {image ? (
              <figure className="space-y-2">
                <ReportImage
                  src={`/api/reports/${report.id}/images/${imageKind}`}
                  alt={`İhbar görseli (${view === 'original' ? 'orijinal' : 'anonimleştirilmiş'})`}
                />
                <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
                  <span>
                    {image.width && image.height ? `${image.width}×${image.height}` : 'boyut yok'}
                  </span>
                  {image.byteSize ? <span>{Math.round(image.byteSize / 1024)} KB</span> : null}
                  {image.blurApplied ? <span>Bulanıklaştırma uygulandı</span> : null}
                  <span className="text-foreground">
                    H3 {report.h3.cell ?? 'yok'} · res {report.h3.resolution}
                  </span>
                </figcaption>
              </figure>
            ) : (
              <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-[3px] border border-dashed border-border bg-muted/40 px-6 text-center">
                <ImageOff aria-hidden="true" className="mb-1 h-6 w-6 text-muted-foreground" />
                <p className="text-[13px] font-medium">Görsel bulunamadı</p>
                <p className="max-w-sm text-[12px] leading-relaxed text-muted-foreground">
                  Bu kayıt için {view === 'original' ? 'orijinal' : 'anonimleştirilmiş'} görsel
                  saklanmıyor veya saklama süresi dolmuş olabilir.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border px-1 pt-2.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
                KONUM {report.location.latitude.toFixed(5)}, {report.location.longitude.toFixed(5)}
                {report.location.accuracyM ? ` ±${Math.round(report.location.accuracyM)}m` : ''}
              </span>
              <a
                href={osmHref}
                target="_blank"
                rel="noreferrer noopener"
                className="text-[12px] font-medium underline decoration-border underline-offset-4 hover:decoration-foreground"
              >
                Haritada aç ↗
              </a>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2">
              <CardTitle>Ön değerlendirme</CardTitle>
              <span className="font-mono text-[11px] font-semibold">{report.trackingCode}</span>
            </CardHeader>
            <dl className="divide-y divide-border/70">
              <Fact label="Operasyon">
                <WorkflowBadge status={report.workflowStatus} />
              </Fact>
              <Fact label="AI durumu">
                <StatusBadge status={report.status} />
              </Fact>
              <Fact label="Karar">
                {report.decision ? DECISION_LABELS[report.decision] : '—'}
              </Fact>
              <Fact label="Güven skoru">
                <span className="font-mono font-semibold tabular-nums">
                  {formatScore(report.confidenceScore)}
                </span>{' '}
                <span className="font-mono text-[11px] text-muted-foreground">
                  · {formatPercent(report.confidenceScore)}
                </span>
              </Fact>
              <Fact label="Şiddet">
                <span className="font-mono tabular-nums">{report.severity ?? '—'}</span>
              </Fact>
              <Fact label="Eşikler">
                <span className="font-mono text-[12px] tabular-nums">
                  {meta.thresholds.manualReview.toFixed(2)} – {meta.thresholds.autoAccept.toFixed(2)}
                </span>
              </Fact>
              <Fact label="Kuyruk yaşı">
                <span className="font-mono text-[12px] tabular-nums">
                  {formatAge(report.capturedAt)}
                </span>
              </Fact>
              <Fact label="Skor kaynağı">
                <span className="font-mono text-[12px] font-medium">{report.modelVersion ?? '—'}</span>
                <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">
                  {ai.source}
                </span>
              </Fact>
              <Fact label="Tespitler">{ai.detections}</Fact>
              <Fact label="Gerekçeler">{ai.reasons}</Fact>
              <Fact label="Açıklama">
                <span className="block whitespace-pre-line">{report.description ?? '—'}</span>
              </Fact>
              {report.duplicateOf ? (
                <Fact label="Olası tekrar">
                  <Link
                    href={`/review/${report.duplicateOf}`}
                    className="font-mono text-[11px] underline underline-offset-4"
                  >
                    {report.duplicateOf}
                  </Link>
                  <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                    benzerlik {formatScore(report.duplicateScore)}
                  </span>
                </Fact>
              ) : null}
              <Fact label="Kayıt">
                <span className="block font-mono text-[11px] leading-relaxed text-muted-foreground">
                  Alındı {formatDateTime(report.receivedAt)} · Saklama bitişi{' '}
                  {formatDateTime(report.retentionExpiresAt)}
                </span>
              </Fact>
            </dl>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Karar</CardTitle>
            </CardHeader>
            <CardContent>
              <DecisionForm reportId={report.id} currentDecision={report.decision} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Operasyon aksiyonu</CardTitle>
            </CardHeader>
            <CardContent>
              <WorkflowForm
                reportId={report.id}
                currentStatus={report.workflowStatus}
                currentUnit={report.assignedUnit}
                redirectTo={`/review/${report.id}`}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle>Vatandaş zaman çizelgesi</CardTitle>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              {events.length} OLAY
            </span>
          </CardHeader>
          <CardContent>
            <CitizenTimeline events={events} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle>Denetim kaydı</CardTitle>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              Değiştirilemez · {audit.total} kayıt
            </span>
          </CardHeader>
          <CardContent className="p-0">
            {audit.items.length === 0 ? (
              <p className="p-4 text-[13px] text-muted-foreground">Kayıt yok.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <caption className="sr-only">İhbar denetim kayıtları</caption>
                  <thead>
                    <tr>
                      <th scope="col">Zaman</th>
                      <th scope="col">Eylem</th>
                      <th scope="col">Durum değişimi</th>
                      <th scope="col" className="hidden md:table-cell">
                        Aktör
                      </th>
                      <th scope="col" className="hidden xl:table-cell">
                        Ayrıntı
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.items.map((entry) => (
                      <tr key={entry.id}>
                        <td className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                          {formatDateTime(entry.createdAt)}
                        </td>
                        <td className="font-medium">{actionLabel(entry.action)}</td>
                        <td>
                          {entry.fromStatus || entry.toStatus ? (
                            <span className="font-mono text-[11px]">
                              {entry.fromStatus ? STATUS_LABELS[entry.fromStatus] : '—'} →{' '}
                              {entry.toStatus ? STATUS_LABELS[entry.toStatus] : '—'}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="hidden md:table-cell">{actorLabel(entry.actorId)}</td>
                        <td
                          className="hidden max-w-md truncate xl:table-cell"
                          title={payloadSummary(entry)}
                        >
                          {payloadSummary(entry)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
