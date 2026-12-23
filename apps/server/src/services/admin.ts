import crypto from 'node:crypto';
import { z } from 'zod';
import { withImmediateTransaction, type DatabaseSync } from '../db/connection.js';

export type AdminErrorCode =
  | 'UNAUTHORIZED'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'SHOWTIME_HAS_RESERVATIONS'
  | 'MOVIE_HAS_RESERVATIONS'
  | 'ALREADY_CANCELLED';

export class AdminError extends Error {
  readonly code: AdminErrorCode;
  readonly httpStatus: number;

  constructor(code: AdminErrorCode, httpStatus: number, message: string) {
    super(message);
    this.name = 'AdminError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export const CreateAdminMovieSchema = z.object({
  title: z.string().trim().min(2, 'Ingresa el título de la película.').max(120),
  synopsis: z.string().trim().min(10, 'La sinopsis debe tener al menos 10 caracteres.').max(800),
  genre: z.string().trim().min(2, 'Ingresa el género.').max(60),
  rating: z.string().trim().min(1, 'Selecciona la clasificación.').max(12),
  durationMinutes: z.number().int().min(30, 'Mínimo 30 minutos.').max(360, 'Máximo 360 minutos.'),
  language: z.string().trim().min(2, 'Ingresa el idioma.').max(40),
  releaseYear: z.number().int().min(1920).max(2035),
  posterKey: z.string().trim().min(2).max(60).optional(),
  inkColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color hexadecimal inválido.')
    .optional()
    .default('#C64B35'),
});

export const CreateAdminShowtimeSchema = z.object({
  movieId: z.number().int().positive('Selecciona una película.'),
  hallId: z.number().int().positive('Selecciona una sala.'),
  startsAt: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Fecha y hora inválidas.'),
  format: z.enum(['2D', '3D', 'IMAX']),
  basePriceCrc: z
    .number()
    .int()
    .min(1000, 'La tarifa mínima es ₡1,000.')
    .max(50000, 'La tarifa máxima es ₡50,000.'),
});

