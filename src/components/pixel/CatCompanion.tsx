import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useI18n } from '../../i18n';
import { useShop } from '../../db/DbContext';
import { catFrames, catPalette, PLAIN_LOOK, type Look } from './catLook';
import type { PoseName } from './catSprites';
import { PixelSprite } from './PixelSprite';

/**
 * - `asleep`: not checked in yet
 * - `awake`: checked in, under half of today's habits done
 * - `happy`: at least half done
 * - `party`: everything done — rolls around
 * - `focus`: a pomodoro is running — glasses on, reading (SPEC §7)
 * - `break`: on a break — stretches now and then
 * - `fish`: a pomodoro just finished — brings a fish
 * - `badge`: proud of its milestones — holds up a medal (SPEC §7)
 */
export type CatMood = 'asleep' | 'awake' | 'happy' | 'party' | 'focus' | 'break' | 'fish' | 'badge';

/** Pick the mood from today's check-in and habit progress. */
export function catMood(checkedIn: boolean, done: number, total: number): CatMood {
  if (!checkedIn) return 'asleep';
  if (total > 0 && done >= total) return 'party';
  if (total > 0 && done * 2 >= total) return 'happy';
  return 'awake';
}

/** Cycles idle frames: `holds[i]` is how long frame i stays, in ms. */
function useFrame(count: number, holds: readonly number[], active: boolean): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active || count < 2) {
      setFrame(0);
      return;
    }
    let current = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      timer = setTimeout(() => {
        current = (current + 1) % count;
        setFrame(current);
        tick();
      }, holds[current] ?? 600);
    };
    tick();
    return () => clearTimeout(timer);
  }, [count, active, holds]);
  return frame;
}

/** Stable per pose so the frame timer only restarts when the pose changes. */
const BLINK = [3400, 160] as const;
const WAG = [650, 650] as const;
const SWAY = [2200, 900] as const;

const POSE: Record<CatMood, PoseName> = {
  asleep: 'sleep',
  awake: 'sit',
  happy: 'happy',
  party: 'happy',
  focus: 'read',
  break: 'happy',
  fish: 'fish',
  badge: 'badge',
};
// Awake: eyes open, a quick blink now and then. Reading: an unhurried tail. Otherwise a lazy wag.
const HOLDS: Record<CatMood, readonly number[]> = {
  asleep: WAG,
  awake: BLINK,
  happy: WAG,
  party: WAG,
  focus: SWAY,
  break: WAG,
  fish: WAG,
  badge: WAG,
};
const MOTION: Partial<Record<CatMood, string>> = {
  asleep: 'cat-breathe',
  party: 'cat-roll',
  break: 'cat-stretch',
  fish: 'cat-hop',
};

const LABEL = {
  asleep: 'cat.asleep',
  awake: 'cat.awake',
  happy: 'cat.happy',
  party: 'cat.party',
  focus: 'cat.focus',
  break: 'cat.break',
  fish: 'cat.fish',
  badge: 'cat.badge',
} as const;

/**
 * The home companion: original pixel cat whose pose follows the day, in the
 * coat and accessories chosen on the cat page (or `look`, for previews).
 */
export function CatCompanion({ mood, scale = 4, look }: { mood: CatMood; scale?: number; look?: Look }) {
  const shop = useShop();
  const shown = look ?? (shop ? { cat: shop.outfit.cat, wear: shop.outfit.wear } : PLAIN_LOOK);
  return <CatFigure mood={mood} scale={scale} look={shown} />;
}

/** The cat itself, in a given look; needs no database (the Discord focus room uses it too). */
export function CatFigure({ mood, scale = 4, look: shown = PLAIN_LOOK }: { mood: CatMood; scale?: number; look?: Look }) {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion() ?? false;
  const previous = useRef(mood);
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    if (previous.current === 'asleep' && mood !== 'asleep' && !reduceMotion) {
      setWaking(true);
      const timer = setTimeout(() => setWaking(false), 900);
      previous.current = mood;
      return () => clearTimeout(timer);
    }
    previous.current = mood;
  }, [mood, reduceMotion]);

  const frames = catFrames(POSE[mood], shown);
  const frame = useFrame(frames.length, HOLDS[mood], !reduceMotion);
  const rows = frames[frame] ?? frames[0]!;

  const motionClass = reduceMotion ? '' : waking ? 'cat-wake' : (MOTION[mood] ?? '');

  return (
    <div
      role="img"
      aria-label={t(LABEL[mood])}
      className="relative flex items-end justify-center"
      style={{ width: 25 * scale, height: 17 * scale }}
    >
      <div className={`origin-bottom ${motionClass}`}>
        <PixelSprite rows={rows} palette={catPalette(shown.cat)} scale={scale} />
      </div>
      {mood === 'asleep' ? (
        <>
          <span aria-hidden className="float-z pixel pixel-24 absolute -top-5 right-0 text-ink-3">z</span>
          <span aria-hidden className="float-z pixel pixel-12 absolute right-4 top-1 text-ink-3 [animation-delay:1.4s]">z</span>
        </>
      ) : null}
    </div>
  );
}
