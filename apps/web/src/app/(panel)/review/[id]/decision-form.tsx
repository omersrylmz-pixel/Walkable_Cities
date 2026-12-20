'use client';

import { Loader2 } from 'lucide-react';
import { useActionState } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { DecisionOutcome } from '@/lib/types';

import { submitDecision, type DecisionState } from './actions';

const initialState: DecisionState = {};

const DECISION_OPTIONS: Array<{
  value: 'manual_accept' | 'manual_reject';
  title: string;
  hint: string;
  accent: string;
  checkedClass: string;
}> = [
  {
    value: 'manual_accept',
    title: 'Kabul et',
    hint: 'İhbar geçerli; saha müdahalesi planlanır.',
    accent: 'accent-emerald-600',
    checkedClass: 'has-[:checked]:bg-emerald-50/80 has-[:checked]:shadow-[inset_2px_0_0_#059669]',
  },
  {
    value: 'manual_reject',
    title: 'Reddet',
    hint: 'İhbar geçersiz veya yaya alanı ihlali değil.',
    accent: 'accent-red-600',
    checkedClass: 'has-[:checked]:bg-red-50/80 has-[:checked]:shadow-[inset_2px_0_0_#dc2626]',
  },
];

export function DecisionForm({
  reportId,
  currentDecision,
}: {
  reportId: string;
  currentDecision: DecisionOutcome | null;
}) {
  const [state, formAction, pending] = useActionState(submitDecision, initialState);
  const alreadyDecided = currentDecision === 'manual_accept' || currentDecision === 'manual_reject';

  return (
    <form action={formAction} className="space-y-3.5">
      <input type="hidden" name="reportId" value={reportId} />

      {alreadyDecided ? (
        <div className="rounded-[3px] border border-amber-300 border-l-[3px] border-l-amber-500 bg-amber-50/70 px-3 py-2 text-[12px] leading-relaxed text-amber-950">
          Bu ihbar için daha önce manuel karar verilmiş. Kararı değiştirmek için aşağıdaki onay
          kutusunu işaretlemeniz gerekir.
        </div>
      ) : null}

      {state.error ? (
        <div
          role="alert"
          className="rounded-[3px] border border-destructive/30 border-l-[3px] border-l-destructive bg-destructive/10 px-3 py-2 text-[12px] text-destructive"
        >
          {state.error}
        </div>
      ) : null}

      <fieldset className="space-y-1.5">
        <legend className="text-[12px] font-medium text-foreground">Karar</legend>
        <div className="divide-y divide-border overflow-hidden rounded-[3px] border border-border">
          {DECISION_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={`flex cursor-pointer items-start gap-2.5 bg-card px-3 py-2.5 transition-colors hover:bg-muted/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring/40 ${option.checkedClass}`}
            >
              <input
                type="radio"
                name="decision"
                value={option.value}
                required
                defaultChecked={currentDecision === option.value}
                className={`mt-0.5 h-3.5 w-3.5 ${option.accent}`}
              />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold leading-5">{option.title}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
                  {option.hint}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="note">Gerekçe (opsiyonel)</Label>
        <Textarea
          id="note"
          name="note"
          maxLength={1000}
          placeholder="Kararın gerekçesini kısaca açıklayın. Bu metin denetim kaydına yazılır."
          aria-describedby="note-help"
        />
        <p id="note-help" className="text-[11px] text-muted-foreground">
          En fazla 1000 karakter. Gerekçe değiştirilemez denetim izine kaydedilir.
        </p>
      </div>

      {alreadyDecided ? (
        <label className="flex items-start gap-2.5 rounded-[3px] border border-border bg-muted/40 px-3 py-2 text-[12px]">
          <input type="checkbox" name="override" className="mt-0.5 h-3.5 w-3.5 accent-[#10151f]" />
          <span>
            <span className="block font-medium text-foreground">Mevcut kararı geçersiz kıl</span>
            <span className="block text-[11px] text-muted-foreground">
              Bu işlem denetim kaydına ayrıca yazılır.
            </span>
          </span>
        </label>
      ) : null}

      <Button type="submit" disabled={pending} size="sm">
        {pending ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : null}
        {pending ? 'Kaydediliyor…' : 'Kararı kaydet'}
      </Button>
    </form>
  );
}
