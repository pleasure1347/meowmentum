import { motion, useReducedMotion } from 'motion/react';
import { useI18n } from '../../i18n';
import { Clover } from '../pixel/Clover';

/** Daily progress as a four-leaf clover: each leaf is a quarter; all four = everything done. */
export function TodayProgress({ done, total }: { done: number; total: number }) {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const complete = total > 0 && done >= total;
  const lit = complete ? 4 : total > 0 ? Math.floor((done / total) * 4) : 0;

  return (
    <div
      role="img"
      aria-label={t('today.progressLabel', { done, total })}
      className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2"
    >
      <motion.div
        key={complete ? 'complete' : 'partial'}
        initial={reduceMotion || !complete ? false : { rotate: -25, scale: 0.7 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 14 }}
      >
        <Clover lit={lit} scale={3} />
      </motion.div>
      <span className="pixel pixel-24 tabular-nums text-ink">
        {done}
        <span className="text-ink-3">/{total}</span>
      </span>
    </div>
  );
}