export function verifyAdminKey(provided: string | undefined, expected: string): boolean {
  if (!provided || !expected) return false;
  const hashA = crypto.createHash('sha256').update(provided.trim()).digest();
  const hashB = crypto.createHash('sha256').update(expected.trim()).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function slugifyTitle(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'pelicula';
}

export interface AdminOverview {
  serverTime: string;
  metrics: {
    confirmedRevenueCrc: number;
    confirmedReservations: number;
    cancelledReservations: number;
    ticketsSold: number;
    activeHolds: number;
    moviesCount: number;
    hallsCount: number;
    upcomingShowtimes: number;
  };
  halls: Array<{
    id: number;
    code: string;
    name: string;
    totalSeats: number;
    showtimesCount: number;
    soldSeats: number;
    activeHolds: number;
    occupancyPct: number;
  }>;
  movies: Array<{
    id: number;
    slug: string;
    title: string;
    genre: string;
    rating: string;
    durationMinutes: number;
    language: string;
    releaseYear: number;
    posterKey: string;
    inkColor: string;
    showtimesCount: number;
    ticketsSold: number;
    revenueCrc: number;
  }>;
}

export function getAdminOverview(db: DatabaseSync, nowMs: number = Date.now()): AdminOverview {
  const nowIso = new Date(nowMs).toISOString();

  const revRow = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status = 'confirmed' THEN total_crc ELSE 0 END), 0) AS revenue,
        SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_cnt,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_cnt
       FROM reservations`
    )
    .get() as { revenue: number; confirmed_cnt: number | null; cancelled_cnt: number | null };

  const ticketsRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM reservation_seats rs
       JOIN reservations r ON r.id = rs.reservation_id
       WHERE r.status = 'confirmed'`
    )
    .get() as { cnt: number };

  const holdsRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM seat_holds WHERE expires_at > ?`)
    .get(nowIso) as { cnt: number };

  const moviesCountRow = db.prepare(`SELECT COUNT(*) AS cnt FROM movies`).get() as { cnt: number };
  const hallsCountRow = db.prepare(`SELECT COUNT(*) AS cnt FROM halls`).get() as { cnt: number };
  const upcomingRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM showtimes WHERE starts_at >= ?`)
    .get(nowIso) as { cnt: number };

  const hallRows = db
    .prepare(
      `SELECT
        h.id,
        h.code,
        h.name,
        (SELECT COUNT(*) FROM seats s WHERE s.hall_id = h.id AND s.is_active = 1) AS total_seats,
        (SELECT COUNT(*) FROM showtimes st WHERE st.hall_id = h.id) AS showtimes_count,
        (SELECT COUNT(*)
         FROM reservation_seats rs
         JOIN reservations r ON r.id = rs.reservation_id
         JOIN showtimes st ON st.id = rs.showtime_id
         WHERE st.hall_id = h.id AND r.status = 'confirmed') AS sold_seats,
        (SELECT COUNT(*)
         FROM seat_holds sh
         JOIN showtimes st ON st.id = sh.showtime_id
         WHERE st.hall_id = h.id AND sh.expires_at > ?) AS active_holds
       FROM halls h
       ORDER BY h.id ASC`
    )
    .all(nowIso) as Array<Record<string, unknown>>;

  const halls = hallRows.map((row) => {
    const totalSeats = Number(row.total_seats ?? 0);
    const showtimesCount = Number(row.showtimes_count ?? 0);
    const soldSeats = Number(row.sold_seats ?? 0);
    const capacity = totalSeats * Math.max(showtimesCount, 1);
    const occupancyPct = capacity > 0 ? Math.min(100, Math.round((soldSeats / capacity) * 100)) : 0;

    return {
      id: Number(row.id),
      code: String(row.code),
      name: String(row.name),
      totalSeats,
      showtimesCount,
      soldSeats,
      activeHolds: Number(row.active_holds ?? 0),
      occupancyPct,
    };
  });

  const movieRows = db
    .prepare(
      `SELECT
        m.id,
        m.slug,
        m.title,
        m.genre,
        m.rating,
        m.duration_minutes,
        m.language,
        m.release_year,
        m.poster_key,
        m.ink_color,
        (SELECT COUNT(*) FROM showtimes st WHERE st.movie_id = m.id) AS showtimes_count,
        (SELECT COUNT(*)
         FROM reservation_seats rs
         JOIN reservations r ON r.id = rs.reservation_id
         JOIN showtimes st ON st.id = rs.showtime_id
         WHERE st.movie_id = m.id AND r.status = 'confirmed') AS tickets_sold,
        (SELECT COALESCE(SUM(r.total_crc), 0)
         FROM reservations r
         JOIN showtimes st ON st.id = r.showtime_id
         WHERE st.movie_id = m.id AND r.status = 'confirmed') AS revenue_crc
       FROM movies m
       ORDER BY m.id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const movies = movieRows.map((row) => ({
    id: Number(row.id),
    slug: String(row.slug),
    title: String(row.title),
    genre: String(row.genre),
    rating: String(row.rating),
    durationMinutes: Number(row.duration_minutes),
    language: String(row.language),
    releaseYear: Number(row.release_year),
    posterKey: String(row.poster_key),
    inkColor: String(row.ink_color),
    showtimesCount: Number(row.showtimes_count ?? 0),
    ticketsSold: Number(row.tickets_sold ?? 0),
    revenueCrc: Number(row.revenue_crc ?? 0),
  }));

  return {
    serverTime: nowIso,
    metrics: {
      confirmedRevenueCrc: Number(revRow.revenue ?? 0),
      confirmedReservations: Number(revRow.confirmed_cnt ?? 0),
      cancelledReservations: Number(revRow.cancelled_cnt ?? 0),
      ticketsSold: Number(ticketsRow.cnt ?? 0),
      activeHolds: Number(holdsRow.cnt ?? 0),
      moviesCount: Number(moviesCountRow.cnt ?? 0),
      hallsCount: Number(hallsCountRow.cnt ?? 0),
      upcomingShowtimes: Number(upcomingRow.cnt ?? 0),
    },
    halls,
    movies,
  };
}

export interface AdminShowtimeItem {
  id: number;
  movieId: number;
  movieTitle: string;
  movieSlug: string;
  hallId: number;
  hallName: string;
  hallCode: string;
  startsAt: string;
  format: '2D' | '3D' | 'IMAX';
  basePriceCrc: number;
  totalSeats: number;
  soldSeats: number;
  activeHolds: number;
  availableSeats: number;
}

export function listAdminShowtimes(
  db: DatabaseSync,
  nowMs: number = Date.now()
): AdminShowtimeItem[] {
  const nowIso = new Date(nowMs).toISOString();

  const rows = db
    .prepare(
      `SELECT
        st.id,
        st.movie_id,
        m.title AS movie_title,
        m.slug AS movie_slug,
        st.hall_id,
        h.name AS hall_name,
        h.code AS hall_code,
        st.starts_at,
        st.format,
        st.base_price_crc,
        (SELECT COUNT(*) FROM seats s WHERE s.hall_id = st.hall_id AND s.is_active = 1) AS total_seats,
        (SELECT COUNT(*)
         FROM reservation_seats rs
         JOIN reservations r ON r.id = rs.reservation_id
         WHERE rs.showtime_id = st.id AND r.status = 'confirmed') AS sold_seats,
        (SELECT COUNT(*)
         FROM seat_holds sh
         WHERE sh.showtime_id = st.id AND sh.expires_at > ?) AS active_holds
       FROM showtimes st
       JOIN movies m ON m.id = st.movie_id
       JOIN halls h ON h.id = st.hall_id
       ORDER BY st.starts_at ASC, st.id ASC`
    )
    .all(nowIso) as Array<Record<string, unknown>>;

  return rows.map((row) => {
    const totalSeats = Number(row.total_seats ?? 0);
    const soldSeats = Number(row.sold_seats ?? 0);
    const activeHolds = Number(row.active_holds ?? 0);
    return {
      id: Number(row.id),
      movieId: Number(row.movie_id),
      movieTitle: String(row.movie_title),
      movieSlug: String(row.movie_slug),
      hallId: Number(row.hall_id),
      hallName: String(row.hall_name),
      hallCode: String(row.hall_code),
      startsAt: String(row.starts_at),
      format: String(row.format) as '2D' | '3D' | 'IMAX',
      basePriceCrc: Number(row.base_price_crc),
      totalSeats,
      soldSeats,
      activeHolds,
      availableSeats: Math.max(0, totalSeats - soldSeats - activeHolds),
    };
  });
}

export function createAdminMovie(
  db: DatabaseSync,
  rawInput: unknown
): { id: number; slug: string; title: string } {
  const parsed = CreateAdminMovieSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminError(
      'VALIDATION_ERROR',
      400,
      parsed.error.issues[0]?.message ?? 'Datos de película inválidos.'
    );
  }
  const data = parsed.data;
  const baseSlug = slugifyTitle(data.title);
  let slug = baseSlug;
  let suffix = 2;
  while (db.prepare('SELECT 1 FROM movies WHERE slug = ?').get(slug)) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const posterKey = data.posterKey || slug;

  const info = db
    .prepare(
      `INSERT INTO movies (slug, title, synopsis, genre, rating, duration_minutes, language, poster_key, ink_color, release_year)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      slug,
      data.title,
      data.synopsis,
      data.genre,
      data.rating,
      data.durationMinutes,
      data.language,
      posterKey,
      data.inkColor,
      data.releaseYear
    );

  return {
    id: Number(info.lastInsertRowid),
    slug,
    title: data.title,
  };
}

