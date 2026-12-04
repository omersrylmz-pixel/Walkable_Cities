import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: 'default' | 'warning' | 'success' | 'danger';
}) {
  const toneClasses = {
    default: 'bg-ink text-white',
    warning: 'bg-amber-100 text-amber-700',
    success: 'bg-emerald-100 text-emerald-700',
    danger: 'bg-red-100 text-red-700',
  } as const;

  const accentClasses = {
    default: 'bg-primary',
    warning: 'bg-amber-400',
    success: 'bg-emerald-500',
    danger: 'bg-red-500',
  } as const;

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-float sm:p-6">
      <span
        aria-hidden="true"
        className={cn('absolute inset-x-0 top-0 h-0.5 opacity-80', accentClasses[tone])}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
          <p className="text-[28px] font-bold leading-none tracking-tight tabular-nums">{value}</p>
        </div>
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
            toneClasses[tone],
          )}
        >
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
      </div>
      {hint ? <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
