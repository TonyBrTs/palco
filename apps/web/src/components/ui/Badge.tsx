import type { HTMLAttributes, ReactNode } from 'react';

export type BadgeVariant = 'neutral' | 'gold' | 'success' | 'danger' | 'info' | 'warning';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  mono?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-[var(--surface-2)] text-[var(--text-primary)] border-[var(--border-strong)]',
  gold: 'bg-[var(--accent-gold-muted)] text-[var(--accent-gold)] border-[var(--accent-gold-border)]',
  success: 'bg-[var(--status-ok-bg)] text-[#8ee3b6] border-[var(--status-ok-border)]',
  danger: 'bg-[var(--status-error-bg)] text-[#f6bec1] border-[var(--status-error-border)]',
  info: 'bg-[var(--status-info-bg)] text-[#9fc7f0] border-[var(--status-info-border)]',
  warning: 'bg-[var(--status-warning-bg)] text-[#f0cf8c] border-[var(--status-warning-border)]',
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
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-semibold leading-none ${
        mono ? 'font-mono-tabular' : ''
      } ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {children}
    </span>
  );
}
