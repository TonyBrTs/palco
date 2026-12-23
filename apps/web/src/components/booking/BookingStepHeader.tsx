import { useEffect, useRef, useState } from 'react';
import { HOLD_TTL_SECONDS } from '@palco/shared';
import { BOOKING_STEPS, type BookingStep } from './bookingTypes.js';

interface BookingStepHeaderProps {
  currentStep: BookingStep;
  maxReachableStep: BookingStep;
  expiresAt: string | null;
  clockOffsetMs: number;
  movieTitle: string;
  hallName: string;
  format: string;
  dateTimeLabel: string;
  compact?: boolean;
  onStepClick?: (step: BookingStep) => void;
  onExpired?: () => void;
}

export function BookingStepHeader({
  currentStep,
  maxReachableStep,
  expiresAt,
  clockOffsetMs,
  movieTitle,
  hallName,
  format,
  dateTimeLabel,
  compact = false,
  onStepClick,
  onExpired,
}: BookingStepHeaderProps) {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(HOLD_TTL_SECONDS);
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;

  const isTimerActive = Boolean(expiresAt);
  const holdMinutes = Math.round(HOLD_TTL_SECONDS / 60);

  useEffect(() => {
    if (!expiresAt) {
      setRemainingSeconds(HOLD_TTL_SECONDS);
      return;
    }

    const expiryMs = Date.parse(expiresAt);
    let fired = false;

    const tick = () => {
      const serverNowMs = Date.now() + clockOffsetMs;
      const diffSec = Math.max(0, Math.ceil((expiryMs - serverNowMs) / 1000));
      setRemainingSeconds(diffSec);
      if (diffSec === 0 && !fired) {
        fired = true;
        onExpiredRef.current?.();
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt, clockOffsetMs]);

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const formattedTime = `${String(mins).padStart(2, '0')} : ${String(secs).padStart(2, '0')}`;
  const isUrgent = isTimerActive && remainingSeconds <= 60;
  const activeStepMeta = BOOKING_STEPS.find((s) => s.id === currentStep) ?? BOOKING_STEPS[0];
  const progressPercent = ((currentStep - 1) / (BOOKING_STEPS.length - 1)) * 100;

  if (compact) {
    return (
      <div className="w-full bg-[var(--carbon)]/95 border-b border-[var(--on-dark-border)] px-3 sm:px-6 py-2">
        <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex sm:hidden items-center gap-2 min-w-0">
            <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--vermilion)] text-white font-mono-tabular text-[10px] font-semibold shrink-0">
              {activeStepMeta.code}/05
            </span>
            <span className="font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--paper)] truncate">
              {activeStepMeta.label}
            </span>
          </div>

          <ol
            aria-label="Pasos de compra"
            className="hidden sm:flex items-center gap-1.5 overflow-x-auto py-0.5"
          >
            {BOOKING_STEPS.map((step, idx) => {
              const isCurrent = step.id === currentStep;
              const isDone = step.id < currentStep;
              const canClick = Boolean(
                onStepClick && step.id <= maxReachableStep && step.id !== currentStep
              );

              return (
                <li key={step.id} className="inline-flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!canClick}
                    onClick={() => canClick && onStepClick?.(step.id)}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-[var(--radius-sm)] font-mono-tabular text-[11px] tracking-[0.06em] transition-all duration-200 ${
                      isCurrent
                        ? 'bg-[var(--vermilion)] text-white font-semibold'
                        : isDone
                          ? 'text-[var(--paper)] hover:text-[var(--vermilion-on-dark)] cursor-pointer'
                          : 'text-[var(--on-dark-muted)] cursor-default'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full transition-colors ${
                        isCurrent
                          ? 'bg-white'
                          : isDone
                            ? 'bg-[var(--vermilion)]'
                            : 'bg-[var(--on-dark-border-strong)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {step.code}. {step.label}
                    </span>
                  </button>
                  {idx < BOOKING_STEPS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`hidden md:inline-block h-[2px] w-4 transition-colors ${
                        isDone ? 'bg-[var(--vermilion)]' : 'bg-[var(--on-dark-border)]'
                      }`}
                    />
                  )}
                </li>
              );
            })}
          </ol>

          {/* Compact timer readout: starts counting once first seat is held */}
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 shrink-0 font-mono-tabular text-[11px] sm:text-[12px]"
          >
            {isTimerActive ? (
              <span
                className={`palco-pop inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border font-semibold ${
                  isUrgent
                    ? 'border-[var(--vermilion)] bg-[var(--vermilion)]/20 text-[#FF9B87]'
                    : 'border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    isUrgent ? 'bg-[var(--vermilion)]' : 'bg-[#3BE092]'
                  }`}
                />
                <span className="hidden lg:inline text-[var(--on-dark-muted)] font-normal">
                  Apartado:
                </span>
                <span>{formattedTime}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)]/60 text-[var(--on-dark-muted)]">
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                <span>{holdMinutes} min al elegir</span>
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Progreso de compra de entradas"
      className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] px-4 sm:px-8 py-5 sm:py-6 space-y-5 sm:space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <h1 className="font-display text-[24px] sm:text-[32px] leading-none tracking-[-0.02em] text-[var(--paper)] uppercase">
            Compra de entradas
          </h1>
          <p className="text-[13px] sm:text-[14px] text-[var(--on-dark-secondary)] leading-relaxed">
            <span className="text-[var(--paper)] font-medium">{movieTitle}</span>{' '}
            <span className="font-mono-tabular text-[12px] text-[var(--on-dark-muted)]">
              · {format} · {hallName} · {dateTimeLabel}
            </span>
          </p>
        </div>

        <div
          role="status"
          aria-live="polite"
          className="shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-1.5 border-t sm:border-t-0 border-[var(--on-dark-border)] pt-3 sm:pt-0"
        >
          {isTimerActive ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--on-dark-muted)]">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    isUrgent ? 'bg-[var(--vermilion)]' : 'bg-[#3BE092]'
                  }`}
                />
                Tiempo de apartado
              </span>
              <span
                className={`palco-pop inline-flex items-center gap-2 font-mono-tabular text-[22px] sm:text-[26px] font-semibold leading-none tracking-[0.04em] ${
                  isUrgent ? 'text-[#FF8A75]' : 'text-[var(--paper)]'
                }`}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  className="text-[var(--vermilion)]"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                {formattedTime}
              </span>
            </>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)]/75 px-3 py-2 text-[12px] text-[var(--on-dark-secondary)]">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-[var(--vermilion)] shrink-0"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              <span>
                Reloj de <strong className="font-mono-tabular text-[var(--paper)]">{holdMinutes}:00</strong> al elegir asientos
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="sm:hidden space-y-3">
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-mono-tabular uppercase tracking-[0.08em] text-[var(--vermilion-on-dark)] font-semibold">
            Paso {activeStepMeta.code} de 05 · {activeStepMeta.label}
          </span>
          <span className="font-mono-tabular text-[11px] text-[var(--on-dark-muted)]">
            {Math.round(progressPercent)}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[var(--carbon)] overflow-hidden">
          <div
            className="h-full bg-[var(--vermilion)] transition-all duration-300"
            style={{ width: `${Math.max(12, progressPercent)}%` }}
          />
        </div>
        <ol aria-label="Pasos del proceso de compra" className="grid grid-cols-5 gap-1.5">
          {BOOKING_STEPS.map((step) => {
            const isCurrent = step.id === currentStep;
            const isCompleted = step.id < currentStep;
            const isReachable = step.id <= maxReachableStep && step.id !== currentStep;
            return (
              <li key={step.id}>
                <button
                  type="button"
                  disabled={!isReachable}
                  onClick={() => isReachable && onStepClick?.(step.id)}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={`Paso ${step.code}: ${step.label}`}
                  className={`w-full min-h-[44px] rounded-[var(--radius-sm)] border font-mono-tabular text-[11px] font-semibold transition-colors ${
                    isCurrent
                      ? 'border-[var(--vermilion)] bg-[var(--vermilion)] text-white'
                      : isCompleted
                        ? 'border-[var(--vermilion)]/60 bg-[var(--carbon)] text-[var(--paper)] cursor-pointer'
                        : 'border-[var(--on-dark-border)] bg-[var(--carbon)]/50 text-[var(--on-dark-muted)] cursor-default'
                  }`}
                >
                  {step.code}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <nav aria-label="Pasos del proceso de compra" className="hidden sm:block">
        <ol className="relative grid grid-cols-5">
          <div
            aria-hidden="true"
            className="absolute top-[7px] left-[10%] right-[10%] h-[2px] bg-[var(--on-dark-border-strong)]"
          />
          <div
            aria-hidden="true"
            className="absolute top-[7px] left-[10%] h-[2px] bg-[var(--vermilion)] transition-all duration-300"
            style={{ width: `${((currentStep - 1) / (BOOKING_STEPS.length - 1)) * 80}%` }}
          />

          {BOOKING_STEPS.map((step) => {
            const isCurrent = step.id === currentStep;
            const isCompleted = step.id < currentStep;
            const isReachable = step.id <= maxReachableStep && step.id !== currentStep;

            return (
              <li key={step.id} className="relative z-10 flex flex-col items-center text-center px-1">
                <button
                  type="button"
                  disabled={!isReachable}
                  onClick={() => isReachable && onStepClick?.(step.id)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`group flex flex-col items-center gap-2.5 min-h-[44px] ${
                    isReachable ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full border-2 transition-all duration-200 ${
                      isCurrent
                        ? 'border-[var(--vermilion)] bg-[var(--vermilion)] ring-4 ring-[var(--vermilion)]/25 scale-110'
                        : isCompleted
                          ? 'border-[var(--vermilion)] bg-[var(--vermilion)] group-hover:scale-110'
                          : 'border-[var(--on-dark-border-strong)] bg-[var(--carbon)]'
                    }`}
                  />
                  <span
                    className={`font-mono-tabular text-[11px] md:text-[12px] tracking-[0.06em] uppercase transition-colors ${
                      isCurrent
                        ? 'text-[var(--vermilion-on-dark)] font-semibold'
                        : isCompleted
                          ? 'text-[var(--paper)] group-hover:text-[var(--vermilion-on-dark)]'
                          : 'text-[var(--on-dark-muted)]'
                    }`}
                  >
                    {step.code}. {step.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </section>
  );
}
