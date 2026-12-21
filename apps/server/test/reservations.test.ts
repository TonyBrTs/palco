import { describe, expect, it } from 'vitest';
import { HOLD_TTL_SECONDS, calculateSeatPriceCrc } from '@palco/shared';
import { openDatabase } from '../src/db/connection.js';
import { initializeSchema } from '../src/db/schema.js';
import { seedIfEmpty } from '../src/db/seed.js';
import { acquireSeatHold, getShowtimeSeats } from '../src/services/holds.js';
import { getMovieBySlug, listMovies } from '../src/services/catalog.js';
import { SimulatedPaymentProvider } from '../src/services/payment.js';
import {
  ReservationError,
  createReservation,
  getReservationByToken,
  lookupReservation,
  verifyReservationQr,
} from '../src/services/reservations.js';

const TEST_SECRET = 'test-palco-qr-secret-key';

function setup() {
  const db = openDatabase(':memory:');
  initializeSchema(db);
  const baseNow = Date.parse('2026-12-20T18:00:00.000Z');
  seedIfEmpty(db, baseNow);
  const payment = new SimulatedPaymentProvider();
  return { db, baseNow, payment };
}

describe('catalog, simulated payment, reservations & HMAC QR', () => {
  it('lists movies with live available seat counts and filters by format', () => {
    const { db, baseNow } = setup();
    const all = listMovies(db, {}, baseNow);
    expect(all).toHaveLength(5);

    const imaxOnly = listMovies(db, { format: 'IMAX' }, baseNow);
    expect(imaxOnly.length).toBeGreaterThan(0);
    for (const m of imaxOnly) {
      for (const st of m.showtimes) {
        expect(st.format).toBe('IMAX');
      }
    }

    const firstMovie = getMovieBySlug(db, all[0].slug, baseNow)!;
    const targetShowtime = firstMovie.showtimes[0];
    const beforeAvail = targetShowtime.availableSeats;

    const seatsState = getShowtimeSeats(db, targetShowtime.id, null, baseNow);
    const freeSeat = seatsState.seats.find((s) => s.status === 'available')!;
    acquireSeatHold(db, {
      showtimeId: targetShowtime.id,
      seatId: freeSeat.id,
      sessionId: '11111111-1111-4111-8111-111111111111',
      nowMs: baseNow,
    });

    const afterMovie = getMovieBySlug(db, all[0].slug, baseNow)!;
    const updatedShowtime = afterMovie.showtimes.find((s) => s.id === targetShowtime.id)!;
    expect(updatedShowtime.availableSeats).toBe(beforeAvail - 1);
    db.close();
  });

  it('recalculates CRC totals server-side, converts holds to sold seats, and produces valid HMAC QR', async () => {
    const { db, baseNow, payment } = setup();
    const showtime = db.prepare('SELECT id, base_price_crc FROM showtimes ORDER BY id LIMIT 1').get() as {
      id: number;
      base_price_crc: number;
    };
    const state = getShowtimeSeats(db, showtime.id, null, baseNow);
    const stdSeat = state.seats.find((s) => s.status === 'available' && s.seatType === 'standard')!;
    const vipSeat = state.seats.find((s) => s.status === 'available' && s.seatType === 'vip')!;
    const sessionId = '11111111-1111-4111-8111-111111111111';

    acquireSeatHold(db, { showtimeId: showtime.id, seatId: stdSeat.id, sessionId, nowMs: baseNow });
    acquireSeatHold(db, { showtimeId: showtime.id, seatId: vipSeat.id, sessionId, nowMs: baseNow + 1000 });

    const reservation = await createReservation(
      db,
      payment,
      TEST_SECRET,
      {
        showtimeId: showtime.id,
        sessionId,
        buyerName: 'María Rojas',
        buyerEmail: 'Maria.Rojas@Example.com',
        seats: [
          { seatId: stdSeat.id, ticketType: 'reduced' },
          { seatId: vipSeat.id, ticketType: 'general' },
        ],
        simulateFailure: false,
      },
      baseNow + 2000
    );

    const expectedTotal =
      calculateSeatPriceCrc(showtime.base_price_crc, stdSeat.priceMultiplier, 'reduced') +
      calculateSeatPriceCrc(showtime.base_price_crc, vipSeat.priceMultiplier, 'general');

    expect(reservation.code).toMatch(/^PLC-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    expect(reservation.accessToken).toBeTruthy();
    expect(reservation.totalCrc).toBe(expectedTotal);
    expect(reservation.currency).toBe('CRC');
    expect(reservation.seats).toHaveLength(2);

    const remainingHolds = db
      .prepare('SELECT COUNT(*) AS cnt FROM seat_holds WHERE showtime_id = ? AND session_id = ?')
      .get(showtime.id, sessionId) as { cnt: number };
    expect(remainingHolds.cnt).toBe(0);

    // Token-gated access
    expect(() => getReservationByToken(db, reservation.code, null)).toThrow(ReservationError);
    expect(() => getReservationByToken(db, reservation.code, 'wrong-token')).toThrow(ReservationError);
    const fetched = getReservationByToken(db, reservation.code, reservation.accessToken!);
    expect(fetched.buyerEmail).toBe('maria.rojas@example.com');

    // Case-insensitive + trimmed lookup
    const unlocked = lookupReservation(db, reservation.code.toLowerCase(), '  MARIA.ROJAS@EXAMPLE.COM ');
    expect(unlocked.accessToken).toBe(reservation.accessToken);
    expect(() => lookupReservation(db, reservation.code, 'otro@example.com')).toThrow(ReservationError);

    // QR verify valid vs 1-char tampered, and omits buyerEmail
    const validQr = verifyReservationQr(db, reservation.code, reservation.qrSignature, TEST_SECRET);
    expect(validQr.valid).toBe(true);
    expect(validQr.seatCodes).toEqual(expect.arrayContaining([stdSeat.code, vipSeat.code]));
    expect('buyerEmail' in validQr).toBe(false);

    const tamperedSig =
      (reservation.qrSignature[0] === 'a' ? 'b' : 'a') + reservation.qrSignature.slice(1);
    const invalidQr = verifyReservationQr(db, reservation.code, tamperedSig, TEST_SECRET);
    expect(invalidQr.valid).toBe(false);
    db.close();
  });

  it('rejects checkout after TTL expiry with 409 HOLD_EXPIRED and creates zero rows', async () => {
    const { db, baseNow, payment } = setup();
    const showtime = db.prepare('SELECT id FROM showtimes ORDER BY id LIMIT 1').get() as { id: number };
    const state = getShowtimeSeats(db, showtime.id, null, baseNow);
    const seat = state.seats.find((s) => s.status === 'available')!;
    const sessionId = '11111111-1111-4111-8111-111111111111';

    acquireSeatHold(db, { showtimeId: showtime.id, seatId: seat.id, sessionId, nowMs: baseNow });

    const beforeCount = (db.prepare('SELECT COUNT(*) AS cnt FROM reservations').get() as { cnt: number }).cnt;
    const afterExpiry = baseNow + (HOLD_TTL_SECONDS + 5) * 1000;

    try {
      await createReservation(
        db,
        payment,
        TEST_SECRET,
        {
          showtimeId: showtime.id,
          sessionId,
          buyerName: 'Carlos Méndez',
          buyerEmail: 'carlos@example.com',
          seats: [{ seatId: seat.id, ticketType: 'general' }],
          simulateFailure: false,
        },
        afterExpiry
      );
      expect.fail('Expected HOLD_EXPIRED');
    } catch (err) {
      expect(err).toBeInstanceOf(ReservationError);
      expect((err as ReservationError).code).toBe('HOLD_EXPIRED');
      expect((err as ReservationError).httpStatus).toBe(409);
    }

    const afterCount = (db.prepare('SELECT COUNT(*) AS cnt FROM reservations').get() as { cnt: number }).cnt;
    expect(afterCount).toBe(beforeCount);
    db.close();
  });

  it('preserves active holds when simulated payment fails so buyer can retry', async () => {
    const { db, baseNow, payment } = setup();
    const showtime = db.prepare('SELECT id FROM showtimes ORDER BY id LIMIT 1').get() as { id: number };
    const state = getShowtimeSeats(db, showtime.id, null, baseNow);
    const seat = state.seats.find((s) => s.status === 'available')!;
    const sessionId = '11111111-1111-4111-8111-111111111111';

    acquireSeatHold(db, { showtimeId: showtime.id, seatId: seat.id, sessionId, nowMs: baseNow });

    try {
      await createReservation(
        db,
        payment,
        TEST_SECRET,
        {
          showtimeId: showtime.id,
          sessionId,
          buyerName: 'Luis Vargas',
          buyerEmail: 'luis@example.com',
          seats: [{ seatId: seat.id, ticketType: 'general' }],
          simulateFailure: true,
        },
        baseNow + 2000
      );
      expect.fail('Expected PAYMENT_DECLINED');
    } catch (err) {
      expect(err).toBeInstanceOf(ReservationError);
      expect((err as ReservationError).code).toBe('PAYMENT_DECLINED');
      expect((err as ReservationError).httpStatus).toBe(402);
    }

    // Hold still intact -> retry succeeds
    const retry = await createReservation(
      db,
      payment,
      TEST_SECRET,
      {
        showtimeId: showtime.id,
        sessionId,
        buyerName: 'Luis Vargas',
        buyerEmail: 'luis@example.com',
        seats: [{ seatId: seat.id, ticketType: 'general' }],
        simulateFailure: false,
      },
      baseNow + 5000
    );
    expect(retry.status).toBe('confirmed');
    db.close();
  });

  it('detects hold expiry occurring during an async payment charge using fresh post-payment time', async () => {
    const { db, baseNow } = setup();
    const showtime = db.prepare('SELECT id FROM showtimes ORDER BY id LIMIT 1').get() as { id: number };
    const state = getShowtimeSeats(db, showtime.id, null, baseNow);
    const seat = state.seats.find((s) => s.status === 'available')!;
    const sessionId = '11111111-1111-4111-8111-111111111111';

    acquireSeatHold(db, { showtimeId: showtime.id, seatId: seat.id, sessionId, nowMs: baseNow });

    let clockMs = baseNow + (HOLD_TTL_SECONDS - 1) * 1000; // 1s left before payment
    const slowPayment = {
      name: 'slow-sim',
      async charge() {
        clockMs += 5_000; // payment took 5s -> hold expired mid-flight
        return { ok: true as const, paymentRef: 'SLOW-1' };
      },
    };

    try {
      await createReservation(
        db,
        slowPayment,
        TEST_SECRET,
        {
          showtimeId: showtime.id,
          sessionId,
          buyerName: 'Elena Mora',
          buyerEmail: 'elena@example.com',
          seats: [{ seatId: seat.id, ticketType: 'general' }],
          simulateFailure: false,
        },
        () => clockMs
      );
      expect.fail('Expected HOLD_EXPIRED after slow payment');
    } catch (err) {
      expect(err).toBeInstanceOf(ReservationError);
      expect((err as ReservationError).code).toBe('HOLD_EXPIRED');
      expect((err as ReservationError).httpStatus).toBe(409);
    }
    db.close();
  });

  it('excludes already-started showtimes from listMovies', () => {
    const { db } = setup();
    const lastShowtime = db
      .prepare('SELECT MAX(starts_at) AS max_start FROM showtimes')
      .get() as { max_start: string };
    const farFuture = Date.parse(lastShowtime.max_start) + 60_000;
    const movies = listMovies(db, {}, farFuture);
    for (const m of movies) {
      expect(m.showtimes).toHaveLength(0);
    }
    db.close();
  });
});
