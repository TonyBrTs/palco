import crypto from 'node:crypto';
import {
  CURRENCY,
  calculateSeatPriceCrc,
  type CreateReservationInput,
  type QrVerifyResponse,
  type ReservationDetail,
  type ReservationStatus,
  type SeatType,
  type ShowtimeFormat,
  type TicketType,
} from '@palco/shared';
import { withImmediateTransaction, type DatabaseSync } from '../db/connection.js';
import type { PaymentProvider } from './payment.js';
import {
  buildQrString,
  generateAccessToken,
  generateReservationCode,
  signQrPayload,
  verifyQrSignature,
} from './qr.js';

export type ReservationErrorCode =
  | 'HOLD_EXPIRED'
  | 'PAYMENT_DECLINED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INVALID_SEATS';

export class ReservationError extends Error {
  readonly code: ReservationErrorCode;
  readonly httpStatus: number;

  constructor(code: ReservationErrorCode, httpStatus: number, message: string) {
    super(message);
    this.name = 'ReservationError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

interface SeatHoldSnapshot {
  seatId: number;
  rowLabel: string;
  colNumber: number;
  seatType: SeatType;
  priceMultiplier: number;
  ticketType: TicketType;
  unitPriceCrc: number;
}

function loadHeldSeatsForCheckout(
  db: DatabaseSync,
  showtimeId: number,
  sessionId: string,
  requestedSeats: Array<{ seatId: number; ticketType: TicketType }>,
  nowIso: string
): { basePriceCrc: number; seats: SeatHoldSnapshot[]; totalCrc: number } {
  const showtime = db
    .prepare('SELECT id, base_price_crc, starts_at FROM showtimes WHERE id = ?')
    .get(showtimeId) as { id: number; base_price_crc: number; starts_at: string } | undefined;

  if (!showtime) {
    throw new ReservationError('NOT_FOUND', 404, 'La función solicitada no existe.');
  }

  if (String(showtime.starts_at) <= nowIso) {
    throw new ReservationError('HOLD_EXPIRED', 409, 'Esta función ya comenzó y no admite compras.');
  }

  // Deduplicate requested seat IDs
  const uniqueMap = new Map<number, TicketType>();
  for (const s of requestedSeats) {
    if (uniqueMap.has(s.seatId)) {
      throw new ReservationError('INVALID_SEATS', 400, 'Hay campos duplicados en la solicitud.');
    }
    uniqueMap.set(s.seatId, s.ticketType);
  }

  const activeHolds = db
    .prepare(
      `SELECT
        sh.seat_id,
        s.row_label,
        s.col_number,
        s.seat_type,
        s.price_multiplier
       FROM seat_holds sh
       JOIN seats s ON s.id = sh.seat_id
       WHERE sh.showtime_id = ? AND sh.session_id = ? AND sh.expires_at > ?`
    )
    .all(showtimeId, sessionId, nowIso) as Array<Record<string, unknown>>;

  const holdBySeatId = new Map<number, Record<string, unknown>>();
  for (const row of activeHolds) {
    holdBySeatId.set(Number(row.seat_id), row);
  }

  const basePriceCrc = Number(showtime.base_price_crc);
  const seats: SeatHoldSnapshot[] = [];
  let totalCrc = 0;

  for (const [seatId, ticketType] of uniqueMap.entries()) {
    const holdRow = holdBySeatId.get(seatId);
    if (!holdRow) {
      throw new ReservationError(
        'HOLD_EXPIRED',
        409,
        'El tiempo de reserva de tus campos expiró o ya no están apartados. Vuelve a la sala para seleccionarlos.'
      );
    }

    const priceMultiplier = Number(holdRow.price_multiplier);
    const unitPriceCrc = calculateSeatPriceCrc(basePriceCrc, priceMultiplier, ticketType);
    totalCrc += unitPriceCrc;

    seats.push({
      seatId,
      rowLabel: String(holdRow.row_label),
      colNumber: Number(holdRow.col_number),
      seatType: String(holdRow.seat_type) as SeatType,
      priceMultiplier,
      ticketType,
      unitPriceCrc,
    });
  }

  return { basePriceCrc, seats, totalCrc };
}

function hydrateReservation(
  db: DatabaseSync,
  code: string,
  includeAccessToken: boolean
): ReservationDetail | null {
  const row = db
    .prepare(
      `SELECT
        r.id,
        r.code,
        r.access_token,
        r.status,
        r.created_at,
        r.buyer_name,
        r.buyer_email,
        r.total_crc,
        r.currency,
        r.payment_provider,
        r.payment_ref,
        r.qr_signature,
        st.id AS showtime_id,
        st.starts_at,
        st.format,
        h.name AS hall_name,
        h.code AS hall_code,
        m.title AS movie_title,
        m.rating AS movie_rating,
        m.duration_minutes,
        m.language AS movie_language,
        m.poster_key
       FROM reservations r
       JOIN showtimes st ON st.id = r.showtime_id
       JOIN halls h ON h.id = st.hall_id
       JOIN movies m ON m.id = st.movie_id
       WHERE r.code = ?`
    )
    .get(code) as Record<string, unknown> | undefined;

  if (!row) {
    return null;
  }

  const seatRows = db
    .prepare(
      `SELECT
        rs.seat_id,
        rs.ticket_type,
        rs.unit_price_crc,
        s.row_label,
        s.col_number,
        s.seat_type
       FROM reservation_seats rs
       JOIN seats s ON s.id = rs.seat_id
       WHERE rs.reservation_id = ?
       ORDER BY s.grid_y ASC, s.grid_x ASC`
    )
    .all(Number(row.id)) as Array<Record<string, unknown>>;

  const showtimeId = Number(row.showtime_id);
  const qrSignature = String(row.qr_signature);

  const detail: ReservationDetail = {
    code: String(row.code),
    status: String(row.status) as ReservationStatus,
    createdAt: String(row.created_at),
    buyerName: String(row.buyer_name),
    buyerEmail: String(row.buyer_email),
    totalCrc: Number(row.total_crc),
    currency: 'CRC',
    paymentProvider: String(row.payment_provider),
    paymentRef: String(row.payment_ref),
    qrSignature,
    qrPayload: buildQrString(String(row.code), showtimeId, qrSignature),
    showtime: {
      id: showtimeId,
      startsAt: String(row.starts_at),
      format: String(row.format) as ShowtimeFormat,
      hallName: String(row.hall_name),
      hallCode: String(row.hall_code),
    },
    movie: {
      title: String(row.movie_title),
      rating: String(row.movie_rating),
      durationMinutes: Number(row.duration_minutes),
      language: String(row.movie_language),
      posterKey: String(row.poster_key),
    },
    seats: seatRows.map((s) => {
      const rl = String(s.row_label);
      const cn = Number(s.col_number);
      return {
        seatId: Number(s.seat_id),
        code: `${rl}-${String(cn).padStart(2, '0')}`,
        rowLabel: rl,
        colNumber: cn,
        seatType: String(s.seat_type) as SeatType,
        ticketType: String(s.ticket_type) as TicketType,
        unitPriceCrc: Number(s.unit_price_crc),
      };
    }),
  };

  if (includeAccessToken) {
    detail.accessToken = String(row.access_token);
  }

  return detail;
}

export async function createReservation(
  db: DatabaseSync,
  paymentProvider: PaymentProvider,
  qrSecret: string,
  input: CreateReservationInput,
  nowProvider: number | (() => number) = Date.now
): Promise<ReservationDetail> {
  const getNowMs = typeof nowProvider === 'function' ? nowProvider : () => nowProvider;
  const nowIso = new Date(getNowMs()).toISOString();
  const normalizedEmail = input.buyerEmail.trim().toLowerCase();
  const normalizedName = input.buyerName.trim();

  // Step 1: Pre-validate holds and compute authoritative CRC total before invoking payment provider
  const snapshot = loadHeldSeatsForCheckout(
    db,
    input.showtimeId,
    input.sessionId,
    input.seats,
    nowIso
  );

  // Step 2: Charge payment outside DB write lock (Phase 2 async gateway compatible)
  const chargeResult = await paymentProvider.charge({
    amountCrc: snapshot.totalCrc,
    currency: CURRENCY,
    buyerName: normalizedName,
    buyerEmail: normalizedEmail,
    simulateFailure: input.simulateFailure,
  });

  if (!chargeResult.ok) {
    throw new ReservationError('PAYMENT_DECLINED', 402, chargeResult.reason);
  }

  // Step 3: Atomically re-verify holds using fresh post-payment timestamp and commit reservation
  const committedCode = withImmediateTransaction(db, () => {
    const commitIso = new Date(getNowMs()).toISOString();
    const verified = loadHeldSeatsForCheckout(
      db,
      input.showtimeId,
      input.sessionId,
      input.seats,
      commitIso
    );

    let code = generateReservationCode();
    while (db.prepare('SELECT 1 FROM reservations WHERE code = ?').get(code)) {
      code = generateReservationCode();
    }
    const accessToken = generateAccessToken();
    const qrSignature = signQrPayload(code, input.showtimeId, qrSecret);

    const resInsert = db
      .prepare(
        `INSERT INTO reservations (
          code, access_token, showtime_id, buyer_name, buyer_email,
          total_crc, currency, payment_provider, payment_ref, qr_signature, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)`
      )
      .run(
        code,
        accessToken,
        input.showtimeId,
        normalizedName,
        normalizedEmail,
        verified.totalCrc,
        CURRENCY,
        paymentProvider.name,
        chargeResult.paymentRef,
        qrSignature,
        commitIso
      );

    const reservationId = Number(resInsert.lastInsertRowid);
    const insertSeat = db.prepare(
      `INSERT INTO reservation_seats (reservation_id, showtime_id, seat_id, ticket_type, unit_price_crc)
       VALUES (?, ?, ?, ?, ?)`
    );
    const deleteHold = db.prepare(
      `DELETE FROM seat_holds WHERE showtime_id = ? AND seat_id = ? AND session_id = ?`
    );

    for (const s of verified.seats) {
      insertSeat.run(reservationId, input.showtimeId, s.seatId, s.ticketType, s.unitPriceCrc);
      deleteHold.run(input.showtimeId, s.seatId, input.sessionId);
    }

    return code;
  });

  const detail = hydrateReservation(db, committedCode, true);
  if (!detail) {
    throw new Error('Failed to load committed reservation');
  }
  return detail;
}

export function getReservationByToken(
  db: DatabaseSync,
  code: string,
  token: string | null | undefined
): ReservationDetail {
  const normalizedCode = code.trim().toUpperCase();
  const row = db
    .prepare('SELECT access_token FROM reservations WHERE code = ?')
    .get(normalizedCode) as { access_token: string } | undefined;

  if (!row) {
    throw new ReservationError('NOT_FOUND', 404, 'No encontramos una entrada con ese código.');
  }

  if (!token || typeof token !== 'string') {
    throw new ReservationError(
      'FORBIDDEN',
      403,
      'Necesitas confirmar tu correo electrónico para ver esta entrada.'
    );
  }

  const expectedBuf = Buffer.from(String(row.access_token), 'utf8');
  const providedBuf = Buffer.from(token.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    throw new ReservationError(
      'FORBIDDEN',
      403,
      'El enlace de acceso no es válido. Confirma tu correo para recuperar la entrada.'
    );
  }

  const detail = hydrateReservation(db, normalizedCode, false);
  if (!detail) {
    throw new ReservationError('NOT_FOUND', 404, 'No encontramos una entrada con ese código.');
  }
  return detail;
}

export function lookupReservation(
  db: DatabaseSync,
  code: string,
  email: string
): { code: string; accessToken: string } {
  const normalizedCode = code.trim().toUpperCase();
  const normalizedEmail = email.trim().toLowerCase();

  const row = db
    .prepare('SELECT code, access_token, buyer_email FROM reservations WHERE code = ?')
    .get(normalizedCode) as { code: string; access_token: string; buyer_email: string } | undefined;

  if (!row || String(row.buyer_email).trim().toLowerCase() !== normalizedEmail) {
    throw new ReservationError(
      'NOT_FOUND',
      404,
      'No encontramos una entrada que coincida con ese código y correo electrónico.'
    );
  }

  return {
    code: String(row.code),
    accessToken: String(row.access_token),
  };
}

export function verifyReservationQr(
  db: DatabaseSync,
  code: string,
  signature: string,
  qrSecret: string
): QrVerifyResponse {
  const normalizedCode = code.trim().toUpperCase();
  const row = db
    .prepare(
      `SELECT
        r.id,
        r.code,
        r.status,
        r.showtime_id,
        st.starts_at,
        h.name AS hall_name,
        m.title AS movie_title
       FROM reservations r
       JOIN showtimes st ON st.id = r.showtime_id
       JOIN halls h ON h.id = st.hall_id
       JOIN movies m ON m.id = st.movie_id
       WHERE r.code = ?`
    )
    .get(normalizedCode) as Record<string, unknown> | undefined;

  if (!row) {
    return {
      valid: false,
      code: normalizedCode,
      reason: 'Reserva no encontrada',
    };
  }

  const showtimeId = Number(row.showtime_id);
  const sigOk = verifyQrSignature(normalizedCode, showtimeId, signature, qrSecret);
  if (!sigOk) {
    return {
      valid: false,
      code: normalizedCode,
      reason: 'Firma QR inválida',
    };
  }

  const seatRows = db
    .prepare(
      `SELECT s.row_label, s.col_number
       FROM reservation_seats rs
       JOIN seats s ON s.id = rs.seat_id
       WHERE rs.reservation_id = ?
       ORDER BY s.grid_y ASC, s.grid_x ASC`
    )
    .all(Number(row.id)) as Array<{ row_label: string; col_number: number }>;

  return {
    valid: String(row.status) === 'confirmed',
    code: normalizedCode,
    status: String(row.status) as ReservationStatus,
    showtimeId,
    startsAt: String(row.starts_at),
    hallName: String(row.hall_name),
    movieTitle: String(row.movie_title),
    seatCodes: seatRows.map((s) => `${s.row_label}-${String(s.col_number).padStart(2, '0')}`),
  };
}
