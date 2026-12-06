import type { ReactNode } from 'react';

export type StatusBadgeVariant = 'danger' | 'warning' | 'success' | 'neutral' | 'info';

export interface StatusBadgeProps {
  variant: StatusBadgeVariant;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}

const VARIANT_CLASSES: Record<StatusBadgeVariant, string> = {
  danger: 'bg-red-50 text-red-700 border-red-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
};

const DOT_CLASSES: Record<StatusBadgeVariant, string> = {
  danger: 'bg-red-600',
  warning: 'bg-amber-500',
  success: 'bg-emerald-600',
  neutral: 'bg-slate-400',
  info: 'bg-blue-600',
};

export function StatusBadge({
  variant,
  children,
  dot = true,
  className = '',
}: StatusBadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        VARIANT_CLASSES[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {dot ? (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASSES[variant]}`}
        />
      ) : null}
      {children}
    </span>
  );
}
