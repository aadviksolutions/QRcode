import crypto from 'crypto';

/**
 * Generates an unpredictable, URL-safe cryptographic tracking token (192-bit entropy).
 */
export function generateSecureToken(byteLength = 24): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

/**
 * SHA-256 hash of a raw token for safe database storage (never store raw customer access tokens).
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Generates a human-friendly unique order number using IST date + random alphanumeric suffix.
 * Example: VG-261208-A7K9
 */
export function generateOrderNumber(now: Date = new Date()): string {
  const istParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const yy = istParts.find((p) => p.type === 'year')?.value ?? '26';
  const mm = istParts.find((p) => p.type === 'month')?.value ?? '01';
  const dd = istParts.find((p) => p.type === 'day')?.value ?? '01';

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }

  return `VG-${yy}${mm}${dd}-${suffix}`;
}
