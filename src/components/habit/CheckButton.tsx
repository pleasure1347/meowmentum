import { useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import { habitColorVar, habitOnColorVar, type HabitColor } from '../../domain/habitColors';

type Size = 'sm' | 'md' | 'lg';

const BOX: Record<Size, string> = {
  sm: 'size-9 rounded-[10px]',
  md: 'size-11 rounded-xl',
  lg: 'size-14 rounded-2xl',
};
const ICON: Record<Size, number> = { sm: 18, md: 22, lg: 28 };

interface CheckButtonProps {
  done: boolean;
  color: HabitColor;
  label: string;
  onToggle: (done: boolean) => void;
  size?: Size;
  /** Dashed outline for a day that is still open but easy to forget. */
  hint?: boolean;
}

/** The habit check: fills with the habit color, pops, and throws a little pixel burst. */
export function CheckButton({ done, color, label, onToggle, size = 'md', hint = false }: CheckButtonProps) {
  const [burst, setBurst] = useState(0);
  const reduceMotion = useReducedMotion();
  const style = { '--hc': habitColorVar(color), color: habitOnColorVar(color) } as CSSProperties;

  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      title={label}
      onClick={() => {
        if (!done) setBurst((n) => n + 1);
        onToggle(!done);
      }}
      whileTap={reduceMotion ? undefined : { scale: 0.88 }}
      style={style}
      className={`relative grid shrink-0 place-items-center border-2 transition-colors duration-150 ${BOX[size]} ${
        done
          ? 'border-[var(--hc)] bg-[var(--hc)]'
          : `bg-transparent hover:border-[var(--hc)] hover:bg-[color-mix(in_oklab,var(--hc)_12%,transparent)] ${
              hint ? 'border-dashed border-[var(--hc)]' : 'border-line-strong'
            }`
      }`}
    >
      <AnimatePresence initial={false}>
        {done ? (
          <motion.span
            key="check"
            className="grid place-items-center"
            initial={reduceMotion ? false : { scale: 0.3, opacity: 0, rotate: -20 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0.3, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 20 }}
          >
            <Check size={ICON[size]} strokeWidth={3.25} />
          </motion.span>
        ) : null}
      </AnimatePresence>
      {burst > 0 && !reduceMotion ? <Burst key={burst} /> : null}
    </motion.button>
  );
}

const PARTICLES = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2 + 0.3;
  const distance = 26 + (i % 3) * 6;
  return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, clover: i % 2 === 1 };
});

/** Square "pixels" flying outward — habit color and clover green. */
function Burst() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
      {PARTICLES.map((p, i) => (
        <motion.span
          key={i}
          className="absolute size-[5px]"
          style={{ background: p.clover ? 'var(--clover)' : 'var(--hc)' }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: p.x, y: p.y, opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.55, ease: [0.2, 0.7, 0.3, 1] }}
        />
      ))}
    </span>
  );
}
