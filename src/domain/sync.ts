/**
 * Sync rules (SPEC §14, step 2b). Every device writes locally first; rows
 * travel to Supabase and back whole, and the newest `updatedAt` wins
 * (last-write-wins). Pure functions here; the engine in `db/sync.ts` calls them.
 */

/** The local tables that sync. Sound settings and the focus timer stay per device (SPEC 实现备注). */
export const SYNC_TABLES = ['habits', 'completions', 'kv', 'checkIns', 'ledger', 'sleep', 'focusSessions', 'journal', 'planTasks', 'planClasses', 'planIdeas'] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export const isSyncTable = (v: unknown): v is SyncTable => typeof v === 'string' && (SYNC_TABLES as readonly string[]).includes(v);

/** A local row as sync sees it: an object with its key and `updatedAt`. */
export type SyncRow = Record<string, unknown> & { updatedAt: number };

/** The kv table is keyed by `key`; every other table by `id`. */
export const rowKey = (table: SyncTable, row: Record<string, unknown>): unknown => (table === 'kv' ? row.key : row.id);

/** kv rows whose value is a list of ids that only grows: merged as a union instead of last-write-wins. */
const UNION_KEYS = new Set(['milestonesSeen']);

/**
 * A row from the cloud is checked before it touches the database: an object
 * whose key matches the server's id and whose `updatedAt` is a number.
 */
export function asIncomingRow(table: SyncTable, id: string, data: unknown): SyncRow | null {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const row = data as Record<string, unknown>;
  if (rowKey(table, row) !== id) return null;
  if (typeof row.updatedAt !== 'number' || !Number.isFinite(row.updatedAt)) return null;
  return row as SyncRow;
}

/**
 * What to write locally when `remote` arrives: the remote row when it is newer
 * (or new here), a merged row for union keys, or null to keep the local one.
 * A tie keeps the local row (the two are the same edit).
 */
export function resolveIncoming(table: SyncTable, local: SyncRow | undefined, remote: SyncRow, now: number): SyncRow | null {
  if (local === undefined) return remote;
  if (table === 'kv' && UNION_KEYS.has(String(remote.key)) && Array.isArray(local.value) && Array.isArray(remote.value)) {
    const merged = [...new Set([...(local.value as unknown[]), ...(remote.value as unknown[])])];
    // The union contains both lists, so equal size means equal sets.
    const sameAs = (list: unknown[]) => new Set(list).size === merged.length;
    if (sameAs(local.value as unknown[])) return null; // the remote adds nothing
    if (sameAs(remote.value as unknown[])) return remote;
    // Both had ids the other lacked: the union is a new edit, so it gets pushed back.
    return { ...local, value: merged, updatedAt: Math.max(now, local.updatedAt + 1, remote.updatedAt + 1) };
  }
  return remote.updatedAt > local.updatedAt ? remote : null;
}

/**
 * Rows changed since the last push are found by `updatedAt`. The margin
 * covers an edit that took its timestamp just before the push started but
 * was saved just after; pushing a row twice is harmless.
 */
export const PUSH_MARGIN_MS = 10_000;

export function pushFloor(pushedAt: number | null): number {
  return pushedAt === null ? -Infinity : pushedAt - PUSH_MARGIN_MS;
}

/**
 * The first sync on a device after signing in:
 * - nothing here → take the cloud's data
 * - data here, cloud empty → upload it (the first device)
 * - data in both → ask: merge both, or replace this device with the cloud
 */
export type FirstSync = 'pull' | 'upload' | 'ask';

export function firstSync(localHasRecords: boolean, cloudHasRecords: boolean): FirstSync {
  if (!localHasRecords) return 'pull';
  return cloudHasRecords ? 'ask' : 'upload';
}
