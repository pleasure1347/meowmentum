import { useEffect, useState, useSyncExternalStore } from 'react';
import { IS_DESKTOP_APP } from './desktop';

/** Chromium's install prompt event (not in lib.dom). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

let installEvent: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/**
 * Call once at boot: Chromium fires `beforeinstallprompt` soon after load,
 * long before Settings (which offers the install button) is opened.
 */
export function listenForInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installEvent = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    notify();
  });
}

/** Opens the browser's install dialog; `null` when the browser offers none. */
export function useInstall(): (() => Promise<void>) | null {
  const available = useSyncExternalStore(subscribe, () => installEvent !== null, () => false);
  if (!available) return null;
  return async () => {
    const event = installEvent;
    if (!event) return;
    // Each event can prompt only once; Chromium sends a fresh one if needed.
    installEvent = null;
    notify();
    await event.prompt();
  };
}

/** True inside the installed app window (the Windows app, an installed browser app, or a home-screen app). */
export function isStandalone(): boolean {
  return (
    IS_DESKTOP_APP ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** True once a service worker is active here, i.e. the app shell is cached for offline use. */
export function useOfflineReady(): boolean {
  // The Windows app carries every file with it.
  const [ready, setReady] = useState(IS_DESKTOP_APP);
  useEffect(() => {
    if (IS_DESKTOP_APP) return;
    let alive = true;
    void navigator.serviceWorker?.ready.then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}
