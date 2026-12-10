import { useEffect } from 'react';
import { autoBackupSupported, runAutoBackup } from '../../db/autoBackup';
import { useDb } from '../../db/DbContext';
import { useI18n } from '../../i18n';
import { IS_DEMO } from '../../lib/demo';
import { useReportError } from '../habit/useReportError';
import { useToday } from '../../lib/today';
import { useToast } from '../ui/Toast';

const ASKED_KEY = 'purrsist.autoBackupAsked';

/**
 * Makes the day's automatic backup when the app opens (and when the day
 * turns). If the browser has forgotten the folder permission, it asks once a
 * day with a button, since the prompt needs a click.
 */
export function AutoBackupRunner() {
  const db = useDb();
  const today = useToday();
  const toast = useToast();
  const reportError = useReportError();
  const { t } = useI18n();

  useEffect(() => {
    // Never write made-up demo data into the real backup folder.
    if (IS_DEMO || !autoBackupSupported()) return;
    let cancelled = false;
    runAutoBackup(db, today).then((result) => {
      if (cancelled || result !== 'needs-permission' || localStorage.getItem(ASKED_KEY) === today) return;
      localStorage.setItem(ASKED_KEY, today);
      toast({
        message: t('autoBackup.needsPermission'),
        persistent: true,
        action: {
          label: t('autoBackup.continue'),
          onClick: () => {
            runAutoBackup(db, today, { ask: true }).then((r) => {
              if (r === 'done') toast({ message: t('autoBackup.done') });
            }, reportError);
          },
        },
      });
    }, reportError);
    return () => {
      cancelled = true;
    };
  }, [db, today, toast, t, reportError]);

  return null;
}
