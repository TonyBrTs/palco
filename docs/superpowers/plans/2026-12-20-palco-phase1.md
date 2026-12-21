# Palco Fase 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Phase 1 of **Palco**, an end-to-end 3D cinema seat-selection and ticketing web application in Costa Rican Colones (`CRC`, `₡`) with atomic real-time seat holds, first-person seat POV, accessible 2D map fallback, simulated checkout, and HMAC-signed QR digital tickets.

**Architecture:** An npm-workspaces TypeScript monorepo at `C:\Users\brts2\Desktop\Proyectos\palco` containing `packages/shared` (types, Zod contracts, CRC pricing math, deterministic 3D seat geometry), `apps/server` (Fastify REST API, `ws` per-showtime WebSocket hub, Node 22 built-in `node:sqlite` in WAL mode with `BEGIN IMMEDIATE` transactions), and `apps/web` (React + Vite + Tailwind CSS + React Three Fiber/Drei procedural 3D cinema hall).

**Tech Stack:** Node.js v22.23+ (`node:sqlite`), TypeScript 5.x, Fastify 5, `ws`, Zod, Vitest, React 19, Vite 6, Tailwind CSS 4, Three.js, `@react-three/fiber` v9, `@react-three/drei` v10, `react-router-dom` v7, `qrcode`.

**Spec:** `C:\Users\brts2\Desktop\Proyectos\palco\docs\superpowers\specs\2026-12-20-palco-phase1-design.md`

---

## Global Constraints

- Project root directory: `C:\Users\brts2\Desktop\Proyectos\palco` (git repository initialized in Task 1; never run `git push` without explicit user confirmation).
- Currency is **exclusively Costa Rican Colones (`CRC`, `₡`)** formatted as whole colones without decimals (e.g., `₡3,800`). Base reference prices: 2D `₡3,800`, 3D `₡4,500`, IMAX `₡5,500`; seat multipliers: standard `1.0`, accessible `1.0`, VIP `1.5`; ticket types: `general` `1.0`, `reduced` (Niño / Adulto Mayor) `0.8`.
- Server is authoritative for all totals (`Math.round(basePriceCrc * seatMultiplier * ticketTypeMultiplier)`), hold timers (`HOLD_TTL_SECONDS = 420`), seat cap (`MAX_SEATS_PER_ORDER = 8`), and server clock (`serverTime`).
- Concurrency uses SQLite `WAL` mode + `PRAGMA foreign_keys = ON` + `BEGIN IMMEDIATE` atomic transactions via Node 22 built-in `node:sqlite` (`DatabaseSync`, zero native `node-gyp` build dependencies on Windows).
- UI language is natural Spanish (`"campos"`, `"cartelera"`, `"entrada"`); no em-dashes (`—`) in UI copy, no fabricated statistics or reviews, no dead navigation links (only `PALCO` `/`, `Cartelera` `/`, `Buscar entrada` `/entrada`).
- Visual direction: warm dark cinema palette (`#0F0F11` base, `#18181C` / `#232329` surfaces, `#E0A44B` projection brass accent, `#F4F1EA` primary text, `#B8B4AC` secondary text), WCAG AA contrast (`>= 4.5:1`), typography `Fraunces` (display), `Plus Jakarta Sans` (UI), `IBM Plex Mono` (`tabular-nums` for seat codes, times, timers, reservation codes), wordmark `PALCO` only.
- Single root `npm run dev` starts both `apps/server` (port `3001`) and `apps/web` (port `5173` proxying `/api` and `/ws` to `3001`).

## Review Focus

1. **Simultaneous seat hold race condition:** Two sessions attempting `acquireSeatHold` on the same `(showtimeId, seatId)` must result in exactly one success and one `409 SEAT_UNAVAILABLE` with a single DB hold row -> pinned in Task 3 (`holds.test.ts`).
2. **Expired hold blocking before periodic sweeper ticks:** A hold with `expires_at <= now` must never block another session's hold or render as `held` in `getShowtimeSeats`, even if `purgeExpiredHolds` has not run yet -> pinned in Task 3 (`holds.test.ts`).
3. **Hold expiry must not reset when adding more seats:** Holding seat 1 at `t=0` and seat 2 at `t=120s` must keep `expiresAt = t+420s` for both seats so buyers cannot hoard seats indefinitely -> pinned in Task 3 (`holds.test.ts`).
4. **Checkout after TTL expiry & payment failure preservation:** Confirming a reservation after `expires_at <= now` must fail with `409 HOLD_EXPIRED` and create no reservation rows; confirming with `simulateFailure: true` before expiry must return `402 PAYMENT_DECLINED` while keeping the session's holds intact for retry -> pinned in Task 4 (`reservations.test.ts`).
5. **Ticket access boundary & QR integrity:** `GET /api/reservations/:code` without a valid `access_token` must return `403`, `POST /api/reservations/lookup` must match email case-insensitively with whitespace trimmed, and `GET /api/reservations/:code/verify` must reject a 1-character tampered signature and omit `buyerEmail` -> pinned in Task 4 & Task 5 (`reservations.test.ts`, `api-ws.test.ts`).

---

## File Structure

