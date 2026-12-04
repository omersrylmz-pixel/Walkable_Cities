import type { ReactNode } from 'react';

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
      <span aria-hidden="true" className="mb-1 flex h-11 w-11 items-center justify-center rounded-full bg-muted">
        <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/50" />
      </span>
      <p className="text-sm font-semibold">{title}</p>
      {description ? (
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
