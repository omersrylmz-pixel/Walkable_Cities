'use client';

import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { ROLE_LABELS, type Role } from '@/lib/auth/roles';
import { cn } from '@/lib/utils';

import { isActivePath, visibleNavItems } from './nav';

export function Sidebar({ role }: { role: Role }) {
  const pathname = usePathname();
  const items = visibleNavItems(role);

  return (
    <aside className="sticky top-0 hidden h-screen flex-col bg-ink text-white lg:flex">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground shadow-inner-line">
          <ShieldCheck aria-hidden="true" className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight">Yaya Paneli</p>
          <p className="truncate text-[11px] font-medium uppercase tracking-[0.14em] text-white/45">
            Belediye yönetimi
          </p>
        </div>
      </div>

      <nav aria-label="Ana menü" className="flex-1 space-y-1 overflow-y-auto p-3">
        <p className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/35">
          Çalışma alanı
        </p>
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group relative flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                active
                  ? 'bg-white/[0.08] text-white'
                  : 'text-white/60 hover:bg-white/[0.05] hover:text-white',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent transition-opacity',
                  active ? 'opacity-100' : 'opacity-0',
                )}
              />
              <Icon
                aria-hidden="true"
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0 transition-colors',
                  active ? 'text-accent' : 'text-white/40 group-hover:text-white/70',
                )}
              />
              <span className="min-w-0">
                <span className="block leading-5">{item.label}</span>
                <span
                  className={cn(
                    'block truncate text-[11px] font-normal',
                    active ? 'text-white/55' : 'text-white/35',
                  )}
                >
                  {item.description}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">
            Oturum rolü
          </p>
          <p className="mt-0.5 text-sm font-medium text-white">{ROLE_LABELS[role]}</p>
        </div>
        <p className="mt-3 text-center text-[11px] text-white/35">Faz 4 · v0.1.0</p>
      </div>
    </aside>
  );
}
