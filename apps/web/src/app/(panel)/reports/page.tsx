import Link from 'next/link';

import { StatusBadge } from '@/components/reports/status-badge';
import { WorkflowBadge } from '@/components/reports/workflow-badge';
import { ApiErrorPanel } from '@/components/ui/api-error-panel';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { firstParam, parseReportFilters, pickOffset } from '@/lib/report-filters';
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
  try {
    result = await listReports({
      status,
      violationType,
      workflowStatus,
      search,
      sort,
      minScore,
      maxScore,
      limit,
      offset,
    });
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
        eyebrow="Operasyon"
        title="İhbarlar"
        description="Tür, durum ve güven skoruna göre filtreleyin. Görseller KVKK gereği yalnızca inceleme ekranında gösterilir."
        actions={
          <Badge variant="outline" className="px-3 py-1 text-xs">
            {formatNumber(result.pagination.total)} kayıt
          </Badge>
        }
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Filtreler</CardTitle>
          <CardDescription>Seçimler adres çubuğuna yansır; bağlantı paylaşılabilir.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="search">Takip kodu veya ihbar no</Label>
              <Input
                id="search"
                name="search"
                defaultValue={search ?? ''}
                placeholder="YY-7K3M9Q veya ihbar kimliğinin ilk karakterleri"
                autoComplete="off"
              />
              <p className="text-xs text-muted-foreground">
                Vatandaşın ekranındaki takip kodunu girin; büyük/küçük harf ve tire fark etmez.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="workflowStatus">Operasyon durumu</Label>
              <Select
                id="workflowStatus"
                name="workflowStatus"
                defaultValue={workflowStatus ?? ''}
              >
                <option value="">Tümü</option>
                {WORKFLOW_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {WORKFLOW_STATUS_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="status">AI durumu</Label>
              <Select id="status" name="status" defaultValue={status ?? ''}>
                <option value="">Tümü</option>
                {REPORT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="violationType">İhlal türü</Label>
              <Select id="violationType" name="violationType" defaultValue={violationType ?? ''}>
                <option value="">Tümü</option>
                {VIOLATION_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {VIOLATION_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sort">Sıralama</Label>
              <Select id="sort" name="sort" defaultValue={sort}>
                <option value="recent">En yeni</option>
                <option value="score">Güven skoru</option>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="minScore">Min. skor</Label>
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
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="maxScore">Maks. skor</Label>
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
              />
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4 sm:col-span-2 xl:col-span-4">              <button type="submit" className={buttonVariants({ size: 'sm' })}>
                Filtrele
              </button>
              {hasFilters ? (
                <Link href="/reports" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                  Filtreleri temizle
                </Link>
              ) : null}
              <a
                href={exportHref}
                download
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                CSV indir
              </a>
              <span className="text-xs text-muted-foreground">
                Seçili filtrelerle en fazla {formatNumber(REPORT_EXPORT_MAX_ROWS)} kayıt indirilir.
              </span>
            </div>
          </form>
        </CardContent>
      </Card>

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
          <div className="overflow-x-auto rounded-2xl border border-border/70 bg-card shadow-card">
            <table className="data-table">
              <caption className="sr-only">İhbar listesi</caption>
              <thead>
                <tr>
                  <th scope="col">Takip kodu</th>
                  <th scope="col">İhlal türü</th>
                  <th scope="col">Operasyon durumu</th>
                  <th scope="col" className="hidden lg:table-cell">Sorumlu birim</th>
                  <th scope="col" className="hidden md:table-cell">AI durumu</th>
                  <th scope="col" className="hidden sm:table-cell">Skor</th>
                  <th scope="col" className="hidden xl:table-cell">Yakalandı</th>
                  <th scope="col" className="text-right">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((report) => (
                  <tr key={report.id}>
                    <td>
                      <code className="rounded-md border border-border/70 bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide">
                        {report.trackingCode}
                      </code>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {report.areaLabel ?? report.addressText ?? '—'}
                      </span>
                    </td>
                    <td>
                      <span className="font-medium">{VIOLATION_LABELS[report.violationType]}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {report.description ? `${report.description.slice(0, 80)}${report.description.length > 80 ? '…' : ''}` : '—'}
                      </span>
                    </td>
                    <td>
                      <WorkflowBadge status={report.workflowStatus} />
                      {report.slaDueAt ? (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          SLA: {formatDateTime(report.slaDueAt)}
                        </span>
                      ) : null}
                    </td>
                    <td className="hidden lg:table-cell text-muted-foreground">
                      {report.assignedUnit ?? '—'}
                    </td>
                    <td className="hidden md:table-cell">
                      <StatusBadge status={report.status} />
                      <span className="mt-1 block">
                        <Badge variant="outline">{report.imageCount} görsel</Badge>
                      </span>
                    </td>
                    <td className="hidden sm:table-cell tabular-nums">
                      {formatScore(report.confidenceScore)}
                    </td>
                    <td className="hidden xl:table-cell whitespace-nowrap text-muted-foreground">
                      {formatDateTime(report.capturedAt)}
                    </td>
                    {reviewer ? (
                      <td className="text-right">
                        <div className="flex justify-end gap-2">
                          <Link
                            href={`/reports/${report.id}`}
                            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                          >
                            Detay
                          </Link>
                          <Link
                            href={`/review/${report.id}`}
                            className={buttonVariants({ variant: 'outline', size: 'sm' })}
                          >
                            İncele
                          </Link>
                        </div>
                      </td>
                    ) : (
                      <td className="text-right">
                        <Link
                          href={`/reports/${report.id}`}
                          className={buttonVariants({ variant: 'outline', size: 'sm' })}
                        >
                          Detay
                        </Link>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4">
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
