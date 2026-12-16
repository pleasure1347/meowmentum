import { motion, useReducedMotion } from 'motion/react';
import { MOOD_LEVELS, type MoodLevel } from '../../domain/journal';
import { useI18n, type MessageKey } from '../../i18n';
import { MoodFace } from './MoodFace';

export const moodLabel = (level: MoodLevel): MessageKey => `mood.${level}` as MessageKey;

interface MoodPickerProps {
  value: MoodLevel | null;
  onChange: (level: MoodLevel | null) => void;
  /** Tapping the chosen mood again clears it (the editor); off for the one-tap card. */
  allowClear?: boolean;
  disabled?: boolean;
}

/** Five cat faces, awful → great. The chosen one hops and keeps a ring. */
export function MoodPicker({ value, onChange, allowClear = false, disabled = false }: MoodPickerProps) {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  return (
    <div role="group" aria-label={t('mood.pick')} className="grid grid-cols-5 gap-1.5">
      {MOOD_LEVELS.map((level) => {
        const chosen = value === level;
        return (
          <motion.button
            key={level}
            type="button"
            disabled={disabled}
            aria-pressed={chosen}
            aria-label={t(moodLabel(level))}
            title={t(moodLabel(level))}
            onClick={() => {
              if (chosen && !allowClear) return;
              onChange(chosen ? null : level);
            }}
            whileTap={reduceMotion ? undefined : { scale: 0.9 }}
            className={`flex flex-col items-center gap-1 rounded-xl px-1 pb-1.5 pt-2 transition disabled:opacity-50 ${
              chosen ? 'bg-accent-soft shadow-[inset_0_0_0_2px_var(--color-accent)]' : 'hover:bg-surface-2'
            } ${value !== null && !chosen ? 'opacity-60 hover:opacity-100' : ''}`}
          >
            <motion.span
              key={chosen ? 'on' : 'off'}
              initial={chosen && !reduceMotion ? { y: 0 } : false}
              animate={chosen && !reduceMotion ? { y: [0, -6, 0] } : undefined}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="block"
            >
              <MoodFace level={level} scale={3} />
            </motion.span>
            <span className={`text-[11px] leading-tight ${chosen ? 'font-medium text-ink' : 'text-ink-3'}`}>{t(moodLabel(level))}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
