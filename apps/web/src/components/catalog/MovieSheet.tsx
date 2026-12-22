import { formatCRC, type MovieSummary, type ShowtimeSummary } from '@palco/shared';
import { MoviePoster, getPosterTheme } from '../MoviePoster.js';
import { toCostaRicaDateKey } from '../../lib/session.js';
import { formatCompactCrTime, shortHallName } from './timelineUtils.js';

interface MovieSheetProps {
  movie: MovieSummary;
  selectedDate: string;
  selectedDayLabel: string;
  activatingShowtimeId: number | null;
  onSelectShowtime: (showtime: ShowtimeSummary, triggerEl: HTMLButtonElement) => void;
}

export function MovieSheet({
  movie,
  selectedDate,
  selectedDayLabel,
  activatingShowtimeId,
  onSelectShowtime,
}: MovieSheetProps) {
  const theme = getPosterTheme(movie.inkColor, movie.posterKey);

  const sortedShowtimes = [...movie.showtimes].sort((a, b) =>
    a.startsAt.localeCompare(b.startsAt)
  );
  const showtimesForDay = sortedShowtimes.filter(
    (st) => !selectedDate || toCostaRicaDateKey(st.startsAt) === selectedDate
  );
  const displayedShowtimes = showtimesForDay.length > 0 ? showtimesForDay : sortedShowtimes;
  const showingSelectedDay = showtimesForDay.length > 0;

  return (
    <section
      id="ficha-pelicula"
      aria-label={`Ficha de ${movie.title}`}
      className="w-full border-b border-[var(--tinta)] text-white"
      style={{ backgroundColor: theme.ink }}
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-8 sm:py-12 grid grid-cols-1 md:grid-cols-[240px_1fr] lg:grid-cols-[290px_1fr] gap-8 lg:gap-12 items-start">
        {/* Afiche grande en serigrafía de dos tintas */}
        <div className="w-full max-w-[260px] md:max-w-none">
          <MoviePoster
            posterKey={movie.posterKey}
            inkColor={movie.inkColor}
            title={movie.title}
            genre={movie.genre}
            year={movie.releaseYear}
            rating={movie.rating}
            className="aspect-[5/7] w-full"
          />
        </div>

        {/* Datos editoriales y funciones de la película */}
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[16px] font-bold text-white">
            <span className="border border-white px-2 py-0.5 text-[14px] leading-tight">
              {movie.rating}
            </span>
            <span className="font-tabular">{movie.durationMinutes} min</span>
            <span aria-hidden="true">·</span>
            <span>{movie.genre}</span>
            <span aria-hidden="true">·</span>
            <span>{movie.language}</span>
            <span aria-hidden="true">·</span>
            <span className="font-tabular">{movie.releaseYear}</span>
          </div>

          <h2 className="font-display text-[44px] sm:text-[56px] lg:text-[72px] leading-[0.95] font-extrabold text-white">
            {movie.title}
          </h2>

          <p className="text-[16px] sm:text-[20px] leading-[1.45] text-white max-w-3xl">
            {movie.synopsis}
          </p>

          <div className="pt-2 space-y-3">
            <p className="text-[16px] font-bold text-white">
              {showingSelectedDay
                ? `Horarios — ${selectedDayLabel}`
                : 'Próximos horarios disponibles'}
            </p>

            {displayedShowtimes.length === 0 ? (
              <p className="text-[16px] text-white/90">
                No quedan funciones próximas programadas para esta película.
              </p>
            ) : (
              <ul
                aria-label={`Horarios de ${movie.title}`}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 list-none m-0 p-0"
              >
                {displayedShowtimes.map((st) => {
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

                  const accessibleName = `${movie.title}, ${time.full}, ${st.format}, ${hall}, ${formatCRC(st.basePriceCrc)}, ${
                    soldOut ? 'agotada' : `${st.availableSeats} libres`
                  }`;

                  return (
                    <li key={st.id}>
                      <button
                        type="button"
                        disabled={soldOut}
                        aria-label={accessibleName}
                        onClick={(e) => onSelectShowtime(st, e.currentTarget)}
                        className={`relative w-full min-h-[76px] overflow-hidden border border-[var(--tinta)] rounded-[2px] px-4 py-3 text-left flex flex-col justify-between gap-2 transition-colors ${
                          soldOut
                            ? 'showtime-sold-out cursor-not-allowed'
                            : useMarquesina
                              ? 'bg-[var(--marquesina)] text-[var(--tinta)] cursor-pointer hover:outline hover:outline-2 hover:outline-white'
                              : 'bg-[var(--papel)] text-[var(--tinta)] cursor-pointer hover:outline hover:outline-2 hover:outline-white'
                        }`}
                      >
                        {!soldOut && occupiedRatio > 0 && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0"
                            style={{
                              height: `${occupiedRatio}%`,
                              backgroundColor: useMarquesina
                                ? '#E0B000'
                                : 'rgba(21, 26, 45, 0.1)',
                            }}
                          />
                        )}

                        <div className="relative z-10 flex items-baseline justify-between gap-2">
                          <span className="font-display font-tabular text-[36px] leading-none font-extrabold">
                            {time.main}{' '}
                            <span className="font-sans text-[14px] font-bold">{time.period}</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[14px] leading-tight font-bold border border-[var(--tinta)] ${
                              isImax && !soldOut
                                ? 'bg-[var(--tinta)] text-[var(--marquesina)]'
                                : 'bg-[var(--surface-1)] text-[var(--tinta)]'
                            }`}
                          >
                            {st.format}
                          </span>
                        </div>

                        <div className="relative z-10 flex items-center justify-between gap-2 text-[14px] font-bold">
                          <span>{hall}</span>
                          <span className="font-tabular">
                            {soldOut
                              ? 'Agotada'
                              : `${formatCRC(st.basePriceCrc)} · ${st.availableSeats} libres`}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
