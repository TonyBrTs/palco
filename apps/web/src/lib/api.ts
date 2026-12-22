import type {
  CreateReservationInput,
  MovieSummary,
  ReservationDetail,
  ShowtimeSeatsResponse,
} from '@palco/shared';
import { getSessionId } from './session.js';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errObj = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(
      res.status,
      errObj?.code ?? 'REQUEST_FAILED',
      errObj?.message ?? 'No pudimos completar la solicitud. Intenta nuevamente.'
    );
  }

  return data as T;
}

export const api = {
  getMovies(filters?: { date?: string; format?: string }): Promise<{ serverTime: string; movies: MovieSummary[] }> {
    const params = new URLSearchParams();
    if (filters?.date) params.set('date', filters.date);
    if (filters?.format && filters.format !== 'ALL') params.set('format', filters.format);
    const qs = params.toString();
    return requestJson(`/api/movies${qs ? `?${qs}` : ''}`);
  },

  getShowtimeSeats(showtimeId: number): Promise<ShowtimeSeatsResponse> {
    return requestJson(`/api/showtimes/${showtimeId}/seats`, {
      headers: { 'X-Session-Id': getSessionId() },
    });
  },

  acquireHold(
    showtimeId: number,
    seatId: number
  ): Promise<{ seatId: number; seatCode: string; expiresAt: string; heldSeatIds: number[]; serverTime: string }> {
    return requestJson(`/api/showtimes/${showtimeId}/holds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: getSessionId(), seatId }),
    });
  },

  releaseHold(showtimeId: number, seatId: number): Promise<{ released: boolean; seatId: number }> {
    return requestJson(`/api/showtimes/${showtimeId}/holds/${seatId}`, {
      method: 'DELETE',
      headers: { 'X-Session-Id': getSessionId() },
    });
  },

  releaseAllHolds(showtimeId: number): Promise<{ releasedSeatIds: number[] }> {
    return requestJson(`/api/showtimes/${showtimeId}/holds`, {
      method: 'DELETE',
      headers: { 'X-Session-Id': getSessionId() },
      keepalive: true,
    });
  },

  releaseAllHoldsOnExit(showtimeId: number, sessionId: string): void {
    const url = `/api/showtimes/${showtimeId}/holds/release`;
    const payload = JSON.stringify({ sessionId });
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const sent = navigator.sendBeacon(url, blob);
      if (sent) return;
    }
    void fetch(`/api/showtimes/${showtimeId}/holds`, {
      method: 'DELETE',
      headers: { 'X-Session-Id': sessionId },
      keepalive: true,
    }).catch(() => {
      // Best-effort release on unload/exit
    });
  },

  createReservation(input: Omit<CreateReservationInput, 'sessionId'>): Promise<ReservationDetail> {
    return requestJson('/api/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...input,
        sessionId: getSessionId(),
      }),
    });
  },

  lookupReservation(code: string, email: string): Promise<{ code: string; accessToken: string }> {
    return requestJson('/api/reservations/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, email }),
    });
  },

  getReservation(code: string, accessToken: string | null): Promise<ReservationDetail> {
    const headers: Record<string, string> = {};
    if (accessToken) {
      headers['X-Reservation-Token'] = accessToken;
    }
    return requestJson(`/api/reservations/${encodeURIComponent(code)}`, { headers });
  },
};
