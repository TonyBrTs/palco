import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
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
    'bg-[var(--accent-gold)] text-[var(--accent-gold-ink)] font-semibold border border-transparent hover:bg-[var(--accent-gold-hover)]',
  secondary:
    'bg-[var(--surface-2)] text-[var(--text-primary)] font-medium border border-[var(--border-strong)] hover:border-[var(--accent-gold-border)] hover:bg-[var(--surface-3)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] font-medium border border-transparent hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]',
  danger:
    'bg-[var(--status-error-bg)] text-[#f6c4c7] font-medium border border-[var(--status-error-border)] hover:bg-[#3a1a1e]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3.5 text-sm rounded-[var(--radius-sm)]',
  md: 'min-h-[44px] px-4.5 text-[15px] rounded-[var(--radius-md)]',
  lg: 'min-h-[48px] px-6 text-base rounded-[var(--radius-md)]',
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
      className={`inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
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
