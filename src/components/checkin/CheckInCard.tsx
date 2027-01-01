import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Ticket } from 'lucide-react';
import { useReportError } from '../habit/useReportError';
import { Clover } from '../pixel/Clover';
import { Fish } from '../pixel/Fish';
import { Button } from '../ui/Button';
import { CountUp } from '../ui/CountUp';
import { useToast } from '../ui/Toast';
import { useCheckIns, useDb, useWallet } from '../../db/DbContext';
import { buyCard, checkIn, fillCheckInGap } from '../../db/economyRepo';
import { checkInReward, checkInStreak, cloverChance, missedGap, streakDayFor } from '../../domain/checkin';
import { buyCardBlock, CARD_PRICE, MAX_CARDS, type Wallet } from '../../domain/economy';
import { useI18n } from '../../i18n';
import { useToday } from '../../lib/today';

interface CheckInCardProps {
  /** The companion cat, drawn on the left. */
  companion?: ReactNode;
  /** Called after a successful check-in (sounds, cat reactions). */
  onCheckedIn?: (result: { fish: number; clover: boolean }) => void;
  /** Called when a backfill card is bought or used. */
  onSpend?: () => void;
}

/** Streak length that earns the next bonus day (every 7th / 30th), counted from tomorrow. */
function nextBonus(streak: number): { inDays: number; fish: number } {
  for (let day = streak + 1; ; day++) {
    const fish = checkInReward(day);
    if (fish > checkInReward(1)) return { inDays: day - streak, fish };
  }
}

/** The home card: check in for the day, see the streak, and manage the pocket. */
export function CheckInCard({ companion, onCheckedIn, onSpend }: CheckInCardProps) {
  const db = useDb();
  const today = useToday();
  const { t, locale } = useI18n();
  const toast = useToast();
  const reportError = useReportError();
  const reduceMotion = useReducedMotion();
  const checkIns = useCheckIns();
  const wallet = useWallet();
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState<{ key: number; fish: number; clover: boolean } | null>(null);

  const days = useMemo(() => new Set((checkIns ?? []).map((c) => c.date)), [checkIns]);
  useEffect(() => {
    if (!burst) return;
    const timer = setTimeout(() => setBurst(null), burst.clover ? 2600 : 1400);
    return () => clearTimeout(timer);
  }, [burst]);

  if (checkIns === undefined || wallet === undefined) return null;

  const todayRecord = checkIns.find((c) => c.date === today);
  const streak = checkInStreak(days, today);
  const upcoming = streakDayFor(days, today);
  const gap = missedGap(days, today);

  const doCheckIn = async () => {
    setBusy(true);
    try {
      const { checkIn: record } = await checkIn(db, today);
      setBurst({ key: Date.now(), fish: record.fish, clover: record.clover });
      if (record.clover) toast({ message: t('checkin.clover') });
      onCheckedIn?.({ fish: record.fish, clover: record.clover });
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    // A container: on a narrow card (a phone, or the right column on a computer) the cat
    // shrinks and the check-in row gets tighter, so nothing runs past the edge (index.css).
    <section aria-label={t('checkin.title')} className="@container relative overflow-hidden rounded-3xl border border-line bg-surface">
      <div className={`checkin-grid grid items-center gap-x-3 p-4 @sm:gap-x-4 @sm:p-5 @md:gap-x-6 @md:p-6 ${companion ? '' : 'checkin-grid-solo'}`}>
        {/* 3/4 size keeps the pixels whole: 4 px per art pixel becomes 3. */}
        {companion ? <div className="[grid-area:cat] @max-sm:[zoom:0.75]">{companion}</div> : null}
        <div className="min-w-0 [grid-area:text]">
          <p className="text-[13px] text-ink-2">{t('checkin.title')}</p>
          <p className="mt-1 text-[17px] font-semibold text-ink">
            {streak > 0 ? t('checkin.streak', { n: streak }) : t('checkin.noStreak')}
          </p>
          <p className="mt-0.5 text-[13px] text-ink-3">
            {todayRecord
              ? nextBonusText(t, streak)
              : checkInReward(upcoming) > checkInReward(1)
                ? t('checkin.bonusToday', { fish: checkInReward(upcoming) })
                : nextBonusText(t, streak)}
          </p>
        </div>

        <div className="relative mt-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 [grid-area:actions]">
          {todayRecord ? (
            <p className="flex h-11 max-w-full items-center gap-1.5 whitespace-nowrap rounded-xl bg-[color-mix(in_oklab,var(--clover)_12%,transparent)] px-3 text-sm font-medium text-ink @sm:gap-2 @sm:px-4">
              <Check size={18} className="shrink-0 text-clover" strokeWidth={3} />
              {t('checkin.done')}
              <span className="sr-only">{t('checkin.earned', { fish: todayRecord.fish })}</span>
              <span aria-hidden className="flex shrink-0 items-center gap-1 text-ink-2">
                · +{todayRecord.fish} <Fish scale={1} />
              </span>
            </p>
          ) : (
            <Button variant="primary" size="lg" onClick={doCheckIn} disabled={busy}>
              {t('checkin.button')}
              <span className="flex items-center gap-1 rounded-md bg-black/15 px-1.5 py-0.5 text-[13px]">
                +{checkInReward(upcoming)} <Fish scale={1} />
              </span>
            </Button>
          )}
          <span className="whitespace-nowrap text-[12px] text-ink-3">
            {todayRecord?.clover
              ? t('checkin.cloverToday')
              : todayRecord
                ? t('checkin.cloverChanceTomorrow', { pct: chancePct(cloverChance(streak + 1), locale) })
                : t('checkin.cloverChance', { pct: chancePct(cloverChance(upcoming), locale) })}
          </span>

          <AnimatePresence>
            {burst ? (
              <motion.span
                key={burst.key}
                aria-hidden
                className="pixel pixel-24 pointer-events-none absolute -top-2 left-4 text-clover"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: [0, 1, 1, 0], y: reduceMotion ? 0 : -30 }}
                transition={{ duration: 1.2, ease: 'easeOut' }}
              >
                +{burst.fish}
              </motion.span>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      {gap.length > 0 ? <GapRow gap={gap.length} wallet={wallet} onFill={async () => {
        try {
          const filled = await fillCheckInGap(db, today);
          toast({ message: t('checkin.filled', { n: filled.length }) });
          onSpend?.();
        } catch (error) {
          reportError(error);
        }
      }} /> : null}

      <WalletRow
        wallet={wallet}
        onBuy={async () => {
          try {
            await buyCard(db, today);
            toast({ message: t('card.bought') });
            onSpend?.();
          } catch (error) {
            reportError(error);
          }
        }}
      />

      <AnimatePresence>{burst?.clover ? <CloverFlash key={burst.key} /> : null}</AnimatePresence>
    </section>
  );
}

/** Chances step by 0.5%, so keep one decimal (5.5%, not 6%). */
function chancePct(chance: number, locale: string) {
  return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', { style: 'percent', maximumFractionDigits: 1 }).format(chance);
}

function nextBonusText(t: ReturnType<typeof useI18n>['t'], streak: number) {
  const next = nextBonus(streak);
  return t('checkin.nextBonus', { n: next.inDays, fish: next.fish });
}

function GapRow({ gap, wallet, onFill }: { gap: number; wallet: Wallet; onFill: () => Promise<void> }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  if (gap > MAX_CARDS) {
    return <p className="border-t border-line px-4 py-3 text-[13px] text-ink-3 @sm:px-5 @md:px-6">{t('checkin.gapTooLong', { n: gap })}</p>;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2/50 px-4 py-3 @sm:px-5 @md:px-6">
      <p className="text-[13px] text-ink-2">{t('checkin.gap', { n: gap })}</p>
      <Button
        size="sm"
        disabled={busy || wallet.cards < gap}
        title={wallet.cards < gap ? t('error.no-card', { need: gap, have: wallet.cards }) : undefined}
        onClick={async () => {
          setBusy(true);
          await onFill();
          setBusy(false);
        }}
      >
        <Ticket size={14} />
        {t('checkin.fillGap')}
      </Button>
    </div>
  );
}

function WalletRow({ wallet, onBuy }: { wallet: Wallet; onBuy: () => Promise<void> }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const block = buyCardBlock(wallet);
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-4 py-3 @sm:px-5 @md:px-6" aria-label={t('wallet.label')} role="group">
      <WalletItem icon={<Fish scale={2} />} label={t('wallet.fish')} value={String(wallet.fish)} rolling={wallet.fish} />
      <WalletItem icon={<Clover scale={1} />} label={t('wallet.clovers')} value={String(wallet.clovers)} />
      <WalletItem
        icon={<Ticket size={16} className="text-accent" />}
        label={t('wallet.cards')}
        value={t('wallet.cardsValue', { n: wallet.cards, max: MAX_CARDS })}
      />
      <Button
        size="sm"
        variant="ghost"
        className="ml-auto"
        disabled={busy || block !== null}
        title={block ? t(`error.${block}`) : t('card.buyTitle', { price: CARD_PRICE })}
        aria-label={t('card.buyTitle', { price: CARD_PRICE })}
        onClick={async () => {
          setBusy(true);
          await onBuy();
          setBusy(false);
        }}
      >
        {t('card.buy')}
        <span className="flex items-center gap-1 text-ink-3">
          {CARD_PRICE} <Fish scale={1} />
        </span>
      </Button>
    </div>
  );
}

