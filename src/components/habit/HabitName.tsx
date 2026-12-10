import { isMasked, MASK, usePrivateMode } from '../../lib/privacy';

/**
 * A habit's name, or •••• when it is hidden (SPEC §11). Hovering it, or
 * focusing it (or the link / button around it), shows the real name.
 * Screen readers always hear the real name: hiding is only for eyes nearby.
 */
export function HabitName({ habit, className = '' }: { habit: { name: string; private?: boolean }; className?: string }) {
  const privateMode = usePrivateMode();
  if (!isMasked(habit, privateMode)) return <span className={className}>{habit.name}</span>;
  return (
    <span className={`private-name ${className}`} data-private="">
      <span aria-hidden className="private-mask">
        {MASK}
      </span>
      <span className="private-real">{habit.name}</span>
    </span>
  );
}
