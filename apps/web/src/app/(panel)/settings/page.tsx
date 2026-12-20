import { ApiErrorPanel } from '@/components/ui/api-error-panel';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { getSettings, getSystemAudit } from '@/lib/api-client';
import { requireAdmin } from '@/lib/auth/server';
import { formatDateTime } from '@/lib/format';
import type { SystemAuditEntry } from '@/lib/types';

import { PrivacyForm, ThresholdForm } from './settings-forms';

export const metadata = { title: 'Ayarlar' };
export const dynamic = 'force-dynamic';

const DEV_ACTOR_NAMES = new Map<string, string>([
  ['11111111-1111-4111-8111-111111111111', 'Belediye yöneticisi'],
  ['22222222-2222-4222-8222-222222222222', 'Moderatör'],
  ['33333333-3333-4333-8333-333333333333', 'İzleyici'],
]);

const ACTION_LABELS: Record<string, string> = {
  'settings.thresholds.updated': 'Karar eşikleri güncellendi',
  'settings.privacy.updated': 'KVKK politikası güncellendi',
};

function actorLabel(actorId: string | null): string {
  if (!actorId) return 'Sistem';
  return DEV_ACTOR_NAMES.get(actorId) ?? `${actorId.slice(0, 8)}…`;
}

function valueSummary(entry: SystemAuditEntry): string {
  const keys = Object.keys(entry.after ?? {});
  if (keys.length === 0) return '—';
  return keys
    .map((key) => {
      const value = entry.after[key];
      const label =
        typeof value === 'boolean' ? (value ? 'açık' : 'kapalı') : String(value);
      return `${key}: ${label}`;
    })
    .join(' · ');
}

export default async function SettingsPage() {
  const user = await requireAdmin('/settings');

  let settings: Awaited<ReturnType<typeof getSettings>>;
  let audit: Awaited<ReturnType<typeof getSystemAudit>>;

  try {
    [settings, audit] = await Promise.all([
      getSettings(user.sub),
      getSystemAudit(user.sub, { limit: 50 }),
    ]);
  } catch (error) {
    return (
      <>
        <PageHeader title="Ayarlar" description="Karar eşikleri, KVKK politikası ve denetim izi." />
        <ApiErrorPanel error={error} title="Ayarlar yüklenemedi" />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Sistem yapılandırması"
        title="Ayarlar"
        description="Karar eşikleri ve KVKK politikası; her değişiklik değiştirilemez denetim kaydına yazılır."
        actions={
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
            Yönetici · {user.name}
          </p>
        }
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Karar eşikleri</CardTitle>
            <CardDescription>AI skorunun otomatik karara bağlandığı sınırlar (0–1).</CardDescription>
          </CardHeader>
          <CardContent>
            <ThresholdForm settings={settings} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>KVKK ve saklama</CardTitle>
            <CardDescription>Görsel saklama süresi ve anonimleştirme zorunluluğu.</CardDescription>
          </CardHeader>
          <CardContent>
            <PrivacyForm settings={settings} />
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader className="flex-row items-center justify-between gap-2">
          <CardTitle>Sistem denetim kaydı</CardTitle>
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            {audit.total} kayıt · son 50
          </span>
        </CardHeader>
        <CardContent className="p-0">
          {audit.items.length === 0 ? (
            <p className="p-4 text-[13px] text-muted-foreground">
              Henüz ayar değişikliği yok. İlk eşik veya KVKK güncellemesi burada görünecek.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <caption className="sr-only">Sistem ayarları denetim kaydı</caption>
                <thead>
                  <tr>
                    <th scope="col">Zaman</th>
                    <th scope="col">Değişiklik</th>
                    <th scope="col" className="hidden md:table-cell">
                      Aktör
                    </th>
                    <th scope="col" className="hidden lg:table-cell">
                      Anahtar
                    </th>
                    <th scope="col" className="hidden lg:table-cell">
                      Yeni değer
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {audit.items.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                        {formatDateTime(entry.createdAt)}
                      </td>
                      <td className="font-medium">
                        {ACTION_LABELS[entry.action] ?? entry.action}
                      </td>
                      <td className="hidden md:table-cell">{actorLabel(entry.actorId)}</td>
                      <td className="hidden lg:table-cell font-mono text-[11px]">
                        {entry.targetKey ?? '—'}
                      </td>
                      <td
                        className="hidden max-w-sm truncate font-mono text-[11px] xl:table-cell"
                        title={valueSummary(entry)}
                      >
                        {valueSummary(entry)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
