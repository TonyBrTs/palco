import type { ReactNode } from 'react';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const VARIANT_CLASSES: Record<AlertVariant, string> = {
  info: 'bg-[var(--status-info-bg)] border-[var(--status-info-border)] text-[#c8e0f8]',
  success: 'bg-[var(--status-ok-bg)] border-[var(--status-ok-border)] text-[#b6ebd0]',
  warning: 'bg-[var(--status-warning-bg)] border-[var(--status-warning-border)] text-[#f5ddb0]',
  error: 'bg-[var(--status-error-bg)] border-[var(--status-error-border)] text-[#f7c8cb]',
};

export function Alert({
  variant = 'info',
  title,
  children,
  onDismiss,
  className = '',
}: AlertProps) {
  return (
    <div
      role={variant === 'error' || variant === 'warning' ? 'alert' : 'status'}
      className={`rounded-[var(--radius-md)] border px-4 py-3 text-sm flex items-start justify-between gap-3 ${VARIANT_CLASSES[variant]} ${className}`}
    >
      <div className="space-y-0.5 leading-relaxed">
        {title && <p className="font-semibold text-[var(--text-primary)]">{title}</p>}
        <div>{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex items-center justify-center text-sm underline underline-offset-2 opacity-90 hover:opacity-100 cursor-pointer shrink-0 min-h-[44px] min-w-[44px] px-2"
        >
          Cerrar
        </button>
      )}
    </div>
  );
}
