/**
 * Demo mode (SPEC §13): opening `<base>demo` starts this tab on a separate
 * database filled with made-up habits, so the app can be shown (portfolio,
 * README screenshots) without touching real data. The flag lives in
 * sessionStorage: only this tab is in the demo, until it leaves.
 */
const FLAG = 'purrsist.demo';
export const DEMO_DB_NAME = 'purrsist-demo';

const base = import.meta.env.BASE_URL;

function readFlag(): { requested: boolean; on: boolean } {
  try {
    const path = window.location.pathname.replace(/\/$/, '');
    const requested = path === `${base}demo`;
    if (requested) {
      sessionStorage.setItem(FLAG, 'on');
      // Before the router is created (it reads the address once): the demo starts on Today.
      window.history.replaceState(null, '', base);
    }
    return { requested, on: sessionStorage.getItem(FLAG) === 'on' };
  } catch {
    return { requested: false, on: false };
  }
}

const flag = typeof window === 'undefined' ? { requested: false, on: false } : readFlag();

/** This tab was opened at `<base>demo`: start a fresh demo. */
export const DEMO_REQUESTED = flag.requested;
/** This tab shows the demo database. */
export const IS_DEMO = flag.on;

/** Leave the demo: this tab goes back to the real app. */
export function leaveDemo() {
  try {
    sessionStorage.removeItem(FLAG);
  } catch {
    // ignore
  }
  window.location.assign(base);
}

/** A storage key of its own in the demo, for state that would otherwise leak between a demo tab and a real one. */
export const demoScoped = (key: string) => (IS_DEMO ? `${key}.demo` : key);
