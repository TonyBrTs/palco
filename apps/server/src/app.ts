import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import {
  AcquireHoldSchema,
  CreateReservationSchema,
  LookupReservationSchema,
  SessionIdSchema,
} from '@palco/shared';
import { openDatabase, type DatabaseSync } from './db/connection.js';
import { initializeSchema } from './db/schema.js';
import { seedIfEmpty } from './db/seed.js';
import {
  AdminError,
  cancelAdminReservation,
  createAdminMovie,
  createAdminShowtime,
  deleteAdminMovie,
  deleteAdminShowtime,
  getAdminOverview,
  listAdminReservations,
  listAdminShowtimes,
  verifyAdminKey,
} from './services/admin.js';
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
  adminKey?: string;
  cleanupIntervalMs?: number;
  paymentProvider?: PaymentProvider;
  logger?: boolean;
  staticDir?: string;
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

function readHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      buckets.set(key, recent);
      return false;
    }
    recent.push(now);
    buckets.set(key, recent);
    return true;
  };
}

const VALID_FORMATS = new Set(['ALL', '2D', '3D', 'IMAX']);

export async function buildServer(options: BuildServerOptions = {}): Promise<BuiltServer> {
  const dbPath = options.dbPath ?? ':memory:';
  const envSecret = process.env.PALCO_QR_SECRET?.trim();
  if (!options.qrSecret && !envSecret && process.env.NODE_ENV === 'production') {
    throw new Error('PALCO_QR_SECRET es obligatorio en producción.');
  }
  const qrSecret = options.qrSecret ?? envSecret ?? 'palco-local-dev-qr-secret-change-in-prod';
  const adminKey =
    options.adminKey ?? process.env.PALCO_ADMIN_KEY?.trim() ?? 'palco-admin-2026';
  const usingDefaultAdminKey = !options.adminKey && !process.env.PALCO_ADMIN_KEY?.trim();
  if (!options.qrSecret && !envSecret && options.logger) {
    console.warn('[Palco] Usando clave QR de desarrollo local; configura PALCO_QR_SECRET en producción.');
  }
  const cleanupIntervalMs = options.cleanupIntervalMs ?? 5000;
  const paymentProvider = options.paymentProvider ?? new SimulatedPaymentProvider();

  const db = openDatabase(dbPath);
  initializeSchema(db);
  seedIfEmpty(db);

  const app = Fastify({
    logger: options.logger ?? false,
    trustProxy: process.env.NODE_ENV === 'production',
  });
  const allowedOrigins = (process.env.PALCO_CORS_ORIGINS ?? 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (process.env.RENDER_EXTERNAL_URL) {
    allowedOrigins.push(process.env.RENDER_EXTERNAL_URL.trim());
  }
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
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
    if (error instanceof HoldError || error instanceof ReservationError || error instanceof AdminError) {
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
  app.get<{ Querystring: { date?: string; format?: string } }>('/api/movies', async (request, reply) => {
    const rawFormat = request.query.format?.trim().toUpperCase();
    if (rawFormat && !VALID_FORMATS.has(rawFormat)) {
      return reply.status(400).send({
        error: { code: 'INVALID_FORMAT', message: 'Formato inválido. Usa 2D, 3D o IMAX.' },
      });
    }
    const movies = listMovies(db, {
      date: request.query.date?.trim() || undefined,
      format: rawFormat || undefined,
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
    const sessionStr = readHeader(request.headers['x-session-id']);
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
    const rawSession = readHeader(request.headers['x-session-id']) ?? request.query.sessionId;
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
    const rawSession = readHeader(request.headers['x-session-id']) ?? request.query.sessionId;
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

  // Beacon-friendly release endpoint (used on pagehide / tab close / SPA exit)
  app.post<{
    Params: { id: string };
    Querystring: { sessionId?: string };
  }>('/api/showtimes/:id/holds/release', async (request, reply) => {
    const showtimeId = parsePositiveInt(request.params.id);
    let rawSession = readHeader(request.headers['x-session-id']) ?? request.query.sessionId;
    if (!rawSession && request.body && typeof request.body === 'object') {
      const bodySession = (request.body as { sessionId?: unknown }).sessionId;
      if (typeof bodySession === 'string') rawSession = bodySession;
    } else if (!rawSession && typeof request.body === 'string') {
      try {
        const parsedBody = JSON.parse(request.body) as { sessionId?: unknown };
        if (typeof parsedBody.sessionId === 'string') rawSession = parsedBody.sessionId;
      } catch {
        // Ignore malformed beacon text
      }
    }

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

  const allowLookupRequest = createRateLimiter(30, 60_000);

  // Public lookup by reservation code + buyer email
  app.post('/api/reservations/lookup', async (request, reply) => {
    if (!allowLookupRequest(`lookup:${request.ip}`)) {
      return reply.status(429).send({
        error: { code: 'TOO_MANY_REQUESTS', message: 'Demasiados intentos. Espera un minuto y vuelve a probar.' },
      });
    }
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
    const token = readHeader(request.headers['x-reservation-token']) ?? request.query.t ?? null;

    return getReservationByToken(db, request.params.code, token);
  });

  // QR signature verification endpoint (Phase 2 scanner ready, omits buyerEmail)
  app.get<{
    Params: { code: string };
    Querystring: { sig?: string };
  }>('/api/reservations/:code/verify', async (request, reply) => {
    if (!allowLookupRequest(`verify:${request.ip}`)) {
      return reply.status(429).send({
        error: { code: 'TOO_MANY_REQUESTS', message: 'Demasiadas verificaciones en poco tiempo.' },
      });
    }
    return verifyReservationQr(db, request.params.code, request.query.sig ?? '', qrSecret);
  });

  // =========================================================================
  // Admin Console API (protected by x-admin-key header)
  // =========================================================================
  const allowAdminAuthAttempt = createRateLimiter(20, 60_000);
  const requireAdmin = (provided: string | undefined, ip: string) => {
    if (!allowAdminAuthAttempt(`admin:${ip}`)) {
      throw new AdminError('UNAUTHORIZED', 429, 'Demasiados intentos de acceso. Espera un momento.');
    }
    if (!verifyAdminKey(provided, adminKey)) {
      throw new AdminError('UNAUTHORIZED', 401, 'Clave de administración incorrecta.');
    }
  };

  app.get('/api/admin/auth/status', async (request) => {
    const provided = readHeader(request.headers['x-admin-key']);
    const authenticated = provided ? verifyAdminKey(provided, adminKey) : false;
    return {
      authenticated,
      demoMode: usingDefaultAdminKey,
    };
  });

  app.get('/api/admin/overview', async (request) => {
    requireAdmin(readHeader(request.headers['x-admin-key']), request.ip);
    return getAdminOverview(db);
  });

  app.get('/api/admin/showtimes', async (request) => {
    requireAdmin(readHeader(request.headers['x-admin-key']), request.ip);
    return {
      serverTime: new Date().toISOString(),
      showtimes: listAdminShowtimes(db),
    };
  });

  app.post('/api/admin/showtimes', async (request, reply) => {
    requireAdmin(readHeader(request.headers['x-admin-key']), request.ip);
    const created = createAdminShowtime(db, request.body);
    return reply.status(201).send(created);
  });

  app.delete<{ Params: { id: string } }>('/api/admin/showtimes/:id', async (request) => {
    requireAdmin(readHeader(request.headers['x-admin-key']), request.ip);
    const showtimeId = parsePositiveInt(request.params.id);
    if (!showtimeId) {
      throw new AdminError('VALIDATION_ERROR', 400, 'ID de función inválido.');
    }
    return deleteAdminShowtime(db, showtimeId);
  });

  app.post('/api/admin/movies', async (request, reply) => {
    requireAdmin(readHeader(request.headers['x-admin-key']), request.ip);
    const created = createAdminMovie(db, request.body);
    return reply.status(201).send(created);
  });

  app.delete<{ Params: { id: string } }>('/api/admin/movies/:id', async (request) => {
    requireAdmin(readHeader(request.headers['x-admin-key']), request.ip);
    const movieId = parsePositiveInt(request.params.id);
    if (!movieId) {
      throw new AdminError('VALIDATION_ERROR', 400, 'ID de película inválido.');
    }
    return deleteAdminMovie(db, movieId);
  });

  app.get<{ Querystring: { status?: string; q?: string } }>('/api/admin/reservations', async (request) => {
    requireAdmin(readHeader(request.headers['x-admin-key']), request.ip);
    return {
      serverTime: new Date().toISOString(),
      reservations: listAdminReservations(db, {
        status: request.query.status,
        q: request.query.q,
      }),
    };
  });

  app.post<{ Params: { code: string } }>('/api/admin/reservations/:code/cancel', async (request) => {
    requireAdmin(readHeader(request.headers['x-admin-key']), request.ip);
    const result = cancelAdminReservation(db, request.params.code);
    if (result.releasedSeatIds.length > 0) {
      hub.broadcastSeatsUpdated(
        result.showtimeId,
        result.releasedSeatIds.map((seatId) => ({ seatId, status: 'available' as const }))
      );
    }
    return result;
  });

  app.post('/api/admin/holds/purge', async (request) => {
    requireAdmin(readHeader(request.headers['x-admin-key']), request.ip);
    const purged = purgeExpiredHolds(db);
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
    return { purgedCount: purged.length };
  });

  // Optional all-in-one SPA static serving (production / Docker / Render)
  if (options.staticDir && fs.existsSync(path.join(options.staticDir, 'index.html'))) {
    await app.register(fastifyStatic, {
      root: options.staticDir,
      prefix: '/',
      wildcard: false,
      setHeaders: (reply, filePath) => {
        const normalized = filePath.replace(/\\/g, '/');
        if (normalized.includes('/assets/')) {
          reply.header('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (normalized.includes('/images/')) {
          reply.header('Cache-Control', 'public, max-age=604800');
        } else if (normalized.endsWith('/index.html')) {
          reply.header('Cache-Control', 'no-cache');
        }
      },
    });

    app.setNotFoundHandler((request, reply) => {
      if (
        request.method !== 'GET' ||
        request.url === '/api' ||
        request.url.startsWith('/api/') ||
        request.url === '/ws' ||
        request.url.startsWith('/ws?')
      ) {
        return reply.status(404).send({
          error: { code: 'NOT_FOUND', message: 'Recurso no encontrado.' },
        });
      }
      return reply
        .header('Cache-Control', 'no-cache')
        .sendFile('index.html');
    });
  }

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
