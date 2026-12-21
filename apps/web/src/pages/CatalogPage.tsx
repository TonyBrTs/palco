import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatCRC, type MovieSummary, type ShowtimeFormat } from '@palco/shared';
import { Layout } from '../components/Layout.js';
import { MoviePoster, getPosterTheme } from '../components/MoviePoster.js';
import { EmptyState, ErrorState } from '../components/StatusViews.js';
import { Badge, Button, Card, CatalogSkeleton, Tabs } from '../components/ui/index.js';
import { api } from '../lib/api.js';
import { formatCostaRicaTime, toCostaRicaDateKey } from '../lib/session.js';

type FormatFilter = 'ALL' | ShowtimeFormat;

interface DayOption {
  value: string;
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
      value: dateKey,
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
  const [spotlightSlug, setSpotlightSlug] = useState<string>('');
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

      if (data.movies.length > 0) {
        const imaxMovie =
          data.movies.find((m) => m.showtimes.some((st) => st.format === 'IMAX')) ?? data.movies[0];
        setSpotlightSlug((prev) => prev || imaxMovie.slug);
      }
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

  const featuredMovie = useMemo(() => {
    if (allMovies.length === 0) return null;
    return allMovies.find((m) => m.slug === spotlightSlug) ?? allMovies[0];
  }, [allMovies, spotlightSlug]);

  const featuredTheme = useMemo(
    () => getPosterTheme(featuredMovie?.posterKey ?? 'horizonte-de-sal'),
    [featuredMovie]
  );

  const featuredNextShowtimes = useMemo(() => {
    if (!featuredMovie) return [];
    const sorted = [...featuredMovie.showtimes].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const forSelectedDay = sorted.filter(
      (st) => !selectedDate || toCostaRicaDateKey(st.startsAt) === selectedDate
    );
    return (forSelectedDay.length > 0 ? forSelectedDay : sorted).slice(0, 3);
  }, [featuredMovie, selectedDate]);

  const featuredFormats = useMemo(() => {
    if (!featuredMovie) return [];
    return Array.from(new Set(featuredMovie.showtimes.map((st) => st.format)));
  }, [featuredMovie]);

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

  const totalVisibleShowtimes = useMemo(
    () => filteredMovies.reduce((sum, m) => sum + m.showtimes.length, 0),
    [filteredMovies]
  );

  const firstAvailableDate = useMemo(() => {
    return (
      allMovies
        .flatMap((m) => m.showtimes)
        .map((st) => toCostaRicaDateKey(st.startsAt))
        .sort()[0] ?? ''
    );
  }, [allMovies]);

  const formats: Array<{ value: FormatFilter; label: string }> = [
    { value: 'ALL', label: 'Todos los formatos' },
    { value: '2D', label: '2D' },
    { value: '3D', label: '3D' },
    { value: 'IMAX', label: 'IMAX' },
  ];

  const primaryFeaturedShowtime =
    featuredNextShowtimes.find((st) => st.availableSeats > 0) ?? featuredNextShowtimes[0] ?? null;

