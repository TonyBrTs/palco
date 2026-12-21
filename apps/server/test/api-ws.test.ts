import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { MovieSummary, ReservationDetail, ShowtimeSeatsResponse, WsServerEvent } from '@palco/shared';
import { buildServer, type BuiltServer } from '../src/app.js';

function waitForWsEvent(
  ws: WebSocket,
  predicate: (event: WsServerEvent) => boolean,
  timeoutMs = 3000
): Promise<WsServerEvent> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for WebSocket event'));
    }, timeoutMs);

    const onMessage = (raw: WebSocket.RawData) => {
      try {
        const parsed = JSON.parse(raw.toString()) as WsServerEvent;
        if (predicate(parsed)) {
          cleanup();
          resolve(parsed);
        }
      } catch {
        // Ignore malformed message
      }
    };

    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };

    const cleanup = () => {
      clearTimeout(timer);
      ws.off('message', onMessage);
      ws.off('error', onError);
    };

    ws.on('message', onMessage);
    ws.on('error', onError);
  });
}

describe('Fastify REST API & WebSocket live sync', () => {
  let server: BuiltServer | null = null;

  afterEach(async () => {
    if (server) {
      await server.closeAll();
      server = null;
    }
  });

  it('runs full booking lifecycle over HTTP with real-time WS broadcasts and token-gated ticket security', async () => {
    server = await buildServer({
      dbPath: ':memory:',
      qrSecret: 'integration-secret',
      cleanupIntervalMs: 60_000,
    });
    const address = await server.app.listen({ port: 0, host: '127.0.0.1' });
    const wsBase = address.replace(/^http/, 'ws');

    // 1. Health check
    const healthRes = await fetch(`${address}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; serverTime: string };
    expect(health.ok).toBe(true);
    expect(health.serverTime).toBeTruthy();

    // 2. Catalog + Showtime seats
    const moviesRes = await fetch(`${address}/api/movies`);
    expect(moviesRes.status).toBe(200);
    const moviesData = (await moviesRes.json()) as { movies: MovieSummary[] };
    expect(moviesData.movies).toHaveLength(5);
    const showtimeId = moviesData.movies[0].showtimes[0].id;

    const sessionA = '11111111-1111-4111-8111-111111111111';
    const sessionB = '22222222-2222-4222-8222-222222222222';

    const seatsRes = await fetch(`${address}/api/showtimes/${showtimeId}/seats`, {
      headers: { 'X-Session-Id': sessionA },
    });
    expect(seatsRes.status).toBe(200);
    const seatsPayload = (await seatsRes.json()) as ShowtimeSeatsResponse;
    const freeSeat = seatsPayload.seats.find((s) => s.status === 'available')!;

    // 3. Connect WS subscriber and verify real-time hold + conflict + purchase broadcast
    const ws = new WebSocket(`${wsBase}/ws?showtimeId=${showtimeId}`);
    await waitForWsEvent(ws, (e) => e.type === 'ws:connected');

    const heldEventPromise = waitForWsEvent(
      ws,
      (e) =>
        e.type === 'seats:updated' &&
        e.changes.some((c) => c.seatId === freeSeat.id && c.status === 'held')
    );

    const holdA = await fetch(`${address}/api/showtimes/${showtimeId}/holds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: sessionA, seatId: freeSeat.id }),
    });
    expect(holdA.status).toBe(200);
    const heldEvent = await heldEventPromise;
    expect(heldEvent.type).toBe('seats:updated');
    if (heldEvent.type === 'seats:updated') {
      // Critical security check: raw sessionId must NEVER leak over WebSocket
      expect('heldBySessionId' in heldEvent.changes[0]).toBe(false);
    }

    // Parallel race on a second free seat: Promise.all -> exactly 1 x 200 and 1 x 409
    const raceSeat = seatsPayload.seats.find((s) => s.status === 'available' && s.id !== freeSeat.id)!;
    const [raceRes1, raceRes2] = await Promise.all([
      fetch(`${address}/api/showtimes/${showtimeId}/holds`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sessionA, seatId: raceSeat.id }),
      }),
      fetch(`${address}/api/showtimes/${showtimeId}/holds`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sessionB, seatId: raceSeat.id }),
      }),
    ]);
    expect([raceRes1.status, raceRes2.status].sort()).toEqual([200, 409]);

    // Release the raced seat via X-Session-Id header (not query string) and confirm WS available broadcast
    const winnerSession = raceRes1.status === 200 ? sessionA : sessionB;
    const releasedPromise = waitForWsEvent(
      ws,
      (e) =>
        e.type === 'seats:updated' &&
        e.changes.some((c) => c.seatId === raceSeat.id && c.status === 'available')
    );
    const delRes = await fetch(`${address}/api/showtimes/${showtimeId}/holds/${raceSeat.id}`, {
      method: 'DELETE',
      headers: { 'X-Session-Id': winnerSession },
    });
    expect(delRes.status).toBe(200);
    await releasedPromise;

    // Concurrent session B rejected with 409 on first held seat
    const holdB = await fetch(`${address}/api/showtimes/${showtimeId}/holds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: sessionB, seatId: freeSeat.id }),
    });
    expect(holdB.status).toBe(409);

    // 4. Simulated payment failure returns 402 and preserves hold; retry confirms reservation
    const declinedRes = await fetch(`${address}/api/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        showtimeId,
        sessionId: sessionA,
        buyerName: 'Sofía Solís',
        buyerEmail: 'Sofia@Example.com',
        seats: [{ seatId: freeSeat.id, ticketType: 'general' }],
        simulateFailure: true,
      }),
    });
    expect(declinedRes.status).toBe(402);

    const soldEventPromise = waitForWsEvent(
      ws,
      (e) =>
        e.type === 'seats:updated' &&
        e.changes.some((c) => c.seatId === freeSeat.id && c.status === 'sold')
    );

    const reserveRes = await fetch(`${address}/api/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        showtimeId,
        sessionId: sessionA,
        buyerName: 'Sofía Solís',
        buyerEmail: 'Sofia@Example.com',
        seats: [{ seatId: freeSeat.id, ticketType: 'general' }],
      }),
    });
    expect(reserveRes.status).toBe(201);
    const reservation = (await reserveRes.json()) as ReservationDetail;
    expect(reservation.currency).toBe('CRC');
    expect(reservation.accessToken).toBeTruthy();
    await soldEventPromise;

    // 5. Ticket access boundary (missing & wrong token -> 403) & QR verify (valid + tampered)
    const unauthRes = await fetch(`${address}/api/reservations/${reservation.code}`);
    expect(unauthRes.status).toBe(403);

    const wrongTokenRes = await fetch(`${address}/api/reservations/${reservation.code}?t=invalid-token`);
    expect(wrongTokenRes.status).toBe(403);

    const authRes = await fetch(
      `${address}/api/reservations/${reservation.code}?t=${encodeURIComponent(reservation.accessToken!)}`
    );
    expect(authRes.status).toBe(200);

    const lookupRes = await fetch(`${address}/api/reservations/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: reservation.code.toLowerCase(), email: '  SOFIA@EXAMPLE.COM ' }),
    });
    expect(lookupRes.status).toBe(200);
    const lookupBody = (await lookupRes.json()) as { code: string; accessToken: string };
    expect(lookupBody.accessToken).toBe(reservation.accessToken);

    const verifyRes = await fetch(
      `${address}/api/reservations/${reservation.code}/verify?sig=${encodeURIComponent(reservation.qrSignature)}`
    );
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as Record<string, unknown>;
    expect(verifyBody.valid).toBe(true);
    expect('buyerEmail' in verifyBody).toBe(false);

    const tamperedSig = (reservation.qrSignature[0] === 'a' ? 'b' : 'a') + reservation.qrSignature.slice(1);
    const tamperedRes = await fetch(
      `${address}/api/reservations/${reservation.code}/verify?sig=${encodeURIComponent(tamperedSig)}`
    );
    expect(tamperedRes.status).toBe(200);
    const tamperedBody = (await tamperedRes.json()) as Record<string, unknown>;
    expect(tamperedBody.valid).toBe(false);

    ws.close();
  });
});
