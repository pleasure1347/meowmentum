import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_PAIRING_FAILURES, MAX_SECRET_FAILURES_PER_HOUR, PAIRING_TTL_MS } from '../../src/domain/syncAuth';
import { nodeSql } from '../../src/test/nodeSql';
import { StoreError, SyncStore } from './store';

const SETUP = 'setup-code-from-wrangler';
let now: number;
let store: SyncStore;

beforeEach(() => {
  now = 1_800_000_000_000;
  store = new SyncStore(nodeSql(), { now: () => now, randomBytes: (n) => new Uint8Array(randomBytes(n)) });
});

const code = async (p: Promise<unknown> | (() => unknown)) => {
  try {
    await (typeof p === 'function' ? p() : p);
  } catch (e) {
    return e instanceof StoreError ? e.code : String(e);
  }
  return 'ok';
};

describe('setting up', () => {
  it('the setup code opens the store once and gives a recovery key', async () => {
    expect(store.isSetUp()).toBe(false);
    expect(await code(store.setUp('wrong', SETUP, 'PC'))).toBe('bad-setup');
    expect(await code(store.setUp(SETUP, undefined, 'PC'))).toBe('bad-setup');
    const first = await store.setUp(` ${SETUP} `, SETUP, 'Windows · Edge');
    expect(first.recoveryKey).toMatch(/^([0-9A-Z]{5}-){4}[0-9A-Z]{5}$/);
    expect(store.isSetUp()).toBe(true);
    expect(await store.authenticate(first.token)).toMatchObject({ id: first.deviceId, name: 'Windows · Edge' });
    expect(await code(store.setUp(SETUP, SETUP, 'PC'))).toBe('already-set-up');
  });

  it('nothing but setup works before it', async () => {
    expect(await code(store.recover('00000-00000-00000-00000-00000', 'x'))).toBe('not-set-up');
    expect(await code(store.finishPairing('123456', 'x'))).toBe('not-set-up');
  });
});

describe('devices', () => {
  it('pairs a second device with a one-time code', async () => {
    const pc = await store.setUp(SETUP, SETUP, 'PC');
    const { code: pairing, expiresAt } = store.startPairing();
    expect(pairing).toMatch(/^\d{6}$/);
    expect(expiresAt).toBe(now + PAIRING_TTL_MS);

    const phone = await store.finishPairing(`${pairing.slice(0, 3)} ${pairing.slice(3)}`, 'iPhone');
    expect(phone.storeId).toBe(pc.storeId);
    expect(phone.token).not.toBe(pc.token);
    expect(await store.authenticate(phone.token)).toMatchObject({ name: 'iPhone' });
    // Used up.
    expect(await code(store.finishPairing(pairing, 'iPad'))).toBe('bad-code');
    expect(store.listDevices().map((d) => d.name)).toEqual(['PC', 'iPhone']);
  });

  it('a pairing code expires, and too many wrong guesses cancel it', async () => {
    await store.setUp(SETUP, SETUP, 'PC');
    const first = store.startPairing().code;
    now += PAIRING_TTL_MS + 1;
    expect(await code(store.finishPairing(first, 'iPhone'))).toBe('bad-code');

    const second = store.startPairing().code;
    const wrong = second === '000000' ? '111111' : '000000';
    for (let i = 0; i < MAX_PAIRING_FAILURES; i++) expect(await code(store.finishPairing(wrong, 'x'))).toBe('bad-code');
    expect(await code(store.finishPairing(second, 'iPhone'))).toBe('bad-code');
  });

  it('the recovery key signs a device in; a new key replaces the old one', async () => {
    const { recoveryKey } = await store.setUp(SETUP, SETUP, 'PC');
    const phone = await store.recover(recoveryKey.toLowerCase().replaceAll('-', ' '), 'iPhone');
    expect(await store.authenticate(phone.token)).not.toBeNull();

    const next = await store.rotateRecoveryKey();
    expect(await code(store.recover(recoveryKey, 'x'))).toBe('bad-key');
    expect(await code(store.recover(next, 'iPad'))).toBe('ok');
  });

  it('locks recovery for an hour after too many wrong keys', async () => {
    const { recoveryKey } = await store.setUp(SETUP, SETUP, 'PC');
    for (let i = 0; i < MAX_SECRET_FAILURES_PER_HOUR; i++) expect(await code(store.recover('00000-00000-00000-00000-00000', 'x'))).toBe('bad-key');
    expect(await code(store.recover(recoveryKey, 'x'))).toBe('locked');
    now += 60 * 60 * 1000;
    expect(await code(store.recover(recoveryKey, 'x'))).toBe('ok');
  });

  it('a removed device can no longer get in', async () => {
    await store.setUp(SETUP, SETUP, 'PC');
    const phone = await store.finishPairing(store.startPairing().code, 'iPhone');
    store.removeDevice(phone.deviceId);
    expect(await store.authenticate(phone.token)).toBeNull();
    expect(await store.authenticate('not-a-real-token-at-all-000')).toBeNull();
    expect(await store.authenticate(42)).toBeNull();
  });
});

describe('rows', () => {
  const row = (id: string, updated_at: number, name = id) => ({ tbl: 'habits', id, data: { id, name, updatedAt: updated_at }, updated_at });

  it('keeps the newest copy and numbers every accepted write', () => {
    expect(store.hasRecords()).toBe(false);
    expect(store.push([row('a', 5), row('b', 5)])).toBe(2);
    expect(store.push([row('a', 4, 'older'), row('b', 5, 'same')])).toBe(0);
    expect(store.push([row('a', 9, 'newer')])).toBe(1);
    expect(store.hasRecords()).toBe(true);

    expect(store.pull(0, 100).map((r) => [r.id, r.rev, (r.data as { name: string }).name])).toEqual([
      ['b', 2, 'b'],
      ['a', 3, 'newer'],
    ]);
    expect(store.pull(2, 100).map((r) => r.id)).toEqual(['a']);
    expect(store.pull(0, 1).map((r) => r.id)).toEqual(['b']);
  });

  it('rejects anything that is not a row', () => {
    const bad = [
      [{ ...row('a', 1), tbl: 'no such/table' }],
      [{ ...row('a', 1), id: '' }],
      [{ ...row('a', 1), updated_at: 'soon' }],
      [{ ...row('a', 1), data: [1] }],
      [{ ...row('a', 1), data: { blob: 'x'.repeat(70_000) } }],
      'rows',
    ];
    for (const rows of bad) expect(() => store.push(rows)).toThrow(StoreError);
    expect(store.hasRecords()).toBe(false);
  });
});
