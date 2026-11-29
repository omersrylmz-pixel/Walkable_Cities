import AsyncStorage from '@react-native-async-storage/async-storage';

import type { LocalReport, PublicReport } from './types';

const STORAGE_KEY = 'yaya.report.history.v1';
const MAX_ITEMS = 100;

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeHistory(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export async function loadHistory(): Promise<LocalReport[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isLocalReport);
  } catch {
    return [];
  }
}

/** Yeni gönderilen ihbarı cihaz geçmişine ekler; aynı kayıt tekrar eklenmez. */
export async function addHistory(entry: LocalReport): Promise<LocalReport[]> {
  const items = await loadHistory();
  const next = [entry, ...items.filter((item) => item.reportId !== entry.reportId)].slice(
    0,
    MAX_ITEMS,
  );
  await persist(next);
  return next;
}

/** Takip kodundan gelen güncel durumu yerel kayda yansıtır. */
export async function applyRemoteStatus(remote: PublicReport): Promise<LocalReport[]> {
  const items = await loadHistory();
  let changed = false;

  const next = items.map((item) => {
    if (item.trackingCode !== remote.trackingCode) {
      return item;
    }
    changed = true;
    return {
      ...item,
      status: remote.status,
      statusLabel: remote.statusLabel,
      areaLabel: remote.areaLabel ?? item.areaLabel,
      updatedAt: remote.updatedAt,
    };
  });

  if (changed) {
    await persist(next);
  }
  return next;
}

export async function removeHistory(trackingCode: string): Promise<void> {
  const items = await loadHistory();
  await persist(items.filter((item) => item.trackingCode !== trackingCode));
}

export async function clearHistory(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
  emit();
}

async function persist(items: LocalReport[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  emit();
}

function isLocalReport(value: unknown): value is LocalReport {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const item = value as Partial<LocalReport>;
  return (
    typeof item.clientReportId === 'string' &&
    typeof item.reportId === 'string' &&
    typeof item.trackingCode === 'string' &&
    typeof item.violationType === 'string' &&
    typeof item.status === 'string'
  );
}
