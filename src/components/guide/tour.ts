import { createContext, useSyncExternalStore } from 'react';
import { demoScoped } from '../../lib/demo';

/** Remembered per device (and separately for the demo): the tour shows by itself once. */
const SEEN_KEY = 'purrsist.tourSeen';

/** Off in UI tests, where a dialog on top of every page would get in the way. */
export const TourEnabled = createContext(true);

let open = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function tourSeen(): boolean {
  try {
    return localStorage.getItem(demoScoped(SEEN_KEY)) !== null;
  } catch {
    // No storage (private browsing in some browsers): don't nag on every load.
    return true;
  }
}

export function openTour() {
  open = true;
  emit();
}

/** Close it, finished or skipped: either way it doesn't come back by itself. */
export function closeTour() {
  try {
    localStorage.setItem(demoScoped(SEEN_KEY), String(Date.now()));
  } catch {
    // ignore
  }
  open = false;
  emit();
}

export const useTourOpen = () => useSyncExternalStore(subscribe, () => open, () => false);
