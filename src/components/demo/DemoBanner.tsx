import { FlaskConical } from 'lucide-react';
import { useI18n } from '../../i18n';
import { IS_DEMO, leaveDemo } from '../../lib/demo';

/** Says plainly that this tab shows made-up data, with the way out. */
export function DemoBanner() {
  const { t } = useI18n();
  if (!IS_DEMO) return null;
  return (
    <div role="note" className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-dashed border-accent/50 bg-accent-soft px-4 py-3 text-[13px] text-ink-2">
      <FlaskConical size={16} aria-hidden className="shrink-0 text-accent" />
      <p className="min-w-0 flex-1">{t('demo.banner')}</p>
      <button type="button" onClick={leaveDemo} className="shrink-0 rounded-lg px-2 py-1 font-medium text-accent underline-offset-4 hover:underline">
        {t('demo.leave')}
      </button>
    </div>
  );
}
