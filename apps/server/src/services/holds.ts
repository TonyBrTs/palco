import {
  HOLD_TTL_SECONDS,
  MAX_SEATS_PER_ORDER,
  calculateSeatPriceCrc,
  type HallLayoutConfig,
  type SeatStatus,
  type SeatType,
  type ShowtimeFormat,
  type ShowtimeSeatsResponse,
} from '@palco/shared';
import { withImmediateTransaction, type DatabaseSync } from '../db/connection.js';

export type HoldErrorCode =
  | 'SHOWTIME_NOT_FOUND'
  | 'SHOWTIME_STARTED'
  | 'SEAT_NOT_FOUND'
  | 'SEAT_UNAVAILABLE'
  | 'MAX_SEATS_EXCEEDED';

export class HoldError extends Error {
  readonly code: HoldErrorCode;
  readonly httpStatus: number;

  constructor(code: HoldErrorCode, httpStatus: number, message: string) {
    super(message);
    this.name = 'HoldError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function getShowtimeSeats(
  db: DatabaseSync,
  showtimeId: number,
  sessionId: string | null,
  nowMs: number = Date.now()
): ShowtimeSeatsResponse {
  const nowIso = new Date(nowMs).toISOString();

  const header = db
    .prepare(
      `SELECT
        st.id AS showtime_id,
        st.starts_at,
        st.format,
        st.base_price_crc,
        st.currency,
        m.id AS movie_id,
        m.slug AS movie_slug,
        m.title AS movie_title,
        m.rating AS movie_rating,
        m.duration_minutes,
        m.language AS movie_language,
        m.poster_key,
        h.id AS hall_id,
        h.code AS hall_code,
        h.name AS hall_name,
        h.rows_count,
        h.cols_count,
        h.layout_json
       FROM showtimes st
       JOIN movies m ON m.id = st.movie_id
       JOIN halls h ON h.id = st.hall_id
       WHERE st.id = ?`
    )
    .get(showtimeId) as Record<string, unknown> | undefined;

  if (!header) {
    throw new HoldError('SHOWTIME_NOT_FOUND', 404, 'La función solicitada no existe.');
  }

  const basePriceCrc = Number(header.base_price_crc);
  const hallId = Number(header.hall_id);

  const seatRows = db
    .prepare(
      `SELECT
        s.id,
        s.row_label,
        s.col_number,
        s.grid_x,
        s.grid_y,
        s.seat_type,
        s.price_multiplier,
        s.is_active,
        rs.id AS sold_id,
        sh.session_id AS hold_session_id,
        sh.expires_at AS hold_expires_at
       FROM seats s
       LEFT JOIN reservation_seats rs
         ON rs.seat_id = s.id AND rs.showtime_id = ?
       LEFT JOIN seat_holds sh
         ON sh.seat_id = s.id AND sh.showtime_id = ? AND sh.expires_at > ?
       WHERE s.hall_id = ?
       ORDER BY s.grid_y ASC, s.grid_x ASC`
    )
    .all(showtimeId, showtimeId, nowIso, hallId) as Array<Record<string, unknown>>;

  let holdExpiresAt: string | null = null;

  const seats = seatRows.map((row) => {
    const isActive = Number(row.is_active) === 1;
    const isSold = row.sold_id !== null && row.sold_id !== undefined;
    const holdSession = row.hold_session_id ? String(row.hold_session_id) : null;
    const rowExpiresAt = row.hold_expires_at ? String(row.hold_expires_at) : null;

    let status: SeatStatus = 'available';
    if (!isActive) {
      status = 'disabled';
    } else if (isSold) {
      status = 'sold';
    } else if (holdSession) {
      if (sessionId && holdSession === sessionId) {
        status = 'mine';
        if (rowExpiresAt && (!holdExpiresAt || rowExpiresAt < holdExpiresAt)) {
          holdExpiresAt = rowExpiresAt;
        }
      } else {
        status = 'held';
      }
    }

    const rowLabel = String(row.row_label);
    const colNumber = Number(row.col_number);
    const priceMultiplier = Number(row.price_multiplier);

    return {
      id: Number(row.id),
      rowLabel,
      colNumber,
      code: `${rowLabel}-${String(colNumber).padStart(2, '0')}`,
      gridX: Number(row.grid_x),
      gridY: Number(row.grid_y),
      seatType: String(row.seat_type) as SeatType,
      priceMultiplier,
      priceCrc: calculateSeatPriceCrc(basePriceCrc, priceMultiplier, 'general'),
      status,
    };
  });

  return {
    serverTime: nowIso,
    holdExpiresAt,
    showtime: {
      id: Number(header.showtime_id),
      startsAt: String(header.starts_at),
      format: String(header.format) as ShowtimeFormat,
      basePriceCrc,
      currency: 'CRC',
    },
    movie: {
      id: Number(header.movie_id),
      slug: String(header.movie_slug),
      title: String(header.movie_title),
      rating: String(header.movie_rating),
      durationMinutes: Number(header.duration_minutes),
      language: String(header.movie_language),
      posterKey: String(header.poster_key),
    },
    hall: {
      id: hallId,
      code: String(header.hall_code),
      name: String(header.hall_name),
      rowsCount: Number(header.rows_count),
      colsCount: Number(header.cols_count),
      layout: JSON.parse(String(header.layout_json)) as HallLayoutConfig,
    },
    seats,
  };
}

export function acquireSeatHold(
  db: DatabaseSync,
  params: { showtimeId: number; seatId: number; sessionId: string; nowMs?: number }
): {
  seatId: number;
  seatCode: string;
  expiresAt: string;
  heldSeatIds: number[];
  purgedSeatIds: number[];
} {
  const { showtimeId, seatId, sessionId } = params;
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  return withImmediateTransaction(db, () => {
    const showtime = db
      .prepare('SELECT id, hall_id, starts_at FROM showtimes WHERE id = ?')
      .get(showtimeId) as { id: number; hall_id: number; starts_at: string } | undefined;

    if (!showtime) {
      throw new HoldError('SHOWTIME_NOT_FOUND', 404, 'La función solicitada no existe.');
    }

    if (String(showtime.starts_at) <= nowIso) {
      throw new HoldError('SHOWTIME_STARTED', 409, 'Esta función ya comenzó y no admite nuevas reservas.');
    }

    const seat = db
      .prepare('SELECT id, row_label, col_number, is_active FROM seats WHERE id = ? AND hall_id = ?')
      .get(seatId, showtime.hall_id) as
      | { id: number; row_label: string; col_number: number; is_active: number }
      | undefined;

    if (!seat || Number(seat.is_active) !== 1) {
      throw new HoldError('SEAT_NOT_FOUND', 404, 'El campo no existe o no está habilitado.');
    }

    const seatCode = `${seat.row_label}-${String(seat.col_number).padStart(2, '0')}`;

    // Collect and purge expired holds so sibling expired seats can be broadcast as available
    const expiredRows = db
      .prepare('SELECT seat_id FROM seat_holds WHERE showtime_id = ? AND expires_at <= ?')
      .all(showtimeId, nowIso) as Array<{ seat_id: number }>;
    const purgedSeatIds = expiredRows
      .map((r) => Number(r.seat_id))
      .filter((id) => id !== seatId);
    if (expiredRows.length > 0) {
      db.prepare('DELETE FROM seat_holds WHERE showtime_id = ? AND expires_at <= ?').run(showtimeId, nowIso);
    }

    const sold = db
      .prepare('SELECT id FROM reservation_seats WHERE showtime_id = ? AND seat_id = ?')
      .get(showtimeId, seatId);

    if (sold) {
      throw new HoldError('SEAT_UNAVAILABLE', 409, `El campo ${seatCode} ya fue comprado.`);
    }

    const existingSeatHold = db
      .prepare('SELECT session_id, expires_at FROM seat_holds WHERE showtime_id = ? AND seat_id = ?')
      .get(showtimeId, seatId) as { session_id: string; expires_at: string } | undefined;

    if (existingSeatHold) {
      if (existingSeatHold.session_id === sessionId) {
        const mySeats = db
          .prepare('SELECT seat_id FROM seat_holds WHERE showtime_id = ? AND session_id = ? ORDER BY seat_id')
          .all(showtimeId, sessionId) as Array<{ seat_id: number }>;
        return {
          seatId,
          seatCode,
          expiresAt: existingSeatHold.expires_at,
          heldSeatIds: mySeats.map((r) => Number(r.seat_id)),
          purgedSeatIds,
        };
      }
      throw new HoldError(
        'SEAT_UNAVAILABLE',
        409,
        `El campo ${seatCode} acaba de ser apartado por otra persona.`
      );
    }

    const currentSessionHolds = db
      .prepare('SELECT seat_id, expires_at FROM seat_holds WHERE showtime_id = ? AND session_id = ? ORDER BY expires_at ASC')
      .all(showtimeId, sessionId) as Array<{ seat_id: number; expires_at: string }>;

    if (currentSessionHolds.length >= MAX_SEATS_PER_ORDER) {
      throw new HoldError(
        'MAX_SEATS_EXCEEDED',
        400,
        `Puedes apartar un máximo de ${MAX_SEATS_PER_ORDER} campos por compra.`
      );
    }

    // Reuse existing session hold expiration so adding seats cannot extend the 7-minute timer
    const expiresAt =
      currentSessionHolds.length > 0
        ? String(currentSessionHolds[0].expires_at)
        : new Date(nowMs + HOLD_TTL_SECONDS * 1000).toISOString();

    db.prepare(
      `INSERT INTO seat_holds (showtime_id, seat_id, session_id, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(showtimeId, seatId, sessionId, nowIso, expiresAt);

    const heldSeatIds = [...currentSessionHolds.map((h) => Number(h.seat_id)), seatId];
    return { seatId, seatCode, expiresAt, heldSeatIds, purgedSeatIds };
  });
}

export function releaseSeatHold(
  db: DatabaseSync,
  params: { showtimeId: number; seatId: number; sessionId: string }
): { released: boolean; seatId: number } {
  return withImmediateTransaction(db, () => {
    const res = db
      .prepare('DELETE FROM seat_holds WHERE showtime_id = ? AND seat_id = ? AND session_id = ?')
      .run(params.showtimeId, params.seatId, params.sessionId);
    return {
      released: Number(res.changes) > 0,
      seatId: params.seatId,
    };
  });
}

export function releaseSessionHolds(
  db: DatabaseSync,
  params: { showtimeId: number; sessionId: string }
): { releasedSeatIds: number[] } {
  return withImmediateTransaction(db, () => {
    const rows = db
      .prepare('SELECT seat_id FROM seat_holds WHERE showtime_id = ? AND session_id = ?')
      .all(params.showtimeId, params.sessionId) as Array<{ seat_id: number }>;
    const releasedSeatIds = rows.map((r) => Number(r.seat_id));
    if (releasedSeatIds.length > 0) {
      db.prepare('DELETE FROM seat_holds WHERE showtime_id = ? AND session_id = ?').run(
        params.showtimeId,
        params.sessionId
      );
    }
    return { releasedSeatIds };
  });
}

export function purgeExpiredHolds(
  db: DatabaseSync,
  nowMs: number = Date.now()
): Array<{ showtimeId: number; seatId: number }> {
  const nowIso = new Date(nowMs).toISOString();
  return withImmediateTransaction(db, () => {
    const expired = db
      .prepare('SELECT showtime_id, seat_id FROM seat_holds WHERE expires_at <= ?')
      .all(nowIso) as Array<{ showtime_id: number; seat_id: number }>;
    if (expired.length > 0) {
      db.prepare('DELETE FROM seat_holds WHERE expires_at <= ?').run(nowIso);
    }
    return expired.map((r) => ({
      showtimeId: Number(r.showtime_id),
      seatId: Number(r.seat_id),
    }));
  });
}
