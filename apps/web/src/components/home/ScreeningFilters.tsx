import { useRef } from 'react';
import type { ShowtimeFormat } from '@palco/shared';
import type { DayOption } from '../catalog/timelineUtils.js';

export type FormatFilter = 'ALL' | ShowtimeFormat;

const FORMAT_OPTIONS: Array<{ value: FormatFilter; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: '2D', label: '2D' },
  { value: '3D', label: '3D' },
  { value: 'IMAX', label: 'IMAX' },
];

interface ScreeningFiltersProps {
  dayOptions: DayOption[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  formatFilter: FormatFilter;
  onSelectFormat: (format: FormatFilter) => void;
  visibleMoviesCount: number;
  visibleShowtimesCount: number;
  activeDayLabel: string;
}

export function ScreeningFilters({
  dayOptions,
  selectedDate,
  onSelectDate,
  formatFilter,
  onSelectFormat,
  visibleMoviesCount,
  visibleShowtimesCount,
  activeDayLabel,
}: ScreeningFiltersProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleDateKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (dayOptions.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % dayOptions.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + dayOptions.length) % dayOptions.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = dayOptions.length - 1;
    if (nextIdx === null) return;

    e.preventDefault();
    onSelectDate(dayOptions[nextIdx].value);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[var(--on-light-border)]">
        {/* Horizontal 4-day date selector */}
        <div
          role="tablist"
          aria-label="Seleccionar fecha de función"
          className="palco-scroll-x flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0"
        >
          {dayOptions.map((day, idx) => {
            const active = day.value === selectedDate;
            return (
              <button
                key={day.value}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="screening-schedule-list"
                tabIndex={active ? 0 : -1}
                onClick={() => onSelectDate(day.value)}
                onKeyDown={(e) => handleDateKeyDown(e, idx)}
                className={`relative shrink-0 min-h-[46px] px-4 sm:px-5 rounded-[var(--radius-sm)] border font-mono-tabular text-[13px] sm:text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[var(--carbon)] bg-[var(--carbon)] text-[var(--paper)]'
                    : 'border-[var(--on-light-border-strong)] bg-transparent text-[var(--carbon)] hover:bg-[var(--on-light-surface)]'
                }`}
              >
                {day.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[3px] bg-[var(--vermilion)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Format filters: Todos, 2D, 3D, IMAX */}
        <div
          role="group"
          aria-label="Filtrar por formato"
          className="flex items-center gap-1.5"
        >
          {FORMAT_OPTIONS.map((opt) => {
            const active = formatFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectFormat(opt.value)}
                className={`flex-1 sm:flex-none min-h-[44px] px-4 rounded-[var(--radius-sm)] border font-mono-tabular text-[13px] font-medium uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--vermilion)] bg-[var(--vermilion)] text-[#FAF8F4]'
                    : 'border-[var(--on-light-border-strong)] bg-transparent text-[var(--carbon)] hover:bg-[var(--on-light-surface)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic summary of visible movies and screenings */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[12px] sm:text-[13px] text-[var(--on-light-muted)]">
        <p>
          <span className="font-semibold text-[var(--carbon)]">
            {visibleMoviesCount} {visibleMoviesCount === 1 ? 'película' : 'películas'}
          </span>{' '}
          ·{' '}
          <span className="font-semibold text-[var(--carbon)]">
            {visibleShowtimesCount} {visibleShowtimesCount === 1 ? 'función' : 'funciones'}
          </span>{' '}
          visibles para <span className="text-[var(--carbon)]">{activeDayLabel}</span>
          {formatFilter !== 'ALL' ? ` en ${formatFilter}` : ''}
        </p>
        <p className="uppercase tracking-[0.08em]">Hora local · Costa Rica (UTC-6)</p>
      </div>
    </div>
  );
}
