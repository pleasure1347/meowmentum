import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';

/**
 * A number that rolls to its new value when it changes (the fish balance after
 * a tick or a purchase). Shows the value straight away on first render.
 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    if (from.current === value) return;
    const start = from.current;
    from.current = value;
    if (reduceMotion) {
      setShown(value);
      return;
    }
    const controls = animate(start, value, {
      duration: Math.min(0.9, 0.25 + Math.abs(value - start) * 0.02),
      ease: 'easeOut',
      onUpdate: (v) => setShown(Math.round(v)),
    });
    return () => controls.stop();
  }, [value, reduceMotion]);

  return <span className={className}>{shown}</span>;
}
