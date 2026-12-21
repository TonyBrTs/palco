import crypto from 'node:crypto';

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateReservationCode(): string {
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `PLC-${suffix}`;
}

export function generateAccessToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function signQrPayload(code: string, showtimeId: number, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`v1:${code}:${showtimeId}`)
    .digest('hex')
    .slice(0, 32);
}

export function buildQrString(code: string, showtimeId: number, signature: string): string {
  return `v1:${code}:${showtimeId}:${signature}`;
}

export function verifyQrSignature(
  code: string,
  showtimeId: number,
  providedSignature: string,
  secret: string
): boolean {
  if (!providedSignature || typeof providedSignature !== 'string') {
    return false;
  }
  const expected = signQrPayload(code, showtimeId, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(providedSignature, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}
