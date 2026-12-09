import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useI18n } from '../../i18n';
import { CAT_HAPPY, CAT_SIT } from './catSprites';
import { PixelSprite } from './PixelSprite';
import { CAT_PALETTE, CAT_SLEEPING } from './sprites';

/**
 * - `asleep`: not checked in yet
 * - `awake`: checked in, under half of today's habits done
 * - `happy`: at least half done
 * - `party`: everything done — rolls around
 */
export type CatMood = 'asleep' | 'awake' | 'happy' | 'party';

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

const LABEL = { asleep: 'cat.asleep', awake: 'cat.awake', happy: 'cat.happy', party: 'cat.party' } as const;

/** The home companion: original pixel cat whose pose follows the day. */
export function CatCompanion({ mood, scale = 4 }: { mood: CatMood; scale?: number }) {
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

  const frames = mood === 'asleep' ? [CAT_SLEEPING] : mood === 'awake' ? CAT_SIT : CAT_HAPPY;
  // Awake: eyes open, a quick blink now and then. Happy/party: lazy tail wag.
  const holds = mood === 'awake' ? BLINK : WAG;
  const frame = useFrame(frames.length, holds, !reduceMotion);
  const rows = frames[frame] ?? frames[0]!;

  const motionClass = reduceMotion
    ? ''
    : waking
      ? 'cat-wake'
      : mood === 'asleep'
        ? 'cat-breathe'
        : mood === 'party'
          ? 'cat-roll'
          : '';

  return (
    <div
      role="img"
      aria-label={t(LABEL[mood])}
      className="relative flex items-end justify-center"
      style={{ width: 25 * scale, height: 17 * scale }}
    >
      <div className={`origin-bottom ${motionClass}`}>
        <PixelSprite rows={rows} palette={CAT_PALETTE} scale={scale} />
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
