import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { useI18n, type MessageKey } from '../../i18n';
import { Modal } from '../ui/Modal';

type HelpPage = 'today' | 'plan' | 'focus' | 'sleep' | 'journal' | 'stats' | 'cat';

const PAGE_NAME: Record<HelpPage, MessageKey> = {
  today: 'nav.today',
  plan: 'plan.pageTitle',
  focus: 'nav.focus',
  sleep: 'nav.sleep',
  journal: 'nav.journal',
  stats: 'nav.stats',
  cat: 'nav.cat',
};

const ITEMS: Record<HelpPage, MessageKey[]> = {
  today: ['help.today.1', 'help.today.2', 'help.today.3', 'help.today.4', 'help.today.5', 'help.today.6', 'help.today.7'],
  plan: ['help.plan.1', 'help.plan.2', 'help.plan.3', 'help.plan.4', 'help.plan.5'],
  focus: ['help.focus.1', 'help.focus.2', 'help.focus.3', 'help.focus.4', 'help.focus.5'],
  sleep: ['help.sleep.1', 'help.sleep.2', 'help.sleep.3', 'help.sleep.4'],
  journal: ['help.journal.1', 'help.journal.2', 'help.journal.3', 'help.journal.4'],
  stats: ['help.stats.1', 'help.stats.2', 'help.stats.3', 'help.stats.4', 'help.stats.5'],
  cat: ['help.cat.1', 'help.cat.2', 'help.cat.3', 'help.cat.4'],
};

/** The "?" beside a page title: how the page's features work, and the rules behind the numbers. */
export function PageHelp({ page }: { page: HelpPage }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const name = t(PAGE_NAME[page]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('help.open', { page: name })}
        title={t('help.open', { page: name })}
        className="grid size-8 shrink-0 place-items-center rounded-full text-ink-3 transition hover:bg-surface-2 hover:text-accent"
      >
        <CircleHelp size={20} />
      </button>
      {open ? (
        <Modal title={t('help.title', { page: name })} onClose={() => setOpen(false)}>
          <ul className="space-y-2.5">
            {ITEMS[page].map((key) => (
              <li key={key} className="flex gap-2.5 text-sm leading-relaxed text-ink-2">
                <span aria-hidden className="mt-[0.55em] size-1.5 shrink-0 rounded-[2px] bg-accent" />
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
        </Modal>
      ) : null}
    </>
  );
}
