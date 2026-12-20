import Link from 'next/link';

import { ApiErrorPanel } from '@/components/ui/api-error-panel';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { getReviewQueue } from '@/lib/api-client';
import { requireReviewer } from '@/lib/auth/server';
import { VIOLATION_LABELS, formatAge, formatDateTime, formatPercent, formatScore } from '@/lib/format';
import { VIOLATION_TYPES, type ViolationType } from '@/lib/types';

export const metadata = { title: 'İnceleme kuyruğu' };
export const dynamic = 'force-dynamic';

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function pickViolation(value: string | undefined): ViolationType | undefined {
  return value && (VIOLATION_TYPES as readonly string[]).includes(value)
    ? (value as ViolationType)
    : undefined;
}

function pickScore(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return undefined;
  return parsed;
}

function pickOffset(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return 0;
  return parsed;
}

export default async function ReviewQueuePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireReviewer('/review');
  const params = await searchParams;

  const violationType = pickViolation(first(params.violationType));
  const minScore = pickScore(first(params.minScore));
  const maxScore = pickScore(first(params.maxScore));
  const offset = pickOffset(first(params.offset));
  const limit = 20;

  let queue: Awaited<ReturnType<typeof getReviewQueue>>;
  try {
    queue = await getReviewQueue({ violationType, minScore, maxScore, limit, offset });
  } catch (error) {
    return (
      <>
        <PageHeader title="İnceleme kuyruğu" description="Manuel karar bekleyen ihbarlar." />
        <ApiErrorPanel error={error} />
      </>
    );
  }

  const hasFilters = Boolean(violationType || minScore !== undefined || maxScore !== undefined);
  const band = `${queue.thresholds.manualReview.toFixed(2)} – ${queue.thresholds.autoAccept.toFixed(2)}`;

  return (
    <>
      <PageHeader
        eyebrow="İnceleme"
        title="İnceleme kuyruğu"
        description="Otomatik karar bandına girmeyen ihbarlar; güven skoruna göre yüksekten düşüğe sıralanır."
        actions={
          <p className="font-mono text-[11px] text-muted-foreground">
            <span className="font-semibold text-foreground">{queue.total}</span> KAYIT
            <span className="mx-2 text-border">|</span>
            BANT {band}
          </p>
        }
      />

      <form
        method="get"
        className="mb-4 grid gap-3 rounded-[3px] border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem_auto] lg:items-end"
      >
        <div className="space-y-1">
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
        <div className="space-y-1">
          <label htmlFor="minScore" className="tech-label block">
            Min. skor
          </label>
          <Input
            id="minScore"
            name="minScore"
            type="number"
            min={0}
            max={1}
            step={0.05}
            inputMode="decimal"
            defaultValue={minScore}
            placeholder={queue.thresholds.manualReview.toFixed(2)}
            className="h-8 font-mono text-xs"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="maxScore" className="tech-label block">
            Maks. skor
          </label>
          <Input
            id="maxScore"
            name="maxScore"
            type="number"
            min={0}
            max={1}
            step={0.05}
            inputMode="decimal"
            defaultValue={maxScore}
            placeholder={queue.thresholds.autoAccept.toFixed(2)}
            className="h-8 font-mono text-xs"
          />
        </div>
        <div className="flex items-center gap-2">
          <button type="submit" className={buttonVariants({ size: 'sm', className: 'h-8' })}>
            Filtrele
          </button>
          {hasFilters ? (
            <Link href="/review" className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'h-8' })}>
              Temizle
            </Link>
          ) : null}
        </div>
      </form>

      {queue.items.length === 0 ? (
        <EmptyState
          title="Kuyruk temiz"
          description="Şu anda manuel inceleme bekleyen ihbar bulunmuyor. Yeni ihbarlar geldiğinde burada listelenecek."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-[3px] border border-border bg-card">
            <table className="data-table">
              <caption className="sr-only">Manuel inceleme bekleyen ihbarlar</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-24">
                    Skor
                  </th>
                  <th scope="col">İhlal</th>
                  <th scope="col" className="hidden lg:table-cell">
                    H3
                  </th>
                  <th scope="col">Yaş</th>
                  <th scope="col" className="hidden xl:table-cell">
                    Yakalandı
                  </th>
                  <th scope="col" className="w-24 text-right">
                    İşlem
                  </th>
                </tr>
              </thead>
              <tbody>
                {queue.items.map((report) => {
                  const score = report.confidenceScore ?? 0;
                  const scorePercent = Math.round(score * 100);
                  return (
                    <tr key={report.id}>
                      <td>
                        <span className="block font-mono text-[13px] font-semibold tabular-nums">
                          {formatScore(report.confidenceScore)}
                        </span>
                        <span className="mt-1 block h-1 w-16 bg-muted" aria-hidden="true">
                          <span
                            className="block h-full bg-amber-500"
                            style={{ width: `${Math.min(100, Math.max(4, scorePercent))}%` }}
                          />
                        </span>
                        <span className="sr-only">Güven skoru {formatPercent(score, 0)}</span>
                      </td>
                      <td>
                        <span className="font-medium">
                          {VIOLATION_LABELS[report.violationType]}
                        </span>
                        <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                          {report.trackingCode}
                        </span>
                        <span
                          className="mt-0.5 block max-w-xl truncate text-[12px] text-muted-foreground"
                          title={report.description ?? undefined}
                        >
                          {report.description ?? 'Açıklama girilmemiş.'}
                        </span>
                      </td>
                      <td className="hidden font-mono text-[11px] text-muted-foreground lg:table-cell">
                        {report.h3.cell ?? '—'}
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="font-mono text-[12px] tabular-nums">
                          {formatAge(report.capturedAt)}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          {report.imageCount} görsel
                        </span>
                      </td>
                      <td className="hidden whitespace-nowrap font-mono text-[11px] text-muted-foreground xl:table-cell">
                        {formatDateTime(report.capturedAt)}
                      </td>
                      <td className="text-right">
                        <Link
                          href={`/review/${report.id}`}
                          className={buttonVariants({ size: 'sm', className: 'h-8' })}
                        >
                          İncele
                          <span className="sr-only">
                            : {VIOLATION_LABELS[report.violationType]} {report.trackingCode}
                          </span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-3">
            <Pagination
              total={queue.total}
              limit={queue.limit}
              offset={queue.offset}
              basePath="/review"
              params={{
                violationType,
                minScore: minScore?.toString(),
                maxScore: maxScore?.toString(),
              }}
            />
          </div>
        </>
      )}
    </>
  );
}
