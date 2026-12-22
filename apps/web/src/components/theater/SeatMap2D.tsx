import { useMemo, useRef } from 'react';
import { formatCRC, type HallLayoutConfig, type SeatWithStatus } from '@palco/shared';

interface SeatMap2DProps {
  layout: HallLayoutConfig;
  seats: SeatWithStatus[];
  pendingSeatId: number | null;
  onSeatClick: (seat: SeatWithStatus) => void;
}

const STATUS_LABELS: Record<SeatWithStatus['status'], string> = {
  available: 'disponible',
  mine: 'seleccionado por ti',
  held: 'apartado temporalmente por otra persona',
  sold: 'ocupado',
  disabled: 'deshabilitado',
};

const TYPE_LABELS: Record<SeatWithStatus['seatType'], string> = {
  standard: 'Estándar',
  vip: 'VIP',
  accessible: 'Accesible',
};

function getSeatClasses(seat: SeatWithStatus): string {
  if (seat.status === 'mine') {
    return 'bg-[#1F8F5C] text-[#FAF8F4] border-[#5CE6A5] font-bold cursor-pointer';
  }
  if (seat.status === 'held') {
    return 'bg-[#3A3832] text-[#B9B3A8] border-[#77766F] border-dashed cursor-not-allowed opacity-85';
  }
  if (seat.status === 'sold' || seat.status === 'disabled') {
    return 'bg-[#7A1F27] text-[#F5C6CA] border-[#B53B46] cursor-not-allowed opacity-90';
  }
  if (seat.seatType === 'vip') {
    return 'bg-[#9C7A44] text-[#11110F] border-[#D8B67A] hover:bg-[#B48E51] font-semibold cursor-pointer';
  }
  if (seat.seatType === 'accessible') {
    return 'bg-[#1E6F7A] text-[#F2F6F7] border-[#52C7D6] hover:bg-[#278592] cursor-pointer';
  }
  return 'bg-[#2B5685] text-[#F2F6FA] border-[#64A3E8] hover:bg-[#386BA3] hover:border-[var(--paper)] cursor-pointer';
}

