import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  MAX_SEATS_PER_ORDER,
  formatCRC,
  type SeatWithStatus,
  type ShowtimeSeatsResponse,
  type WsServerEvent,
} from '@palco/shared';
import { Layout } from '../components/Layout.js';
import { ErrorState, LoadingState } from '../components/StatusViews.js';
import { HoldTimerBanner } from '../components/theater/HoldTimerBanner.js';
import { SeatMap2D } from '../components/theater/SeatMap2D.js';
import { TheaterCanvasWrapper } from '../components/theater/TheaterCanvasWrapper.js';
import type { CinemaViewAngle } from '../components/theater/TheaterScene3D.js';
import { SectionLabel } from '../components/ui/index.js';
import { ApiError, api } from '../lib/api.js';
import { formatCostaRicaDateLong, formatCostaRicaTime } from '../lib/session.js';
import { useShowtimeSocket } from '../lib/useShowtimeSocket.js';

const VIEW_ANGLES: Array<{ id: CinemaViewAngle; label: string }> = [
  { id: 'auditorium', label: 'Vista de sala' },
  { id: 'elevated', label: 'Vista alta' },
  { id: 'front', label: 'Desde frente' },
];

export function ShowtimeSeatPage() {
  const { showtimeId: rawId } = useParams();
  const navigate = useNavigate();
  const showtimeId = Number(rawId);
  const validId = Number.isInteger(showtimeId) && showtimeId > 0 ? showtimeId : null;

  const [data, setData] = useState<ShowtimeSeatsResponse | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [viewAngle, setViewAngle] = useState<CinemaViewAngle>('auditorium');
  const [focusedSeatId, setFocusedSeatId] = useState<number | null>(null);
  const [hoveredSeatId, setHoveredSeatId] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [pendingSeatId, setPendingSeatId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  const loadShowtime = useCallback(async () => {
    if (!validId) {
      setError('El identificador de la función no es válido.');
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const payload = await api.getShowtimeSeats(validId);
      setClockOffsetMs(Date.parse(payload.serverTime) - Date.now());
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cargar los campos de esta función.');
    } finally {
      setLoading(false);
    }
  }, [validId]);

  useEffect(() => {
    setLoading(true);
    void loadShowtime();
  }, [loadShowtime]);

  const handleWsEvent = useCallback(
    (event: WsServerEvent) => {
      if (event.type !== 'seats:updated' || event.showtimeId !== validId) return;
      setClockOffsetMs(Date.parse(event.serverTime) - Date.now());

      setData((prev) => {
        if (!prev) return prev;
        const changeMap = new Map(event.changes.map((c) => [c.seatId, c]));
        let nextExpiresAt = prev.holdExpiresAt;

        const nextSeats = prev.seats.map((seat) => {
          const change = changeMap.get(seat.id);
          if (!change) return seat;
          if (change.status === 'sold') return { ...seat, status: 'sold' as const };
          if (change.status === 'available') return { ...seat, status: 'available' as const };
          if (seat.status === 'mine') return seat;
          return { ...seat, status: 'held' as const };
        });

        if (!nextSeats.some((s) => s.status === 'mine')) {
          nextExpiresAt = null;
        }

        return { ...prev, holdExpiresAt: nextExpiresAt, seats: nextSeats };
      });
    },
    [validId]
  );

  const socketState = useShowtimeSocket(validId, handleWsEvent, () => {
    void loadShowtime();
  });

  const focusedSeat = useMemo(
    () => (focusedSeatId && data ? data.seats.find((s) => s.id === focusedSeatId) ?? null : null),
    [focusedSeatId, data]
  );

  const hoveredSeat = useMemo(
    () => (hoveredSeatId && data ? data.seats.find((s) => s.id === hoveredSeatId) ?? null : null),
    [hoveredSeatId, data]
  );

  const mySeats = useMemo(
    () => (data ? data.seats.filter((s) => s.status === 'mine') : []),
    [data]
  );

  const subtotalCrc = useMemo(
    () => mySeats.reduce((sum, s) => sum + s.priceCrc, 0),
    [mySeats]
  );

  const vipMultiplier = useMemo(() => {
    const vipSeat = data?.seats.find((s) => s.seatType === 'vip');
    return vipSeat?.priceMultiplier ?? 1.5;
  }, [data]);

  // Escape closes drawer or exits Seat POV back to the auditorium
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (drawerOpen) {
        setDrawerOpen(false);
      } else if (focusedSeatId) {
        setFocusedSeatId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, focusedSeatId]);

  const handleToggleSeatHold = async (seat: SeatWithStatus) => {
    if (!validId || pendingSeatId !== null) return;
    if (seat.status === 'sold' || seat.status === 'held' || seat.status === 'disabled') {
      return;
    }

    setNotice(null);
    setPendingSeatId(seat.id);

    try {
      if (seat.status === 'mine') {
        await api.releaseHold(validId, seat.id);
        setData((prev) => {
          if (!prev) return prev;
          const nextSeats = prev.seats.map((s) =>
            s.id === seat.id ? { ...s, status: 'available' as const } : s
          );
          return {
            ...prev,
            holdExpiresAt: nextSeats.some((s) => s.status === 'mine') ? prev.holdExpiresAt : null,
            seats: nextSeats,
          };
        });
      } else {
        if (mySeats.length >= MAX_SEATS_PER_ORDER) {
          setNotice({
            kind: 'error',
            text: `Puedes apartar un máximo de ${MAX_SEATS_PER_ORDER} campos por compra.`,
          });
          return;
        }
        const res = await api.acquireHold(validId, seat.id);
        setClockOffsetMs(Date.parse(res.serverTime) - Date.now());
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            holdExpiresAt: res.expiresAt,
            seats: prev.seats.map((s) =>
              s.id === seat.id ? { ...s, status: 'mine' as const } : s
            ),
          };
        });
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'No pudimos actualizar ese campo. Intenta nuevamente.';
      setNotice({ kind: 'error', text: msg });
      await loadShowtime();
    } finally {
      setPendingSeatId(null);
    }
  };

  const handleClearSelection = async () => {
    if (!validId || mySeats.length === 0) return;
    setNotice(null);
    try {
      await api.releaseAllHolds(validId);
      setData((prev) =>
        prev
          ? {
              ...prev,
              holdExpiresAt: null,
              seats: prev.seats.map((s) =>
                s.status === 'mine' ? { ...s, status: 'available' as const } : s
              ),
            }
          : prev
      );
    } catch {
      await loadShowtime();
    }
  };

  const handleTimerExpired = useCallback(() => {
    setNotice({
      kind: 'info',
      text: 'El tiempo de apartado expiró y los campos se liberaron. Puedes volver a seleccionarlos.',
    });
    void loadShowtime();
  }, [loadShowtime]);

  const toggleSeatHoldRef = useRef(handleToggleSeatHold);
  toggleSeatHoldRef.current = handleToggleSeatHold;

  const handleSeatHover3D = useCallback((seat: SeatWithStatus | null) => {
    setHoveredSeatId(seat?.id ?? null);
  }, []);

  const handleSeatSelect3D = useCallback((seat: SeatWithStatus) => {
    if (seat.status === 'available' || seat.status === 'mine') {
      void toggleSeatHoldRef.current(seat);
    }
  }, []);

  const handleStepRowSeat = (delta: -1 | 1) => {
    if (!data || !focusedSeat) return;
    const rowSeats = data.seats
      .filter((s) => s.rowLabel === focusedSeat.rowLabel && s.status !== 'disabled')
      .sort((a, b) => a.colNumber - b.colNumber);
    const idx = rowSeats.findIndex((s) => s.id === focusedSeat.id);
    const next = rowSeats[idx + delta];
    if (next) {
      setFocusedSeatId(next.id);
    }
  };

  if (loading) {
    return (
      <Layout theme="sala">
        <LoadingState message="Preparando la sala 3D y disponibilidad en vivo..." />
      </Layout>
    );
  }

  if (error || !data) {
    return (
      <Layout theme="sala">
        <ErrorState
          title="No encontramos esta función"
          message={error ?? 'No pudimos cargar la función.'}
          actionLabel="Volver a cartelera"
          onRetry={() => navigate('/')}
        />
      </Layout>
    );
  }

  if (viewMode === '3d') {
    return (
      <div className="theme-sala relative h-screen w-full overflow-hidden bg-[var(--carbon)] text-[var(--paper)] select-none">
        <TheaterCanvasWrapper
          layout={data.hall.layout}
          rowsCount={data.hall.rowsCount}
          colsCount={data.hall.colsCount}
          hallName={data.hall.name}
          movieTitle={data.movie.title}
          posterKey={data.movie.posterKey}
          showtimeFormat={data.showtime.format}
          seats={data.seats}
          viewAngle={viewAngle}
          focusedSeatId={focusedSeatId}
          onSeatHover={handleSeatHover3D}
          onSeatSelect={handleSeatSelect3D}
          fallback2D={
            <div className="h-full overflow-y-auto p-6 bg-[var(--carbon)]">
              <SeatMap2D
                layout={data.hall.layout}
                seats={data.seats}
                pendingSeatId={pendingSeatId}
                onSeatClick={handleToggleSeatHold}
              />
            </div>
          }
        />

        {/* Editorial top bar scrim — functional contrast only */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28"
          style={{
            background:
              'linear-gradient(180deg, rgba(17,17,15,0.86) 0%, rgba(17,17,15,0.28) 65%, transparent 100%)',
          }}
        />

        {/* Top-Left editorial navigation & showtime plaque */}
        <div className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 z-20 flex flex-col gap-2 max-w-[62vw] sm:max-w-md">
          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-[var(--radius-sm)] bg-[var(--carbon)] border border-[var(--on-dark-border-strong)] font-mono-tabular text-[12px] uppercase tracking-[0.08em] text-[var(--paper)] hover:border-[var(--vermilion)] hover:text-white transition-colors"
            >
              <span aria-hidden="true">←</span>
              <span>Cartelera</span>
            </Link>

            <span className="hidden sm:inline-flex items-center gap-2.5 px-3 min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--carbon)]/90 border border-[var(--on-dark-border)]">
              <span className="font-display text-[17px] leading-none tracking-[-0.02em] text-[var(--paper)]">
                PALCO<span className="text-[var(--vermilion)]">.</span>
              </span>
              <span aria-hidden="true" className="h-3.5 w-px bg-[var(--on-dark-border)]" />
              <span className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[var(--on-dark-muted)]">
                SALA 3D
              </span>
            </span>
          </div>

          <div className="rounded-[var(--radius-sm)] bg-[var(--carbon)]/94 border border-[var(--on-dark-border)] border-l-[3px] border-l-[var(--vermilion)] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-[17px] sm:text-[20px] leading-[1.08] text-[var(--paper)] truncate">
                {data.movie.title}
              </h1>
              <span className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--vermilion)]/65 bg-[var(--vermilion)]/15 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--paper)]">
                {data.showtime.format}
              </span>
            </div>
            <p className="font-mono-tabular text-[11px] text-[var(--on-dark-secondary)] capitalize mt-1 truncate">
              {data.hall.name} · {formatCostaRicaDateLong(data.showtime.startsAt)} ·{' '}
              <span className="text-[var(--paper)] font-medium">
                {formatCostaRicaTime(data.showtime.startsAt)}
              </span>
            </p>
          </div>
        </div>

        {/* Top-Right editorial controls */}
        <div className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 z-20 flex flex-wrap items-center justify-end gap-2">
          <span
            className={`hidden md:inline-flex items-center gap-2 min-h-[44px] rounded-[var(--radius-sm)] border px-3 font-mono-tabular text-[11px] uppercase tracking-[0.1em] bg-[var(--carbon)] ${
              socketState === 'connected'
                ? 'border-[var(--on-dark-border)] text-[var(--on-dark-secondary)]'
                : 'border-[var(--vermilion)]/70 text-[#FF8A75]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                socketState === 'connected'
                  ? 'bg-[#6CC494]'
                  : 'bg-[var(--vermilion)] animate-pulse'
              }`}
            />
            {socketState === 'connected' ? 'En vivo' : 'Reconectando'}
          </span>

          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] bg-[var(--carbon)] border border-[var(--on-dark-border-strong)] font-mono-tabular text-[12px] uppercase tracking-[0.08em] text-[var(--paper)] hover:bg-[var(--elevated)] hover:border-[var(--paper)] transition-colors cursor-pointer"
          >
            Mapa 2D
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className={`min-h-[44px] px-4 rounded-[var(--radius-sm)] text-[12px] font-bold uppercase tracking-[0.06em] transition-colors cursor-pointer flex items-center gap-2 border ${
              mySeats.length > 0
                ? 'bg-[var(--vermilion)] text-[#FAF8F4] border-[var(--vermilion)] hover:bg-[var(--vermilion-hover)]'
                : 'bg-[var(--carbon)] text-[var(--paper)] border-[var(--on-dark-border-strong)] hover:bg-[var(--elevated)] hover:border-[var(--paper)]'
            }`}
          >
            <span>Tus campos ({mySeats.length})</span>
            {mySeats.length > 0 && (
              <span className="font-mono-tabular font-semibold">· {formatCRC(subtotalCrc)}</span>
            )}
          </button>
        </div>

        {/* Center-top hover readout & alert notices */}
        <div className="pointer-events-none absolute top-28 sm:top-24 inset-x-4 z-20 flex flex-col items-center gap-2">
          {notice && (
            <div
              role="alert"
              className={`pointer-events-auto rounded-[var(--radius-sm)] border border-l-[3px] px-4 py-2.5 text-[13px] flex items-center gap-3 bg-[var(--carbon)] ${
                notice.kind === 'error'
                  ? 'border-[var(--vermilion)] text-[var(--paper)]'
                  : 'border-[var(--on-dark-border-strong)] border-l-[var(--vermilion)] text-[var(--paper)]'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--muted-paper)] hover:text-white underline cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          )}

          {hoveredSeat && (
            <div className="rounded-[var(--radius-sm)] bg-[var(--carbon)] border border-[var(--on-dark-border-strong)] border-l-[3px] border-l-[var(--vermilion)] px-4 py-2 text-[12px] flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
              <span className="font-mono-tabular font-semibold tracking-[0.06em] text-[var(--paper)]">
                {hoveredSeat.code}
              </span>
              <span aria-hidden="true" className="text-[var(--vermilion)]">
                ·
              </span>
              <span className="text-[var(--on-dark-secondary)]">
                {hoveredSeat.seatType === 'vip'
                  ? 'VIP · Cuero'
                  : hoveredSeat.seatType === 'accessible'
                    ? 'Accesible'
                    : 'Estándar'}
              </span>
              <span aria-hidden="true" className="text-[var(--on-dark-muted)]">
                ·
              </span>
              <span className="font-mono-tabular text-[var(--paper)]">
                {hoveredSeat.status === 'sold'
                  ? 'No disponible'
                  : hoveredSeat.status === 'held'
                    ? 'Apartado por otra persona'
                    : hoveredSeat.status === 'mine'
                      ? 'Seleccionado · Clic para quitar'
                      : `${formatCRC(hoveredSeat.priceCrc)} · Clic para elegir`}
              </span>
            </div>
          )}
        </div>

        {/* Bottom Editorial Control Dock */}
        <div className="pointer-events-none absolute bottom-3.5 sm:bottom-5 inset-x-3.5 z-20 flex flex-col items-center gap-2">
          {!focusedSeat ? (
            <>
              {/* Synchronized Seat Legend Strip */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-[var(--radius-sm)] bg-[var(--carbon)]/95 border border-[var(--on-dark-border)] px-4 py-1.5 font-mono-tabular text-[11px] text-[var(--on-dark-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[1px] bg-[#64A3E8]" aria-hidden="true" />
                  Disponible
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[1px] bg-[#E3C382]" aria-hidden="true" />
                  VIP
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[1px] bg-[#3BE092]" aria-hidden="true" />
                  Tu selección
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[1px] bg-[#D94854]" aria-hidden="true" />
                  Ocupado
                </span>
              </div>

              {/* Camera Angle & Checkout Bar */}
              <div
                className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--carbon)] border border-[var(--on-dark-border-strong)] p-1.5"
                role="group"
                aria-label="Ángulos de la sala"
              >
                {VIEW_ANGLES.map((angle) => {
                  const active = viewAngle === angle.id;
                  return (
                    <button
                      key={angle.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setViewAngle(angle.id)}
                      className={`relative min-h-[44px] px-4 rounded-[var(--radius-sm)] font-mono-tabular text-[12px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--paper)] text-[var(--carbon)] font-semibold'
                          : 'text-[var(--on-dark-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--paper)]'
                      }`}
                    >
                      {angle.label}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--vermilion)]"
                        />
                      )}
                    </button>
                  );
                })}

                {mySeats.length > 0 && (
                  <>
                    <span className="h-6 w-px bg-[var(--on-dark-border-strong)] mx-1" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => setFocusedSeatId(mySeats[mySeats.length - 1].id)}
                      className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] hover:border-[var(--paper)] text-[var(--paper)] font-mono-tabular text-[12px] uppercase tracking-[0.05em] transition-colors cursor-pointer"
                    >
                      Ver desde tu campo
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/checkout/${data.showtime.id}`)}
                      className="min-h-[44px] px-4 rounded-[var(--radius-sm)] bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] text-[#FAF8F4] text-[12px] font-bold uppercase tracking-[0.06em] transition-colors cursor-pointer"
                    >
                      Continuar al pago · <span className="font-mono-tabular">{formatCRC(subtotalCrc)}</span>
                    </button>
                  </>
                )}
              </div>
            </>
          ) : (
            /* Eye-level 360° Seat POV Bar */
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--carbon)] border border-[var(--on-dark-border-strong)] px-3 py-2 max-w-full">
              <button
                type="button"
                onClick={() => setFocusedSeatId(null)}
                className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] hover:border-[var(--paper)] font-mono-tabular text-[12px] uppercase tracking-[0.06em] text-[var(--paper)] transition-colors cursor-pointer"
              >
                ← Volver a la sala
              </button>

              <div className="flex items-center gap-1 border-x border-[var(--on-dark-border)] px-2.5">
                <button
                  type="button"
                  onClick={() => handleStepRowSeat(-1)}
                  aria-label="Campo a la izquierda"
                  className="min-h-[44px] min-w-[38px] rounded-[var(--radius-sm)] hover:bg-[var(--elevated)] text-base text-[var(--paper)] cursor-pointer"
                >
                  ‹
                </button>
                <div className="px-2 text-center">
                  <p className="font-mono-tabular text-[12px] font-semibold tracking-[0.08em] text-[var(--paper)]">
                    FILA {focusedSeat.rowLabel} · CAMPO {String(focusedSeat.colNumber).padStart(2, '0')}
                  </p>
                  <p className="text-[11px] text-[var(--on-dark-secondary)]">
                    {focusedSeat.seatType === 'vip'
                      ? 'VIP'
                      : focusedSeat.seatType === 'accessible'
                        ? 'Accesible'
                        : 'Estándar'}{' '}
                    ·{' '}
                    <span className="font-mono-tabular text-[var(--paper)] font-medium">
                      {formatCRC(focusedSeat.priceCrc)}
                    </span>{' '}
                    · Arrastra para mirar 360°
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleStepRowSeat(1)}
                  aria-label="Campo a la derecha"
                  className="min-h-[44px] min-w-[38px] rounded-[var(--radius-sm)] hover:bg-[var(--elevated)] text-base text-[var(--paper)] cursor-pointer"
                >
                  ›
                </button>
              </div>

              {focusedSeat.status === 'available' && (
                <button
                  type="button"
                  disabled={pendingSeatId === focusedSeat.id}
                  onClick={() => void handleToggleSeatHold(focusedSeat)}
                  className="min-h-[44px] px-4 rounded-[var(--radius-sm)] bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] text-[#FAF8F4] text-[12px] font-bold uppercase tracking-[0.06em] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {pendingSeatId === focusedSeat.id ? 'Apartando...' : 'Apartar campo'}
                </button>
              )}

              {focusedSeat.status === 'mine' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pendingSeatId === focusedSeat.id}
                    onClick={() => void handleToggleSeatHold(focusedSeat)}
                    className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] hover:border-[var(--vermilion)] font-mono-tabular text-[12px] uppercase tracking-[0.06em] text-[var(--paper)] cursor-pointer"
                  >
                    Quitar
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/checkout/${data.showtime.id}`)}
                    className="min-h-[44px] px-4 rounded-[var(--radius-sm)] bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] text-[#FAF8F4] text-[12px] font-bold uppercase tracking-[0.06em] cursor-pointer"
                  >
                    Pagar ({mySeats.length}) ·{' '}
                    <span className="font-mono-tabular">{formatCRC(subtotalCrc)}</span>
                  </button>
                </div>
              )}

              {focusedSeat.status === 'held' && (
                <span className="min-h-[44px] inline-flex items-center px-3.5 rounded-[var(--radius-sm)] bg-[var(--elevated)] border border-[var(--on-dark-border)] font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--muted-paper)]">
                  Apartado por otra persona
                </span>
              )}

              {focusedSeat.status === 'sold' && (
                <span className="min-h-[44px] inline-flex items-center px-3.5 rounded-[var(--radius-sm)] bg-[var(--elevated)] border border-[var(--on-dark-border)] font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--on-dark-muted)]">
                  Campo ocupado
                </span>
              )}
            </div>
          )}
        </div>

        {/* Solid Carbon Black Slide-over Booking Summary Drawer */}
        {drawerOpen && (
          <div className="absolute inset-0 z-30 flex justify-end bg-black/65">
            <div
              className="fixed inset-0"
              aria-hidden="true"
              onClick={() => setDrawerOpen(false)}
            />
            <aside
              aria-label="Resumen de campos seleccionados"
              className="relative z-10 h-full w-full max-w-sm border-l border-[var(--on-dark-border-strong)] bg-[var(--carbon)] p-6 flex flex-col justify-between overflow-y-auto"
            >
              <div className="space-y-5">
                <div className="flex items-start justify-between border-b border-[var(--on-dark-border)] pb-4">
                  <div className="space-y-1">
                    <SectionLabel>SELECCIÓN ACTUAL</SectionLabel>
                    <h2 className="font-display text-[26px] leading-none text-[var(--paper)]">
                      Tus campos
                    </h2>
                    <p className="font-mono-tabular text-[12px] text-[var(--on-dark-muted)]">
                      {mySeats.length} / {MAX_SEATS_PER_ORDER} seleccionados
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[44px] min-w-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-sm text-[var(--paper)] hover:border-[var(--vermilion)] cursor-pointer"
                    aria-label="Cerrar resumen"
                  >
                    ✕
                  </button>
                </div>

                <HoldTimerBanner
                  expiresAt={data.holdExpiresAt}
                  clockOffsetMs={clockOffsetMs}
                  onExpired={handleTimerExpired}
                />

                {mySeats.length === 0 ? (
                  <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--on-dark-border-strong)] bg-[var(--elevated)]/55 p-5 text-center text-[14px] text-[var(--on-dark-secondary)] leading-relaxed">
                    Toca cualquier butaca disponible en la sala 3D para seleccionarla al instante.
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--on-dark-border)] rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)]">
                    {mySeats.map((seat) => (
                      <li key={seat.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                        <div className="flex items-center gap-2">
                          <span className="inline-block h-2 w-2 rounded-[1px] bg-[#3BE092]" aria-hidden="true" />
                          <span className="font-mono-tabular font-semibold text-[var(--paper)]">
                            {seat.code}
                          </span>
                          <span className="text-[12px] text-[var(--on-dark-muted)]">
                            {seat.seatType === 'vip'
                              ? 'VIP'
                              : seat.seatType === 'accessible'
                                ? 'Accesible'
                                : 'Estándar'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tabular text-[13px] text-[var(--paper)]">
                            {formatCRC(seat.priceCrc)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerOpen(false);
                              setFocusedSeatId(seat.id);
                            }}
                            className="min-h-[44px] min-w-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] px-2 font-mono-tabular text-[11px] uppercase text-[var(--on-dark-secondary)] hover:border-[var(--paper)] hover:text-[var(--paper)] cursor-pointer"
                          >
                            POV
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleSeatHold(seat)}
                            className="min-h-[44px] rounded-[var(--radius-sm)] px-2 font-mono-tabular text-[11px] uppercase text-[var(--on-dark-muted)] hover:text-[var(--vermilion)] cursor-pointer"
                          >
                            Quitar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)]/65 p-4 space-y-3">
                  <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[var(--on-dark-muted)]">
                    Guía de butacas
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 text-[12px] text-[var(--on-dark-secondary)]">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-[1px] bg-[#64A3E8]" />
                      Disponible ({formatCRC(data.showtime.basePriceCrc)})
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-[1px] bg-[#E3C382]" />
                      VIP ({formatCRC(Math.round(data.showtime.basePriceCrc * vipMultiplier))})
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-[1px] bg-[#52C7D6]" />
                      Accesible
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-[1px] bg-[#3BE092]" />
                      Tu selección
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-[1px] bg-[#8C887D]" />
                      Apartado
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-[1px] bg-[#D94854]" />
                      Ocupado
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t border-[var(--on-dark-border)] pt-5 mt-6 space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono-tabular text-[12px] uppercase tracking-[0.1em] text-[var(--on-dark-muted)]">
                    Subtotal
                  </span>
                  <span className="font-mono-tabular text-[24px] font-semibold text-[var(--paper)]">
                    {formatCRC(subtotalCrc)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={mySeats.length === 0}
                  onClick={() => navigate(`/checkout/${data.showtime.id}`)}
                  className="btn-primary w-full uppercase tracking-[0.06em] text-[13px]"
                >
                  Continuar al pago
                </button>
                {mySeats.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearSelection()}
                    className="btn-secondary w-full uppercase tracking-[0.05em] text-[12px]"
                  >
                    Cancelar y liberar campos
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    );
  }

  return (
    <Layout wide theme="sala">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[var(--on-dark-border)] pb-5">
          <div className="space-y-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 font-mono-tabular text-[12px] uppercase tracking-[0.1em] text-[var(--on-dark-secondary)] hover:text-[var(--vermilion)] transition-colors"
            >
              <span aria-hidden="true">←</span>
              <span>Volver a cartelera</span>
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-[28px] sm:text-[36px] leading-none text-[var(--paper)]">
                {data.movie.title}
              </h1>
              <span className="rounded-[var(--radius-sm)] border border-[var(--vermilion)]/65 bg-[var(--vermilion)]/15 px-2.5 py-0.5 font-mono-tabular text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--paper)]">
                {data.showtime.format}
              </span>
            </div>
            <p className="font-mono-tabular text-[13px] text-[var(--on-dark-secondary)] capitalize">
              {formatCostaRicaDateLong(data.showtime.startsAt)} ·{' '}
              <span className="text-[var(--paper)] font-medium">
                {formatCostaRicaTime(data.showtime.startsAt)}
              </span>{' '}
              · {data.hall.name}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className="btn-primary uppercase tracking-[0.06em] text-[13px] self-start lg:self-auto"
          >
            Volver a la sala 3D
          </button>
        </div>

        {notice && (
          <div
            role="alert"
            className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--elevated)] px-4 py-3 text-sm text-[var(--paper)] flex items-center justify-between gap-3"
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--muted-paper)] hover:text-white underline cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 items-start">
          <SeatMap2D
            layout={data.hall.layout}
            seats={data.seats}
            pendingSeatId={pendingSeatId}
            onSeatClick={handleToggleSeatHold}
          />

          <aside className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-6 space-y-5">
            <div className="flex items-end justify-between border-b border-[var(--on-dark-border)] pb-3.5">
              <div className="space-y-1">
                <SectionLabel>RESUMEN</SectionLabel>
                <h2 className="font-display text-[22px] leading-none text-[var(--paper)]">
                  Tus campos
                </h2>
              </div>
              <span className="font-mono-tabular text-[12px] text-[var(--on-dark-muted)]">
                {mySeats.length} / {MAX_SEATS_PER_ORDER}
              </span>
            </div>

            <HoldTimerBanner
              expiresAt={data.holdExpiresAt}
              clockOffsetMs={clockOffsetMs}
              onExpired={handleTimerExpired}
            />

            {mySeats.length === 0 ? (
              <p className="text-[14px] text-[var(--on-dark-secondary)] leading-relaxed">
                Selecciona tus campos en el mapa o vuelve a la sala 3D para explorar las butacas y el ángulo real de la pantalla.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--on-dark-border)] rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)]">
                {mySeats.map((seat) => (
                  <li key={seat.id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-[1px] bg-[#3BE092]" aria-hidden="true" />
                      <span className="font-mono-tabular font-semibold text-[var(--paper)]">
                        {seat.code}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[var(--paper)]">
                        {formatCRC(seat.priceCrc)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleToggleSeatHold(seat)}
                        className="min-h-[44px] px-2 font-mono-tabular text-[11px] uppercase text-[var(--on-dark-muted)] hover:text-[var(--vermilion)] cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-[var(--on-dark-border)] pt-4 space-y-2.5">
              <div className="flex items-baseline justify-between">
                <span className="font-mono-tabular text-[12px] uppercase tracking-[0.1em] text-[var(--on-dark-muted)]">
                  Subtotal
                </span>
                <span className="font-mono-tabular text-[22px] font-semibold text-[var(--paper)]">
                  {formatCRC(subtotalCrc)}
                </span>
              </div>
              <button
                type="button"
                disabled={mySeats.length === 0}
                onClick={() => navigate(`/checkout/${data.showtime.id}`)}
                className="btn-primary w-full uppercase tracking-[0.06em] text-[13px]"
              >
                Continuar al pago
              </button>
              {mySeats.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearSelection()}
                  className="btn-secondary w-full uppercase tracking-[0.05em] text-[12px]"
                >
                  Cancelar y liberar campos
                </button>
              )}
            </div>
          </aside>
        </div>
      </div>
    </Layout>
  );
}
