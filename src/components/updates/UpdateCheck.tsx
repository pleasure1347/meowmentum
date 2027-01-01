import type { ReactNode } from 'react';
import { Check, Download, LoaderCircle, RefreshCw, TriangleAlert, WifiOff } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useUpdates } from '../../lib/updates';
import { Button } from '../ui/Button';

/**
 * Settings → 关于: this version, a 检查更新 button, and how the check went.
 * The same on the website, the home-screen app and the Windows app (SPEC §13).
 */
export function UpdateCheck() {
  const { t } = useI18n();
  const updates = useUpdates();
  const busy = updates.status === 'checking' || updates.status === 'downloading';

  let line: ReactNode = null;
  switch (updates.status) {
    case 'checking':
      line = <StatusText icon={<LoaderCircle size={15} className="animate-spin" />}>{t('updates.checking')}</StatusText>;
      break;
    case 'latest':
      line = <StatusText icon={<Check size={15} strokeWidth={3} className="text-clover" />}>{t('updates.latest')}</StatusText>;
      break;
    case 'downloading':
      line = (
        <StatusText icon={<Download size={15} className="text-accent" />}>
          {t('updates.downloading', { pct: updates.percent === null ? '' : `${updates.percent}%` })}
        </StatusText>
      );
      break;
    case 'ready':
      line = (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-ink">{t('updates.ready')}</span>
          <Button size="sm" variant="primary" onClick={updates.apply}>
            {t('updates.apply')}
          </Button>
        </span>
      );
      break;
    case 'offline':
      line = <StatusText icon={<WifiOff size={15} />}>{t('updates.offline')}</StatusText>;
      break;
    case 'failed':
      line = <StatusText icon={<TriangleAlert size={15} className="text-danger" />}>{t('updates.failed')}</StatusText>;
      break;
    default:
      line = null;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink">
          {t('app.name')} · <span className="text-ink-2">{t('settings.version', { v: __APP_VERSION__ })}</span>
        </p>
        <Button size="sm" onClick={() => void updates.check({ manual: true })} disabled={busy}>
          <RefreshCw size={14} className={updates.status === 'checking' ? 'animate-spin' : undefined} />
          {t('updates.check')}
        </Button>
      </div>
      <div role="status" aria-live="polite" className="mt-2 text-[13px] text-ink-2 empty:hidden">
        {line}
      </div>
    </div>
  );
}

function StatusText({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className="grid shrink-0 place-items-center text-ink-3">
        {icon}
      </span>
      {children}
    </span>
  );
}
