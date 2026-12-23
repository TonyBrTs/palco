import { Button } from '../ui/Button.js';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  actionLabel?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'No pudimos cargar la cartelera',
  message,
  actionLabel = 'Reintentar',
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3.5 rounded-[var(--radius-md)] border border-[var(--vermilion)]/55 bg-[var(--elevated)] py-14 px-6 text-center text-[var(--paper)]"
    >
      <p className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--vermilion-on-dark)]">
        Error de conexión
      </p>
      <h2 className="font-display text-[24px] sm:text-[28px] leading-tight text-[var(--paper)]">
        {title}
      </h2>
      {message && (
        <p className="max-w-md text-[15px] leading-relaxed text-[var(--on-dark-secondary)]">
          {message}
        </p>
      )}
      {onRetry && (
        <Button variant="primary" onClick={onRetry} className="mt-2 uppercase tracking-[0.05em] text-[13px]">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
