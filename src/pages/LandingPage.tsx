import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ChartColumn, Download, Lock, Play, Users } from 'lucide-react';
import { MoodFace } from '../components/journal/MoodFace';
import { CatCompanion } from '../components/pixel/CatCompanion';
import { Clover } from '../components/pixel/Clover';
import { Fish } from '../components/pixel/Fish';
import { Moon } from '../components/pixel/SleepSprites';
import { Tomato } from '../components/pixel/Tomato';
import { Button } from '../components/ui/Button';
import { useI18n, type MessageKey } from '../i18n';
import { DESKTOP_DOWNLOAD_URL } from '../lib/desktop';
import { DISCORD_APP_ID, discordAddUrl } from '../lib/discord';

const BASE = import.meta.env.BASE_URL;
const REPO_URL = 'https://github.com/pleasure1347/meowmentum';

const FEATURES: { icon: ReactNode; title: MessageKey; body: MessageKey }[] = [
  { icon: <Clover lit={4} scale={2} />, title: 'landing.f.habits', body: 'landing.f.habitsBody' },
  { icon: <Tomato scale={2} />, title: 'landing.f.focus', body: 'landing.f.focusBody' },
  { icon: <Moon scale={2} />, title: 'landing.f.sleep', body: 'landing.f.sleepBody' },
  { icon: <MoodFace level={4} scale={2} />, title: 'landing.f.mood', body: 'landing.f.moodBody' },
  { icon: <ChartColumn size={22} className="text-accent" />, title: 'landing.f.stats', body: 'landing.f.statsBody' },
  { icon: <Fish scale={2} />, title: 'landing.f.shop', body: 'landing.f.shopBody' },
];

const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] as const },
});

/** What a first-time visitor sees (SPEC §14, phase 13): what this is, and the ways in. */
export function LandingPage({ onOpenApp }: { onOpenApp: () => void }) {
  const { t, locale, setLocale } = useI18n();

  return (
    <div className="min-h-dvh bg-page text-ink">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_50%_0%,var(--accent-soft),transparent_70%)]" />

      <header className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <Clover lit={4} scale={2} />
          <span className="pixel pixel-24">{t('app.name')}</span>
        </div>
        <div className="flex items-center gap-1">
          <div role="group" aria-label={t('landing.language')} className="flex rounded-lg border border-line p-0.5 text-[13px]">
            {(['zh', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={locale === l}
                onClick={() => setLocale(l)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 transition ${locale === l ? 'bg-surface-3 text-ink' : 'text-ink-3 hover:text-ink'}`}
              >
                {l === 'zh' ? '中文' : 'EN'}
              </button>
            ))}
          </div>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="rounded-lg px-3 py-1.5 text-[13px] text-ink-2 transition hover:bg-surface-2 hover:text-ink">
            GitHub
          </a>
        </div>
      </header>

      <main className="relative">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:pt-14">
          <div>
            <motion.p {...rise()} className="text-[13px] font-medium uppercase tracking-[0.14em] text-accent">
              {t('landing.eyebrow')}
            </motion.p>
            <motion.h1 {...rise(0.05)} className="pixel pixel-36 mt-3 whitespace-pre-line leading-[1.25] xl:pixel-48">
              {t('landing.title')}
            </motion.h1>
            <motion.p {...rise(0.1)} className="mt-5 max-w-lg text-[17px] leading-relaxed text-ink-2">
              {t('landing.lead')}
            </motion.p>
            <motion.div {...rise(0.15)} className="mt-8 flex flex-wrap items-center gap-3">
              <Button variant="primary" size="lg" onClick={onOpenApp}>
                {t('landing.open')}
                <ArrowRight size={18} />
              </Button>
              <a
                href={`${BASE}demo`}
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-5 text-[15px] text-ink transition hover:border-line-strong hover:bg-surface-3"
              >
                <Play size={16} />
                {t('landing.demo')}
              </a>
            </motion.div>
            <motion.p {...rise(0.2)} className="mt-4 flex items-center gap-2 text-[13px] text-ink-3">
              <Lock size={14} />
              {t('landing.promise')}
            </motion.p>
            <motion.div {...rise(0.25)} className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <a href={DESKTOP_DOWNLOAD_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-ink-2 transition hover:text-ink">
                <Download size={15} />
                {t('landing.windows')}
              </a>
              {DISCORD_APP_ID ? (
                <a href={discordAddUrl(DISCORD_APP_ID)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-ink-2 transition hover:text-ink">
                  <Users size={15} />
                  {t('landing.discordAdd')}
                </a>
              ) : null}
            </motion.div>
          </div>

          <motion.div {...rise(0.15)} className="relative">
            <div className="absolute -inset-6 rounded-[32px] bg-[radial-gradient(ellipse_at_60%_40%,var(--accent-soft),transparent_70%)]" />
            <img
              src={`${BASE}landing/today-${locale}.jpg`}
              alt={t('landing.shotAlt')}
              width={1280}
              height={1050}
              className="relative w-full rounded-2xl border border-line shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]"
            />
            <div className="absolute -bottom-6 -left-2 rounded-2xl border border-line bg-surface p-2 shadow-xl sm:-bottom-8 sm:-left-8 sm:p-3">
              <span className="sm:hidden">
                <CatCompanion mood="happy" scale={2} />
              </span>
              <span className="hidden sm:block">
                <CatCompanion mood="happy" scale={4} />
              </span>
            </div>
          </motion.div>
        </section>

        <section aria-labelledby="landing-features" className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
          <h2 id="landing-features" className="pixel pixel-24">
            {t('landing.featuresTitle')}
          </h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex size-11 items-center justify-center rounded-xl bg-surface-2">{f.icon}</div>
                <h3 className="mt-4 text-[15px] font-semibold">{t(f.title)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{t(f.body)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
          <div className="flex flex-col gap-5 rounded-3xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:p-8">
            <div className="flex shrink-0 items-center justify-center rounded-2xl bg-surface-2 p-3">
              <CatCompanion mood="focus" scale={3} />
            </div>
            <div className="flex-1">
              <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                {t('landing.discordTitle')}
                {DISCORD_APP_ID ? null : (
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">{t('landing.soon')}</span>
                )}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{t('landing.discordBody')}</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-6 text-[13px] text-ink-3 sm:px-8">
        <span>{t('landing.footer')}</span>
        <button type="button" onClick={onOpenApp} className="text-ink-2 transition hover:text-ink">
          {t('landing.open')} →
        </button>
      </footer>
    </div>
  );
}
