import { formatCRC, type MovieSummary, type ShowtimeSummary } from '@palco/shared';
import { getPosterTheme } from '../MoviePoster.js';
import { toCostaRicaDateKey } from '../../lib/session.js';
import {
  assignShowtimeLanes,
  computeTimelineRange,
  formatAxisHour,
  formatCompactCrTime,
  getCostaRicaMinutesOfDay,
  shortHallName,
} from './timelineUtils.js';

interface TimelineBoardProps {
  movies: MovieSummary[];
  selectedDate: string;
  serverTime: string;
  activeMovieSlug: string;
  activatingShowtimeId: number | null;
  onSelectMovie: (slug: string) => void;
  onSelectShowtime: (showtime: ShowtimeSummary, triggerEl: HTMLButtonElement) => void;
}

const LANE_HEIGHT_PX = 104;
const ROW_PADDING_Y_PX = 12;

function buildAccessibleShowtimeLabel(movieTitle: string, st: ShowtimeSummary): string {
  const { full } = formatCompactCrTime(st.startsAt);
  const hall = shortHallName(st.hallName);
  const availability = st.availableSeats === 0 ? 'agotada' : `${st.availableSeats} libres`;
  return `${movieTitle}, ${full}, ${st.format}, ${hall}, ${formatCRC(st.basePriceCrc)}, ${availability}`;
}

