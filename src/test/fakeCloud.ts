import { randomBytes } from 'node:crypto';
import { handleSync } from '../../sync-worker/src/routes';
import { SyncStore } from '../../sync-worker/src/store';
import type { OutgoingRow, RemoteRow, SyncRemote } from '../db/sync';
import { workerBackend } from '../sync/backend';
import { nodeSql } from './nodeSql';

/** A minimal in-memory server with the same row rules as sync-worker/src/store.ts (engine tests). */
export class FakeCloud implements SyncRemote {
  rows = new Map<string, RemoteRow>();
  rev = 0;
  async push(rows: OutgoingRow[]) {
    for (const r of rows) {
      const key = `${r.tbl}/${r.id}`;
      const old = this.rows.get(key);
      if (old && old.updated_at >= r.updated_at) continue;
      // Stored as JSON, like the server.
      this.rows.set(key, { ...r, data: JSON.parse(JSON.stringify(r.data)), rev: ++this.rev });
    }
  }
  async pull(afterRev: number, limit: number) {
    return [...this.rows.values()].filter((r) => r.rev > afterRev).sort((a, b) => a.rev - b.rev).slice(0, limit);
  }
  async hasRecords() {
    return this.rows.size > 0;
  }
}

export const TEST_SETUP_CODE = 'test-setup-code-123';

/**
 * The real sync server (routes + store) in memory, on node:sqlite. `device()`
 * gives a real app backend talking to it, each with its own storage, like
 * separate devices.
 */
export function memoryServer() {
  const store = new SyncStore(nodeSql(), { now: Date.now, randomBytes: (n) => new Uint8Array(randomBytes(n)) });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) =>
    handleSync(store, TEST_SETUP_CODE, new Request(String(input), init))) as typeof fetch;
  const device = (name: string) => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    return workerBackend('https://sync.test', { storage, fetch: fetchImpl, deviceName: () => name });
  };
  return { store, device };
}
