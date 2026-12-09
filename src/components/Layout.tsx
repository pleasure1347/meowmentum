import { House, Settings } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router';
import { useI18n, type MessageKey } from '../i18n';
import { Clover } from './pixel/Clover';

const NAV: { to: string; label: MessageKey; icon: typeof House; end?: boolean }[] = [
  { to: '/', label: 'nav.today', icon: House, end: true },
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

export function Layout() {
  const { t } = useI18n();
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
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-accent-soft text-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={18} className={isActive ? 'text-accent' : undefined} />
                  {t(label)}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Mobile header: settings lives behind the gear (SPEC §10) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-page/85 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur md:hidden">
        <Brand />
        <NavLink
          to="/settings"
          aria-label={t('nav.settings')}
          className={({ isActive }) =>
            `grid size-10 place-items-center rounded-xl transition ${isActive ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-surface-2'}`
          }
        >
          <Settings size={20} />
        </NavLink>
      </header>

      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-2xl px-4 pb-24 pt-6 sm:px-6 md:pt-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
