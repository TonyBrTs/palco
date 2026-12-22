import { toCostaRicaDateKey } from '@palco/shared';

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Ephemeral in-memory session ID (never persisted in sessionStorage/localStorage)
let currentSessionId: string | null = null;

export function getSessionId(): string {
  if (!currentSessionId) {
    currentSessionId = generateUuidV4();
  }
  return currentSessionId;
}

export function resetSessionId(): string {
  currentSessionId = generateUuidV4();
  return currentSessionId;
}

export function formatCostaRicaTime(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat('es-CR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'America/Costa_Rica',
  }).format(date);
}

export function formatCostaRicaDateLong(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat('es-CR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Costa_Rica',
  }).format(date);
}

export { toCostaRicaDateKey };
