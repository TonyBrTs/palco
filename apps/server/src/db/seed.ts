import crypto from 'node:crypto';
import {
  CURRENCY,
  calculateSeatPriceCrc,
  type HallLayoutConfig,
  type SeatType,
  type ShowtimeFormat,
} from '@palco/shared';
import { withImmediateTransaction, type DatabaseSync } from './connection.js';

interface SeedMovie {
  slug: string;
  title: string;
  synopsis: string;
  genre: string;
  rating: string;
  durationMinutes: number;
  language: string;
  posterKey: string;
  inkColor: string;
  releaseYear: number;
}

const SEED_MOVIES: SeedMovie[] = [
  {
    slug: 'noche-de-proyeccion',
    title: 'Noche de Proyección',
    synopsis:
      'Un proyeccionista descubre una bobina olvidada de 1978 cuya historia parece anticipar los últimos días de un cine histórico en San José.',
    genre: 'Drama / Misterio',
    rating: 'TP-12',
    durationMinutes: 118,
    language: 'Español',
    posterKey: 'noche-de-proyeccion',
    inkColor: '#2340C8',
    releaseYear: 2026,
  },
  {
    slug: 'horizonte-de-sal',
    title: 'Horizonte de Sal',
    synopsis:
      'Una expedición científica cruza un desierto lunar subterráneo en busca de una señal acústica que lleva décadas repitiéndose.',
    genre: 'Ciencia Ficción',
    rating: 'M-12',
    durationMinutes: 136,
    language: 'Subtitulada',
    posterKey: 'horizonte-de-sal',
    inkColor: '#B3261E',
    releaseYear: 2026,
  },
  {
    slug: 'la-ultima-estacion',
    title: 'La Última Estación',
    synopsis:
      'Durante una tormenta invernal, dos arquitectos desconocidos quedan varados en una terminal ferroviaria y reconstruyen el plano de una ciudad desaparecida.',
    genre: 'Suspenso',
    rating: 'M-15',
    durationMinutes: 112,
    language: 'Subtitulada',
    posterKey: 'la-ultima-estacion',
    inkColor: '#0F6B4F',
    releaseYear: 2025,
  },
  {
    slug: 'ecos-del-pacifico',
    title: 'Ecos del Pacífico',
    synopsis:
      'Una joven bióloga marina y un capitán retirado siguen la ruta nocturna de las ballenas jorobadas frente a la costa sur en una travesía visual en gran formato.',
    genre: 'Aventura / Documental',
    rating: 'TP',
    durationMinutes: 98,
    language: 'Español',
    posterKey: 'ecos-del-pacifico',
    inkColor: '#5B2A86',
    releaseYear: 2026,
  },
  {
    slug: 'mecanica-del-silencio',
    title: 'Mecánica del Silencio',
    synopsis:
      'Un luthier obsesionado con el sonido perfecto acepta restaurar un instrumento centenario que esconde un acertijo mecánico en su interior.',
    genre: 'Drama',
    rating: 'TP-12',
    durationMinutes: 124,
    language: 'Doblada',
    posterKey: 'mecanica-del-silencio',
    inkColor: '#0B5C73',
    releaseYear: 2026,
  },
];

const HALL_1_LAYOUT: HallLayoutConfig = {
  screenWidth: 13.5,
  screenHeight: 5.8,
  screenDistanceZ: -6.2,
  rowSpacing: 1.32,
  seatSpacing: 0.9,
  rowElevationStep: 0.3,
  aisleAfterCols: [6],
  aisleWidth: 1.45,
  curveAngleDeg: 0,
};

const HALL_2_LAYOUT: HallLayoutConfig = {
  screenWidth: 16.8,
  screenHeight: 7.0,
  screenDistanceZ: -6.8,
  rowSpacing: 1.38,
  seatSpacing: 0.92,
  rowElevationStep: 0.35,
  aisleAfterCols: [3, 11],
  aisleWidth: 1.25,
  curveAngleDeg: 20,
};

const BASE_PRICES_CRC: Record<ShowtimeFormat, number> = {
  '2D': 3800,
  '3D': 4500,
  IMAX: 5500,
};

function rowLabel(index: number): string {
  return String.fromCharCode(65 + index);
}

// Costa Rica uses UTC-6 year-round without DST
function buildCostaRicaIso(baseDateMs: number, dayOffset: number, localHour: number, localMinute: number): string {
  const crOffsetMs = -6 * 60 * 60 * 1000;
  const crNow = new Date(baseDateMs + crOffsetMs);
  const utcMidnightOfCrDay = Date.UTC(
    crNow.getUTCFullYear(),
    crNow.getUTCMonth(),
    crNow.getUTCDate() + dayOffset,
    localHour + 6,
    localMinute,
    0,
    0
  );
  return new Date(utcMidnightOfCrDay).toISOString();
}

