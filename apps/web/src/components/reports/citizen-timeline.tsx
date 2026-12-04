import { ArrowRight, Eye, EyeOff, StickyNote } from 'lucide-react';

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
 * İhbarın tüm yaşam çizelgesini gösterir. Vatandaşa görünen olaylar yeşil,
 * yalnızca personelin gördüğü iç notlar gri olarak işaretlenir.
 */
export function CitizenTimeline({ events }: { events: readonly StaffTimelineEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Henüz zaman çizelgesi kaydı yok. İhbar paketlendiğinde ilk kayıt otomatik oluşur.
      </p>
    );
  }

  return (
    <ol className="relative space-y-5 border-l-2 border-border/70 pl-5">
      {events.map((event) => {
        const citizenVisible = event.visibleToCitizen;
        return (
          <li key={event.id} className="relative">
            <span
              aria-hidden="true"
              className={`absolute -left-[28px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-card shadow-sm ${
                citizenVisible ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">
                {event.toStatus
                  ? WORKFLOW_STATUS_LABELS[event.toStatus]
                  : (EVENT_LABELS[event.eventType] ?? event.eventType)}
              </span>
              {event.fromStatus && event.toStatus ? (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  {WORKFLOW_STATUS_LABELS[event.fromStatus]}
                  <ArrowRight aria-hidden="true" className="h-3 w-3" />
                  {WORKFLOW_STATUS_LABELS[event.toStatus]}
                </span>
              ) : null}
              {citizenVisible ? (
                <Badge variant="success" className="gap-1">
                  <Eye aria-hidden="true" className="h-3 w-3" />
                  Vatandaşa görünür
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1">
                  <EyeOff aria-hidden="true" className="h-3 w-3" />
                  Yalnızca personel
                </Badge>
              )}
            </div>

            <p className="mt-1 text-xs text-muted-foreground">
              {formatDateTime(event.createdAt)} · {actorLabel(event)}
            </p>

            {event.publicNote ? (
              <p className="mt-2 rounded-xl border border-emerald-200/70 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                {event.publicNote}
              </p>
            ) : null}

            {event.internalNote ? (
              <p className="mt-2 flex items-start gap-2 rounded-xl border border-border/60 bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                <StickyNote aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                {event.internalNote}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
