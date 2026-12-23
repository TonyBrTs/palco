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

  verifyReservationQr(
    code: string,
    sig: string
  ): Promise<{
    valid: boolean;
    reason?: string;
    reservation?: {
      code: string;
      status: string;
      buyerName: string;
      movieTitle: string;
      hallName: string;
      startsAt: string;
      format: string;
      seats: string[];
    };
  }> {
    const params = new URLSearchParams({ sig });
    return requestJson(`/api/reservations/${encodeURIComponent(code)}/verify?${params.toString()}`);
  },
};

export interface AdminOverviewResponse {
  serverTime: string;
  metrics: {
    confirmedRevenueCrc: number;
    confirmedReservations: number;
    cancelledReservations: number;
    ticketsSold: number;
    activeHolds: number;
    moviesCount: number;
    hallsCount: number;
    upcomingShowtimes: number;
  };
  halls: Array<{
    id: number;
    code: string;
    name: string;
    totalSeats: number;
    showtimesCount: number;
    soldSeats: number;
    activeHolds: number;
    occupancyPct: number;
  }>;
  movies: Array<{
    id: number;
    slug: string;
    title: string;
    genre: string;
    rating: string;
    durationMinutes: number;
    language: string;
    releaseYear: number;
    posterKey: string;
    inkColor: string;
    showtimesCount: number;
    ticketsSold: number;
    revenueCrc: number;
  }>;
}

export interface AdminShowtimeItem {
  id: number;
  movieId: number;
  movieTitle: string;
  movieSlug: string;
  hallId: number;
  hallName: string;
  hallCode: string;
  startsAt: string;
  format: '2D' | '3D' | 'IMAX';
  basePriceCrc: number;
  totalSeats: number;
  soldSeats: number;
  activeHolds: number;
  availableSeats: number;
}

export interface AdminReservationItem {
  code: string;
  accessToken: string;
  status: 'confirmed' | 'cancelled';
  buyerName: string;
  buyerEmail: string;
  totalCrc: number;
  createdAt: string;
  showtimeId: number;
  startsAt: string;
  format: '2D' | '3D' | 'IMAX';
  movieTitle: string;
  hallName: string;
  seats: string[];
  qrSignature: string;
}

export const adminApi = {
  getAuthStatus(adminKey?: string): Promise<{ authenticated: boolean; demoMode: boolean }> {
    const headers: Record<string, string> = {};
    if (adminKey) headers['x-admin-key'] = adminKey;
    return requestJson('/api/admin/auth/status', { headers });
  },

  getOverview(adminKey: string): Promise<AdminOverviewResponse> {
    return requestJson('/api/admin/overview', {
      headers: { 'x-admin-key': adminKey },
    });
  },

  listShowtimes(adminKey: string): Promise<{ serverTime: string; showtimes: AdminShowtimeItem[] }> {
    return requestJson('/api/admin/showtimes', {
      headers: { 'x-admin-key': adminKey },
    });
  },

  createShowtime(
    adminKey: string,
    payload: {
      movieId: number;
      hallId: number;
      startsAt: string;
      format: '2D' | '3D' | 'IMAX';
      basePriceCrc: number;
    }
  ): Promise<{ id: number }> {
    return requestJson('/api/admin/showtimes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': adminKey },
      body: JSON.stringify(payload),
    });
  },

  deleteShowtime(adminKey: string, showtimeId: number): Promise<{ deleted: true }> {
    return requestJson(`/api/admin/showtimes/${showtimeId}`, {
      method: 'DELETE',
      headers: { 'x-admin-key': adminKey },
    });
  },

  createMovie(
    adminKey: string,
    payload: {
      title: string;
      synopsis: string;
      genre: string;
      rating: string;
      durationMinutes: number;
      language: string;
      releaseYear: number;
      inkColor: string;
    }
  ): Promise<{ id: number; slug: string; title: string }> {
    return requestJson('/api/admin/movies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': adminKey },
      body: JSON.stringify(payload),
    });
  },

  deleteMovie(adminKey: string, movieId: number): Promise<{ deleted: true }> {
    return requestJson(`/api/admin/movies/${movieId}`, {
      method: 'DELETE',
      headers: { 'x-admin-key': adminKey },
    });
  },

  listReservations(
    adminKey: string,
    filters?: { status?: string; q?: string }
  ): Promise<{ serverTime: string; reservations: AdminReservationItem[] }> {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString();
    return requestJson(`/api/admin/reservations${qs ? `?${qs}` : ''}`, {
      headers: { 'x-admin-key': adminKey },
    });
  },

  cancelReservation(
    adminKey: string,
    code: string
  ): Promise<{ code: string; showtimeId: number; releasedSeatIds: number[] }> {
    return requestJson(`/api/admin/reservations/${encodeURIComponent(code)}/cancel`, {
      method: 'POST',
      headers: { 'x-admin-key': adminKey },
    });
  },

  purgeExpiredHolds(adminKey: string): Promise<{ purgedCount: number }> {
    return requestJson('/api/admin/holds/purge', {
      method: 'POST',
      headers: { 'x-admin-key': adminKey },
    });
  },
};