- `package.json`, `tsconfig.base.json`, `.gitignore`, `DESIGN.md` — workspace root, strict TS base, visual design system.
- `packages/shared/src/{types,pricing,schemas,geometry,index}.ts` — shared contracts, CRC formatting/math, Zod schemas, 3D seat transform calculator.
- `apps/server/src/db/{connection,schema,seed}.ts` — SQLite WAL wrapper, transaction helper, schema DDL, idempotent 2-hall / 5-movie seeder.
- `apps/server/src/services/{catalog,holds,qr,payment,reservations}.ts` — business logic modules (one responsibility per file).
- `apps/server/src/ws/hub.ts` — per-showtime WebSocket subscription & broadcast hub.
- `apps/server/src/{app,index}.ts` — Fastify REST + WS server factory and runnable entrypoint.
- `apps/web/src/lib/{session,api,useShowtimeSocket}.ts` — tab-scoped UUID session, typed fetch client, reconnecting WebSocket hook.
- `apps/web/src/components/{Layout,MoviePoster,StatusViews}.tsx` — header/nav, 5 local editorial SVG posters, loading/empty/error UI states.
- `apps/web/src/components/theater/{TheaterScene3D,TheaterCanvasWrapper,SeatMap2D,HoldTimerBanner}.tsx` — procedural R3F 3D hall (`InstancedMesh` + Orbit + Seat POV), WebGL fallback wrapper, accessible 2D map, server-synced countdown.
- `apps/web/src/pages/{CatalogPage,ShowtimeSeatPage,CheckoutPage,TicketPage,TicketLookupPage}.tsx` — the 5 application routes.

---

### Task 1: Monorepo Scaffold, `DESIGN.md` & Shared Package (`packages/shared`)

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `.gitignore`
- Create: `DESIGN.md`
- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/shared/src/types.ts`
- Create: `packages/shared/src/pricing.ts`
- Create: `packages/shared/src/schemas.ts`
- Create: `packages/shared/src/geometry.ts`
- Create: `packages/shared/src/index.ts`
- Test: `packages/shared/test/shared.test.ts`

**Interfaces:**
- Consumes: none.
- Produces (`@palco/shared`):
  - Constants: `CURRENCY = 'CRC'`, `HOLD_TTL_SECONDS = 420`, `MAX_SEATS_PER_ORDER = 8`, `TICKET_TYPE_MULTIPLIERS = { general: 1, reduced: 0.8 }`
  - Types: `SeatType`, `SeatStatus`, `TicketType`, `ShowtimeFormat`, `HallLayoutConfig`, `SeatPlacement`, `SeatTransform3D`, `MovieSummary`, `MovieDetail`, `ShowtimeSummary`, `SeatWithStatus`, `ShowtimeSeatsResponse`, `ReservationDetail`, `QrVerifyResponse`, `WsServerEvent`
  - Functions: `formatCRC(amountCrc: number): string`, `calculateSeatPriceCrc(basePriceCrc: number, seatMultiplier: number, ticketType: TicketType): number`, `computeSeatTransform(layout: HallLayoutConfig, seat: SeatPlacement): SeatTransform3D`
  - Schemas: `AcquireHoldSchema`, `CreateReservationSchema`, `LookupReservationSchema`

- [ ] **Step 1: Initialize git repo and create root workspace configs + `DESIGN.md`**
  Initialize git inside `C:\Users\brts2\Desktop\Proyectos\palco`, write `.gitignore`, `tsconfig.base.json`, root `package.json` (workspaces `["packages/*", "apps/*"]`, scripts `dev`, `build`, `test`, `typecheck`), `packages/shared/package.json` (`"name": "@palco/shared"`), `packages/shared/tsconfig.json`, and `DESIGN.md` capturing Palco's exact palette, typography, seat semantics, and anti-slop rules from spec Section 5. Install workspace root dev dependencies (`typescript`, `vitest`, `tsx`, `concurrently`, `zod`).

- [ ] **Step 2: Write the failing shared unit tests**

```ts
// packages/shared/test/shared.test.ts
import { describe, expect, it } from 'vitest';
import {
  CURRENCY,
  HOLD_TTL_SECONDS,
  MAX_SEATS_PER_ORDER,
  AcquireHoldSchema,
  CreateReservationSchema,
  calculateSeatPriceCrc,
  computeSeatTransform,
  formatCRC,
  type HallLayoutConfig,
} from '../src/index.js';

