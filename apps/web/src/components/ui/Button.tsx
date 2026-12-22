import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--vermilion)] text-[#FAF8F4] font-bold border border-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] hover:border-[var(--vermilion-hover)]',
  secondary:
    'bg-transparent text-[var(--text-primary)] font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-2)] hover:border-[var(--text-primary)]',
  dark:
    'bg-[var(--carbon)] text-[var(--paper)] font-bold border border-[var(--carbon)] hover:bg-[#23231f] hover:border-[#23231f]',
  ghost:
    'bg-transparent text-[var(--text-primary)] font-medium border border-transparent hover:bg-[var(--surface-2)]',
  danger:
    'bg-[var(--status-error-bg)] text-[var(--status-error)] font-bold border border-[var(--status-error-border)] hover:opacity-90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3.5 text-[14px] rounded-[var(--radius-sm)]',
  md: 'min-h-[44px] px-5 text-[15px] rounded-[var(--radius-sm)]',
  lg: 'min-h-[48px] px-6 text-[15px] rounded-[var(--radius-sm)]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 tracking-[0.015em] transition-colors duration-200 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
        />
      )}
      {children}
    </button>
  );
}
