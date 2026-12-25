import { useId, useState, type FormEvent } from 'react';
import { GripVertical, Plus, X } from 'lucide-react';
import { useDb } from '../../db/DbContext';
import { addIdea, deleteIdea } from '../../db/plannerRepo';
import { DomainError, type DomainErrorCode } from '../../domain/errors';
import { MAX_IDEAS, PLAN_TITLE_MAX, type PlanIdea } from '../../domain/planner';
import { useI18n, type MessageKey } from '../../i18n';
import { MASK, usePrivateMode } from '../../lib/privacy';
import { useReportError } from '../habit/useReportError';
import { Button } from '../ui/Button';

/** Drag data type for a list item dropped on the timeline (lower case: browsers lower-case it anyway). */
export const IDEA_MIME = 'application/x-meowmentum-idea';

/**
 * The not-yet-timed list (SPEC §5c): jot a thing down now, give it a time
 * later. On a computer an item drags onto the timeline; on a phone a tap
 * opens the form with a suggested time.
 */
export function IdeaList({ ideas, onSchedule }: { ideas: PlanIdea[]; onSchedule: (idea: PlanIdea) => void }) {
  const db = useDb();
  const report = useReportError();
  const privateMode = usePrivateMode();
  const { t } = useI18n();
  const inputId = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState<DomainErrorCode | null>(null);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await addIdea(db, text);
      setText('');
      setError(null);
    } catch (err) {
      if (err instanceof DomainError) setError(err.code);
      else report(err);
    }
  };

  return (
    <section aria-labelledby="plan-ideas" className="mb-3 rounded-2xl border border-line bg-surface px-3.5 pb-3 pt-3">
      <h2 id="plan-ideas" className="flex items-baseline gap-1.5 text-sm font-semibold text-ink">
        {t('plan.ideasTitle')}
        {ideas.length > 0 ? <span className="text-[12px] font-normal tabular-nums text-ink-3">{ideas.length}</span> : null}
      </h2>
      <p className="text-[12px] leading-relaxed text-ink-3">
        <span className="pointer-coarse:hidden">{t('plan.ideasSub')}</span>
        <span className="hidden pointer-coarse:inline">{t('plan.ideasSubTouch')}</span>
      </p>

      {ideas.length === 0 ? (
        <p className="mt-2 text-[13px] text-ink-2">{t('plan.ideasEmpty')}</p>
      ) : (
        <ul className="mt-2.5 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto" data-testid="idea-list">
          {ideas.map((idea) => {
            const title = privateMode ? MASK : idea.title;
            return (
              <li
                key={idea.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(IDEA_MIME, idea.id);
                  e.dataTransfer.setData('text/plain', idea.title);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                className="flex max-w-full items-center rounded-lg border border-line bg-surface-2 text-[13px] text-ink transition hover:border-line-strong pointer-fine:cursor-grab"
              >
                <GripVertical size={12} aria-hidden className="ml-1 shrink-0 text-ink-3 pointer-coarse:hidden" />
                <button type="button" onClick={() => onSchedule(idea)} aria-label={t('plan.ideaSchedule', { name: title })} className="min-w-0 truncate py-1.5 pl-1.5 pr-1 text-left">
                  {title}
                </button>
                <button
                  type="button"
                  onClick={() => deleteIdea(db, idea.id).catch(report)}
                  aria-label={t('plan.ideaDelete', { name: title })}
                  className="grid size-7 shrink-0 place-items-center rounded-md text-ink-3 transition hover:bg-surface-3 hover:text-ink"
                >
                  <X size={13} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={add} className="mt-2.5 flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          {t('plan.ideaPlaceholder')}
        </label>
        <input
          id={inputId}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          placeholder={t('plan.ideaPlaceholder')}
          maxLength={PLAN_TITLE_MAX}
          enterKeyHint="done"
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 text-[14px] text-ink outline-none transition placeholder:text-ink-3 focus:border-accent pointer-coarse:text-base"
        />
        <Button size="sm" type="submit">
          <Plus size={14} />
          {t('plan.ideaAdd')}
        </Button>
      </form>
      {error ? (
        <p role="alert" className="mt-1.5 text-[13px] text-danger">
          {t(`error.${error}` as MessageKey, { max: error === 'plan-ideas-full' ? MAX_IDEAS : PLAN_TITLE_MAX })}
        </p>
      ) : null}
    </section>
  );
}
