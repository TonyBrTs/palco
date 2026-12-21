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
import type { CameraPreset } from '../components/theater/TheaterScene3D.js';
import { ApiError, api } from '../lib/api.js';
import { formatCostaRicaDateLong, formatCostaRicaTime } from '../lib/session.js';
import { useShowtimeSocket } from '../lib/useShowtimeSocket.js';

const CAMERA_VIEWS: Array<{ id: CameraPreset; label: string; hint: string }> = [
  { id: 'panoramic', label: 'Panorámica', hint: 'Vista amplia desde la parte alta' },
  { id: 'aerial', label: 'Vista aérea', hint: 'Ideal para elegir campos rápido' },
  { id: 'vip', label: 'Zona VIP', hint: 'Enfoque en filas VIP' },
  { id: 'front', label: 'Desde pantalla', hint: 'Mirando hacia la gradería' },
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
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('panoramic');
  const [povSeatId, setPovSeatId] = useState<number | null>(null);
  const [hoveredSeat, setHoveredSeat] = useState<SeatWithStatus | null>(null);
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
          if (change.status === 'sold') {
            return { ...seat, status: 'sold' as const };
          }
          if (change.status === 'available') {
            return { ...seat, status: 'available' as const };
          }
          if (seat.status === 'mine') {
            return seat;
          }
          return { ...seat, status: 'held' as const };
        });

        const hasMine = nextSeats.some((s) => s.status === 'mine');
        if (!hasMine) {
          nextExpiresAt = null;
        }

        return {
          ...prev,
          holdExpiresAt: nextExpiresAt,
          seats: nextSeats,
        };
      });
    },
    [validId]
  );

  const socketState = useShowtimeSocket(validId, handleWsEvent, () => {
    void loadShowtime();
  });

  const mySeats = useMemo(
    () => (data ? data.seats.filter((s) => s.status === 'mine') : []),
    [data]
  );

  // Pick a prime center seat as POV preview when the user hasn't picked a seat yet
  const previewCenterSeat = useMemo(() => {
    if (!data || data.seats.length === 0) return null;
    const midRow = Math.floor(data.hall.rowsCount / 2);
    const midCol = Math.floor(data.hall.colsCount / 2);
    return (
      data.seats.find((s) => s.gridY === midRow && s.gridX === midCol) ??
      data.seats[Math.floor(data.seats.length / 2)]
    );
  }, [data]);

  const activePovSeat = useMemo(
    () => (povSeatId && data ? data.seats.find((s) => s.id === povSeatId) ?? null : null),
    [povSeatId, data]
  );

  // Escape exits POV smoothly
  useEffect(() => {
    if (!povSeatId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPovSeatId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [povSeatId]);

  const vipMultiplier = useMemo(() => {
    const vipSeat = data?.seats.find((s) => s.seatType === 'vip');
    return vipSeat?.priceMultiplier ?? 1.5;
  }, [data]);

  const subtotalCrc = useMemo(
    () => mySeats.reduce((sum, s) => sum + s.priceCrc, 0),
    [mySeats]
  );

  const handleSeatClick = async (seat: SeatWithStatus) => {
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
          const stillHasMine = nextSeats.some((s) => s.status === 'mine');
          return {
            ...prev,
            holdExpiresAt: stillHasMine ? prev.holdExpiresAt : null,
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
      setPovSeatId(null);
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
    setPovSeatId(null);
    void loadShowtime();
  }, [loadShowtime]);

  const handleCyclePov = (dir: -1 | 1) => {
    if (mySeats.length <= 1 || !povSeatId) return;
    const idx = mySeats.findIndex((s) => s.id === povSeatId);
    const nextIdx = ((idx === -1 ? 0 : idx) + dir + mySeats.length) % mySeats.length;
    setPovSeatId(mySeats[nextIdx].id);
  };

  const povTriggerSeat = mySeats[0] ?? previewCenterSeat;

  return (
    <Layout wide>
      {loading && <LoadingState message="Preparando la sala 3D y disponibilidad en vivo..." />}

      {!loading && error && (
        <ErrorState
          title="No encontramos esta función"
          message={error}
          actionLabel="Volver a cartelera"
          onRetry={() => navigate('/')}
        />
      )}

      {!loading && !error && data && (
        <div className="space-y-5">
          {/* Top context bar */}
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

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                  socketState === 'connected'
                    ? 'border-[#254d38] bg-[var(--status-ok-bg)] text-[#9ae0bb]'
                    : 'border-[#5a4526] bg-[#241d12] text-[#e6c48c]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    socketState === 'connected'
                      ? 'bg-[var(--status-ok)]'
                      : 'bg-[var(--accent-gold)] animate-pulse'
                  }`}
                />
                {socketState === 'connected' ? 'En vivo' : 'Reconectando...'}
              </span>

              <div
                className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-1"
                role="group"
                aria-label="Modo de vista de la sala"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === '3d'}
                  onClick={() => setViewMode('3d')}
                  className={`min-h-[44px] px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    viewMode === '3d'
                      ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-ink)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Vista 3D
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === '2d'}
                  onClick={() => {
                    setPovSeatId(null);
                    setViewMode('2d');
                  }}
                  className={`min-h-[44px] px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    viewMode === '2d'
                      ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-ink)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Mapa 2D
                </button>
              </div>
            </div>
          </div>

          {notice && (
            <div
              role="alert"
              className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
                notice.kind === 'error'
                  ? 'border-[#6b3135] bg-[var(--status-error-bg)] text-[#f5c2c4]'
                  : 'border-[#5a4526] bg-[#211b12] text-[var(--text-primary)]'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          )}

          {/* Main Stage + Booking Tray */}
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 items-start">
            <div className="space-y-4">
              {viewMode === '3d' ? (
                <div className="relative h-[470px] sm:h-[560px] lg:h-[600px] w-full overflow-hidden rounded-2xl border border-[var(--border-strong)]/80 bg-[#09090d] shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
                  <TheaterCanvasWrapper
                    layout={data.hall.layout}
                    rowsCount={data.hall.rowsCount}
                    colsCount={data.hall.colsCount}
                    movieTitle={data.movie.title}
                    seats={data.seats}
                    cameraPreset={cameraPreset}
                    povSeatId={povSeatId}
                    onSeatClick={handleSeatClick}
                    onSeatHover={setHoveredSeat}
                    fallback2D={
                      <SeatMap2D
                        layout={data.hall.layout}
                        seats={data.seats}
                        pendingSeatId={pendingSeatId}
                        onSeatClick={handleSeatClick}
                      />
                    }
                  />

                  {/* Top floating HUD: active camera hint + hover seat badge */}
                  <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 flex flex-wrap items-start justify-between gap-2">
                    <div className="rounded-full bg-[#0f0f14]/82 backdrop-blur-md border border-white/10 px-3.5 py-1.5 text-xs text-[var(--text-secondary)]">
                      {activePovSeat ? (
                        <span>
                          Vista desde el campo{' '}
                          <strong className="font-mono-tabular text-[var(--accent-gold)]">
                            {activePovSeat.code}
                          </strong>{' '}
                          · Arrastra suavemente para mirar hacia los lados
                        </span>
                      ) : (
                        <span>
                          <strong className="text-[var(--text-primary)]">
                            {CAMERA_VIEWS.find((v) => v.id === cameraPreset)?.label}
                          </strong>{' '}
                          · Toca un campo para apartarlo o cambia de vista abajo
                        </span>
                      )}
                    </div>

                    {hoveredSeat && (
                      <div className="rounded-full bg-[#111117]/92 backdrop-blur-md border border-[var(--accent-gold)]/50 px-3.5 py-1.5 text-xs flex items-center gap-2 shadow-lg">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              hoveredSeat.status === 'mine'
                                ? '#efb252'
                                : hoveredSeat.status === 'sold'
                                  ? '#454858'
                                  : hoveredSeat.status === 'held'
                                    ? '#755f3b'
                                    : hoveredSeat.seatType === 'vip'
                                      ? '#b53b57'
                                      : hoveredSeat.seatType === 'accessible'
                                        ? '#479ae6'
                                        : '#61779e',
                          }}
                        />
                        <span className="font-mono-tabular font-semibold text-[var(--accent-gold)]">
                          {hoveredSeat.code}
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {hoveredSeat.seatType === 'vip'
                            ? 'VIP'
                            : hoveredSeat.seatType === 'accessible'
                              ? 'Accesible'
                              : 'Estándar'}
                        </span>
                        <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                          {hoveredSeat.status === 'sold'
                            ? 'Ocupado'
                            : hoveredSeat.status === 'held'
                              ? 'Apartado'
                              : formatCRC(hoveredSeat.priceCrc)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Bottom floating curated camera switcher dock */}
                  <div className="absolute bottom-3.5 inset-x-3 flex justify-center">
                    <div
                      className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-[#0e0f14]/88 backdrop-blur-md border border-white/12 p-1.5 shadow-xl"
                      role="group"
                      aria-label="Vistas de cámara de la sala"
                    >
                      {CAMERA_VIEWS.map((view) => {
                        const active = !povSeatId && cameraPreset === view.id;
                        return (
                          <button
                            key={view.id}
                            type="button"
                            title={view.hint}
                            aria-pressed={active}
                            onClick={() => {
                              setPovSeatId(null);
                              setCameraPreset(view.id);
                            }}
                            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                              active
                                ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-ink)] font-semibold shadow-sm'
                                : 'text-[var(--text-secondary)] hover:bg-white/8 hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {view.label}
                          </button>
                        );
                      })}

                      <span className="hidden sm:inline-block h-6 w-px bg-white/12 mx-0.5" aria-hidden="true" />

                      {povSeatId ? (
                        <div className="flex items-center gap-1">
                          {mySeats.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleCyclePov(-1)}
                              aria-label="Campo anterior en vista POV"
                              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/8 text-[var(--text-primary)] hover:bg-white/15 text-sm cursor-pointer"
                            >
                              ‹
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPovSeatId(null)}
                            className="min-h-[44px] px-3.5 rounded-xl bg-[var(--accent-gold)] text-[var(--accent-gold-ink)] text-xs font-semibold cursor-pointer"
                          >
                            Salir de POV ({activePovSeat?.code})
                          </button>
                          {mySeats.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleCyclePov(1)}
                              aria-label="Siguiente campo en vista POV"
                              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/8 text-[var(--text-primary)] hover:bg-white/15 text-sm cursor-pointer"
                            >
                              ›
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!povTriggerSeat}
                          onClick={() => povTriggerSeat && setPovSeatId(povTriggerSeat.id)}
                          className="min-h-[44px] px-3.5 rounded-xl border border-[var(--accent-gold)]/55 bg-[#241c10]/90 text-[var(--accent-gold)] hover:bg-[#332714] text-xs font-medium transition-colors cursor-pointer disabled:opacity-45"
                        >
                          {mySeats.length > 0
                            ? `Vista desde ${mySeats[0].code}`
                            : povTriggerSeat
                              ? `Probar vista (${povTriggerSeat.code})`
                              : 'Vista POV'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <SeatMap2D
                  layout={data.hall.layout}
                  seats={data.seats}
                  pendingSeatId={pendingSeatId}
                  onSeatClick={handleSeatClick}
                />
              )}

              {/* Semantic Legend */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[#3f4d66] border border-[#5f7294]" />
                  Estándar ({formatCRC(data.showtime.basePriceCrc)})
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[#8f2b42] border border-[#b53b57]" />
                  VIP ({formatCRC(Math.round(data.showtime.basePriceCrc * vipMultiplier))})
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[#2f85d4] border border-[#57abf7]" />
                  Accesible
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[#efb252] border border-[#ffd07d]" />
                  Tu selección
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[#755f3b] border border-[#9d8255]" />
                  Apartado
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[#21232d] border border-[#353847]" />
                  Ocupado
                </span>
              </div>
            </div>

            {/* Right / Bottom Booking Summary Panel */}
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
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-5 text-center text-sm text-[var(--text-secondary)]">
                  Toca cualquier campo disponible en la sala para apartarlo temporalmente por 7 minutos.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)]">
                  {mySeats.map((seat) => (
                    <li key={seat.id} className="flex items-center justify-between gap-2 px-3.5 py-2 text-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-tabular font-semibold text-[var(--accent-gold)]">
                          {seat.code}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {seat.seatType === 'vip'
                            ? 'VIP'
                            : seat.seatType === 'accessible'
                              ? 'Accesible'
                              : 'Estándar'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-tabular text-sm text-[var(--text-primary)] mr-1">
                          {formatCRC(seat.priceCrc)}
                        </span>
                        {viewMode === '3d' && (
                          <button
                            type="button"
                            onClick={() => setPovSeatId(seat.id)}
                            title={`Ver desde ${seat.code}`}
                            className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--border-strong)] px-2.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)] cursor-pointer"
                          >
                            POV
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleSeatClick(seat)}
                          aria-label={`Quitar campo ${seat.code}`}
                          className="min-h-[44px] rounded-lg px-2.5 text-xs text-[var(--text-secondary)] hover:text-[var(--status-error)] cursor-pointer"
                        >
                          Quitar
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-[var(--text-secondary)]">Subtotal estimado</span>
                  <span className="font-mono-tabular text-xl font-semibold text-[var(--text-primary)]">
                    {formatCRC(subtotalCrc)}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Podrás elegir tarifas de Niño o Adulto Mayor (20% descuento) en el siguiente paso.
                </p>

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
      )}
    </Layout>
  );
}
