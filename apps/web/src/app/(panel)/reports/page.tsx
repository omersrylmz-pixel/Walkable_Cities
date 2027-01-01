import Link from 'next/link';

import { StatusMark } from '@/components/reports/status-badge';
import { WorkflowMark } from '@/components/reports/workflow-badge';
import { ApiErrorPanel } from '@/components/ui/api-error-panel';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { listReports } from '@/lib/api-client';
import { canReview } from '@/lib/auth/roles';
import { requireUser } from '@/lib/auth/server';
import {
  STATUS_LABELS,
  VIOLATION_LABELS,
  WORKFLOW_STATUS_LABELS,
  formatDateTime,
  formatNumber,
  formatScore,
} from '@/lib/format';
import { REPORT_EXPORT_MAX_ROWS } from '@/lib/report-export';
import { firstParam, parseReportFilters, pickOffset, reportDetailHref } from '@/lib/report-filters';
import { stalePageRecoveryOffset } from '@/lib/review-workspace';
import {
  REPORT_STATUSES,
  VIOLATION_TYPES,
  WORKFLOW_STATUSES,
} from '@/lib/types';

export const metadata = { title: 'İhbarlar' };
export const dynamic = 'force-dynamic';

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireUser('/reports');
  const params = await searchParams;

  const getParam = (key: string): string | undefined => firstParam(params[key]);
  const { status, violationType, workflowStatus, search, sort, minScore, maxScore } =
    parseReportFilters(getParam);
  const offset = pickOffset(getParam('offset'));
  const limit = 20;

  let result: Awaited<ReturnType<typeof listReports>>;
  const loadReports = (pageOffset: number) => listReports({
      status,
      violationType,
      workflowStatus,
      search,
      sort,
      minScore,
      maxScore,
      limit,
      offset: pageOffset,
    });
  try {
    result = await loadReports(offset);
    const recoveryOffset = stalePageRecoveryOffset(offset, result.pagination.total, result.pagination.limit, result.items.length);
    if (recoveryOffset !== null) {
      result = await loadReports(recoveryOffset);
    }
  } catch (error) {
    return (
      <>
        <PageHeader title="İhbarlar" description="Tüm ihbar kayıtları ve filtreleme." />
        <ApiErrorPanel error={error} />
      </>
    );
  }

  const queryParams: Record<string, string | undefined> = {
    status,
    violationType,
    workflowStatus,
    search,
    sort: sort === 'recent' ? undefined : sort,
    minScore: minScore?.toString(),
    maxScore: maxScore?.toString(),
  };

  const hasFilters = Boolean(
    status ||
      violationType ||
      workflowStatus ||
      search ||
      minScore !== undefined ||
      maxScore !== undefined,
  );
  const reviewer = canReview(user.role);

  const exportQuery = new URLSearchParams();
  for (const [key, value] of Object.entries(queryParams)) {
    if (value) exportQuery.set(key, value);
  }
  const exportHref = `/api/reports/export${exportQuery.toString() ? `?${exportQuery.toString()}` : ''}`;

  return (
    <>
      <PageHeader
        eyebrow="Kayıtlar"
        title="İhbarlar"
        description="Tüm ihbar kayıtları. Görseller KVKK gereği yalnızca inceleme ekranında gösterilir."
        actions={
          <div className="flex items-center gap-3">
            <p className="font-mono text-[11px] text-muted-foreground">
              <span className="font-semibold text-foreground">
                {formatNumber(result.pagination.total)}
              </span>{' '}
              KAYIT
            </p>
            <a
              href={exportHref}
              download
              className={buttonVariants({ variant: 'outline', size: 'sm', className: 'h-8' })}
            >
              CSV indir
            </a>
          </div>
        }
      />

      <form method="get" className="mb-4 rounded-[3px] border border-border bg-card">
        <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-12">
          <div className="space-y-1 sm:col-span-2 xl:col-span-4">
            <label htmlFor="search" className="tech-label block">
              Takip kodu veya ihbar no
            </label>
            <Input
              id="search"
              name="search"
              defaultValue={search ?? ''}
              placeholder="YY-7K3M9Q veya ihbar kimliği"
              autoComplete="off"
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1 xl:col-span-2">
            <label htmlFor="workflowStatus" className="tech-label block">
              Operasyon durumu
            </label>
            <Select
              id="workflowStatus"
              name="workflowStatus"
              defaultValue={workflowStatus ?? ''}
              className="h-8 text-xs"
            >
              <option value="">Tümü</option>
              {WORKFLOW_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {WORKFLOW_STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1 xl:col-span-2">
            <label htmlFor="status" className="tech-label block">
              AI durumu
            </label>
            <Select id="status" name="status" defaultValue={status ?? ''} className="h-8 text-xs">
              <option value="">Tümü</option>
              {REPORT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1 xl:col-span-2">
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

          <div className="space-y-1 xl:col-span-2">
            <label htmlFor="sort" className="tech-label block">
              Sıralama
            </label>
            <Select id="sort" name="sort" defaultValue={sort} className="h-8 text-xs">
              <option value="recent">En yeni</option>
              <option value="score">Güven skoru</option>
            </Select>
          </div>

          <div className="space-y-1 xl:col-span-2">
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
              placeholder="0.00"
              className="h-8 font-mono text-xs"
            />
          </div>

          <div className="space-y-1 xl:col-span-2">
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
              placeholder="1.00"
              className="h-8 font-mono text-xs"
            />
          </div>

          <div className="flex items-end gap-2 xl:col-span-8 xl:justify-end">
            <button type="submit" className={buttonVariants({ size: 'sm', className: 'h-8' })}>
              Filtrele
            </button>
            {hasFilters ? (
              <Link
                href="/reports"
                className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'h-8' })}
              >
                Filtreleri temizle
              </Link>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border px-3 py-1.5 font-mono text-[10px] text-muted-foreground">
          <span>Seçimler adres çubuğuna yansır; bağlantı paylaşılabilir.</span>
          <span>
            CSV · seçili filtrelerle en fazla {formatNumber(REPORT_EXPORT_MAX_ROWS)} kayıt
          </span>
        </div>
      </form>

      {result.items.length === 0 ? (
        <EmptyState
          title="Kayıt bulunamadı"
          description="Seçili filtrelerle eşleşen ihbar yok. Filtreleri temizleyip yeniden deneyin."
          action={
            hasFilters ? (
              <Link href="/reports" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                Filtreleri temizle
              </Link>
            ) : null
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-[3px] border border-border bg-card">
            <table className="data-table">
              <caption className="sr-only">İhbar listesi</caption>
              <thead>
                <tr>
                  <th scope="col">Takip kodu</th>
                  <th scope="col">İhlal</th>
                  <th scope="col">Operasyon</th>
                  <th scope="col" className="hidden lg:table-cell">
                    Birim
                  </th>
                  <th scope="col" className="hidden md:table-cell">
                    AI durumu
                  </th>
                  <th scope="col" className="numeric hidden sm:table-cell">
                    Skor
                  </th>
                  <th scope="col" className="hidden xl:table-cell">
                    Yakalandı
                  </th>
                  <th scope="col" className="text-right">
                    İşlem
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((report) => {
                  const description = report.description
                    ? `${report.description.slice(0, 80)}${report.description.length > 80 ? '…' : ''}`
                    : '—';
                  return (
                    <tr key={report.id}>
                      <td>
                        <Link
                          href={reportDetailHref(report.id, { status, violationType, workflowStatus, search, sort, minScore, maxScore }, result.pagination.offset)}
                          className="font-mono text-[12px] font-semibold underline-offset-4 hover:underline"
                        >
                          {report.trackingCode}
                        </Link>
                        <span className="mt-0.5 block max-w-[13rem] truncate text-[11px] text-muted-foreground">
                          {report.areaLabel ?? report.addressText ?? '—'}
                        </span>
                      </td>
                      <td>
                        <span className="font-medium">
                          {VIOLATION_LABELS[report.violationType]}
                        </span>
                        <span
                          className="mt-0.5 block max-w-[18rem] truncate text-[11px] text-muted-foreground"
                          title={report.description ?? undefined}
                        >
                          {description}
                        </span>
                      </td>
                      <td>
                        <WorkflowMark status={report.workflowStatus} />
                        {report.slaDueAt ? (
                          <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                            SLA {formatDateTime(report.slaDueAt)}
                          </span>
                        ) : null}
                      </td>
                      <td className="hidden text-[12px] text-muted-foreground lg:table-cell">
                        {report.assignedUnit ?? '—'}
                      </td>
                      <td className="hidden md:table-cell">
                        <StatusMark status={report.status} />
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          {report.imageCount} görsel
                        </span>
                      </td>
                      <td className="numeric hidden font-semibold sm:table-cell">
                        {formatScore(report.confidenceScore)}
                      </td>
                      <td className="hidden whitespace-nowrap font-mono text-[11px] text-muted-foreground xl:table-cell">
                        {formatDateTime(report.capturedAt)}
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <Link
                          href={reportDetailHref(report.id, { status, violationType, workflowStatus, search, sort, minScore, maxScore }, result.pagination.offset)}
                            className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'h-8' })}
                          >
                            Detay
                            <span className="sr-only">: {report.trackingCode}</span>
                          </Link>
                          {reviewer ? (
                            <Link
                              href={`/review/${report.id}`}
                              className={buttonVariants({ size: 'sm', className: 'h-8' })}
                            >
                              İncele
                              <span className="sr-only">: {report.trackingCode}</span>
                            </Link>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-3">
            <Pagination
              total={result.pagination.total}
              limit={result.pagination.limit}
              offset={result.pagination.offset}
              basePath="/reports"
              params={queryParams}
            />
          </div>
        </>
      )}
    </>
  );
}
