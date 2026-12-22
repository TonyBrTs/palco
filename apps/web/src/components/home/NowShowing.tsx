import type { MovieSummary } from '@palco/shared';
import { SectionLabel } from '../ui/index.js';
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
        {/* Section header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 sm:pb-12 border-b border-[var(--on-dark-border)]">
          <div className="space-y-3 max-w-xl">
            <SectionLabel index="02">NOW SHOWING</SectionLabel>
            <h2 id="now-showing-heading" className="editorial-section-title text-[var(--paper)]">
              En cartelera
            </h2>
            <p className="text-[15px] sm:text-[16px] text-[var(--on-dark-secondary)] leading-relaxed">
              Una selección curada para pantalla grande. Elige un título para explorarlo en portada o consulta directamente sus funciones.
            </p>
          </div>

          <button
            type="button"
            onClick={onViewAllSchedule}
            className="inline-flex items-center gap-2 min-h-[44px] self-start md:self-auto font-mono-tabular text-[13px] uppercase tracking-[0.1em] text-[var(--paper)] hover:text-[var(--vermilion)] transition-colors border-b border-[var(--on-dark-border-strong)] hover:border-[var(--vermilion)] pb-1 cursor-pointer"
          >
            <span>Ver programación completa</span>
            <span aria-hidden="true">↓</span>
          </button>
        </div>

        {/* Responsive editorial grid: 2 mobile / 3 tablet / 4-5 desktop */}
        <div className="mt-10 sm:mt-12 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-9 sm:gap-x-6 sm:gap-y-12">
          {movies.map((movie, index) => (
            <MovieEditorialCard
              key={movie.slug}
              movie={movie}
              index={index}
              isSelected={movie.slug === selectedMovieSlug}
              onSelect={onSelectMovie}
              onJumpToSchedule={onJumpToSchedule}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
