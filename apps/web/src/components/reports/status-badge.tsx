import { cn } from '@/lib/utils';
import { STATUS_LABELS, statusTone } from '@/lib/format';
import type { ReportStatus } from '@/lib/types';

import { Badge } from '@/components/ui/badge';

const DOT: Record<string, string> = {
  success: 'bg-emerald-600',
  warning: 'bg-amber-500',
  danger: 'bg-red-600',
  info: 'bg-slate-500',
  default: 'bg-slate-400',
  outline: 'bg-slate-400',
};

export function StatusBadge({ status }: { status: ReportStatus }) {
  return <Badge variant={statusTone(status)}>{STATUS_LABELS[status]}</Badge>;
}

/** Tablo hücreleri için sessiz durum göstergesi: küçük kare işaret + metin. */
export function StatusMark({ status, className }: { status: ReportStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] leading-4 text-foreground',
        className,
      )}
    >
      <span aria-hidden="true" className={cn('h-1.5 w-1.5 shrink-0 rounded-[1px]', DOT[statusTone(status)])} />
      {STATUS_LABELS[status]}
    </span>
  );
}
