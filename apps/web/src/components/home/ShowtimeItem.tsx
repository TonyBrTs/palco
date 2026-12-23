import { formatCRC, type ShowtimeSummary } from '@palco/shared';
import { formatCompactCrTime } from '../catalog/timelineUtils.js';

interface ShowtimeItemProps {
  showtime: ShowtimeSummary;
  movieTitle: string;
  nowMs?: number;
  onSelectShowtime: (showtime: ShowtimeSummary) => void;
}

type AvailabilityLevel = 'available' | 'limited' | 'soldout' | 'started';

function getAvailability(
  showtime: ShowtimeSummary,
  nowMs: number
): {
  level: AvailabilityLevel;
  label: string;
  seatsText: string;
} {
  if (Date.parse(showtime.startsAt) <= nowMs) {
    return {
      level: 'started',
      label: 'Ya inició',
      seatsText: 'Venta cerrada',
    };
  }

  if (showtime.availableSeats <= 0) {
    return {
      level: 'soldout',
      label: 'Agotada',
      seatsText: '0 espacios libres',
    };
  }

  const ratio = showtime.totalSeats > 0 ? showtime.availableSeats / showtime.totalSeats : 1;
  const seatsText =
    showtime.availableSeats === 1
      ? '1 espacio libre'
      : `${showtime.availableSeats} espacios libres`;

  if (showtime.availableSeats <= 15 || ratio <= 0.2) {
    return {
      level: 'limited',
      label: 'Pocos espacios',
      seatsText,
    };
  }

  return {
    level: 'available',
    label: 'Disponible',
    seatsText,
  };
}

