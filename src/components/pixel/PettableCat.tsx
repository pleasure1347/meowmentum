import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useI18n } from '../../i18n';
import { PixelSprite } from './PixelSprite';
import { HEART, HEART_PALETTE } from './sprites';

/**
 * Click (or tap) the cat: it hops and a heart floats up. Just for fun and
 * nothing is saved, so it is not a button: the cat keeps its own label (its mood).
 */
export function PettableCat({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const [pets, setPets] = useState(0);

  return (
    <span onClick={() => setPets((n) => n + 1)} title={t('cat.pet')} className="relative block cursor-pointer select-none">
      <motion.span
        key={pets}
        className="block"
        initial={false}
        animate={pets > 0 && !reduceMotion ? { y: [0, -10, 0, -3, 0], scaleY: [1, 1.04, 0.94, 1.02, 1] } : undefined}
        transition={{ duration: 0.55, ease: 'easeOut' }}
      >
        {children}
      </motion.span>
      <AnimatePresence>
        {pets > 0 ? (
          <motion.span
            key={pets}
            aria-hidden
            className="pointer-events-none absolute -top-1 left-1/2"
            initial={{ opacity: 0, x: '-50%', y: 0, scale: 0.6 }}
            animate={{ opacity: [0, 1, 1, 0], y: reduceMotion ? 0 : -28, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
          >
            <PixelSprite rows={HEART} palette={HEART_PALETTE} scale={3} />
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}
