import type { MovieSummary } from '@palco/shared';
import { Reveal, SectionLabel } from '../ui/index.js';
import { MovieEditorialCard } from './MovieEditorialCard.js';

interface NowShowingProps {
  movies: MovieSummary[];
  selectedMovieSlug: string;
  onSelectMovie: (movie: MovieSummary) => void;
  onJumpToSchedule: (movie: MovieSummary) => void;
  onViewAllSchedule: () => void;
}

export function NowShowing({
  movies,
  selectedMovieSlug,
  onSelectMovie,
  onJumpToSchedule,
  onViewAllSchedule,
}: NowShowingProps) {
  if (movies.length === 0) return null;

  return (
    <section
      id="cartelera"
      aria-labelledby="now-showing-heading"
      className="scroll-mt-20 md:scroll-mt-24 bg-[var(--carbon)] text-[var(--paper)] py-16 sm:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 sm:pb-12 border-b border-[var(--on-dark-border)]">
          <div className="space-y-3 max-w-xl">
            <SectionLabel index="02">NOW SHOWING</SectionLabel>
            <h2 id="now-showing-heading" className="editorial-section-title text-[var(--paper)]">
              En cartelera
            </h2>
            <p className="text-[15px] sm:text-[16px] text-[var(--on-dark-secondary)] leading-relaxed">
              Elige un título para verlo en portada o consulta directamente sus funciones disponibles.
            </p>
          </div>

          <button
            type="button"
            onClick={onViewAllSchedule}
            className="group inline-flex items-center gap-2 min-h-[44px] self-start md:self-auto font-mono-tabular text-[13px] uppercase tracking-[0.1em] text-[var(--paper)] hover:text-[var(--vermilion-on-dark)] transition-colors border-b border-[var(--on-dark-border-strong)] hover:border-[var(--vermilion-on-dark)] pb-1 cursor-pointer"
          >
            <span>Ver programación completa</span>
            <span aria-hidden="true" className="transition-transform duration-200 group-hover:translate-y-0.5">
              ↓
            </span>
          </button>
        </Reveal>

        <div className="mt-10 sm:mt-12 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-12">
          {movies.map((movie, index) => (
            <Reveal key={movie.slug} delayMs={index * 60} className="h-full">
              <MovieEditorialCard
                movie={movie}
                index={index}
                isSelected={movie.slug === selectedMovieSlug}
                onSelect={onSelectMovie}
                onJumpToSchedule={onJumpToSchedule}
              />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
