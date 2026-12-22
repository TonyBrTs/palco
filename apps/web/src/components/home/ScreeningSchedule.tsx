import { useMemo } from 'react';
import type { MovieSummary, ShowtimeSummary } from '@palco/shared';
import type { DayOption } from '../catalog/timelineUtils.js';
import { SectionLabel } from '../ui/index.js';
import { EmptyState } from './EmptyState.js';
import { MovieScheduleRow } from './MovieScheduleRow.js';
import { ScreeningFilters, type FormatFilter } from './ScreeningFilters.js';

interface ScreeningScheduleProps {
  movies: MovieSummary[];
  dayOptions: DayOption[];
  selectedDate: string;
  activeDayOption: DayOption | undefined;
  formatFilter: FormatFilter;
  selectedMovieSlug: string;
  expandedSlugs: Set<string>;
  nextAvailableDay: DayOption | null;
  onSelectDate: (date: string) => void;
  onSelectFormat: (format: FormatFilter) => void;
  onToggleMovie: (slug: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onResetFilters: () => void;
  onJumpToNextDay: (day: DayOption) => void;
  onSelectShowtime: (showtime: ShowtimeSummary) => void;
}

export function ScreeningSchedule({
  movies,
  dayOptions,
  selectedDate,
  activeDayOption,
  formatFilter,
  selectedMovieSlug,
  expandedSlugs,
  nextAvailableDay,
  onSelectDate,
  onSelectFormat,
  onToggleMovie,
  onExpandAll,
  onCollapseAll,
  onResetFilters,
  onJumpToNextDay,
  onSelectShowtime,
}: ScreeningScheduleProps) {
  const totalShowtimes = useMemo(
    () => movies.reduce((sum, m) => sum + m.showtimes.length, 0),
    [movies]
  );

  const allExpanded = movies.length > 0 && movies.every((m) => expandedSlugs.has(m.slug));

  const emptyTitle = useMemo(() => {
    const dayText = activeDayOption?.spokenLabel ?? 'esta fecha';
    if (formatFilter === 'ALL') {
      return `No hay funciones programadas ${dayText}`;
    }
    return `No hay funciones en ${formatFilter} ${dayText}`;
  }, [activeDayOption, formatFilter]);

  return (
    <section
      id="programacion"
      aria-labelledby="screening-schedule-heading"
      className="scroll-mt-20 md:scroll-mt-24 surface-paper bg-[var(--paper)] text-[var(--on-light-primary)] py-16 sm:py-24 border-y border-[var(--on-light-border-strong)]"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        {/* Editorial section header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 sm:mb-12">
          <div className="space-y-3 max-w-2xl">
            <SectionLabel index="03" tone="light">
              SCREENING SCHEDULE
            </SectionLabel>
            <h2
              id="screening-schedule-heading"
              className="editorial-section-title text-[var(--carbon)]"
            >
              Encuentra tu función
            </h2>
            <p className="text-[15px] sm:text-[16px] text-[var(--on-light-secondary)] leading-relaxed">
              Selecciona una fecha, filtra por formato y despliega cada película para ver horarios, sala, precio en colones y cupo real antes de entrar a la selección de asientos en 3D.
            </p>
          </div>

          {movies.length > 1 && (
            <button
              type="button"
              onClick={allExpanded ? onCollapseAll : onExpandAll}
              className="inline-flex items-center min-h-[44px] self-start md:self-auto font-mono-tabular text-[12px] uppercase tracking-[0.1em] text-[var(--carbon)] hover:text-[var(--vermilion-dark)] border-b border-[var(--on-light-border-strong)] hover:border-[var(--vermilion-dark)] pb-1 transition-colors cursor-pointer"
            >
              {allExpanded ? 'Contraer todas' : 'Expandir todas'}
            </button>
          )}
        </div>

        {/* Date + Format filters & visible summary */}
        <ScreeningFilters
          dayOptions={dayOptions}
          selectedDate={selectedDate}
          onSelectDate={onSelectDate}
          formatFilter={formatFilter}
          onSelectFormat={onSelectFormat}
          visibleMoviesCount={movies.length}
          visibleShowtimesCount={totalShowtimes}
          activeDayLabel={activeDayOption?.label ?? 'Hoy'}
        />

        {/* Expandable movie rows or EmptyState */}
        <div id="screening-schedule-list" role="tabpanel" className="mt-6">
          {movies.length === 0 ? (
            <EmptyState
              tone="light"
              title={emptyTitle}
              description="Prueba cambiando el formato o revisa el siguiente día disponible en la programación."
              actionLabel={formatFilter !== 'ALL' ? 'Ver todos los formatos' : undefined}
              onAction={formatFilter !== 'ALL' ? onResetFilters : undefined}
              secondaryActionLabel={
                nextAvailableDay ? `Ir a ${nextAvailableDay.label}` : undefined
              }
              onSecondaryAction={
                nextAvailableDay ? () => onJumpToNextDay(nextAvailableDay) : undefined
              }
            />
          ) : (
            <div className="border-t border-[var(--on-light-border-strong)]">
              {movies.map((movie) => (
                <MovieScheduleRow
                  key={movie.slug}
                  movie={movie}
                  expanded={expandedSlugs.has(movie.slug)}
                  isHighlighted={movie.slug === selectedMovieSlug}
                  onToggle={onToggleMovie}
                  onSelectShowtime={onSelectShowtime}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
