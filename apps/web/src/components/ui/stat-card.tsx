import { cn } from '@/lib/utils';

/**
 * KPI hücresi: ikon/dekorasyon yok; değer, etiket ve tek satır bağlam.
 * Ton yalnızca sol kenarda 2px işlevsel şerit olarak görünür.
 */
export function StatCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'warning' | 'success' | 'danger';
}) {
  const stripe = {
    default: 'bg-transparent',
    warning: 'bg-amber-500',
    success: 'bg-emerald-600',
    danger: 'bg-red-600',
  } as const;

  return (
    <div className="relative bg-card px-4 py-3.5">
      <span aria-hidden="true" className={cn('absolute inset-y-0 left-0 w-[2px]', stripe[tone])} />
      <p className="font-mono text-[10px] font-medium uppercase leading-4 tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-[26px] font-semibold leading-none tracking-tight tabular-nums">
        {value}
      </p>
      {hint ? (
        <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
