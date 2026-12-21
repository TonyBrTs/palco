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
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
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
          // Preserve locally confirmed 'mine' seats; other clients' holds appear as 'held'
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

  // If the seat currently used for POV is deselected or released, exit POV cleanly
  useEffect(() => {
    if (povSeatId && !mySeats.some((s) => s.id === povSeatId)) {
      setPovSeatId(mySeats[0]?.id ?? null);
    }
  }, [mySeats, povSeatId]);

  // Allow Escape key to exit Seat POV mode cleanly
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
                <span className="rounded border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-gold)]">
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

            <div className="flex flex-wrap items-center gap-2">
              {/* Live WS badge */}
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs ${
                  socketState === 'connected'
                    ? 'border-[#254d38] bg-[var(--status-ok-bg)] text-[#9ae0bb]'
                    : 'border-[#5a4526] bg-[#241d12] text-[#e6c48c]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    socketState === 'connected' ? 'bg-[var(--status-ok)]' : 'bg-[var(--accent-gold)] animate-pulse'
                  }`}
                />
                {socketState === 'connected' ? 'En vivo' : 'Reconectando...'}
              </span>

              {/* 3D / 2D toggle */}
              <div
                className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-1"
                role="group"
                aria-label="Modo de vista de la sala"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === '3d'}
                  onClick={() => setViewMode('3d')}
                  className={`min-h-[44px] px-3.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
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
                  className={`min-h-[44px] px-3.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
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
              className={`rounded-lg border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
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
                <div className="space-y-3">
                  {/* Camera controls & POV toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: 'overview', label: 'Vista general' },
                          { id: 'front', label: 'Desde frente' },
                          { id: 'back', label: 'Desde atrás' },
                        ] as const
                      ).map((preset) => {
                        const active = !povSeatId && cameraPreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setPovSeatId(null);
                              setCameraPreset(preset.id);
                            }}
                            className={`min-h-[44px] px-3.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--accent-gold)] bg-[#261f14] text-[var(--accent-gold)]'
                                : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {povSeatId ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {mySeats.length > 1 && (
                          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                            <span>Campo POV:</span>
                            <select
                              value={povSeatId}
                              onChange={(e) => setPovSeatId(Number(e.target.value))}
                              className="min-h-[44px] rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 text-xs font-mono-tabular text-[var(--text-primary)]"
                            >
                              {mySeats.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.code}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <button
                          type="button"
                          onClick={() => setPovSeatId(null)}
                          className="btn-primary text-xs py-2 px-3.5"
                        >
                          Volver a la vista de sala
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={mySeats.length === 0}
                        onClick={() => mySeats[0] && setPovSeatId(mySeats[0].id)}
                        className="btn-secondary text-xs min-h-[44px] py-2 px-3.5"
                      >
                        {mySeats.length > 0
                          ? `Ver desde mi campo (${mySeats[0].code})`
                          : 'Selecciona un campo para ver su vista POV'}
                      </button>
                    )}
                  </div>

                  {/* 3D Canvas stage */}
                  <div className="relative h-[420px] sm:h-[520px] lg:h-[560px] w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#0b0b0e]">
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

                    {/* Subtle floating status HUD inside canvas */}
                    <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
                      <div className="rounded-md bg-[#0f0f11]/85 border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
                        {povSeatId ? (
                          <span>
                            Vista en primera persona desde{' '}
                            <strong className="font-mono-tabular text-[var(--accent-gold)]">
                              {mySeats.find((s) => s.id === povSeatId)?.code}
                            </strong>{' '}
                            (arrastra para girar la vista)
                          </span>
                        ) : (
                          <span>Arrastra para rotar · Rueda para acercar · Toca un campo para apartarlo</span>
                        )}
                      </div>

                      {hoveredSeat && (
                        <div className="rounded-md bg-[#0f0f11]/92 border border-[var(--border-strong)] px-3 py-1.5 text-xs">
                          <span className="font-mono-tabular font-semibold text-[var(--accent-gold)]">
                            {hoveredSeat.code}
                          </span>
                          <span className="mx-1.5 text-[var(--border-strong)]">·</span>
                          <span className="text-[var(--text-primary)]">
                            {hoveredSeat.seatType === 'vip'
                              ? 'VIP'
                              : hoveredSeat.seatType === 'accessible'
                                ? 'Accesible'
                                : 'Estándar'}
                          </span>
                          <span className="mx-1.5 text-[var(--border-strong)]">·</span>
                          <span className="font-mono-tabular text-[var(--text-primary)]">
                            {hoveredSeat.status === 'sold'
                              ? 'Ocupado'
                              : hoveredSeat.status === 'held'
                                ? 'Apartado'
                                : formatCRC(hoveredSeat.priceCrc)}
                          </span>
                        </div>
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
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[var(--seat-standard)] border border-[#50596c]" />
                  Estándar ({formatCRC(data.showtime.basePriceCrc)})
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[var(--seat-vip)] border border-[#9e3f54]" />
                  VIP ({formatCRC(Math.round(data.showtime.basePriceCrc * vipMultiplier))})
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[var(--seat-accessible)] border border-[#5ba3e0]" />
                  Accesible
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[var(--seat-mine)] border border-[#f5c879]" />
                  Tu selección
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[var(--seat-held)] border border-[#8c734b]" />
                  Apartado
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm bg-[var(--seat-sold)] border border-[#2f313b]" />
                  Ocupado
                </span>
              </div>
            </div>

            {/* Right / Bottom Booking Summary Panel */}
            <aside className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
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
                <div className="rounded-lg border border-dashed border-[var(--border-subtle)] p-5 text-center text-sm text-[var(--text-secondary)]">
                  Toca cualquier campo disponible en la sala para apartarlo temporalmente por 7 minutos.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)]">
                  {mySeats.map((seat) => (
                    <li key={seat.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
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

                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-sm text-[var(--text-primary)]">
                          {formatCRC(seat.priceCrc)}
                        </span>
                        {viewMode === '3d' && (
                          <button
                            type="button"
                            onClick={() => setPovSeatId(seat.id)}
                            title={`Ver desde ${seat.code}`}
                            className="min-h-[44px] min-w-[44px] rounded-md border border-[var(--border-strong)] px-2.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)] cursor-pointer"
                          >
                            POV
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleSeatClick(seat)}
                          aria-label={`Quitar campo ${seat.code}`}
                          className="min-h-[44px] rounded-md px-2.5 text-xs text-[var(--text-secondary)] hover:text-[var(--status-error)] cursor-pointer"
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
