import { describe, expect, it } from 'vitest';
import { HOLD_TTL_SECONDS, MAX_SEATS_PER_ORDER } from '@palco/shared';
import { openDatabase } from '../src/db/connection.js';
import { initializeSchema } from '../src/db/schema.js';
import { seedIfEmpty } from '../src/db/seed.js';
import {
  HoldError,
  acquireSeatHold,
  getShowtimeSeats,
  purgeExpiredHolds,
  releaseSeatHold,
  releaseSessionHolds,
} from '../src/services/holds.js';

function createSeededDb() {
  const db = openDatabase(':memory:');
  initializeSchema(db);
  const baseNow = Date.parse('2026-12-20T18:00:00.000Z');
  seedIfEmpty(db, baseNow);
  const showtime = db.prepare('SELECT id FROM showtimes ORDER BY id LIMIT 1').get() as { id: number };
  return { db, showtimeId: showtime.id, baseNow };
}

describe('atomic seat hold service', () => {
  it('allows only one session to hold a seat and rejects concurrent contender with 409', () => {
    const { db, showtimeId, baseNow } = createSeededDb();
    const state = getShowtimeSeats(db, showtimeId, null, baseNow);
    const available = state.seats.find((s) => s.status === 'available')!;

    const sessionA = '11111111-1111-4111-8111-111111111111';
    const sessionB = '22222222-2222-4222-8222-222222222222';

    const holdA = acquireSeatHold(db, { showtimeId, seatId: available.id, sessionId: sessionA, nowMs: baseNow });
    expect(holdA.seatId).toBe(available.id);
    expect(holdA.heldSeatIds).toEqual([available.id]);

    expect(() =>
      acquireSeatHold(db, { showtimeId, seatId: available.id, sessionId: sessionB, nowMs: baseNow + 10 })
    ).toThrow(HoldError);

    try {
      acquireSeatHold(db, { showtimeId, seatId: available.id, sessionId: sessionB, nowMs: baseNow + 10 });
    } catch (err) {
      expect(err).toBeInstanceOf(HoldError);
      expect((err as HoldError).code).toBe('SEAT_UNAVAILABLE');
      expect((err as HoldError).httpStatus).toBe(409);
    }

    const rowCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM seat_holds WHERE showtime_id = ? AND seat_id = ?')
      .get(showtimeId, available.id) as { cnt: number };
    expect(rowCount.cnt).toBe(1);
    db.close();
  });

  it('keeps fixed expiresAt from the first held seat when adding more seats (no timer reset)', () => {
    const { db, showtimeId, baseNow } = createSeededDb();
    const state = getShowtimeSeats(db, showtimeId, null, baseNow);
    const available = state.seats.filter((s) => s.status === 'available');
    const sessionA = '11111111-1111-4111-8111-111111111111';

    const first = acquireSeatHold(db, { showtimeId, seatId: available[0].id, sessionId: sessionA, nowMs: baseNow });
    const expectedExpiry = new Date(baseNow + HOLD_TTL_SECONDS * 1000).toISOString();
    expect(first.expiresAt).toBe(expectedExpiry);

    const second = acquireSeatHold(db, {
      showtimeId,
      seatId: available[1].id,
      sessionId: sessionA,
      nowMs: baseNow + 120_000,
    });
    expect(second.expiresAt).toBe(expectedExpiry);
    expect(second.heldSeatIds).toHaveLength(2);
    db.close();
  });

  it('enforces MAX_SEATS_PER_ORDER limit (8 seats)', () => {
    const { db, showtimeId, baseNow } = createSeededDb();
    const state = getShowtimeSeats(db, showtimeId, null, baseNow);
    const available = state.seats.filter((s) => s.status === 'available');
    const sessionA = '11111111-1111-4111-8111-111111111111';

    for (let i = 0; i < MAX_SEATS_PER_ORDER; i++) {
      acquireSeatHold(db, { showtimeId, seatId: available[i].id, sessionId: sessionA, nowMs: baseNow });
    }

    try {
      acquireSeatHold(db, {
        showtimeId,
        seatId: available[MAX_SEATS_PER_ORDER].id,
        sessionId: sessionA,
        nowMs: baseNow + 500,
      });
      expect.fail('Expected MAX_SEATS_EXCEEDED error');
    } catch (err) {
      expect(err).toBeInstanceOf(HoldError);
      expect((err as HoldError).code).toBe('MAX_SEATS_EXCEEDED');
      expect((err as HoldError).httpStatus).toBe(400);
    }
    db.close();
  });

  it('treats expired holds as available immediately on read and write even before sweeper runs', () => {
    const { db, showtimeId, baseNow } = createSeededDb();
    const state = getShowtimeSeats(db, showtimeId, null, baseNow);
    const targetSeat = state.seats.find((s) => s.status === 'available')!;
    const sessionA = '11111111-1111-4111-8111-111111111111';
    const sessionB = '22222222-2222-4222-8222-222222222222';

    acquireSeatHold(db, { showtimeId, seatId: targetSeat.id, sessionId: sessionA, nowMs: baseNow });

    const afterExpiry = baseNow + (HOLD_TTL_SECONDS + 1) * 1000;
    const viewForB = getShowtimeSeats(db, showtimeId, sessionB, afterExpiry);
    const seatView = viewForB.seats.find((s) => s.id === targetSeat.id)!;
    expect(seatView.status).toBe('available');

    const holdB = acquireSeatHold(db, {
      showtimeId,
      seatId: targetSeat.id,
      sessionId: sessionB,
      nowMs: afterExpiry,
    });
    expect(holdB.seatId).toBe(targetSeat.id);
    db.close();
  });

  it('prevents one session from releasing another sessions hold and purges expired holds cleanly', () => {
    const { db, showtimeId, baseNow } = createSeededDb();
    const state = getShowtimeSeats(db, showtimeId, null, baseNow);
    const available = state.seats.filter((s) => s.status === 'available');
    const sessionA = '11111111-1111-4111-8111-111111111111';
    const sessionB = '22222222-2222-4222-8222-222222222222';

    acquireSeatHold(db, { showtimeId, seatId: available[0].id, sessionId: sessionA, nowMs: baseNow });
    acquireSeatHold(db, { showtimeId, seatId: available[1].id, sessionId: sessionA, nowMs: baseNow });

    const stolen = releaseSeatHold(db, { showtimeId, seatId: available[0].id, sessionId: sessionB });
    expect(stolen.released).toBe(false);

    const own = releaseSeatHold(db, { showtimeId, seatId: available[0].id, sessionId: sessionA });
    expect(own.released).toBe(true);

    const purged = purgeExpiredHolds(db, baseNow + (HOLD_TTL_SECONDS + 5) * 1000);
    expect(purged).toEqual([{ showtimeId, seatId: available[1].id }]);

    acquireSeatHold(db, { showtimeId, seatId: available[2].id, sessionId: sessionB, nowMs: baseNow + 500_000 });
    acquireSeatHold(db, { showtimeId, seatId: available[3].id, sessionId: sessionB, nowMs: baseNow + 500_000 });
    const releasedAll = releaseSessionHolds(db, { showtimeId, sessionId: sessionB });
    expect(releasedAll.releasedSeatIds.sort((a, b) => a - b)).toEqual(
      [available[2].id, available[3].id].sort((a, b) => a - b)
    );
    db.close();
  });

  it('returns sibling expired seat IDs purged during acquireSeatHold so WS can broadcast them', () => {
    const { db, showtimeId, baseNow } = createSeededDb();
    const state = getShowtimeSeats(db, showtimeId, null, baseNow);
    const available = state.seats.filter((s) => s.status === 'available');
    const sessionA = '11111111-1111-4111-8111-111111111111';
    const sessionB = '22222222-2222-4222-8222-222222222222';

    acquireSeatHold(db, { showtimeId, seatId: available[0].id, sessionId: sessionA, nowMs: baseNow });
    acquireSeatHold(db, { showtimeId, seatId: available[1].id, sessionId: sessionA, nowMs: baseNow });

    const afterExpiry = baseNow + (HOLD_TTL_SECONDS + 2) * 1000;
    const holdB = acquireSeatHold(db, {
      showtimeId,
      seatId: available[0].id,
      sessionId: sessionB,
      nowMs: afterExpiry,
    });

    expect(holdB.purgedSeatIds).toEqual([available[1].id]);
    db.close();
  });

  it('rejects holding seats for a showtime that has already started', () => {
    const { db, showtimeId, baseNow } = createSeededDb();
    const showtime = db.prepare('SELECT starts_at FROM showtimes WHERE id = ?').get(showtimeId) as {
      starts_at: string;
    };
    const state = getShowtimeSeats(db, showtimeId, null, baseNow);
    const freeSeat = state.seats.find((s) => s.status === 'available')!;
    const afterStart = Date.parse(showtime.starts_at) + 60_000;

    try {
      acquireSeatHold(db, {
        showtimeId,
        seatId: freeSeat.id,
        sessionId: '11111111-1111-4111-8111-111111111111',
        nowMs: afterStart,
      });
      expect.fail('Expected SHOWTIME_STARTED error');
    } catch (err) {
      expect(err).toBeInstanceOf(HoldError);
      expect((err as HoldError).httpStatus).toBe(409);
    }
    db.close();
  });
});
