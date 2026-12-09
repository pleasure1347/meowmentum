import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  ArchiveRestore,
  CircleCheck,
  CircleDashed,
  Download,
  MonitorDown,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useReportError } from '../components/habit/useReportError';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useDb, useHabits } from '../db/DbContext';
import { BackupError, backupFileName, createBackup, parseBackup, restoreBackup, type BackupFile } from '../db/backup';
import { deleteHabit, restoreHabit } from '../db/habitsRepo';
import { habitColorVar } from '../domain/habitColors';
import type { Habit } from '../domain/types';
import { useI18n } from '../i18n';
import { isStandalone, useInstall, useOfflineReady } from '../lib/pwa';
import { useTheme, type Theme } from '../lib/theme';
import { useToday } from '../lib/today';

const LAST_EXPORT_KEY = 'purrsist.lastExportAt';

function readLastExport(): number | null {
  try {
    const raw = localStorage.getItem(LAST_EXPORT_KEY);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

export function SettingsPage() {
  const { t } = useI18n();
  const habits = useHabits();
  const archived = (habits ?? []).filter((h) => h.archivedAt !== null);

  return (
    <>
      <h1 className="pixel pixel-36 mb-8 text-ink">{t('settings.title')}</h1>
      <div className="flex flex-col gap-8">
        <AppearanceSection />
        <AppSection />
        <DataSection />
        <ArchivedSection habits={archived} />
        <AboutSection />
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-3">{title}</h2>
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">{children}</div>
    </section>
  );
}

function AppearanceSection() {
  const { t } = useI18n();
  const [theme, setTheme] = useTheme();
  const options: { value: Theme; label: string; icon: ReactNode }[] = [
    { value: 'dark', label: t('settings.themeDark'), icon: <Moon size={16} /> },
    { value: 'light', label: t('settings.themeLight'), icon: <Sun size={16} /> },
  ];
  return (
    <Section title={t('settings.appearance')}>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium text-ink">{t('settings.theme')}</span>
        <div role="group" aria-label={t('settings.theme')} className="flex rounded-xl border border-line bg-surface-2 p-1">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={theme === o.value}
              onClick={() => setTheme(o.value)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                theme === o.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
              }`}
            >
              {o.icon}
              {o.label}
            </button>
          ))}
        </div>
      </div>
    </Section>
  );
}

function AppSection() {
  const { t } = useI18n();
  const reportError = useReportError();
  const install = useInstall();
  const offlineReady = useOfflineReady();
  const [standalone] = useState(isStandalone);
  const OfflineIcon = offlineReady ? CircleCheck : CircleDashed;

  return (
    <Section title={t('settings.app')}>
      {standalone ? (
        <p className="text-sm text-ink">{t('settings.installed')}</p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-sm text-sm leading-relaxed text-ink-2">
            {t(install ? 'settings.installHelp' : 'settings.installManual')}
          </p>
          {install ? (
            <Button variant="primary" onClick={() => install().catch(reportError)}>
              <MonitorDown size={16} />
              {t('settings.installButton')}
            </Button>
          ) : null}
        </div>
      )}
      <p className="mt-4 flex items-start gap-2 rounded-xl bg-surface-2 px-3.5 py-3 text-[13px] text-ink-2">
        <OfflineIcon size={16} className={`mt-0.5 shrink-0 ${offlineReady ? 'text-clover' : 'text-ink-3'}`} />
        {t(offlineReady ? 'settings.offlineReady' : 'settings.offlineNotReady')}
      </p>
    </Section>
  );
}

function DataSection() {
  const db = useDb();
  const today = useToday();
  const toast = useToast();
  const reportError = useReportError();
  const { t, fmt } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [lastExport, setLastExport] = useState<number | null>(readLastExport);
  const [pendingImport, setPendingImport] = useState<BackupFile | null>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null));
  }, []);

  const requestPersist = async () => {
    const granted = (await navigator.storage?.persist?.()) ?? false;
    setPersisted(granted);
    if (!granted) toast({ message: t('settings.persistDenied') });
  };

  const exportBackup = async () => {
    try {
      const backup = await createBackup(db);
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = backupFileName(today);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const now = Date.now();
      localStorage.setItem(LAST_EXPORT_KEY, String(now));
      setLastExport(now);
      toast({ message: t('export.done') });
    } catch (error) {
      reportError(error);
    }
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPendingImport(parseBackup(JSON.parse(await file.text())));
    } catch (error) {
      const code = error instanceof BackupError ? error.code : 'invalid';
      toast({ message: t(code === 'newer-version' ? 'import.newer-version' : 'import.invalid'), tone: 'error' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <Section title={t('settings.data')}>
      <p className="text-sm leading-relaxed text-ink-2">{t('settings.dataLocal')}</p>

      {persisted !== null ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-3.5 py-3">
          <p className="flex items-start gap-2 text-[13px] text-ink-2">
            <ShieldCheck size={16} className={`mt-0.5 shrink-0 ${persisted ? 'text-clover' : 'text-ink-3'}`} />
            {t(persisted ? 'settings.persisted' : 'settings.notPersisted')}
          </p>
          {!persisted ? (
            <Button size="sm" onClick={requestPersist}>
              {t('settings.persistButton')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" onClick={exportBackup}>
          <Download size={16} />
          {t('settings.export')}
        </Button>
        <Button onClick={() => fileRef.current?.click()}>
          <Upload size={16} />
          {t('settings.import')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void pickFile(e.target.files?.[0])}
        />
      </div>
      <p className="mt-3 text-[12px] text-ink-3">
        {lastExport ? t('settings.lastExport', { date: fmt.dateTime(lastExport) }) : t('settings.neverExported')}
      </p>

      {pendingImport ? (
        <ConfirmDialog
          tone="danger"
          title={t('import.title')}
          body={t('import.body', {
            date: fmt.dateTime(Date.parse(pendingImport.exportedAt)),
            habits: pendingImport.data.habits.filter((h) => h.deletedAt === null).length,
          })}
          confirmLabel={t('import.confirm')}
          onClose={() => setPendingImport(null)}
          onConfirm={async () => {
            try {
              await restoreBackup(db, pendingImport);
              toast({ message: t('import.done') });
            } catch (error) {
              reportError(error);
            }
          }}
        />
      ) : null}
    </Section>
  );
}

function ArchivedSection({ habits }: { habits: Habit[] }) {
  const db = useDb();
  const toast = useToast();
  const reportError = useReportError();
  const { t } = useI18n();
  const [deleting, setDeleting] = useState<Habit | null>(null);

  return (
    <Section title={t('settings.archived')}>
      {habits.length === 0 ? (
        <p className="text-sm text-ink-3">{t('settings.archivedEmpty')}</p>
      ) : (
        <ul className="-my-1 divide-y divide-line">
          {habits.map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-2">
              <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: habitColorVar(h.color) }} />
              <Link to={`/habit/${h.id}`} className="min-w-0 flex-1 truncate rounded-md text-sm text-ink hover:underline">
                {h.name}
              </Link>
              <IconButton
                label={t('common.restore')}
                onClick={() =>
                  restoreHabit(db, h.id).then(() => toast({ message: t('restore.done', { name: h.name }) }), reportError)
                }
              >
                <ArchiveRestore size={17} />
              </IconButton>
              <IconButton label={t('common.delete')} onClick={() => setDeleting(h)} className="hover:!text-danger">
                <Trash2 size={17} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {deleting ? (
        <ConfirmDialog
          tone="danger"
          title={t('delete.title', { name: deleting.name })}
          body={t('delete.body')}
          confirmLabel={t('common.delete')}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            try {
              await deleteHabit(db, deleting.id);
              toast({ message: t('delete.done', { name: deleting.name }) });
            } catch (error) {
              reportError(error);
            }
          }}
        />
      ) : null}
    </Section>
  );
}

function AboutSection() {
  const { t } = useI18n();
  return (
    <Section title={t('settings.about')}>
      <p className="text-sm text-ink">
        {t('app.name')} · <span className="text-ink-2">{t('settings.version', { v: __APP_VERSION__ })}</span>
      </p>
      <a
        href="/licenses/README.txt"
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-block text-[13px] text-accent hover:underline"
      >
        {t('settings.licenses')}
      </a>
    </Section>
  );
}
