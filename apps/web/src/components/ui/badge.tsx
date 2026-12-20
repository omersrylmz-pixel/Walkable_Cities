import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-[2px] border px-1.5 text-[10px] font-semibold uppercase leading-[18px] tracking-[0.06em]',
  {
    variants: {
      variant: {
        default: 'border-border bg-muted text-foreground',
        success: 'border-emerald-300/70 bg-emerald-50 text-emerald-800',
        warning: 'border-amber-300/80 bg-amber-50 text-amber-900',
        danger: 'border-red-300/70 bg-red-50 text-red-800',
        info: 'border-slate-300 bg-slate-100 text-slate-700',
        outline: 'border-border bg-transparent text-muted-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
