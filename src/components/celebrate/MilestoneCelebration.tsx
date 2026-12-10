import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useReducedMotion } from 'motion/react';
import { playSfx } from '../../audio/sfx';
import { useDb, useHabits, useMilestones } from '../../db/DbContext';
import { claimNewMilestones } from '../../db/milestonesRepo';
import type { Milestone } from '../../domain/milestones';
import type { Habit } from '../../domain/types';
import { useI18n } from '../../i18n';
import { onBackdrop, whenNoDialogOpen } from '../../lib/dialogs';
import { Medal, ribbonFor } from '../milestones/Medal';
import { milestoneTitle } from '../milestones/milestoneText';
import { CatCompanion } from '../pixel/CatCompanion';
import { Fish } from '../pixel/Fish';
import { Button } from '../ui/Button';
import { startConfetti } from './confetti';
import { useHabitLabel } from '../../lib/privacy';

/**
 * Celebrates milestones as they are reached (SPEC §9). New ones are claimed
 * while this tab is in view, in one transaction, so when several tabs are
 * open only one of them celebrates each. The card waits until no other
 * dialog is open, and everything that arrived together shares one card.
 */
export function MilestoneCelebration() {
  const db = useDb();
  const milestones = useMilestones();
  const habits = useHabits();
  const { pathname } = useLocation();
  const [queue, setQueue] = useState<Milestone[]>([]);
  /** The page the card opened on; null while no card is open. */
  const [shownOn, setShownOn] = useState<string | null>(null);
  const latest = useRef(milestones);
  latest.current = milestones;
  const here = useRef(pathname);
  here.current = pathname;
  const mounted = useRef(false);
  const ids = milestones?.map((m) => m.id).join('\n');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (ids === undefined) return;
    const claim = () => {
      const reached = latest.current;
      if (!reached || document.visibilityState !== 'visible') return;
      claimNewMilestones(
        db,
        reached.map((m) => m.id),
      ).then(
        (fresh) => {
          // Claimed is claimed: even if the list moved on meanwhile, these still get their card.
          if (!mounted.current || fresh.length === 0) return;
          const arrived = reached.filter((m) => fresh.includes(m.id));
          setQueue((q) => [...q, ...arrived.filter((m) => !q.some((x) => x.id === m.id))]);
        },
        // Losing one celebration beats breaking the page.
        () => {},
      );
    };
    claim();
    document.addEventListener('visibilitychange', claim);
    return () => document.removeEventListener('visibilitychange', claim);
  }, [db, ids]);

  const waiting = queue.length > 0 && shownOn === null;
  useEffect(() => {
    if (!waiting) return;
    return whenNoDialogOpen(() => setShownOn(here.current));
  }, [waiting]);

  // Leaving the page closes the card (its link to the wall, or the back
  // button). Closing only once the route change has committed lets the page
  // left behind first drop what it was waiting to show after the card, such
  // as the sleep question after check-in; the router moves asynchronously.
  useEffect(() => {
    if (shownOn === null || shownOn === pathname) return;
    setShownOn(null);
    setQueue([]);
  }, [shownOn, pathname]);

  if (shownOn === null || queue.length === 0) return null;
  return (
    <CelebrationCard
      milestones={queue}
      habits={habits ?? []}
      onClose={() => {
        setShownOn(null);
        setQueue([]);
      }}
    />
  );
}

function CelebrationCard({ milestones, habits, onClose }: { milestones: Milestone[]; habits: Habit[]; onClose: () => void }) {
  const { t } = useI18n();
  const habitLabel = useHabitLabel();
  const onWall = useLocation().pathname === '/cat';
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const pressedBackdrop = useRef(false);
  const reduceMotion = useReducedMotion() ?? false;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    okRef.current?.focus();
    playSfx('milestone');
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  // Confetti once the card has settled in (its entry transition moves it), never with reduced motion.
  useEffect(() => {
    if (reduceMotion) return;
    let stop = () => {};
    const timer = setTimeout(() => {
      const canvas = canvasRef.current;
      const card = cardRef.current;
      if (!canvas || !card) return;
      const box = card.getBoundingClientRect();
      stop = startConfetti(canvas, { x: box.left + box.width / 2, y: box.top + box.height * 0.3 });
    }, 200);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [reduceMotion]);

  const habitById = new Map(habits.map((h) => [h.id, h]));
  const fish = milestones.reduce((sum, m) => sum + m.fish, 0);

  return (
    <dialog
      ref={dialogRef}
      className="modal celebrate"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = onBackdrop(e);
      }}
      onClick={(e) => {
        if (pressedBackdrop.current && onBackdrop(e)) onClose();
        pressedBackdrop.current = false;
      }}
    >
      {/* Behind the card, over the dimmed page: the dialog is its own stacking context. */}
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 -z-10 size-full" />
      <div ref={cardRef} className="relative rounded-2xl border border-line bg-surface px-5 pb-5 pt-7 text-center shadow-2xl shadow-black/40 sm:px-6">
        <div className="cat-hop mx-auto w-fit origin-bottom">
          <CatCompanion mood="badge" scale={5} />
        </div>
        <h2 id={titleId} className="pixel pixel-24 mt-5 text-ink">
          {milestones.length === 1 ? t('celebrate.title') : t('celebrate.titleMany', { n: milestones.length })}
        </h2>
        <ul className="mt-4 flex max-h-[40dvh] flex-col gap-2 overflow-y-auto text-left">
          {milestones.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2">
              <Medal ribbon={ribbonFor(m, (id) => habitById.get(id)?.color)} earned scale={2} />
              <span className="min-w-0 flex-1 text-[14px] font-medium text-ink">
                {milestoneTitle(t, m, (id) => {
                  const habit = habitById.get(id);
                  return habit ? habitLabel(habit) : '';
                })}
              </span>
              <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-ink-2">
                +{m.fish}
                <Fish scale={1} />
                <span className="sr-only">{t('wallet.fish')}</span>
              </span>
            </li>
          ))}
        </ul>
        {milestones.length > 1 ? <p className="mt-3 text-[13px] text-ink-2">{t('celebrate.total', { fish })}</p> : null}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link
            to="/cat"
            // Elsewhere the route change closes the card; on the wall itself there is nowhere to go.
            onClick={onWall ? onClose : undefined}
            className="inline-flex h-10 items-center rounded-xl border border-line bg-surface-2 px-4 text-sm font-medium text-ink transition hover:border-line-strong hover:bg-surface-3"
          >
            {t('celebrate.wall')}
          </Link>
          <Button ref={okRef} variant="primary" onClick={onClose}>
            {t('celebrate.ok')}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
