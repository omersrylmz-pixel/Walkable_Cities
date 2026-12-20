import { cn } from '@/lib/utils';
import { WORKFLOW_STATUS_LABELS, workflowStatusTone } from '@/lib/format';
import type { WorkflowStatus } from '@/lib/types';

import { Badge } from '@/components/ui/badge';

const DOT: Record<string, string> = {
  success: 'bg-emerald-600',
  warning: 'bg-amber-500',
  danger: 'bg-red-600',
  info: 'bg-slate-500',
  default: 'bg-slate-400',
  outline: 'bg-slate-400',
};

/** Vatandaş katmanındaki operasyon durumunu rozet olarak gösterir. */
export function WorkflowBadge({ status }: { status: WorkflowStatus }) {
  return <Badge variant={workflowStatusTone(status)}>{WORKFLOW_STATUS_LABELS[status]}</Badge>;
}

/** Tablo hücreleri için sessiz operasyon durumu göstergesi. */
export function WorkflowMark({ status, className }: { status: WorkflowStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] leading-4 text-foreground',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn('h-1.5 w-1.5 shrink-0 rounded-[1px]', DOT[workflowStatusTone(status)])}
      />
      {WORKFLOW_STATUS_LABELS[status]}
    </span>
  );
}
