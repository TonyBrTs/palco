import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import {
  AcquireHoldSchema,
  CreateReservationSchema,
  LookupReservationSchema,
  SessionIdSchema,
} from '@palco/shared';
import { openDatabase, type DatabaseSync } from './db/connection.js';
import { initializeSchema } from './db/schema.js';
import { seedIfEmpty } from './db/seed.js';
import { getMovieBySlug, listMovies } from './services/catalog.js';
import {
  HoldError,
  acquireSeatHold,
  getShowtimeSeats,
  purgeExpiredHolds,
  releaseSeatHold,
  releaseSessionHolds,
} from './services/holds.js';
import { SimulatedPaymentProvider, type PaymentProvider } from './services/payment.js';
import {
  ReservationError,
  createReservation,
  getReservationByToken,
  lookupReservation,
  verifyReservationQr,
} from './services/reservations.js';
import { ShowtimeWsHub } from './ws/hub.js';

export interface BuildServerOptions {
  dbPath?: string;
  qrSecret?: string;
  cleanupIntervalMs?: number;
  paymentProvider?: PaymentProvider;
  logger?: boolean;
}

export interface BuiltServer {
  app: FastifyInstance;
  db: DatabaseSync;
  hub: ShowtimeWsHub;
  closeAll: () => Promise<void>;
}

