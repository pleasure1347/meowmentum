import { useMemo, type ReactNode } from 'react';
import { Ticket } from 'lucide-react';
import { AchievementWall } from '../components/milestones/AchievementWall';
import { CatCompanion } from '../components/pixel/CatCompanion';
import { Clover } from '../components/pixel/Clover';
import { Fish } from '../components/pixel/Fish';
import { useCheckIns, useCompletions, useDoneIndex, useFocusSessions, useHabits, useMilestones, useWallet } from '../db/DbContext';
import { MAX_CARDS } from '../domain/economy';
import { focusHours } from '../domain/milestones';
import { useI18n } from '../i18n';
import type { DateStr } from '../lib/dates';
import { useToday } from '../lib/today';

/**
 * SPEC §10 猫咪: the cat, the pocket and the achievement wall. The shop and
 * outfits join it in phase 7.
 */
export function CatPage() {
  const milestones = useMilestones();
  const habits = useHabits();
  const completions = useCompletions();
  const index = useDoneIndex(completions);
  const checkIns = useCheckIns();
  const sessions = useFocusSessions();
  const wallet = useWallet();
  const today = useToday();
  const { t } = useI18n();

  const doneByHabit = useMemo(() => {
    const map = new Map<string, Set<DateStr>>();
    for (const [habitId, days] of index) map.set(habitId, new Set(days.keys()));
    return map;
  }, [index]);
  const checkInDays = useMemo(() => new Set((checkIns ?? []).map((c) => c.date)), [checkIns]);

  if (
    milestones === undefined ||
    habits === undefined ||
    completions === undefined ||
    checkIns === undefined ||
    sessions === undefined ||
    wallet === undefined
  ) {
    return null;
  }

  return (
    <>
      <header className="mb-6">
        <h1 className="pixel pixel-36 text-ink">{t('nav.cat')}</h1>
      </header>

      <section
        aria-label={t('catPage.home')}
        className="mb-8 flex flex-col items-center gap-5 rounded-3xl border border-line bg-surface p-5 sm:flex-row sm:p-6"
      >
        <CatCompanion mood={milestones.length > 0 ? 'badge' : 'awake'} scale={4} />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="text-[15px] font-medium text-ink">
            {milestones.length > 0 ? t('catPage.badges', { n: milestones.length }) : t('catPage.noBadges')}
          </p>
          <div role="group" aria-label={t('wallet.label')} className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 sm:justify-start">
            <PocketItem icon={<Fish scale={2} />} label={t('wallet.fish')} value={String(wallet.fish)} />
            <PocketItem icon={<Clover scale={1} />} label={t('wallet.clovers')} value={String(wallet.clovers)} />
            <PocketItem
              icon={<Ticket size={16} className="text-accent" />}
              label={t('wallet.cards')}
              value={t('wallet.cardsValue', { n: wallet.cards, max: MAX_CARDS })}
            />
          </div>
          <p className="mt-3 text-[12px] text-ink-3">{t('catPage.shopSoon')}</p>
        </div>
      </section>

      <AchievementWall
        milestones={milestones}
        habits={habits}
        doneByHabit={doneByHabit}
        checkInDays={checkInDays}
        focusHours={focusHours(sessions)}
        today={today}
      />
    </>
  );
}

function PocketItem({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <span className="flex items-center gap-2" title={label}>
      <span className="grid h-5 place-items-center">{icon}</span>
      <span className="sr-only">{label}</span>
      <span className="pixel pixel-24 text-ink">{value}</span>
    </span>
  );
}
