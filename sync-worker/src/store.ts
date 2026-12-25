import {
  cleanDeviceName,
  formatPairingCode,
  formatRecoveryKey,
  MAX_PAIRING_FAILURES,
  normalizePairingCode,
  normalizeRecoveryKey,
  PAIRING_TTL_MS,
  secretsLocked,
} from '../../src/domain/syncAuth';

/**
 * The owner's sync store (SPEC §14, step 2b): devices, pairing codes, and every
 * synced row. Written against a tiny SQL interface so the same code runs in a
 * Cloudflare Durable Object (SQLite) and, in tests, on node:sqlite.
 *
 * Rows: the newest `updated_at` wins, and every accepted write takes the next
 * `rev`, so a device pulls "rev > the last one I saw" (same rules as the local
 * engine in src/db/sync.ts).
 */

export interface Sql {
  all<T>(query: string, ...params: (string | number | null)[]): T[];
  run(query: string, ...params: (string | number | null)[]): void;
  transaction<T>(fn: () => T): T;
}

export interface StoreDeps {
  now: () => number;
  randomBytes: (n: number) => Uint8Array;
}

export interface Session {
  token: string;
  deviceId: string;
  storeId: string;
}

export interface DeviceInfo {
  id: string;
  name: string;
  createdAt: number;
  lastSeenAt: number;
}

export interface IncomingRow {
  tbl: string;
  id: string;
  data: unknown;
  updated_at: number;
}

export interface StoredRow {
  tbl: string;
  id: string;
  data: unknown;
  updated_at: number;
  rev: number;
}

/** Expected failures, sent back to the app as `{ error: code }`. */
export type StoreErrorCode = 'already-set-up' | 'not-set-up' | 'bad-setup' | 'bad-key' | 'bad-code' | 'locked' | 'bad-request';

export class StoreError extends Error {
  constructor(readonly code: StoreErrorCode) {
    super(code);
  }
}

/** Any plain table name: the app decides which tables sync, so a new one needs no server update. */
const TABLE_NAME = /^[A-Za-z]{1,40}$/;
const MAX_ROW_BYTES = 64 * 1024;
const MAX_PUSH_ROWS = 1000;
const SEEN_EVERY_MS = 60_000;

