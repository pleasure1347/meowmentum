import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useI18n } from '../i18n';
import { desktop, IS_DESKTOP_APP } from '../lib/desktop';
import { appUpdates, AUTO_CHECK_EVERY_MS, desktopSource, serviceWorkerSource, type UpdateStore } from '../lib/updates';
import { useToast } from './ui/Toast';

/**
 * New versions, the same way on the website, the home-screen app and the
 * Windows app (SPEC §13): connects where they come from (the service worker,
 * or the Windows app's updater), checks on opening, every hour and on coming
 * back to the app, and offers a version that is ready with a toast that stays
 * until the user presses 更新. Nothing updates on its own.
 */
export function AppUpdates({ store = appUpdates }: { store?: UpdateStore }) {
  useAutoChecks(store);
  useReadyToast(store);
  // The source is connected in a child: its effect runs before the check on opening.
  return IS_DESKTOP_APP ? <DesktopSource store={store} /> : <ServiceWorkerSource store={store} />;
}

/** Checks on opening, every hour, and when the app comes back to the front (the store spaces them out). */
export function useAutoChecks(store: UpdateStore) {
  useEffect(() => {
    const check = () => void store.check();
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    check();
    const timer = setInterval(check, AUTO_CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
    };
  }, [store]);
}

/** A version that is ready is offered once, in a toast that stays until it is used or closed. */
function useReadyToast(store: UpdateStore) {
  const { t } = useI18n();
  const toast = useToast();
  const status = useSyncExternalStore(store.subscribe, () => store.getState().status);
  useEffect(() => {
    if (status !== 'ready') return;
    toast({ message: t('updates.ready'), persistent: true, action: { label: t('updates.apply'), onClick: () => store.apply() } });
  }, [status, store, toast, t]);
}

/** The Windows app: electron-updater through the preload bridge. */
function DesktopSource({ store }: { store: UpdateStore }) {
  useEffect(() => {
    const bridge = desktop?.updates;
    if (!bridge) return;
    store.setSource(desktopSource(bridge));
    return () => store.setSource(null);
  }, [store]);
  return null;
}

/**
 * The website and home-screen app: registers the service worker (production
 * builds only; a no-op in dev) and says once that the app works offline.
 */
function ServiceWorkerSource({ store }: { store: UpdateStore }) {
  const { t } = useI18n();
  const toast = useToast();
  const applyRef = useRef<() => void>(() => undefined);
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, registration) => {
      if (!registration) return;
      store.setSource(serviceWorkerSource(registration, () => applyRef.current()));
      // The check on opening: registering finishes after the first render.
      void store.check();
    },
  });
  applyRef.current = () => void updateServiceWorker(true);

  useEffect(() => () => store.setSource(null), [store]);

  // workbox-window's own "a new version is waiting", in case the store missed it.
  useEffect(() => {
    if (needRefresh) store.report({ status: 'ready' });
  }, [needRefresh, store]);

  useEffect(() => {
    if (!offlineReady) return;
    setOfflineReady(false);
    toast({ message: t('pwa.offlineReady') });
  }, [offlineReady, setOfflineReady, toast, t]);

  return null;
}
