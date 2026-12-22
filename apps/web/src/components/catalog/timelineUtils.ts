import type { ShowtimeSummary } from '@palco/shared';
import { toCostaRicaDateKey } from '../../lib/session.js';

export interface DayOption {
  value: string;
  label: string;
  spokenLabel: string;
}

const CR_OFFSET_MS = -6 * 60 * 60 * 1000;

/**
 * Returns minutes since 00:00 in Costa Rica (UTC-6, no DST).
 */
export function getCostaRicaMinutesOfDay(isoString: string): number {
  const ms = Date.parse(isoString);
  const cr = new Date(ms + CR_OFFSET_MS);
  return cr.getUTCHours() * 60 + cr.getUTCMinutes();
}

/**
 * Formats an ISO timestamp as compact Costa Rica time for large display, e.g. "5:00 p. m."
 */
export function formatCompactCrTime(isoString: string): { main: string; period: string; full: string } {
  const mins = getCostaRicaMinutesOfDay(isoString);
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const period = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const main = `${h12}:${String(m).padStart(2, '0')}`;
  return { main, period, full: `${main} ${period}` };
}

/**
 * Formats an integer hour (0..25) for the timeline axis ruler.
 */
export function formatAxisHour(hour24: number, isFirst: boolean): string {
  const wrapped = hour24 % 24;
  const h12 = wrapped % 12 === 0 ? 12 : wrapped % 12;
  if (isFirst || wrapped === 12 || wrapped === 0) {
    const suffix = wrapped >= 12 ? 'p. m.' : 'a. m.';
    return `${h12} ${suffix}`;
  }
  return String(h12);
}

/**
 * Short hall name for compact timeline blocks (e.g. "Sala 1 · Estándar" -> "Sala 1").
 */
export function shortHallName(hallName: string): string {
  const [first] = hallName.split('·');
  return (first ?? hallName).trim();
}

/**
 * Builds the 4-day tab options starting from serverTime in Costa Rica time.
 * Example labels: "Hoy lunes 21", "Mañana 22", "Mié 23", "Jue 24".
 */
export function buildDayOptions(serverTimeIso: string): DayOption[] {
  const baseMs = Date.parse(serverTimeIso);
  const crNow = new Date(baseMs + CR_OFFSET_MS);

  const options: DayOption[] = [];
  for (let i = 0; i < 4; i++) {
    const utcMidday = Date.UTC(
      crNow.getUTCFullYear(),
      crNow.getUTCMonth(),
      crNow.getUTCDate() + i,
      18,
      0,
      0
    );
    const d = new Date(utcMidday);
    const dateKey = toCostaRicaDateKey(d.toISOString());

    const weekdayLong = new Intl.DateTimeFormat('es-CR', {
      weekday: 'long',
      timeZone: 'America/Costa_Rica',
    }).format(d);

    const weekdayShortRaw = new Intl.DateTimeFormat('es-CR', {
      weekday: 'short',
      timeZone: 'America/Costa_Rica',
    })
      .format(d)
      .replace('.', '');
    const weekdayShort =
      weekdayShortRaw.charAt(0).toUpperCase() + weekdayShortRaw.slice(1);

    const dayNum = new Intl.DateTimeFormat('es-CR', {
      day: 'numeric',
      timeZone: 'America/Costa_Rica',
    }).format(d);

    let label: string;
    let spokenLabel: string;
    if (i === 0) {
      label = `Hoy ${weekdayLong} ${dayNum}`;
      spokenLabel = `hoy ${weekdayLong}`;
    } else if (i === 1) {
      label = `Mañana ${dayNum}`;
      spokenLabel = `mañana ${weekdayLong}`;
    } else {
      label = `${weekdayShort} ${dayNum}`;
      spokenLabel = `el ${weekdayLong}`;
    }

    options.push({ value: dateKey, label, spokenLabel });
  }
  return options;
}

export interface PlacedShowtime {
  showtime: ShowtimeSummary;
  startMin: number;
  endMin: number;
  lane: number;
}

/**
 * Packs a movie's showtimes into non-overlapping horizontal lanes.
 * If two screenings overlap, the row automatically splits into 2+ lanes.
 */
export function assignShowtimeLanes(
  showtimes: ShowtimeSummary[],
  durationMinutes: number
): { placed: PlacedShowtime[]; laneCount: number } {
  const sorted = [...showtimes].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const laneEnds: number[] = [];
  const placed: PlacedShowtime[] = [];

  for (const showtime of sorted) {
    const startMin = getCostaRicaMinutesOfDay(showtime.startsAt);
    const endMin = startMin + Math.max(durationMinutes, 60);

    let assignedLane = laneEnds.findIndex((laneEnd) => laneEnd <= startMin);
    if (assignedLane === -1) {
      assignedLane = laneEnds.length;
      laneEnds.push(endMin);
    } else {
      laneEnds[assignedLane] = endMin;
    }

    placed.push({ showtime, startMin, endMin, lane: assignedLane });
  }

  return { placed, laneCount: Math.max(1, laneEnds.length) };
}

/**
 * Computes clean timeline bounds in minutes (whole hours) covering all visible showtimes.
 */
export function computeTimelineRange(
  movies: Array<{ durationMinutes: number; showtimes: ShowtimeSummary[] }>
): { startHour: number; endHour: number; startMin: number; endMin: number; ticks: number[] } {
  let minStart = 13 * 60; // 1 p.m. baseline
  let maxEnd = 24 * 60; // 12 a.m. baseline

  for (const m of movies) {
    for (const st of m.showtimes) {
      const s = getCostaRicaMinutesOfDay(st.startsAt);
      const e = s + Math.max(m.durationMinutes, 60);
      if (s < minStart) minStart = s;
      if (e > maxEnd) maxEnd = e;
    }
  }

  const startHour = Math.floor(minStart / 60);
  const endHour = Math.ceil(maxEnd / 60);
  const finalEndHour = Math.max(startHour + 6, endHour);

  const ticks: number[] = [];
  for (let h = startHour; h <= finalEndHour; h += 2) {
    ticks.push(h);
  }

  return {
    startHour,
    endHour: finalEndHour,
    startMin: startHour * 60,
    endMin: finalEndHour * 60,
    ticks,
  };
}
