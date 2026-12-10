import { useCallback, useSyncExternalStore } from 'react';

/**
 * Private mode (SPEC §11): a per-device switch that hides every habit name
 * (say, on a work computer), on top of habits marked private one by one.
 */
const STORAGE_KEY = 'purrsist.private';
export const MASK = '••••';

function read(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

let current = read();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab flipping the switch.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    current = read();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function setPrivateMode(on: boolean) {
  current = on;
  try {
    if (on) localStorage.setItem(STORAGE_KEY, 'on');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  for (const l of listeners) l();
}

export function usePrivateMode(): boolean {
  return useSyncExternalStore(subscribe, () => current, () => false);
}

/** A name is hidden when the device switch is on, or the habit itself is private. */
export const isMasked = (habit: { private?: boolean }, privateMode: boolean): boolean => privateMode || habit.private === true;

/** For text that can't reveal on hover (toasts, tooltips, sentences): the name, or •••• when hidden. */
export function useHabitLabel(): (habit: { name: string; private?: boolean }) => string {
  const privateMode = usePrivateMode();
  return useCallback((habit) => (isMasked(habit, privateMode) ? MASK : habit.name), [privateMode]);
}

/** The same, outside React (in timers and event handlers): reads the switch as it is right now. */
export const habitLabelNow = (habit: { name: string; private?: boolean }): string => (isMasked(habit, current) ? MASK : habit.name);

/** Test helper: forget the in-memory switch (localStorage is cleared separately). */
export function resetPrivateModeForTests() {
  current = read();
}
