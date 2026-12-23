import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { MovieSummary, ShowtimeSummary } from '@palco/shared';
import { Layout } from '../components/Layout.js';
import { buildDayOptions, type DayOption } from '../components/catalog/timelineUtils.js';
import { CatalogSkeleton } from '../components/home/CatalogSkeleton.js';
import { EditorialClosing } from '../components/home/EditorialClosing.js';
import { EditorialHero } from '../components/home/EditorialHero.js';
import { ErrorState } from '../components/home/ErrorState.js';
import { NowShowing } from '../components/home/NowShowing.js';
import { PalcoExperience } from '../components/home/PalcoExperience.js';
import type { FormatFilter } from '../components/home/ScreeningFilters.js';
import { ScreeningSchedule } from '../components/home/ScreeningSchedule.js';
import { api } from '../lib/api.js';
import { usePreferences } from '../lib/preferences.js';
import { frameElementInView } from '../lib/scrollFrame.js';
import { toCostaRicaDateKey } from '../lib/session.js';

export function CatalogPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { reducedMotion } = usePreferences();

  const [allMovies, setAllMovies] = useState<MovieSummary[]>([]);
  const [serverTime, setServerTime] = useState<string>(() => new Date().toISOString());
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [liveNowMs, setLiveNowMs] = useState<number>(() => Date.now());
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('ALL');
  const [selectedMovieSlug, setSelectedMovieSlug] = useState<string>('');
  const [expandedSlugs, setExpandedSlugs] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getScrollBehavior = useCallback((): ScrollBehavior => {
    const prefersReduced =
      reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return prefersReduced ? 'auto' : 'smooth';
  }, [reducedMotion]);

  const scrollToElement = useCallback(
    (elementId: string) => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' });
      }
    },
    [getScrollBehavior]
  );

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getMovies();
      setAllMovies(data.movies);
      setServerTime(data.serverTime);
      const offset = Date.parse(data.serverTime) - Date.now();
      setClockOffsetMs(offset);
      setLiveNowMs(Date.now() + offset);

      const firstAvailableDate = data.movies
        .flatMap((m) => m.showtimes)
        .map((st) => toCostaRicaDateKey(st.startsAt))
        .sort()[0];
      const defaultDate = firstAvailableDate ?? toCostaRicaDateKey(data.serverTime);
      setSelectedDate((prev) => prev || defaultDate);

      if (data.movies.length > 0) {
        const featured =
          data.movies.find((m) => m.showtimes.some((st) => st.format === 'IMAX')) ?? data.movies[0];
        setSelectedMovieSlug((prev) => prev || featured.slug);
        setExpandedSlugs((prev) => (prev.size > 0 ? prev : new Set([featured.slug])));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Intenta nuevamente en unos segundos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Keep a live server-synced clock so showtimes that start while browsing immediately lock out
  useEffect(() => {
    const id = window.setInterval(() => {
      setLiveNowMs(Date.now() + clockOffsetMs);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [clockOffsetMs]);

  // Honor hash navigation like /#programacion or /#experiencia after catalog finishes loading
  useEffect(() => {
    if (loading || error) return;
    const hashId = location.hash.replace(/^#/, '');
    if (hashId) {
      window.requestAnimationFrame(() => scrollToElement(hashId));
    }
  }, [loading, error, location.hash, scrollToElement]);

  const dayOptions = useMemo(() => buildDayOptions(serverTime), [serverTime]);

  const activeDayOption = useMemo(
    () => dayOptions.find((d) => d.value === selectedDate) ?? dayOptions[0],
    [dayOptions, selectedDate]
  );

  const activeHeroIndex = useMemo(() => {
    if (allMovies.length === 0) return 0;
    const idx = allMovies.findIndex((m) => m.slug === selectedMovieSlug);
    return idx >= 0 ? idx : 0;
  }, [allMovies, selectedMovieSlug]);

  const activeHeroMovie = allMovies[activeHeroIndex] ?? null;

  const filteredMovies = useMemo(() => {
    return allMovies
      .map((movie) => ({
        ...movie,
        showtimes: movie.showtimes.filter((st) => {
          const matchesDate = !selectedDate || toCostaRicaDateKey(st.startsAt) === selectedDate;
          const matchesFormat = formatFilter === 'ALL' || st.format === formatFilter;
          return matchesDate && matchesFormat;
        }),
      }))
      .filter((movie) => movie.showtimes.length > 0);
  }, [allMovies, selectedDate, formatFilter]);

  const heroNextAvailableShowtime = useMemo<ShowtimeSummary | null>(() => {
    if (!activeHeroMovie) return null;
    const sorted = [...activeHeroMovie.showtimes]
      .filter((st) => st.availableSeats > 0 && Date.parse(st.startsAt) > liveNowMs)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

    if (sorted.length === 0) return null;

    const matchingBoth = sorted.find(
      (st) =>
        (!selectedDate || toCostaRicaDateKey(st.startsAt) === selectedDate) &&
        (formatFilter === 'ALL' || st.format === formatFilter)
    );
    if (matchingBoth) return matchingBoth;

    const matchingDate = sorted.find(
      (st) => !selectedDate || toCostaRicaDateKey(st.startsAt) === selectedDate
    );
    return matchingDate ?? sorted[0];
  }, [activeHeroMovie, selectedDate, formatFilter, liveNowMs]);

  // Next day with showtimes matching current format (or any format if none)
  const nextAvailableDay = useMemo<DayOption | null>(() => {
    const findForFormat = (fmt: FormatFilter) =>
      dayOptions.find(
        (day) =>
          day.value !== selectedDate &&
          allMovies.some((m) =>
            m.showtimes.some(
              (st) =>
                toCostaRicaDateKey(st.startsAt) === day.value &&
                (fmt === 'ALL' || st.format === fmt)
            )
          )
      ) ?? null;

    return findForFormat(formatFilter) ?? findForFormat('ALL');
  }, [dayOptions, selectedDate, allMovies, formatFilter]);

  const handleSelectHeroIndex = useCallback(
    (idx: number) => {
      const target = allMovies[idx];
      if (!target) return;
      setSelectedMovieSlug(target.slug);
    },
    [allMovies]
  );

  const handleHeroPrev = useCallback(() => {
    if (allMovies.length === 0) return;
    const nextIdx = (activeHeroIndex - 1 + allMovies.length) % allMovies.length;
    setSelectedMovieSlug(allMovies[nextIdx].slug);
  }, [allMovies, activeHeroIndex]);

  const handleHeroNext = useCallback(() => {
    if (allMovies.length === 0) return;
    const nextIdx = (activeHeroIndex + 1) % allMovies.length;
    setSelectedMovieSlug(allMovies[nextIdx].slug);
  }, [allMovies, activeHeroIndex]);

  const handleSelectNowShowingMovie = useCallback(
    (movie: MovieSummary) => {
      setSelectedMovieSlug(movie.slug);
      setExpandedSlugs((prev) => {
        const next = new Set(prev);
        next.add(movie.slug);
        return next;
      });
    },
    []
  );

  const handleJumpToMovieSchedule = useCallback(
    (movie: MovieSummary) => {
      setSelectedMovieSlug(movie.slug);

      // Ensure the selected movie is visible in the schedule if active format/date hides it
      const hasMatch = movie.showtimes.some(
        (st) =>
          (!selectedDate || toCostaRicaDateKey(st.startsAt) === selectedDate) &&
          (formatFilter === 'ALL' || st.format === formatFilter)
      );
      if (!hasMatch) {
        const hasMatchAnyFormat = movie.showtimes.some(
          (st) => !selectedDate || toCostaRicaDateKey(st.startsAt) === selectedDate
        );
        if (hasMatchAnyFormat) {
          setFormatFilter('ALL');
        } else if (movie.showtimes.length > 0) {
          const earliest = [...movie.showtimes].sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
          setSelectedDate(toCostaRicaDateKey(earliest.startsAt));
          setFormatFilter('ALL');
        }
      }

      setExpandedSlugs((prev) => {
        const next = new Set(prev);
        next.add(movie.slug);
        return next;
      });

      window.setTimeout(() => {
        const rowEl = document.getElementById(`programacion-${movie.slug}`);
        if (rowEl) {
          frameElementInView(rowEl, { mode: 'top' });
        } else {
          scrollToElement('programacion');
        }
      }, 60);
    },
    [selectedDate, formatFilter, scrollToElement]
  );

  const handleHeroPrimaryAction = useCallback(
    (movie: MovieSummary, nextShowtime: ShowtimeSummary | null) => {
      if (nextShowtime && nextShowtime.availableSeats > 0) {
        navigate(`/funcion/${nextShowtime.id}`);
        return;
      }
      handleJumpToMovieSchedule(movie);
    },
    [navigate, handleJumpToMovieSchedule]
  );

  const handleToggleScheduleRow = useCallback((slug: string) => {
    setExpandedSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) {
        next.delete(slug);
      } else {
        next.add(slug);
      }
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    setExpandedSlugs(new Set(filteredMovies.map((m) => m.slug)));
  }, [filteredMovies]);

  const handleCollapseAll = useCallback(() => {
    setExpandedSlugs(new Set());
  }, []);

  const handleJumpToNextDay = useCallback(
    (day: DayOption) => {
      setSelectedDate(day.value);
      const hasMatch = allMovies.some((m) =>
        m.showtimes.some(
          (st) =>
            toCostaRicaDateKey(st.startsAt) === day.value &&
            (formatFilter === 'ALL' || st.format === formatFilter)
        )
      );
      if (!hasMatch) {
        setFormatFilter('ALL');
      }
    },
    [allMovies, formatFilter]
  );

  const handleSelectShowtime = useCallback(
    (showtime: ShowtimeSummary) => {
      const now = Date.now() + clockOffsetMs;
      if (showtime.availableSeats <= 0 || Date.parse(showtime.startsAt) <= now) {
        setLiveNowMs(now);
        return;
      }
      navigate(`/funcion/${showtime.id}`);
    },
    [navigate, clockOffsetMs]
  );

  return (
    <Layout fullBleed>
      {loading && <CatalogSkeleton />}

      {!loading && error && (
        <div className="mx-auto max-w-2xl px-5 sm:px-8 py-20">
          <ErrorState
            title="No pudimos cargar la cartelera"
            message={error}
            actionLabel="Reintentar"
            onRetry={loadCatalog}
          />
        </div>
      )}

      {!loading && !error && (
        <>
          <EditorialHero
            movies={allMovies}
            activeIndex={activeHeroIndex}
            nextAvailableShowtime={heroNextAvailableShowtime}
            onSelectIndex={handleSelectHeroIndex}
            onPrev={handleHeroPrev}
            onNext={handleHeroNext}
            onPrimaryAction={handleHeroPrimaryAction}
            onInspectDetails={handleJumpToMovieSchedule}
          />

          <NowShowing
            movies={allMovies}
            selectedMovieSlug={selectedMovieSlug}
            onSelectMovie={handleSelectNowShowingMovie}
            onJumpToSchedule={handleJumpToMovieSchedule}
            onViewAllSchedule={() => scrollToElement('programacion')}
          />

          <ScreeningSchedule
            movies={filteredMovies}
            dayOptions={dayOptions}
            selectedDate={selectedDate}
            activeDayOption={activeDayOption}
            formatFilter={formatFilter}
            selectedMovieSlug={selectedMovieSlug}
            expandedSlugs={expandedSlugs}
            nextAvailableDay={nextAvailableDay}
            nowMs={liveNowMs}
            onSelectDate={setSelectedDate}
            onSelectFormat={setFormatFilter}
            onToggleMovie={handleToggleScheduleRow}
            onExpandAll={handleExpandAll}
            onCollapseAll={handleCollapseAll}
            onResetFilters={() => setFormatFilter('ALL')}
            onJumpToNextDay={handleJumpToNextDay}
            onSelectShowtime={handleSelectShowtime}
          />

          <PalcoExperience />

          <EditorialClosing onExploreSchedule={() => scrollToElement('programacion')} />
        </>
      )}
    </Layout>
  );
}
