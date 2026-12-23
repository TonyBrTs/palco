import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { TICKET_TYPE_LABELS, formatCRC, type ReservationDetail } from '@palco/shared';
import { Layout } from '../components/Layout.js';
import { ErrorState, LoadingState } from '../components/StatusViews.js';
import { ApiError, api } from '../lib/api.js';
import { formatCostaRicaDateLong, formatCostaRicaTime } from '../lib/session.js';

export function TicketPage() {
  const { code = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const token = searchParams.get('t');
  const navState = location.state as { reservation?: ReservationDetail } | null;

  const [reservation, setReservation] = useState<ReservationDetail | null>(
    navState?.reservation?.code === code.toUpperCase() ? navState.reservation : null
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(!reservation);
  const [needsEmailUnlock, setNeedsEmailUnlock] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [unlockEmail, setUnlockEmail] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchTicket = useCallback(async () => {
    if (!code) {
      setReservation(null);
      setError('Código de entrada inválido.');
      setLoading(false);
      return;
    }

    setReservation(null);
    setLoading(true);
    setError(null);
    setNeedsEmailUnlock(false);

    try {
      const detail = await api.getReservation(code, token);
      setReservation(detail);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setNeedsEmailUnlock(true);
      } else {
        setError(err instanceof Error ? err.message : 'No encontramos esa entrada.');
      }
    } finally {
      setLoading(false);
    }
  }, [code, token]);

  useEffect(() => {
    const normalizedCode = code.trim().toUpperCase();
    if (token && navState?.reservation?.code === normalizedCode) {
      setReservation(navState.reservation);
      setNeedsEmailUnlock(false);
      setError(null);
      setLoading(false);
      return;
    }
    void fetchTicket();
  }, [code, token, navState, fetchTicket]);

  useEffect(() => {
    if (!reservation) return;
    let active = true;
    QRCode.toDataURL(reservation.qrPayload, {
      width: 280,
      margin: 2,
      color: {
        dark: '#12100c',
        light: '#f4f1ea',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [reservation]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    const trimmed = unlockEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setUnlockError('Ingresa un correo electrónico válido.');
      return;
    }

    setUnlocking(true);
    try {
      const unlocked = await api.lookupReservation(code, trimmed);
      navigate(`/entrada/${unlocked.code}?t=${encodeURIComponent(unlocked.accessToken)}`, {
        replace: true,
      });
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : 'El correo no coincide con esta reserva.'
      );
    } finally {
      setUnlocking(false);
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl || !reservation) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `palco-${reservation.code}.png`;
    link.click();
  };

  const handleCopyCode = async () => {
    if (!reservation) return;
    try {
      await navigator.clipboard.writeText(reservation.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard API unavailable in insecure context
    }
  };

  return (
    <Layout>
      {loading && <LoadingState message="Verificando tu entrada digital..." />}

      {!loading && needsEmailUnlock && (
        <div className="mx-auto max-w-md rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 space-y-4">
          <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            Confirma tu correo para ver la entrada
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Por seguridad, el código{' '}
            <span className="font-mono-tabular font-semibold text-[var(--vermilion-on-dark)]">
              {code.toUpperCase()}
            </span>{' '}
            requiere confirmar el correo electrónico con el que realizaste la compra.
          </p>

          <form onSubmit={handleUnlock} className="space-y-4" noValidate>
            <div>
              <label htmlFor="unlock-email" className="block text-sm font-medium mb-1.5">
                Correo electrónico del comprador
              </label>
              <input
                id="unlock-email"
                type="email"
                required
                placeholder="tu@correo.com"
                value={unlockEmail}
                onChange={(e) => setUnlockEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--on-dark-muted)]"
              />
            </div>

            {unlockError && (
              <p role="alert" className="rounded-[2px] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-sm text-[var(--status-error)]">
                {unlockError}
              </p>
            )}

            <button type="submit" disabled={unlocking} className="btn-primary w-full text-sm">
              {unlocking ? 'Verificando...' : 'Desbloquear entrada'}
            </button>
          </form>
        </div>
      )}

      {!loading && !needsEmailUnlock && error && (
        <ErrorState
          title="No pudimos abrir esta entrada"
          message={error}
          actionLabel="Buscar otra entrada"
          onRetry={() => navigate('/entrada')}
        />
      )}

      {!loading && !needsEmailUnlock && !error && reservation && (
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] px-3 py-1 text-sm font-bold text-[var(--status-ok)]">
                Compra confirmada
              </span>
              <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
                Tu entrada digital está lista
              </h1>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => window.print()} className="btn-secondary text-sm">
                Imprimir / PDF
              </button>
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handleDownloadQr}
                className="btn-primary text-sm"
              >
                Descargar QR (PNG)
              </button>
            </div>
          </div>

          <article className="ticket-print-card overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-1)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-strong)] bg-[var(--surface-2)] px-6 py-4">
              <span className="font-display text-xl font-semibold tracking-[0.08em] text-[var(--text-primary)]">
                PALCO
              </span>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    Código de reserva
                  </p>
                  <p className="font-mono-tabular text-lg font-semibold text-[var(--vermilion-on-dark)]">
                    {reservation.code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="no-print min-h-[44px] px-3 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-1)] font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--text-primary)] hover:border-[var(--vermilion)] transition-colors cursor-pointer"
                >
                  {copiedCode ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-6 p-6">
              <div className="space-y-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mb-1">
                    <span className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-2 py-0.5 font-mono-tabular text-[var(--vermilion-on-dark)]">
                      {reservation.showtime.format}
                    </span>
                    <span>{reservation.movie.rating}</span>
                    <span>·</span>
                    <span>{reservation.movie.durationMinutes} min</span>
                    <span>·</span>
                    <span>{reservation.movie.language}</span>
                  </div>
                  <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    {reservation.movie.title}
                  </h2>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                      Fecha y hora
                    </dt>
                    <dd className="mt-1 capitalize font-medium text-[var(--text-primary)]">
                      {formatCostaRicaDateLong(reservation.showtime.startsAt)}
                      <span className="block font-mono-tabular text-[var(--vermilion-on-dark)]">
                        {formatCostaRicaTime(reservation.showtime.startsAt)}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                      Sala
                    </dt>
                    <dd className="mt-1 font-medium text-[var(--text-primary)]">
                      {reservation.showtime.hallName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                      Comprador
                    </dt>
                    <dd className="mt-1 font-medium text-[var(--text-primary)]">
                      {reservation.buyerName}
                      <span className="block text-xs text-[var(--text-secondary)]">
                        {reservation.buyerEmail}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                      Total pagado
                    </dt>
                    <dd className="mt-1 font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                      {formatCRC(reservation.totalCrc)}
                    </dd>
                  </div>
                </dl>

                <div>
                  <p className="text-xs uppercase tracking-[0.08em] text-[var(--text-secondary)] mb-2">
                    Campos confirmados ({reservation.seats.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {reservation.seats.map((seat) => (
                      <div
                        key={seat.seatId}
                        className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                      >
                        <span className="font-mono-tabular text-sm font-semibold text-[var(--vermilion-on-dark)]">
                          {seat.code}
                        </span>
                        <span className="ml-2 text-[var(--text-secondary)]">
                          {seat.seatType === 'vip'
                            ? 'VIP'
                            : seat.seatType === 'accessible'
                              ? 'Accesible'
                              : 'Estándar'}{' '}
                          · {TICKET_TYPE_LABELS[seat.ticketType]} ·{' '}
                          <span className="font-mono-tabular">{formatCRC(seat.unitPriceCrc)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)] p-4 text-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Código QR de la entrada ${reservation.code}`}
                    className="h-48 w-48 rounded-[var(--radius-sm)] bg-[#f4f1ea] p-2"
                  />
                ) : (
                  <div className="h-48 w-48 rounded-[var(--radius-sm)] bg-[var(--surface-2)] flex items-center justify-center text-xs text-[var(--text-secondary)]">
                    Generando QR...
                  </div>
                )}
                <p className="mt-3 font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                  {reservation.code}
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  QR firmado criptográficamente para acceso en taquilla
                </p>
              </div>
            </div>
          </article>

          <div className="no-print flex justify-center">
            <Link to="/" className="btn-secondary inline-flex items-center text-sm">
              Volver a la cartelera
            </Link>
          </div>
        </div>
      )}
    </Layout>
  );
}
