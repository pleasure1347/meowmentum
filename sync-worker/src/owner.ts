import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';
import { handleSync } from './routes';
import { SyncStore, type Sql } from './store';

/** The owner's sync store as a Durable Object: /api/sync/* goes to SyncStore (routes.ts). */
export class SyncOwner extends DurableObject<Env> {
  private readonly store: SyncStore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql: Sql = {
      all: <T>(query: string, ...params: (string | number | null)[]) => ctx.storage.sql.exec(query, ...params).toArray() as T[],
      run: (query, ...params) => {
        ctx.storage.sql.exec(query, ...params);
      },
      transaction: (fn) => ctx.storage.transactionSync(fn),
    };
    this.store = new SyncStore(sql, { now: Date.now, randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)) });
  }

  override fetch(request: Request): Promise<Response> {
    return handleSync(this.store, this.env.SETUP_CODE, request);
  }
}