export interface SeedResult {
  seeded: boolean;
  moviesCount: number;
  hallsCount: number;
  showtimesCount: number;
}

export function seedIfEmpty(db: DatabaseSync, nowMs: number = Date.now()): SeedResult {
  return withImmediateTransaction(db, () => {
    const existing = db.prepare('SELECT COUNT(*) AS cnt FROM movies').get() as { cnt: number };
    if (existing.cnt > 0) {
      const hallsCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM halls').get() as { cnt: number }).cnt;
      const showtimesCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM showtimes').get() as { cnt: number }).cnt;
      return {
        seeded: false,
        moviesCount: existing.cnt,
        hallsCount: hallsCnt,
        showtimesCount: showtimesCnt,
      };
    }
    // 1. Insert Halls
    const insertHall = db.prepare(
      `INSERT INTO halls (code, name, layout_json, rows_count, cols_count) VALUES (?, ?, ?, ?, ?)`
    );
    const hall1Id = Number(
      insertHall.run('SALA-1', 'Sala 1 · Estándar', JSON.stringify(HALL_1_LAYOUT), 8, 12).lastInsertRowid
    );
    const hall2Id = Number(
      insertHall.run('SALA-2', 'Sala 2 · Gran Formato', JSON.stringify(HALL_2_LAYOUT), 9, 14).lastInsertRowid
    );

    // 2. Insert Seats for Sala 1 (8 rows A-H x 12 cols)
    const insertSeat = db.prepare(
      `INSERT INTO seats (hall_id, row_label, col_number, grid_x, grid_y, seat_type, price_multiplier, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    );
    const hallSeats = new Map<number, Array<{ id: number; rowIndex: number; colNumber: number; multiplier: number }>>();
    hallSeats.set(hall1Id, []);
    hallSeats.set(hall2Id, []);

    for (let r = 0; r < 8; r++) {
      const label = rowLabel(r);
      for (let c = 1; c <= 12; c++) {
        let seatType: SeatType = 'standard';
        let multiplier = 1.0;
        if (r === 0 && (c === 1 || c === 2)) {
          seatType = 'accessible';
        } else if (r >= 6) {
          seatType = 'vip';
          multiplier = 1.5;
        }
        const id = Number(
          insertSeat.run(hall1Id, label, c, c - 1, r, seatType, multiplier).lastInsertRowid
        );
        hallSeats.get(hall1Id)!.push({ id, rowIndex: r, colNumber: c, multiplier });
      }
    }

    // Insert Seats for Sala 2 (9 rows A-I x 14 cols)
    for (let r = 0; r < 9; r++) {
      const label = rowLabel(r);
      for (let c = 1; c <= 14; c++) {
        let seatType: SeatType = 'standard';
        let multiplier = 1.0;
        if (r === 0 && (c === 1 || c === 2)) {
          seatType = 'accessible';
        } else if ((r === 6 || r === 7) && c >= 4 && c <= 11) {
          seatType = 'vip';
          multiplier = 1.5;
        }
        const id = Number(
          insertSeat.run(hall2Id, label, c, c - 1, r, seatType, multiplier).lastInsertRowid
        );
        hallSeats.get(hall2Id)!.push({ id, rowIndex: r, colNumber: c, multiplier });
      }
    }

    // 3. Insert Movies
    const insertMovie = db.prepare(
      `INSERT INTO movies (slug, title, synopsis, genre, rating, duration_minutes, language, poster_key, ink_color, release_year)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const movieIds: number[] = [];
    for (const m of SEED_MOVIES) {
      const id = Number(
        insertMovie.run(
          m.slug,
          m.title,
          m.synopsis,
          m.genre,
          m.rating,
          m.durationMinutes,
          m.language,
          m.posterKey,
          m.inkColor,
          m.releaseYear
        ).lastInsertRowid
      );
      movieIds.push(id);
    }

    // 4. Insert Showtimes across today + next 3 days (4 days total)
    const insertShowtime = db.prepare(
      `INSERT INTO showtimes (movie_id, hall_id, starts_at, format, base_price_crc, currency)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    const dailySchedule: Array<{
      movieIdx: number;
      hallId: number;
      format: ShowtimeFormat;
      hour: number;
      minute: number;
    }> = [
      { movieIdx: 0, hallId: hall1Id, format: '2D', hour: 15, minute: 30 },
      { movieIdx: 0, hallId: hall1Id, format: '2D', hour: 20, minute: 15 },
      { movieIdx: 1, hallId: hall2Id, format: 'IMAX', hour: 17, minute: 0 },
      { movieIdx: 1, hallId: hall2Id, format: '3D', hour: 21, minute: 30 },
      { movieIdx: 2, hallId: hall1Id, format: '2D', hour: 18, minute: 0 },
      { movieIdx: 2, hallId: hall1Id, format: '3D', hour: 22, minute: 0 },
      { movieIdx: 3, hallId: hall2Id, format: 'IMAX', hour: 14, minute: 30 },
      { movieIdx: 3, hallId: hall2Id, format: '3D', hour: 19, minute: 15 },
      { movieIdx: 4, hallId: hall1Id, format: '2D', hour: 16, minute: 15 },
      { movieIdx: 4, hallId: hall2Id, format: '2D', hour: 20, minute: 45 },
    ];

    const createdShowtimes: Array<{ id: number; hallId: number; basePriceCrc: number }> = [];
    for (let dayOffset = 0; dayOffset < 4; dayOffset++) {
      for (const slot of dailySchedule) {
        const startsAt = buildCostaRicaIso(nowMs, dayOffset, slot.hour, slot.minute);
        const basePrice = BASE_PRICES_CRC[slot.format];
        const showtimeId = Number(
          insertShowtime.run(
            movieIds[slot.movieIdx],
            slot.hallId,
            startsAt,
            slot.format,
            basePrice,
            CURRENCY
          ).lastInsertRowid
        );
        createdShowtimes.push({ id: showtimeId, hallId: slot.hallId, basePriceCrc: basePrice });
      }
    }

    // 5. Seed realistic occupied sample seats (8-18 seats per showtime)
    const insertRes = db.prepare(
      `INSERT INTO reservations (code, access_token, showtime_id, buyer_name, buyer_email, total_crc, currency, payment_provider, payment_ref, qr_signature, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'seed', ?, ?, 'confirmed', ?)`
    );
    const insertResSeat = db.prepare(
      `INSERT INTO reservation_seats (reservation_id, showtime_id, seat_id, ticket_type, unit_price_crc)
       VALUES (?, ?, ?, 'general', ?)`
    );

    const createdIso = new Date(nowMs - 60 * 60 * 1000).toISOString();
    createdShowtimes.forEach((st, idx) => {
      const seats = hallSeats.get(st.hallId)!;
      // Pick 10 to 16 realistic middle/prime seats deterministically
      const targetCount = 10 + (idx % 7); // 10..16 (strictly inside 8..18)
      const preferred = seats.filter((s) => s.rowIndex >= 2 && s.rowIndex <= 6 && s.colNumber >= 3 && s.colNumber <= 10);
      const chosen: typeof seats = [];
      const stride = 7; // Prime stride; with linear probe fallback guarantees termination
      let cursor = idx % preferred.length;
      for (let attempts = 0; attempts < preferred.length * 2 && chosen.length < targetCount; attempts++) {
        const candidate = preferred[cursor % preferred.length];
        if (!chosen.some((c) => c.id === candidate.id)) {
          chosen.push(candidate);
          cursor += stride;
        } else {
          cursor += 1;
        }
      }

      const totalCrc = chosen.reduce(
        (sum, s) => sum + calculateSeatPriceCrc(st.basePriceCrc, s.multiplier, 'general'),
        0
      );
      const uniqueCode = `PLC-S${String(idx + 10000).slice(-5).replace(/0/g, 'W').replace(/1/g, 'X')}`;
      const token = crypto.randomBytes(32).toString('hex');
      // Deterministic sample signature (seed reservations are sample occupancy only, not issued tickets)
      const sig = crypto.createHash('sha256').update(`seed:${uniqueCode}:${st.id}`).digest('hex').slice(0, 32);

      const resId = Number(
        insertRes.run(
          uniqueCode,
          token,
          st.id,
          'Reserva de muestra',
          'muestra@palco.local',
          totalCrc,
          CURRENCY,
          `seed-${st.id}-${uniqueCode}`,
          sig,
          createdIso
        ).lastInsertRowid
      );

      for (const s of chosen) {
        const unitPrice = calculateSeatPriceCrc(st.basePriceCrc, s.multiplier, 'general');
        insertResSeat.run(resId, st.id, s.id, unitPrice);
      }
    });

    return {
      seeded: true,
      moviesCount: movieIds.length,
      hallsCount: 2,
      showtimesCount: createdShowtimes.length,
    };
  });
}
