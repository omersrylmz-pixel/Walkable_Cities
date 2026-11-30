'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { ApiError, advanceWorkflow } from '@/lib/api-client';
import { requireReviewer } from '@/lib/auth/server';
import { WORKFLOW_STATUSES, type WorkflowActionInput, type WorkflowStatus } from '@/lib/types';
import { canTransition, needsNote, needsUnit } from '@/lib/workflow';

export interface WorkflowState {
  error?: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function isWorkflowStatus(value: string): value is WorkflowStatus {
  return (WORKFLOW_STATUSES as readonly string[]).includes(value);
}

function safeRedirectPath(value: string, reportId: string): string {
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  return `/reports/${reportId}?ok=1`;
}

/**
 * Panel aksiyonu: operasyon durumunu ilerletir.
 *
 * Aktör bilgisi oturumdan alınır; istemci yalnızca hedef durum, birim, not ve
 * SLA gibi iş bilgilerini gönderir. Böylece denetim izinde kimlik taklit
 * edilemez (dev oturumunda aktör yine imzalı çerezden gelir).
 */
export async function submitWorkflowAction(
  _previous: WorkflowState,
  formData: FormData,
): Promise<WorkflowState> {
  const user = await requireReviewer();

  const reportId = String(formData.get('reportId') ?? '');
  if (!UUID_PATTERN.test(reportId)) {
    return { error: 'Geçersiz ihbar kimliği.' };
  }

  const currentStatus = String(formData.get('currentStatus') ?? '');
  const rawStatus = String(formData.get('status') ?? '');
  if (!isWorkflowStatus(currentStatus) || !isWorkflowStatus(rawStatus)) {
    return { error: 'Lütfen geçerli bir operasyon durumu seçin.' };
  }
  if (!canTransition(currentStatus, rawStatus)) {
    return { error: 'Bu durum geçişine izin verilmiyor.' };
  }

  const assignedUnit = String(formData.get('assignedUnit') ?? '').trim();
  const note = String(formData.get('note') ?? '').trim();
  const internalNote = String(formData.get('internalNote') ?? '').trim();
  const rawSla = String(formData.get('slaHours') ?? '').trim();

  if (needsUnit(rawStatus) && !assignedUnit) {
    return { error: 'Bu aksiyon için sorumlu birim seçilmelidir.' };
  }
  if (needsNote(rawStatus) && !note) {
    return { error: 'Çözüldü olarak kapatmak için vatandaşa görünecek bir not yazın.' };
  }
  if (note.length > 500) {
    return { error: 'Vatandaş notu en fazla 500 karakter olabilir.' };
  }
  if (internalNote.length > 1000) {
    return { error: 'İç not en fazla 1000 karakter olabilir.' };
  }

  let slaHours: number | null = null;
  if (rawSla) {
    const parsed = Number(rawSla);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 24 * 90) {
      return { error: 'SLA süresi 1 ile 2160 saat arasında olmalıdır.' };
    }
    slaHours = parsed;
  }

  const input: WorkflowActionInput = {
    status: rawStatus,
    assignedUnit: assignedUnit || null,
    note: note || null,
    internalNote: internalNote || null,
    slaHours,
    actorId: user.sub,
    actorName: user.name,
  };

  try {
    await advanceWorkflow(reportId, input);
  } catch (error) {
    if (error instanceof ApiError) {
      const details = error.details.map((detail) => detail.message).join(' ');
      return { error: details ? `${error.message} (${details})` : error.message };
    }
    return { error: 'Aksiyon kaydedilemedi. Lütfen tekrar deneyin.' };
  }

  revalidatePath(`/reports/${reportId}`);
  revalidatePath(`/review/${reportId}`);
  revalidatePath('/reports');
  revalidatePath('/review');
  revalidatePath('/dashboard');

  redirect(safeRedirectPath(String(formData.get('redirectTo') ?? ''), reportId));
}