describe('@palco/shared pricing & schemas', () => {
  it('exports spec constants and formats CRC without decimals', () => {
    expect(CURRENCY).toBe('CRC');
    expect(HOLD_TTL_SECONDS).toBe(420);
    expect(MAX_SEATS_PER_ORDER).toBe(8);
    expect(formatCRC(3800)).toBe('₡3,800');
    expect(formatCRC(12750)).toBe('₡12,750');
  });

  it('computes rounded integer CRC seat prices for standard, VIP and reduced tickets', () => {
    expect(calculateSeatPriceCrc(3800, 1.0, 'general')).toBe(3800);
    expect(calculateSeatPriceCrc(3800, 1.5, 'general')).toBe(5700);
    expect(calculateSeatPriceCrc(3800, 1.0, 'reduced')).toBe(3040);
    expect(calculateSeatPriceCrc(5500, 1.5, 'reduced')).toBe(6600);
  });

  it('validates hold and reservation payloads strictly', () => {
    expect(AcquireHoldSchema.safeParse({ sessionId: '11111111-1111-4111-8111-111111111111', seatId: 5 }).success).toBe(true);
    expect(CreateReservationSchema.safeParse({
      showtimeId: 1,
      sessionId: '11111111-1111-4111-8111-111111111111',
      buyerName: 'A',
      buyerEmail: 'not-an-email',
      seats: [],
    }).success).toBe(false);
  });

  it('computes raked elevation and optional curved arc in 3D seat transforms', () => {
    const flatHall: HallLayoutConfig = {
      screenWidth: 14, screenHeight: 6, screenDistanceZ: -6,
      rowSpacing: 1.35, seatSpacing: 0.92, rowElevationStep: 0.32,
      aisleAfterCols: [6], aisleWidth: 1.4, curveAngleDeg: 0,
    };
    const rowA = computeSeatTransform(flatHall, { rowIndex: 0, colIndex: 0, totalCols: 12 });
    const rowH = computeSeatTransform(flatHall, { rowIndex: 7, colIndex: 0, totalCols: 12 });
    expect(rowH.y).toBeGreaterThan(rowA.y);
    expect(rowH.z).toBeGreaterThan(rowA.z);
    expect(rowA.rotationY).toBe(0);

    const curvedHall: HallLayoutConfig = { ...flatHall, curveAngleDeg: 22 };
    const leftSeat = computeSeatTransform(curvedHall, { rowIndex: 4, colIndex: 0, totalCols: 14 });
    const rightSeat = computeSeatTransform(curvedHall, { rowIndex: 4, colIndex: 13, totalCols: 14 });
    expect(leftSeat.rotationY).toBeLessThan(0);
    expect(rightSeat.rotationY).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**
  Run: `npm test --workspace=@palco/shared`
  Expected: FAIL because `packages/shared/src/index.ts` does not exist yet.

- [ ] **Step 4: Implement `types.ts`, `pricing.ts`, `schemas.ts`, `geometry.ts`, and `index.ts`**
  - `formatCRC(amountCrc)` formats deterministic `₡X,XXX` using `Math.round(amountCrc).toLocaleString('en-US')` prefixed with `₡` (consistent across Windows/Node locales without inconsistent non-breaking spaces).
  - `computeSeatTransform(layout, seat)` centers columns around `x = 0` accounting for `aisleAfterCols` gaps of width `aisleWidth`, applies raked `y = rowIndex * rowElevationStep`, base `z = rowIndex * rowSpacing`, and when `curveAngleDeg > 0` curves outer seats subtly toward the screen center (`z` pulls forward smoothly with angle and `rotationY` faces the screen).

- [ ] **Step 5: Run tests and typecheck to verify pass**
  Run: `npm test --workspace=@palco/shared` and `npm run build --workspace=@palco/shared`
  Expected: All tests PASS, clean compilation.

- [ ] **Step 6: Commit**
  Commit root workspace config, `DESIGN.md`, spec, plan, and `packages/shared`.

---

### Task 2: SQLite Database Layer, Schema & Idempotent Seeder (`apps/server/src/db`)

**Files:**
- Create: `apps/server/package.json`
- Create: `apps/server/tsconfig.json`
- Create: `apps/server/src/db/connection.ts`
- Create: `apps/server/src/db/schema.ts`
- Create: `apps/server/src/db/seed.ts`
- Test: `apps/server/test/db-seed.test.ts`

**Interfaces:**
- Consumes: `@palco/shared` (`HallLayoutConfig`, `SeatType`, `ShowtimeFormat`, `CURRENCY`).
- Produces:
  - `openDatabase(dbPath: string): DatabaseSync` (configures `WAL`, `foreign_keys = ON`, `busy_timeout = 5000`, creates parent directory if file-backed)
  - `withImmediateTransaction<T>(db: DatabaseSync, fn: () => T): T` (runs `BEGIN IMMEDIATE` / `COMMIT`, rolls back on error)
  - `initializeSchema(db: DatabaseSync): void`
  - `seedIfEmpty(db: DatabaseSync, nowMs?: number): { seeded: boolean; moviesCount: number; hallsCount: number; showtimesCount: number }`

- [ ] **Step 1: Set up `apps/server/package.json` and install server dependencies**
  Dependencies: `fastify`, `@fastify/cors`, `ws`, `@types/ws`, `zod`, `@palco/shared`. Dev dependencies: `vitest`, `tsx`, `@types/node`.

- [ ] **Step 2: Write the failing DB & seed test**

```ts
// apps/server/test/db-seed.test.ts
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

    const halls = db.prepare('SELECT code, layout_json, rows_count, cols_count FROM halls ORDER BY code').all() as Array<Record<string, unknown>>;
    expect(halls).toHaveLength(2);
    const layout1 = JSON.parse(String(halls[0].layout_json));
    const layout2 = JSON.parse(String(halls[1].layout_json));
    expect(layout1.curveAngleDeg).toBe(0);
    expect(layout2.curveAngleDeg).toBeGreaterThan(0);

    const currencies = db.prepare('SELECT DISTINCT currency FROM showtimes').all() as Array<{ currency: string }>;
    expect(currencies).toEqual([{ currency: 'CRC' }]);

    const bookedCounts = db.prepare(
      'SELECT showtime_id, COUNT(*) AS cnt FROM reservation_seats GROUP BY showtime_id'
    ).all() as Array<{ showtime_id: number; cnt: number }>;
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
        db.prepare(`INSERT INTO halls (code, name, layout_json, rows_count, cols_count) VALUES ('T1','Test','{}',1,1)`).run();
        throw new Error('boom');
      })
    ).toThrow('boom');
    const count = db.prepare('SELECT COUNT(*) AS cnt FROM halls').get() as { cnt: number };
    expect(count.cnt).toBe(0);
    db.close();
  });
});
```

- [ ] **Step 3: Run test to verify it fails**
  Run: `npm test --workspace=@palco/server`
  Expected: FAIL with module not found.

- [ ] **Step 4: Implement `connection.ts`, `schema.ts`, and `seed.ts`**
  - Implement all 7 tables and `UNIQUE` constraints from spec Section 4.2 (`movies`, `halls`, `seats`, `showtimes`, `seat_holds`, `reservations`, `reservation_seats`).
  - Seed **Sala 1 — Estándar** (8 rows `A`–`H`, 12 cols, central aisle after col 6, flat `curveAngleDeg: 0`, row `A` cols 1–2 accessible, rows `G`–`H` VIP `1.5`) and **Sala 2 — Gran Formato** (9 rows `A`–`I`, 14 cols, aisles after cols 3 and 11, curved `curveAngleDeg: 20`, row `A` cols 1–2 accessible, rows `G`–`H` cols 4–11 VIP `1.5`).
  - Seed 5 curated Spanish demo films (`poster_key`: `noche-de-proyeccion`, `horizonte-de-sal`, `la-ultima-estacion`, `ecos-del-pacifico`, `mecanica-del-silencio`) with CRC showtimes across today + next 3 days (2D `₡3,800`, 3D `₡4,500`, IMAX `₡5,500`), and deterministic 8–18 sample sold seats per showtime.

- [ ] **Step 5: Run tests to verify pass**
  Run: `npm test --workspace=@palco/server`
  Expected: PASS.

- [ ] **Step 6: Commit**
  Commit `apps/server` DB layer and tests.

---

### Task 3: Atomic Hold Service & Concurrency Guarantees (`apps/server/src/services/holds.ts`)

**Files:**
- Create: `apps/server/src/services/holds.ts`
- Test: `apps/server/test/holds.test.ts`

**Interfaces:**
- Consumes: `openDatabase`, `withImmediateTransaction`, `initializeSchema`, `seedIfEmpty`, `@palco/shared` (`HOLD_TTL_SECONDS`, `MAX_SEATS_PER_ORDER`, `ShowtimeSeatsResponse`, `SeatStatus`).
- Produces (`apps/server/src/services/holds.ts`):
  - `HoldError` class (`code: 'SHOWTIME_NOT_FOUND' | 'SEAT_NOT_FOUND' | 'SEAT_UNAVAILABLE' | 'MAX_SEATS_EXCEEDED'`, `httpStatus: number`)
  - `getShowtimeSeats(db: DatabaseSync, showtimeId: number, sessionId: string | null, nowMs?: number): ShowtimeSeatsResponse`
  - `acquireSeatHold(db: DatabaseSync, params: { showtimeId: number; seatId: number; sessionId: string; nowMs?: number }): { seatId: number; expiresAt: string; heldSeatIds: number[] }`
  - `releaseSeatHold(db: DatabaseSync, params: { showtimeId: number; seatId: number; sessionId: string }): { released: boolean; seatId: number }`
  - `releaseSessionHolds(db: DatabaseSync, params: { showtimeId: number; sessionId: string }): { releasedSeatIds: number[] }`
  - `purgeExpiredHolds(db: DatabaseSync, nowMs?: number): Array<{ showtimeId: number; seatId: number }>`

- [ ] **Step 1: Write the failing hold concurrency, TTL & Review Focus tests**
  Include tests covering:
  1. `acquireSeatHold` succeeds for Session A; concurrent/second attempt by Session B on the same seat throws `HoldError('SEAT_UNAVAILABLE', 409)` and DB holds count stays 1 (Review Focus #1).
  2. Holding a second seat 120s later keeps the original `expiresAt = t0 + 420s` without extending the timer (Review Focus #3).
  3. Holding 9th seat throws `HoldError('MAX_SEATS_EXCEEDED', 400)`.
  4. Calling `getShowtimeSeats` or `acquireSeatHold` for Session B at `t0 + 421s` (without calling `purgeExpiredHolds` first) treats Session A's expired hold as available and lets Session B acquire it (Review Focus #2).
  5. `releaseSeatHold` and `releaseSessionHolds` only release holds owned by `sessionId` (cannot release another session's hold).
  6. `purgeExpiredHolds` returns exact `{ showtimeId, seatId }` pairs removed for WebSocket broadcast.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test --workspace=@palco/server -- test/holds.test.ts`
  Expected: FAIL with module not found.

- [ ] **Step 3: Implement `apps/server/src/services/holds.ts`**
  - Run all mutations inside `withImmediateTransaction(db, ...)`.
  - Before checking seat availability in `acquireSeatHold`, delete expired holds (`expires_at <= nowIso`) for that `(showtime_id, seat_id)` (and for `session_id` on that showtime so expired holds don't count toward the 8-seat cap).
  - Verify seat belongs to `showtime.hall_id` and `is_active = 1`, is not in `reservation_seats`, and is not held by another session.
  - Reuse existing `expires_at` if `sessionId` already holds active seats on `showtimeId`; otherwise set `nowMs + HOLD_TTL_SECONDS * 1000`.
  - In `getShowtimeSeats`, compute status live ignoring holds where `expires_at <= nowIso`, and return `serverTime: new Date(nowMs).toISOString()` and `holdExpiresAt` for `sessionId`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npm test --workspace=@palco/server -- test/holds.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  Commit `holds.ts` and `holds.test.ts`.

---

### Task 4: Catalog, QR Signing, Payment Provider & Reservation Services

**Files:**
- Create: `apps/server/src/services/catalog.ts`
- Create: `apps/server/src/services/qr.ts`
- Create: `apps/server/src/services/payment.ts`
- Create: `apps/server/src/services/reservations.ts`
- Test: `apps/server/test/reservations.test.ts`

**Interfaces:**
- Consumes: `withImmediateTransaction`, `@palco/shared` (`calculateSeatPriceCrc`, `MovieSummary`, `MovieDetail`, `ReservationDetail`, `QrVerifyResponse`, `TicketType`).
- Produces:
  - `catalog.ts`: `listMovies(db, filters?: { date?: string; format?: string }, nowMs?: number): MovieSummary[]`, `getMovieBySlug(db, slug: string, nowMs?: number): MovieDetail | null`
  - `qr.ts`: `generateReservationCode(): string` (`PLC-` + 6 chars from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`), `generateAccessToken(): string` (64-char hex), `signQrPayload(code, showtimeId, secret): string`, `buildQrString(code, showtimeId, signature): string`, `verifyQrSignature(code, showtimeId, signature, secret): boolean`
  - `payment.ts`: `PaymentProvider` interface `{ name: string; charge(req: PaymentChargeRequest): Promise<PaymentChargeResult> }`, `SimulatedPaymentProvider`
  - `reservations.ts`: `ReservationError` (`code: 'HOLD_EXPIRED' | 'PAYMENT_DECLINED' | 'FORBIDDEN' | 'NOT_FOUND' | 'INVALID_SEATS'`, `httpStatus: number`), `createReservation(db, paymentProvider, qrSecret, input, nowMs?)`, `lookupReservation(db, code, email)`, `getReservationByToken(db, code, token)`, `verifyReservationQr(db, code, sig, qrSecret)`

- [ ] **Step 1: Write the failing catalog, payment, reservation & QR tests**
  Include tests covering:
  1. `listMovies` filters by `format` and `date` and reports accurate live `availableSeats` (decreasing when held or sold).
  2. `createReservation` recalculates CRC totals server-side (`general` + `reduced` mix across standard + VIP seats), converts holds to `reservations` + `reservation_seats`, removes `seat_holds`, and returns `code`, `accessToken`, and valid `qrPayload`.
  3. Checkout after TTL expiry throws `ReservationError('HOLD_EXPIRED', 409)` and writes zero reservation rows (Review Focus #4).
  4. Checkout with `simulateFailure: true` throws `ReservationError('PAYMENT_DECLINED', 402)` while keeping active `seat_holds` intact so a subsequent retry succeeds (Review Focus #4).
  5. `getReservationByToken` rejects missing/wrong token with `403`, `lookupReservation` matches case-insensitive trimmed email and rejects wrong email with `404`, and `verifyReservationQr` accepts valid HMAC, rejects 1-char tampered signature, and omits `buyerEmail` (Review Focus #5).

- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test --workspace=@palco/server -- test/reservations.test.ts`
  Expected: FAIL with module not found.

- [ ] **Step 3: Implement `catalog.ts`, `qr.ts`, `payment.ts`, and `reservations.ts`**
  - `reservations.ts` validates holds & computes prices -> invokes `paymentProvider.charge(...)` outside the final write lock -> re-verifies holds are still owned and unexpired inside `withImmediateTransaction` -> inserts `reservations` + `reservation_seats` + deletes `seat_holds` atomically (this two-step pattern ensures Phase 2 async Stripe/Tilopay calls never hold a SQLite write lock across network I/O!).
  - Use `crypto.timingSafeEqual` inside `verifyQrSignature` (length-checked first).

- [ ] **Step 4: Run test to verify it passes**
  Run: `npm test --workspace=@palco/server -- test/reservations.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  Commit catalog, QR, payment, and reservation services + tests.

---

### Task 5: Fastify REST API, WebSocket Hub & Real-Time Broadcast (`apps/server`)

**Files:**
- Create: `apps/server/src/ws/hub.ts`
- Create: `apps/server/src/app.ts`
- Create: `apps/server/src/index.ts`
- Test: `apps/server/test/api-ws.test.ts`

**Interfaces:**
- Consumes: `db/*`, `services/*`, `@palco/shared` schemas & `WsServerEvent`.
- Produces:
  - `ShowtimeWsHub`: `attach(httpServer)`, `broadcastSeatsUpdated(showtimeId, changes)`, `close()`
  - `buildServer(options?: { dbPath?: string; qrSecret?: string; cleanupIntervalMs?: number }): Promise<{ app: FastifyInstance; db: DatabaseSync; hub: ShowtimeWsHub; closeAll: () => Promise<void> }>`
  - REST routes: `GET /api/health`, `GET /api/movies`, `GET /api/movies/:slug`, `GET /api/showtimes/:id/seats`, `POST /api/showtimes/:id/holds`, `DELETE /api/showtimes/:id/holds/:seatId`, `DELETE /api/showtimes/:id/holds`, `POST /api/reservations`, `POST /api/reservations/lookup`, `GET /api/reservations/:code`, `GET /api/reservations/:code/verify`
  - WebSocket endpoint: `WS /ws?showtimeId=:id`

- [ ] **Step 1: Write the failing HTTP + WebSocket integration test**
  Test against a real ephemeral-port `buildServer({ dbPath: ':memory:', cleanupIntervalMs: 100 })`:
  1. `GET /api/health` returns `{ ok: true, serverTime }`.
  2. `GET /api/movies` returns 5 seeded movies; `GET /api/showtimes/:id/seats` returns hall layout and seats.
  3. Open a real `WebSocket` client to `ws://127.0.0.1:<port>/ws?showtimeId=<id>`, then `POST /api/showtimes/:id/holds` -> WS client receives `seats:updated` with `{ seatId, status: 'held' }`.
  4. Second session `POST /api/showtimes/:id/holds` on same seat returns HTTP `409`.
  5. `POST /api/reservations` returns `201` with `code`, `accessToken`, `qrPayload`, and WS client receives `seats:updated` with `{ seatId, status: 'sold' }`.
  6. `GET /api/reservations/:code` without token returns `403`; with `?t=<accessToken>` returns `200`; `POST /api/reservations/lookup` with trimmed uppercase email returns `200` with `accessToken`; `GET /api/reservations/:code/verify?sig=<sig>` returns `{ valid: true }` without `buyerEmail`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test --workspace=@palco/server -- test/api-ws.test.ts`
  Expected: FAIL with module not found.

- [ ] **Step 3: Implement `ws/hub.ts`, `app.ts`, and `index.ts`**
  - Attach `ws.WebSocketServer({ noServer: true })` on Fastify's `app.server` `'upgrade'` event strictly matching pathname `/ws`, parsing `showtimeId`, subscribing socket to that showtime room, and sending heartbeat pings.
  - Wire periodic expired-hold sweeper (`cleanupIntervalMs = 5000`, `unref()`'d and cleared on `closeAll`) that calls `purgeExpiredHolds` and broadcasts `status: 'available'` grouped by `showtimeId`.
  - Map `HoldError`, `ReservationError`, and Zod validation errors to clean JSON `{ error: { code, message } }` responses with proper HTTP statuses.
  - Configure `index.ts` to read `PORT` (`3001`), `PALCO_DB_PATH` (`apps/server/data/palco.sqlite`), and `PALCO_QR_SECRET` (with stable local-dev file/default secret warning).

- [ ] **Step 4: Run all server tests and build**
  Run: `npm test --workspace=@palco/server` and `npm run build --workspace=@palco/server`
  Expected: All server tests PASS, TypeScript build succeeds.

- [ ] **Step 5: Commit**
  Commit Fastify API, WebSocket hub, entrypoint, and integration tests.

---

### Task 6: Frontend Shell, API Client, Editorial Posters & Cartelera (`apps/web`)

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/vite.config.ts`
- Create: `apps/web/index.html`
- Create: `apps/web/src/styles/tokens.css`
- Create: `apps/web/src/styles/index.css`
- Create: `apps/web/src/lib/session.ts`
- Create: `apps/web/src/lib/api.ts`
- Create: `apps/web/src/lib/useShowtimeSocket.ts`
- Create: `apps/web/src/components/Layout.tsx`
- Create: `apps/web/src/components/MoviePoster.tsx`
- Create: `apps/web/src/components/StatusViews.tsx`
- Create: `apps/web/src/pages/CatalogPage.tsx`
- Create: `apps/web/src/App.tsx`
- Create: `apps/web/src/main.tsx`

**Interfaces:**
- Consumes: `@palco/shared`, backend REST & WS endpoints via Vite proxy (`/api` -> `http://127.0.0.1:3001`, `/ws` -> `ws://127.0.0.1:3001`).
- Produces:
  - `getSessionId(): string` (UUID v4 stored in `sessionStorage` under `palco:sessionId`)
  - `api` client methods: `getMovies`, `getMovieBySlug`, `getShowtimeSeats`, `acquireHold`, `releaseHold`, `releaseAllHolds`, `createReservation`, `lookupReservation`, `getReservation`
  - `useShowtimeSocket(showtimeId, onEvent, onReconnect)` returning `{ connectionState: 'connected' | 'reconnecting' | 'disconnected' }`
  - `CatalogPage` rendering date tabs, format filter pills, movie cards with local SVG editorial posters (`MoviePoster`), live CRC prices, live available seat counts, and loading/empty/error states.

- [ ] **Step 1: Scaffold `apps/web` and install frontend dependencies**
  Install `react`, `react-dom`, `react-router-dom`, `three`, `@types/three`, `@react-three/fiber`, `@react-three/drei`, `qrcode`, `@types/qrcode`, `tailwindcss`, `@tailwindcss/vite`, `vite`, `@vitejs/plugin-react`, `@palco/shared`. Configure `vite.config.ts` with proxy for `/api` and `/ws` (`ws: true`).

- [ ] **Step 2: Create `index.html`, `tokens.css`, `index.css`, and `lib/*`**
  - Load `Fraunces`, `Plus Jakarta Sans`, and `IBM Plex Mono` in `index.html` with `<html lang="es">`.
  - Define CSS custom properties matching `DESIGN.md` (`--bg-base: #0F0F11`, `--surface-1: #18181C`, `--surface-2: #232329`, `--border-subtle: #2E2E36`, `--accent-gold: #E0A44B`, `--text-primary: #F4F1EA`, `--text-secondary: #B8B4AC`, plus semantic seat tokens and crisp focus ring styles — never `outline: none` without custom `:focus-visible`).
  - Add `@media print` ticket rules in `index.css` so printing `/entrada/:code` renders a crisp standalone ticket.
  - Implement `session.ts`, `api.ts`, and `useShowtimeSocket.ts` (exponential backoff reconnect + triggers full state resync callback on reconnect).

- [ ] **Step 3: Implement `Layout.tsx`, `MoviePoster.tsx`, `StatusViews.tsx`, `CatalogPage.tsx`, and router skeleton (`App.tsx`)**
  - Header contains ONLY real links: `PALCO` wordmark (`/`), `Cartelera` (`/`), `Buscar entrada` (`/entrada`), with comfortable 44px+ mobile touch targets.
  - `MoviePoster.tsx` renders 5 distinct, crafted editorial SVG cinema posters keyed by `posterKey` (warm cinema palettes, geometric light/architecture motifs, zero broken external images).
  - `CatalogPage.tsx` handles loading skeletons, empty-filter state (with clear `"Ver todos los horarios"` action), and error retry state.

- [ ] **Step 4: Verify TypeScript compilation and Vite production build**
  Run: `npm run typecheck --workspace=@palco/web` and `npm run build --workspace=@palco/web`
  Expected: Zero TS errors and clean Vite bundle.

- [ ] **Step 5: Commit**
  Commit `apps/web` shell, design tokens, posters, API/WS hooks, and `CatalogPage`.

---

### Task 7: Interactive 3D Cinema Hall (`TheaterScene3D`), Seat POV & Accessible 2D Map (`ShowtimeSeatPage`)

**Files:**
- Create: `apps/web/src/components/theater/TheaterScene3D.tsx`
- Create: `apps/web/src/components/theater/TheaterCanvasWrapper.tsx`
- Create: `apps/web/src/components/theater/SeatMap2D.tsx`
- Create: `apps/web/src/components/theater/HoldTimerBanner.tsx`
- Create: `apps/web/src/pages/ShowtimeSeatPage.tsx`
- Modify: `apps/web/src/App.tsx` (mount `ShowtimeSeatPage` at `/funcion/:showtimeId`)

**Interfaces:**
- Consumes: `computeSeatTransform`, `formatCRC`, `MAX_SEATS_PER_ORDER`, `api.*`, `useShowtimeSocket`, `getSessionId`.
- Produces:
  - `TheaterScene3D`: procedural Three.js / R3F hall reading `layout_json` and `seats[]`:
    - Illuminated curved/flat projection screen with subtle animated cinema light canvas and soft bounce light onto the hall.
    - Raked stepped floor tiers, dark acoustic walls, warm brass floor aisle strips, and crisp `Text` row labels (`A`–`I`) beside aisles.
    - `InstancedMesh` rendering for seat bases, backrests, and armrests (wider VIP proportions, accessible indicator spacing) with instant hover feedback, selection elevation lift, and semantic colors from `DESIGN.md`.
    - Camera rig supporting constrained `OrbitControls` (never clips walls/floor), quick presets (`General`, `Desde atrás`, `Desde frente`), and smooth interpolated **Seat POV mode** (`"Ver desde mi campo"`) at eye height of the chosen selected seat looking toward screen center, with clamped head-turn look-around and a clear `"Volver a la sala"` button (plus selector to switch POV between multiple selected seats).
  - `TheaterCanvasWrapper`: detects WebGL availability + catches Canvas errors, automatically falling back to `SeatMap2D` with a polite banner if WebGL is unsupported.
  - `SeatMap2D`: accessible overhead grid with keyboard navigation (`Tab` + Arrow keys + `Enter`/`Space`), distinct seat shapes/badges for Standard/VIP/Accessible/Mine/Held/Sold, and legend.
  - `HoldTimerBanner`: server-offset-adjusted `MM:SS` countdown (`tabular-nums`) with <60s urgency styling and expiry handling.
  - `ShowtimeSeatPage`: integrates 3D/2D toggle, real-time WS updates (`seats:updated`), optimistic click with server confirmation, `409` conflict toast (`"El campo X acaba de ser apartado por otra persona"`), summary tray showing chosen seats + CRC subtotal, `"Cancelar selección"`, and `"Continuar al pago"` -> `/checkout/:showtimeId`.

- [ ] **Step 1: Implement `TheaterScene3D.tsx` and `TheaterCanvasWrapper.tsx`**
  Ensure every geometry/material created programmatically is memoized and disposed cleanly on unmount, `InstancedMesh` updates instance matrices and colors efficiently without recreating meshes on seat click, and camera bounds stay cleanly inside the room for both Sala 1 (flat) and Sala 2 (curved IMAX).

- [ ] **Step 2: Implement `SeatMap2D.tsx`, `HoldTimerBanner.tsx`, and `ShowtimeSeatPage.tsx`**
  - Support switching smoothly between `Vista 3D` and `Mapa 2D` without losing selection or socket connection.
  - Ensure mobile layout stacks the 3D/2D viewport cleanly above a compact booking drawer/bar with zero horizontal overflow and `>= 44px` tap targets.
  - Wire `App.tsx` route `/funcion/:showtimeId`.

- [ ] **Step 3: Verify TypeScript compilation and Vite production build**
  Run: `npm run typecheck --workspace=@palco/web` and `npm run build --workspace=@palco/web`
  Expected: Zero TS errors and clean production bundle.

- [ ] **Step 4: Commit**
  Commit 3D theater, POV camera, 2D map, hold timer, and `ShowtimeSeatPage`.

---

### Task 8: Checkout in Colones, Digital QR Ticket, Lookup & Full End-to-End Verification

**Files:**
- Create: `apps/web/src/pages/CheckoutPage.tsx`
- Create: `apps/web/src/pages/TicketPage.tsx`
- Create: `apps/web/src/pages/TicketLookupPage.tsx`
- Modify: `apps/web/src/App.tsx` (wire `/checkout/:showtimeId`, `/entrada`, `/entrada/:code`, and 404 fallback)

**Interfaces:**
- Consumes: `api.getShowtimeSeats`, `api.createReservation`, `api.getReservation`, `api.lookupReservation`, `formatCRC`, `calculateSeatPriceCrc`, `HoldTimerBanner`, `qrcode`.
- Produces:
  - `CheckoutPage`: requires active holds for `sessionId` (shows clean expired-hold state with link back to `/funcion/:showtimeId` if empty/expired); displays server-synced `HoldTimerBanner`, per-seat ticket type selector (`General` / `Niño / Adulto Mayor`), live CRC total, validated buyer name + email form, clearly labeled `"Pago simulado de prueba"` panel with `"Simular tarjeta rechazada"` toggle, inline payment-error banner preserving holds for retry, and navigation to `/entrada/:code?t=<accessToken>` on approval.
  - `TicketPage`: reads `?t=` from URL; if missing/invalid (`403`), displays an inline email-confirmation unlock form prefilled with `:code` calling `POST /api/reservations/lookup`; once unlocked, renders the cinema digital pass with scannable QR (`qrcode.toDataURL`), CRC total, `"Imprimir / Guardar PDF"` (`window.print()`), `"Descargar QR (PNG)"`, and `"Volver a cartelera"`.
  - `TicketLookupPage`: `/entrada` form validating code (`PLC-XXXXXX`) + email, calling `POST /api/reservations/lookup`, handling not-found errors clearly, and navigating to `/entrada/:code?t=<accessToken>`.

- [ ] **Step 1: Implement `CheckoutPage.tsx`, `TicketPage.tsx`, `TicketLookupPage.tsx`, and finalize `App.tsx`**
  Ensure every interactive button/form/modal has real working behavior, `Escape` closes any open modal/drawer, and all loading/empty/error states are wired.

- [ ] **Step 2: Run full monorepo test suite, typecheck, and production build**
  Run from `C:\Users\brts2\Desktop\Proyectos\palco`:
  - `npm test`
  - `npm run typecheck`
  - `npm run build`
  Expected: All shared + server tests PASS, zero TS errors, production bundles built cleanly.

- [ ] **Step 3: Live browser verification (desktop & mobile + 2-tab real-time sync)**
  Start `npm run dev` (backend + Vite frontend) and verify in a real browser via DevTools/browser automation:
  1. Cartelera loads 5 movies with local posters and CRC prices; format & date filters update showtimes cleanly; zero console errors.
  2. Enter a showtime -> Sala 3D renders smoothly (screen, rows, VIP/standard/accessible/occupied seats), Orbit controls + camera presets work, clicking a seat holds it in gold with live 7:00 timer.
  3. Activate `"Ver desde mi campo"` (POV) -> camera moves smoothly to the seat looking at the screen, `"Volver a la sala"` exits cleanly.
  4. Toggle `Mapa 2D` -> same selected seat shown; keyboard navigation selects/deselects cleanly.
  5. Open a second tab on the same showtime -> Tab 2 sees Tab 1's held seat as locked in real time; releasing or buying updates Tab 2 immediately without refresh.
  6. Proceed to Checkout -> switch one seat to `Niño / Adulto Mayor` and verify CRC total recalculates -> test `"Simular tarjeta rechazada"` (error shown, seats remain held) -> uncheck and approve payment -> lands on `/entrada/PLC-XXXXXX?t=...` with rendered QR code.
  7. Open `/entrada/PLC-XXXXXX` without `?t=` -> prompts for buyer email -> entering buyer email unlocks ticket; test `/entrada` lookup form; verify mobile viewport (~390px) has zero horizontal overflow and comfortable 44px+ buttons.

- [ ] **Step 4: Commit final Phase 1 milestone**
  Commit checkout, ticket, lookup pages, and any fixes surfaced during verification.