export function SeatMap2D({ layout, seats, pendingSeatId, onSeatClick }: SeatMap2DProps) {
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());

  const { rows, maxX, maxY } = useMemo(() => {
    const grouped = new Map<string, SeatWithStatus[]>();
    let mx = 0;
    let my = 0;
    for (const seat of seats) {
      if (seat.gridX > mx) mx = seat.gridX;
      if (seat.gridY > my) my = seat.gridY;
      const list = grouped.get(seat.rowLabel) ?? [];
      list.push(seat);
      grouped.set(seat.rowLabel, list);
    }
    return { rows: Array.from(grouped.entries()), maxX: mx, maxY: my };
  }, [seats]);

  // Walk past disabled/occupied seats along the pressed arrow direction so keyboard users never get trapped
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, seat: SeatWithStatus) => {
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowRight') dx = 1;
    else if (e.key === 'ArrowLeft') dx = -1;
    else if (e.key === 'ArrowDown') dy = 1;
    else if (e.key === 'ArrowUp') dy = -1;
    else return;

    e.preventDefault();
    let nx = seat.gridX + dx;
    let ny = seat.gridY + dy;

    while (nx >= 0 && nx <= maxX && ny >= 0 && ny <= maxY) {
      const candidate = buttonRefs.current.get(`${ny}:${nx}`);
      if (candidate && !candidate.disabled) {
        candidate.focus();
        return;
      }
      nx += dx;
      ny += dy;
    }
  };

  return (
    <div className="w-full overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)] p-5 sm:p-7">
      {/* Editorial cinema screen bar */}
      <div className="mx-auto mb-8 max-w-xl text-center">
        <div className="h-[3px] w-full bg-[var(--paper)]/85" />
        <div className="mx-auto mt-1 h-px w-3/4 bg-[var(--vermilion)]/75" />
        <p className="mt-2.5 font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-[var(--on-dark-muted)]">
          Pantalla · Proyección
        </p>
      </div>

      <div
        className="inline-flex min-w-full flex-col items-center gap-2"
        role="grid"
        aria-label="Mapa de campos de la sala"
      >
        {rows.map(([rowLabel, rowSeats]) => (
          <div key={rowLabel} role="row" className="flex items-center gap-1.5 sm:gap-2">
            <span
              role="rowheader"
              className="w-6 text-center font-mono-tabular text-[12px] font-semibold text-[var(--muted-paper)]"
            >
              {rowLabel}
            </span>

            {rowSeats.map((seat) => {
              const hasAisleAfter = layout.aisleAfterCols.includes(seat.colNumber);
              const disabled =
                seat.status === 'sold' ||
                seat.status === 'held' ||
                seat.status === 'disabled' ||
                pendingSeatId === seat.id;

              return (
                <div
                  key={seat.id}
                  role="gridcell"
                  className={hasAisleAfter ? 'mr-4 sm:mr-6' : ''}
                >
                  <button
                    ref={(el) => {
                      const key = `${seat.gridY}:${seat.gridX}`;
                      if (el) buttonRefs.current.set(key, el);
                      else buttonRefs.current.delete(key);
                    }}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSeatClick(seat)}
                    onKeyDown={(e) => handleKeyDown(e, seat)}
                    title={`${seat.code} · ${TYPE_LABELS[seat.seatType]} · ${formatCRC(seat.priceCrc)} (${STATUS_LABELS[seat.status]})`}
                    aria-label={`Campo ${seat.code}, ${TYPE_LABELS[seat.seatType]}, ${formatCRC(seat.priceCrc)}, ${STATUS_LABELS[seat.status]}`}
                    aria-pressed={seat.status === 'mine'}
                    className={`h-9 w-8 sm:h-10 sm:w-9 rounded-[var(--radius-sm)] border text-[11px] font-mono-tabular flex flex-col items-center justify-center transition-colors ${getSeatClasses(seat)}`}
                  >
                    <span>{seat.status === 'sold' ? '×' : seat.colNumber}</span>
                    {seat.status === 'held' ? (
                      <span className="text-[8px] leading-none opacity-95">HOLD</span>
                    ) : seat.status === 'sold' ? (
                      <span className="text-[8px] leading-none opacity-75">{seat.colNumber}</span>
                    ) : seat.seatType === 'vip' ? (
                      <span className="text-[8px] leading-none opacity-90">VIP</span>
                    ) : seat.seatType === 'accessible' ? (
                      <span className="text-[8px] leading-none opacity-95">ACC</span>
                    ) : null}
                  </button>
                </div>
              );
            })}

            <span
              aria-hidden="true"
              className="w-6 text-center font-mono-tabular text-[12px] font-semibold text-[var(--muted-paper)]"
            >
              {rowLabel}
            </span>
          </div>
        ))}
      </div>

      {/* Synchronized inline legend */}
      <div className="mt-7 pt-5 border-t border-[var(--on-dark-border)] flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12px] text-[var(--on-dark-secondary)]">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-[2px] bg-[#2B5685] border border-[#64A3E8]" aria-hidden="true" />
          Disponible
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-[2px] bg-[#9C7A44] border border-[#D8B67A]" aria-hidden="true" />
          VIP
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-[2px] bg-[#1E6F7A] border border-[#52C7D6]" aria-hidden="true" />
          Accesible
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-[2px] bg-[#1F8F5C] border border-[#5CE6A5]" aria-hidden="true" />
          Tu selección
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-[2px] bg-[#3A3832] border border-dashed border-[#77766F]" aria-hidden="true" />
          Apartado
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-[2px] bg-[#7A1F27] border border-[#B53B46]" aria-hidden="true" />
          Ocupado
        </span>
      </div>

      <p className="mt-3 text-center font-mono-tabular text-[11px] text-[var(--on-dark-muted)]">
        Usa las flechas del teclado y Enter o Espacio para seleccionar campos sin ratón.
      </p>
    </div>
  );
}
