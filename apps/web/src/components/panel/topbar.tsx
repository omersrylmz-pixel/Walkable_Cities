'use client';

import { LogOut, Search, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { ROLE_LABELS, type Role } from '@/lib/auth/roles';
import { cn } from '@/lib/utils';

import { isActivePath, navItemForPath, visibleNavItems } from './nav';

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function Topbar({
  user,
}: {
  user: { name: string; email: string; role: Role };
}) {
  const pathname = usePathname();
  const items = visibleNavItems(user.role);
  const current = navItemForPath(pathname);

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 text-[13px]">
          <span className="hidden items-center gap-1.5 font-medium text-muted-foreground sm:flex">
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-ink text-white">
              <ShieldCheck aria-hidden="true" className="h-3 w-3" />
            </span>
            Yaya Paneli
          </span>
          <span aria-hidden="true" className="hidden text-border sm:block">
            /
          </span>
          <span className="truncate font-semibold text-foreground">{current?.label ?? 'Panel'}</span>
        </div>

        <form action="/reports" method="get" className="hidden min-w-0 flex-1 justify-center md:flex">
          <label className="relative w-full max-w-md">
            <span className="sr-only">Takip kodu veya ihbar ara</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              name="search"
              placeholder="Takip kodu veya ihbar ara…"
              autoComplete="off"
              className="h-10 w-full rounded-xl border border-border bg-card/80 pl-10 pr-4 text-sm shadow-sm outline-none transition-colors placeholder:text-muted-foreground/70 hover:border-foreground/20 focus:border-ring focus:ring-2 focus:ring-ring/15"
            />
          </label>
        </form>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2.5 sm:flex">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-white">
              {initials(user.name)}
            </span>
            <div className="min-w-0 text-right">
              <p className="truncate text-[13px] font-semibold leading-4">{user.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{ROLE_LABELS[user.role]}</p>
            </div>
          </div>
          <form action="/api/auth/logout" method="post">
            <Button type="submit" variant="outline" size="sm">
              <LogOut aria-hidden="true" className="h-4 w-4" />
              <span className="hidden sm:inline">Çıkış</span>
              <span className="sr-only sm:hidden">Çıkış yap</span>
            </Button>
          </form>
        </div>
      </div>

      <nav aria-label="Mobil menü" className="border-t border-border/60 lg:hidden">
        <ul className="flex gap-1 overflow-x-auto px-3 py-2">
          {items.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-ink text-white'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
