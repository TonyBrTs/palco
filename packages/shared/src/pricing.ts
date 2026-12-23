import type { TicketType } from './types.js';

export const CURRENCY = 'CRC' as const;
export const HOLD_TTL_SECONDS = 300;
export const MAX_SEATS_PER_ORDER = 8;

export const TICKET_TYPE_MULTIPLIERS: Record<TicketType, number> = {
  general: 1,
  reduced: 0.8,
};

export const TICKET_TYPE_LABELS: Record<TicketType, string> = {
  general: 'General',
  reduced: 'Niño / Adulto Mayor',
};

export function formatCRC(amountCrc: number): string {
  const rounded = Math.round(amountCrc);
  return `₡${rounded.toLocaleString('en-US')}`;
}

export function calculateSeatPriceCrc(
  basePriceCrc: number,
  seatMultiplier: number,
  ticketType: TicketType = 'general'
): number {
  const typeMultiplier = TICKET_TYPE_MULTIPLIERS[ticketType];
  return Math.round(basePriceCrc * seatMultiplier * typeMultiplier);
}

// Costa Rica uses UTC-6 year-round without DST
export function toCostaRicaDateKey(isoString: string): string {
  const ms = Date.parse(isoString);
  const crMs = ms - 6 * 60 * 60 * 1000;
  return new Date(crMs).toISOString().slice(0, 10);
}
