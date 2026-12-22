import { formatCRC, type ShowtimeSummary } from '@palco/shared';
import { formatCompactCrTime } from '../catalog/timelineUtils.js';

interface ShowtimeItemProps {
  showtime: ShowtimeSummary;
  movieTitle: string;
  onSelectShowtime: (showtime: ShowtimeSummary) => void;
}

type AvailabilityLevel = 'available' | 'limited' | 'soldout';

function getAvailability(showtime: ShowtimeSummary): {
  level: AvailabilityLevel;
  label: string;
  seatsText: string;
} {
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
  onSelectShowtime,
}: ShowtimeItemProps) {
  const time = formatCompactCrTime(showtime.startsAt);
  const availability = getAvailability(showtime);
  const isSoldOut = availability.level === 'soldout';
  const isLimited = availability.level === 'limited';

  return (
    <div
      className={`grid grid-cols-1 md:grid-cols-[140px_1fr_110px_180px_190px] items-start md:items-center gap-3 md:gap-4 px-4 sm:px-5 py-4 rounded-[var(--radius-sm)] border transition-colors ${
        isSoldOut
          ? 'border-[var(--on-light-border)] bg-[var(--on-light-surface)]/70 text-[var(--on-light-muted)]'
          : 'border-[var(--on-light-border)] bg-[#F2EEE6] hover:border-[var(--carbon)]/45 text-[var(--on-light-primary)]'
      }`}
    >
      {/* Local Costa Rica time */}
      <div className="flex items-baseline gap-1.5">
        <span
          className={`font-mono-tabular text-[22px] sm:text-[24px] font-semibold leading-none tracking-[-0.02em] ${
            isSoldOut ? 'line-through text-[var(--on-light-muted)]' : 'text-[var(--carbon)]'
          }`}
        >
          {time.main}
        </span>
        <span className="font-mono-tabular text-[12px] text-[var(--on-light-muted)]">
          {time.period}
        </span>
      </div>

      {/* Auditorium + Format */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[15px] font-medium text-[var(--on-light-primary)]">
          {showtime.hallName}
        </span>
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-[var(--radius-sm)] font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.08em] border ${
            showtime.format === 'IMAX'
              ? 'border-[var(--vermilion)] bg-[var(--vermilion)]/10 text-[var(--vermilion-dark)]'
              : 'border-[var(--on-light-border-strong)] bg-transparent text-[var(--on-light-secondary)]'
          }`}
        >
          {showtime.format}
        </span>
      </div>

      {/* Price in CRC */}
      <div className="font-mono-tabular text-[15px] font-semibold text-[var(--on-light-primary)]">
        {formatCRC(showtime.basePriceCrc)}
      </div>

      {/* Availability status + free seats count (text + visual cue, never color alone) */}
      <div className="flex flex-row md:flex-col items-center md:items-start justify-between md:justify-center gap-1">
        <span
          className={`inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] font-mono-tabular ${
            isSoldOut
              ? 'text-[var(--on-light-muted)]'
              : isLimited
                ? 'text-[var(--vermilion-dark)]'
                : 'text-[#1F5C43]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              isSoldOut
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

      {/* Direct action to 3D seat selection */}
      <div className="w-full md:w-auto md:justify-self-end">
        <button
          type="button"
          disabled={isSoldOut}
          aria-disabled={isSoldOut || undefined}
          aria-label={
            isSoldOut
              ? `${movieTitle} a las ${time.full}, función agotada`
              : `Escoger asiento para ${movieTitle} a las ${time.full} en ${showtime.format}`
          }
          onClick={() => onSelectShowtime(showtime)}
          className={`w-full md:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[var(--radius-sm)] text-[13px] font-bold uppercase tracking-[0.05em] transition-colors ${
            isSoldOut
              ? 'border border-[var(--on-light-border)] bg-transparent text-[var(--on-light-muted)] cursor-not-allowed'
              : 'bg-[var(--carbon)] text-[var(--paper)] hover:bg-[var(--vermilion)] hover:text-[#FAF8F4] cursor-pointer'
          }`}
        >
          <span>{isSoldOut ? 'Agotada' : 'Escoger asiento'}</span>
          {!isSoldOut && <span aria-hidden="true">→</span>}
        </button>
      </div>
    </div>
  );
}