export function deleteAdminMovie(db: DatabaseSync, movieId: number): { deleted: true; movieId: number } {
  return withImmediateTransaction(db, () => {
    const existing = db.prepare('SELECT id FROM movies WHERE id = ?').get(movieId);
    if (!existing) {
      throw new AdminError('NOT_FOUND', 404, 'La película solicitada no existe.');
    }

    const soldRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM reservation_seats rs
         JOIN reservations r ON r.id = rs.reservation_id
         JOIN showtimes st ON st.id = rs.showtime_id
         WHERE st.movie_id = ? AND r.status = 'confirmed'`
      )
      .get(movieId) as { cnt: number };

    if (Number(soldRow.cnt) > 0) {
      throw new AdminError(
        'MOVIE_HAS_RESERVATIONS',
        409,
        'No puedes eliminar una película que ya tiene entradas confirmadas.'
      );
    }

    db.prepare('DELETE FROM movies WHERE id = ?').run(movieId);
    return { deleted: true, movieId };
  });
}

export function createAdminShowtime(
  db: DatabaseSync,
  rawInput: unknown
): { id: number; movieId: number; hallId: number; startsAt: string; format: string; basePriceCrc: number } {
  const parsed = CreateAdminShowtimeSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminError(
      'VALIDATION_ERROR',
      400,
      parsed.error.issues[0]?.message ?? 'Datos de función inválidos.'
    );
  }
  const data = parsed.data;
  const startsAtMs = Date.parse(data.startsAt);
  if (startsAtMs <= Date.now()) {
    throw new AdminError(
      'VALIDATION_ERROR',
      400,
      'La fecha y hora de la función deben ser futuras.'
    );
  }
  const normalizedIso = new Date(startsAtMs).toISOString();

  const movie = db.prepare('SELECT id FROM movies WHERE id = ?').get(data.movieId);
  if (!movie) {
    throw new AdminError('NOT_FOUND', 404, 'La película seleccionada no existe.');
  }
  const hall = db.prepare('SELECT id FROM halls WHERE id = ?').get(data.hallId);
  if (!hall) {
    throw new AdminError('NOT_FOUND', 404, 'La sala seleccionada no existe.');
  }

  const info = db
    .prepare(
      `INSERT INTO showtimes (movie_id, hall_id, starts_at, format, base_price_crc, currency)
       VALUES (?, ?, ?, ?, ?, 'CRC')`
    )
    .run(data.movieId, data.hallId, normalizedIso, data.format, data.basePriceCrc);

  return {
    id: Number(info.lastInsertRowid),
    movieId: data.movieId,
    hallId: data.hallId,
    startsAt: normalizedIso,
    format: data.format,
    basePriceCrc: data.basePriceCrc,
  };
}

export function deleteAdminShowtime(
  db: DatabaseSync,
  showtimeId: number
): { deleted: true; showtimeId: number } {
  return withImmediateTransaction(db, () => {
    const existing = db.prepare('SELECT id FROM showtimes WHERE id = ?').get(showtimeId);
    if (!existing) {
      throw new AdminError('NOT_FOUND', 404, 'La función solicitada no existe.');
    }

    const soldRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM reservation_seats rs
         JOIN reservations r ON r.id = rs.reservation_id
         WHERE rs.showtime_id = ? AND r.status = 'confirmed'`
      )
      .get(showtimeId) as { cnt: number };

    if (Number(soldRow.cnt) > 0) {
      throw new AdminError(
        'SHOWTIME_HAS_RESERVATIONS',
        409,
        'No puedes eliminar una función que ya tiene entradas vendidas.'
      );
    }

    db.prepare('DELETE FROM seat_holds WHERE showtime_id = ?').run(showtimeId);
    db.prepare('DELETE FROM showtimes WHERE id = ?').run(showtimeId);
    return { deleted: true, showtimeId };
  });
}

