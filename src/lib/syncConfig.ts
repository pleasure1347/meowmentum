import { IS_DEMO } from './demo';

/**
 * The owner's sync server (SPEC §14, step 2b): the Cloudflare Worker in
 * sync-worker/, e.g. `https://meowmentum-sync.<name>.workers.dev`. Public by
 * design: every request needs a device token, setup code, recovery key or
 * pairing code. Null until the Worker is deployed: sync stays hidden.
 * `VITE_SYNC_URL` at build time overrides it (local testing against
 * `npm run sync:dev`).
 */
// Hidden for now: the live Worker predates the planner tables and would refuse
// them. Put back 'https://meowmentum-sync.meowmentum.workers.dev' after
// `npm run sync:deploy`.
const DEPLOYED_SYNC_URL: string | null = null;

export const SYNC_URL: string | null = import.meta.env.VITE_SYNC_URL || DEPLOYED_SYNC_URL;

/** The demo never syncs: it is made-up data in its own database. */
export const SYNC_AVAILABLE = !IS_DEMO && SYNC_URL !== null;
