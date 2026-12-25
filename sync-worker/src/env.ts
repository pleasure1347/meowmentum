import type { SyncOwner } from './owner';

export interface Env {
  SYNC: DurableObjectNamespace<SyncOwner>;
  /** Comma-separated origins allowed to call the API from a browser (wrangler.jsonc). */
  ALLOWED_ORIGINS: string;
  /** One-time code that opens the store on the first device: `wrangler secret put SETUP_CODE`. */
  SETUP_CODE?: string;
}