export function ShowtimeItem({
  showtime,
  movieTitle,
  nowMs = Date.now(),
  onSelectShowtime,
}: ShowtimeItemProps) {
  const time = formatCompactCrTime(showtime.startsAt);
  const availability = getAvailability(showtime, nowMs);
  const isStarted = availability.level === 'started';
  const isSoldOut = availability.level === 'soldout';
  const isUnavailable = isSoldOut || isStarted;
  const isLimited = availability.level === 'limited';
  const unavailableCta = isStarted ? 'Ya inició' : 'Agotada';

  const formatBadgeClass =
    showtime.format === 'IMAX'
      ? 'border-[var(--vermilion)] bg-[var(--vermilion)]/10 text-[var(--vermilion-dark)]'
      : 'border-[var(--on-light-border-strong)] bg-transparent text-[var(--on-light-secondary)]';

  return (
    <div
      className={`rounded-[var(--radius-sm)] border px-4 sm:px-5 py-4 ${
        isUnavailable
          ? 'border-[var(--on-light-border)] bg-[var(--on-light-surface)]/70 text-[var(--on-light-muted)]'
          : 'palco-lift border-[var(--on-light-border)] bg-[#F2EEE6] hover:border-[var(--carbon)]/50 text-[var(--on-light-primary)]'
      }`}
    >
      <div className="flex flex-col gap-3 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex items-baseline gap-1">
              <span
                className={`font-mono-tabular text-[22px] font-semibold leading-none tracking-[-0.02em] ${
                  isUnavailable ? 'line-through text-[var(--on-light-muted)]' : 'text-[var(--carbon)]'
                }`}
              >
                {time.main}
              </span>
              <span className="font-mono-tabular text-[11px] text-[var(--on-light-muted)]">
                {time.period}
              </span>
            </div>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-[var(--radius-sm)] font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.08em] border ${formatBadgeClass}`}
            >
              {showtime.format}
            </span>
          </div>

          <span className="font-mono-tabular text-[16px] font-semibold text-[var(--on-light-primary)]">
            {formatCRC(showtime.basePriceCrc)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] pt-2 border-t border-[var(--on-light-border)]">
          <span className="font-medium text-[var(--on-light-primary)]">{showtime.hallName}</span>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] font-mono-tabular ${
              isUnavailable
                ? 'text-[var(--on-light-muted)]'
                : isLimited
                  ? 'text-[var(--vermilion-dark)]'
                  : 'text-[#1F5C43]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                isUnavailable
                  ? 'bg-[var(--stone)]'
                  : isLimited
                    ? 'bg-[var(--vermilion)]'
                    : 'bg-[#1F5C43]'
              }`}
            />
            {isStarted ? availability.label : `${availability.label} · ${showtime.availableSeats}`}
          </span>
        </div>

        <button
          type="button"
          disabled={isUnavailable}
          aria-disabled={isUnavailable || undefined}
          aria-label={
            isStarted
              ? `${movieTitle} a las ${time.full}, función ya iniciada`
              : isSoldOut
                ? `${movieTitle} a las ${time.full}, función agotada`
                : `Escoger asiento para ${movieTitle} a las ${time.full} en ${showtime.format}`
          }
          onClick={() => onSelectShowtime(showtime)}
          className={`w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[var(--radius-sm)] text-[13px] font-bold uppercase tracking-[0.05em] transition-all active:scale-[0.985] ${
            isUnavailable
              ? 'border border-[var(--on-light-border)] bg-transparent text-[var(--on-light-muted)] cursor-not-allowed'
              : 'bg-[var(--carbon)] text-[var(--paper)] hover:bg-[var(--vermilion)] hover:text-white cursor-pointer'
          }`}
        >
          <span>{isUnavailable ? unavailableCta : 'Escoger asiento'}</span>
        </button>
      </div>

      <div className="hidden md:grid md:grid-cols-[140px_1fr_110px_180px_190px] items-center gap-4">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`font-mono-tabular text-[24px] font-semibold leading-none tracking-[-0.02em] ${
              isUnavailable ? 'line-through text-[var(--on-light-muted)]' : 'text-[var(--carbon)]'
            }`}
          >
            {time.main}
          </span>
          <span className="font-mono-tabular text-[12px] text-[var(--on-light-muted)]">
            {time.period}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[15px] font-medium text-[var(--on-light-primary)]">
            {showtime.hallName}
          </span>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-[var(--radius-sm)] font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.08em] border ${formatBadgeClass}`}
          >
            {showtime.format}
          </span>
        </div>

        <div className="font-mono-tabular text-[15px] font-semibold text-[var(--on-light-primary)]">
          {formatCRC(showtime.basePriceCrc)}
        </div>

        <div className="flex flex-col items-start justify-center gap-1">
          <span
            className={`inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] font-mono-tabular ${
              isUnavailable
                ? 'text-[var(--on-light-muted)]'
                : isLimited
                  ? 'text-[var(--vermilion-dark)]'
                  : 'text-[#1F5C43]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                isUnavailable
                  ? 'bg-[var(--stone)]'
                  : isLimited
                    ? 'bg-[var(--vermilion)]'
                    : 'bg-[#1F5C43]'
              }`}
            />
            {availability.label}
          </span>
          <span className="font-mono-tabular text-[12px] text-[var(--on-light-muted)]">
            {availability.seatsText}
          </span>
        </div>

        <div className="justify-self-end">
          <button
            type="button"
            disabled={isUnavailable}
            aria-disabled={isUnavailable || undefined}
            aria-label={
              isStarted
                ? `${movieTitle} a las ${time.full}, función ya iniciada`
                : isSoldOut
                  ? `${movieTitle} a las ${time.full}, función agotada`
                  : `Escoger asiento para ${movieTitle} a las ${time.full} en ${showtime.format}`
            }
            onClick={() => onSelectShowtime(showtime)}
            className={`inline-flex items-center justify-center min-h-[44px] px-4 rounded-[var(--radius-sm)] text-[13px] font-bold uppercase tracking-[0.05em] transition-all active:scale-[0.98] ${
              isUnavailable
                ? 'border border-[var(--on-light-border)] bg-transparent text-[var(--on-light-muted)] cursor-not-allowed'
                : 'bg-[var(--carbon)] text-[var(--paper)] hover:bg-[var(--vermilion)] hover:text-white cursor-pointer'
            }`}
          >
            <span>{isUnavailable ? unavailableCta : 'Escoger asiento'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
