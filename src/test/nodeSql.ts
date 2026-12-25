import { DatabaseSync } from 'node:sqlite';
import type { Sql } from '../../sync-worker/src/store';

/** The sync store's SQL interface on an in-memory node:sqlite database (tests only). */
export function nodeSql(): Sql {
  const db = new DatabaseSync(':memory:');
  return {
    all: <T>(query: string, ...params: (string | number | null)[]) => db.prepare(query).all(...params) as T[],
    run: (query, ...params) => {
      db.prepare(query).run(...params);
    },
    transaction: (fn) => {
      db.exec('BEGIN');
      try {
        const result = fn();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
