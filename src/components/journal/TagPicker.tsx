import { Check } from 'lucide-react';
import { MOOD_TAGS, type MoodTag } from '../../domain/journal';
import { useI18n, type MessageKey } from '../../i18n';

export const tagLabel = (tag: MoodTag): MessageKey => `tag.${tag}` as MessageKey;

/** Feelings as toggle chips: any number, none needed. */
export function TagPicker({ value, onChange }: { value: readonly MoodTag[]; onChange: (tags: MoodTag[]) => void }) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t('journal.tagsTitle')} className="flex flex-wrap gap-1.5">
      {MOOD_TAGS.map((tag) => {
        const on = value.includes(tag);
        return (
          <button
            key={tag}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== tag) : MOOD_TAGS.filter((x) => x === tag || value.includes(x)))}
            className={`flex h-8 items-center gap-1 rounded-full border px-3 text-[13px] transition ${
              on ? 'border-accent bg-accent-soft font-medium text-ink' : 'border-line text-ink-2 hover:border-line-strong hover:text-ink'
            }`}
          >
            {on ? <Check size={13} className="text-accent" /> : null}
            {t(tagLabel(tag))}
          </button>
        );
      })}
    </div>
  );
}

/** Read-only chips for a list row. */
export function TagChips({ tags }: { tags: readonly MoodTag[] }) {
  const { t } = useI18n();
  if (tags.length === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {tags.map((tag) => (
        <span key={tag} className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] text-ink-2">
          {t(tagLabel(tag))}
        </span>
      ))}
    </span>
  );
}
