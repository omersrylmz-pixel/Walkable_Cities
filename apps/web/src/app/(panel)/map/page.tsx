import Link from 'next/link';

import { ReportMap, type MapPoint, type ServerH3 } from '@/components/map/report-map';
import { ApiErrorPanel } from '@/components/ui/api-error-panel';
import { buttonVariants } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { Select } from '@/components/ui/select';
import { getAllReportSummaries, getAllReportSummariesForStatuses, getH3Analytics } from '@/lib/api-client';
import { canReview } from '@/lib/auth/roles';
import { requireUser } from '@/lib/auth/server';
import { VIOLATION_LABELS, formatNumber, formatScore } from '@/lib/format';
import { isValidCoordinate } from '@/lib/geo';
import {
  VIOLATION_TYPES,
  type AnalyticsRange,
  type AnalyticsResolution,
  type AnalyticsStatusGroup,
  type ReportStatus,
  type ViolationType,
} from '@/lib/types';

export const metadata = { title: 'Harita' };
export const dynamic = 'force-dynamic';

const MAX_POINTS = 2_000;

const RANGES: Array<{ value: AnalyticsRange; label: string }> = [
  { value: '7d', label: 'Son 7 gün' },
  { value: '30d', label: 'Son 30 gün' },
  { value: '90d', label: 'Son 90 gün' },
  { value: '180d', label: 'Son 180 gün' },
  { value: 'all', label: 'Tüm zamanlar' },
];

const RESOLUTIONS: Array<{ value: AnalyticsResolution; label: string }> = [
  { value: 7, label: 'Res 7 · şehir (~5 km²)' },
  { value: 8, label: 'Res 8 · ilçe (~1 km²)' },
  { value: 9, label: 'Res 9 · mahalle (~0,1 km²)' },
];

/** Panelde sunulan durum grupları ve API'nin beklediği ham durumlar. */
const STATUS_GROUPS: Array<{
  value: AnalyticsStatusGroup;
  label: string;
  statuses: ReportStatus[];
}> = [
  { value: 'approved', label: 'Onaylanan', statuses: ['auto_approved', 'approved'] },
  { value: 'pending', label: 'İncelemede', statuses: ['pending_review'] },
  { value: 'rejected', label: 'Reddedilen', statuses: ['auto_rejected', 'rejected'] },
];

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function pickRange(value: string | undefined): AnalyticsRange {
  return RANGES.some((range) => range.value === value) ? (value as AnalyticsRange) : '30d';
}

function pickResolution(value: string | undefined): AnalyticsResolution {
  const parsed = Number(value);
  return parsed === 7 || parsed === 8 || parsed === 9 ? parsed : 8;
}

function pickStatusGroup(value: string | undefined): AnalyticsStatusGroup | undefined {
  return STATUS_GROUPS.some((group) => group.value === value)
    ? (value as AnalyticsStatusGroup)
    : undefined;
}

function pickViolation(value: string | undefined): ViolationType | undefined {
  return value && (VIOLATION_TYPES as readonly string[]).includes(value)
    ? (value as ViolationType)
    : undefined;
}

