import { useContext, useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useI18n, type MessageKey } from '../../i18n';
import { CatCompanion, type CatMood } from '../pixel/CatCompanion';
import { Clover } from '../pixel/Clover';
import { Fish } from '../pixel/Fish';
import { Moon } from '../pixel/SleepSprites';
import { Tomato } from '../pixel/Tomato';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { closeTour, openTour, TourEnabled, tourSeen, useTourOpen } from './tour';

interface Step {
  title: MessageKey;
  body: MessageKey;
  mood: CatMood;
  /** Small sprites beside the cat. */
  props?: ReactNode;
}

const STEPS: Step[] = [
  { title: 'tour.welcome.title', body: 'tour.welcome.body', mood: 'awake', props: <Clover scale={3} /> },
  { title: 'tour.habits.title', body: 'tour.habits.body', mood: 'happy', props: <Fish scale={3} /> },
  {
    title: 'tour.checkin.title',
    body: 'tour.checkin.body',
    mood: 'awake',
    props: (
      <>
        <Fish scale={3} />
        <Clover scale={3} />
      </>
    ),
  },
  {
    title: 'tour.focusSleep.title',
    body: 'tour.focusSleep.body',
    mood: 'focus',
    props: (
      <>
        <Tomato scale={3} />
        <Moon scale={3} />
      </>
    ),
  },
  { title: 'tour.cat.title', body: 'tour.cat.body', mood: 'party' },
];

/** First visit (SPEC §14 phase 10): a few cards on what the app does. Replay it from Settings. */
export function WelcomeTour() {
  const enabled = useContext(TourEnabled);
  const isOpen = useTourOpen();

  useEffect(() => {
    if (enabled && !tourSeen()) openTour();
  }, [enabled]);

  return enabled && isOpen ? <Tour /> : null;
}

function Tour() {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const step = STEPS[index]!;
  const last = index === STEPS.length - 1;
  const go = (delta: number) => {
    setDirection(delta);
    setIndex((i) => Math.min(STEPS.length - 1, Math.max(0, i + delta)));
  };

  return (
    <Modal
      title={t(step.title)}
      onClose={closeTour}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="img" aria-label={t('tour.progress', { n: index + 1, total: STEPS.length })}>
            {STEPS.map((s, i) => (
              <span
                key={s.title}
                className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? 'w-5 bg-accent' : 'w-1.5 bg-line-strong'}`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {index === 0 ? (
              <Button variant="ghost" onClick={closeTour}>
                {t('tour.skip')}
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => go(-1)}>
                {t('tour.back')}
              </Button>
            )}
            <Button variant="primary" onClick={last ? closeTour : () => go(1)}>
              {t(last ? 'tour.start' : 'tour.next')}
            </Button>
          </div>
        </div>
      }
    >
      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div
          key={index}
          initial={reduceMotion ? false : { opacity: 0, x: 24 * direction }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -24 * direction }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          <div aria-hidden className="flex h-32 items-end justify-center gap-4 rounded-2xl bg-surface-2 pb-4">
            <CatCompanion mood={step.mood} scale={4} />
            {step.props ? <div className="flex items-end gap-2 pb-1">{step.props}</div> : null}
          </div>
          {/* Room for the longest step, so the buttons stay put while you click through. */}
          <p className="mt-4 min-h-[5.75rem] text-sm leading-relaxed text-ink-2">{t(step.body)}</p>
        </motion.div>
      </AnimatePresence>
    </Modal>
  );
}
