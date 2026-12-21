import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatCRC, type MovieSummary, type ShowtimeFormat } from '@palco/shared';
import { Layout } from '../components/Layout.js';
import { MoviePoster } from '../components/MoviePoster.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews.js';
import { api } from '../lib/api.js';
import { formatCostaRicaTime, toCostaRicaDateKey } from '../lib/session.js';

type FormatFilter = 'ALL' | ShowtimeFormat;

interface DayOption {
  dateKey: string;
  label: string;
  sublabel: string;
}

function buildDayOptions(serverTimeIso: string): DayOption[] {
  const baseMs = Date.parse(serverTimeIso);
  const crOffsetMs = -6 * 60 * 60 * 1000;
  const crNow = new Date(baseMs + crOffsetMs);

  const options: DayOption[] = [];
  for (let i = 0; i < 4; i++) {
    const utcMidday = Date.UTC(
      crNow.getUTCFullYear(),
      crNow.getUTCMonth(),
      crNow.getUTCDate() + i,
      18,
      0,
      0
    );
    const d = new Date(utcMidday);
    const dateKey = toCostaRicaDateKey(d.toISOString());
    const weekday = new Intl.DateTimeFormat('es-CR', {
      weekday: 'short',
      timeZone: 'America/Costa_Rica',
    }).format(d);
    const dayMonth = new Intl.DateTimeFormat('es-CR', {
      day: 'numeric',
      month: 'short',
      timeZone: 'America/Costa_Rica',
    }).format(d);

    options.push({
      dateKey,
      label: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : weekday.replace('.', ''),
      sublabel: dayMonth,
    });
  }
  return options;
}

