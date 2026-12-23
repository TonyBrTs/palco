import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  MAX_SEATS_PER_ORDER,
  calculateSeatPriceCrc,
  formatCRC,
  type SeatWithStatus,
  type ShowtimeSeatsResponse,
  type TicketType,
  type WsServerEvent,
} from '@palco/shared';
import { Layout } from '../components/Layout.js';
import { ErrorState, LoadingState } from '../components/StatusViews.js';
import { BookingStepHeader } from '../components/booking/BookingStepHeader.js';
import {
  ConfirmationStepPanel,
  ConcessionsStepPanel,
  TicketsStepPanel,
  UserStepPanel,
} from '../components/booking/BookingStepsPanels.js';
import {
  createEmptyBookingDraft,
  type BookingDraft,
  type BookingStep,
} from '../components/booking/bookingTypes.js';
import { SeatMap2D } from '../components/theater/SeatMap2D.js';
import { TheaterCanvasWrapper } from '../components/theater/TheaterCanvasWrapper.js';
import type { CinemaViewAngle } from '../components/theater/TheaterScene3D.js';
import { SectionLabel } from '../components/ui/index.js';
import { ApiError, api } from '../lib/api.js';
import { frameElementInView, prefersReducedMotionNow } from '../lib/scrollFrame.js';
import {
  formatCostaRicaDateLong,
  formatCostaRicaTime,
  getSessionId,
  resetSessionId,
} from '../lib/session.js';
import { useShowtimeSocket } from '../lib/useShowtimeSocket.js';

const VIEW_ANGLES: Array<{ id: CinemaViewAngle; label: string }> = [
  { id: 'elevated', label: 'Vista alta' },
  { id: 'auditorium', label: 'Vista de sala' },
  { id: 'front', label: 'Desde frente' },
];

