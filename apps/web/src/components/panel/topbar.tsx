'use client';

import { LogOut, Search } from 'lucide-react';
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
    <header className="sticky top-0 z-30 border-b border-border bg-card">
      <div className="flex h-12 items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 font-mono text-[11px]">
          <span className="hidden text-muted-foreground sm:inline">SİSTEM /</span>
          <span className="truncate font-sans text-[13px] font-semibold tracking-tight">
            {current?.label ?? 'Panel'}
          </span>
        </div>

        <form action="/reports" method="get" className="hidden min-w-0 flex-1 justify-center md:flex">
          <label className="relative w-full max-w-sm">
            <span className="sr-only">Takip kodu veya ihbar ara</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              name="search"
              placeholder="Takip kodu veya ihbar ara"
              autoComplete="off"
              className="h-8 w-full rounded-[3px] border border-border bg-background pl-8 pr-12 text-[12px] outline-none transition-colors placeholder:text-muted-foreground/70 hover:border-foreground/25 focus:border-foreground/50 focus:ring-2 focus:ring-ring/20"
            />
            <span aria-hidden="true" className="kbd absolute right-2 top-1/2 -translate-y-1/2">
              ⏎
            </span>
          </label>
        </form>

        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-2 border-r border-border pr-3 sm:flex">
            <span className="flex h-7 w-7 items-center justify-center rounded-[3px] bg-primary font-mono text-[10px] font-semibold text-primary-foreground">
              {initials(user.name)}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[12px] font-medium">{user.name}</p>
              <p className="truncate font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                {ROLE_LABELS[user.role]}
              </p>
            </div>
          </div>
          <form action="/api/auth/logout" method="post">
            <Button type="submit" variant="ghost" size="sm" className="h-8 px-2">
              <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Çıkış</span>
              <span className="sr-only sm:hidden">Çıkış yap</span>
            </Button>
          </form>
        </div>
      </div>

      <nav aria-label="Mobil menü" className="border-t border-border lg:hidden">
        <ul className="flex gap-0.5 overflow-x-auto px-2 py-1.5">
          {items.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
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