export interface AdminReservationItem {
  code: string;
  accessToken: string;
  status: 'confirmed' | 'cancelled';
  buyerName: string;
  buyerEmail: string;
  totalCrc: number;
  createdAt: string;
  showtimeId: number;
  startsAt: string;
  format: '2D' | '3D' | 'IMAX';
  movieTitle: string;
  hallName: string;
  seats: string[];
  qrSignature: string;
}

export function listAdminReservations(
  db: DatabaseSync,
  filters: { status?: string; q?: string } = {}
): AdminReservationItem[] {
  const statusFilter = filters.status?.trim().toLowerCase();
  const query = filters.q?.trim().toLowerCase() ?? '';

  const rows = db
    .prepare(
      `SELECT
        r.id,
        r.code,
        r.access_token,
        r.status,
        r.buyer_name,
        r.buyer_email,
        r.total_crc,
        r.created_at,
        r.qr_signature,
        r.showtime_id,
        st.starts_at,
        st.format,
        m.title AS movie_title,
        h.name AS hall_name
       FROM reservations r
       JOIN showtimes st ON st.id = r.showtime_id
       JOIN movies m ON m.id = st.movie_id
       JOIN halls h ON h.id = st.hall_id
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT 150`
    )
    .all() as Array<Record<string, unknown>>;

  const seatStmt = db.prepare(
    `SELECT s.row_label || '-' || s.col_number AS seat_code
     FROM reservation_seats rs
     JOIN seats s ON s.id = rs.seat_id
     WHERE rs.reservation_id = ?
     ORDER BY s.grid_y ASC, s.grid_x ASC`
  );

  const items: AdminReservationItem[] = [];
  for (const row of rows) {
    const status = String(row.status) as 'confirmed' | 'cancelled';
    if (statusFilter && statusFilter !== 'all' && status !== statusFilter) {
      continue;
    }

    const code = String(row.code);
    const buyerName = String(row.buyer_name);
    const buyerEmail = String(row.buyer_email);
    const movieTitle = String(row.movie_title);

    if (query) {
      const haystack = `${code} ${buyerName} ${buyerEmail} ${movieTitle}`.toLowerCase();
      if (!haystack.includes(query)) continue;
    }

    const seatRows = seatStmt.all(Number(row.id)) as Array<{ seat_code: string }>;

    items.push({
      code,
      accessToken: String(row.access_token),
      status,
      buyerName,
      buyerEmail,
      totalCrc: Number(row.total_crc),
      createdAt: String(row.created_at),
      showtimeId: Number(row.showtime_id),
      startsAt: String(row.starts_at),
      format: String(row.format) as '2D' | '3D' | 'IMAX',
      movieTitle,
      hallName: String(row.hall_name),
      seats: seatRows.map((s) => s.seat_code),
      qrSignature: String(row.qr_signature),
    });
  }

  return items;
}

