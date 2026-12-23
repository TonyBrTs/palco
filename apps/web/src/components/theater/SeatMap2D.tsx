import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCRC, type HallLayoutConfig, type SeatWithStatus } from '@palco/shared';

interface SeatMap2DProps {
  layout: HallLayoutConfig;
  seats: SeatWithStatus[];
  colsCount?: number;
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
  accessible: 'Silla de Ruedas',
};

const ZOOM_STEPS = [0.7, 0.85, 1.0, 1.15, 1.3];

function getSeatClasses(seat: SeatWithStatus, isCompanion: boolean): string {
  if (seat.status === 'mine') {
    return 'bg-[#167449] text-white border-[#5CE6A5] font-bold shadow-[0_0_0_1px_rgba(92,230,165,0.35)] cursor-pointer';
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
    return 'bg-[#156BA6] text-white border-[#66B8F2] hover:bg-[#1B7BBF] cursor-pointer';
  }
  if (isCompanion) {
    return 'bg-[#1E66A8] text-white border-[#78C4FA] hover:bg-[#2576BF] cursor-pointer';
  }
  return 'bg-[#6E6D68] text-white border-[#989690] hover:bg-[#82817B] hover:border-[var(--paper)] cursor-pointer';
}

export function SeatMap2D({
  layout,
  seats,
  colsCount,
  pendingSeatId,
  onSeatClick,
}: SeatMap2DProps) {
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const scrollerRef = useRef<HTMLDivElement>(null);

  const companionSet = useMemo(
    () => new Set(layout.companionSeatCodes ?? []),
    [layout.companionSeatCodes]
  );

  const crossAisleSet = useMemo(
    () => new Set(layout.crossAisleAfterRows ?? []),
    [layout.crossAisleAfterRows]
  );

  const { rows, totalCols, maxX, maxY, hasVip, hasCompanion, hasAccessible } = useMemo(() => {
    const grouped = new Map<number, { label: string; byX: Map<number, SeatWithStatus> }>();
    let mx = 0;
    let my = 0;
    let vip = false;
    let comp = false;
    let acc = false;

    for (const seat of seats) {
      if (seat.gridX > mx) mx = seat.gridX;
      if (seat.gridY > my) my = seat.gridY;
      if (seat.seatType === 'vip') vip = true;
      if (seat.seatType === 'accessible') acc = true;
      if (companionSet.has(seat.code)) comp = true;

      let entry = grouped.get(seat.gridY);
      if (!entry) {
        entry = { label: seat.rowLabel, byX: new Map<number, SeatWithStatus>() };
        grouped.set(seat.gridY, entry);
      }
      entry.byX.set(seat.gridX, seat);
    }

    const sortedRows = Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([rowIndex, val]) => ({ rowIndex, label: val.label, byX: val.byX }));

    const resolvedCols = Math.max(colsCount ?? 0, mx + 1);
    return {
      rows: sortedRows,
      totalCols: resolvedCols,
      maxX: resolvedCols - 1,
      maxY: my,
      hasVip: vip,
      hasCompanion: comp,
      hasAccessible: acc,
    };
  }, [seats, colsCount, companionSet]);

  const isWideHall = totalCols > 14;
  const colIndices = useMemo(() => Array.from({ length: totalCols }, (_, i) => i), [totalCols]);

  // Default to a compact mobile zoom so standard halls fit cleanly and XL halls feel balanced
  const [zoomIdx, setZoomIdx] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      return isWideHall ? 1 : 1; // 0.85 on mobile
    }
    return 2; // 1.0 on desktop/tablet
  });
  const [isOverflowingX, setIsOverflowingX] = useState(false);

  const zoom = ZOOM_STEPS[zoomIdx] ?? 1;

  // Base seat sizing tuned for crisp touch targets on mobile and spacious grid on desktop
  const baseW = isWideHall ? 32 : 36;
  const baseH = isWideHall ? 34 : 38;
  const seatW = Math.round(baseW * zoom);
  const seatH = Math.round(baseH * zoom);
  const seatGapPx = Math.max(3, Math.round((isWideHall ? 4 : 6) * zoom));
  const seatFontPx = Math.max(10, Math.round((isWideHall ? 11 : 12) * zoom));
  const aislePx = Math.round((isWideHall ? 12 : 18) * zoom);

  // Center the seat map horizontally on mount and detect horizontal overflow for scroll hint
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    const syncScrollMetrics = (shouldCenter: boolean) => {
      const overflow = scroller.scrollWidth > scroller.clientWidth + 6;
      setIsOverflowingX(overflow);
      if (shouldCenter && overflow) {
        scroller.scrollLeft = Math.round((scroller.scrollWidth - scroller.clientWidth) / 2);
      }
    };

    const rafId = window.requestAnimationFrame(() => syncScrollMetrics(true));
    const onResize = () => syncScrollMetrics(false);
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [totalCols, zoom]);

  const handleResetCenter = () => {
    const defaultIdx = typeof window !== 'undefined' && window.innerWidth < 640 ? 1 : 2;
    setZoomIdx(defaultIdx);
    window.requestAnimationFrame(() => {
      const scroller = scrollerRef.current;
      if (scroller && scroller.scrollWidth > scroller.clientWidth) {
        scroller.scrollTo({
          left: Math.round((scroller.scrollWidth - scroller.clientWidth) / 2),
          behavior: 'smooth',
        });
      }
    });
  };

  // Walk past empty slots and disabled/occupied seats along the pressed arrow direction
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
    <div className="w-full rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)] p-3 sm:p-6 space-y-4 sm:space-y-5">
      {/* Compact high-contrast legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-3.5 sm:gap-x-5 gap-y-2 pb-3.5 border-b border-[var(--on-dark-border)] text-[11px] sm:text-[12px] text-[var(--on-dark-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] bg-[#6E6D68] border border-[#989690]" aria-hidden="true" />
          Disponible
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] bg-[#167449] border border-[#5CE6A5]" aria-hidden="true" />
          Seleccionado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] bg-[#7A1F27] border border-[#B53B46]" aria-hidden="true" />
          Ocupado
        </span>
        {hasVip && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] bg-[#9C7A44] border border-[#D8B67A]" aria-hidden="true" />
            VIP
          </span>
        )}
        {hasAccessible && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] bg-[#156BA6] border border-[#66B8F2]" aria-hidden="true" />
            Silla de Ruedas
          </span>
        )}
        {hasCompanion && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] bg-[#1E66A8] border border-[#78C4FA]" aria-hidden="true" />
            Acompañante
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] bg-[#3A3832] border border-dashed border-[#77766F]" aria-hidden="true" />
          Apartado
        </span>
      </div>

      {/* Scrollable seat grid with sticky left row labels on mobile/wide halls */}
      <div className="space-y-2">
        {isOverflowingX && (
          <p className="sm:hidden text-center font-mono-tabular text-[11px] text-[var(--on-dark-muted)]">
            ← Desliza lateralmente para recorrer toda la sala →
          </p>
        )}

        <div
          ref={scrollerRef}
          className="w-full overflow-x-auto pb-2 overscroll-x-contain"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="min-w-full w-max px-1 sm:px-2">
            {/* Curved architectural screen bar */}
            <div className="mx-auto mb-6 max-w-xl text-center px-6">
              <p className="mb-1.5 font-mono-tabular text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[var(--on-dark-muted)]">
                Pantalla
              </p>
              <div className="h-[4px] w-full rounded-t-[100%] bg-[var(--paper)]/90" />
              <div className="mx-auto mt-1 h-px w-4/5 bg-[var(--vermilion)]/70" />
            </div>

            <div
              className="inline-flex min-w-full flex-col items-center gap-1.5"
              role="grid"
              aria-label="Mapa de asientos de la sala"
            >
              {rows.map(({ rowIndex, label, byX }) => {
                const hasCrossAfter = crossAisleSet.has(rowIndex);
                return (
                  <div
                    key={label}
                    role="row"
                    style={{ gap: `${seatGapPx}px` }}
                    className={`flex items-center ${hasCrossAfter ? 'mb-4 sm:mb-5' : ''}`}
                  >
                    <span
                      role="rowheader"
                      className="sticky left-0 z-10 w-6 text-center font-mono-tabular text-[11px] sm:text-[12px] font-semibold text-[var(--paper)] bg-[var(--carbon)]/95 py-1 rounded-[2px] shrink-0"
                    >
                      {label}
                    </span>

                    {colIndices.map((gridX) => {
                      const seat = byX.get(gridX);
                      const hasAisleAfter = layout.aisleAfterCols.includes(gridX + 1);
                      const gapStyle = hasAisleAfter ? { marginRight: `${aislePx}px` } : undefined;

                      if (!seat) {
                        return (
                          <div
                            key={`gap-${rowIndex}-${gridX}`}
                            aria-hidden="true"
                            style={{ width: `${seatW}px`, height: `${seatH}px`, ...gapStyle }}
                            className="shrink-0"
                          />
                        );
                      }

                      const isCompanion = companionSet.has(seat.code);
                      const typeLabel = isCompanion ? 'Acompañante' : TYPE_LABELS[seat.seatType];
                      const disabled =
                        seat.status === 'sold' ||
                        seat.status === 'held' ||
                        seat.status === 'disabled' ||
                        pendingSeatId === seat.id;

                      return (
                        <div key={seat.id} role="gridcell" style={gapStyle} className="shrink-0">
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
                            title={`${seat.code} · ${typeLabel} · ${formatCRC(seat.priceCrc)} (${STATUS_LABELS[seat.status]})`}
                            aria-label={`Asiento ${seat.code}, ${typeLabel}, ${formatCRC(seat.priceCrc)}, ${STATUS_LABELS[seat.status]}`}
                            aria-pressed={seat.status === 'mine'}
                            style={{
                              width: `${seatW}px`,
                              height: `${seatH}px`,
                              fontSize: `${seatFontPx}px`,
                            }}
                            className={`relative rounded-t-[6px] rounded-b-[2px] border font-mono-tabular flex flex-col items-center justify-center leading-none transition-all duration-150 active:scale-90 touch-manipulation ${getSeatClasses(seat, isCompanion)}`}
                          >
                            {seat.seatType === 'accessible' && seat.status !== 'sold' ? (
                              <svg
                                width="13"
                                height="13"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <circle cx="10" cy="4.5" r="1.8" />
                                <path d="M10 8v5.5h5.5l2 4.5" />
                                <path d="M8.5 11.5a4.5 4.5 0 1 0 4.5 6.5" />
                              </svg>
                            ) : (
                              <span>{seat.status === 'sold' ? '×' : seat.colNumber}</span>
                            )}
                            {seat.status === 'held' ? (
                              <span className="text-[7px] leading-none mt-0.5 opacity-95">RES</span>
                            ) : seat.seatType === 'vip' && seat.status !== 'sold' ? (
                              <span className="text-[7px] leading-none mt-0.5 opacity-90">VIP</span>
                            ) : null}
                            {/* Subtle cinema seat base cushion line */}
                            <span
                              aria-hidden="true"
                              className="absolute inset-x-1 bottom-0.5 h-[2px] rounded-full bg-current opacity-25"
                            />
                          </button>
                        </div>
                      );
                    })}

                    <span
                      aria-hidden="true"
                      className="w-5 sm:w-6 text-center font-mono-tabular text-[11px] sm:text-[12px] font-semibold text-[var(--muted-paper)] shrink-0"
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Zoom & center controls */}
      <div className="pt-3.5 border-t border-[var(--on-dark-border)] flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="grid grid-cols-[1fr_auto_1fr] sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={zoomIdx <= 0}
            onClick={() => setZoomIdx((idx) => Math.max(0, idx - 1))}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)] font-mono-tabular text-[12px] uppercase tracking-[0.06em] hover:border-[var(--paper)] active:scale-95 transition-all disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>−</span>
            <span>Alejar</span>
          </button>

          <button
            type="button"
            onClick={handleResetCenter}
            title="Centrar y restablecer zoom"
            className="min-h-[44px] px-3 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)] font-mono-tabular text-[12px] text-[var(--on-dark-secondary)] hover:text-[var(--paper)] hover:border-[var(--on-dark-border-strong)] cursor-pointer min-w-[64px]"
          >
            {Math.round(zoom * 100)}%
          </button>

          <button
            type="button"
            disabled={zoomIdx >= ZOOM_STEPS.length - 1}
            onClick={() => setZoomIdx((idx) => Math.min(ZOOM_STEPS.length - 1, idx + 1))}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)] font-mono-tabular text-[12px] uppercase tracking-[0.06em] hover:border-[var(--paper)] active:scale-95 transition-all disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>+</span>
            <span>Acercar</span>
          </button>
        </div>

        <p className="hidden sm:block font-mono-tabular text-[11px] text-[var(--on-dark-muted)] text-right">
          Usa las flechas del teclado y Enter para seleccionar asientos sin ratón.
        </p>
      </div>
    </div>
  );
}
