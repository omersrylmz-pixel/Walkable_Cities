import { ArrowRight, ShieldCheck } from 'lucide-react';
import { redirect } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DEV_USERS, getSupabaseConfig, isDevAuthEnabled } from '@/lib/auth/dev-users';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/lib/auth/roles';
import { getSessionUser } from '@/lib/auth/server';

export const metadata = { title: 'Giriş' };

function safeNext(value: string | string[] | undefined): string {
  const next = Array.isArray(value) ? value[0] : value;
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/dashboard';
  return next;
}

const SPEC_ROWS: Array<[string, string]> = [
  ['Kapsam', '5 ihlal türü · kaldırım, yaya geçidi, engel, yüzey'],
  ['Karar', 'AI ön değerlendirme + manuel inceleme kuyruğu'],
  ['Kimlik', 'Rol bazlı erişim · yönetici, moderatör, izleyici'],
  ['Kayıt', 'Değiştirilemez denetim izi · KVKK anonimleştirme'],
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}) {
  const session = await getSessionUser();
  if (session) redirect('/dashboard');

  const params = await searchParams;
  const next = safeNext(params.next);
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  const devMode = isDevAuthEnabled();
  const supabase = getSupabaseConfig();
  const devUsers = Object.entries(DEV_USERS) as [
    keyof typeof DEV_USERS,
    (typeof DEV_USERS)[keyof typeof DEV_USERS],
  ][];

  return (
    <main id="main" className="grid min-h-screen bg-background lg:grid-cols-[1.05fr_1fr]">
      <section
        aria-labelledby="brand-title"
        className="brand-canvas relative hidden flex-col justify-between overflow-hidden border-r border-white/10 p-10 text-white lg:flex xl:p-12"
      >
        <div aria-hidden="true" className="brand-grid pointer-events-none absolute inset-0 opacity-60" />

        <div className="relative flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-white/15 bg-white/[0.05] text-accent">
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/50">
            TÜBİTAK 2209-A · Belediye arka ofisi
          </div>
        </div>

        <div className="relative max-w-lg">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
            Yaya Alanı İhlal Platformu
          </p>
          <h1
            id="brand-title"
            className="mt-2 text-balance text-[32px] font-semibold leading-[1.15] tracking-tight xl:text-[36px]"
          >
            Yaya alanı ihlallerini kayıttan karara kadar yönetin.
          </h1>
          <p className="mt-3 max-w-md text-[13px] leading-relaxed text-white/55">
            Vatandaş ihbarları, yapay zekâ ön değerlendirmesi ve saha operasyonu tek çalışma
            alanında.
          </p>

          <dl className="mt-8 divide-y divide-white/10 border-y border-white/10">
            {SPEC_ROWS.map(([key, value]) => (
              <div key={key} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/35">
                  {key}
                </dt>
                <dd className="text-[12px] leading-snug text-white/70">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="relative font-mono text-[10px] uppercase tracking-[0.12em] text-white/30">
          Belediye personeli için geliştirilmiştir · yetkisiz erişim kayıt altına alınır
        </p>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="mb-5 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-[3px] bg-ink text-accent">
              <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Yaya Paneli · Belediye arka ofisi
            </span>
          </div>

          <p className="tech-label">Oturum aç</p>
          <h2 className="mt-1 text-[22px] font-semibold tracking-tight">Panele giriş</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            Oturum 8 saat geçerlidir. Görseller yalnızca yetkili rollere gösterilir.
          </p>

          {error ? (
            <div
              role="alert"
              className="mt-4 rounded-[3px] border border-destructive/30 border-l-[3px] border-l-destructive bg-destructive/10 px-3 py-2.5 text-[13px] text-destructive"
            >
              {error}
            </div>
          ) : null}

          <div className="mt-5 rounded-[3px] border border-border bg-card">
            <div className="border-b border-border px-4 py-2.5">
              <p className="text-[13px] font-semibold">
                {devMode ? 'Geliştirme oturumu' : 'Kurumsal giriş'}
              </p>
              <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                {devMode
                  ? 'Supabase yapılandırılmadığı için demo rollerle giriş yapılır. Üretimde kullanılamaz.'
                  : 'Belediye Supabase hesabınızla giriş yapın.'}
              </p>
            </div>
            <div className="p-4">
              {devMode ? (
                <form action="/api/auth/login" method="post" className="space-y-3">
                  <input type="hidden" name="next" value={next} />
                  <fieldset className="divide-y divide-border rounded-[3px] border border-border">
                    <legend className="sr-only">Demo kullanıcı seçin</legend>
                    {devUsers.map(([key, user]) => (
                      <label
                        key={key}
                        className="flex cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors hover:bg-muted/50 has-[:checked]:bg-muted/80 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring/40"
                      >
                        <input
                          type="radio"
                          name="devUser"
                          value={key}
                          defaultChecked={key === 'moderator'}
                          className="mt-0.5 h-3.5 w-3.5 accent-[#10151f]"
                        />
                        <span className="min-w-0 space-y-0.5">
                          <span className="block text-[13px] font-medium">
                            {user.name}
                            <span className="ml-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                              {ROLE_LABELS[user.role]}
                            </span>
                          </span>
                          <span className="block text-[12px] leading-snug text-muted-foreground">
                            {ROLE_DESCRIPTIONS[user.role]}
                          </span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <Button type="submit" className="w-full">
                    Demo kullanıcıyla giriş yap
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Button>
                </form>
              ) : supabase ? (
                <form action="/api/auth/login" method="post" className="space-y-3.5">
                  <input type="hidden" name="next" value={next} />
                  <div className="space-y-1.5">
                    <Label htmlFor="email">E-posta</Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="username"
                      required
                      placeholder="ad.soyad@belediye.gov.tr"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="password">Parola</Label>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    Giriş yap
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Button>
                </form>
              ) : (
                <div role="alert" className="space-y-1.5 text-[13px] text-muted-foreground">
                  <p className="font-medium text-foreground">Giriş yapılandırılmamış.</p>
                  <p>
                    Üretimde <code className="rounded-[2px] bg-muted px-1">SUPABASE_URL</code> ve{' '}
                    <code className="rounded-[2px] bg-muted px-1">SUPABASE_ANON_KEY</code> tanımlayın.
                    Geliştirme için <code className="rounded-[2px] bg-muted px-1">WEB_DEV_AUTH=true</code>{' '}
                    ayarlayabilirsiniz.
                  </p>
                </div>
              )}
            </div>
          </div>

          <p className="mt-4 font-mono text-[10px] leading-relaxed tracking-[0.04em] text-muted-foreground">
            Orijinal görseller yalnızca yetkili rollere gösterilir; varsayılan görünüm
            anonimleştirilmiş kopyadır.
          </p>
        </div>
      </section>
    </main>
  );
}
