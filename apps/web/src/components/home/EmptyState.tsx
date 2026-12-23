import { Button } from '../ui/Button.js';

export interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  tone?: 'dark' | 'light';
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  tone = 'dark',
}: EmptyStateProps) {
  const isLight = tone === 'light';

  return (
    <div
      className={`flex flex-col items-center justify-center gap-3.5 rounded-[var(--radius-md)] border py-14 px-6 text-center ${
        isLight
          ? 'border-[var(--on-light-border-strong)] bg-[#F2EEE6] text-[var(--carbon)]'
          : 'border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)]'
      }`}
    >
      <p
        className={`font-mono-tabular text-[11px] uppercase tracking-[0.16em] ${
          isLight ? 'text-[var(--vermilion-dark)]' : 'text-[var(--vermilion-on-dark)]'
        }`}
      >
        Sin resultados
      </p>
      <h3 className="font-display text-[24px] sm:text-[28px] leading-tight">{title}</h3>
      {description && (
        <p
          className={`max-w-md text-[15px] leading-relaxed ${
            isLight ? 'text-[var(--on-light-secondary)]' : 'text-[var(--on-dark-secondary)]'
          }`}
        >
          {description}
        </p>
      )}
      {(actionLabel || secondaryActionLabel) && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <Button variant={isLight ? 'dark' : 'primary'} onClick={onAction}>
              {actionLabel}
            </Button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <Button
              variant="secondary"
              onClick={onSecondaryAction}
              className={
                isLight
                  ? 'border-[var(--on-light-border-strong)] text-[var(--carbon)] hover:bg-[var(--on-light-surface)]'
                  : ''
              }
            >
              {secondaryActionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
