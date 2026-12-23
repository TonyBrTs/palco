import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  HOLD_TTL_SECONDS,
  TICKET_TYPE_LABELS,
  calculateSeatPriceCrc,
  formatCRC,
  type ShowtimeSeatsResponse,
  type TicketType,
} from '@palco/shared';
import { Layout } from '../components/Layout.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews.js';
import { HoldTimerBanner } from '../components/theater/HoldTimerBanner.js';
import { Dropdown } from '../components/ui/index.js';
import { ApiError, api } from '../lib/api.js';
import { formatCostaRicaDateLong, formatCostaRicaTime } from '../lib/session.js';

export function CheckoutPage() {
  const { showtimeId: rawId } = useParams();
  const navigate = useNavigate();
  const showtimeId = Number(rawId);
  const validId = Number.isInteger(showtimeId) && showtimeId > 0 ? showtimeId : null;

  const [data, setData] = useState<ShowtimeSeatsResponse | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  const [ticketTypes, setTicketTypes] = useState<Record<number, TicketType>>({});
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadHoldState = useCallback(async () => {
    if (!validId) {
      setError('El identificador de la función no es válido.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = await api.getShowtimeSeats(validId);
      setClockOffsetMs(Date.parse(payload.serverTime) - Date.now());
      setData(payload);

      const initialTypes: Record<number, TicketType> = {};
      for (const s of payload.seats) {
        if (s.status === 'mine') {
          initialTypes[s.id] = 'general';
        }
      }
      setTicketTypes((prev) => ({ ...initialTypes, ...prev }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cargar tu resumen de compra.');
    } finally {
      setLoading(false);
    }
  }, [validId]);

  useEffect(() => {
    void loadHoldState();
  }, [loadHoldState]);

  const mySeats = useMemo(
    () => (data ? data.seats.filter((s) => s.status === 'mine') : []),
    [data]
  );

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

  const totalCrc = useMemo(
    () => lineItems.reduce((sum, item) => sum + item.unitPriceCrc, 0),
    [lineItems]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || lineItems.length === 0 || submitting) return;

    setSubmitError(null);
    const trimmedName = buyerName.trim();
    const trimmedEmail = buyerEmail.trim();

    if (trimmedName.length < 2) {
      setSubmitError('Ingresa tu nombre completo para emitir la entrada.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setSubmitError('Ingresa un correo electrónico válido.');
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

      const tokenQuery = reservation.accessToken
        ? `?t=${encodeURIComponent(reservation.accessToken)}`
        : '';
      navigate(`/entrada/${reservation.code}${tokenQuery}`, {
        replace: true,
        state: { reservation },
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'HOLD_EXPIRED') {
        setExpired(true);
        setSubmitError(err.message);
      } else {
        setSubmitError(
          err instanceof Error ? err.message : 'No pudimos procesar el pago. Intenta nuevamente.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout>
      {loading && <LoadingState message="Cargando resumen de tus campos apartados..." />}

      {!loading && error && (
        <ErrorState message={error} actionLabel="Volver a cartelera" onRetry={() => navigate('/')} />
      )}

      {!loading && !error && data && Date.parse(data.showtime.startsAt) <= Date.now() + clockOffsetMs && (
        <EmptyState
          title="Esta función ya comenzó"
          description="La venta de entradas para esta función cerró al iniciar la proyección. Escoge otro horario disponible en la cartelera."
          actionLabel="Ver otros horarios"
          onAction={() => navigate('/#programacion')}
        />
      )}

      {!loading && !error && data && Date.parse(data.showtime.startsAt) > Date.now() + clockOffsetMs && (expired || mySeats.length === 0) && (
        <EmptyState
          title={expired ? 'Tu tiempo de reserva expiró' : 'No tienes campos apartados'}
          description={`Los campos apartados se liberan automáticamente al vencer los ${Math.round(HOLD_TTL_SECONDS / 60)} minutos. Vuelve a la sala para seleccionarlos de nuevo.`}
          actionLabel="Volver a escoger campos"
          onAction={() => navigate(`/funcion/${data.showtime.id}`)}
        />
      )}

      {!loading && !error && data && Date.parse(data.showtime.startsAt) > Date.now() + clockOffsetMs && !expired && mySeats.length > 0 && (
        <div className="space-y-6">
          <div className="border-b border-[var(--border-subtle)] pb-4">
            <Link
              to={`/funcion/${data.showtime.id}`}
              className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--vermilion-on-dark)] mb-1"
            >
              <span aria-hidden="true">←</span>
              <span>Volver a la sala 3D</span>
            </Link>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
              Resumen y pago de entradas
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)] capitalize">
              {data.movie.title} · {formatCostaRicaDateLong(data.showtime.startsAt)} ·{' '}
              <span className="font-mono-tabular text-[var(--text-primary)]">
                {formatCostaRicaTime(data.showtime.startsAt)}
              </span>{' '}
              · {data.hall.name} ({data.showtime.format})
            </p>
          </div>

          <HoldTimerBanner
            expiresAt={data.holdExpiresAt}
            clockOffsetMs={clockOffsetMs}
            onExpired={() => setExpired(true)}
          />

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-6 items-start">
            <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                  Tarifa por campo
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  El monto final se calcula y verifica en colones (CRC) directamente en el servidor.
                </p>
              </div>

              <ul className="divide-y divide-[var(--border-subtle)]">
                {lineItems.map(({ seat, ticketType, unitPriceCrc }) => (
                  <li
                    key={seat.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-base font-semibold text-[var(--vermilion-on-dark)]">
                          {seat.code}
                        </span>
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                          {seat.seatType === 'vip'
                            ? 'VIP'
                            : seat.seatType === 'accessible'
                              ? 'Accesible'
                              : 'Estándar'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Fila {seat.rowLabel}, asiento {seat.colNumber}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <Dropdown
                        id={`ticket-type-${seat.id}`}
                        ariaLabel={`Tipo de tarifa para campo ${seat.code}`}
                        size="sm"
                        tone="elevated"
                        align="right"
                        className="min-w-[190px] sm:min-w-[210px]"
                        value={ticketType}
                        onChange={(val) =>
                          setTicketTypes((prev) => ({
                            ...prev,
                            [seat.id]: val as TicketType,
                          }))
                        }
                        options={[
                          { value: 'general', label: TICKET_TYPE_LABELS.general },
                          { value: 'reduced', label: TICKET_TYPE_LABELS.reduced, meta: '-20%' },
                        ]}
                      />

                      <span className="font-mono-tabular text-base font-semibold text-[var(--text-primary)] min-w-[84px] text-right">
                        {formatCRC(unitPriceCrc)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="border-t border-[var(--border-subtle)] pt-4 flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--text-secondary)]">
                  Total a pagar ({lineItems.length} {lineItems.length === 1 ? 'entrada' : 'entradas'})
                </span>
                <span className="font-mono-tabular text-2xl font-semibold text-[var(--vermilion-on-dark)]">
                  {formatCRC(totalCrc)}
                </span>
              </div>
            </section>

            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-5"
            >
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Datos del comprador
              </h2>

              <div className="space-y-4">
                <div>
                  <label htmlFor="buyer-name" className="block text-sm font-medium text-[var(--text-primary)] mb-1.5">
                    Nombre completo
                  </label>
                  <input
                    id="buyer-name"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="Tu nombre completo"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--on-dark-muted)]"
                  />
                </div>

                <div>
                  <label htmlFor="buyer-email" className="block text-sm font-medium text-[var(--text-primary)] mb-1.5">
                    Correo electrónico
                  </label>
                  <input
                    id="buyer-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="tu@correo.com"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--on-dark-muted)]"
                  />
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Te servirá para recuperar tu entrada digital en cualquier momento desde Mis entradas.
                  </p>
                </div>
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    Pago simulado de prueba
                  </span>
                  <span className="font-mono-tabular text-xs text-[var(--vermilion-on-dark)]">CRC (₡)</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  No se realiza ningún cobro real. Al confirmar se genera tu reserva definitiva en la base de datos y tu boleto con código QR firmado.
                </p>

                <label className="flex items-center gap-2.5 pt-1 text-xs text-[var(--text-primary)] cursor-pointer select-none min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={simulateFailure}
                    onChange={(e) => setSimulateFailure(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-gold)]"
                  />
                  <span>Simular tarjeta rechazada (probar reintento sin perder los campos)</span>
                </label>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-[2px] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-3 text-sm text-[var(--status-error)]"
                >
                  {submitError}
                </div>
              )}

              <button type="submit" disabled={submitting} className="btn-primary w-full text-sm">
                {submitting
                  ? 'Confirmando pago...'
                  : `Confirmar compra · ${formatCRC(totalCrc)}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
