export interface StepItem {
  id: string;
  label: string;
}

interface StepIndicatorProps {
  steps: StepItem[];
  currentStepId: string;
  className?: string;
}

export function StepIndicator({ steps, currentStepId, className = '' }: StepIndicatorProps) {
  const activeIdx = steps.findIndex((s) => s.id === currentStepId);

  return (
    <nav aria-label="Progreso de compra" className={className}>
      <ol className="flex flex-wrap items-center gap-2 sm:gap-3 text-sm">
        {steps.map((step, idx) => {
          const isCompleted = activeIdx > idx;
          const isCurrent = activeIdx === idx;
          return (
            <li key={step.id} className="inline-flex items-center gap-2">
              <span
                aria-current={isCurrent ? 'step' : undefined}
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono-tabular text-xs font-semibold border ${
                  isCurrent
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)] text-[var(--accent-gold-ink)]'
                    : isCompleted
                      ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[#8ee3b6]'
                      : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-muted)]'
                }`}
              >
                {idx + 1}
              </span>
              <span
                className={
                  isCurrent
                    ? 'font-semibold text-[var(--text-primary)]'
                    : isCompleted
                      ? 'text-[var(--text-secondary)]'
                      : 'text-[var(--text-muted)]'
                }
              >
                {step.label}
              </span>
              {idx < steps.length - 1 && (
                <span aria-hidden="true" className="hidden sm:inline-block h-px w-6 bg-[var(--border-subtle)]" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