export function CatalogPage() {
  const navigate = useNavigate();
  const [allMovies, setAllMovies] = useState<MovieSummary[]>([]);
  const [serverTime, setServerTime] = useState<string>(() => new Date().toISOString());
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getMovies();
      setAllMovies(data.movies);
      setServerTime(data.serverTime);
      const firstAvailableDate = data.movies
        .flatMap((m) => m.showtimes)
        .map((st) => toCostaRicaDateKey(st.startsAt))
        .sort()[0];
      const defaultDate = firstAvailableDate ?? toCostaRicaDateKey(data.serverTime);
      setSelectedDate((prev) => prev || defaultDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cargar la cartelera.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const dayOptions = useMemo(() => buildDayOptions(serverTime), [serverTime]);

  const filteredMovies = useMemo(() => {
    return allMovies
      .map((movie) => ({
        ...movie,
        showtimes: movie.showtimes.filter((st) => {
          const matchesDate = !selectedDate || toCostaRicaDateKey(st.startsAt) === selectedDate;
          const matchesFormat = formatFilter === 'ALL' || st.format === formatFilter;
          return matchesDate && matchesFormat;
        }),
      }))
      .filter((movie) => movie.showtimes.length > 0);
  }, [allMovies, selectedDate, formatFilter]);

  const firstAvailableDate = useMemo(() => {
    return (
      allMovies
        .flatMap((m) => m.showtimes)
        .map((st) => toCostaRicaDateKey(st.startsAt))
        .sort()[0] ?? ''
    );
  }, [allMovies]);

  const handleDayKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIdx =
      e.key === 'ArrowRight'
        ? (idx + 1) % dayOptions.length
        : (idx - 1 + dayOptions.length) % dayOptions.length;
    setSelectedDate(dayOptions[nextIdx].dateKey);
  };

  const formats: Array<{ value: FormatFilter; label: string }> = [
    { value: 'ALL', label: 'Todos los formatos' },
    { value: '2D', label: '2D' },
    { value: '3D', label: '3D' },
    { value: 'IMAX', label: 'IMAX' },
  ];

  return (
    <Layout>
      <section className="mb-8 border-b border-[var(--border-subtle)] pb-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-[var(--accent-gold)] font-medium mb-2">
              Cartelera en vivo
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text-primary)]">
              Escoge tu función y explora la sala en 3D
            </h1>
          </div>
          <p className="max-w-md text-sm text-[var(--text-secondary)]">
            Elige una película y un horario para entrar a la sala, ver el ángulo real desde tu campo y apartarlo al instante en colones.
          </p>
        </div>

        {/* Date & Format controls */}
        <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Seleccionar fecha">
            {dayOptions.map((day, idx) => {
              const active = selectedDate === day.dateKey;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls="catalog-showtimes-panel"
                  onClick={() => setSelectedDate(day.dateKey)}
                  onKeyDown={(e) => handleDayKeyDown(e, idx)}
                  className={`min-h-[44px] px-4 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent-gold)] bg-[#261f14] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="block text-sm font-semibold capitalize">{day.label}</span>
                  <span className="block text-xs opacity-80">{day.sublabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por formato">
            {formats.map((f) => {
              const active = formatFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFormatFilter(f.value)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)] text-[var(--accent-gold-ink)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {loading && <LoadingState message="Cargando cartelera y disponibilidad en vivo..." />}

      {!loading && error && <ErrorState message={error} onRetry={loadCatalog} />}

      {!loading && !error && filteredMovies.length === 0 && (
        <EmptyState
          title="No hay funciones con estos filtros"
          description="Prueba seleccionando otro formato o un día diferente para ver los horarios disponibles."
          actionLabel="Ver todos los horarios"
          onAction={() => {
            setFormatFilter('ALL');
            setSelectedDate(firstAvailableDate || dayOptions[0]?.dateKey || '');
          }}
        />
      )}

      {!loading && !error && filteredMovies.length > 0 && (
        <div id="catalog-showtimes-panel" role="tabpanel" className="space-y-6">
          {filteredMovies.map((movie) => (
            <article
              key={movie.id}
              className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5"
            >
              <div className="w-full max-w-[220px] mx-auto md:mx-0">
                <MoviePoster
                  posterKey={movie.posterKey}
                  title={movie.title}
                  genre={movie.genre}
                  year={movie.releaseYear}
                  className="aspect-[5/7]"
                />
              </div>

              <div className="flex flex-col justify-between gap-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mb-2">
                    <span className="rounded border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 py-0.5 font-mono-tabular text-[var(--text-primary)]">
                      {movie.rating}
                    </span>
                    <span>{movie.durationMinutes} min</span>
                    <span>·</span>
                    <span>{movie.genre}</span>
                    <span>·</span>
                    <span>{movie.language}</span>
                  </div>

                  <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    {movie.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)] max-w-2xl">
                    {movie.synopsis}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-3">
                    Funciones disponibles
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {movie.showtimes.map((st) => {
                      const soldOut = st.availableSeats === 0;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          disabled={soldOut}
                          onClick={() => navigate(`/funcion/${st.id}`)}
                          className="group flex flex-col items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5 text-left transition-colors hover:border-[var(--accent-gold)] hover:bg-[#2a2722] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer min-h-[44px]"
                        >
                          <div className="w-full flex items-center justify-between gap-2">
                            <span className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-gold)]">
                              {formatCostaRicaTime(st.startsAt)}
                            </span>
                            <span className="rounded bg-[#141418] border border-[var(--border-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-gold)]">
                              {st.format}
                            </span>
                          </div>

                          <div className="w-full flex items-center justify-between text-xs text-[var(--text-secondary)]">
                            <span>{st.hallName}</span>
                            <span className="font-mono-tabular text-[var(--text-primary)]">
                              Desde {formatCRC(st.basePriceCrc)}
                            </span>
                          </div>

                          <div className="w-full pt-1 border-t border-[var(--border-subtle)]/70 flex items-center justify-between text-xs">
                            <span className={soldOut ? 'text-[var(--status-error)]' : 'text-[var(--status-ok)]'}>
                              {soldOut ? 'Agotada' : `${st.availableSeats} campos libres`}
                            </span>
                            {!soldOut && (
                              <span className="text-[var(--accent-gold)] font-medium">
                                Escoger en 3D
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </Layout>
  );
}
