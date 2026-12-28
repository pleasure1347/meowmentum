/**
 * Sync rules (SPEC §14, step 2b). Every device writes locally first; rows
 * travel to the sync Worker and back whole, and the newest `updatedAt` wins
 * (last-write-wins). Pure functions here; the engine in `db/sync.ts` calls them.
 */

/** The local tables that sync. Sound settings and the focus timer stay per device (SPEC 实现备注). */
export const SYNC_TABLES = ['habits', 'completions', 'kv', 'checkIns', 'ledger', 'sleep', 'focusSessions', 'journal', 'planTasks', 'planClasses', 'planIdeas'] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export const isSyncTable = (v: unknown): v is SyncTable => typeof v === 'string' && (SYNC_TABLES as readonly string[]).includes(v);

/**
 * The table list a device synced with, saved in its cursor. An older version
 * skips rows of tables it doesn't know yet but still moves its pull position
 * past them; when the list changes (an update added a table), the next pull
 * starts from the beginning so those rows arrive. Re-pulling is safe: a
 * local row is only replaced by a newer one.
 */
export const SYNC_TABLES_KEY = SYNC_TABLES.join(',');

/**
 * Normally a device pushes only rows whose `updatedAt` is after its last
 * push. A clock that jumped back could hide an edit from that check, so once
 * a day every row is offered again (the server keeps only newer copies).
 */
export const FULL_PUSH_EVERY_MS = 24 * 60 * 60 * 1000;

export function needsFullPush(fullPushAt: number | null | undefined, now: number): boolean {
  if (fullPushAt === null || fullPushAt === undefined) return true;
  // now < fullPushAt: this clock went back since then.
  return now - fullPushAt >= FULL_PUSH_EVERY_MS || now < fullPushAt;
}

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
  return withDefaults(table, row as SyncRow);
}

/**
 * Fields added by later versions, filled in on rows that lack them. Dexie's
 * upgrades fill them in on this device's own rows; rows that arrive from an
 * older device (through sync or a backup file) get the same defaults here.
 * Unknown fields are kept, so a newer device's data survives an older one.
 */
export function withDefaults<T extends Record<string, unknown>>(table: SyncTable, row: T): T {
  const r = row as Record<string, unknown>;
  switch (table) {
    case 'habits':
      return { ...row, autoCheck: r.autoCheck ?? null, focusGoal: r.focusGoal ?? null, private: r.private ?? false, reminder: r.reminder ?? null };
    case 'journal':
      return { ...row, tags: Array.isArray(r.tags) ? r.tags : [] };
    case 'planTasks':
      return { ...row, kind: r.kind ?? 'task', firstStep: r.firstStep ?? '', startedAt: r.startedAt ?? null };
    default:
      return row;
  }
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
