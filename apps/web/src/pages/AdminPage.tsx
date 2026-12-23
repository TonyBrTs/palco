import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatCRC } from '@palco/shared';
import { Layout } from '../components/Layout.js';
import { CreateMovieForm, CreateShowtimeForm } from '../components/admin/AdminForms.js';
import { SectionLabel } from '../components/ui/index.js';
import {
  adminApi,
  api,
  type AdminOverviewResponse,
  type AdminReservationItem,
  type AdminShowtimeItem,
} from '../lib/api.js';
import { frameElementInView } from '../lib/scrollFrame.js';
import { formatCostaRicaDateLong, formatCostaRicaTime } from '../lib/session.js';

type AdminTab = 'overview' | 'showtimes' | 'movies' | 'reservations';

const ADMIN_TABS: Array<{ id: AdminTab; code: string; label: string }> = [
  { id: 'overview', code: '01', label: 'Resumen' },
  { id: 'showtimes', code: '02', label: 'Funciones' },
  { id: 'movies', code: '03', label: 'Películas' },
  { id: 'reservations', code: '04', label: 'Reservas y QR' },
];

export function AdminPage() {
  const [adminKey, setAdminKey] = useState<string>('');
  const [keyInput, setKeyInput] = useState<string>('');
  const [authenticated, setAuthenticated] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [showtimes, setShowtimes] = useState<AdminShowtimeItem[]>([]);
  const [reservations, setReservations] = useState<AdminReservationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [showCreateShowtime, setShowCreateShowtime] = useState(false);
  const [showCreateMovie, setShowCreateMovie] = useState(false);
  const [showtimeHallFilter, setShowtimeHallFilter] = useState<string>('ALL');
  const [reservationStatusFilter, setReservationStatusFilter] = useState<string>('all');
  const [reservationQuery, setReservationQuery] = useState<string>('');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Confirm cancellation modal state
  const [cancelTarget, setCancelTarget] = useState<AdminReservationItem | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Embedded QR validator state
  const qrVerifierRef = useRef<HTMLElement>(null);
  const [qrCodeInput, setQrCodeInput] = useState('');
  const [qrSigInput, setQrSigInput] = useState('');
  const [qrResult, setQrResult] = useState<{
    valid: boolean;
    message: string;
    detail?: string;
  } | null>(null);
  const [qrChecking, setQrChecking] = useState(false);

  useEffect(() => {
    let active = true;
    adminApi
      .getAuthStatus()
      .then((res) => {
        if (!active) return;
        setDemoMode(res.demoMode);
      })
      .catch(() => {
        // Ignore initial probe error
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!cancelTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCancelTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelTarget]);

  const loadAllAdminData = useCallback(async (key: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ov, st, res] = await Promise.all([
        adminApi.getOverview(key),
        adminApi.listShowtimes(key),
        adminApi.listReservations(key),
      ]);
      setOverview(ov);
      setShowtimes(st.showtimes);
      setReservations(res.reservations);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'No pudimos cargar los datos del panel.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setAuthError('Ingresa la clave de administración.');
      return;
    }

    setCheckingAuth(true);
    try {
      const status = await adminApi.getAuthStatus(trimmed);
      if (!status.authenticated) {
        setAuthError('Clave incorrecta. Verifica la clave de acceso.');
        return;
      }
      setAdminKey(trimmed);
      setAuthenticated(true);
      setKeyInput('');
      await loadAllAdminData(trimmed);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No pudimos verificar la clave.');
    } finally {
      setCheckingAuth(false);
    }
  };

  const handleLogout = () => {
    setAuthenticated(false);
    setAdminKey('');
    setOverview(null);
    setShowtimes([]);
    setReservations([]);
    setFeedback(null);
  };

  const handlePurgeHolds = async () => {
    setBusyActionId('purge');
    setFeedback(null);
    try {
      const res = await adminApi.purgeExpiredHolds(adminKey);
      setFeedback({
        kind: 'ok',
        text:
          res.purgedCount > 0
            ? `Se liberaron ${res.purgedCount} apartados vencidos en vivo.`
            : 'No había apartados vencidos pendientes.',
      });
      await loadAllAdminData(adminKey);
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Error al limpiar apartados.',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteShowtime = async (st: AdminShowtimeItem) => {
    setBusyActionId(`st-${st.id}`);
    setFeedback(null);
    try {
      await adminApi.deleteShowtime(adminKey, st.id);
      setFeedback({ kind: 'ok', text: `Función #${st.id} eliminada correctamente.` });
      await loadAllAdminData(adminKey);
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No se pudo eliminar la función.',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteMovie = async (movieId: number, title: string) => {
    setBusyActionId(`mv-${movieId}`);
    setFeedback(null);
    try {
      await adminApi.deleteMovie(adminKey, movieId);
      setFeedback({ kind: 'ok', text: `Película "${title}" eliminada de la cartelera.` });
      await loadAllAdminData(adminKey);
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No se pudo eliminar la película.',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConfirmCancelReservation = async () => {
    if (!cancelTarget) return;
    setBusyActionId(`res-${cancelTarget.code}`);
    setCancelError(null);
    setFeedback(null);
    try {
      const result = await adminApi.cancelReservation(adminKey, cancelTarget.code);
      setCancelTarget(null);
      setFeedback({
        kind: 'ok',
        text: `Reserva ${result.code} cancelada. Se liberaron ${result.releasedSeatIds.length} butacas en tiempo real.`,
      });
      await loadAllAdminData(adminKey);
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'No pudimos cancelar la reserva.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleVerifyQr = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = qrCodeInput.trim().toUpperCase();
    const sig = qrSigInput.trim();
    if (!code || !sig) {
      setQrResult({
        valid: false,
        message: 'Ingresa tanto el código de reserva como la firma QR.',
      });
      return;
    }

    setQrChecking(true);
    setQrResult(null);
    try {
      const res = await api.verifyReservationQr(code, sig);
      if (res.valid && res.reservation) {
        setQrResult({
          valid: true,
          message: `Boleto válido: ${res.reservation.buyerName} (${res.reservation.seats.join(', ')})`,
          detail: `${res.reservation.movieTitle} · ${res.reservation.hallName} · ${res.reservation.format}`,
        });
      } else {
        setQrResult({
          valid: false,
          message: res.reason ?? 'Firma QR inválida o boleto cancelado.',
        });
      }
    } catch (err) {
      setQrResult({
        valid: false,
        message: err instanceof Error ? err.message : 'No pudimos verificar el boleto.',
      });
    } finally {
      setQrChecking(false);
    }
  };

  const filteredShowtimes = useMemo(() => {
    if (showtimeHallFilter === 'ALL') return showtimes;
    return showtimes.filter((st) => st.hallCode === showtimeHallFilter);
  }, [showtimes, showtimeHallFilter]);

  const filteredReservations = useMemo(() => {
    const q = reservationQuery.trim().toLowerCase();
    return reservations.filter((r) => {
      if (reservationStatusFilter !== 'all' && r.status !== reservationStatusFilter) return false;
      if (!q) return true;
      return `${r.code} ${r.buyerName} ${r.buyerEmail} ${r.movieTitle}`.toLowerCase().includes(q);
    });
  }, [reservations, reservationStatusFilter, reservationQuery]);

  // =========================================================================
  // Unauthenticated PIN Gate
  // =========================================================================
  if (!authenticated) {
    return (
      <Layout theme="sala">
        <div className="mx-auto max-w-md py-10 sm:py-16">
          <form
            onSubmit={(e) => void handleLogin(e)}
            className="palco-step-enter rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-2 border-b border-[var(--on-dark-border)] pb-4">
              <SectionLabel>CABINA DE CONTROL</SectionLabel>
              <h1 className="font-display text-[28px] leading-none text-[var(--paper)] uppercase">
                Panel Admin
              </h1>
              <p className="text-[14px] text-[var(--on-dark-secondary)] leading-relaxed">
                Gestiona cartelera, funciones, salas, reservas activas y validación de boletos QR en tiempo real.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="admin-access-key"
                className="block text-[13px] font-medium text-[var(--paper)]"
              >
                Clave de administración
              </label>
              <input
                id="admin-access-key"
                type="password"
                autoComplete="current-password"
                required
                placeholder="Ingresa tu clave de acceso"
                value={keyInput}
                onChange={(e) => {
                  setAuthError(null);
                  setKeyInput(e.target.value);
                }}
                className="w-full min-h-[46px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-3.5 font-mono-tabular text-[15px] text-[var(--paper)] placeholder:text-[var(--on-dark-muted)]"
              />
            </div>

            {demoMode && (
              <div className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)] px-3.5 py-3 text-[12px] text-[var(--on-dark-secondary)] flex items-center justify-between gap-2">
                <span>
                  Clave local demo:{' '}
                  <code className="font-mono-tabular text-[var(--paper)]">palco-admin-2026</code>
                </span>
                <button
                  type="button"
                  onClick={() => setKeyInput('palco-admin-2026')}
                  className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--vermilion-on-dark)] hover:underline cursor-pointer shrink-0 min-h-[44px] px-2.5"
                >
                  Usar
                </button>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-3.5 py-2.5 text-[13px] text-[var(--paper)]"
              >
                {authError}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <button
                type="submit"
                disabled={checkingAuth}
                className="btn-primary w-full uppercase tracking-[0.06em] text-[13px]"
              >
                {checkingAuth ? 'Verificando...' : 'Ingresar al panel'}
              </button>
              <Link
                to="/"
                className="btn-secondary w-full uppercase tracking-[0.06em] text-[12px]"
              >
                Volver a cartelera
              </Link>
            </div>
          </form>
        </div>
      </Layout>
    );
  }

  return (
    <Layout wide theme="sala">
      <div className="space-y-6">
        {/* Top Admin Header */}
        <section className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] px-5 sm:px-8 py-5 sm:py-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <SectionLabel>CABINA DE CONTROL · PALCO</SectionLabel>
              <h1 className="font-display text-[26px] sm:text-[34px] leading-none text-[var(--paper)] uppercase">
                Panel de administración
              </h1>
              <p className="text-[13px] sm:text-[14px] text-[var(--on-dark-secondary)]">
                Datos en vivo desde la base de datos de taquilla y sincronización WebSocket.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadAllAdminData(adminKey)}
                className="btn-secondary flex-1 sm:flex-none text-[12px] uppercase tracking-[0.06em]"
              >
                {loading ? 'Actualizando...' : 'Actualizar'}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[44px] px-4 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] text-[12px] font-mono-tabular uppercase tracking-[0.08em] text-[var(--on-dark-secondary)] hover:text-[var(--vermilion)] hover:border-[var(--vermilion)] transition-colors cursor-pointer"
              >
                Salir
              </button>
            </div>
          </div>

          {/* Responsive Tab Bar */}
          <div
            role="tablist"
            aria-label="Secciones de administración"
            className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 border-t border-[var(--on-dark-border)] pt-4"
          >
            {ADMIN_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setFeedback(null);
                  }}
                  className={`min-h-[44px] px-4 rounded-[var(--radius-sm)] border font-mono-tabular text-[12px] uppercase tracking-[0.08em] transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-2 ${
                    active
                      ? 'border-[var(--vermilion)] bg-[var(--vermilion)] text-white font-semibold'
                      : 'border-[var(--on-dark-border)] bg-[var(--carbon)]/75 text-[var(--on-dark-secondary)] hover:text-[var(--paper)] hover:border-[var(--on-dark-border-strong)]'
                  }`}
                >
                  <span className="opacity-70">{tab.code}</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {feedback && (
          <div
            role="status"
            className={`palco-pop rounded-[var(--radius-sm)] border border-l-[3px] px-4 py-3 text-[14px] flex items-center justify-between gap-3 bg-[var(--elevated)] ${
              feedback.kind === 'error'
                ? 'border-[var(--vermilion)] text-[var(--paper)]'
                : 'border-[var(--on-dark-border-strong)] border-l-[#3BE092] text-[var(--paper)]'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--on-dark-secondary)] hover:text-white underline cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && !overview && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] animate-pulse"
              />
            ))}
          </div>
        )}

        {/* Error State */}
        {loadError && (
          <div
            role="alert"
            className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--elevated)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="font-semibold text-[var(--paper)]">Error al cargar el panel</p>
              <p className="text-[14px] text-[var(--on-dark-secondary)]">{loadError}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadAllAdminData(adminKey)}
              className="btn-primary text-[12px] uppercase tracking-[0.06em]"
            >
              Reintentar
            </button>
          </div>
        )}

        {/* ===============================================================
            TAB 01: RESUMEN
           =============================================================== */}
        {activeTab === 'overview' && overview && (
          <div className="palco-step-enter space-y-6">
            {/* KPI Strip (real SQLite data) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <article className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] border-t-[3px] border-t-[var(--vermilion)] bg-[var(--elevated)] p-5 space-y-1.5">
                <p className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--on-dark-muted)]">
                  Ingresos confirmados
                </p>
                <p className="font-mono-tabular text-[26px] font-semibold text-[var(--paper)] leading-tight">
                  {formatCRC(overview.metrics.confirmedRevenueCrc)}
                </p>
                <p className="text-[12px] text-[var(--on-dark-secondary)]">
                  {overview.metrics.confirmedReservations}{' '}
                  {overview.metrics.confirmedReservations === 1 ? 'reserva' : 'reservas'} confirmadas
                </p>
              </article>

              <article className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-5 space-y-1.5">
                <p className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--on-dark-muted)]">
                  Entradas emitidas
                </p>
                <p className="font-mono-tabular text-[26px] font-semibold text-[var(--paper)] leading-tight">
                  {overview.metrics.ticketsSold}
                </p>
                <p className="text-[12px] text-[var(--on-dark-secondary)]">
                  {overview.metrics.cancelledReservations} canceladas
                </p>
              </article>

              <article className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-5 space-y-1.5">
                <p className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--on-dark-muted)]">
                  Apartados en curso
                </p>
                <p className="font-mono-tabular text-[26px] font-semibold text-[var(--paper)] leading-tight">
                  {overview.metrics.activeHolds}
                </p>
                <p className="text-[12px] text-[var(--on-dark-secondary)]">
                  Butacas bloqueadas ahora mismo
                </p>
              </article>

              <article className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-5 space-y-1.5">
                <p className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--on-dark-muted)]">
                  Cartelera activa
                </p>
                <p className="font-mono-tabular text-[26px] font-semibold text-[var(--paper)] leading-tight">
                  {overview.metrics.upcomingShowtimes} funciones
                </p>
                <p className="text-[12px] text-[var(--on-dark-secondary)]">
                  {overview.metrics.moviesCount} películas en {overview.metrics.hallsCount} salas
                </p>
              </article>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Halls occupancy */}
              <section className="lg:col-span-5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--on-dark-border)] pb-3.5">
                  <div>
                    <SectionLabel>SALAS</SectionLabel>
                    <h2 className="font-display text-[22px] text-[var(--paper)] mt-1">
                      Ocupación por sala
                    </h2>
                  </div>
                  <button
                    type="button"
                    disabled={busyActionId === 'purge'}
                    onClick={() => void handlePurgeHolds()}
                    className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--paper)] hover:border-[var(--vermilion)] transition-colors cursor-pointer"
                  >
                    {busyActionId === 'purge' ? 'Limpiando...' : 'Purgar vencidos'}
                  </button>
                </div>

                <ul className="space-y-4">
                  {overview.halls.map((hall) => (
                    <li
                      key={hall.id}
                      className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)] p-4 space-y-2.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[var(--vermilion-on-dark)] block">
                            {hall.code}
                          </span>
                          <span className="text-[15px] font-semibold text-[var(--paper)]">
                            {hall.name}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-[14px] font-semibold text-[var(--paper)]">
                          {hall.occupancyPct}%
                        </span>
                      </div>

                      <div className="h-2 w-full rounded-full bg-[var(--elevated)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--vermilion)] transition-all duration-300"
                          style={{ width: `${Math.max(hall.soldSeats > 0 ? 4 : 0, hall.occupancyPct)}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[11px] text-[var(--on-dark-secondary)]">
                        <span>{hall.totalSeats} butacas/sala</span>
                        <span>{hall.showtimesCount} funciones</span>
                        <span>
                          {hall.soldSeats} vendidas · {hall.activeHolds} apartadas
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Box office by movie */}
              <section className="lg:col-span-7 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--on-dark-border)] pb-3.5">
                  <div>
                    <SectionLabel>TAQUILLA</SectionLabel>
                    <h2 className="font-display text-[22px] text-[var(--paper)] mt-1">
                      Rendimiento por película
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('showtimes');
                      setShowCreateShowtime(true);
                    }}
                    className="btn-primary text-[11px] uppercase tracking-[0.06em]"
                  >
                    + Nueva función
                  </button>
                </div>

                {overview.movies.length === 0 ? (
                  <p className="text-[14px] text-[var(--on-dark-secondary)] py-6 text-center">
                    No hay películas cargadas en la cartelera.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--on-dark-border)]">
                    {overview.movies.map((movie) => (
                      <li
                        key={movie.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-[var(--paper)] truncate">
                            {movie.title}
                          </p>
                          <p className="font-mono-tabular text-[12px] text-[var(--on-dark-secondary)]">
                            {movie.genre} · {movie.durationMinutes} min · {movie.showtimesCount}{' '}
                            {movie.showtimesCount === 1 ? 'función' : 'funciones'}
                          </p>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 font-mono-tabular">
                          <span className="text-[12px] text-[var(--on-dark-secondary)]">
                            {movie.ticketsSold} boletos
                          </span>
                          <span className="text-[15px] font-semibold text-[var(--paper)] min-w-[96px] text-right">
                            {formatCRC(movie.revenueCrc)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ===============================================================
            TAB 02: FUNCIONES
           =============================================================== */}
        {activeTab === 'showtimes' && overview && (
          <div className="palco-step-enter space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar funciones por sala">
                <button
                  type="button"
                  aria-pressed={showtimeHallFilter === 'ALL'}
                  onClick={() => setShowtimeHallFilter('ALL')}
                  className={`min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border font-mono-tabular text-[12px] uppercase tracking-[0.06em] cursor-pointer ${
                    showtimeHallFilter === 'ALL'
                      ? 'border-[var(--vermilion)] bg-[var(--vermilion)] text-white'
                      : 'border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--on-dark-secondary)] hover:text-[var(--paper)]'
                  }`}
                >
                  Todas ({showtimes.length})
                </button>
                {overview.halls.map((h) => (
                  <button
                    key={h.code}
                    type="button"
                    aria-pressed={showtimeHallFilter === h.code}
                    onClick={() => setShowtimeHallFilter(h.code)}
                    className={`min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border font-mono-tabular text-[12px] uppercase tracking-[0.06em] cursor-pointer ${
                      showtimeHallFilter === h.code
                        ? 'border-[var(--vermilion)] bg-[var(--vermilion)] text-white'
                        : 'border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--on-dark-secondary)] hover:text-[var(--paper)]'
                    }`}
                  >
                    {h.code}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowCreateShowtime((v) => !v)}
                className="btn-primary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em]"
              >
                {showCreateShowtime ? 'Ocultar formulario' : '+ Programar función'}
              </button>
            </div>

            {showCreateShowtime && (
              <CreateShowtimeForm
                adminKey={adminKey}
                movies={overview.movies}
                halls={overview.halls}
                onCancel={() => setShowCreateShowtime(false)}
                onCreated={() => {
                  setShowCreateShowtime(false);
                  setFeedback({ kind: 'ok', text: 'Nueva función programada y publicada en cartelera.' });
                  void loadAllAdminData(adminKey);
                }}
              />
            )}

            {filteredShowtimes.length === 0 ? (
              <div className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-10 text-center space-y-3">
                <p className="text-[16px] font-semibold text-[var(--paper)]">
                  No hay funciones para esta sala
                </p>
                <p className="text-[14px] text-[var(--on-dark-secondary)]">
                  Programa una nueva función o cambia el filtro de sala.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredShowtimes.map((st) => {
                  const pct = st.totalSeats > 0 ? Math.round((st.soldSeats / st.totalSeats) * 100) : 0;
                  const isStarted = Date.parse(st.startsAt) <= Date.now();
                  return (
                    <article
                      key={st.id}
                      className={`rounded-[var(--radius-sm)] border p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        isStarted
                          ? 'border-[var(--on-dark-border)] bg-[var(--elevated)]/60 opacity-85'
                          : 'border-[var(--on-dark-border)] bg-[var(--elevated)]'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular text-[11px] text-[var(--on-dark-muted)]">
                            #{st.id}
                          </span>
                          <h3 className="text-[16px] font-semibold text-[var(--paper)]">
                            {st.movieTitle}
                          </h3>
                          <span className="rounded-[var(--radius-sm)] border border-[var(--vermilion)]/60 bg-[var(--vermilion)]/15 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase text-[var(--paper)]">
                            {st.format}
                          </span>
                          {isStarted && (
                            <span className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase text-[var(--on-dark-muted)]">
                              Ya inició
                            </span>
                          )}
                        </div>
                        <p className="font-mono-tabular text-[12px] text-[var(--on-dark-secondary)] capitalize">
                          {formatCostaRicaDateLong(st.startsAt)} · {formatCostaRicaTime(st.startsAt)} ·{' '}
                          <span className="text-[var(--paper)]">{st.hallName}</span> ·{' '}
                          {formatCRC(st.basePriceCrc)}
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 shrink-0">
                        <div className="min-w-[160px] space-y-1">
                          <div className="flex items-center justify-between font-mono-tabular text-[11px] text-[var(--on-dark-secondary)]">
                            <span>
                              {st.soldSeats}/{st.totalSeats} vendidas
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--carbon)] overflow-hidden">
                            <div className="h-full bg-[var(--vermilion)]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isStarted ? (
                            <span className="inline-flex items-center justify-center min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--carbon)]/70 font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--on-dark-muted)]">
                              Venta cerrada
                            </span>
                          ) : (
                            <Link
                              to={`/funcion/${st.id}`}
                              className="btn-secondary flex-1 sm:flex-none text-[11px] uppercase tracking-[0.06em]"
                            >
                              Ver sala 3D
                            </Link>
                          )}
                          <button
                            type="button"
                            disabled={busyActionId === `st-${st.id}` || st.soldSeats > 0}
                            title={
                              st.soldSeats > 0
                                ? 'No se puede eliminar una función con boletos vendidos'
                                : 'Eliminar función'
                            }
                            onClick={() => void handleDeleteShowtime(st)}
                            className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--on-dark-secondary)] hover:border-[var(--vermilion)] hover:text-[var(--vermilion)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {busyActionId === `st-${st.id}` ? '...' : 'Eliminar'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ===============================================================
            TAB 03: PELÍCULAS
           =============================================================== */}
        {activeTab === 'movies' && overview && (
          <div className="palco-step-enter space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="font-mono-tabular text-[12px] uppercase tracking-[0.1em] text-[var(--on-dark-secondary)]">
                {overview.movies.length} películas registradas en base de datos
              </p>
              <button
                type="button"
                onClick={() => setShowCreateMovie((v) => !v)}
                className="btn-primary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em]"
              >
                {showCreateMovie ? 'Ocultar formulario' : '+ Agregar película'}
              </button>
            </div>

            {showCreateMovie && (
              <CreateMovieForm
                adminKey={adminKey}
                onCancel={() => setShowCreateMovie(false)}
                onCreated={() => {
                  setShowCreateMovie(false);
                  setFeedback({
                    kind: 'ok',
                    text: 'Película agregada. Ya puedes programarle funciones en la pestaña Funciones.',
                  });
                  void loadAllAdminData(adminKey);
                }}
              />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {overview.movies.map((movie) => (
                <article
                  key={movie.id}
                  className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="h-3.5 w-3.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: movie.inkColor }}
                        />
                        <h3 className="font-display text-[20px] leading-tight text-[var(--paper)] truncate">
                          {movie.title}
                        </h3>
                      </div>
                      <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] text-[var(--paper)] shrink-0">
                        {movie.rating}
                      </span>
                    </div>
                    <p className="font-mono-tabular text-[12px] text-[var(--on-dark-secondary)]">
                      {movie.genre} · {movie.durationMinutes} min · {movie.language} · {movie.releaseYear}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[var(--on-dark-border)] flex flex-wrap items-center justify-between gap-3">
                    <div className="font-mono-tabular text-[12px] text-[var(--on-dark-secondary)]">
                      <span className="text-[var(--paper)] font-semibold">{movie.showtimesCount}</span>{' '}
                      funciones ·{' '}
                      <span className="text-[var(--paper)] font-semibold">{movie.ticketsSold}</span>{' '}
                      boletos ({formatCRC(movie.revenueCrc)})
                    </div>

                    <button
                      type="button"
                      disabled={busyActionId === `mv-${movie.id}` || movie.ticketsSold > 0}
                      title={
                        movie.ticketsSold > 0
                          ? 'No puedes eliminar una película con entradas confirmadas'
                          : 'Eliminar película'
                      }
                      onClick={() => void handleDeleteMovie(movie.id, movie.title)}
                      className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--on-dark-secondary)] hover:border-[var(--vermilion)] hover:text-[var(--vermilion-on-dark)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {busyActionId === `mv-${movie.id}` ? '...' : 'Eliminar'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* ===============================================================
            TAB 04: RESERVAS Y VERIFICADOR QR
           =============================================================== */}
        {activeTab === 'reservations' && (
          <div className="palco-step-enter space-y-6">
            {/* Cryptographic QR Ticket Verifier */}
            <section
              ref={qrVerifierRef}
              className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-5 sm:p-6 space-y-4"
            >
              <div className="border-b border-[var(--on-dark-border)] pb-3">
                <SectionLabel>CONTROL DE ACCESO</SectionLabel>
                <h2 className="font-display text-[20px] text-[var(--paper)] mt-1">
                  Verificador de boleto QR
                </h2>
              </div>

              <form
                onSubmit={(e) => void handleVerifyQr(e)}
                className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-3 items-end"
              >
                <div>
                  <label htmlFor="admin-qr-code" className="block text-[12px] text-[var(--on-dark-secondary)] mb-1.5">
                    Código de reserva
                  </label>
                  <input
                    id="admin-qr-code"
                    type="text"
                    placeholder="PLC-XXXXXX"
                    value={qrCodeInput}
                    onChange={(e) => setQrCodeInput(e.target.value)}
                    className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-3 font-mono-tabular text-[14px] uppercase text-[var(--paper)]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-qr-sig" className="block text-[12px] text-[var(--on-dark-secondary)] mb-1.5">
                    Firma criptográfica (sig)
                  </label>
                  <input
                    id="admin-qr-sig"
                    type="text"
                    placeholder="Firma hex del QR"
                    value={qrSigInput}
                    onChange={(e) => setQrSigInput(e.target.value)}
                    className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-3 font-mono-tabular text-[13px] text-[var(--paper)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={qrChecking}
                  className="btn-primary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em]"
                >
                  {qrChecking ? 'Validando...' : 'Validar boleto'}
                </button>
              </form>

              {qrResult && (
                <div
                  role="status"
                  className={`palco-pop rounded-[var(--radius-sm)] border px-4 py-3 text-[13px] space-y-0.5 ${
                    qrResult.valid
                      ? 'border-[#3BE092] bg-[#1F8F5C]/20 text-[var(--paper)]'
                      : 'border-[var(--vermilion)] bg-[var(--vermilion)]/15 text-[var(--paper)]'
                  }`}
                >
                  <p className="font-semibold">{qrResult.message}</p>
                  {qrResult.detail && (
                    <p className="font-mono-tabular text-[12px] text-[var(--on-dark-secondary)]">
                      {qrResult.detail}
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Filter & search controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <input
                type="search"
                aria-label="Buscar reservas por código, comprador o película"
                placeholder="Buscar por código PLC, comprador, correo o película..."
                value={reservationQuery}
                onChange={(e) => setReservationQuery(e.target.value)}
                className="w-full sm:max-w-md min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] px-3.5 text-[14px] text-[var(--paper)] placeholder:text-[var(--on-dark-muted)]"
              />

              <div className="grid grid-cols-3 sm:flex items-center gap-1.5">
                {[
                  { id: 'all', label: 'Todas' },
                  { id: 'confirmed', label: 'Confirmadas' },
                  { id: 'cancelled', label: 'Canceladas' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={reservationStatusFilter === opt.id}
                    onClick={() => setReservationStatusFilter(opt.id)}
                    className={`min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border font-mono-tabular text-[11px] uppercase tracking-[0.06em] cursor-pointer ${
                      reservationStatusFilter === opt.id
                        ? 'border-[var(--vermilion)] bg-[var(--vermilion)] text-white'
                        : 'border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--on-dark-secondary)] hover:text-[var(--paper)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredReservations.length === 0 ? (
              <div className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-10 text-center space-y-2">
                <p className="text-[16px] font-semibold text-[var(--paper)]">
                  No se encontraron reservas
                </p>
                <p className="text-[14px] text-[var(--on-dark-secondary)]">
                  Cuando un comprador complete una orden en taquilla aparecerá aquí en tiempo real.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredReservations.map((r) => (
                  <article
                    key={r.code}
                    className="rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-[15px] font-semibold text-[var(--paper)]">
                          {r.code}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-[var(--radius-sm)] font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.08em] ${
                            r.status === 'confirmed'
                              ? 'bg-[#1F8F5C]/25 border border-[#3BE092]/60 text-[#9AF0C5]'
                              : 'bg-[#7A1F27]/35 border border-[#B53B46] text-[#F5C6CA]'
                          }`}
                        >
                          {r.status === 'confirmed' ? 'Confirmada' : 'Cancelada'}
                        </span>
                        <span className="font-mono-tabular text-[13px] font-semibold text-[var(--paper)]">
                          {formatCRC(r.totalCrc)}
                        </span>
                      </div>

                      <p className="text-[14px] text-[var(--paper)]">
                        {r.buyerName}{' '}
                        <span className="text-[var(--on-dark-secondary)]">({r.buyerEmail})</span>
                      </p>

                      <p className="font-mono-tabular text-[12px] text-[var(--on-dark-secondary)] capitalize">
                        {r.movieTitle} · {r.hallName} · {r.format} · {formatCostaRicaDateLong(r.startsAt)}{' '}
                        {formatCostaRicaTime(r.startsAt)}
                        {r.seats.length > 0 ? ` · Butacas: ${r.seats.join(', ')}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setQrCodeInput(r.code);
                          setQrSigInput(r.qrSignature);
                          setQrResult(null);
                          frameElementInView(qrVerifierRef.current, { mode: 'top' });
                        }}
                        className="min-h-[44px] px-3 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[var(--on-dark-secondary)] hover:text-[var(--paper)] hover:border-[var(--paper)] cursor-pointer"
                      >
                        Probar QR
                      </button>

                      <Link
                        to={`/entrada/${encodeURIComponent(r.code)}?t=${encodeURIComponent(r.accessToken)}`}
                        className="btn-secondary text-[11px] uppercase tracking-[0.06em]"
                      >
                        Ver boleto
                      </Link>

                      {r.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyActionId === `res-${r.code}`}
                          onClick={() => {
                            setCancelError(null);
                            setCancelTarget(r);
                          }}
                          className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border border-[#B53B46] bg-[#7A1F27]/35 font-mono-tabular text-[11px] uppercase tracking-[0.06em] text-[#F5C6CA] hover:bg-[#7A1F27] hover:text-white transition-colors cursor-pointer"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cancel Reservation Confirmation Dialog */}
      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-cancel-dialog-title"
          className="palco-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="palco-pop w-full max-w-md rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-6 space-y-5">
            <div className="space-y-2">
              <SectionLabel>CONFIRMAR CANCELACIÓN</SectionLabel>
              <h2
                id="admin-cancel-dialog-title"
                className="font-display text-[22px] text-[var(--paper)]"
              >
                ¿Cancelar reserva {cancelTarget.code}?
              </h2>
              <p className="text-[14px] text-[var(--on-dark-secondary)] leading-relaxed">
                Se anulará el boleto de <strong className="text-[var(--paper)]">{cancelTarget.buyerName}</strong> y sus butacas ({cancelTarget.seats.join(', ')}) quedarán disponibles inmediatamente en la sala 3D y 2D.
              </p>
            </div>

            {cancelError && (
              <div
                role="alert"
                className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-3.5 py-2.5 text-[13px] text-[var(--paper)]"
              >
                {cancelError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="btn-secondary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em]"
              >
                Mantener reserva
              </button>
              <button
                type="button"
                disabled={busyActionId === `res-${cancelTarget.code}`}
                onClick={() => void handleConfirmCancelReservation()}
                className="btn-primary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em]"
              >
                {busyActionId === `res-${cancelTarget.code}` ? 'Cancelando...' : 'Sí, cancelar y liberar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
