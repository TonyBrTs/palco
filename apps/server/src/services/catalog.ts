import {
  toCostaRicaDateKey,
  type MovieDetail,
  type MovieSummary,
  type ShowtimeFormat,
  type ShowtimeSummary,
} from '@palco/shared';
import type { DatabaseSync } from '../db/connection.js';

interface CatalogFilters {
  date?: string;
  format?: string;
}

function queryMoviesWithShowtimes(
  db: DatabaseSync,
  filters: CatalogFilters,
  nowMs: number,
  slug?: string
): MovieSummary[] {
  const nowIso = new Date(nowMs).toISOString();

  const movieRows = slug
    ? (db
        .prepare(
          `SELECT id, slug, title, synopsis, genre, rating, duration_minutes, language, poster_key, ink_color, release_year
           FROM movies WHERE slug = ?`
        )
        .all(slug) as Array<Record<string, unknown>>)
    : (db
        .prepare(
          `SELECT id, slug, title, synopsis, genre, rating, duration_minutes, language, poster_key, ink_color, release_year
           FROM movies ORDER BY id ASC`
        )
        .all() as Array<Record<string, unknown>>);

  if (movieRows.length === 0) {
    return [];
  }

  const singleMovieId = slug ? Number(movieRows[0].id) : null;

  const showtimeRows = singleMovieId
    ? (db
        .prepare(
          `SELECT
            st.id,
            st.movie_id,
            st.hall_id,
            h.code AS hall_code,
            h.name AS hall_name,
            st.starts_at,
            st.format,
            st.base_price_crc,
            st.currency,
            (SELECT COUNT(*) FROM seats s WHERE s.hall_id = st.hall_id AND s.is_active = 1) AS total_seats,
            (SELECT COUNT(*) FROM reservation_seats rs WHERE rs.showtime_id = st.id) AS sold_seats,
            (SELECT COUNT(*) FROM seat_holds sh WHERE sh.showtime_id = st.id AND sh.expires_at > ?) AS held_seats
           FROM showtimes st
           JOIN halls h ON h.id = st.hall_id
           WHERE st.movie_id = ? AND st.starts_at > ?
           ORDER BY st.starts_at ASC`
        )
        .all(nowIso, singleMovieId, nowIso) as Array<Record<string, unknown>>)
    : (db
        .prepare(
          `SELECT
            st.id,
            st.movie_id,
            st.hall_id,
            h.code AS hall_code,
            h.name AS hall_name,
            st.starts_at,
            st.format,
            st.base_price_crc,
            st.currency,
            (SELECT COUNT(*) FROM seats s WHERE s.hall_id = st.hall_id AND s.is_active = 1) AS total_seats,
            (SELECT COUNT(*) FROM reservation_seats rs WHERE rs.showtime_id = st.id) AS sold_seats,
            (SELECT COUNT(*) FROM seat_holds sh WHERE sh.showtime_id = st.id AND sh.expires_at > ?) AS held_seats
           FROM showtimes st
           JOIN halls h ON h.id = st.hall_id
           WHERE st.starts_at > ?
           ORDER BY st.starts_at ASC`
        )
        .all(nowIso, nowIso) as Array<Record<string, unknown>>);

  const byMovie = new Map<number, ShowtimeSummary[]>();
  for (const row of showtimeRows) {
    const format = String(row.format) as ShowtimeFormat;
    const startsAt = String(row.starts_at);

    if (filters.format && filters.format !== 'ALL' && format !== filters.format) {
      continue;
    }
    if (filters.date && toCostaRicaDateKey(startsAt) !== filters.date) {
      continue;
    }

    const totalSeats = Number(row.total_seats);
    const soldSeats = Number(row.sold_seats);
    const heldSeats = Number(row.held_seats);
    const availableSeats = Math.max(0, totalSeats - soldSeats - heldSeats);

    const summary: ShowtimeSummary = {
      id: Number(row.id),
      movieId: Number(row.movie_id),
      hallId: Number(row.hall_id),
      hallCode: String(row.hall_code),
      hallName: String(row.hall_name),
      startsAt,
      format,
      basePriceCrc: Number(row.base_price_crc),
      currency: 'CRC',
      totalSeats,
      availableSeats,
    };

    const list = byMovie.get(summary.movieId) ?? [];
    list.push(summary);
    byMovie.set(summary.movieId, list);
  }

  const movies: MovieSummary[] = movieRows.map((m) => ({
    id: Number(m.id),
    slug: String(m.slug),
    title: String(m.title),
    synopsis: String(m.synopsis),
    genre: String(m.genre),
    rating: String(m.rating),
    durationMinutes: Number(m.duration_minutes),
    language: String(m.language),
    posterKey: String(m.poster_key),
    inkColor: String(m.ink_color || '#2340C8'),
    releaseYear: Number(m.release_year),
    showtimes: byMovie.get(Number(m.id)) ?? [],
  }));

  if (filters.format || filters.date) {
    return movies.filter((m) => m.showtimes.length > 0);
  }
  return movies;
}

export function listMovies(
  db: DatabaseSync,
  filters: CatalogFilters = {},
  nowMs: number = Date.now()
): MovieSummary[] {
  return queryMoviesWithShowtimes(db, filters, nowMs);
}

export function getMovieBySlug(
  db: DatabaseSync,
  slug: string,
  nowMs: number = Date.now()
): MovieDetail | null {
  const results = queryMoviesWithShowtimes(db, {}, nowMs, slug);
  return results[0] ?? null;
}
