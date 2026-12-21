import { Button } from './ui/Button.js';

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = 'Cargando información...' }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3.5 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-1)] py-16 px-6 text-center"
    >
      <div
        aria-hidden="true"
        className="h-8 w-8 rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent-gold)] animate-spin"
      />
      <p className="text-[15px] text-[var(--text-secondary)]">{message}</p>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-1)] py-16 px-6 text-center">
      <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">{title}</h2>
      <p className="max-w-md text-[15px] leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button variant="secondary" onClick={onAction} className="mt-2">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  actionLabel?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'No pudimos cargar esta vista',
  message,
  actionLabel = 'Reintentar',
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-lg)] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] py-14 px-6 text-center"
    >
      <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">{title}</h2>
      <p className="max-w-md text-[15px] leading-relaxed text-[#f6c4c7]">{message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry} className="mt-2">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
