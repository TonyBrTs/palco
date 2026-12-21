import type { DatabaseSync } from './connection.js';

export function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS movies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      synopsis TEXT NOT NULL,
      genre TEXT NOT NULL,
      rating TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      language TEXT NOT NULL,
      poster_key TEXT NOT NULL,
      release_year INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS halls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      layout_json TEXT NOT NULL,
      rows_count INTEGER NOT NULL,
      cols_count INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hall_id INTEGER NOT NULL REFERENCES halls(id) ON DELETE CASCADE,
      row_label TEXT NOT NULL,
      col_number INTEGER NOT NULL,
      grid_x INTEGER NOT NULL,
      grid_y INTEGER NOT NULL,
      seat_type TEXT NOT NULL CHECK (seat_type IN ('standard', 'vip', 'accessible')),
      price_multiplier REAL NOT NULL DEFAULT 1.0,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(hall_id, row_label, col_number)
    );

    CREATE TABLE IF NOT EXISTS showtimes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
      hall_id INTEGER NOT NULL REFERENCES halls(id) ON DELETE CASCADE,
      starts_at TEXT NOT NULL,
      format TEXT NOT NULL CHECK (format IN ('2D', '3D', 'IMAX')),
      base_price_crc INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CRC' CHECK (currency = 'CRC')
    );

    CREATE TABLE IF NOT EXISTS seat_holds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      showtime_id INTEGER NOT NULL REFERENCES showtimes(id) ON DELETE CASCADE,
      seat_id INTEGER NOT NULL REFERENCES seats(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      UNIQUE(showtime_id, seat_id)
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      access_token TEXT NOT NULL UNIQUE,
      showtime_id INTEGER NOT NULL REFERENCES showtimes(id) ON DELETE CASCADE,
      buyer_name TEXT NOT NULL,
      buyer_email TEXT NOT NULL,
      total_crc INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CRC' CHECK (currency = 'CRC'),
      payment_provider TEXT NOT NULL,
      payment_ref TEXT NOT NULL,
      qr_signature TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservation_seats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reservation_id INTEGER NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
      showtime_id INTEGER NOT NULL REFERENCES showtimes(id) ON DELETE CASCADE,
      seat_id INTEGER NOT NULL REFERENCES seats(id) ON DELETE CASCADE,
      ticket_type TEXT NOT NULL CHECK (ticket_type IN ('general', 'reduced')),
      unit_price_crc INTEGER NOT NULL,
      UNIQUE(showtime_id, seat_id)
    );

    CREATE INDEX IF NOT EXISTS idx_seats_hall ON seats(hall_id);
    CREATE INDEX IF NOT EXISTS idx_showtimes_movie ON showtimes(movie_id);
    CREATE INDEX IF NOT EXISTS idx_showtimes_starts ON showtimes(starts_at);
    CREATE INDEX IF NOT EXISTS idx_seat_holds_showtime_exp ON seat_holds(showtime_id, expires_at);
    CREATE INDEX IF NOT EXISTS idx_seat_holds_session ON seat_holds(showtime_id, session_id);
    CREATE INDEX IF NOT EXISTS idx_reservation_seats_showtime ON reservation_seats(showtime_id);
  `);
}
