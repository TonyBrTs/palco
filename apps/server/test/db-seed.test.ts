import { describe, expect, it } from 'vitest';
import { openDatabase, withImmediateTransaction } from '../src/db/connection.js';
import { initializeSchema } from '../src/db/schema.js';
import { seedIfEmpty } from '../src/db/seed.js';

describe('database schema and idempotent seed', () => {
  it('seeds 3 distinct halls, 5 movies, future CRC showtimes, and sample occupied seats idempotently', () => {
    const db = openDatabase(':memory:');
    initializeSchema(db);

    const fixedNow = Date.parse('2026-12-20T18:00:00.000Z');
    const first = seedIfEmpty(db, fixedNow);
    expect(first.seeded).toBe(true);
    expect(first.hallsCount).toBe(3);
    expect(first.moviesCount).toBe(5);
    expect(first.showtimesCount).toBeGreaterThanOrEqual(40);

    const second = seedIfEmpty(db, fixedNow);
    expect(second.seeded).toBe(false);

    const halls = db
      .prepare('SELECT id, code, layout_json, rows_count, cols_count FROM halls ORDER BY code')
      .all() as Array<Record<string, unknown>>;
    expect(halls).toHaveLength(3);
    const layout1 = JSON.parse(String(halls[0].layout_json));
    const layout2 = JSON.parse(String(halls[1].layout_json));
    const layout3 = JSON.parse(String(halls[2].layout_json));
    expect(layout1.curveAngleDeg).toBe(0);
    expect(layout2.curveAngleDeg).toBeGreaterThan(0);
    expect(halls[2].rows_count).toBe(13);
    expect(halls[2].cols_count).toBe(21);
    expect(layout3.crossAisleAfterRows).toEqual([1]);
    expect(layout3.companionSeatCodes).toEqual(['C-18']);

    const sala3SeatCount = (
      db.prepare('SELECT COUNT(*) AS cnt FROM seats WHERE hall_id = ?').get(Number(halls[2].id)) as {
        cnt: number;
      }
    ).cnt;
    expect(sala3SeatCount).toBe(245);

    const currencies = db.prepare('SELECT DISTINCT currency FROM showtimes').all() as Array<{
      currency: string;
    }>;
    expect(currencies).toEqual([{ currency: 'CRC' }]);

    const bookedCounts = db
      .prepare('SELECT showtime_id, COUNT(*) AS cnt FROM reservation_seats GROUP BY showtime_id')
      .all() as Array<{ showtime_id: number; cnt: number }>;
    expect(bookedCounts.length).toBeGreaterThan(0);
    for (const row of bookedCounts) {
      expect(row.cnt).toBeGreaterThanOrEqual(8);
      expect(row.cnt).toBeLessThanOrEqual(18);
    }
    db.close();
  });

  it('rolls back failed immediate transactions cleanly', () => {
    const db = openDatabase(':memory:');
    initializeSchema(db);
    expect(() =>
      withImmediateTransaction(db, () => {
        db.prepare(
          `INSERT INTO halls (code, name, layout_json, rows_count, cols_count) VALUES ('T1','Test','{}',1,1)`
        ).run();
        throw new Error('boom');
      })
    ).toThrow('boom');
    const count = db.prepare('SELECT COUNT(*) AS cnt FROM halls').get() as { cnt: number };
    expect(count.cnt).toBe(0);
    db.close();
  });
});
