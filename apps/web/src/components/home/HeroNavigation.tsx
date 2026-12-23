import type { MovieSummary } from '@palco/shared';

interface HeroNavigationProps {
  movies: MovieSummary[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
}

export function HeroNavigation({
  movies,
  activeIndex,
  onSelectIndex,
  onPrev,
  onNext,
}: HeroNavigationProps) {
  if (movies.length <= 1) return null;

  const currentLabel = String(activeIndex + 1).padStart(2, '0');
  const totalLabel = String(movies.length).padStart(2, '0');

  return (
    <div
      className="flex flex-wrap items-center justify-between sm:justify-start gap-3 sm:gap-5 w-full lg:w-auto"
      aria-label="Navegación de películas destacadas"
    >
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="font-mono-tabular text-[13px] tracking-[0.12em] text-[var(--paper)] shrink-0">
          <span className="font-semibold">{currentLabel}</span>
          <span className="mx-1.5 text-[var(--on-dark-muted)]">/</span>
          <span className="text-[var(--on-dark-muted)]">{totalLabel}</span>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Elegir película destacada">
          {movies.map((movie, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={movie.slug}
                type="button"
                onClick={() => onSelectIndex(idx)}
                aria-label={`Destacar ${movie.title}`}
                aria-current={active ? 'true' : undefined}
                className="group min-h-[44px] min-w-[32px] sm:min-w-[40px] px-1 cursor-pointer inline-flex items-center justify-center"
              >
                <span
                  className={`block h-[3px] rounded-[1px] transition-all duration-250 ${
                    active
                      ? 'w-7 sm:w-8 bg-[var(--vermilion)]'
                      : 'w-4 bg-[var(--paper)]/35 group-hover:bg-[var(--paper)]/70'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Película anterior"
          className="inline-flex items-center justify-center h-11 w-11 rounded-[var(--radius-sm)] border border-[var(--paper)]/30 bg-[var(--carbon)]/75 text-[var(--paper)] hover:border-[var(--paper)] hover:bg-[var(--elevated)] active:scale-95 transition-all cursor-pointer"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12.5 4.5L7 10L12.5 15.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="square"
            />
          </svg>
        </button>

        <button
          type="button"
          onClick={onNext}
          aria-label="Siguiente película"
          className="inline-flex items-center justify-center h-11 w-11 rounded-[var(--radius-sm)] border border-[var(--paper)]/30 bg-[var(--carbon)]/75 text-[var(--paper)] hover:border-[var(--paper)] hover:bg-[var(--elevated)] active:scale-95 transition-all cursor-pointer"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M7.5 4.5L13 10L7.5 15.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="square"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
