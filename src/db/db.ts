import { Dexie, type EntityTable } from 'dexie';
import type { Completion, Habit, KeyValue } from '../domain/types';

/**
 * Local-first store. Every row is sync-ready (UUID / deterministic ids,
 * updatedAt, soft deletes) so Supabase sync can be layered on in phase 2.
 * A separate database name (e.g. a demo DB) never touches real data.
 */
export class PurrsistDB extends Dexie {
  declare habits: EntityTable<Habit, 'id'>;
  declare completions: EntityTable<Completion, 'id'>;
  declare kv: EntityTable<KeyValue, 'key'>;

  constructor(name = 'purrsist') {
    super(name);
    this.version(1).stores({
      habits: 'id, order, updatedAt',
      completions: 'id, habitId, date, updatedAt',
      kv: 'key',
    });
  }
}

export const isAlive = <T extends { deletedAt: number | null }>(row: T | undefined): row is T =>
  row !== undefined && row.deletedAt === null;