function parsePositiveInt(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function buildServer(options: BuildServerOptions = {}): Promise<BuiltServer> {
  const dbPath = options.dbPath ?? ':memory:';
  const envSecret = process.env.PALCO_QR_SECRET?.trim();
  if (!options.qrSecret && !envSecret && process.env.NODE_ENV === 'production') {
    throw new Error('PALCO_QR_SECRET es obligatorio en producción.');
  }
  const qrSecret = options.qrSecret ?? envSecret ?? 'palco-local-dev-qr-secret-change-in-prod';
  if (!options.qrSecret && !envSecret && options.logger) {
    console.warn('[Palco] Usando clave QR de desarrollo local; configura PALCO_QR_SECRET en producción.');
  }
  const cleanupIntervalMs = options.cleanupIntervalMs ?? 5000;
  const paymentProvider = options.paymentProvider ?? new SimulatedPaymentProvider();

  const db = openDatabase(dbPath);
  initializeSchema(db);
  seedIfEmpty(db);

  const app = Fastify({ logger: options.logger ?? false });
  const allowedOrigins = (process.env.PALCO_CORS_ORIGINS ?? 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        cb(null, false);
      }
    },
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  });

  const hub = new ShowtimeWsHub();
  hub.attach(app.server);

  // Error handler for domain & validation errors
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HoldError || error instanceof ReservationError) {
      return reply.status(error.httpStatus).send({
        error: { code: error.code, message: error.message },
      });
    }
    app.log.error(error);
    return reply.status(500).send({
      error: { code: 'INTERNAL_ERROR', message: 'Ocurrió un error interno en el servidor.' },
    });
  });

  // Health
  app.get('/api/health', async () => ({
    ok: true,
    serverTime: new Date().toISOString(),
  }));

  // Movies catalog
  app.get<{ Querystring: { date?: string; format?: string } }>('/api/movies', async (request) => {
    const movies = listMovies(db, {
      date: request.query.date?.trim() || undefined,
      format: request.query.format?.trim() || undefined,
    });
    return {
      serverTime: new Date().toISOString(),
      movies,
    };
  });

  app.get<{ Params: { slug: string } }>('/api/movies/:slug', async (request, reply) => {
    const movie = getMovieBySlug(db, request.params.slug);
    if (!movie) {
      return reply.status(404).send({
        error: { code: 'MOVIE_NOT_FOUND', message: 'La película solicitada no existe.' },
      });
    }
    return { serverTime: new Date().toISOString(), movie };
  });

  // Showtime seat map
  app.get<{ Params: { id: string } }>('/api/showtimes/:id/seats', async (request, reply) => {
    const showtimeId = parsePositiveInt(request.params.id);
    if (!showtimeId) {
      return reply.status(400).send({
        error: { code: 'INVALID_ID', message: 'Identificador de función inválido.' },
      });
    }
    const rawSession = request.headers['x-session-id'];
    const sessionStr = Array.isArray(rawSession) ? rawSession[0] : rawSession;
    const parsedSession = sessionStr ? SessionIdSchema.safeParse(sessionStr) : null;
    const sessionId = parsedSession?.success ? parsedSession.data : null;

    return getShowtimeSeats(db, showtimeId, sessionId);
  });

  // Acquire seat hold
  app.post<{ Params: { id: string } }>('/api/showtimes/:id/holds', async (request, reply) => {
    const showtimeId = parsePositiveInt(request.params.id);
    if (!showtimeId) {
      return reply.status(400).send({
        error: { code: 'INVALID_ID', message: 'Identificador de función inválido.' },
      });
    }

    const parsed = AcquireHoldSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Datos inválidos.',
        },
      });
    }

    const result = acquireSeatHold(db, {
      showtimeId,
      seatId: parsed.data.seatId,
      sessionId: parsed.data.sessionId,
    });

    const changes: Array<{ seatId: number; status: 'available' | 'held'; expiresAt?: string }> = [
      ...result.purgedSeatIds.map((expiredSeatId) => ({
        seatId: expiredSeatId,
        status: 'available' as const,
      })),
      {
        seatId: result.seatId,
        status: 'held' as const,
        expiresAt: result.expiresAt,
      },
    ];
    hub.broadcastSeatsUpdated(showtimeId, changes);

    return {
      seatId: result.seatId,
      seatCode: result.seatCode,
      expiresAt: result.expiresAt,
      heldSeatIds: result.heldSeatIds,
      serverTime: new Date().toISOString(),
    };
  });

  // Release single seat hold
  app.delete<{
    Params: { id: string; seatId: string };
    Querystring: { sessionId?: string };
  }>('/api/showtimes/:id/holds/:seatId', async (request, reply) => {
    const showtimeId = parsePositiveInt(request.params.id);
    const seatId = parsePositiveInt(request.params.seatId);
    const rawSession = request.query.sessionId ?? (request.headers['x-session-id'] as string | undefined);
    const parsedSession = SessionIdSchema.safeParse(rawSession);

    if (!showtimeId || !seatId || !parsedSession.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Parámetros de liberación inválidos.' },
      });
    }

    const result = releaseSeatHold(db, {
      showtimeId,
      seatId,
      sessionId: parsedSession.data,
    });

    if (result.released) {
      hub.broadcastSeatsUpdated(showtimeId, [{ seatId, status: 'available' }]);
    }

    return result;
  });

  // Release all holds for a session on a showtime
  app.delete<{
    Params: { id: string };
    Querystring: { sessionId?: string };
  }>('/api/showtimes/:id/holds', async (request, reply) => {
    const showtimeId = parsePositiveInt(request.params.id);
    const rawSession = request.query.sessionId ?? (request.headers['x-session-id'] as string | undefined);
    const parsedSession = SessionIdSchema.safeParse(rawSession);

    if (!showtimeId || !parsedSession.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Parámetros de liberación inválidos.' },
      });
    }

    const result = releaseSessionHolds(db, {
      showtimeId,
      sessionId: parsedSession.data,
    });

    if (result.releasedSeatIds.length > 0) {
      hub.broadcastSeatsUpdated(
        showtimeId,
        result.releasedSeatIds.map((seatId) => ({ seatId, status: 'available' as const }))
      );
    }

    return result;
  });

  // Confirm reservation
  app.post('/api/reservations', async (request, reply) => {
    const parsed = CreateReservationSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Revisa los datos ingresados.',
        },
      });
    }

    const reservation = await createReservation(db, paymentProvider, qrSecret, parsed.data);

    hub.broadcastSeatsUpdated(
      reservation.showtime.id,
      reservation.seats.map((s) => ({ seatId: s.seatId, status: 'sold' as const }))
    );

    return reply.status(201).send(reservation);
  });

  // Public lookup by reservation code + buyer email
  app.post('/api/reservations/lookup', async (request, reply) => {
    const parsed = LookupReservationSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Ingresa un código y correo válidos.',
        },
      });
    }

    return lookupReservation(db, parsed.data.code, parsed.data.email);
  });

  // Token-gated reservation fetch
  app.get<{
    Params: { code: string };
    Querystring: { t?: string };
  }>('/api/reservations/:code', async (request) => {
    const headerToken = request.headers['x-reservation-token'];
    const token =
      (Array.isArray(headerToken) ? headerToken[0] : headerToken) ?? request.query.t ?? null;

    return getReservationByToken(db, request.params.code, token);
  });

  // QR signature verification endpoint (Phase 2 scanner ready, omits buyerEmail)
  app.get<{
    Params: { code: string };
    Querystring: { sig?: string };
  }>('/api/reservations/:code/verify', async (request) => {
    return verifyReservationQr(db, request.params.code, request.query.sig ?? '', qrSecret);
  });

  // Periodic sweeper for expired holds -> broadcasts live release
  const sweeper = setInterval(() => {
    try {
      const purged = purgeExpiredHolds(db);
      if (purged.length === 0) return;

      const byShowtime = new Map<number, number[]>();
      for (const item of purged) {
        const list = byShowtime.get(item.showtimeId) ?? [];
        list.push(item.seatId);
        byShowtime.set(item.showtimeId, list);
      }
      for (const [showtimeId, seatIds] of byShowtime.entries()) {
        hub.broadcastSeatsUpdated(
          showtimeId,
          seatIds.map((seatId) => ({ seatId, status: 'available' as const }))
        );
      }
    } catch {
      // Avoid crashing background sweeper if DB is closing
    }
  }, cleanupIntervalMs);
  sweeper.unref();

  const closeAll = async () => {
    clearInterval(sweeper);
    await hub.close();
    await app.close();
    db.close();
  };

  return { app, db, hub, closeAll };
}
