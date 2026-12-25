/**
 * Signing devices in to sync (SPEC §14, step 2b), without email or passwords:
 * - the first device opens the store with a one-time setup code and receives
 *   a recovery key, which the owner keeps safe
 * - a signed-in device shows a 6-digit pairing code; another device enters it
 *   within 10 minutes to join
 * - the recovery key signs a device in when no signed-in device is at hand
 * Each device then holds its own random token; the server stores only hashes.
 */

/** Crockford base32: no I, L, O or U, so a key read aloud or copied by hand survives. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const RECOVERY_GROUPS = 5;
export const RECOVERY_GROUP_LEN = 5;
const RECOVERY_LEN = RECOVERY_GROUPS * RECOVERY_GROUP_LEN; // 25 characters = 125 bits

export const PAIRING_TTL_MS = 10 * 60 * 1000;
/** Wrong pairing codes allowed before every open code is cancelled. */
export const MAX_PAIRING_FAILURES = 5;
/** Wrong recovery keys or setup codes allowed per hour. */
export const MAX_SECRET_FAILURES_PER_HOUR = 10;
const HOUR_MS = 60 * 60 * 1000;

/** `XXXXX-XXXXX-XXXXX-XXXXX-XXXXX` from random bytes (one character per byte, 5 bits each). */
export function formatRecoveryKey(bytes: Uint8Array): string {
  if (bytes.length < RECOVERY_LEN) throw new Error('need more random bytes');
  const chars = Array.from(bytes.subarray(0, RECOVERY_LEN), (b) => ALPHABET[b & 31]!);
  const groups: string[] = [];
  for (let i = 0; i < RECOVERY_LEN; i += RECOVERY_GROUP_LEN) groups.push(chars.slice(i, i + RECOVERY_GROUP_LEN).join(''));
  return groups.join('-');
}

/**
 * The key as typed: case, spaces and dashes don't matter, and the look-alikes
 * O / I / L read as 0 / 1 / 1. Null if it can't be a recovery key.
 */
export function normalizeRecoveryKey(input: string): string | null {
  const clean = input
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (clean.length !== RECOVERY_LEN || [...clean].some((c) => !ALPHABET.includes(c))) return null;
  return formatRecoveryKey(Uint8Array.from(clean, (c) => ALPHABET.indexOf(c)));
}

/** A 6-digit pairing code from a random 32-bit number (bias is negligible at this size). */
export function formatPairingCode(random: number): string {
  return String(random % 1_000_000).padStart(6, '0');
}

export function normalizePairingCode(input: string): string | null {
  const digits = input.replace(/[\s-]+/g, '');
  return /^\d{6}$/.test(digits) ? digits : null;
}

/** Too many wrong recovery keys / setup codes in the last hour? */
export function secretsLocked(failureTimes: readonly number[], now: number): boolean {
  return failureTimes.filter((t) => now - t < HOUR_MS).length >= MAX_SECRET_FAILURES_PER_HOUR;
}

/** A name for the device, shown in the device list. */
export function deviceLabel(userAgent: string): string {
  if (/iPhone/.test(userAgent)) return 'iPhone';
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && /Mobile\//.test(userAgent))) return 'iPad';
  if (/Android/.test(userAgent)) return 'Android';
  if (/Meowmentum\//.test(userAgent) || /Electron\//.test(userAgent)) return 'Windows app';
  const os = /Windows/.test(userAgent) ? 'Windows' : /Macintosh/.test(userAgent) ? 'Mac' : /Linux/.test(userAgent) ? 'Linux' : '';
  const browser = /Edg\//.test(userAgent) ? 'Edge' : /Firefox\//.test(userAgent) ? 'Firefox' : /Chrome\//.test(userAgent) ? 'Chrome' : /Safari\//.test(userAgent) ? 'Safari' : '';
  return [os, browser].filter(Boolean).join(' · ') || 'Browser';
}

export const DEVICE_NAME_MAX = 40;
export const cleanDeviceName = (name: unknown): string =>
  (typeof name === 'string' ? name.trim().slice(0, DEVICE_NAME_MAX) : '') || 'Device';
