import Link from 'next/link';

import { StatusMark } from '@/components/reports/status-badge';
import { ApiErrorPanel } from '@/components/ui/api-error-panel';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { getMeta, listReports } from '@/lib/api-client';
import { ROLE_LABELS, canManageSettings, canReview } from '@/lib/auth/roles';
import { requireUser } from '@/lib/auth/server';
import {
  VIOLATION_LABELS,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatScore,
} from '@/lib/format';
import type { ReportSummaryDto, ViolationType } from '@/lib/types';

export const metadata = { title: 'Panel' };
export const dynamic = 'force-dynamic';

const istanbulDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function sameIstanbulDay(value: string, now: Date): boolean {
  return istanbulDay.format(new Date(value)) === istanbulDay.format(now);
}

function averageAgeHours(items: ReportSummaryDto[], now: Date): number | null {
  if (items.length === 0) return null;
  const totalMs = items.reduce((sum, item) => {
    const captured = new Date(item.capturedAt).getTime();
    return sum + Math.max(0, now.getTime() - captured);
  }, 0);
  return totalMs / items.length / 3_600_000;
}

async function loadDashboardData() {
  const [meta, all, pending, autoApproved, autoRejected, approved, rejected, recent] =
    await Promise.all([
      getMeta(),
      listReports({ limit: 1 }),
      listReports({ status: 'pending_review', limit: 1 }),
      listReports({ status: 'auto_approved', limit: 1 }),
      listReports({ status: 'auto_rejected', limit: 1 }),
      listReports({ status: 'approved', limit: 1 }),
      listReports({ status: 'rejected', limit: 1 }),
      listReports({ limit: 100, sort: 'recent' }),
    ]);

  return {
    meta,
    totals: {
      all: all.pagination.total,
      pending: pending.pagination.total,
      autoApproved: autoApproved.pagination.total,
      autoRejected: autoRejected.pagination.total,
      approved: approved.pagination.total,
      rejected: rejected.pagination.total,
    },
    recent: recent.items,
  };
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const user = await requireUser('/dashboard');
  const params = await searchParams;
  const denied = params.denied === '1';

  let data: Awaited<ReturnType<typeof loadDashboardData>>;
  try {
    data = await loadDashboardData();
  } catch (error) {
    return (
      <>
        <PageHeader title="Operasyon özeti" description="İhbar ve karar süreçlerinin özeti." />
        <ApiErrorPanel error={error} title="Panel verileri alınamadı" />
      </>
    );
  }

  const now = new Date();
  const { totals, recent, meta } = data;
  const autoDecisions = totals.autoApproved + totals.autoRejected;
  const autoAcceptRate = autoDecisions > 0 ? totals.autoApproved / autoDecisions : null;
  const todayCount = recent.filter((item) => sameIstanbulDay(item.receivedAt, now)).length;
  const pendingItems = recent.filter((item) => item.status === 'pending_review');
  const avgQueueHours = averageAgeHours(pendingItems, now);
  const staleCount = pendingItems.filter(
    (item) => now.getTime() - new Date(item.capturedAt).getTime() > 48 * 3_600_000,
  ).length;

  const typeCounts = new Map<ViolationType, number>();
  for (const item of recent) {
    typeCounts.set(item.violationType, (typeCounts.get(item.violationType) ?? 0) + 1);
  }
  const typeRows = [...typeCounts.entries()].sort((a, b) => b[1] - a[1]);
  const maxTypeCount = typeRows[0]?.[1] ?? 1;

  const reviewer = canReview(user.role);
  const admin = canManageSettings(user.role);
  const roleSummary =
    user.role === 'municipality_admin'
      ? 'Tüm ihbarlar, orijinal görseller, manuel kararlar, sistem ayarları ve denetim kaydı.'
      : user.role === 'moderator'
        ? 'İnceleme kuyruğu, manuel kararlar ve orijinal görsel erişimi. Ayarlar salt okunur.'
        : 'Salt okunur özetler ve anonimleştirilmiş görseller. Karar veremez, ayar değiştiremez.';

  return (
    <>
      <PageHeader
        eyebrow={`Genel bakış · ${ROLE_LABELS[user.role]}`}
        title="Operasyon özeti"
        description="İhbar hacmi, inceleme kuyruğu ve karar dağılımı. Akış göstergeleri son 100 ihbar üzerinden hesaplanır."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Yenile
          </Link>
        }
      />

      {denied ? (
        <div
          role="alert"
          className="mb-4 rounded-[3px] border border-destructive/30 border-l-[3px] border-l-destructive bg-destructive/10 px-3 py-2.5 text-[13px] text-destructive"
        >
          Bu işlem için yetkiniz bulunmuyor. Rolünüz: <strong>{ROLE_LABELS[user.role]}</strong>.
        </div>
      ) : null}

      <section
        aria-label="Özet göstergeler"
        className="grid gap-px overflow-hidden rounded-[3px] border border-border bg-border sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Toplam ihbar"
          value={formatNumber(totals.all)}
          hint={`Bugün gelen: ${formatNumber(todayCount)}`}
        />
        <StatCard
          label="İnceleme kuyruğu"
          value={formatNumber(totals.pending)}
          hint={
            avgQueueHours === null
              ? 'Kuyrukta kayıt yok'
              : `Ortalama yaş ${avgQueueHours.toFixed(1)} sa · 48 saatten eski ${staleCount}`
          }
          tone={totals.pending > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Otomatik kabul oranı"
          value={autoAcceptRate === null ? '—' : formatPercent(autoAcceptRate)}
          hint={`${formatNumber(totals.autoApproved)} kabul · ${formatNumber(totals.autoRejected)} ret`}
          tone="success"
        />
        <StatCard
          label="Manuel kararlar"
          value={formatNumber(totals.approved + totals.rejected)}
          hint={`${formatNumber(totals.approved)} onay · ${formatNumber(totals.rejected)} ret`}
        />
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle>Son ihbarlar</CardTitle>
            <Link
              href="/reports"
              className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground transition-colors hover:text-foreground"
            >
              Tümü →
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {recent.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="Henüz ihbar yok"
                  description="Mobil uygulamadan gönderilen ilk ihbar burada görünecek."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <caption className="sr-only">Son beş ihbar</caption>
                  <thead>
                    <tr>
                      <th scope="col">Takip kodu</th>
                      <th scope="col">İhlal türü</th>
                      <th scope="col">AI durumu</th>
                      <th scope="col" className="numeric">
                        Skor
                      </th>
                      <th scope="col" className="hidden sm:table-cell">
                        Alındı
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.slice(0, 5).map((report) => (
                      <tr key={report.id}>
                        <td>
                          <Link
                            href={`/reports/${report.id}`}
                            className="font-mono text-[12px] font-semibold underline-offset-4 hover:underline"
                          >
                            {report.trackingCode}
                          </Link>
                          <span className="mt-0.5 block max-w-[12rem] truncate text-[11px] text-muted-foreground">
                            {report.areaLabel ?? report.addressText ?? '—'}
                          </span>
                        </td>
                        <td>{VIOLATION_LABELS[report.violationType]}</td>
                        <td>
                          <StatusMark status={report.status} />
                        </td>
                        <td className="numeric font-semibold">
                          {formatScore(report.confidenceScore)}
                        </td>
                        <td className="hidden whitespace-nowrap font-mono text-[11px] text-muted-foreground sm:table-cell">
                          {formatDateTime(report.receivedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Karar eşikleri</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <dl className="divide-y divide-border text-[12px]">
                <div className="flex items-center justify-between gap-3 px-4 py-2">
                  <dt className="text-muted-foreground">Otomatik kabul</dt>
                  <dd className="font-mono font-semibold tabular-nums">
                    ≥ {meta.thresholds.autoAccept.toFixed(2)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2">
                  <dt className="text-muted-foreground">Manuel inceleme</dt>
                  <dd className="font-mono font-semibold tabular-nums">
                    {meta.thresholds.manualReview.toFixed(2)} –{' '}
                    {meta.thresholds.autoAccept.toFixed(2)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2">
                  <dt className="text-muted-foreground">Otomatik ret</dt>
                  <dd className="font-mono font-semibold tabular-nums">
                    &lt; {meta.thresholds.manualReview.toFixed(2)}
                  </dd>
                </div>
              </dl>
              <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5">
                <p className="text-[11px] leading-snug text-muted-foreground">
                  {admin
                    ? 'Değişiklikler denetim kaydına yazılır.'
                    : 'Eşikleri yalnızca belediye yöneticisi değiştirebilir.'}
                </p>
                {admin ? (
                  <Link
                    href="/settings"
                    className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground hover:underline"
                  >
                    Düzenle →
                  </Link>
                ) : reviewer ? (
                  <Link
                    href="/review"
                    className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground hover:underline"
                  >
                    Kuyruk →
                  </Link>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2">
              <CardTitle>Tür dağılımı</CardTitle>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                Son 100
              </span>
            </CardHeader>
            <CardContent>
              {typeRows.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">Veri yok.</p>
              ) : (
                <ul className="space-y-2.5">
                  {typeRows.map(([type, count]) => (
                    <li key={type}>
                      <div className="flex items-baseline justify-between gap-2 text-[12px]">
                        <span>{VIOLATION_LABELS[type]}</span>
                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          {count}
                        </span>
                      </div>
                      <div className="mt-1 h-1 bg-muted" aria-hidden="true">
                        <div
                          className="h-full bg-ink"
                          style={{ width: `${Math.max(4, (count / maxTypeCount) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
        <p className="max-w-2xl">{roleSummary}</p>
        <div className="flex flex-wrap items-center gap-x-3 font-mono text-[10px] uppercase tracking-[0.08em]">
          <Link href="/map" className="hover:text-foreground hover:underline">
            Harita
          </Link>
          <Link href="/reports" className="hover:text-foreground hover:underline">
            İhbarlar
          </Link>
          {reviewer ? (
            <Link href="/review" className="hover:text-foreground hover:underline">
              İnceleme kuyruğu
            </Link>
          ) : null}
          {admin ? (
            <Link href="/settings" className="hover:text-foreground hover:underline">
              Sistem ayarları
            </Link>
          ) : null}
        </div>
      </div>
    </>
  );
}
