import { useCallback, useEffect, useMemo, useState } from 'react';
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

  const handleSeatSelect3D = (seat: SeatWithStatus) => {
    if (seat.status === 'available' || seat.status === 'mine') {
      void handleToggleSeatHold(seat);
    }
  };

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
      <Layout>
        <LoadingState message="Preparando la sala 3D y disponibilidad en vivo..." />
      </Layout>
    );
  }

  if (error || !data) {
    return (
      <Layout>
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
      <div className="relative h-screen w-full overflow-hidden bg-[#08090d] text-[var(--text-primary)] select-none">
        <TheaterCanvasWrapper
          layout={data.hall.layout}
          rowsCount={data.hall.rowsCount}
          colsCount={data.hall.colsCount}
          hallName={data.hall.name}
          movieTitle={data.movie.title}
          seats={data.seats}
          viewAngle={viewAngle}
          focusedSeatId={focusedSeatId}
          onSeatHover={(seat) => setHoveredSeatId(seat?.id ?? null)}
          onSeatSelect={handleSeatSelect3D}
          fallback2D={
            <div className="h-full overflow-y-auto p-6">
              <SeatMap2D
                layout={data.hall.layout}
                seats={data.seats}
                pendingSeatId={pendingSeatId}
                onSeatClick={handleToggleSeatHold}
              />
            </div>
          }
        />

        {/* Subtle top gradient scrim */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#08090d]/82 via-[#08090d]/30 to-transparent" />

        {/* Top-Left minimal venue & movie header */}
        <div className="absolute top-4 left-4 z-20 flex flex-col gap-1.5 max-w-[60vw] sm:max-w-md">
          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center min-h-[38px] px-3 rounded-full bg-[#111218]/80 backdrop-blur-md border border-white/12 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-gold)] hover:border-[var(--accent-gold)]/50 transition-colors"
            >
              ← Cartelera
            </Link>
            <span className="font-display text-sm tracking-[0.14em] text-[var(--text-primary)]/90 hidden sm:inline">
              PALCO
            </span>
          </div>
          <div className="rounded-xl bg-[#0d0e14]/72 backdrop-blur-md border border-white/10 px-3.5 py-2">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-base sm:text-lg font-semibold leading-tight text-[var(--text-primary)] truncate">
                {data.movie.title}
              </h1>
              <span className="rounded bg-[var(--accent-gold)]/20 border border-[var(--accent-gold)]/45 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[var(--accent-gold)]">
                {data.showtime.format}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] capitalize mt-0.5 truncate">
              {data.hall.name} · {formatCostaRicaDateLong(data.showtime.startsAt)} ·{' '}
              <span className="font-mono-tabular text-[var(--text-primary)]">
                {formatCostaRicaTime(data.showtime.startsAt)}
              </span>
            </p>
          </div>
        </div>

        {/* Top-Right controls */}
        <div className="absolute top-4 right-4 z-20 flex flex-wrap items-center justify-end gap-2">
          <span
            className={`hidden md:inline-flex items-center gap-1.5 min-h-[44px] rounded-full border px-3 text-xs font-medium backdrop-blur-md ${
              socketState === 'connected'
                ? 'border-[#254d38] bg-[#102219]/80 text-[#9ae0bb]'
                : 'border-[#5a4526] bg-[#241d12]/80 text-[#e6c48c]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                socketState === 'connected'
                  ? 'bg-[var(--status-ok)]'
                  : 'bg-[var(--accent-gold)] animate-pulse'
              }`}
            />
            {socketState === 'connected' ? 'En vivo' : 'Reconectando'}
          </span>

          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className="min-h-[44px] px-3.5 rounded-full bg-[#111218]/80 backdrop-blur-md border border-white/15 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)]/60 transition-colors cursor-pointer"
          >
            Mapa 2D
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className={`min-h-[44px] px-4 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 border shadow-lg ${
              mySeats.length > 0
                ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-ink)] border-[#ffd07d] hover:bg-[var(--accent-gold-hover)]'
                : 'bg-[#111218]/80 backdrop-blur-md text-[var(--text-primary)] border-white/15 hover:border-[var(--accent-gold)]/50'
            }`}
          >
            <span>Tus campos ({mySeats.length})</span>
            {mySeats.length > 0 && (
              <span className="font-mono-tabular font-bold">· {formatCRC(subtotalCrc)}</span>
            )}
          </button>
        </div>

        {/* Center-top hover / notice pill */}
        <div className="pointer-events-none absolute top-24 inset-x-4 z-20 flex flex-col items-center gap-2">
          {notice && (
            <div
              role="alert"
              className={`pointer-events-auto rounded-full border px-4 py-2 text-xs flex items-center gap-3 backdrop-blur-md shadow-xl ${
                notice.kind === 'error'
                  ? 'border-[#7a3439] bg-[#2c1618]/92 text-[#f7c5c7]'
                  : 'border-[#6b522c] bg-[#211b12]/92 text-[var(--text-primary)]'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="underline opacity-80 hover:opacity-100 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          )}

          {hoveredSeat && (
            <div className="rounded-full bg-[#0e1017]/90 backdrop-blur-md border border-white/18 px-4 py-1.5 text-xs shadow-2xl flex items-center gap-2">
              <span className="font-mono-tabular font-semibold text-[var(--accent-gold)]">
                {hoveredSeat.code}
              </span>
              <span className="text-white/30">·</span>
              <span className="text-[var(--text-primary)]">
                {hoveredSeat.seatType === 'vip'
                  ? 'VIP · Cuero'
                  : hoveredSeat.seatType === 'accessible'
                    ? 'Accesible'
                    : 'Estándar'}
              </span>
              <span className="text-white/30">·</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">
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

        {/* Bottom Minimalist Floating Dock */}
        <div className="pointer-events-none absolute bottom-3 inset-x-3 z-20 flex flex-col items-center gap-1.5">
          {!focusedSeat ? (
            <>
              <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 rounded-full bg-[#0c0d13]/82 backdrop-blur-md border border-white/12 px-4 py-1 text-[11px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-3.5 rounded-full bg-[#54c794]" aria-hidden="true" />
                  Disponible
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-3.5 rounded-full bg-[#b18ae8]" aria-hidden="true" />
                  VIP
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-3.5 rounded-full bg-[#f5c062]" aria-hidden="true" />
                  Tu selección
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-3.5 rounded-full bg-[#cc434b]" aria-hidden="true" />
                  No disponible
                </span>
              </div>
              <div
                className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-[#0e1017]/88 backdrop-blur-md border border-white/15 p-1.5 shadow-2xl"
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
                      className={`min-h-[44px] px-4 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#101218] font-semibold shadow-sm'
                          : 'text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {angle.label}
                    </button>
                  );
                })}

                {mySeats.length > 0 && (
                  <>
                    <span className="h-6 w-px bg-white/12 mx-0.5" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => setFocusedSeatId(mySeats[mySeats.length - 1].id)}
                      className="min-h-[44px] px-3.5 rounded-xl border border-white/15 bg-white/8 hover:bg-white/15 text-[var(--text-primary)] text-xs font-medium cursor-pointer"
                    >
                      Ver desde tu campo
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/checkout/${data.showtime.id}`)}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--accent-gold)] hover:bg-[var(--accent-gold-hover)] text-[var(--accent-gold-ink)] text-xs font-semibold cursor-pointer"
                    >
                      Continuar al pago · {formatCRC(subtotalCrc)}
                    </button>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#0e1017]/92 backdrop-blur-md border border-white/18 px-3 py-2 shadow-2xl max-w-full">
              <button
                type="button"
                onClick={() => setFocusedSeatId(null)}
                className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                ← Volver a la sala
              </button>

              <div className="flex items-center gap-1 border-x border-white/10 px-2.5">
                <button
                  type="button"
                  onClick={() => handleStepRowSeat(-1)}
                  aria-label="Campo a la izquierda"
                  className="min-h-[40px] min-w-[36px] rounded-lg hover:bg-white/10 text-sm text-[var(--text-primary)] cursor-pointer"
                >
                  ‹
                </button>
                <div className="px-2 text-center">
                  <p className="font-mono-tabular text-xs font-semibold tracking-wide text-[var(--text-primary)]">
                    FILA {focusedSeat.rowLabel} · CAMPO {String(focusedSeat.colNumber).padStart(2, '0')}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {focusedSeat.seatType === 'vip'
                      ? 'VIP'
                      : focusedSeat.seatType === 'accessible'
                        ? 'Accesible'
                        : 'Estándar'}{' '}
                    · <span className="font-mono-tabular text-[var(--accent-gold)]">{formatCRC(focusedSeat.priceCrc)}</span> · Arrastra para mirar 360°
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleStepRowSeat(1)}
                  aria-label="Campo a la derecha"
                  className="min-h-[40px] min-w-[36px] rounded-lg hover:bg-white/10 text-sm text-[var(--text-primary)] cursor-pointer"
                >
                  ›
                </button>
              </div>

              {focusedSeat.status === 'available' && (
                <button
                  type="button"
                  disabled={pendingSeatId === focusedSeat.id}
                  onClick={() => void handleToggleSeatHold(focusedSeat)}
                  className="min-h-[44px] px-4 rounded-xl bg-white text-[#111218] hover:bg-[#f4e4c1] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {pendingSeatId === focusedSeat.id ? 'Apartando...' : 'Apartar campo'}
                </button>
              )}

              {focusedSeat.status === 'mine' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pendingSeatId === focusedSeat.id}
                    onClick={() => void handleToggleSeatHold(focusedSeat)}
                    className="min-h-[44px] px-3 rounded-xl border border-white/20 bg-white/8 hover:bg-[#3a1a1d] text-xs text-[var(--text-primary)] cursor-pointer"
                  >
                    Quitar
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/checkout/${data.showtime.id}`)}
                    className="min-h-[44px] px-4 rounded-xl bg-[var(--accent-gold)] hover:bg-[var(--accent-gold-hover)] text-[var(--accent-gold-ink)] text-xs font-semibold cursor-pointer"
                  >
                    Pagar ({mySeats.length}) · {formatCRC(subtotalCrc)}
                  </button>
                </div>
              )}

              {focusedSeat.status === 'held' && (
                <span className="min-h-[44px] inline-flex items-center px-3.5 rounded-xl bg-[#2a2216] border border-[#6b522c] text-xs text-[#e6c48c]">
                  Apartado por otra persona
                </span>
              )}

              {focusedSeat.status === 'sold' && (
                <span className="min-h-[44px] inline-flex items-center px-3.5 rounded-xl bg-[#1a1c24] border border-white/10 text-xs text-[var(--text-secondary)]">
                  Campo ocupado
                </span>
              )}
            </div>
          )}
        </div>

        {/* Slide-over Booking Summary Drawer */}
        {drawerOpen && (
          <div className="absolute inset-0 z-30 flex justify-end bg-black/45 backdrop-blur-[2px]">
            <div
              className="fixed inset-0"
              aria-hidden="true"
              onClick={() => setDrawerOpen(false)}
            />
            <aside
              aria-label="Resumen de campos seleccionados"
              className="relative z-10 h-full w-full max-w-sm border-l border-white/12 bg-[#111218]/96 backdrop-blur-xl p-5 flex flex-col justify-between overflow-y-auto shadow-2xl"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                      Tus campos
                    </h2>
                    <p className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                      {mySeats.length} / {MAX_SEATS_PER_ORDER} seleccionados
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--border-subtle)] text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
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
                  <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-5 text-center text-sm text-[var(--text-secondary)]">
                    Toca cualquier butaca disponible en la sala 3D para seleccionarla al instante.
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)]">
                    {mySeats.map((seat) => (
                      <li key={seat.id} className="flex items-center justify-between gap-2 px-3.5 py-2 text-sm">
                        <div>
                          <span className="font-mono-tabular font-semibold text-[var(--accent-gold)]">
                            {seat.code}
                          </span>
                          <span className="ml-2 text-xs text-[var(--text-secondary)]">
                            {seat.seatType === 'vip'
                              ? 'VIP'
                              : seat.seatType === 'accessible'
                                ? 'Accesible'
                                : 'Estándar'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tabular text-sm">{formatCRC(seat.priceCrc)}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerOpen(false);
                              setFocusedSeatId(seat.id);
                            }}
                            className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--border-strong)] px-2 text-xs text-[var(--text-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)] cursor-pointer"
                          >
                            POV
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleSeatHold(seat)}
                            className="min-h-[44px] rounded-lg px-2 text-xs text-[var(--text-secondary)] hover:text-[var(--status-error)] cursor-pointer"
                          >
                            Quitar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3.5 space-y-2 text-xs text-[var(--text-secondary)]">
                  <p className="font-medium text-[var(--text-primary)]">Guía de butacas</p>
                  <div className="grid grid-cols-2 gap-2">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-[#54c794]" />
                      Estándar ({formatCRC(data.showtime.basePriceCrc)})
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-[#b18ae8]" />
                      VIP ({formatCRC(Math.round(data.showtime.basePriceCrc * vipMultiplier))})
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-[#5db5e6]" />
                      Accesible
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-[#f5c062]" />
                      Tu selección
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-[#8c6f42]" />
                      Apartado
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-[#cc434b]" />
                      No disponible
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4 mt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-[var(--text-secondary)]">Subtotal</span>
                  <span className="font-mono-tabular text-xl font-semibold text-[var(--text-primary)]">
                    {formatCRC(subtotalCrc)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={mySeats.length === 0}
                  onClick={() => navigate(`/checkout/${data.showtime.id}`)}
                  className="btn-primary w-full text-sm"
                >
                  Continuar al pago
                </button>
                {mySeats.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearSelection()}
                    className="btn-secondary w-full text-sm"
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
    <Layout wide>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-[var(--border-subtle)] pb-4">
          <div>
            <Link
              to="/"
              className="inline-flex items-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-gold)] mb-1"
            >
              Volver a cartelera
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
                {data.movie.title}
              </h1>
              <span className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-gold)]">
                {data.showtime.format}
              </span>
            </div>
            <p className="mt-1 text-sm text-[var(--text-secondary)] capitalize">
              {formatCostaRicaDateLong(data.showtime.startsAt)} ·{' '}
              <span className="font-mono-tabular text-[var(--text-primary)]">
                {formatCostaRicaTime(data.showtime.startsAt)}
              </span>{' '}
              · {data.hall.name}
            </p>
          </div>

          <button type="button" onClick={() => setViewMode('3d')} className="btn-primary text-sm">
            Volver a la sala 3D
          </button>
        </div>

        {notice && (
          <div
            role="alert"
            className="rounded-xl border border-[#6b3135] bg-[var(--status-error-bg)] px-4 py-3 text-sm text-[#f5c2c4] flex items-center justify-between"
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-xs underline cursor-pointer">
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

          <aside className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Tus campos
              </h2>
              <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                {mySeats.length} / {MAX_SEATS_PER_ORDER}
              </span>
            </div>

            <HoldTimerBanner
              expiresAt={data.holdExpiresAt}
              clockOffsetMs={clockOffsetMs}
              onExpired={handleTimerExpired}
            />

            {mySeats.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Selecciona tus campos en el mapa o vuelve a la sala 3D para ver las butacas y el ángulo de pantalla.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)]">
                {mySeats.map((seat) => (
                  <li key={seat.id} className="flex items-center justify-between px-3.5 py-2 text-sm">
                    <span className="font-mono-tabular font-semibold text-[var(--accent-gold)]">
                      {seat.code}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular">{formatCRC(seat.priceCrc)}</span>
                      <button
                        type="button"
                        onClick={() => void handleToggleSeatHold(seat)}
                        className="min-h-[44px] px-2 text-xs text-[var(--text-secondary)] hover:text-[var(--status-error)] cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-[var(--text-secondary)]">Subtotal</span>
                <span className="font-mono-tabular text-xl font-semibold">{formatCRC(subtotalCrc)}</span>
              </div>
              <button
                type="button"
                disabled={mySeats.length === 0}
                onClick={() => navigate(`/checkout/${data.showtime.id}`)}
                className="btn-primary w-full text-sm"
              >
                Continuar al pago
              </button>
              {mySeats.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearSelection()}
                  className="btn-secondary w-full text-sm"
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