export function cancelAdminReservation(
  db: DatabaseSync,
  rawCode: string
): { code: string; showtimeId: number; releasedSeatIds: number[] } {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    throw new AdminError('VALIDATION_ERROR', 400, 'Código de reserva inválido.');
  }

  return withImmediateTransaction(db, () => {
    const resRow = db
      .prepare(`SELECT id, showtime_id, status FROM reservations WHERE code = ?`)
      .get(code) as { id: number; showtime_id: number; status: string } | undefined;

    if (!resRow) {
      throw new AdminError('NOT_FOUND', 404, 'No encontramos una reserva con ese código.');
    }
    if (resRow.status === 'cancelled') {
      throw new AdminError('ALREADY_CANCELLED', 409, 'Esta reserva ya fue cancelada.');
    }

    const seatRows = db
      .prepare(`SELECT seat_id FROM reservation_seats WHERE reservation_id = ?`)
      .all(resRow.id) as Array<{ seat_id: number }>;

    const releasedSeatIds = seatRows.map((s) => Number(s.seat_id));

    db.prepare(`UPDATE reservations SET status = 'cancelled' WHERE id = ?`).run(resRow.id);
    db.prepare(`DELETE FROM reservation_seats WHERE reservation_id = ?`).run(resRow.id);

    return {
      code,
      showtimeId: Number(resRow.showtime_id),
      releasedSeatIds,
    };
  });
}
