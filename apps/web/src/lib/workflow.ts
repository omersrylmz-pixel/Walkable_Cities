import type { WorkflowStatus } from './types';

/**
 * Panelde izin verilen operasyon durumu geçişleri. API'deki kuralla birebir
 * aynıdır; form yalnızca geçerli hedefleri sunar, API yine de doğrular.
 */
export const WORKFLOW_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  received: ['under_review', 'assigned', 'closed'],
  under_review: ['assigned', 'closed'],
  assigned: ['in_progress', 'resolved', 'closed'],
  in_progress: ['resolved', 'closed'],
  resolved: ['closed'],
  closed: ['under_review', 'assigned'],
  duplicate: [],
};

export const WORKFLOW_ACTION_LABELS: Partial<Record<WorkflowStatus, string>> = {
  under_review: 'İncelemeye al',
  assigned: 'Ekibe ata',
  in_progress: 'Çalışma başladı',
  resolved: 'Çözüldü işaretle',
  closed: 'Reddet / kapat',
  duplicate: 'Mükerrerle birleştir',
  received: 'Alındıya geri al',
};

export const WORKFLOW_ACTION_HINTS: Partial<Record<WorkflowStatus, string>> = {
  under_review: 'Ekip ihbarı inceliyor; vatandaşa “İnceleniyor” görünür.',
  assigned: 'Sorumlu birim seçin; vatandaşa “Ekibe atandı” görünür.',
  in_progress: 'Saha ekibi işe başladı; vatandaşa “Çalışma başladı” görünür.',
  resolved: 'Çözüm notu zorunlu; vatandaşa “Çözüldü” ve notunuz görünür.',
  closed: 'Çözülemedi veya kapsam dışı; vatandaşa “Kapatıldı” görünür.',
  duplicate: 'Başka bir ihbarla birleştirildi.',
  received: 'İhbar yeniden alındı durumuna döner.',
};

/** Panelde sık kullanılan saha birimleri. */
export const ASSIGNED_UNITS = [
  'Fen İşleri Müdürlüğü',
  'Zabıta Müdürlüğü',
  'Ulaşım Dairesi',
  'Park ve Bahçeler Müdürlüğü',
  'Temizlik İşleri Müdürlüğü',
  'Yapı İşleri Müdürlüğü',
] as const;

export function canTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
  return from === to || WORKFLOW_TRANSITIONS[from].includes(to);
}

/** Vatandaş notu zorunlu mu? */
export function needsNote(to: WorkflowStatus): boolean {
  return to === 'resolved';
}

/** Sorumlu birim zorunlu mu? */
export function needsUnit(to: WorkflowStatus): boolean {
  return to === 'assigned' || to === 'in_progress';
}
