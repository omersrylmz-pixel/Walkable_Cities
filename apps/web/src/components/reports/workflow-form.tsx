'use client';

import { Loader2 } from 'lucide-react';
import { useActionState, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { WorkflowState } from '@/lib/actions/workflow';
import { submitWorkflowAction } from '@/lib/actions/workflow';
import { WORKFLOW_STATUS_LABELS, type WorkflowStatus } from '@/lib/types';
import {
  ASSIGNED_UNITS,
  WORKFLOW_ACTION_HINTS,
  WORKFLOW_ACTION_LABELS,
  WORKFLOW_TRANSITIONS,
  needsNote,
  needsUnit,
} from '@/lib/workflow';

const initialState: WorkflowState = {};

export function WorkflowForm({
  reportId,
  currentStatus,
  currentUnit,
  redirectTo,
}: {
  reportId: string;
  currentStatus: WorkflowStatus;
  currentUnit: string | null;
  redirectTo: string;
}) {
  const [state, formAction, pending] = useActionState(submitWorkflowAction, initialState);
  const targets = WORKFLOW_TRANSITIONS[currentStatus];
  const [selected, setSelected] = useState<WorkflowStatus | ''>(targets[0] ?? '');

  if (targets.length === 0) {
    return (
      <p className="rounded-[3px] border border-border bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground">
        Bu ihbar birleştirildiği için operasyon aksiyonu kapalıdır.
      </p>
    );
  }

  const target = selected || targets[0];
  const unitRequired = needsUnit(target);
  const noteRequired = needsNote(target);

  return (
    <form action={formAction} className="space-y-3.5">
      <input type="hidden" name="reportId" value={reportId} />
      <input type="hidden" name="currentStatus" value={currentStatus} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <input type="hidden" name="status" value={target} />

      {state.error ? (
        <div
          role="alert"
          className="rounded-[3px] border border-destructive/30 border-l-[3px] border-l-destructive bg-destructive/10 px-3 py-2 text-[12px] text-destructive"
        >
          {state.error}
        </div>
      ) : null}

      <fieldset className="space-y-1.5">
        <legend className="text-[12px] font-medium text-foreground">Aksiyon</legend>
        <div className="divide-y divide-border overflow-hidden rounded-[3px] border border-border">
          {targets.map((value) => (
            <label
              key={value}
              className="flex cursor-pointer items-start gap-2.5 bg-card px-3 py-2.5 transition-colors hover:bg-muted/50 has-[:checked]:bg-muted/70 has-[:checked]:shadow-[inset_2px_0_0_#10151f] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring/40"
            >
              <input
                type="radio"
                name="statusChoice"
                value={value}
                checked={target === value}
                onChange={() => setSelected(value)}
                className="mt-0.5 h-3.5 w-3.5 accent-[#10151f]"
              />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold leading-5">
                  {WORKFLOW_ACTION_LABELS[value] ?? WORKFLOW_STATUS_LABELS[value]}
                </span>
                <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
                  {WORKFLOW_ACTION_HINTS[value] ?? 'Vatandaşın gördüğü durum güncellenir.'}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="assignedUnit">
            Sorumlu birim{unitRequired ? ' (zorunlu)' : ''}
          </Label>
          <Select
            id="assignedUnit"
            name="assignedUnit"
            defaultValue={currentUnit ?? ''}
            required={unitRequired}
            className="h-8 text-xs"
          >
            <option value="">Birim seçin</option>
            {ASSIGNED_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="slaHours">Hedef çözüm süresi (saat)</Label>
          <Input
            id="slaHours"
            name="slaHours"
            type="number"
            min={1}
            max={24 * 90}
            inputMode="numeric"
            placeholder="Örn. 48"
            className="h-8 font-mono text-xs"
          />
          <p className="text-[11px] text-muted-foreground">Boşsa mevcut SLA korunur.</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="note">Vatandaş notu{noteRequired ? ' (zorunlu)' : ''}</Label>
        <Textarea
          id="note"
          name="note"
          maxLength={500}
          required={noteRequired}
          placeholder={
            noteRequired
              ? 'Örn. Kaldırımdaki engel kaldırıldı, bölge temizlendi.'
              : 'Vatandaşın göreceği kısa açıklama (isteğe bağlı).'
          }
        />
        <p className="text-[11px] text-muted-foreground">
          Takip ekranında görünür. En fazla 500 karakter.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="internalNote">İç not (vatandaşa görünmez)</Label>
        <Textarea
          id="internalNote"
          name="internalNote"
          maxLength={1000}
          placeholder="Ekip koordinasyonu, saha notu vb. Yalnızca belediye personeli görür."
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} size="sm">
          {pending ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : null}
          {pending ? 'Kaydediliyor…' : 'Aksiyonu uygula'}
        </Button>
        <span className="text-[11px] text-muted-foreground">
          Durum değişikliği takip kodunda anında görünür.
        </span>
      </div>
    </form>
  );
}
