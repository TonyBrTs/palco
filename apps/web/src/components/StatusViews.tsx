interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = 'Cargando información...' }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] py-16 px-6 text-center"
    >
      <div className="h-8 w-8 rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent-gold)] animate-spin" />
      <p className="text-sm text-[var(--text-secondary)]">{message}</p>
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
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] py-16 px-6 text-center">
      <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">{title}</h2>
      <p className="max-w-md text-sm text-[var(--text-secondary)]">{description}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="btn-secondary mt-2 text-sm">
          {actionLabel}
        </button>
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
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#5a2a2e] bg-[var(--status-error-bg)] py-14 px-6 text-center"
    >
      <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">{title}</h2>
      <p className="max-w-md text-sm text-[#f0b4b6]">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary mt-2 text-sm">
          {actionLabel}
        </button>
      )}
    </div>
  );
}
