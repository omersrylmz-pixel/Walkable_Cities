import { Badge } from '@/components/ui/badge';
import { WORKFLOW_STATUS_LABELS, workflowStatusTone } from '@/lib/format';
import type { WorkflowStatus } from '@/lib/types';

/** Vatandaş katmanındaki operasyon durumunu rozet olarak gösterir. */
export function WorkflowBadge({ status }: { status: WorkflowStatus }) {
  return <Badge variant={workflowStatusTone(status)}>{WORKFLOW_STATUS_LABELS[status]}</Badge>;
}
