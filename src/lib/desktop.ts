import type { DesktopUpdates } from './updates';

/** What the Windows app (desktop/preload.cjs) hands the page. */
export interface DesktopBridge {
  getOpenAtLogin(): Promise<boolean>;
  setOpenAtLogin(on: boolean): Promise<boolean>;
  /** Updates from GitHub Releases (electron-updater); missing in a shell from before 0.2.0. */
  updates?: DesktopUpdates;
}

/** The desktop shell, or null in a browser / home-screen app. */
export const desktop: DesktopBridge | null =
  typeof window !== 'undefined' ? ((window as Window & { meowmentumDesktop?: DesktopBridge }).meowmentumDesktop ?? null) : null;

/** Running inside the Windows app (no service worker, no install prompt; it is already installed). */
export const IS_DESKTOP_APP = desktop !== null;

/** The public website, shared from the Windows app (its own address is app://, which means nothing elsewhere). */
export const PUBLIC_SITE_URL = 'https://pleasure1347.github.io/meowmentum/';

/** Where the Windows installer is published. */
export const DESKTOP_DOWNLOAD_URL = 'https://github.com/pleasure1347/meowmentum/releases/latest';
