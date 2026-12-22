export type SeatType = 'standard' | 'vip' | 'accessible';

export type SeatStatus = 'available' | 'mine' | 'held' | 'sold' | 'disabled';

export type TicketType = 'general' | 'reduced';

export type ShowtimeFormat = '2D' | '3D' | 'IMAX';

export type ReservationStatus = 'confirmed' | 'cancelled';

export interface HallLayoutConfig {
  screenWidth: number;
  screenHeight: number;
  screenDistanceZ: number;
  rowSpacing: number;
  seatSpacing: number;
  rowElevationStep: number;
  aisleAfterCols: number[];
  aisleWidth: number;
  curveAngleDeg: number;
  crossAisleAfterRows?: number[];
  crossAisleDepth?: number;
  companionSeatCodes?: string[];
}

export interface SeatPlacement {
  rowIndex: number;
  colIndex: number;
  totalCols: number;
}

export interface SeatTransform3D {
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

export interface ShowtimeSummary {
  id: number;
  movieId: number;
  hallId: number;
  hallCode: string;
  hallName: string;
  startsAt: string;
  format: ShowtimeFormat;
  basePriceCrc: number;
  currency: 'CRC';
  totalSeats: number;
  availableSeats: number;
}

export interface MovieSummary {
  id: number;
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
  showtimes: ShowtimeSummary[];
}

export type MovieDetail = MovieSummary;

export interface SeatWithStatus {
  id: number;
  rowLabel: string;
  colNumber: number;
  code: string;
  gridX: number;
  gridY: number;
  seatType: SeatType;
  priceMultiplier: number;
  priceCrc: number;
  status: SeatStatus;
}

export interface ShowtimeSeatsResponse {
  serverTime: string;
  holdExpiresAt: string | null;
  showtime: {
    id: number;
    startsAt: string;
    format: ShowtimeFormat;
    basePriceCrc: number;
    currency: 'CRC';
  };
  movie: {
    id: number;
    slug: string;
    title: string;
    rating: string;
    durationMinutes: number;
    language: string;
    posterKey: string;
  };
  hall: {
    id: number;
    code: string;
    name: string;
    rowsCount: number;
    colsCount: number;
    layout: HallLayoutConfig;
  };
  seats: SeatWithStatus[];
}

export interface ReservationSeatDetail {
  seatId: number;
  code: string;
  rowLabel: string;
  colNumber: number;
  seatType: SeatType;
  ticketType: TicketType;
  unitPriceCrc: number;
}

export interface ReservationDetail {
  code: string;
  accessToken?: string;
  status: ReservationStatus;
  createdAt: string;
  buyerName: string;
  buyerEmail: string;
  totalCrc: number;
  currency: 'CRC';
  paymentProvider: string;
  paymentRef: string;
  qrPayload: string;
  qrSignature: string;
  showtime: {
    id: number;
    startsAt: string;
    format: ShowtimeFormat;
    hallName: string;
    hallCode: string;
  };
  movie: {
    title: string;
    rating: string;
    durationMinutes: number;
    language: string;
    posterKey: string;
  };
  seats: ReservationSeatDetail[];
}

export interface QrVerifyResponse {
  valid: boolean;
  code: string;
  status?: ReservationStatus;
  showtimeId?: number;
  startsAt?: string;
  hallName?: string;
  movieTitle?: string;
  seatCodes?: string[];
  reason?: string;
}

export interface WsSeatChange {
  seatId: number;
  status: 'available' | 'held' | 'sold';
  expiresAt?: string;
}

export type WsServerEvent =
  | {
      type: 'seats:updated';
      showtimeId: number;
      serverTime: string;
      changes: WsSeatChange[];
    }
  | {
      type: 'ws:connected';
      showtimeId: number;
      serverTime: string;
    };
