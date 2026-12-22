import { DurableObject } from 'cloudflare:workers';
import { localDayStart, roomFish } from '../../src/domain/focusRoom';
import type { Env } from './env';

export interface WalletSummary {
  today: number;
  fish: number;
}

/**
 * Every finished room pomodoro, one row per person (SPEC §14, phase 13). Room fish
 * are counted from these rows, never stored. One instance for everyone ("global").
 */
export class FishWallet extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS pomodoros (user_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, at))',
      );
    });
  }

  /** Records a finished pomodoro for each earner; the same pomodoro twice is ignored. */
  credit(userIds: string[], at: number): void {
    for (const id of new Set(userIds)) {
      this.ctx.storage.sql.exec('INSERT OR IGNORE INTO pomodoros (user_id, at) VALUES (?, ?)', id, at);
    }
  }

  /** Today's pomodoros (each person's own local day) and room fish, by user id. */
  summary(users: { id: string; tzOffset: number }[], now: number): Record<string, WalletSummary> {
    const out: Record<string, WalletSummary> = {};
    for (const { id, tzOffset } of users) {
      const row = this.ctx.storage.sql
        .exec<{ total: number; today: number }>(
          'SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN at >= ? THEN 1 ELSE 0 END), 0) AS today FROM pomodoros WHERE user_id = ?',
          localDayStart(now, tzOffset),
          id,
        )
        .one();
      out[id] = { today: row.today, fish: roomFish(row.total) };
    }
    return out;
  }
}