export function TimelineBoard({
  movies,
  selectedDate,
  serverTime,
  activeMovieSlug,
  activatingShowtimeId,
  onSelectMovie,
  onSelectShowtime,
}: TimelineBoardProps) {
  const range = computeTimelineRange(movies);
  const totalMinutes = range.endMin - range.startMin;

  const isTodaySelected = selectedDate === toCostaRicaDateKey(serverTime);
  const nowMinutes = getCostaRicaMinutesOfDay(serverTime);
  const showNowMarker =
    isTodaySelected && nowMinutes >= range.startMin && nowMinutes <= range.endMin;
  const nowPercent = ((nowMinutes - range.startMin) / totalMinutes) * 100;
  const nowFormatted = formatCompactCrTime(serverTime).full;

  // Chronological list for mobile (< 900px)
  const mobileChronological = movies
    .flatMap((movie) =>
      movie.showtimes.map((showtime) => ({
        movie,
        showtime,
      }))
    )
    .sort((a, b) => a.showtime.startsAt.localeCompare(b.showtime.startsAt));

  return (
    <div id="catalog-showtimes-panel" role="tabpanel">
      {/* Desktop (>= 900px): Línea de tiempo del día */}
      <div className="hidden min-[900px]:block border-b border-[var(--tinta)] bg-[var(--papel)]">
        {/* Regla de horas */}
        <div className="grid grid-cols-[236px_1fr] border-b border-[var(--tinta)] bg-[var(--surface-1)]">
          <div className="px-4 py-2.5 border-r border-[var(--tinta)] flex items-center justify-between">
            <span className="text-[14px] font-bold text-[var(--tinta)]">Película</span>
            <span className="text-[14px] text-[var(--text-secondary)]">Duración</span>
          </div>
          <div className="relative h-11 overflow-hidden">
            {range.ticks.map((hour, idx) => {
              const leftPct = ((hour * 60 - range.startMin) / totalMinutes) * 100;
              return (
                <div
                  key={hour}
                  className="absolute top-0 bottom-0 border-l border-[var(--border-subtle)] pl-2 flex items-center"
                  style={{ left: `${leftPct}%` }}
                >
                  <span className="font-tabular text-[14px] font-bold text-[var(--tinta)] whitespace-nowrap">
                    {formatAxisHour(hour, idx === 0)}
                  </span>
                </div>
              );
            })}

            {showNowMarker && (
              <div
                aria-hidden="true"
                className="absolute top-0 bottom-0 z-10 pointer-events-none"
                style={{ left: `${nowPercent}%` }}
              >
                <span className="inline-block bg-[var(--cobalto)] text-white text-[12px] font-bold px-1.5 py-0.5 leading-none -translate-x-1/2">
                  Ahora
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Filas de películas (HTML semántico: lista de películas con lista de funciones dentro) */}
        <ul aria-label="Línea de tiempo de funciones del día" className="divide-y divide-[var(--tinta)]">
          {movies.map((movie) => {
            const theme = getPosterTheme(movie.inkColor, movie.posterKey);
            const isSelectedMovie = movie.slug === activeMovieSlug;
            const { placed, laneCount } = assignShowtimeLanes(
              movie.showtimes,
              movie.durationMinutes
            );
            const trackHeight = laneCount * LANE_HEIGHT_PX + ROW_PADDING_Y_PX * 2;

            return (
              <li
                key={movie.id}
                className="grid grid-cols-[236px_1fr] bg-[var(--papel)]"
              >
                {/* Columna de película */}
                <div className="border-r border-[var(--tinta)] flex items-stretch">
                  <span
                    aria-hidden="true"
                    className="w-2.5 shrink-0"
                    style={{ backgroundColor: theme.ink }}
                  />
                  <button
                    type="button"
                    aria-pressed={isSelectedMovie}
                    onClick={() => onSelectMovie(movie.slug)}
                    className={`flex-1 min-h-[44px] px-3.5 py-3 text-left flex flex-col justify-center gap-1 transition-colors cursor-pointer ${
                      isSelectedMovie
                        ? 'bg-[var(--tinta)] text-white'
                        : 'bg-[var(--papel)] text-[var(--tinta)] hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    <span className="font-display text-[28px] leading-[1.02] font-extrabold">
                      {movie.title}
                    </span>
                    <span
                      className={`font-tabular text-[14px] ${
                        isSelectedMovie ? 'text-white/85' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {movie.durationMinutes} min · {movie.rating}
                    </span>
                  </button>
                </div>

                {/* Carril de horarios proporcionales */}
                <div
                  className="relative"
                  style={{ height: `${trackHeight}px` }}
                >
                  {/* Guías verticales de hora */}
                  {range.ticks.map((hour) => {
                    const leftPct = ((hour * 60 - range.startMin) / totalMinutes) * 100;
                    return (
                      <div
                        key={hour}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 bottom-0 border-l border-[var(--border-subtle)]"
                        style={{ left: `${leftPct}%` }}
                      />
                    );
                  })}

                  {/* Línea vertical de la hora actual según serverTime */}
                  {showNowMarker && (
                    <div
                      aria-label={`Hora actual: ${nowFormatted}`}
                      className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-[var(--cobalto)]"
                      style={{ left: `${nowPercent}%` }}
                    />
                  )}

                  {/* Lista semántica de funciones de esta película */}
                  <ul
                    aria-label={`Funciones de ${movie.title}`}
                    className="relative w-full h-full list-none m-0 p-0"
                  >
                    {placed.map(({ showtime: st, startMin, endMin, lane }) => {
                      const soldOut = st.availableSeats === 0;
                      const isImax = st.format === 'IMAX';
                      const isActivating = activatingShowtimeId === st.id;
                      const useMarquesina = !soldOut && (isImax || isActivating);

                      const leftPct = ((startMin - range.startMin) / totalMinutes) * 100;
                      const widthPct = ((endMin - startMin) / totalMinutes) * 100;
                      const topPx = ROW_PADDING_Y_PX + lane * LANE_HEIGHT_PX;

                      const occupiedRatio =
                        st.totalSeats > 0
                          ? Math.max(
                              0,
                              Math.min(
                                100,
                                Math.round(((st.totalSeats - st.availableSeats) / st.totalSeats) * 100)
                              )
                            )
                          : 0;

                      const time = formatCompactCrTime(st.startsAt);
                      const hall = shortHallName(st.hallName);

                      return (
                        <li
                          key={st.id}
                          className="absolute pr-1"
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            top: `${topPx}px`,
                            height: `${LANE_HEIGHT_PX - 6}px`,
                          }}
                        >
                          <div className="flex flex-col h-full">
                            <button
                              type="button"
                              disabled={soldOut}
                              aria-label={buildAccessibleShowtimeLabel(movie.title, st)}
                              onClick={(e) => onSelectShowtime(st, e.currentTarget)}
                              className={`relative w-full flex-1 min-h-[44px] overflow-hidden border border-[var(--tinta)] rounded-[2px] px-2.5 py-1.5 text-left flex flex-col justify-between transition-colors ${
                                soldOut
                                  ? 'showtime-sold-out cursor-not-allowed'
                                  : useMarquesina
                                    ? 'bg-[var(--marquesina)] text-[var(--tinta)] cursor-pointer hover:outline hover:outline-2 hover:outline-[var(--cobalto)]'
                                    : 'text-white cursor-pointer hover:outline hover:outline-2 hover:outline-[var(--cobalto)]'
                              }`}
                              style={
                                !soldOut && !useMarquesina
                                  ? { backgroundColor: theme.ink }
                                  : undefined
                              }
                            >
                              {/* Relleno de ocupación desde abajo con tono más oscuro */}
                              {!soldOut && occupiedRatio > 0 && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-x-0 bottom-0"
                                  style={{
                                    height: `${occupiedRatio}%`,
                                    backgroundColor: useMarquesina ? '#E0B000' : theme.inkDark,
                                  }}
                                />
                              )}

                              <div className="relative z-10 flex items-baseline justify-between gap-2">
                                <span className="font-display font-tabular text-[24px] xl:text-[28px] leading-none font-extrabold whitespace-nowrap">
                                  {time.main}{' '}
                                  <span className="font-sans text-[13px] xl:text-[14px] font-bold">
                                    {time.period.replace(' ', '')}
                                  </span>
                                </span>
                                <span
                                  className={`shrink-0 px-1.5 py-0.5 text-[13px] xl:text-[14px] leading-none font-bold border ${
                                    soldOut
                                      ? 'border-[var(--tinta)] bg-[var(--papel)] text-[var(--tinta)]'
                                      : useMarquesina
                                        ? 'border-[var(--tinta)] bg-[var(--tinta)] text-[var(--marquesina)]'
                                        : 'border-white/70 bg-transparent text-white'
                                  }`}
                                >
                                  {st.format}
                                </span>
                              </div>

                              <div className="relative z-10 flex items-baseline justify-between gap-1 text-[14px] leading-tight">
                                <span className="truncate font-bold">{hall}</span>
                                <span className="font-tabular font-bold whitespace-nowrap">
                                  {soldOut ? 'Agotada' : formatCRC(st.basePriceCrc)}
                                </span>
                              </div>
                            </button>

                            <p
                              aria-hidden="true"
                              className="mt-1 font-tabular text-[14px] leading-none text-[var(--tinta)] truncate"
                            >
                              {soldOut ? 'Agotada' : `${st.availableSeats} libres`}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Móvil (< 900px): Lista cronológica ordenada por hora */}
      <div className="min-[900px]:hidden border-b border-[var(--tinta)] bg-[var(--papel)]">
        {showNowMarker && (
          <div className="px-4 py-2 border-b border-[var(--tinta)] bg-[var(--surface-1)] flex items-center justify-between text-[14px]">
            <span className="font-bold text-[var(--cobalto)]">Hora actual en Costa Rica</span>
            <span className="font-tabular font-bold text-[var(--tinta)]">{nowFormatted}</span>
          </div>
        )}

        <ol aria-label="Funciones del día ordenadas por hora" className="divide-y divide-[var(--tinta)]">
          {mobileChronological.map(({ movie, showtime: st }) => {
            const theme = getPosterTheme(movie.inkColor, movie.posterKey);
            const soldOut = st.availableSeats === 0;
            const isImax = st.format === 'IMAX';
            const isActivating = activatingShowtimeId === st.id;
            const useMarquesina = !soldOut && (isImax || isActivating);
            const time = formatCompactCrTime(st.startsAt);
            const hall = shortHallName(st.hallName);
            const occupiedRatio =
              st.totalSeats > 0
                ? Math.max(
                    0,
                    Math.min(
                      100,
                      Math.round(((st.totalSeats - st.availableSeats) / st.totalSeats) * 100)
                    )
                  )
                : 0;

            return (
              <li key={st.id} className="bg-[var(--papel)]">
                <div className="flex items-stretch">
                  <button
                    type="button"
                    disabled={soldOut}
                    aria-label={buildAccessibleShowtimeLabel(movie.title, st)}
                    onClick={(e) => onSelectShowtime(st, e.currentTarget)}
                    className={`flex-1 min-h-[76px] flex items-stretch text-left transition-colors ${
                      soldOut
                        ? 'showtime-sold-out cursor-not-allowed'
                        : 'bg-[var(--papel)] hover:bg-[var(--surface-2)] cursor-pointer'
                    }`}
                  >
                    {/* Hora grande a la izquierda sobre la tinta de la película (o marquesina si IMAX) */}
                    <div
                      className={`relative w-[124px] shrink-0 overflow-hidden border-r border-[var(--tinta)] px-3 py-3 flex flex-col justify-center ${
                        soldOut
                          ? 'showtime-sold-out text-[var(--tinta)]'
                          : useMarquesina
                            ? 'bg-[var(--marquesina)] text-[var(--tinta)]'
                            : 'text-white'
                      }`}
                      style={
                        !soldOut && !useMarquesina ? { backgroundColor: theme.ink } : undefined
                      }
                    >
                      {!soldOut && occupiedRatio > 0 && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0"
                          style={{
                            height: `${occupiedRatio}%`,
                            backgroundColor: useMarquesina ? '#E0B000' : theme.inkDark,
                          }}
                        />
                      )}
                      <span className="relative z-10 font-display font-tabular text-[44px] leading-[0.9] font-extrabold">
                        {time.main}
                      </span>
                      <span className="relative z-10 font-tabular text-[14px] font-bold mt-1">
                        {time.period}
                      </span>
                    </div>

                    {/* Película y datos a la derecha */}
                    <div className="flex-1 min-w-0 px-3.5 py-3 flex flex-col justify-between gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-display text-[28px] leading-[1.02] font-extrabold text-[var(--tinta)]">
                          {movie.title}
                        </span>
                        <span
                          className={`shrink-0 px-2 py-0.5 text-[14px] leading-tight font-bold border border-[var(--tinta)] ${
                            isImax
                              ? 'bg-[var(--marquesina)] text-[var(--tinta)]'
                              : 'bg-[var(--surface-1)] text-[var(--tinta)]'
                          }`}
                        >
                          {st.format}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[14px]">
                        <span className="text-[var(--text-secondary)]">
                          {hall} · {movie.durationMinutes} min
                        </span>
                        <span className="font-tabular font-bold text-[var(--tinta)]">
                          {soldOut
                            ? 'Agotada'
                            : `${formatCRC(st.basePriceCrc)} · ${st.availableSeats} libres`}
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* Botón discreto para abrir la ficha de esta película */}
                  <button
                    type="button"
                    aria-label={`Ver ficha de ${movie.title}`}
                    onClick={() => onSelectMovie(movie.slug)}
                    className="w-12 shrink-0 border-l border-[var(--tinta)] bg-[var(--surface-1)] text-[var(--tinta)] hover:bg-[var(--surface-2)] text-[14px] font-bold flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