/** `rolling`: animate the number when it changes (it settles within a second). */
function WalletItem({ icon, label, value, rolling }: { icon: ReactNode; label: string; value: string; rolling?: number }) {
  return (
    <span className="flex items-center gap-2" title={label}>
      <span className="grid h-5 place-items-center">{icon}</span>
      <span className="sr-only">{label}</span>
      {rolling === undefined ? (
        <span className="pixel pixel-24 text-ink">{value}</span>
      ) : (
        <CountUp value={rolling} className="pixel pixel-24 text-ink" />
      )}
    </span>
  );
}

const SPARKS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2;
  return { x: Math.cos(angle) * 90, y: Math.sin(angle) * 70 };
});

/** Full-card shine when a lucky clover drops. */
function CloverFlash() {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute inset-0 grid place-items-center bg-[radial-gradient(circle,color-mix(in_oklab,var(--clover)_22%,transparent),transparent_70%)]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <motion.div
        initial={reduceMotion ? false : { scale: 0.2, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14 }}
      >
        <Clover scale={6} />
      </motion.div>
      {reduceMotion
        ? null
        : SPARKS.map((s, i) => (
            <motion.span
              key={i}
              className="absolute size-1.5 bg-clover"
              initial={{ x: 0, y: 0, opacity: 1 }}
              animate={{ x: s.x, y: s.y, opacity: 0 }}
              transition={{ duration: 0.9, delay: 0.1 + (i % 3) * 0.05, ease: 'easeOut' }}
            />
          ))}
    </motion.div>
  );
}
