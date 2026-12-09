interface StatTileProps {
  label: string;
  value: string | number;
  unit?: string;
  /** One quiet line of context under the value, e.g. the goal it compares to. */
  hint?: string;
}

/** Label + big pixel number. Text stays in ink colors; color belongs to marks. */
export function StatTile({ label, value, unit, hint }: StatTileProps) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3.5">
      <p className="text-[12px] text-ink-2">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1">
        <span className="pixel pixel-36 text-ink">{value}</span>
        {unit ? <span className="text-[13px] text-ink-2">{unit}</span> : null}
      </p>
      {hint ? <p className="mt-1 text-[12px] leading-snug text-ink-3">{hint}</p> : null}
    </div>
  );
}
