import { useState } from 'react';
import { MonitorDown } from 'lucide-react';
import { useI18n } from '../../i18n';
import { isStandalone } from '../../lib/pwa';
import { InstallDialog } from './InstallDialog';

/**
 * Always in view until the app is installed: in the sidebar (`variant="nav"`)
 * and in the phone header (`variant="icon"`). Hidden inside the installed app.
 */
export function InstallButton({ variant }: { variant: 'nav' | 'icon' }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [standalone] = useState(isStandalone);
  if (standalone) return null;

  return (
    <>
      {variant === 'nav' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-3 rounded-xl border border-dashed border-line-strong px-3 py-2.5 text-sm font-medium text-ink-2 transition hover:border-accent hover:bg-accent-soft hover:text-ink"
        >
          <MonitorDown size={18} className="text-accent" />
          {t('install.button')}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('install.button')}
          title={t('install.button')}
          className="grid size-10 place-items-center rounded-xl text-ink-2 transition hover:bg-surface-2"
        >
          <MonitorDown size={20} />
        </button>
      )}
      {open ? <InstallDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}
