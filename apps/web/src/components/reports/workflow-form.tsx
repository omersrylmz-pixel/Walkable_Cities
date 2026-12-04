'use client';

import { CheckCircle2, Loader2 } from 'lucide-react';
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
      <p className="rounded-xl border border-border/60 bg-muted/60 px-3 py-2.5 text-sm text-muted-foreground">
        Bu ihbar birleştirildiği için operasyon aksiyonu kapalıdır.
      </p>
    );
  }

  const target = selected || targets[0];
  const unitRequired = needsUnit(target);
  const noteRequired = needsNote(target);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="reportId" value={reportId} />
      <input type="hidden" name="currentStatus" value={currentStatus} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <input type="hidden" name="status" value={target} />

      {state.error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
        >
          {state.error}
        </div>
      ) : null}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Aksiyon</legend>
        <div className="grid gap-2">
          {targets.map((value) => (
            <label
              key={value}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-3.5 transition-all hover:border-foreground/20 hover:bg-muted/50 has-[:checked]:border-ink has-[:checked]:bg-muted/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/30"
            >
              <input
                type="radio"
                name="statusChoice"
                value={value}
                checked={target === value}
                onChange={() => setSelected(value)}
                className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]"
              />
              <span>
                <span className="block text-sm font-semibold">
                  {WORKFLOW_ACTION_LABELS[value] ?? WORKFLOW_STATUS_LABELS[value]}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {WORKFLOW_ACTION_HINTS[value] ?? 'Vatandaşın gördüğü durum güncellenir.'}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="assignedUnit">
            Sorumlu birim{unitRequired ? ' (zorunlu)' : ''}
          </Label>
          <Select
            id="assignedUnit"
            name="assignedUnit"
            defaultValue={currentUnit ?? ''}
            required={unitRequired}
          >
            <option value="">Birim seçin</option>
            {ASSIGNED_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="slaHours">Hedef çözüm süresi (saat)</Label>
          <Input
            id="slaHours"
            name="slaHours"
            type="number"
            min={1}
            max={24 * 90}
            inputMode="numeric"
            placeholder="Örn. 48"
          />
          <p className="text-xs text-muted-foreground">Boş bırakılırsa mevcut SLA korunur.</p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="note">
          Vatandaş notu{noteRequired ? ' (zorunlu)' : ''}
        </Label>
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
        <p className="text-xs text-muted-foreground">
          Bu metin vatandaşın takip ekranında görünür. En fazla 500 karakter.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="internalNote">İç not (vatandaşa görünmez)</Label>
        <Textarea
          id="internalNote"
          name="internalNote"
          maxLength={1000}
          placeholder="Ekip koordinasyonu, saha notu vb. Yalnızca belediye personeli görür."
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
          )}
          {pending ? 'Kaydediliyor…' : 'Aksiyonu uygula'}
        </Button>
        <span className="text-xs text-muted-foreground">
          Durum değişikliği vatandaşın takip kodunda anında görünür.
        </span>
      </div>
    </form>
  );
}
