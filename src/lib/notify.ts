import { isDesktop } from './device';

export type NotifyState = 'unsupported' | 'default' | 'granted' | 'denied';

/** Desktop notifications only: the phone gets push in phase 8 (SPEC §6). */
export function notifyState(): NotifyState {
  if (typeof window === 'undefined' || !('Notification' in window) || !isDesktop()) return 'unsupported';
  return Notification.permission;
}

/** Ask once, from a click. Resolves the new state. */
export async function requestNotify(): Promise<NotifyState> {
  if (notifyState() === 'unsupported') return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return notifyState();
  }
}

/**
 * Pop a system notification when the app is not in front: in front, the
 * sound and the screen already say it. `tag` makes repeats from other tabs
 * replace each other instead of stacking.
 */
export function notify(title: string, body: string, tag: string) {
  if (notifyState() !== 'granted' || document.hasFocus()) return;
  try {
    const n = new Notification(title, { body, tag, icon: `${import.meta.env.BASE_URL}pwa-192.png` });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Some browsers only allow notifications from a service worker; the sound still plays.
  }
}
