import { describe, expect, it } from 'vitest';
import { openDatabase, withImmediateTransaction } from '../src/db/connection.js';
import { initializeSchema } from '../src/db/schema.js';
import { seedIfEmpty } from '../src/db/seed.js';

describe('database schema and idempotent seed', () => {
  it('seeds 2 distinct halls, 5 movies, future CRC showtimes, and sample occupied seats idempotently', () => {
    const db = openDatabase(':memory:');
    initializeSchema(db);

    const fixedNow = Date.parse('2026-12-20T18:00:00.000Z');
    const first = seedIfEmpty(db, fixedNow);
    expect(first.seeded).toBe(true);
    expect(first.hallsCount).toBe(2);
    expect(first.moviesCount).toBe(5);
    expect(first.showtimesCount).toBeGreaterThanOrEqual(20);

    const second = seedIfEmpty(db, fixedNow);
    expect(second.seeded).toBe(false);

    const halls = db
      .prepare('SELECT code, layout_json, rows_count, cols_count FROM halls ORDER BY code')
      .all() as Array<Record<string, unknown>>;
    expect(halls).toHaveLength(2);
    const layout1 = JSON.parse(String(halls[0].layout_json));
    const layout2 = JSON.parse(String(halls[1].layout_json));
    expect(layout1.curveAngleDeg).toBe(0);
    expect(layout2.curveAngleDeg).toBeGreaterThan(0);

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
