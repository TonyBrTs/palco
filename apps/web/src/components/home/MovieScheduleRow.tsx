import { useEffect, useMemo, useRef, useState } from 'react';
import type { MovieSummary, ShowtimeSummary } from '@palco/shared';
import { getMovieMedia } from '../../lib/movieMedia.js';
import { frameElementInView } from '../../lib/scrollFrame.js';
import { MoviePoster } from '../MoviePoster.js';
import { formatCompactCrTime } from '../catalog/timelineUtils.js';
import { ShowtimeItem } from './ShowtimeItem.js';

interface MovieScheduleRowProps {
  movie: MovieSummary;
  expanded: boolean;
  isHighlighted: boolean;
  nowMs: number;
  onToggle: (slug: string) => void;
  onSelectShowtime: (showtime: ShowtimeSummary) => void;
}

export function MovieScheduleRow({
  movie,
  expanded,
  isHighlighted,
  nowMs,
  onToggle,
  onSelectShowtime,
}: MovieScheduleRowProps) {
  const articleRef = useRef<HTMLElement>(null);
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
  }, [movie.posterKey]);

  const handleToggleRow = () => {
    const willExpand = !expanded;
    onToggle(movie.slug);
    if (willExpand) {
      frameElementInView(articleRef.current, { mode: 'ensure', delayMs: 210 });
    }
  };

  const sortedShowtimes = useMemo(
    () => [...movie.showtimes].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [movie.showtimes]
  );

  const formats = useMemo(() => {
    const set = new Set(sortedShowtimes.map((st) => st.format));
    return ['IMAX', '3D', '2D'].filter((fmt) => set.has(fmt as ShowtimeSummary['format']));
  }, [sortedShowtimes]);

  const availableCount = useMemo(
    () =>
      sortedShowtimes.filter(
        (st) => st.availableSeats > 0 && Date.parse(st.startsAt) > nowMs
      ).length,
    [sortedShowtimes, nowMs]
  );

  const nextTimeLabel = sortedShowtimes[0]
    ? formatCompactCrTime(sortedShowtimes[0].startsAt).full
    : null;

  const media = getMovieMedia(movie.posterKey);
  const showPhoto = Boolean(media?.posterImage && !thumbFailed);
  const panelId = `schedule-panel-${movie.slug}`;

  return (
    <article
      ref={articleRef}
      id={`programacion-${movie.slug}`}
      className={`scroll-mt-24 border-b border-[var(--on-light-border)] transition-colors ${
        isHighlighted ? 'bg-[#E3DED3]/65' : ''
      }`}
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={handleToggleRow}
        className="w-full py-5 sm:py-6 px-2 sm:px-3 flex items-center justify-between gap-4 text-left hover:bg-[#E0DBD0]/65 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-4 sm:gap-5 min-w-0">
          <div className="w-12 sm:w-14 aspect-[2/3] shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--on-light-border-strong)] bg-[var(--carbon)]">
            {showPhoto && media ? (
              <img
                src={media.posterImage}
                alt=""
                loading="lazy"
                onError={() => setThumbFailed(true)}
                className="h-full w-full object-cover block"
              />
            ) : (
              <MoviePoster
                posterKey={movie.posterKey}
                inkColor={movie.inkColor}
                title={movie.title}
                className="h-full w-full border-0"
              />
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h3 className="font-display text-[20px] sm:text-[26px] leading-[1.05] text-[var(--carbon)]">
                {movie.title}
              </h3>
              {isHighlighted && (
                <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--vermilion-dark)]">
                  · Destacada
                </span>
              )}
            </div>

            <p className="text-[13px] sm:text-[14px] text-[var(--on-light-secondary)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{movie.genre}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{movie.durationMinutes} min</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{movie.rating}</span>
              <span aria-hidden="true">·</span>
              <span>{movie.language}</span>
            </p>

            <p className="font-mono-tabular text-[12px] text-[var(--on-light-muted)]">
              Formatos: <span className="text-[var(--carbon)] font-medium">{formats.join(' / ')}</span>
              {!expanded && nextTimeLabel ? ` · Desde ${nextTimeLabel}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-5 shrink-0">
          <div className="hidden sm:flex flex-col items-end">
            <span className="font-mono-tabular text-[13px] font-semibold text-[var(--carbon)]">
              {sortedShowtimes.length}{' '}
              {sortedShowtimes.length === 1 ? 'función' : 'funciones'}
            </span>
            <span className="font-mono-tabular text-[11px] text-[var(--on-light-muted)]">
              {availableCount > 0 ? `${availableCount} con cupo` : 'Sin cupo'}
            </span>
          </div>

          <span
            aria-hidden="true"
            className={`inline-flex items-center justify-center h-11 w-11 rounded-[var(--radius-sm)] border transition-colors ${
              expanded
                ? 'border-[var(--carbon)] bg-[var(--carbon)] text-[var(--paper)]'
                : 'border-[var(--on-light-border-strong)] bg-transparent text-[var(--carbon)]'
            }`}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
            >
              <path
                d="M3.5 6L8 10.5L12.5 6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="square"
              />
            </svg>
          </span>
        </div>
      </button>

      <div
        id={panelId}
        className="palco-accordion-panel"
        data-open={expanded ? 'true' : 'false'}
      >
        <div className="palco-accordion-inner">
          <div className="px-2 sm:px-3 pb-6 pt-1 space-y-2.5">
            <div
              aria-hidden="true"
              className="hidden md:grid md:grid-cols-[140px_1fr_110px_180px_190px] gap-4 px-5 pb-1 font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--on-light-muted)]"
            >
              <span>Hora (CR)</span>
              <span>Sala y formato</span>
              <span>Precio</span>
              <span>Disponibilidad</span>
              <span className="text-right">Selección</span>
            </div>

            {sortedShowtimes.map((showtime) => (
              <ShowtimeItem
                key={showtime.id}
                showtime={showtime}
                movieTitle={movie.title}
                nowMs={nowMs}
                onSelectShowtime={onSelectShowtime}
              />
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}
