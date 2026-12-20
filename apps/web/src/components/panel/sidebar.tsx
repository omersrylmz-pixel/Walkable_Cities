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
    <aside className="sticky top-0 hidden h-screen flex-col border-r border-white/10 bg-ink text-white lg:flex">
      <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-white/15 bg-white/[0.05] text-accent">
          <ShieldCheck aria-hidden="true" className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold tracking-[0.12em]">YAYA PANELİ</p>
          <p className="truncate font-mono text-[9px] uppercase tracking-[0.14em] text-white/40">
            Belediye operasyon sistemi
          </p>
        </div>
      </div>

      <nav aria-label="Ana menü" className="flex-1 overflow-y-auto py-3">
        <p className="px-4 pb-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-white/30">
          Modüller
        </p>
        {items.map((item, index) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-2.5 border-l-2 px-4 py-2 text-[13px] transition-colors',
                active
                  ? 'border-accent bg-white/[0.07] font-medium text-white'
                  : 'border-transparent text-white/55 hover:bg-white/[0.03] hover:text-white',
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn(
                  'h-[15px] w-[15px] shrink-0',
                  active ? 'text-accent' : 'text-white/35',
                )}
              />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              <span
                aria-hidden="true"
                className={cn(
                  'font-mono text-[10px] tabular-nums',
                  active ? 'text-white/45' : 'text-white/20',
                )}
              >
                {String(index + 1).padStart(2, '0')}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="space-y-2 border-t border-white/10 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/35">
            Oturum rolü
          </span>
          <span className="truncate text-[12px] font-medium text-white">
            {ROLE_LABELS[role]}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-white/30">
          <span>Platform</span>
          <span>v0.4.0</span>
        </div>
      </div>
    </aside>
  );
}
