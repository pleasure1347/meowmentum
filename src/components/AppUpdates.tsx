import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useI18n } from '../i18n';
import { useToast } from './ui/Toast';

const UPDATE_CHECK_MS = 60 * 60 * 1000;

/** A desktop window can stay open for days: look for a new version hourly and on return. */
function watchForUpdates(_url: string, registration: ServiceWorkerRegistration | undefined) {
  if (!registration) return;
  const check = () => {
    if (navigator.onLine) registration.update().catch(() => undefined);
  };
  setInterval(check, UPDATE_CHECK_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
}

/**
 * Registers the service worker (production builds only; a no-op in dev) and
 * turns its events into toasts: a one-time "works offline now", and a prompt
 * that stays until the user reloads into the new version.
 */
export function AppUpdates() {
  const { t } = useI18n();
  const toast = useToast();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW: watchForUpdates });

  useEffect(() => {
    if (!offlineReady) return;
    setOfflineReady(false);
    toast({ message: t('pwa.offlineReady') });
  }, [offlineReady, setOfflineReady, toast, t]);

  useEffect(() => {
    if (!needRefresh) return;
    // Show once; a later update sets the flag again.
    setNeedRefresh(false);
    toast({
      message: t('pwa.updateReady'),
      persistent: true,
      action: { label: t('pwa.reload'), onClick: () => void updateServiceWorker(true) },
    });
  }, [needRefresh, setNeedRefresh, toast, t, updateServiceWorker]);

  return null;
}
