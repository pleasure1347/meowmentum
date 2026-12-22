import { useEffect, useState, type ReactNode } from 'react';
import type { MeowmentumDB } from '../../db/db';
import { IS_DEMO } from '../../lib/demo';
import { markLandingSeen, shouldShowLanding } from '../../lib/landing';
import { isStandalone } from '../../lib/pwa';
import { LandingPage } from '../../pages/LandingPage';

/** The path inside the app: "/" for the start page whether or not the URL ends in a slash. */
function appPath(): string {
  const base = import.meta.env.BASE_URL;
  const { pathname } = window.location;
  if (pathname === base || `${pathname}/` === base) return '/';
  return pathname.startsWith(base) ? `/${pathname.slice(base.length)}` : pathname;
}

interface FirstVisitGateProps {
  db: MeowmentumDB;
  children: ReactNode;
  /** Tests stand in for the browser here. */
  context?: { path: string; demo: boolean; installed: boolean };
}

/** Shows the intro page to a first-time visitor, otherwise the app (SPEC §14, phase 13). */
export function FirstVisitGate({ db, children, context }: FirstVisitGateProps) {
  const [view, setView] = useState<'checking' | 'landing' | 'app'>('checking');

  useEffect(() => {
    let alive = true;
    const where = context ?? { path: appPath(), demo: IS_DEMO, installed: isStandalone() };
    shouldShowLanding(db, where).then(
      (show) => alive && setView(show ? 'landing' : 'app'),
      () => alive && setView('app'),
    );
    return () => {
      alive = false;
    };
    // Decided once per page load.
  }, [db]);

  if (view === 'checking') return null;
  if (view === 'landing') {
    return (
      <LandingPage
        onOpenApp={() => {
          markLandingSeen();
          window.scrollTo(0, 0);
          setView('app');
        }}
      />
    );
  }
  return children;
}