const hex = (bytes: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function sha256(text: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

export class SyncStore {
  constructor(
    private readonly sql: Sql,
    private readonly deps: StoreDeps,
  ) {
    sql.run('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    sql.run(
      'CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL)',
    );
    sql.run('CREATE TABLE IF NOT EXISTS pairing (code TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)');
    sql.run('CREATE TABLE IF NOT EXISTS failures (kind TEXT NOT NULL, at INTEGER NOT NULL)');
    sql.run(
      'CREATE TABLE IF NOT EXISTS records (tbl TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL, rev INTEGER NOT NULL, PRIMARY KEY (tbl, id))',
    );
    sql.run('CREATE INDEX IF NOT EXISTS records_rev ON records (rev)');
  }

  // ---- meta -------------------------------------------------------------

  private meta(key: string): string | null {
    return this.sql.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', key)[0]?.value ?? null;
  }

  private setMeta(key: string, value: string) {
    this.sql.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
  }

  isSetUp(): boolean {
    return this.meta('store_id') !== null;
  }

  /** Random id made at setup; devices key their sync progress by it. */
  storeId(): string | null {
    return this.meta('store_id');
  }

  // ---- signing in ---------------------------------------------------------

  private randomId(bytes = 16) {
    return hex(this.deps.randomBytes(bytes));
  }

  private async newDevice(name: unknown): Promise<Session> {
    const token = b64url(this.deps.randomBytes(32));
    const id = this.randomId();
    const now = this.deps.now();
    this.sql.run(
      'INSERT INTO devices (id, token_hash, name, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)',
      id,
      await sha256(token),
      cleanDeviceName(name),
      now,
      now,
    );
    return { token, deviceId: id, storeId: this.meta('store_id')! };
  }

  private secretFailures(): number[] {
    return this.sql.all<{ at: number }>("SELECT at FROM failures WHERE kind = 'secret'").map((r) => r.at);
  }

  private failSecret(code: StoreErrorCode): never {
    const now = this.deps.now();
    this.sql.run("DELETE FROM failures WHERE kind = 'secret' AND at < ?", now - 60 * 60 * 1000);
    this.sql.run("INSERT INTO failures (kind, at) VALUES ('secret', ?)", now);
    throw new StoreError(code);
  }

  private checkNotLocked() {
    if (secretsLocked(this.secretFailures(), this.deps.now())) throw new StoreError('locked');
  }

  private async newRecoveryKey(): Promise<string> {
    const key = formatRecoveryKey(this.deps.randomBytes(25));
    this.setMeta('recovery_hash', await sha256(key));
    return key;
  }

  /**
   * First device only: the setup code (a Worker secret) opens the store.
   * Returns the device's session and the recovery key, shown once.
   */
  async setUp(setupCode: unknown, expected: string | undefined, deviceName: unknown): Promise<Session & { recoveryKey: string }> {
    if (this.isSetUp()) throw new StoreError('already-set-up');
    this.checkNotLocked();
    if (!expected || typeof setupCode !== 'string' || setupCode.trim() !== expected) this.failSecret('bad-setup');
    this.setMeta('store_id', this.randomId());
    const recoveryKey = await this.newRecoveryKey();
    return { ...(await this.newDevice(deviceName)), recoveryKey };
  }

  async recover(recoveryKey: unknown, deviceName: unknown): Promise<Session> {
    if (!this.isSetUp()) throw new StoreError('not-set-up');
    this.checkNotLocked();
    const key = typeof recoveryKey === 'string' ? normalizeRecoveryKey(recoveryKey) : null;
    if (!key || (await sha256(key)) !== this.meta('recovery_hash')) this.failSecret('bad-key');
    return this.newDevice(deviceName);
  }

  /** A new recovery key from a signed-in device; the old one stops working. */
  rotateRecoveryKey(): Promise<string> {
    return this.newRecoveryKey();
  }

  /** The signed-in device behind a token, or null. */
  async authenticate(token: unknown): Promise<DeviceInfo | null> {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    const row = this.sql.all<{ id: string; name: string; created_at: number; last_seen_at: number }>(
      'SELECT id, name, created_at, last_seen_at FROM devices WHERE token_hash = ?',
      await sha256(token),
    )[0];
    if (!row) return null;
    const now = this.deps.now();
    if (now - row.last_seen_at > SEEN_EVERY_MS) this.sql.run('UPDATE devices SET last_seen_at = ? WHERE id = ?', now, row.id);
    return { id: row.id, name: row.name, createdAt: row.created_at, lastSeenAt: Math.max(row.last_seen_at, now) };
  }

  /** A fresh 6-digit code for adding a device; replaces any open one. */
  startPairing(): { code: string; expiresAt: number } {
    const random = new DataView(this.deps.randomBytes(4).buffer).getUint32(0);
    const code = formatPairingCode(random);
    const expiresAt = this.deps.now() + PAIRING_TTL_MS;
    this.sql.transaction(() => {
      this.sql.run('DELETE FROM pairing');
      this.sql.run("DELETE FROM failures WHERE kind = 'pairing'");
      this.sql.run('INSERT INTO pairing (code, expires_at) VALUES (?, ?)', code, expiresAt);
    });
    return { code, expiresAt };
  }

  /** Join with a pairing code. Too many wrong codes cancel the open one. */
  async finishPairing(input: unknown, deviceName: unknown): Promise<Session> {
    if (!this.isSetUp()) throw new StoreError('not-set-up');
    const code = typeof input === 'string' ? normalizePairingCode(input) : null;
    const open = this.sql.all<{ code: string; expires_at: number }>('SELECT code, expires_at FROM pairing')[0];
    if (!open || open.expires_at < this.deps.now()) throw new StoreError('bad-code');
    if (code !== open.code) {
      this.sql.run("INSERT INTO failures (kind, at) VALUES ('pairing', ?)", this.deps.now());
      const failures = this.sql.all<{ n: number }>("SELECT COUNT(*) AS n FROM failures WHERE kind = 'pairing'")[0]!.n;
      if (failures >= MAX_PAIRING_FAILURES) this.sql.run('DELETE FROM pairing');
      throw new StoreError('bad-code');
    }
    this.sql.run('DELETE FROM pairing');
    return this.newDevice(deviceName);
  }

  listDevices(): DeviceInfo[] {
    return this.sql
      .all<{ id: string; name: string; created_at: number; last_seen_at: number }>('SELECT id, name, created_at, last_seen_at FROM devices ORDER BY created_at')
      .map((r) => ({ id: r.id, name: r.name, createdAt: r.created_at, lastSeenAt: r.last_seen_at }));
  }

  removeDevice(id: string) {
    this.sql.run('DELETE FROM devices WHERE id = ?', id);
  }

  // ---- rows -----------------------------------------------------------------

  /** Keep each incoming row only if it is newer than the stored one. Returns how many were accepted. */
  push(rows: unknown): number {
    if (!Array.isArray(rows) || rows.length > MAX_PUSH_ROWS) throw new StoreError('bad-request');
    const clean = rows.map((r) => {
      const row = r as Partial<IncomingRow>;
      const ok =
        typeof row === 'object' &&
        row !== null &&
        typeof row.tbl === 'string' &&
        TABLE_NAME.test(row.tbl) &&
        typeof row.id === 'string' &&
        row.id.length > 0 &&
        row.id.length <= 200 &&
        typeof row.updated_at === 'number' &&
        Number.isFinite(row.updated_at) &&
        typeof row.data === 'object' &&
        row.data !== null &&
        !Array.isArray(row.data);
      if (!ok) throw new StoreError('bad-request');
      const data = JSON.stringify(row.data);
      if (data.length > MAX_ROW_BYTES) throw new StoreError('bad-request');
      return { tbl: row.tbl!, id: row.id!, data, updatedAt: row.updated_at! };
    });
    return this.sql.transaction(() => {
      let rev = Number(this.meta('rev') ?? 0);
      let accepted = 0;
      for (const r of clean) {
        const old = this.sql.all<{ updated_at: number }>('SELECT updated_at FROM records WHERE tbl = ? AND id = ?', r.tbl, r.id)[0];
        if (old && old.updated_at >= r.updatedAt) continue;
        rev++;
        accepted++;
        this.sql.run(
          'INSERT INTO records (tbl, id, data, updated_at, rev) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tbl, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, rev = excluded.rev',
          r.tbl,
          r.id,
          r.data,
          r.updatedAt,
          rev,
        );
      }
      this.setMeta('rev', String(rev));
      return accepted;
    });
  }

  pull(afterRev: number, limit: number): StoredRow[] {
    const after = Number.isFinite(afterRev) ? afterRev : 0;
    const max = Math.min(Math.max(1, Math.floor(limit) || 1), 1000);
    return this.sql
      .all<{ tbl: string; id: string; data: string; updated_at: number; rev: number }>(
        'SELECT tbl, id, data, updated_at, rev FROM records WHERE rev > ? ORDER BY rev LIMIT ?',
        after,
        max,
      )
      .map((r) => ({ ...r, data: JSON.parse(r.data) as unknown }));
  }

  hasRecords(): boolean {
    return this.sql.all<{ n: number }>('SELECT COUNT(*) AS n FROM records')[0]!.n > 0;
  }
}
