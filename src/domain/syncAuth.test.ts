import { describe, expect, it } from 'vitest';
import {
  cleanDeviceName,
  deviceLabel,
  formatPairingCode,
  formatRecoveryKey,
  MAX_SECRET_FAILURES_PER_HOUR,
  normalizePairingCode,
  normalizeRecoveryKey,
  secretsLocked,
} from './syncAuth';

const bytes = (fill: (i: number) => number) => Uint8Array.from({ length: 32 }, (_, i) => fill(i));

describe('recovery key', () => {
  it('is five groups of five unambiguous characters', () => {
    const key = formatRecoveryKey(bytes((i) => i * 7));
    expect(key).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/);
    expect(formatRecoveryKey(bytes(() => 0))).toBe('00000-00000-00000-00000-00000');
  });

  it('reads back however it was typed', () => {
    const key = formatRecoveryKey(bytes((i) => i * 13 + 5));
    expect(normalizeRecoveryKey(key)).toBe(key);
    expect(normalizeRecoveryKey(` ${key.toLowerCase().replaceAll('-', ' ')} `)).toBe(key);
    expect(normalizeRecoveryKey('oooo0-iiiil-00000-00000-00000')).toBe('00000-11111-00000-00000-00000');
  });

  it('rejects wrong lengths and letters outside the alphabet', () => {
    expect(normalizeRecoveryKey('00000-00000-00000-00000')).toBeNull();
    expect(normalizeRecoveryKey('00000-00000-00000-00000-0000U')).toBeNull();
    expect(normalizeRecoveryKey('')).toBeNull();
  });
});

describe('pairing code', () => {
  it('is always six digits', () => {
    expect(formatPairingCode(42)).toBe('000042');
    expect(formatPairingCode(4_294_967_295)).toBe('967295');
  });

  it('accepts spaces and dashes when typed', () => {
    expect(normalizePairingCode('123 456')).toBe('123456');
    expect(normalizePairingCode('123-456')).toBe('123456');
    expect(normalizePairingCode('12345')).toBeNull();
    expect(normalizePairingCode('12345a')).toBeNull();
  });
});

describe('secretsLocked', () => {
  it('locks after too many failures within an hour, and unlocks as they age out', () => {
    const now = 10 * 60 * 60 * 1000;
    const recent = Array.from({ length: MAX_SECRET_FAILURES_PER_HOUR }, (_, i) => now - i * 1000);
    expect(secretsLocked(recent, now)).toBe(true);
    expect(secretsLocked(recent.slice(1), now)).toBe(false);
    expect(secretsLocked(recent, now + 60 * 60 * 1000)).toBe(false);
  });
});

describe('device names', () => {
  it('names the device from its browser', () => {
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('iPhone');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('Windows · Edge');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Meowmentum/0.1.0 Chrome/140 Electron/45 Safari/537.36')).toBe('Windows app');
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36')).toBe('Android');
    expect(deviceLabel('')).toBe('Browser');
  });

  it('cleans names sent to the server', () => {
    expect(cleanDeviceName('  iPhone  ')).toBe('iPhone');
    expect(cleanDeviceName('')).toBe('Device');
    expect(cleanDeviceName(42)).toBe('Device');
    expect(cleanDeviceName('x'.repeat(100))).toHaveLength(40);
  });
});
