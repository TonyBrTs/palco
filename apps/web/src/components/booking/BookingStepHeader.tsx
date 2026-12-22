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
  const isUrgent = Boolean(expiresAt && remainingSeconds <= 60);

  if (compact) {
    return (
      <div className="w-full bg-[var(--carbon)]/95 border-b border-[var(--on-dark-border)] px-3.5 sm:px-6 py-2">
        <div className="mx-auto max-w-[1440px] flex flex-wrap items-center justify-between gap-3">
          <ol
            aria-label="Pasos de compra"
            className="flex items-center gap-1 sm:gap-2 overflow-x-auto py-0.5"
          >
            {BOOKING_STEPS.map((step, idx) => {
              const isCurrent = step.id === currentStep;
              const isDone = step.id < currentStep;
              const canClick = Boolean(onStepClick && step.id <= maxReachableStep && step.id !== currentStep);

              return (
                <li key={step.id} className="inline-flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!canClick}
                    onClick={() => canClick && onStepClick?.(step.id)}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-sm)] font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.06em] transition-colors ${
                      isCurrent
                        ? 'bg-[var(--vermilion)] text-[#FAF8F4] font-semibold'
                        : isDone
                          ? 'text-[var(--paper)] hover:text-[var(--vermilion)] cursor-pointer'
                          : 'text-[var(--on-dark-muted)] cursor-default'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isCurrent
                          ? 'bg-[#FAF8F4]'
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
                      className={`hidden sm:inline-block h-[2px] w-4 ${
                        isDone ? 'bg-[var(--vermilion)]' : 'bg-[var(--on-dark-border)]'
                      }`}
                    />
                  )}
                </li>
              );
            })}
          </ol>

          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 shrink-0 font-mono-tabular text-[12px]"
          >
            <span className="hidden md:inline text-[var(--on-dark-muted)] text-[11px]">
              Tiempo restante:
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                isUrgent ? 'text-[#FF8A75]' : 'text-[var(--paper)]'
              }`}
            >
              <svg
                width="14"
                height="14"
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
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Progreso de compra de entradas"
      className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] px-5 sm:px-8 py-6 space-y-6"
    >
      {/* Top Row: Title + Countdown Timer (matching reference layout in PALCO The Cinema Edit) */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-[26px] sm:text-[32px] leading-none tracking-[-0.02em] text-[var(--paper)] uppercase">
            Compra de entradas
          </h1>
          <p className="text-[14px] text-[var(--on-dark-secondary)]">
            Confirma el proceso para adquirir tus entradas en PALCO ·{' '}
            <span className="text-[var(--paper)] font-medium">{movieTitle}</span>{' '}
            <span className="font-mono-tabular text-[12px] text-[var(--on-dark-muted)]">
              ({format} · {hallName} · {dateTimeLabel})
            </span>
          </p>
        </div>

        <div
          role="status"
          aria-live="polite"
          className="sm:text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-1 border-t sm:border-t-0 border-[var(--on-dark-border)] pt-3 sm:pt-0"
        >
          <span className="text-[12px] text-[var(--on-dark-muted)]">Tiempo restante:</span>
          <span
            className={`inline-flex items-center gap-2 font-mono-tabular text-[22px] sm:text-[26px] font-semibold leading-none tracking-[0.04em] ${
              isUrgent ? 'text-[#FF8A75]' : 'text-[var(--paper)]'
            }`}
          >
            <svg
              width="22"
              height="22"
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
        </div>
      </div>

      {/* Bottom Row: Connected 5-step horizontal tracker */}
      <nav aria-label="Pasos del proceso de compra" className="overflow-x-auto pb-1">
        <ol className="relative grid grid-cols-5 min-w-[640px]">
          {/* Base connecting line */}
          <div
            aria-hidden="true"
            className="absolute top-[7px] left-[10%] right-[10%] h-[2px] bg-[var(--on-dark-border-strong)]"
          />
          {/* Completed Vermilion progress segment */}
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
                  className={`group flex flex-col items-center gap-2.5 ${
                    isReachable ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full border-2 transition-colors ${
                      isCurrent
                        ? 'border-[var(--vermilion)] bg-[var(--vermilion)] ring-4 ring-[var(--vermilion)]/25'
                        : isCompleted
                          ? 'border-[var(--vermilion)] bg-[var(--vermilion)]'
                          : 'border-[var(--on-dark-border-strong)] bg-[var(--carbon)]'
                    }`}
                  />
                  <span
                    className={`font-mono-tabular text-[11px] sm:text-[12px] tracking-[0.06em] uppercase transition-colors ${
                      isCurrent
                        ? 'text-[var(--vermilion)] font-semibold'
                        : isCompleted
                          ? 'text-[var(--paper)] group-hover:text-[var(--vermilion)]'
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
