import { useEffect, useMemo, useState } from 'react';
import type { MovieSummary } from '@palco/shared';
import { getMovieMedia } from '../../lib/movieMedia.js';
import { MoviePoster } from '../MoviePoster.js';

interface MovieEditorialCardProps {
  movie: MovieSummary;
  index: number;
  isSelected: boolean;
  onSelect: (movie: MovieSummary) => void;
  onJumpToSchedule: (movie: MovieSummary) => void;
}

export function MovieEditorialCard({
  movie,
  index,
  isSelected,
  onSelect,
  onJumpToSchedule,
}: MovieEditorialCardProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [movie.posterKey]);

  const media = getMovieMedia(movie.posterKey);
  const showPhoto = Boolean(media?.posterImage && !imageFailed);

  const formats = useMemo(() => {
    const seen = new Set<string>();
    const order = ['IMAX', '3D', '2D'];
    for (const st of movie.showtimes) {
      seen.add(st.format);
    }
    return order.filter((fmt) => seen.has(fmt));
  }, [movie.showtimes]);

  const editorialNumber = String(index + 1).padStart(2, '0');

  return (
    <article className="group flex flex-col">
      {/* Poster & title selection trigger */}
      <button
        type="button"
        onClick={() => onSelect(movie)}
        aria-pressed={isSelected}
        className="text-left flex flex-col gap-3.5 cursor-pointer focus-visible:outline-offset-4"
      >
        <div
          className={`relative aspect-[2/3] w-full overflow-hidden rounded-[var(--radius-sm)] bg-[var(--elevated)] border transition-colors duration-200 ${
            isSelected
              ? 'border-[var(--vermilion)]'
              : 'border-[var(--on-dark-border)] group-hover:border-[var(--on-dark-border-strong)]'
          }`}
        >
          {/* Active Vermilion top bar */}
          {isSelected && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 z-20 h-[3px] bg-[var(--vermilion)]"
            />
          )}

          {showPhoto && media ? (
            <img
              src={media.posterImage}
              alt={`Afiche de ${movie.title}`}
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="palco-poster-hover h-full w-full object-cover block"
            />
          ) : (
            <MoviePoster
              posterKey={movie.posterKey}
              inkColor={movie.inkColor}
              title={movie.title}
              year={movie.releaseYear}
              className="palco-poster-hover h-full w-full border-0"
            />
          )}

          {/* Discreet editorial index overlay */}
          <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--carbon)]/85 border border-[var(--on-dark-border)] font-mono-tabular text-[11px] font-medium tracking-[0.1em] text-[var(--paper)]">
              {editorialNumber}
            </span>
            {isSelected && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--vermilion)] font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F4]">
                Destacada
              </span>
            )}
          </div>
        </div>

        {/* Clean editorial text block */}
        <div className="space-y-1.5">
          <h3
            className={`font-display text-[17px] sm:text-[19px] leading-[1.12] tracking-[-0.015em] transition-colors ${
              isSelected
                ? 'text-[var(--paper)]'
                : 'text-[var(--paper)]/92 group-hover:text-white'
            }`}
          >
            {movie.title}
          </h3>

          <p className="text-[13px] text-[var(--on-dark-secondary)] leading-snug">
            {movie.genre} · <span className="font-mono-tabular">{movie.durationMinutes} min</span>
          </p>

          <p className="font-mono-tabular text-[12px] text-[var(--on-dark-muted)] flex flex-wrap items-center gap-x-2">
            <span>{movie.rating}</span>
            {formats.length > 0 && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-[var(--muted-paper)]">{formats.join(' · ')}</span>
              </>
            )}
          </p>
        </div>
      </button>

      {/* Direct access to movie schedule */}
      <div className="mt-2 pt-2 border-t border-[var(--on-dark-border)]">
        <button
          type="button"
          onClick={() => onJumpToSchedule(movie)}
          className="inline-flex items-center justify-between w-full min-h-[44px] text-[13px] font-medium text-[var(--on-dark-secondary)] hover:text-[var(--vermilion)] transition-colors cursor-pointer"
        >
          <span>Ver horarios</span>
          <span aria-hidden="true" className="font-mono-tabular">
            →
          </span>
        </button>
      </div>
    </article>
  );
}
