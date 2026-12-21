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
    return 'bg-[var(--seat-held)]/65 text-[#d9caa9] border-[#8c734b] cursor-not-allowed opacity-85';
  }
  if (seat.status === 'sold' || seat.status === 'disabled') {
    return 'bg-[var(--seat-sold)] text-[#525460] border-[#282932] cursor-not-allowed';
  }
  if (seat.seatType === 'vip') {
    return 'bg-[var(--seat-vip)] text-[#f9eef0] border-[#9e3f54] hover:bg-[#96394e] cursor-pointer';
  }
  if (seat.seatType === 'accessible') {
    return 'bg-[var(--seat-accessible)] text-[#f0f7ff] border-[#5ba3e0] hover:bg-[#4995d6] cursor-pointer';
  }
  return 'bg-[var(--seat-standard)] text-[var(--text-primary)] border-[#50596c] hover:bg-[#4d5669] cursor-pointer';
}

export function SeatMap2D({ layout, seats, pendingSeatId, onSeatClick }: SeatMap2DProps) {
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());

  const rows = useMemo(() => {
    const grouped = new Map<string, SeatWithStatus[]>();
    for (const seat of seats) {
      const list = grouped.get(seat.rowLabel) ?? [];
      list.push(seat);
      grouped.set(seat.rowLabel, list);
    }
    return Array.from(grouped.entries());
  }, [seats]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, seat: SeatWithStatus) => {
    let targetX = seat.gridX;
    let targetY = seat.gridY;
    if (e.key === 'ArrowRight') targetX += 1;
    else if (e.key === 'ArrowLeft') targetX -= 1;
    else if (e.key === 'ArrowDown') targetY += 1;
    else if (e.key === 'ArrowUp') targetY -= 1;
    else return;

    const next = buttonRefs.current.get(`${targetY}:${targetX}`);
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  return (
    <div className="w-full overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[#111115] p-4 sm:p-6">
      {/* Screen bar */}
      <div className="mx-auto mb-7 max-w-xl text-center">
        <div className="h-2.5 w-full rounded-b-full bg-gradient-to-r from-[#5a4a33] via-[#f0dec0] to-[#5a4a33] opacity-90" />
        <p className="mt-2 text-[11px] font-mono-tabular uppercase tracking-[0.22em] text-[var(--text-secondary)]">
          Pantalla
        </p>
      </div>

      {/* Overhead seating grid */}
      <div className="inline-flex min-w-full flex-col items-center gap-2" role="grid" aria-label="Mapa de campos de la sala">
        {rows.map(([rowLabel, rowSeats]) => (
          <div key={rowLabel} role="row" className="flex items-center gap-1.5 sm:gap-2">
            <span className="w-6 text-center font-mono-tabular text-xs font-semibold text-[var(--accent-gold)]">
              {rowLabel}
            </span>

            <div className="flex items-center gap-1 sm:gap-1.5">
              {rowSeats.map((seat) => {
                const hasAisleAfter = layout.aisleAfterCols.includes(seat.colNumber);
                const disabled =
                  seat.status === 'sold' ||
                  seat.status === 'held' ||
                  seat.status === 'disabled' ||
                  pendingSeatId === seat.id;

                return (
                  <div key={seat.id} className={hasAisleAfter ? 'mr-4 sm:mr-6' : ''}>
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
                      <span>{seat.colNumber}</span>
                      {seat.seatType === 'vip' && (
                        <span className="text-[8px] leading-none opacity-85">VIP</span>
                      )}
                      {seat.seatType === 'accessible' && (
                        <span className="text-[8px] leading-none opacity-95">ACC</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <span className="w-6 text-center font-mono-tabular text-xs font-semibold text-[var(--accent-gold)]">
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
