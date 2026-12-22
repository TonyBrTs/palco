export { EmptyState, type EmptyStateProps } from './home/EmptyState.js';
export { ErrorState, type ErrorStateProps } from './home/ErrorState.js';

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = 'Cargando información...' }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3.5 rounded-[var(--radius-md)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] py-16 px-6 text-center"
    >
      <div
        aria-hidden="true"
        className="h-8 w-8 rounded-full border-2 border-[var(--on-dark-border)] border-t-[var(--vermilion)] animate-spin"
      />
      <p className="text-[15px] text-[var(--on-dark-secondary)]">{message}</p>
    </div>
  );
}
