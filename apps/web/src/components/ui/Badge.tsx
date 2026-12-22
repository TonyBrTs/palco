import type { HTMLAttributes, ReactNode } from 'react';

export type BadgeVariant = 'neutral' | 'gold' | 'success' | 'danger' | 'info' | 'warning';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  mono?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-[var(--surface-2)] text-[var(--text-primary)] border-[var(--border-strong)]',
  gold: 'bg-[var(--marquesina)] text-[var(--tinta)] border-[var(--tinta)]',
  success: 'bg-[var(--status-ok-bg)] text-[var(--status-ok)] border-[var(--status-ok-border)]',
  danger: 'bg-[var(--status-error-bg)] text-[var(--status-error)] border-[var(--status-error-border)]',
  info: 'bg-[var(--status-info-bg)] text-[var(--status-info)] border-[var(--status-info-border)]',
  warning: 'bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning-border)]',
};

export function Badge({
  variant = 'neutral',
  mono = false,
  className = '',
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 text-[14px] font-bold leading-tight ${
        mono ? 'font-tabular' : ''
      } ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {children}
    </span>
  );
}
