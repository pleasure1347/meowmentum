import { PageHelp } from '../components/guide/PageHelp';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Pencil, Ticket } from 'lucide-react';
import { AchievementWall } from '../components/milestones/AchievementWall';
import { CatCompanion } from '../components/pixel/CatCompanion';
import { Clover } from '../components/pixel/Clover';
import { Fish } from '../components/pixel/Fish';
import { itemName, Shop } from '../components/shop/Shop';
import { Button, IconButton } from '../components/ui/Button';
import { useReportError } from '../components/habit/useReportError';
import {
  useCheckIns,
  useCompletions,
  useDb,
  useDoneIndex,
  useFocusSessions,
  useHabits,
  useMilestones,
  useShop,
  useWallet,
} from '../db/DbContext';
import { saveOutfit, type ShopState } from '../db/shopRepo';
import { MAX_NAME_LENGTH, renameCat } from '../domain/shop';
import { MAX_CARDS } from '../domain/economy';
import { focusHours } from '../domain/milestones';
import { useI18n } from '../i18n';
import type { DateStr } from '../lib/dates';
import { useToday } from '../lib/today';

/** SPEC §10 猫咪: the cat (with its name), the pocket, the shop and wardrobe, and the achievement wall. */
export function CatPage() {
  const milestones = useMilestones();
  const habits = useHabits();
  const completions = useCompletions();
  const index = useDoneIndex(completions);
  const checkIns = useCheckIns();
  const sessions = useFocusSessions();
  const wallet = useWallet();
  const shop = useShop();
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
    wallet === undefined ||
    shop === undefined
  ) {
    return null;
  }

  return (
    <>
      <header className="mb-6">
        <div className="flex items-center gap-2">
          <h1 className="pixel pixel-36 text-ink">{t('nav.cat')}</h1>
          <PageHelp page="cat" />
        </div>
      </header>

      <section
        aria-label={t('catPage.home')}
        className="mb-8 flex flex-col items-center gap-5 rounded-3xl border border-line bg-surface p-5 sm:flex-row sm:p-6"
      >
        <CatCompanion mood={milestones.length > 0 ? 'badge' : 'awake'} scale={4} />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <CatName shop={shop} />
          <p className="mt-1 text-[13px] text-ink-2">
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
        </div>
      </section>

      <Shop shop={shop} wallet={wallet} />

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

/** The companion's name, editable in place; an empty name goes back to the breed. */
function CatName({ shop }: { shop: ShopState }) {
  const { t } = useI18n();
  const db = useDb();
  const report = useReportError();
  const [draft, setDraft] = useState<string | null>(null);
  const { outfit } = shop;
  const breed = itemName(t, outfit.cat);
  const name = outfit.names[outfit.cat] ?? breed;

  if (draft === null) {
    return (
      <div className="flex items-center justify-center gap-1 sm:justify-start">
        <h2 className="pixel pixel-24 min-w-0 truncate text-ink">{name}</h2>
        <IconButton label={t('catPage.rename')} className="size-8" onClick={() => setDraft(outfit.names[outfit.cat] ?? '')}>
          <Pencil size={15} />
        </IconButton>
      </div>
    );
  }

  const save = (e: FormEvent) => {
    e.preventDefault();
    saveOutfit(db, renameCat(outfit, outfit.cat, draft))
      .then(() => setDraft(null))
      .catch(report);
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-1.5">
      <label htmlFor="cat-name" className="sr-only">
        {t('catPage.nameLabel')}
      </label>
      <div className="flex gap-2">
        <input
          id="cat-name"
          autoFocus
          value={draft}
          placeholder={breed}
          maxLength={MAX_NAME_LENGTH * 2}
          aria-describedby="cat-name-hint"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setDraft(null);
          }}
          className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-[15px] text-ink outline-none focus:border-accent"
        />
        <Button size="sm" variant="primary" type="submit" className="h-9">
          {t('catPage.nameSave')}
        </Button>
        <Button size="sm" variant="ghost" className="h-9" onClick={() => setDraft(null)}>
          {t('common.cancel')}
        </Button>
      </div>
      <p id="cat-name-hint" className="text-[11px] text-ink-3">
        {t('catPage.nameHint', { breed })}
      </p>
    </form>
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
