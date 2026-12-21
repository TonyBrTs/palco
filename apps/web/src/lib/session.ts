const SESSION_STORAGE_KEY = 'palco:sessionId';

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

// Tab-scoped session ID so opening two browser tabs naturally acts as two independent buyers
export function getSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) {
      return existing;
    }
    const created = generateUuidV4();
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return generateUuidV4();
  }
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

export function toCostaRicaDateKey(isoString: string): string {
  const ms = Date.parse(isoString);
  const crMs = ms - 6 * 60 * 60 * 1000;
  return new Date(crMs).toISOString().slice(0, 10);
}
