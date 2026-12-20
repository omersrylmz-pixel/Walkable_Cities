'use client';

import { Loader2 } from 'lucide-react';
import { useActionState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { SystemSettings } from '@/lib/types';

import { savePrivacy, saveThresholds, type SettingsState } from './actions';

const initialState: SettingsState = {};

function StatusMessage({ state }: { state: SettingsState }) {
  if (state.error) {
    return (
      <div
        role="alert"
        className="rounded-[3px] border border-destructive/30 border-l-[3px] border-l-destructive bg-destructive/10 px-3 py-2 text-[12px] text-destructive"
      >
        {state.error}
      </div>
    );
  }
  if (state.success) {
    return (
      <div
        role="status"
        className="rounded-[3px] border border-emerald-300 border-l-[3px] border-l-emerald-600 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-950"
      >
        {state.success}
      </div>
    );
  }
  return null;
}

export function ThresholdForm({ settings }: { settings: SystemSettings }) {
  const [state, formAction, pending] = useActionState(saveThresholds, initialState);

  return (
    <form action={formAction} className="space-y-3.5">
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        Skor bu sınırların üstündeyse ihbar otomatik kabul edilir; orta bant manuel inceleme
        kuyruğuna düşer. Değişiklik yalnızca bundan sonraki kararları etkiler.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="autoAccept">Otomatik kabul eşiği (≥)</Label>
          <Input
            id="autoAccept"
            name="autoAccept"
            type="number"
            min={0}
            max={1}
            step={0.01}
            inputMode="decimal"
            defaultValue={settings.thresholds.autoAccept}
            required
            className="h-8 font-mono text-xs"
          />
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
            Şu an {settings.thresholds.autoAccept.toFixed(2)}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="manualReview">Manuel inceleme eşiği (≥)</Label>
          <Input
            id="manualReview"
            name="manualReview"
            type="number"
            min={0}
            max={1}
            step={0.01}
            inputMode="decimal"
            defaultValue={settings.thresholds.manualReview}
            required
            className="h-8 font-mono text-xs"
          />
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
            Şu an {settings.thresholds.manualReview.toFixed(2)} · altı otomatik ret
          </p>
        </div>
      </div>

      <StatusMessage state={state} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="submit" disabled={pending} size="sm">
          {pending ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : null}
          {pending ? 'Kaydediliyor…' : 'Eşikleri kaydet'}
        </Button>
        <p className="text-[11px] text-muted-foreground">
          Değişiklik denetim kaydına yazılır.
        </p>
      </div>
    </form>
  );
}

export function PrivacyForm({ settings }: { settings: SystemSettings }) {
  const [state, formAction, pending] = useActionState(savePrivacy, initialState);

  return (
    <form action={formAction} className="space-y-3.5">
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        Saklama süresi dolan görseller temizlik görevi tarafından silinir. Anonimleştirme
        zorunluyken bulanıklaştırma başarısız olursa ihbar kabul edilmez.
      </p>

      <div className="grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <Label htmlFor="retentionDays">Görsel saklama süresi (gün)</Label>
          <Input
            id="retentionDays"
            name="retentionDays"
            type="number"
            min={30}
            max={3650}
            step={1}
            inputMode="numeric"
            defaultValue={settings.privacy.retentionDays}
            required
            className="h-8 font-mono text-xs"
          />
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
            Şu an {settings.privacy.retentionDays} gün · aralık 30–3650
          </p>
        </div>

        <div className="space-y-1.5">
          <span className="block text-[12px] font-medium leading-none text-foreground">
            Anonimleştirme
          </span>
          <label
            htmlFor="anonymizationRequired"
            className="flex cursor-pointer items-start gap-2.5 rounded-[3px] border border-border bg-muted/30 px-3 py-2.5 transition-colors hover:bg-muted/50 has-[:checked]:border-foreground/30 has-[:checked]:bg-muted/60"
          >
            <input
              id="anonymizationRequired"
              name="anonymizationRequired"
              type="checkbox"
              defaultChecked={settings.privacy.anonymizationRequired}
              className="mt-0.5 h-3.5 w-3.5 accent-[#10151f]"
            />
            <span className="min-w-0">
              <span className="block text-[13px] font-medium leading-5">
                Anonimleştirme zorunlu
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                Kapalıysa başarısız anonimleştirme ihbarı engellemez;{' '}
                <code className="font-mono text-[10px]">integrity.anonymization</code> ={' '}
                <code className="font-mono text-[10px]">failed</code> olarak işaretlenir.
              </span>
            </span>
          </label>
        </div>
      </div>

      <StatusMessage state={state} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="submit" disabled={pending} size="sm" variant="secondary">
          {pending ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : null}
          {pending ? 'Kaydediliyor…' : 'KVKK politikasını kaydet'}
        </Button>
        <p className="text-[11px] text-muted-foreground">Yalnızca yeni ihbarları etkiler.</p>
      </div>
    </form>
  );
}
