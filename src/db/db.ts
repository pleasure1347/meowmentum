import { Dexie, type EntityTable } from 'dexie';
import type { LedgerEntry } from '../domain/economy';
import type { CheckIn, Completion, Habit, KeyValue } from '../domain/types';

/**
 * Local-first store. Every row is sync-ready (UUID / deterministic ids,
 * updatedAt, soft deletes) so Supabase sync can be layered on later.
 * A separate database name (e.g. a demo DB) never touches real data.
 */
export class PurrsistDB extends Dexie {
  declare habits: EntityTable<Habit, 'id'>;
  declare completions: EntityTable<Completion, 'id'>;
  declare kv: EntityTable<KeyValue, 'key'>;
  declare checkIns: EntityTable<CheckIn, 'id'>;
  declare ledger: EntityTable<LedgerEntry, 'id'>;

  constructor(name = 'purrsist') {
    super(name);
    this.version(1).stores({
      habits: 'id, order, updatedAt',
      completions: 'id, habitId, date, updatedAt',
      kv: 'key',
    });
    // Phase 3: daily check-ins and the spending ledger.
    this.version(2).stores({
      checkIns: 'id, date, updatedAt',
      ledger: 'id, kind, date, updatedAt',
    });
  }
}

export const isAlive = <T extends { deletedAt: number | null }>(row: T | undefined): row is T =>
  row !== undefined && row.deletedAt === null;
