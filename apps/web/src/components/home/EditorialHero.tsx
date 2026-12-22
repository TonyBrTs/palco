import { useEffect, useMemo, useState } from 'react';
import type { MovieSummary, ShowtimeSummary } from '@palco/shared';
import { getMovieMedia } from '../../lib/movieMedia.js';
import { MoviePoster } from '../MoviePoster.js';
import { Button, SectionLabel } from '../ui/index.js';
import { HeroNavigation } from './HeroNavigation.js';

interface EditorialHeroProps {
  movies: MovieSummary[];
  activeIndex: number;
  nextAvailableShowtime: ShowtimeSummary | null;
  onSelectIndex: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onPrimaryAction: (movie: MovieSummary, nextShowtime: ShowtimeSummary | null) => void;
  onInspectDetails: (movie: MovieSummary) => void;
}

export function EditorialHero({
  movies,
  activeIndex,
  nextAvailableShowtime,
  onSelectIndex,
  onPrev,
  onNext,
  onPrimaryAction,
  onInspectDetails,
}: EditorialHeroProps) {
  const movie = movies[activeIndex] ?? movies[0] ?? null;
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [movie?.posterKey]);

  const formats = useMemo(() => {
    if (!movie) return [];
    const seen = new Set<string>();
    const order = ['IMAX', '3D', '2D'];
    for (const st of movie.showtimes) {
      seen.add(st.format);
    }
    return order.filter((fmt) => seen.has(fmt));
  }, [movie]);

  if (!movie) return null;

  const media = getMovieMedia(movie.posterKey);
  const showPhoto = Boolean(media?.heroImage && !imageFailed);

  return (
    <section
      aria-label="Película destacada"
      className="relative w-full overflow-hidden bg-[var(--carbon)] border-b border-[var(--on-dark-border)]"
    >
      <div className="relative min-h-[580px] sm:min-h-[660px] lg:min-h-[78vh] lg:max-h-[860px] flex flex-col justify-end">
        {/* Background photography layer (70-75%+ primary visual field) */}
        <div
          key={movie.slug}
          className="palco-hero-media absolute inset-0 bg-[var(--carbon)]"
          aria-hidden="true"
        >
          {showPhoto && media ? (
            <img
              src={media.heroImage}
              alt=""
              onError={() => setImageFailed(true)}
              style={{ objectPosition: media.heroPosition ?? 'center 40%' }}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-end opacity-40 pr-8">
              <MoviePoster
                posterKey={movie.posterKey}
                inkColor={movie.inkColor}
                title={movie.title}
                year={movie.releaseYear}
                className="h-[115%] aspect-[2/3]"
              />
            </div>
          )}

          {/* Functional contrast scrim (strictly for bottom-left legibility, not decorative) */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(17,17,15,0.22) 0%, rgba(17,17,15,0.28) 38%, rgba(17,17,15,0.86) 76%, rgba(17,17,15,0.97) 100%)',
            }}
          />
          <div
            className="hidden lg:block absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(17,17,15,0.86) 0%, rgba(17,17,15,0.52) 42%, rgba(17,17,15,0.06) 74%, transparent 100%)',
            }}
          />
        </div>

        {/* Bottom-left editorial foreground */}
        <div className="relative z-10 mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 pt-36 sm:pt-44 pb-8 sm:pb-12 lg:pb-14">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
            <div key={movie.slug} className="palco-fade-in max-w-2xl space-y-4 sm:space-y-5">
              <SectionLabel index="01">PELÍCULA DESTACADA</SectionLabel>

              <h1 className="editorial-hero-title text-[var(--paper)]">
                {movie.title}
              </h1>

              {/* Editorial metadata line — plain text, zero badge clutter */}
              <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-tabular text-[13px] sm:text-[14px] text-[var(--muted-paper)]">
                <span>{movie.genre}</span>
                <span aria-hidden="true" className="text-[var(--vermilion)]">
                  ·
                </span>
                <span>{movie.durationMinutes} min</span>
                <span aria-hidden="true" className="text-[var(--vermilion)]">
                  ·
                </span>
                <span>{movie.rating}</span>
                {formats.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[var(--vermilion)]">
                      ·
                    </span>
                    <span className="text-[var(--paper)]">{formats.join(' / ')}</span>
                  </>
                )}
              </p>

              {/* Concise synopsis (2-3 lines max) */}
              <p className="text-[15px] sm:text-[17px] leading-[1.6] text-[#DDD8CE] max-w-xl line-clamp-3">
                {movie.synopsis}
              </p>

              {/* Primary + secondary actions */}
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => onPrimaryAction(movie, nextAvailableShowtime)}
                  className="uppercase tracking-[0.06em] text-[14px]"
                >
                  {nextAvailableShowtime ? 'Escoger función' : 'Ver funciones'}
                </Button>

                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => onInspectDetails(movie)}
                  className="uppercase tracking-[0.06em] text-[14px] border-[var(--paper)]/45 text-[var(--paper)] hover:bg-[var(--paper)]/10"
                >
                  Ver detalles
                </Button>
              </div>
            </div>

            {/* Hero switcher & position indicator */}
            <div className="lg:pb-1">
              <HeroNavigation
                movies={movies}
                activeIndex={activeIndex}
                onSelectIndex={onSelectIndex}
                onPrev={onPrev}
                onNext={onNext}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
