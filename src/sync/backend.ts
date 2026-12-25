import type { RemoteRow, SyncRemote } from '../db/sync';
import { deviceLabel } from '../domain/syncAuth';
import { SYNC_URL } from '../lib/syncConfig';

/**
 * Signing in and the cloud, as the sync provider needs them (SPEC §14,
 * step 2b). The app talks to the owner's Cloudflare Worker (sync-worker/);
 * UI tests can point the same code at the real routes in memory.
 *
 * No email or password: the first device opens the store with a one-time
 * setup code and receives a recovery key; other devices join with a 6-digit
 * pairing code shown on a signed-in device, or with the recovery key. Each
 * device keeps its own token here (localStorage).
 */
export interface SyncSession {
  token: string;
  deviceId: string;
  storeId: string;
}

export interface SyncDevice {
  id: string;
  name: string;
  createdAt: number;
  lastSeenAt: number;
}

export interface SyncBackend {
  /** The session saved on this device, if any. */
  session(): SyncSession | null;
  /** Called when this device signs in or out (including when it was removed elsewhere). */
  onSessionChange(listener: (session: SyncSession | null) => void): () => void;
  isSetUp(): Promise<boolean>;
  /** First device: open the store. Returns the recovery key, to show once. */
  setUp(setupCode: string): Promise<string>;
  recover(recoveryKey: string): Promise<void>;
  pair(code: string): Promise<void>;
  startPairing(): Promise<{ code: string; expiresAt: number }>;
  devices(): Promise<{ devices: SyncDevice[]; current: string }>;
  removeDevice(id: string): Promise<void>;
  rotateRecoveryKey(): Promise<string>;
  /** Remove this device from the store (when reachable) and forget the session here. */
  signOut(): Promise<void>;
  remote: SyncRemote;
}

/** An error the sync server sent back (`{ error: code }`). */
export class SyncApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = 'SyncApiError';
  }
}

export type SyncErrorCode = 'offline' | 'bad-setup' | 'bad-key' | 'bad-code' | 'locked' | 'already-set-up' | 'not-set-up' | 'device-removed' | 'failed';

const KNOWN = new Set<SyncErrorCode>(['bad-setup', 'bad-key', 'bad-code', 'locked', 'already-set-up', 'not-set-up']);

/** Turn whatever was thrown into something to tell the user. */
export function syncErrorCode(error: unknown, online = typeof navigator === 'undefined' ? true : navigator.onLine): SyncErrorCode {
  if (!online) return 'offline';
  if (error instanceof SyncApiError) {
    if (error.code === 'unauthorized') return 'device-removed';
    return KNOWN.has(error.code as SyncErrorCode) ? (error.code as SyncErrorCode) : 'failed';
  }
  // fetch() rejects with a TypeError when the server can't be reached.
  if (error instanceof TypeError) return 'offline';
  return 'failed';
}

const SESSION_KEY = 'purrsist.syncSession';

export interface BackendOptions {
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  fetch?: typeof fetch;
  deviceName?: () => string;
}

/** The sync backend for the Worker at `baseUrl` (no trailing slash). */
export function workerBackend(baseUrl: string, options: BackendOptions = {}): SyncBackend {
  const storage = options.storage ?? localStorage;
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init));
  const deviceName = options.deviceName ?? (() => deviceLabel(typeof navigator === 'undefined' ? '' : navigator.userAgent));
  const listeners = new Set<(s: SyncSession | null) => void>();

  const read = (): SyncSession | null => {
    try {
      const s = JSON.parse(storage.getItem(SESSION_KEY) ?? 'null') as SyncSession | null;
      return s && typeof s.token === 'string' && typeof s.storeId === 'string' ? s : null;
    } catch {
      return null;
    }
  };
  const save = (s: SyncSession | null) => {
    try {
      if (s) storage.setItem(SESSION_KEY, JSON.stringify(s));
      else storage.removeItem(SESSION_KEY);
    } catch {
      // storage unavailable: the session lasts until the page closes
    }
    listeners.forEach((l) => l(s));
  };

  async function call<T>(method: string, path: string, body?: unknown, auth = false): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) {
      const s = read();
      if (!s) throw new SyncApiError('unauthorized', 401);
      headers.Authorization = `Bearer ${s.token}`;
    }
    const response = await doFetch(`${baseUrl}/api/sync${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    if (!response.ok) {
      // This device was removed (or its token lost): it is signed out here too.
      if (response.status === 401 && auth) save(null);
      throw new SyncApiError(data.error ?? 'failed', response.status);
    }
    return data;
  }

  const signIn = (s: SyncSession) => save({ token: s.token, deviceId: s.deviceId, storeId: s.storeId });

  return {
    session: read,
    onSessionChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async isSetUp() {
      return (await call<{ setUp: boolean }>('GET', '/status')).setUp;
    },
    async setUp(setupCode) {
      const s = await call<SyncSession & { recoveryKey: string }>('POST', '/setup', { setupCode, deviceName: deviceName() });
      signIn(s);
      return s.recoveryKey;
    },
    async recover(recoveryKey) {
      signIn(await call<SyncSession>('POST', '/recover', { recoveryKey, deviceName: deviceName() }));
    },
    async pair(code) {
      signIn(await call<SyncSession>('POST', '/pair/finish', { code, deviceName: deviceName() }));
    },
    startPairing: () => call('POST', '/pair/start', {}, true),
    devices: () => call('GET', '/devices', undefined, true),
    async removeDevice(id) {
      await call('DELETE', `/devices/${encodeURIComponent(id)}`, undefined, true);
      if (id === read()?.deviceId) save(null);
    },
    async rotateRecoveryKey() {
      return (await call<{ recoveryKey: string }>('POST', '/recovery/rotate', {}, true)).recoveryKey;
    },
    async signOut() {
      const s = read();
      if (s) await call('DELETE', `/devices/${s.deviceId}`, undefined, true).catch(() => undefined);
      save(null);
    },
    remote: {
      async push(rows) {
        await call('POST', '/push', { rows }, true);
      },
      async pull(afterRev, limit) {
        return (await call<{ rows: RemoteRow[] }>('GET', `/pull?after=${afterRev}&limit=${limit}`, undefined, true)).rows;
      },
      async hasRecords() {
        return (await call<{ hasRecords: boolean }>('GET', '/has-records', undefined, true)).hasRecords;
      },
    },
  };
}

let backend: SyncBackend | null = null;

/** The app's backend, created once. Only call when SYNC_AVAILABLE. */
export function appBackend(): SyncBackend {
  backend ??= workerBackend(SYNC_URL!.replace(/\/+$/, ''));
  return backend;
}