export function ShowtimeSeatPage() {
  const { showtimeId: rawId } = useParams();
  const navigate = useNavigate();
  const showtimeId = Number(rawId);
  const validId = Number.isInteger(showtimeId) && showtimeId > 0 ? showtimeId : null;

  const [data, setData] = useState<ShowtimeSeatsResponse | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [liveNowMs, setLiveNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Ephemeral 5-step booking wizard (never persisted; exiting releases holds & resets session)
  const [draft, setDraft] = useState<BookingDraft>(() => createEmptyBookingDraft());
  const [stepError, setStepError] = useState<string | null>(null);
  const [ticketTypes, setTicketTypes] = useState<Record<number, TicketType>>({});
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const hasActiveHoldsRef = useRef(false);
  const completedReservationRef = useRef(false);
  const stepPanelRef = useRef<HTMLDivElement>(null);

  // 3D / 2D seat selector UI state (Step 03)
  // Default to 2D on mobile/touch viewports for instant precision; 3D on desktop/tablet
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? '2d' : '3d'
  );
  const [viewAngle, setViewAngle] = useState<CinemaViewAngle>('elevated');
  const [focusedSeatId, setFocusedSeatId] = useState<number | null>(null);
  const [hoveredSeatId, setHoveredSeatId] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [pendingSeatId, setPendingSeatId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  // Reset booking state fresh and start cleanly at the top whenever entering a showtime
  useEffect(() => {
    completedReservationRef.current = false;
    setDraft(createEmptyBookingDraft());
    setTicketTypes({});
    setStepError(null);
    setSubmitError(null);
    setNotice(null);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [validId]);

  const hasLoadedShowtime = !loading && Boolean(data);

  // Frame the active step cleanly once data loads or when switching step / 3D-2D mode
  useEffect(() => {
    if (!hasLoadedShowtime) return;
    if (draft.step === 3 && viewMode === '3d') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      return;
    }
    window.requestAnimationFrame(() => {
      if (draft.step === 1) {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      } else {
        frameElementInView(stepPanelRef.current, { mode: 'top' });
      }
    });
  }, [hasLoadedShowtime, draft.step, viewMode]);

  // Release any held seats immediately on tab close, refresh, or SPA navigation away
  useEffect(() => {
    if (!validId) return;

    const releaseIfUnfinished = () => {
      if (completedReservationRef.current || !hasActiveHoldsRef.current) return;
      hasActiveHoldsRef.current = false;
      api.releaseAllHoldsOnExit(validId, getSessionId());
    };

    window.addEventListener('pagehide', releaseIfUnfinished);
    window.addEventListener('beforeunload', releaseIfUnfinished);

    return () => {
      window.removeEventListener('pagehide', releaseIfUnfinished);
      window.removeEventListener('beforeunload', releaseIfUnfinished);
      if (!completedReservationRef.current && hasActiveHoldsRef.current) {
        hasActiveHoldsRef.current = false;
        api.releaseAllHoldsOnExit(validId, getSessionId());
        resetSessionId();
      }
    };
  }, [validId]);

  const loadShowtime = useCallback(async () => {
    if (!validId) {
      setError('El identificador de la función no es válido.');
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const payload = await api.getShowtimeSeats(validId);
      const offset = Date.parse(payload.serverTime) - Date.now();
      setClockOffsetMs(offset);
      setLiveNowMs(Date.now() + offset);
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

  // Keep server-synced clock ticking so booking closes immediately if the showtime begins
  useEffect(() => {
    const id = window.setInterval(() => {
      setLiveNowMs(Date.now() + clockOffsetMs);
    }, 10_000);
    return () => window.clearInterval(id);
  }, [clockOffsetMs]);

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

  useEffect(() => {
    hasActiveHoldsRef.current = mySeats.length > 0;
  }, [mySeats.length]);

  const companionSet = useMemo(
    () => new Set(data?.hall.layout.companionSeatCodes ?? []),
    [data]
  );

  const hasVipSeats = useMemo(
    () => Boolean(data?.seats.some((s) => s.seatType === 'vip')),
    [data]
  );

  const targetTicketCount = Math.max(1, draft.generalCount + draft.reducedCount);

  // Pre-assign general / reduced ticket types from Step 02 to the held seats
  useEffect(() => {
    if (mySeats.length === 0) return;
    setTicketTypes((prev) => {
      const next: Record<number, TicketType> = {};
      let reducedRemaining = draft.reducedCount;
      mySeats.forEach((seat, idx) => {
        if (prev[seat.id]) {
          next[seat.id] = prev[seat.id];
          if (prev[seat.id] === 'reduced') reducedRemaining = Math.max(0, reducedRemaining - 1);
        } else if (idx >= draft.generalCount && reducedRemaining > 0) {
          next[seat.id] = 'reduced';
          reducedRemaining -= 1;
        } else {
          next[seat.id] = 'general';
        }
      });
      return next;
    });
  }, [mySeats, draft.generalCount, draft.reducedCount]);

  const lineItems = useMemo(() => {
    if (!data) return [];
    return mySeats.map((seat) => {
      const ticketType: TicketType = ticketTypes[seat.id] ?? 'general';
      const unitPriceCrc = calculateSeatPriceCrc(
        data.showtime.basePriceCrc,
        seat.priceMultiplier,
        ticketType
      );
      return { seat, ticketType, unitPriceCrc };
    });
  }, [data, mySeats, ticketTypes]);

  const subtotalCrc = useMemo(
    () => lineItems.reduce((sum, item) => sum + item.unitPriceCrc, 0),
    [lineItems]
  );

  const vipMultiplier = useMemo(() => {
    const vipSeat = data?.seats.find((s) => s.seatType === 'vip');
    return vipSeat?.priceMultiplier ?? 1.5;
  }, [data]);

  const isUserValid = useMemo(() => {
    const name = draft.buyerName.trim();
    const email = draft.buyerEmail.trim();
    return name.length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }, [draft.buyerName, draft.buyerEmail]);

  const maxReachableStep = useMemo<BookingStep>(() => {
    if (!isUserValid) return mySeats.length > 0 ? 3 : 1;
    if (draft.generalCount + draft.reducedCount === 0) return 2;
    if (mySeats.length !== targetTicketCount) return 3;
    return 5;
  }, [isUserValid, draft.generalCount, draft.reducedCount, mySeats.length, targetTicketCount]);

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

  const setStep = useCallback((nextStep: BookingStep) => {
    setStepError(null);
    setSubmitError(null);
    setDraft((prev) => ({ ...prev, step: nextStep }));
    window.scrollTo({ top: 0, behavior: prefersReducedMotionNow() ? 'auto' : 'smooth' });
  }, []);

  const handleContinueFromUser = () => {
    const name = draft.buyerName.trim();
    const email = draft.buyerEmail.trim();
    if (name.length < 2) {
      setStepError('Ingresa tu nombre completo para emitir la entrada.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStepError('Ingresa un correo electrónico válido.');
      return;
    }
    setStep(2);
  };

  const handleContinueFromTickets = async () => {
    const nextTarget = draft.generalCount + draft.reducedCount;
    if (nextTarget <= 0) {
      setStepError('Selecciona al menos una entrada para continuar.');
      return;
    }

    // If user lowered ticket quantity below currently held seats, release the excess holds cleanly
    if (validId && mySeats.length > nextTarget) {
      const excessSeats = mySeats.slice(nextTarget);
      const excessIds = new Set(excessSeats.map((s) => s.id));
      for (const s of excessSeats) {
        try {
          await api.releaseHold(validId, s.id);
        } catch {
          // Will reconcile on next refresh if needed
        }
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              seats: prev.seats.map((s) =>
                excessIds.has(s.id) ? { ...s, status: 'available' as const } : s
              ),
            }
          : prev
      );
    }

    setStep(3);
  };

  const handleContinueFromSeats = () => {
    if (mySeats.length < targetTicketCount) {
      const remaining = targetTicketCount - mySeats.length;
      setNotice({
        kind: 'info',
        text: `Te ${remaining === 1 ? 'falta elegir 1 asiento' : `faltan elegir ${remaining} asientos`} para completar tus ${targetTicketCount} ${targetTicketCount === 1 ? 'entrada' : 'entradas'}.`,
      });
      return;
    }
    setDrawerOpen(false);
    setFocusedSeatId(null);
    setStep(4);
  };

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
        const seatLimit = Math.min(targetTicketCount, MAX_SEATS_PER_ORDER);
        if (mySeats.length >= seatLimit) {
          setNotice({
            kind: 'info',
            text: `Solo puedes escoger ${seatLimit} ${seatLimit === 1 ? 'asiento' : 'asientos'} según las entradas elegidas. Quita uno para cambiarlo o ajusta la cantidad en 02. Entradas.`,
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
    setDraft((prev) => (prev.step > 3 ? { ...prev, step: 3 } : prev));
    void loadShowtime();
  }, [loadShowtime]);

  const handleConfirmPayment = async () => {
    if (!data || !validId || lineItems.length === 0 || submitting) return;
    setSubmitError(null);

    const trimmedName = draft.buyerName.trim();
    const trimmedEmail = draft.buyerEmail.trim();
    if (trimmedName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setStepError('Completa tu nombre y correo electrónico antes de confirmar el pago.');
      setStep(1);
      return;
    }

    setSubmitting(true);
    try {
      const reservation = await api.createReservation({
        showtimeId: data.showtime.id,
        buyerName: trimmedName,
        buyerEmail: trimmedEmail,
        seats: lineItems.map((item) => ({
          seatId: item.seat.id,
          ticketType: item.ticketType,
        })),
        simulateFailure,
      });

      completedReservationRef.current = true;
      hasActiveHoldsRef.current = false;
      resetSessionId();
      const tokenQuery = reservation.accessToken
        ? `?t=${encodeURIComponent(reservation.accessToken)}`
        : '';
      navigate(`/entrada/${reservation.code}${tokenQuery}`, {
        replace: true,
        state: { reservation },
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'HOLD_EXPIRED') {
        setNotice({ kind: 'error', text: err.message });
        setStep(3);
        void loadShowtime();
      } else {
        setSubmitError(
          err instanceof Error ? err.message : 'No pudimos procesar el pago. Intenta nuevamente.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSeatHoldRef = useRef(handleToggleSeatHold);
  toggleSeatHoldRef.current = handleToggleSeatHold;

  const handleSeatHover3D = useCallback((seat: SeatWithStatus | null) => {
    setHoveredSeatId(seat?.id ?? null);
  }, []);

  const handleSeatSelect3D = useCallback((seat: SeatWithStatus) => {
    if (seat.status === 'available' || seat.status === 'mine') {
      void toggleSeatHoldRef.current(seat);
    } else if (seat.status === 'sold') {
      setNotice({ kind: 'info', text: `La butaca ${seat.code} ya está ocupada.` });
    } else if (seat.status === 'held') {
      setNotice({ kind: 'info', text: `La butaca ${seat.code} está apartada por otra persona.` });
    }
  }, []);

  const handleStepRowSeat = (delta: -1 | 1) => {
    if (!data || !focusedSeat) return;
    const rowSeats = data.seats
      .filter((s) => s.rowLabel === focusedSeat.rowLabel && s.status !== 'disabled')
      .sort((a, b) => a.gridX - b.gridX);
    const idx = rowSeats.findIndex((s) => s.id === focusedSeat.id);
    const next = rowSeats[idx + delta];
    if (next) {
      setFocusedSeatId(next.id);
    }
  };

  if (loading) {
    return (
      <Layout theme="sala">
        <LoadingState message="Preparando la sala y disponibilidad en vivo..." />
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

  const dateTimeLabel = `${formatCostaRicaDateLong(data.showtime.startsAt)} · ${formatCostaRicaTime(data.showtime.startsAt)}`;
  const isShowtimeStarted = Date.parse(data.showtime.startsAt) <= liveNowMs;

  if (isShowtimeStarted) {
    return (
      <Layout theme="sala">
        <div className="mx-auto max-w-xl py-10 sm:py-16">
          <div className="palco-step-enter rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] border-l-[3px] border-l-[var(--vermilion)] bg-[var(--elevated)] p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <SectionLabel>VENTA CERRADA</SectionLabel>
              <h1 className="font-display text-[26px] sm:text-[32px] leading-tight text-[var(--paper)]">
                Esta función ya comenzó
              </h1>
              <p className="text-[15px] text-[var(--on-dark-secondary)] leading-relaxed">
                La compra de entradas para{' '}
                <strong className="text-[var(--paper)]">{data.movie.title}</strong> ({data.showtime.format} · {data.hall.name} ·{' '}
                <span className="capitalize">{dateTimeLabel}</span>) cerró al iniciar la proyección.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                to="/#programacion"
                className="btn-primary w-full sm:w-auto uppercase tracking-[0.06em] text-[13px]"
              >
                Ver otros horarios
              </Link>
              <Link
                to="/"
                className="btn-secondary w-full sm:w-auto uppercase tracking-[0.06em] text-[13px]"
              >
                Volver a cartelera
              </Link>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  const describeSeatType = (seat: SeatWithStatus): string => {
    if (companionSet.has(seat.code)) return 'Acompañante';
    if (seat.seatType === 'vip') return 'VIP · Cuero';
    if (seat.seatType === 'accessible') return 'Silla de Ruedas';
    return 'Estándar';
  };

  if (draft.step === 3 && viewMode === '3d') {
    return (
      <div className="theme-sala relative h-dvh w-full overflow-hidden bg-[var(--carbon)] text-[var(--paper)] select-none flex flex-col">
        <div className="relative z-30 shrink-0">
          <BookingStepHeader
            compact
            currentStep={3}
            maxReachableStep={maxReachableStep}
            expiresAt={data.holdExpiresAt}
            clockOffsetMs={clockOffsetMs}
            movieTitle={data.movie.title}
            hallName={data.hall.name}
            format={data.showtime.format}
            dateTimeLabel={dateTimeLabel}
            onStepClick={setStep}
            onExpired={handleTimerExpired}
          />
        </div>

        <div className="relative flex-1 min-h-0 w-full">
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
                  colsCount={data.hall.colsCount}
                  pendingSeatId={pendingSeatId}
                  onSeatClick={handleToggleSeatHold}
                />
              </div>
            }
          />

          <div className="pointer-events-none absolute top-3 inset-x-3 sm:top-4 sm:inset-x-5 z-20 flex items-start justify-between gap-2 sm:gap-4">
            <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2 min-w-0 max-w-[56vw] sm:max-w-md">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 sm:px-3.5 rounded-[var(--radius-sm)] bg-[var(--carbon)]/95 border border-[var(--on-dark-border-strong)] font-mono-tabular text-[11px] sm:text-[12px] uppercase tracking-[0.08em] text-[var(--paper)] hover:border-[var(--vermilion)] active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <span aria-hidden="true">←</span>
                  <span>Entradas</span>
                </button>

                <span className="hidden md:inline-flex items-center gap-2.5 px-3 min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--carbon)]/92 border border-[var(--on-dark-border)]">
                  <span className="font-display text-[17px] leading-none tracking-[-0.02em] text-[var(--paper)]">
                    PALCO<span className="text-[var(--vermilion)]">.</span>
                  </span>
                  <span aria-hidden="true" className="h-3.5 w-px bg-[var(--on-dark-border)]" />
                  <span className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[var(--on-dark-muted)]">
                    {data.hall.name}
                  </span>
                </span>
              </div>

              <div className="rounded-[var(--radius-sm)] bg-[var(--carbon)]/94 border border-[var(--on-dark-border)] border-l-[3px] border-l-[var(--vermilion)] px-3 sm:px-3.5 py-2">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-[14px] sm:text-[19px] leading-[1.08] text-[var(--paper)] truncate">
                    {data.movie.title}
                  </h1>
                  <span className="hidden sm:inline-flex shrink-0 rounded-[var(--radius-sm)] border border-[var(--vermilion)]/65 bg-[var(--vermilion)]/15 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--paper)]">
                    {data.showtime.format}
                  </span>
                </div>
                <p className="font-mono-tabular text-[10px] sm:text-[11px] text-[var(--on-dark-secondary)] mt-0.5 truncate">
                  <span className="hidden sm:inline capitalize">{dateTimeLabel} · </span>
                  <span className="text-[#3BE092] font-semibold">
                    {mySeats.length} / {targetTicketCount}{' '}
                    {targetTicketCount === 1 ? 'asiento' : 'asientos'}
                  </span>
                </p>
              </div>
            </div>

            <div className="pointer-events-auto flex flex-col sm:flex-row items-end sm:items-center justify-end gap-1.5 sm:gap-2 shrink-0">
              <span
                className={`${
                  socketState === 'connected' ? 'hidden lg:inline-flex' : 'inline-flex'
                } items-center gap-2 min-h-[44px] rounded-[var(--radius-sm)] border px-3 font-mono-tabular text-[11px] uppercase tracking-[0.1em] bg-[var(--carbon)]/95 ${
                  socketState === 'connected'
                    ? 'border-[var(--on-dark-border)] text-[var(--on-dark-secondary)]'
                    : 'border-[var(--vermilion)]/70 text-[#FF8A75]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    socketState === 'connected' ? 'bg-[#6CC494]' : 'bg-[var(--vermilion)]'
                  }`}
                />
                {socketState === 'connected' ? 'En vivo' : 'Reconectando'}
              </span>

              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className="min-h-[44px] px-3 sm:px-3.5 rounded-[var(--radius-sm)] bg-[var(--carbon)]/95 border border-[var(--on-dark-border-strong)] font-mono-tabular text-[11px] sm:text-[12px] uppercase tracking-[0.08em] text-[var(--paper)] hover:bg-[var(--elevated)] hover:border-[var(--paper)] active:scale-95 transition-all cursor-pointer whitespace-nowrap"
              >
                Mapa 2D
              </button>

              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                className={`min-h-[44px] px-3 sm:px-4 rounded-[var(--radius-sm)] text-[11px] sm:text-[12px] font-bold uppercase tracking-[0.06em] active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 sm:gap-2 border whitespace-nowrap ${
                  mySeats.length > 0
                    ? 'bg-[var(--vermilion)] text-white border-[var(--vermilion)] hover:bg-[var(--vermilion-hover)]'
                    : 'bg-[var(--carbon)]/95 text-[var(--paper)] border-[var(--on-dark-border-strong)] hover:bg-[var(--elevated)] hover:border-[var(--paper)]'
                }`}
              >
                <span>Campos ({mySeats.length})</span>
                {mySeats.length > 0 && (
                  <span className="hidden sm:inline font-mono-tabular font-semibold">
                    · {formatCRC(subtotalCrc)}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Center-top hover readout & alert notices */}
          <div className="pointer-events-none absolute top-32 sm:top-24 inset-x-3 sm:inset-x-4 z-20 flex flex-col items-center gap-2">
            {notice && (
              <div
                role="alert"
                className={`palco-pop pointer-events-auto rounded-[var(--radius-sm)] border border-l-[3px] px-4 py-2.5 text-[13px] flex items-center gap-3 bg-[var(--carbon)] shadow-lg ${
                  notice.kind === 'error'
                    ? 'border-[var(--vermilion)] text-[var(--paper)]'
                    : 'border-[var(--on-dark-border-strong)] border-l-[var(--vermilion)] text-[var(--paper)]'
                }`}
              >
                <span>{notice.text}</span>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="inline-flex items-center min-h-[44px] px-2 font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--muted-paper)] hover:text-white underline cursor-pointer shrink-0"
                >
                  Cerrar
                </button>
              </div>
            )}

            {hoveredSeat && (
              <div className="palco-pop rounded-[var(--radius-sm)] bg-[var(--carbon)]/96 border border-[var(--on-dark-border-strong)] border-l-[3px] border-l-[var(--vermilion)] px-3.5 sm:px-4 py-2 text-[11px] sm:text-[12px] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 shadow-lg">
                <span className="font-mono-tabular font-semibold tracking-[0.06em] text-[var(--paper)]">
                  {hoveredSeat.code}
                </span>
                <span aria-hidden="true" className="text-[var(--vermilion)]">
                  ·
                </span>
                <span className="text-[var(--on-dark-secondary)]">
                  {describeSeatType(hoveredSeat)}
                </span>
                <span aria-hidden="true" className="text-[var(--on-dark-muted)]">
                  ·
                </span>
                <span className="font-mono-tabular text-[var(--paper)]">
                  {hoveredSeat.status === 'sold'
                    ? 'Ocupado'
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
          <div className="pointer-events-none absolute bottom-3 sm:bottom-5 inset-x-3 sm:inset-x-4 z-20 flex flex-col items-center gap-2">
            {!focusedSeat ? (
              <>
                {/* Synchronized Seat Legend Strip */}
                <div className="flex flex-wrap items-center justify-center gap-x-3.5 sm:gap-x-4 gap-y-1 rounded-[var(--radius-sm)] bg-[var(--carbon)]/94 border border-[var(--on-dark-border)] px-3 sm:px-4 py-1.5 font-mono-tabular text-[10px] sm:text-[11px] text-[var(--on-dark-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[1px] bg-[#64A3E8]" aria-hidden="true" />
                    Disponible
                  </span>
                  {hasVipSeats && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-[1px] bg-[#E3C382]" aria-hidden="true" />
                      VIP
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[1px] bg-[#3BE092]" aria-hidden="true" />
                    Tu selección
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[1px] bg-[#D94854]" aria-hidden="true" />
                    Ocupado
                  </span>
                </div>

                {/* Camera Angle & Continue Bar (clean 2-row stack on mobile, unified dock on desktop) */}
                <div
                  className="pointer-events-auto w-full sm:w-auto max-w-[540px] sm:max-w-none flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--carbon)]/96 border border-[var(--on-dark-border-strong)] p-1.5 shadow-xl"
                  role="group"
                  aria-label="Ángulos de la sala"
                >
                  <div className="grid grid-cols-3 sm:flex items-center gap-1">
                    {VIEW_ANGLES.map((angle) => {
                      const active = viewAngle === angle.id;
                      return (
                        <button
                          key={angle.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setViewAngle(angle.id)}
                          className={`relative min-h-[44px] px-2 sm:px-4 rounded-[var(--radius-sm)] font-mono-tabular text-[10px] sm:text-[12px] uppercase tracking-[0.05em] transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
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
                  </div>

                  {mySeats.length > 0 && (
                    <>
                      <span
                        className="hidden sm:block h-6 w-px bg-[var(--on-dark-border-strong)] mx-1"
                        aria-hidden="true"
                      />
                      <div className="palco-pop grid grid-cols-[auto_1fr] sm:flex items-center gap-1.5 pt-1 sm:pt-0 border-t sm:border-t-0 border-[var(--on-dark-border)]">
                        <button
                          type="button"
                          onClick={() => setFocusedSeatId(mySeats[mySeats.length - 1].id)}
                          className="min-h-[44px] px-3 sm:px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] hover:border-[var(--paper)] active:scale-[0.98] text-[var(--paper)] font-mono-tabular text-[11px] sm:text-[12px] uppercase tracking-[0.05em] transition-all cursor-pointer whitespace-nowrap"
                        >
                          <span className="sm:hidden">Ver vista</span>
                          <span className="hidden sm:inline">Ver desde tu asiento</span>
                        </button>
                        <button
                          type="button"
                          disabled={mySeats.length < targetTicketCount}
                          onClick={handleContinueFromSeats}
                          className="min-h-[44px] px-3.5 sm:px-4 rounded-[var(--radius-sm)] bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed text-white text-[11px] sm:text-[12px] font-bold uppercase tracking-[0.06em] transition-all cursor-pointer whitespace-nowrap"
                        >
                          {mySeats.length < targetTicketCount ? (
                            `Elige ${targetTicketCount - mySeats.length} más`
                          ) : (
                            <>
                              Continuar ·{' '}
                              <span className="font-mono-tabular">{formatCRC(subtotalCrc)}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              /* Eye-level 360° Seat POV Bar */
              <div className="palco-pop pointer-events-auto w-full sm:w-auto max-w-[540px] sm:max-w-none flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--carbon)]/96 border border-[var(--on-dark-border-strong)] px-3 py-2 shadow-xl">
                <div className="flex items-center justify-between sm:justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFocusedSeatId(null)}
                    className="min-h-[44px] px-3 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] hover:border-[var(--paper)] active:scale-95 font-mono-tabular text-[11px] sm:text-[12px] uppercase tracking-[0.06em] text-[var(--paper)] transition-all cursor-pointer shrink-0"
                  >
                    ← Sala
                  </button>

                  <div className="flex items-center gap-1 sm:border-x sm:border-[var(--on-dark-border)] px-1 sm:px-2.5">
                    <button
                      type="button"
                      onClick={() => handleStepRowSeat(-1)}
                      aria-label="Campo a la izquierda"
                      className="min-h-[44px] min-w-[44px] rounded-[var(--radius-sm)] hover:bg-[var(--elevated)] text-base text-[var(--paper)] cursor-pointer"
                    >
                      ‹
                    </button>
                    <div className="px-1.5 text-center">
                      <p className="font-mono-tabular text-[11px] sm:text-[12px] font-semibold tracking-[0.08em] text-[var(--paper)]">
                        FILA {focusedSeat.rowLabel} · CAMPO {String(focusedSeat.colNumber).padStart(2, '0')}
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-[var(--on-dark-secondary)]">
                        {describeSeatType(focusedSeat)} ·{' '}
                        <span className="font-mono-tabular text-[var(--paper)] font-medium">
                          {formatCRC(focusedSeat.priceCrc)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStepRowSeat(1)}
                      aria-label="Campo a la derecha"
                      className="min-h-[44px] min-w-[44px] rounded-[var(--radius-sm)] hover:bg-[var(--elevated)] text-base text-[var(--paper)] cursor-pointer"
                    >
                      ›
                    </button>
                  </div>
                </div>

                {focusedSeat.status === 'available' && (
                  <button
                    type="button"
                    disabled={pendingSeatId === focusedSeat.id}
                    onClick={() => void handleToggleSeatHold(focusedSeat)}
                    className="min-h-[44px] px-4 rounded-[var(--radius-sm)] bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] active:scale-[0.98] text-white text-[12px] font-bold uppercase tracking-[0.06em] transition-all cursor-pointer disabled:opacity-50"
                  >
                    {pendingSeatId === focusedSeat.id ? 'Apartando...' : 'Apartar campo'}
                  </button>
                )}

                {focusedSeat.status === 'mine' && (
                  <div className="grid grid-cols-[auto_1fr] sm:flex items-center gap-2">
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
                      disabled={mySeats.length < targetTicketCount}
                      onClick={handleContinueFromSeats}
                      className="min-h-[44px] px-4 rounded-[var(--radius-sm)] bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-[12px] font-bold uppercase tracking-[0.06em] cursor-pointer"
                    >
                      {mySeats.length < targetTicketCount ? (
                        `Faltan ${targetTicketCount - mySeats.length}`
                      ) : (
                        <>
                          Continuar ({mySeats.length}) ·{' '}
                          <span className="font-mono-tabular">{formatCRC(subtotalCrc)}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {focusedSeat.status === 'held' && (
                  <span className="min-h-[42px] inline-flex items-center justify-center px-3.5 rounded-[var(--radius-sm)] bg-[var(--elevated)] border border-[var(--on-dark-border)] font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--muted-paper)]">
                    Apartado por otra persona
                  </span>
                )}

                {focusedSeat.status === 'sold' && (
                  <span className="min-h-[42px] inline-flex items-center justify-center px-3.5 rounded-[var(--radius-sm)] bg-[var(--elevated)] border border-[var(--on-dark-border)] font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--on-dark-muted)]">
                    Campo ocupado
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Solid Carbon Black Slide-over Booking Summary Drawer */}
          {drawerOpen && (
            <div className="palco-backdrop-enter absolute inset-0 z-30 flex justify-end bg-black/65">
              <div
                className="fixed inset-0"
                aria-hidden="true"
                onClick={() => setDrawerOpen(false)}
              />
              <aside
                role="dialog"
                aria-modal="true"
                aria-label="Resumen de campos seleccionados"
                className="palco-drawer-enter relative z-10 h-full w-full max-w-sm border-l border-[var(--on-dark-border-strong)] bg-[var(--carbon)] p-6 flex flex-col justify-between overflow-y-auto"
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between border-b border-[var(--on-dark-border)] pb-4">
                    <div className="space-y-1">
                      <SectionLabel>PASO 03 · ASIENTOS</SectionLabel>
                      <h2 className="font-display text-[26px] leading-none text-[var(--paper)]">
                        Tus campos
                      </h2>
                      <p className="font-mono-tabular text-[12px] text-[var(--on-dark-muted)]">
                        {mySeats.length} seleccionados (meta: {targetTicketCount} · máx. {MAX_SEATS_PER_ORDER})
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

                  {mySeats.length === 0 ? (
                    <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--on-dark-border-strong)] bg-[var(--elevated)]/55 p-5 text-center text-[14px] text-[var(--on-dark-secondary)] leading-relaxed">
                      Toca cualquier butaca disponible en la sala 3D para seleccionarla al instante.
                    </div>
                  ) : (
                    <ul className="divide-y divide-[var(--on-dark-border)] rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)]">
                      {lineItems.map(({ seat, unitPriceCrc }) => (
                        <li key={seat.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="inline-block h-2 w-2 rounded-[1px] bg-[#3BE092] shrink-0" aria-hidden="true" />
                            <span className="font-mono-tabular font-semibold text-[var(--paper)]">
                              {seat.code}
                            </span>
                            <span className="text-[12px] text-[var(--on-dark-muted)] truncate">
                              {describeSeatType(seat)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono-tabular text-[13px] text-[var(--paper)]">
                              {formatCRC(unitPriceCrc)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setDrawerOpen(false);
                                setFocusedSeatId(seat.id);
                              }}
                              className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] px-2.5 font-mono-tabular text-[11px] uppercase text-[var(--on-dark-secondary)] hover:border-[var(--paper)] hover:text-[var(--paper)] cursor-pointer"
                            >
                              Ver vista
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleSeatHold(seat)}
                              className="min-h-[44px] rounded-[var(--radius-sm)] px-2 font-mono-tabular text-[11px] uppercase text-[var(--on-dark-muted)] hover:text-[var(--vermilion-on-dark)] cursor-pointer"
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
                      {hasVipSeats && (
                        <span className="inline-flex items-center gap-2">
                          <span className="h-3 w-3 shrink-0 rounded-[1px] bg-[#E3C382]" />
                          VIP ({formatCRC(Math.round(data.showtime.basePriceCrc * vipMultiplier))})
                        </span>
                      )}
                      <span className="inline-flex items-center gap-2">
                        <span className="h-3 w-3 shrink-0 rounded-[1px] bg-[#52C7D6]" />
                        Silla de Ruedas
                      </span>
                      {companionSet.size > 0 && (
                        <span className="inline-flex items-center gap-2">
                          <span className="h-3 w-3 shrink-0 rounded-[1px] bg-[#6AC2FF]" />
                          Acompañante
                        </span>
                      )}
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
                    disabled={mySeats.length < targetTicketCount}
                    onClick={handleContinueFromSeats}
                    className="btn-primary w-full uppercase tracking-[0.06em] text-[13px]"
                  >
                    {mySeats.length < targetTicketCount
                      ? `Elige ${targetTicketCount - mySeats.length} ${targetTicketCount - mySeats.length === 1 ? 'asiento más' : 'asientos más'}`
                      : 'Continuar a alimentos'}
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
      </div>
    );
  }

  return (
    <Layout wide theme="sala">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-mono-tabular text-[12px] uppercase tracking-[0.1em] text-[var(--on-dark-secondary)] hover:text-[var(--vermilion-on-dark)] transition-colors min-h-[44px]"
          >
            <span aria-hidden="true">←</span>
            <span>Volver a cartelera</span>
          </Link>

          {draft.step === 3 && (
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className="btn-primary uppercase tracking-[0.06em] text-[13px]"
            >
              Ver sala en 3D
            </button>
          )}
        </div>

        <BookingStepHeader
          currentStep={draft.step}
          maxReachableStep={maxReachableStep}
          expiresAt={data.holdExpiresAt}
          clockOffsetMs={clockOffsetMs}
          movieTitle={data.movie.title}
          hallName={data.hall.name}
          format={data.showtime.format}
          dateTimeLabel={dateTimeLabel}
          onStepClick={setStep}
          onExpired={handleTimerExpired}
        />

        {notice && (
          <div
            role="alert"
            className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--elevated)] px-4 py-3 text-sm text-[var(--paper)] flex items-center justify-between gap-3"
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="inline-flex items-center min-h-[44px] px-2 font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--muted-paper)] hover:text-white underline cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        <div ref={stepPanelRef}>
          {draft.step === 1 && (
          <UserStepPanel
            data={data}
            buyerName={draft.buyerName}
            buyerEmail={draft.buyerEmail}
            error={stepError}
            onChangeName={(val) => {
              setStepError(null);
              setDraft((prev) => ({ ...prev, buyerName: val }));
            }}
            onChangeEmail={(val) => {
              setStepError(null);
              setDraft((prev) => ({ ...prev, buyerEmail: val }));
            }}
            onNext={handleContinueFromUser}
          />
        )}

        {draft.step === 2 && (
          <TicketsStepPanel
            data={data}
            generalCount={draft.generalCount}
            reducedCount={draft.reducedCount}
            error={stepError}
            onChangeCounts={(generalCount, reducedCount) => {
              setStepError(null);
              setDraft((prev) => ({ ...prev, generalCount, reducedCount }));
            }}
            onBack={() => setStep(1)}
            onNext={() => void handleContinueFromTickets()}
          />
        )}

        {draft.step === 3 && (
          <div className="palco-step-enter space-y-4">
            <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 items-start">
              <SeatMap2D
                layout={data.hall.layout}
                seats={data.seats}
                colsCount={data.hall.colsCount}
                pendingSeatId={pendingSeatId}
                onSeatClick={handleToggleSeatHold}
              />

              <aside className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-5 sm:p-6 space-y-5">
                <div className="flex items-end justify-between border-b border-[var(--on-dark-border)] pb-3.5">
                  <div className="space-y-1">
                    <SectionLabel index="03">ASIENTOS</SectionLabel>
                    <h2 className="font-display text-[22px] leading-none text-[var(--paper)]">
                      Tus asientos
                    </h2>
                  </div>
                  <span className="font-mono-tabular text-[12px] text-[var(--on-dark-muted)]">
                    {mySeats.length} / {targetTicketCount}
                  </span>
                </div>

                {mySeats.length === 0 ? (
                  <p className="text-[14px] text-[var(--on-dark-secondary)] leading-relaxed">
                    Toca tus asientos en el mapa 2D o cambia a la vista 3D para comprobar el ángulo frente a la pantalla.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--on-dark-border)] rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)]">
                    {lineItems.map(({ seat, unitPriceCrc }) => (
                      <li key={seat.id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-[1px] bg-[#3BE092]" aria-hidden="true" />
                          <span className="font-mono-tabular font-semibold text-[var(--paper)]">
                            {seat.code}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-[var(--paper)]">
                            {formatCRC(unitPriceCrc)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleToggleSeatHold(seat)}
                            className="min-h-[44px] px-2 font-mono-tabular text-[11px] uppercase text-[var(--on-dark-muted)] hover:text-[var(--vermilion-on-dark)] cursor-pointer"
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
                    disabled={mySeats.length < targetTicketCount}
                    onClick={handleContinueFromSeats}
                    className="btn-primary w-full uppercase tracking-[0.06em] text-[13px]"
                  >
                    {mySeats.length < targetTicketCount
                      ? `Elige ${targetTicketCount - mySeats.length} ${targetTicketCount - mySeats.length === 1 ? 'asiento más' : 'asientos más'}`
                      : 'Continuar a alimentos'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="btn-secondary w-full uppercase tracking-[0.05em] text-[12px]"
                  >
                    ← Volver a Entradas
                  </button>
                  {mySeats.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleClearSelection()}
                      className="w-full min-h-[44px] font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--on-dark-muted)] hover:text-[var(--vermilion-on-dark)] cursor-pointer"
                    >
                      Liberar asientos
                    </button>
                  )}
                </div>
              </aside>
            </div>

            {/* Sticky mobile/tablet bottom bar so Continue is always reachable right after tapping seats */}
            <div className="xl:hidden sticky bottom-2 z-30 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)]/96 px-4 py-3 shadow-2xl flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--on-dark-secondary)] truncate">
                  {mySeats.length > 0
                    ? mySeats.map((s) => s.code).join(', ')
                    : `0 / ${targetTicketCount} seleccionados`}
                </p>
                <p className="font-mono-tabular text-[16px] font-semibold text-[var(--paper)]">
                  {formatCRC(subtotalCrc)}
                </p>
              </div>

              <button
                type="button"
                disabled={mySeats.length < targetTicketCount}
                onClick={handleContinueFromSeats}
                className="btn-primary shrink-0 text-[12px] uppercase tracking-[0.06em] whitespace-nowrap"
              >
                {mySeats.length < targetTicketCount
                  ? `Faltan ${targetTicketCount - mySeats.length}`
                  : 'Continuar'}
              </button>
            </div>
          </div>
        )}

        {draft.step === 4 && (
          <ConcessionsStepPanel
            data={data}
            mySeats={mySeats}
            ticketsSubtotalCrc={subtotalCrc}
            concessions={draft.concessions}
            onChangeQuantity={(itemId, qty) =>
              setDraft((prev) => ({
                ...prev,
                concessions: { ...prev.concessions, [itemId]: qty },
              }))
            }
            onBack={() => setStep(3)}
            onSkip={() => {
              setDraft((prev) => ({ ...prev, concessions: {}, step: 5 }));
            }}
            onNext={() => setStep(5)}
          />
        )}

        {draft.step === 5 && (
          <ConfirmationStepPanel
            data={data}
            buyerName={draft.buyerName}
            buyerEmail={draft.buyerEmail}
            lineItems={lineItems}
            concessions={draft.concessions}
            simulateFailure={simulateFailure}
            submitting={submitting}
            submitError={submitError}
            onChangeTicketType={(seatId, ticketType) =>
              setTicketTypes((prev) => ({ ...prev, [seatId]: ticketType }))
            }
            onToggleSimulateFailure={setSimulateFailure}
            onEditStep={setStep}
              onConfirm={() => void handleConfirmPayment()}
            />
          )}
        </div>
      </div>
    </Layout>
  );
}