/** Nokta katmanı da aynı zaman penceresiyle süzülür. */
function rangeStart(range: AnalyticsRange, now: Date): Date | null {
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : range === '180d' ? 180 : null;
  if (days === null) return null;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireUser('/map');
  const params = await searchParams;

  const resolution = pickResolution(first(params.resolution));
  const range = pickRange(first(params.range));
  const violationType = pickViolation(first(params.violationType));
  const statusGroup = pickStatusGroup(first(params.statusGroup));
  const statuses = statusGroup
    ? STATUS_GROUPS.find((group) => group.value === statusGroup)?.statuses
    : undefined;

  let points: MapPoint[] = [];
  let filteredTotal = 0;
  let analytics: Awaited<ReturnType<typeof getH3Analytics>> | null = null;

  try {
    // Zaman aralığı, ihlal türü ve durum grubu sunucu tarafında uygulanır;
    // böylece 2.000 kayıt sınırı dolmadan önce alakasız kayıtlar elenmez.
    const start = rangeStart(range, new Date());
    const [reports, h3] = await Promise.all([
      statuses
        ? getAllReportSummariesForStatuses(
            MAX_POINTS,
            { violationType, from: start?.toISOString() },
            statuses,
          )
        : getAllReportSummaries(MAX_POINTS, {
            violationType,
            from: start?.toISOString(),
          }),
      getH3Analytics({ resolution, range, violationType, statusGroup }),
    ]);

    analytics = h3;
    filteredTotal = h3.totalReports;

    points = reports
      .filter(
        (report) =>
          isValidCoordinate(report.location.latitude, report.location.longitude),
      )
      .map((report) => ({
        id: report.id,
        lat: report.location.latitude,
        lng: report.location.longitude,
        violationType: report.violationType,
        status: report.status,
        score: report.confidenceScore,
        capturedAt: report.capturedAt,
        cell: report.h3.cell,
      }));
  } catch (error) {
    return (
      <>
        <PageHeader title="Harita" description="İhbarların mekânsal dağılımı." />
        <ApiErrorPanel error={error} title="Harita verileri alınamadı" />
      </>
    );
  }

  const serverH3: ServerH3 | null = analytics
    ? {
        featureCollection: {
          type: 'FeatureCollection',
          features: analytics.cells.map((cell) => ({
            type: 'Feature' as const,
            properties: {
              cell: cell.cell,
              count: cell.count,
              avgScore: cell.avgScore,
              pendingCount: cell.pendingCount,
            },
            geometry: cell.geometry,
          })),
        },
        maxCount: analytics.maxCount,
        resolution: analytics.resolution,
        totalReports: analytics.totalReports,
        topAreas: analytics.topAreas,
      }
    : null;

  const hasFilter = Boolean(violationType || statusGroup) || range !== '30d' || resolution !== 8;
  const topAreas = analytics?.topAreas ?? [];
  const maxAreaCount = topAreas[0]?.count || 1;

  return (
    <>
      <PageHeader
        eyebrow="Mekânsal analiz"
        title="Harita"
        description="Nokta kümeleme ve H3 yoğunluk katmanı. Filtreler API'de uygulanır, adres çubuğuna yansır."
        actions={
          <p className="font-mono text-[11px] text-muted-foreground">
            <span className="font-semibold text-foreground">{formatNumber(points.length)}</span>{' '}
            NOKTA
            {filteredTotal > MAX_POINTS ? (
              <span> · SON {formatNumber(MAX_POINTS)} KAYIT</span>
            ) : null}
          </p>
        }
      />

      <form
        method="get"
        className="mb-3 flex flex-wrap items-end gap-x-3 gap-y-2 rounded-[3px] border border-border bg-card px-3 py-2.5"
      >
        <div className="min-w-[13rem] flex-1 space-y-1">
          <label htmlFor="resolution" className="tech-label block">
            Çözünürlük
          </label>
          <Select
            id="resolution"
            name="resolution"
            defaultValue={String(resolution)}
            className="h-8 text-xs"
          >
            {RESOLUTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-40 space-y-1">
          <label htmlFor="range" className="tech-label block">
            Zaman aralığı
          </label>
          <Select id="range" name="range" defaultValue={range} className="h-8 text-xs">
            {RANGES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-36 space-y-1">
          <label htmlFor="statusGroup" className="tech-label block">
            Durum
          </label>
          <Select
            id="statusGroup"
            name="statusGroup"
            defaultValue={statusGroup ?? ''}
            className="h-8 text-xs"
          >
            <option value="">Tümü</option>
            {STATUS_GROUPS.map((group) => (
              <option key={group.value} value={group.value}>
                {group.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-48 space-y-1">
          <label htmlFor="violationType" className="tech-label block">
            İhlal türü
          </label>
          <Select
            id="violationType"
            name="violationType"
            defaultValue={violationType ?? ''}
            className="h-8 text-xs"
          >
            <option value="">Tümü</option>
            {VIOLATION_TYPES.map((value) => (
              <option key={value} value={value}>
                {VIOLATION_LABELS[value]}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-center gap-1.5">
          <button type="submit" className={buttonVariants({ size: 'sm', className: 'h-8' })}>
            Uygula
          </button>
          {hasFilter ? (
            <Link
              href="/map"
              className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'h-8' })}
            >
              Sıfırla
            </Link>
          ) : null}
        </div>
      </form>

      <ReportMap points={points} canReview={canReview(user.role)} h3={serverH3} />

      <section
        aria-label="Mekânsal özet"
        className="mt-3 grid gap-px overflow-hidden rounded-[3px] border border-border bg-border lg:grid-cols-[17rem_minmax(0,1fr)]"
      >
        <div className="bg-card px-4 py-3">
          <p className="tech-label">H3 yoğunluğu</p>
          <p className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-tight tabular-nums">
            {formatNumber(analytics?.totalReports ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">filtreyle eşleşen ihbar</p>
          <dl className="mt-2.5 divide-y divide-border/70 border-t border-border/70 text-[12px]">
            <div className="flex items-center justify-between gap-2 py-1.5">
              <dt className="text-muted-foreground">Çözünürlük</dt>
              <dd className="font-mono tabular-nums">res {analytics?.resolution ?? resolution}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-1.5">
              <dt className="text-muted-foreground">Hücre</dt>
              <dd className="font-mono tabular-nums">{formatNumber(analytics?.cellCount ?? 0)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-1.5">
              <dt className="text-muted-foreground">Ortalama skor</dt>
              <dd className="font-mono tabular-nums">{formatScore(analytics?.avgScore ?? null)}</dd>
            </div>
          </dl>
        </div>

        <div className="min-w-0 bg-card px-4 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="tech-label">En yoğun alanlar</p>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              İlk 5 · adres metninden
            </span>
          </div>
          {topAreas.length === 0 ? (
            <p className="mt-3 text-[12px] text-muted-foreground">
              Bu filtreyle eşleşen kayıt yok.
            </p>
          ) : (
            <ol className="mt-1.5 divide-y divide-border/70">
              {topAreas.map((area, index) => (
                <li
                  key={area.name}
                  className="grid grid-cols-[1.5rem_minmax(0,11rem)_minmax(0,1fr)_3.5rem] items-center gap-3 py-1.5 text-[12px]"
                >
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="truncate" title={area.name}>
                    {area.name}
                  </span>
                  <span className="h-1 bg-muted" aria-hidden="true">
                    <span
                      className="block h-full bg-ink"
                      style={{ width: `${Math.max(4, (area.count / maxAreaCount) * 100)}%` }}
                    />
                  </span>
                  <span className="text-right font-mono tabular-nums text-muted-foreground">
                    {formatNumber(area.count)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </>
  );
}
