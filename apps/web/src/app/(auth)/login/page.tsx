import { ArrowRight, Eye, LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react';
import { redirect } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
        className="brand-canvas relative hidden flex-col justify-between overflow-hidden p-10 text-white lg:flex xl:p-14"
      >
        <div aria-hidden="true" className="brand-grid pointer-events-none absolute inset-0" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-1/3 h-72 w-72 rounded-full bg-accent/10 blur-3xl"
        />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-foreground shadow-inner-line">
            <ShieldCheck aria-hidden="true" className="h-6 w-6" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
              TÜBİTAK 2209-A
            </p>
            <p className="text-lg font-semibold tracking-tight">Yaya Alanı İhlal Platformu</p>
          </div>
        </div>

        <div className="relative max-w-lg space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-white/70">
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
            Yapay zekâ destekli kent operasyonları
          </span>
          <h1
            id="brand-title"
            className="text-balance text-4xl font-bold leading-[1.12] tracking-tight xl:text-[42px]"
          >
            İhbarları inceleyin, kenti birlikte erişilebilir kılın.
          </h1>
          <p className="text-[15px] leading-relaxed text-white/65">
            Yapay zekâ destekli ön değerlendirme, manuel inceleme kuyruğu ve H3 tabanlı mekânsal
            analizler tek panelde.
          </p>
          <ul className="grid gap-2.5 text-sm text-white/70">
            {[
              'KVKK uyumlu anonimleştirilmiş görseller',
              'Değiştirilemez denetim izi (audit log)',
              'Rol bazlı erişim: yönetici, moderatör, izleyici',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                  <Eye aria-hidden="true" className="h-3 w-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-[11px] text-white/35">
          <LockKeyhole aria-hidden="true" className="h-3.5 w-3.5" />
          Belediye personeli için geliştirilmiştir. Yetkisiz erişim girişimleri kayıt altına alınır.
        </p>
      </section>

      <section className="panel-canvas flex items-center justify-center px-5 py-10 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-2">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink text-white lg:hidden">
              <ShieldCheck aria-hidden="true" className="h-6 w-6" />
            </span>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Belediye arka ofisi
            </p>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Panele giriş</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Belediye hesabınızla oturum açın. Oturum 8 saat geçerlidir.
            </p>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-destructive/25 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              {error}
            </div>
          ) : null}

          <Card className="shadow-float">
            <CardHeader>
              <CardTitle>{devMode ? 'Geliştirme oturumu' : 'Kurumsal giriş'}</CardTitle>
              <CardDescription>
                {devMode
                  ? 'Supabase yapılandırılmadığı için demo rollerle giriş yapabilirsiniz. Bu mod üretimde kullanılamaz.'
                  : 'Belediye Supabase hesabınızla giriş yapın.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {devMode ? (
                <form action="/api/auth/login" method="post" className="space-y-4">
                  <input type="hidden" name="next" value={next} />
                  <fieldset className="space-y-2.5">
                    <legend className="sr-only">Demo kullanıcı seçin</legend>
                    {devUsers.map(([key, user]) => (
                      <label
                        key={key}
                        className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-3.5 transition-all hover:border-foreground/20 hover:bg-muted/50 has-[:checked]:border-ink has-[:checked]:bg-muted/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/30"
                      >
                        <input
                          type="radio"
                          name="devUser"
                          value={key}
                          defaultChecked={key === 'moderator'}
                          className="mt-1 h-4 w-4 accent-[#0b1220]"
                        />
                        <span className="space-y-0.5">
                          <span className="block text-sm font-semibold">
                            {user.name} · {ROLE_LABELS[user.role]}
                          </span>
                          <span className="block text-xs leading-relaxed text-muted-foreground">
                            {ROLE_DESCRIPTIONS[user.role]}
                          </span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <Button type="submit" className="w-full">
                    Demo kullanıcıyla giriş yap
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Button>
                </form>
              ) : supabase ? (
                <form action="/api/auth/login" method="post" className="space-y-4">
                  <input type="hidden" name="next" value={next} />
                  <div className="space-y-2">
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
                  <div className="space-y-2">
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
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Button>
                </form>
              ) : (
                <div role="alert" className="space-y-2 text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">Giriş yapılandırılmamış.</p>
                  <p>
                    Üretimde <code className="rounded bg-muted px-1">SUPABASE_URL</code> ve{' '}
                    <code className="rounded bg-muted px-1">SUPABASE_ANON_KEY</code> tanımlayın.
                    Geliştirme için <code className="rounded bg-muted px-1">WEB_DEV_AUTH=true</code>{' '}
                    ayarlayabilirsiniz.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            Orijinal görseller yalnızca yetkili rollere gösterilir; varsayılan görünüm
            anonimleştirilmiş kopyadır.
          </p>
        </div>
      </section>
    </main>
  );
}
