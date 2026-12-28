import type { Table } from 'dexie';
import { asIncomingRow, isSyncTable, needsFullPush, pushFloor, resolveIncoming, rowKey, SYNC_TABLES, SYNC_TABLES_KEY, type SyncRow, type SyncTable } from '../domain/sync';
import type { MeowmentumDB } from './db';

/**
 * The sync engine (SPEC §14, step 2b). Pull what changed in the cloud since
 * the last pull, then push what changed here since the last push. The server
 * keeps a row only if it is newer (see `sync-worker/src/store.ts`) and numbers
 * every accepted write with a growing `rev`, so a pull asks for "rev > the
 * last one I saw". Both steps are safe to repeat.
 */

export interface RemoteRow {
  tbl: SyncTable;
  id: string;
  data: unknown;
  updated_at: number;
  rev: number;
}

export type OutgoingRow = Omit<RemoteRow, 'rev'>;

/** The cloud, as the engine needs it (the sync Worker in the app, a fake in tests). */
export interface SyncRemote {
  push(rows: OutgoingRow[]): Promise<void>;
  /** Rows with rev > afterRev, in rev order, at most `limit`. */
  pull(afterRev: number, limit: number): Promise<RemoteRow[]>;
  hasRecords(): Promise<boolean>;
}

/** Where this device is up to. `pushedAt` is this device's clock when its last push started; null = never pushed. */
export interface SyncCursor {
  storeId: string;
  lastRev: number;
  pushedAt: number | null;
  /** The table list `lastRev` was reached with (SYNC_TABLES_KEY); a different list pulls everything again. */
  tables?: string;
  /** When every row was last offered to the cloud (see needsFullPush). */
  fullPushAt?: number | null;
}

const PUSH_BATCH = 500;
const PULL_PAGE = 1000;

function tablesOf(db: MeowmentumDB): Record<SyncTable, Table<SyncRow, string>> {
  return Object.fromEntries(SYNC_TABLES.map((name) => [name, db.table(name)])) as Record<SyncTable, Table<SyncRow, string>>;
}

/** Local rows changed since the last push, ready to send. */
export async function changedRows(db: MeowmentumDB, pushedAt: number | null): Promise<OutgoingRow[]> {
  const floor = pushFloor(pushedAt);
  const tables = tablesOf(db);
  const out: OutgoingRow[] = [];
  for (const tbl of SYNC_TABLES) {
    // kv has no updatedAt index; it is a handful of settings rows.
    const rows = tbl === 'kv' || floor === -Infinity ? await tables[tbl].toArray() : await tables[tbl].where('updatedAt').aboveOrEqual(floor).toArray();
    for (const row of rows) {
      if (row.updatedAt < floor) continue;
      out.push({ tbl, id: String(rowKey(tbl, row)), data: row, updated_at: row.updatedAt });
    }
  }
  return out;
}

/** Write one page of cloud rows into the local tables, keeping whichever side is newer. */
async function applyPage(db: MeowmentumDB, rows: RemoteRow[], now: number) {
  const tables = tablesOf(db);
  await db.transaction('rw', Object.values(tables), async () => {
    for (const r of rows) {
      if (!isSyncTable(r.tbl)) continue;
      const remote = asIncomingRow(r.tbl, r.id, r.data);
      if (!remote) continue;
      const local = await tables[r.tbl].get(r.id);
      const next = resolveIncoming(r.tbl, local, remote, now);
      if (next) await tables[r.tbl].put(next);
    }
  });
}

/** One full round: push, then pull. Returns the cursor to save. */
export async function syncOnce(db: MeowmentumDB, remote: SyncRemote, cursor: SyncCursor, now: () => number = Date.now): Promise<SyncCursor> {
  const pushStartedAt = now();
  // Pull first: merged rows (seen milestones) must be merged here before the
  // server's last-write-wins sees them, or one device's ids would be lost.
  // An update that added tables starts the pull over, so rows this device
  // skipped before (tables it didn't know) arrive now.
  let lastRev = cursor.tables === SYNC_TABLES_KEY ? cursor.lastRev : 0;
  for (;;) {
    const page = await remote.pull(lastRev, PULL_PAGE);
    if (page.length === 0) break;
    await applyPage(db, page, now());
    lastRev = Math.max(lastRev, ...page.map((r) => r.rev));
    if (page.length < PULL_PAGE) break;
  }

  const full = cursor.pushedAt === null || needsFullPush(cursor.fullPushAt, pushStartedAt);
  const outgoing = await changedRows(db, full ? null : cursor.pushedAt);
  for (let i = 0; i < outgoing.length; i += PUSH_BATCH) await remote.push(outgoing.slice(i, i + PUSH_BATCH));
  return { storeId: cursor.storeId, lastRev, pushedAt: pushStartedAt, tables: SYNC_TABLES_KEY, fullPushAt: full ? pushStartedAt : (cursor.fullPushAt ?? null) };
}

/**
 * "Use the cloud's data" on a device that had its own: clear every synced
 * table here, then pull everything. Nothing local is pushed first.
 */
export async function replaceWithCloud(db: MeowmentumDB, remote: SyncRemote, storeId: string, now: () => number = Date.now): Promise<SyncCursor> {
  const tables = Object.values(tablesOf(db));
  await db.transaction('rw', tables, () => Promise.all(tables.map((t) => t.clear())));
  const start = now();
  return syncOnce(db, remote, { storeId, lastRev: 0, pushedAt: start, tables: SYNC_TABLES_KEY, fullPushAt: start }, now);
}
