import { useState } from 'react';
import { Copy, MonitorDown } from 'lucide-react';
import { useI18n, type MessageKey } from '../../i18n';
import { currentInstallPlatform, type InstallPlatform } from '../../lib/device';
import { useInstall } from '../../lib/pwa';
import { useReportError } from '../habit/useReportError';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

const STEPS: Record<InstallPlatform, MessageKey[]> = {
  ios: ['install.ios.1', 'install.ios.2', 'install.ios.3'],
  android: ['install.android.1', 'install.android.2', 'install.android.3'],
  desktop: ['install.desktop.1', 'install.desktop.2', 'install.desktop.3'],
  'mac-safari': ['install.mac-safari.1', 'install.mac-safari.2'],
  firefox: ['install.firefox.1', 'install.firefox.2'],
};

/** The address to share: the app's start page, never the demo. */
export const appAddress = () => `${window.location.origin}${import.meta.env.BASE_URL}`;

/**
 * How to install the app here, and how to pass it on: anyone can open the
 * same address, and each person's data stays on their own device.
 */
export function InstallDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const reportError = useReportError();
  const install = useInstall();
  const [platform] = useState(currentInstallPlatform);
  const address = appAddress();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      toast({ message: t('install.copied') });
    } catch {
      // No clipboard (an old browser, or permission refused): the address is on screen to copy by hand.
    }
  };

  return (
    <Modal title={t('install.title')} onClose={onClose}>
      <p className="text-sm leading-relaxed text-ink-2">{t('install.intro')}</p>

      {install ? (
        <Button
          variant="primary"
          className="mt-4"
          onClick={() => {
            install().then(onClose, reportError);
          }}
        >
          <MonitorDown size={16} />
          {t('install.now')}
        </Button>
      ) : (
        <>
          <h3 className="mt-4 text-[13px] font-medium text-ink">{t('install.stepsTitle')}</h3>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-2">
            {STEPS[platform].map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ol>
        </>
      )}

      <p className="mt-4 rounded-xl bg-surface-2 px-3.5 py-3 text-[13px] leading-relaxed text-ink-2">{t('install.privacy')}</p>

      <h3 className="mt-5 text-[13px] font-medium text-ink">{t('install.shareTitle')}</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{t('install.shareBody')}</p>
      <div className="mt-2 flex items-center gap-2">
        <code className="min-w-0 flex-1 select-all truncate rounded-lg border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink">
          {address}
        </code>
        <Button size="md" onClick={() => void copy()}>
          <Copy size={15} />
          {t('install.copy')}
        </Button>
      </div>
    </Modal>
  );
}