  return (
    <Layout>
      {loading && <CatalogSkeleton />}

      {!loading && error && <ErrorState message={error} onRetry={loadCatalog} />}

      {!loading && !error && (
        <div className="space-y-12">
          {/* Cinematic Spotlight Hero */}
          {featuredMovie && (
            <section
              aria-label="Película destacada en cartelera"
              className="relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-1)] shadow-[var(--shadow-card)]"
              style={{
                backgroundImage: `radial-gradient(ellipse 68% 85% at 18% 15%, ${featuredTheme.backdropWash}, transparent 65%), linear-gradient(135deg, ${featuredTheme.bg1} 0%, #0d0f14 55%, #13151d 100%)`,
              }}
            >
              <div className="p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-[1.08fr_1fr] gap-8 lg:gap-10 items-center">
                {/* Editorial Hero Copy */}
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
                    <Badge variant="neutral" mono>
                      {featuredMovie.rating}
                    </Badge>
                    <span>{featuredMovie.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span>{featuredMovie.genre}</span>
                    <span aria-hidden="true">·</span>
                    <span>{featuredMovie.language}</span>
                    {featuredFormats.map((fmt) => (
                      <Badge key={fmt} variant={fmt === 'IMAX' ? 'gold' : 'neutral'} mono>
                        {fmt}
                      </Badge>
                    ))}
                  </div>

                  <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-[-0.02em] leading-[1.08] text-[var(--text-primary)]">
                    {featuredMovie.title}
                  </h1>

                  <p className="text-base leading-relaxed text-[var(--text-secondary)] max-w-2xl">
                    {featuredMovie.synopsis}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {primaryFeaturedShowtime && (
                      <Button
                        size="lg"
                        onClick={() => navigate(`/funcion/${primaryFeaturedShowtime.id}`)}
                      >
                        Escoger asientos en 3D
                      </Button>
                    )}
                    <a
                      href="#cartelera-funciones"
                      className="btn-secondary inline-flex items-center justify-center min-h-[48px] px-5"
                    >
                      Ver toda la cartelera
                    </a>
                  </div>
                </div>

                {/* Right Editorial Feature Panel: Sculpted Poster + Next Showtimes */}
                <div className="grid grid-cols-1 sm:grid-cols-[152px_1fr] gap-5 items-stretch rounded-[var(--radius-lg)] border border-white/10 bg-[#0b0d12]/88 p-4 sm:p-5">
                  <div className="w-full max-w-[170px] mx-auto sm:mx-0">
                    <MoviePoster
                      posterKey={featuredMovie.posterKey}
                      title={featuredMovie.title}
                      genre={featuredMovie.genre}
                      year={featuredMovie.releaseYear}
                      rating={featuredMovie.rating}
                      className="aspect-[5/7]"
                    />
                  </div>

                  <div className="flex flex-col justify-between gap-3 min-w-0">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold)]">
                        Próximas funciones
                      </p>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Hora de Costa Rica · Selección directa en 3D
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {featuredNextShowtimes.map((st) => {
                        const soldOut = st.availableSeats === 0;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            disabled={soldOut}
                            onClick={() => navigate(`/funcion/${st.id}`)}
                            className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--accent-gold)] hover:bg-[var(--surface-3)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-tabular text-[15px] font-semibold text-[var(--text-primary)] whitespace-nowrap">
                                  {formatCostaRicaTime(st.startsAt)}
                                </span>
                                <Badge variant={st.format === 'IMAX' ? 'gold' : 'neutral'} mono>
                                  {st.format}
                                </Badge>
                              </div>
                              <p className="text-sm text-[var(--text-secondary)] mt-0.5 truncate">
                                {st.hallName}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="block font-mono-tabular text-sm font-semibold text-[var(--accent-gold)] whitespace-nowrap">
                                {formatCRC(st.basePriceCrc)}
                              </span>
                              <span className="block text-xs text-[var(--text-secondary)] whitespace-nowrap">
                                {soldOut ? 'Agotada' : `${st.availableSeats} libres`}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Interactive Featured Film Selector Strip */}
              {allMovies.length > 1 && (
                <div className="border-t border-white/10 bg-[#0b0c10]/70 px-6 sm:px-8 lg:px-10 py-3.5">
                  <div
                    role="tablist"
                    aria-label="Cambiar película destacada"
                    className="flex items-center gap-2 overflow-x-auto pb-0.5"
                  >
                    {allMovies.map((movie) => {
                      const active = movie.slug === featuredMovie.slug;
                      return (
                        <button
                          key={movie.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSpotlightSlug(movie.slug)}
                          className={`shrink-0 min-h-[40px] px-3.5 rounded-[var(--radius-sm)] border text-sm font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-muted)] text-[var(--text-primary)]'
                              : 'border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {movie.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Filter & Schedule Section */}
          <section id="cartelera-funciones" aria-labelledby="cartelera-heading" className="space-y-6">
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between border-b border-[var(--border-subtle)] pb-5">
              <div>
                <h2
                  id="cartelera-heading"
                  className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]"
                >
                  Cartelera y horarios
                </h2>
                <p className="mt-1 text-[15px] text-[var(--text-secondary)]">
                  Elige el día y el formato para entrar directamente a la sala 3D y apartar tus campos.
                </p>
              </div>
              <p className="font-mono-tabular text-sm text-[var(--text-secondary)]">
                {filteredMovies.length}{' '}
                {filteredMovies.length === 1 ? 'película' : 'películas'} · {totalVisibleShowtimes}{' '}
                {totalVisibleShowtimes === 1 ? 'función' : 'funciones'}
              </p>
            </div>

            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <Tabs
                label="Seleccionar fecha"
                options={dayOptions}
                value={selectedDate}
                onChange={setSelectedDate}
                panelId="catalog-showtimes-panel"
              />

              <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por formato">
                {formats.map((f) => {
                  const active = formatFilter === f.value;
                  return (
                    <Button
                      key={f.value}
                      size="sm"
                      variant={active ? 'primary' : 'secondary'}
                      aria-pressed={active}
                      onClick={() => setFormatFilter(f.value)}
                    >
                      {f.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            {filteredMovies.length === 0 ? (
              <EmptyState
                title="No hay funciones con estos filtros"
                description="Prueba seleccionando otro formato o un día diferente para ver los horarios disponibles."
                actionLabel="Ver todos los horarios"
                onAction={() => {
                  setFormatFilter('ALL');
                  setSelectedDate(firstAvailableDate || dayOptions[0]?.value || '');
                }}
              />
            ) : (
              <div id="catalog-showtimes-panel" role="tabpanel" className="space-y-6">
                {filteredMovies.map((movie) => (
                  <Card
                    key={movie.id}
                    variant="default"
                    className="grid grid-cols-1 md:grid-cols-[205px_1fr] gap-6"
                  >
                    <div className="w-full max-w-[220px] mx-auto md:mx-0">
                      <MoviePoster
                        posterKey={movie.posterKey}
                        title={movie.title}
                        genre={movie.genre}
                        year={movie.releaseYear}
                        rating={movie.rating}
                        className="aspect-[5/7]"
                      />
                    </div>

                    <div className="flex flex-col justify-between gap-6">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)] mb-2">
                          <Badge variant="neutral" mono>
                            {movie.rating}
                          </Badge>
                          <span>{movie.durationMinutes} min</span>
                          <span aria-hidden="true">·</span>
                          <span>{movie.genre}</span>
                          <span aria-hidden="true">·</span>
                          <span>{movie.language}</span>
                        </div>

                        <h3 className="font-display text-2xl sm:text-[1.75rem] font-semibold text-[var(--text-primary)]">
                          {movie.title}
                        </h3>
                        <p className="mt-2 text-[15px] leading-relaxed text-[var(--text-secondary)] max-w-2xl">
                          {movie.synopsis}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] mb-3">
                          Funciones disponibles
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {movie.showtimes.map((st) => {
                            const soldOut = st.availableSeats === 0;
                            const availRatio =
                              st.totalSeats > 0
                                ? Math.max(0, Math.min(100, Math.round((st.availableSeats / st.totalSeats) * 100)))
                                : 0;

                            return (
                              <button
                                key={st.id}
                                type="button"
                                disabled={soldOut}
                                onClick={() => navigate(`/funcion/${st.id}`)}
                                className="group flex flex-col items-start justify-between gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-4 text-left transition-colors hover:border-[var(--accent-gold)] hover:bg-[var(--surface-3)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer min-h-[44px]"
                              >
                                <div className="w-full flex items-center justify-between gap-2">
                                  <span className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-gold)]">
                                    {formatCostaRicaTime(st.startsAt)}
                                  </span>
                                  <Badge variant={st.format === 'IMAX' ? 'gold' : 'neutral'} mono>
                                    {st.format}
                                  </Badge>
                                </div>

                                <div className="w-full flex items-center justify-between text-sm text-[var(--text-secondary)]">
                                  <span>{st.hallName}</span>
                                  <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                                    {formatCRC(st.basePriceCrc)}
                                  </span>
                                </div>

                                <div className="w-full space-y-1.5 pt-1.5 border-t border-[var(--border-subtle)]">
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-base)]">
                                    <div
                                      className={`h-full rounded-full ${
                                        soldOut ? 'bg-[var(--status-error)]' : 'bg-[var(--status-ok)]'
                                      }`}
                                      style={{ width: `${availRatio}%` }}
                                    />
                                  </div>
                                  <div className="flex items-center justify-between text-sm">
                                    <span
                                      className={
                                        soldOut
                                          ? 'text-[var(--status-error)] font-medium'
                                          : 'text-[#8ee3b6]'
                                      }
                                    >
                                      {soldOut ? 'Agotada' : `${st.availableSeats} libres`}
                                    </span>
                                    {!soldOut && (
                                      <span className="text-[var(--accent-gold)] font-semibold">
                                        Sala 3D
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Honest Architectural Experience Band */}
          <section
            aria-label="Experiencia en Palco"
            className="border-t border-[var(--border-subtle)] pt-10 grid grid-cols-1 md:grid-cols-3 gap-6"
          >
            <div className="space-y-1.5">
              <p className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                01 · Sala interactiva
              </p>
              <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Elección en 3D y mapa 2D
              </h3>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                Selecciona tu butaca en un clic con disponibilidad en vivo, previsualiza el ángulo 360° hacia la pantalla o alterna al mapa 2D con teclado.
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                02 · Colones y horario local
              </p>
              <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Tarifas claras en Costa Rica
              </h3>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                Todos los precios se muestran y validan en el servidor en colones (₡), diferenciando butacas estándar, VIP y accesibles sin cargos ocultos.
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                03 · Acceso inmediato
              </p>
              <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Boleto digital con QR firmado
              </h3>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                Al confirmar recibes tu entrada con código único verificable, lista para descargar en PNG, imprimir o consultar desde Mis entradas.
              </p>
            </div>
          </section>
        </div>
      )}
    </Layout>
  );
}
