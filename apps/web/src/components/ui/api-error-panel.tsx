import { ApiError } from '@/lib/api-client';

export function ApiErrorPanel({
  error,
  title = 'Veriler alınamadı',
}: {
  error: unknown;
  title?: string;
}) {
  const isApiError = error instanceof ApiError;
  const message =
    error instanceof Error ? error.message : 'Bilinmeyen bir hata oluştu. Lütfen tekrar deneyin.';
  const isUnavailable = isApiError && error.status === 503;

  return (
    <div
      role="alert"
      className="rounded-[3px] border border-amber-300 border-l-[3px] border-l-amber-500 bg-amber-50/70 px-4 py-3 text-amber-950"
    >
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-800">
        Hata
      </p>
      <p className="mt-0.5 text-[13px] font-semibold">{title}</p>
      <p className="mt-1 text-[13px]">{message}</p>
      {isUnavailable ? (
        <p className="mt-1.5 text-[13px]">
          API servisini başlatmak için proje kökünde{' '}
          <code className="rounded-[2px] border border-amber-300 bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
            npm run stack:up
          </code>{' '}
          komutunu çalıştırın.
        </p>
      ) : null}
    </div>
  );
}
