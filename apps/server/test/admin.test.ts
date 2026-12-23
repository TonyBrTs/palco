import { describe, expect, it } from 'vitest';
import { buildServer } from '../src/app.js';

describe('admin API', () => {
  it('protects admin routes with x-admin-key and exposes live metrics, CRUD, and reservation cancellation', async () => {
    const built = await buildServer({
      dbPath: ':memory:',
      qrSecret: 'test-qr-secret',
      adminKey: 'secret-pin-999',
    });

    try {
      // Unauthenticated request fails with 401
      const unauth = await built.app.inject({ method: 'GET', url: '/api/admin/overview' });
      expect(unauth.statusCode).toBe(401);

      const headers = { 'x-admin-key': 'secret-pin-999' };

      // Overview returns real seeded counts
      const overviewRes = await built.app.inject({
        method: 'GET',
        url: '/api/admin/overview',
        headers,
      });
      expect(overviewRes.statusCode).toBe(200);
      const overview = overviewRes.json();
      expect(overview.metrics.moviesCount).toBe(5);
      expect(overview.metrics.hallsCount).toBe(3);
      expect(overview.halls).toHaveLength(3);

      // Create a new movie
      const movieRes = await built.app.inject({
        method: 'POST',
        url: '/api/admin/movies',
        headers,
        payload: {
          title: 'Cine de Prueba',
          synopsis: 'Una historia breve creada desde el panel de administración de PALCO.',
          genre: 'Drama',
          rating: 'TP',
          durationMinutes: 105,
          language: 'Español',
          releaseYear: 2026,
        },
      });
      expect(movieRes.statusCode).toBe(201);
      const createdMovie = movieRes.json();
      expect(createdMovie.slug).toBe('cine-de-prueba');

      // Reject scheduling a showtime in the past
      const sala3 = overview.halls.find((h: { code: string }) => h.code === 'SALA-3');
      const pastIso = new Date(Date.now() - 3600 * 1000).toISOString();
      const pastShowtimeRes = await built.app.inject({
        method: 'POST',
        url: '/api/admin/showtimes',
        headers,
        payload: {
          movieId: createdMovie.id,
          hallId: sala3.id,
          startsAt: pastIso,
          format: '2D',
          basePriceCrc: 4000,
        },
      });
      expect(pastShowtimeRes.statusCode).toBe(400);

      // Schedule a new showtime for that movie in Sala 3
      const futureIso = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
      const showtimeRes = await built.app.inject({
        method: 'POST',
        url: '/api/admin/showtimes',
        headers,
        payload: {
          movieId: createdMovie.id,
          hallId: sala3.id,
          startsAt: futureIso,
          format: 'IMAX',
          basePriceCrc: 5200,
        },
      });
      expect(showtimeRes.statusCode).toBe(201);
      const createdShowtime = showtimeRes.json();

      // Hold and confirm a reservation on that showtime
      const sessionId = '11111111-1111-4111-8111-111111111111';
      const seatsRes = await built.app.inject({
        method: 'GET',
        url: `/api/showtimes/${createdShowtime.id}/seats`,
      });
      const firstSeat = seatsRes.json().seats.find((s: { status: string }) => s.status === 'available');

      const holdRes = await built.app.inject({
        method: 'POST',
        url: `/api/showtimes/${createdShowtime.id}/holds`,
        payload: { sessionId, seatId: firstSeat.id },
      });
      expect(holdRes.statusCode).toBe(200);

      const reserveRes = await built.app.inject({
        method: 'POST',
        url: '/api/reservations',
        payload: {
          showtimeId: createdShowtime.id,
          sessionId,
          buyerName: 'Carlos Mora',
          buyerEmail: 'carlos@palco.cr',
          seats: [{ seatId: firstSeat.id, ticketType: 'general' }],
        },
      });
      expect(reserveRes.statusCode).toBe(201);
      const reservation = reserveRes.json();

      // Cannot delete showtime with confirmed tickets
      const blockedDelete = await built.app.inject({
        method: 'DELETE',
        url: `/api/admin/showtimes/${createdShowtime.id}`,
        headers,
      });
      expect(blockedDelete.statusCode).toBe(409);

      // Admin cancels reservation -> releases seat back to available
      const cancelRes = await built.app.inject({
        method: 'POST',
        url: `/api/admin/reservations/${reservation.code}/cancel`,
        headers,
      });
      expect(cancelRes.statusCode).toBe(200);
      expect(cancelRes.json().releasedSeatIds).toEqual([firstSeat.id]);

      const seatsAfterCancel = await built.app.inject({
        method: 'GET',
        url: `/api/showtimes/${createdShowtime.id}/seats`,
      });
      const updatedSeat = seatsAfterCancel
        .json()
        .seats.find((s: { id: number }) => s.id === firstSeat.id);
      expect(updatedSeat.status).toBe('available');

      // Now deleting the empty showtime and movie succeeds cleanly
      const delShowtime = await built.app.inject({
        method: 'DELETE',
        url: `/api/admin/showtimes/${createdShowtime.id}`,
        headers,
      });
      expect(delShowtime.statusCode).toBe(200);

      const delMovie = await built.app.inject({
        method: 'DELETE',
        url: `/api/admin/movies/${createdMovie.id}`,
        headers,
      });
      expect(delMovie.statusCode).toBe(200);
    } finally {
      await built.closeAll();
    }
  });
});
