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
    return 'bg-[var(--seat-mine)] text-[var(--accent-gold-ink)] border-[#f5c879] font-bold shadow-sm';
  }
  if (seat.status === 'held') {
    return 'bg-[var(--seat-held)]/65 text-[#e6d5b2] border-[#9d8255] border-dashed cursor-not-allowed opacity-90';
  }
  if (seat.status === 'sold' || seat.status === 'disabled') {
    return 'bg-[var(--seat-sold)] text-[#f2b8bc] border-[#9e353d] cursor-not-allowed opacity-90';
  }
  if (seat.seatType === 'vip') {
    return 'bg-[var(--seat-vip)] text-[#f6f0fc] border-[#9a72cc] hover:bg-[#6d4594] cursor-pointer';
  }
  if (seat.seatType === 'accessible') {
    return 'bg-[var(--seat-accessible)] text-[#f0f7ff] border-[#5ba3e0] hover:bg-[#4995d6] cursor-pointer';
  }
  return 'bg-[var(--seat-standard)] text-[var(--text-primary)] border-[#566075] hover:bg-[#4d5669] cursor-pointer';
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
    <div className="w-full overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[#111115] p-4 sm:p-6">
      <div className="mx-auto mb-7 max-w-xl text-center">
        <div className="h-2.5 w-full rounded-b-full bg-gradient-to-r from-[#5a4a33] via-[#f0dec0] to-[#5a4a33] opacity-90" />
        <p className="mt-2 text-[11px] font-mono-tabular uppercase tracking-[0.22em] text-[var(--text-secondary)]">
          Pantalla
        </p>
      </div>

      <div className="inline-flex min-w-full flex-col items-center gap-2" role="grid" aria-label="Mapa de campos de la sala">
        {rows.map(([rowLabel, rowSeats]) => (
          <div key={rowLabel} role="row" className="flex items-center gap-1.5 sm:gap-2">
            <span
              role="rowheader"
              className="w-6 text-center font-mono-tabular text-xs font-semibold text-[var(--accent-gold)]"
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
                    className={`h-9 w-8 sm:h-10 sm:w-9 rounded-t-lg rounded-b-sm border text-[11px] font-mono-tabular flex flex-col items-center justify-center transition-colors ${getSeatClasses(seat)}`}
                  >
                    <span>{seat.status === 'sold' ? '×' : seat.colNumber}</span>
                    {seat.status === 'held' ? (
                      <span className="text-[8px] leading-none opacity-95">HOLD</span>
                    ) : seat.status === 'sold' ? (
                      <span className="text-[8px] leading-none opacity-80">{seat.colNumber}</span>
                    ) : seat.seatType === 'vip' ? (
                      <span className="text-[8px] leading-none opacity-85">VIP</span>
                    ) : seat.seatType === 'accessible' ? (
                      <span className="text-[8px] leading-none opacity-95">ACC</span>
                    ) : null}
                  </button>
                </div>
              );
            })}

            <span
              aria-hidden="true"
              className="w-6 text-center font-mono-tabular text-xs font-semibold text-[var(--accent-gold)]"
            >
              {rowLabel}
            </span>
          </div>
        ))}
      </div>

      <p className="mt-5 text-center text-xs text-[var(--text-secondary)]">
        Usa las flechas del teclado y Enter o Espacio para seleccionar campos sin ratón.
      </p>
    </div>
  );
}
