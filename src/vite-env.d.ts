/// <reference types="vite-plugin-pwa/react" />

/** App version from package.json, injected by Vite `define`. */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** Sync server for this build (overrides src/lib/syncConfig.ts), e.g. a local `npm run sync:dev`. */
  readonly VITE_SYNC_URL?: string;
}
