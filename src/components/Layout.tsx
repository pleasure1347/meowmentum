import { Cat, ChartColumn, House, Moon, NotebookPen, Settings, Timer, Volume2, VolumeX } from 'lucide-react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { useI18n, type MessageKey } from '../i18n';
import { formatClock, remainingMs } from '../domain/focus';
import { SoundToggle, useToggleAmbient } from './audio/SoundToggle';
import { AutoBackupRunner } from './backup/AutoBackupRunner';
import { DemoBanner } from './demo/DemoBanner';
import { WelcomeTour } from './guide/WelcomeTour';
import { InstallButton } from './install/InstallButton';
import { PlanReminder } from './planner/PlanReminder';
import { ReminderWatcher } from './reminders/ReminderWatcher';
import { MilestoneCelebration } from './celebrate/MilestoneCelebration';
import { useFocus, useFocusNow } from './focus/FocusProvider';
import { Clover } from './pixel/Clover';

/** `tab`: also in the phone's bottom tab bar (settings lives behind the header gear there). SPEC §10. */
const NAV: { to: string; label: MessageKey; icon: typeof House; end?: boolean; tab?: boolean }[] = [
  { to: '/', label: 'nav.today', icon: House, end: true, tab: true },
  { to: '/focus', label: 'nav.focus', icon: Timer, tab: true },
  { to: '/sleep', label: 'nav.sleep', icon: Moon, tab: true },
  { to: '/journal', label: 'nav.journal', icon: NotebookPen, tab: true },
  { to: '/stats', label: 'nav.stats', icon: ChartColumn, tab: true },
  { to: '/cat', label: 'nav.cat', icon: Cat, tab: true },
  { to: '/settings', label: 'nav.settings', icon: Settings },
];

function Brand() {
  const { t } = useI18n();
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-lg">
      <Clover scale={2} />
      <span className="pixel pixel-24 text-ink">{t('app.name')}</span>
    </Link>
  );
}

function MobileSoundButton() {
  const { t } = useI18n();
  const { playing, toggle } = useToggleAmbient();
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      aria-pressed={playing !== null}
      aria-label={playing ? t('sound.stop') : t('sound.play')}
      className={`grid size-10 place-items-center rounded-xl transition ${playing ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-surface-2'}`}
    >
      {playing ? <Volume2 size={20} /> : <VolumeX size={20} />}
    </button>
  );
}

/** The running pomodoro's countdown beside its nav entry. Hidden from screen readers: it changes every second. */
function FocusClock({ className = '' }: { className?: string }) {
  const { timer } = useFocus();
  const now = useFocusNow();
  const run = timer.run;
  if (!run) return null;
  return (
    <span aria-hidden className={`flex items-center gap-1.5 tabular-nums ${className}`}>
      <span
        className={`size-1.5 shrink-0 rounded-full ${run.phase === 'focus' ? 'bg-accent' : 'bg-clover'} ${run.pausedAt !== null ? 'opacity-40' : ''}`}
      />
      {formatClock(remainingMs(run, now))}
    </span>
  );
}

/** Tab bar label for 专注: the countdown while a phase runs. */
function FocusTabLabel({ label }: { label: string }) {
  const { timer } = useFocus();
  if (!timer.run) return <>{label}</>;
  return (
    <>
      <span className="sr-only">{label}</span>
      <FocusClock />
    </>
  );
}

export function Layout() {
  const { t } = useI18n();
  const wide = useMatches().some((m) => (m.handle as { wide?: boolean } | undefined)?.wide);
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  return (
    <div className="min-h-dvh md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line px-4 py-6 md:flex">
        <div className="px-2">
          <Brand />
          <p className="mt-1.5 text-[12px] text-ink-3">{t('app.tagline')}</p>
        </div>
        <nav aria-label={t('nav.main')} className="mt-8 flex flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `nav-link flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-accent-soft text-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={18} className={`nav-icon ${isActive ? 'text-accent' : ''}`} />
                  {t(label)}
                  {to === '/focus' ? <FocusClock className="ml-auto text-[12px] font-normal text-ink-2" /> : null}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
          <InstallButton variant="nav" />
          <SoundToggle />
        </div>
      </aside>

      {/* Mobile header: settings lives behind the gear (SPEC §10) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-page/85 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur md:hidden">
        <Brand />
        <div className="flex items-center gap-1">
          <InstallButton variant="icon" />
          <MobileSoundButton />
        <NavLink
          to="/settings"
          aria-label={t('nav.settings')}
          className={({ isActive }) =>
            `grid size-10 place-items-center rounded-xl transition ${isActive ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-surface-2'}`
          }
        >
          <Settings size={20} />
        </NavLink>
        </div>
      </header>

      <main className="min-w-0 flex-1">
        <div className={`mx-auto w-full max-w-2xl px-4 ${wide ? 'xl:max-w-5xl' : ''} pb-[calc(6rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 md:pb-24 md:pt-10`}>
          <DemoBanner />
          {/* Each page fades in. It settles to no transform, so fixed-position children are unaffected. */}
          <motion.div
            key={pathname}
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </div>
      </main>

      {/* Phone tab bar (SPEC §10) */}
      <nav
        aria-label={t('nav.tabs')}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-page/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div className="mx-auto flex max-w-md">
          {NAV.filter((n) => n.tab).map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `nav-link flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                  isActive ? 'text-ink' : 'text-ink-3 hover:text-ink-2'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={22} className={isActive ? 'nav-icon-active text-accent' : 'nav-icon'} />
                  {to === '/focus' ? <FocusTabLabel label={t(label)} /> : t(label)}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <MilestoneCelebration />
      <WelcomeTour />
      <ReminderWatcher />
      <PlanReminder />
      <AutoBackupRunner />
      {/* A new page starts at its top (Back returns to where you were), not at the last page's scroll. */}
      <ScrollRestoration />
    </div>
  );
}
