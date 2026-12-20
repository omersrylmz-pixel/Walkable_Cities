import { Badge } from '@/components/ui/badge';
import { WORKFLOW_STATUS_LABELS, formatDateTime } from '@/lib/format';
import type { StaffTimelineEvent } from '@/lib/types';

const ACTOR_LABELS: Record<string, string> = {
  citizen: 'Vatandaş',
  staff: 'Belediye personeli',
  field_team: 'Saha ekibi',
  system: 'Sistem',
};

const EVENT_LABELS: Record<string, string> = {
  status_changed: 'Durum değişti',
  internal_note: 'İç not',
  created: 'İhbar oluşturuldu',
  comment: 'Yorum',
};

function actorLabel(event: StaffTimelineEvent): string {
  if (event.actorType === 'staff' && event.actorId) {
    return `${ACTOR_LABELS.staff} · ${event.actorId.slice(0, 8)}…`;
  }
  return ACTOR_LABELS[event.actorType] ?? event.actorType;
}

/**
 * İhbarın tüm yaşam çizelgesini gösterir. Vatandaşa görünen olaylar koyu işaretli,
 * yalnızca personelin gördüğü iç notlar soluk işaretlidir.
 */
export function CitizenTimeline({ events }: { events: readonly StaffTimelineEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="text-[13px] text-muted-foreground">
        Henüz zaman çizelgesi kaydı yok. İhbar paketlendiğinde ilk kayıt otomatik oluşur.
      </p>
    );
  }

  return (
    <ol className="relative space-y-4 border-l border-border pl-4">
      {events.map((event) => {
        const citizenVisible = event.visibleToCitizen;
        return (
          <li key={event.id} className="relative">
            <span
              aria-hidden="true"
              className={`absolute -left-[21px] top-1 h-2 w-2 rounded-[1px] border ${
                citizenVisible
                  ? 'border-emerald-700 bg-emerald-600'
                  : 'border-slate-400 bg-slate-300'
              }`}
            />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-[13px] font-medium">
                {event.toStatus
                  ? WORKFLOW_STATUS_LABELS[event.toStatus]
                  : (EVENT_LABELS[event.eventType] ?? event.eventType)}
              </span>
              {event.fromStatus && event.toStatus ? (
                <span className="font-mono text-[11px] text-muted-foreground">
                  {WORKFLOW_STATUS_LABELS[event.fromStatus]} → {WORKFLOW_STATUS_LABELS[event.toStatus]}
                </span>
              ) : null}
              {citizenVisible ? (
                <Badge variant="success">Vatandaşa görünür</Badge>
              ) : (
                <Badge variant="outline">Yalnızca personel</Badge>
              )}
              <span className="font-mono text-[10px] text-muted-foreground">
                {formatDateTime(event.createdAt)} · {actorLabel(event)}
              </span>
            </div>

            {event.publicNote ? (
              <p className="mt-1.5 rounded-[3px] border border-emerald-200 border-l-[2px] border-l-emerald-600 bg-emerald-50/60 px-2.5 py-1.5 text-[13px] text-emerald-950">
                {event.publicNote}
              </p>
            ) : null}

            {event.internalNote ? (
              <p className="mt-1.5 rounded-[3px] border border-border border-l-[2px] border-l-slate-400 bg-muted/50 px-2.5 py-1.5 text-[13px] text-muted-foreground">
                {event.internalNote}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
