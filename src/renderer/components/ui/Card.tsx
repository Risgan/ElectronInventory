import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Card({ children, className = '', ...rest }: CardProps) {
  return (
    <div
      className={['rounded-lg border border-slate-200 bg-white shadow-sm', className]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, subtitle, action, className = '' }: CardHeaderProps) {
  return (
    <div
      className={[
        'flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="min-w-0">
        <h2 className="truncate text-base font-semibold text-slate-900">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export interface CardBodyProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function CardBody({ children, className = '', ...rest }: CardBodyProps) {
  return (
    <div className={['p-5', className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </div>
  );
}

export type KpiTone = 'default' | 'success' | 'warning' | 'danger';

export interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  tone?: KpiTone;
  loading?: boolean;
  className?: string;
}

const KPI_ICON_BG: Record<KpiTone, string> = {
  default: 'bg-blue-50 text-blue-600',
  success: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-red-50 text-red-700',
};

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  tone = 'default',
  loading = false,
  className = '',
}: KpiCardProps) {
  return (
    <Card className={['p-4', className].filter(Boolean).join(' ')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-slate-500">{title}</p>
          {loading ? (
            <div className="mt-2 h-8 w-32 animate-pulse rounded bg-slate-200" />
          ) : (
            <p className="mt-1.5 truncate text-2xl font-bold text-slate-900 tabular-nums">
              {value}
            </p>
          )}
          {subtitle ? (
            <p className="mt-1 truncate text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        {icon ? (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${KPI_ICON_BG[tone]}`}
          >
            {icon}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
