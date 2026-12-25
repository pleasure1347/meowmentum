import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useLocation } from 'react-router';
import {
  ArchiveRestore,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  Download,
  FileAudio,
  FolderOpen,
  MonitorDown,
  Moon,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { playAmbient, setAmbientVolume, stopAmbient, useAmbient } from '../audio/ambient';
import { loadTrack, MAX_TRACK_BYTES, removeTrack, saveTrack } from '../audio/mediaStore';
import { AMBIENT_SOURCES, getSoundSettings, updateSoundSettings, useSoundSettings, type AmbientSource } from '../audio/settings';
import { useReportError } from '../components/habit/useReportError';
import { Switch } from '../components/ui/Switch';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useDb, useFocusSettings, useHabits, useReminderSettings, useSleepGoal, useSleepRecords } from '../db/DbContext';
import { updateReminderSettings } from '../db/remindersRepo';
import {
  autoBackupSupported,
  folderPermission,
  loadAutoBackup,
  runAutoBackup,
  saveAutoBackup,
  type AutoBackupState,
  type BackupFolder,
} from '../db/autoBackup';
import type { ReminderSettings } from '../domain/reminders';
import { BackupError, backupFileName, createBackup, parseBackup, restoreBackup, type BackupFile } from '../db/backup';
import { updateFocusSettings } from '../db/focusRepo';
import { deleteHabit, restoreHabit } from '../db/habitsRepo';
import { createSleepHabit, saveSleepGoal } from '../db/sleepRepo';
import type { FocusSettings } from '../domain/focus';
import { habitColorVar } from '../domain/habitColors';
import { GOAL_MINUTES_MAX, GOAL_MINUTES_MIN, isTimeStr, type SleepGoal } from '../domain/sleep';
import type { Habit } from '../domain/types';
import { useI18n, type Locale, type MessageKey } from '../i18n';
import { notifyState, requestNotify, type NotifyState } from '../lib/notify';
import { isStandalone, useInstall, useOfflineReady } from '../lib/pwa';
import { desktop, IS_DESKTOP_APP } from '../lib/desktop';
import { useTheme } from '../lib/theme';
import { useToday } from '../lib/today';
import { IS_DEMO } from '../lib/demo';
import { setPrivateMode, useHabitLabel, usePrivateMode } from '../lib/privacy';
import { HabitName } from '../components/habit/HabitName';
import { openTour } from '../components/guide/tour';
import { InstallDialog } from '../components/install/InstallDialog';
import { SyncPanel } from '../components/sync/SyncPanel';
import { pushEverythingNextSync, useSync } from '../sync/SyncProvider';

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
  const syncShown = useSync().status !== 'unavailable';
  const jumps = syncShown ? JUMPS : JUMPS.filter((j) => j.id !== 'sync');

  return (
    <>
      <h1 className="pixel pixel-36 text-ink">{t('settings.title')}</h1>
      {/* A long page: jump straight to a section. */}
      <nav aria-label={t('settings.jump')} className="-mx-1 mb-8 mt-4 flex flex-wrap gap-1.5">
        {jumps.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            onClick={(e) => {
              // The router owns the address; just scroll.
              e.preventDefault();
              document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="rounded-full border border-line bg-surface px-3 py-1 text-[13px] text-ink-2 transition hover:border-accent hover:text-ink"
          >
            {t(label)}
          </a>
        ))}
      </nav>
      <div className="flex flex-col gap-8">
        <AppearanceSection />
        <PrivacySection />
        <ReminderSection />
        <SoundSection />
        <FocusSection />
        <SleepSection />
        <AppSection />
        {syncShown ? (
          <Section id="sync" title={t('settings.sync')}>
            <SyncPanel />
          </Section>
        ) : null}
        <DataSection />
        <ArchivedSection habits={archived} />
        <AboutSection />
      </div>
    </>
  );
}

const JUMPS: { id: string; label: MessageKey }[] = [
  { id: 'appearance', label: 'settings.appearance' },
  { id: 'privacy', label: 'settings.privacy' },
  { id: 'reminders', label: 'settings.reminders' },
  { id: 'sound', label: 'sound.title' },
  { id: 'focus', label: 'nav.focus' },
  { id: 'sleep', label: 'nav.sleep' },
  { id: 'app', label: 'settings.app' },
  { id: 'sync', label: 'settings.sync' },
  { id: 'data', label: 'settings.data' },
  { id: 'archived', label: 'settings.archived' },
  { id: 'about', label: 'settings.about' },
];

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 md:scroll-mt-8">
      <h2 className="mb-3 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-3">{title}</h2>
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">{children}</div>
    </section>
  );
}

function AppearanceSection() {
  const { t, locale, setLocale } = useI18n();
  const [theme, setTheme] = useTheme();
  return (
    <Section id="appearance" title={t('settings.appearance')}>
      <div className="flex flex-col gap-4">
        <SegmentedRow
          label={t('settings.theme')}
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'dark', label: t('settings.themeDark'), icon: <Moon size={16} /> },
            { value: 'light', label: t('settings.themeLight'), icon: <Sun size={16} /> },
          ]}
        />
        {/* Each language is named in itself, so it can be found from either one. */}
        <SegmentedRow<Locale>
          label={t('settings.language')}
          value={locale}
          onChange={setLocale}
          options={[
            { value: 'zh', label: '中文', lang: 'zh-CN' },
            { value: 'en', label: 'English', lang: 'en' },
          ]}
        />
      </div>
    </Section>
  );
}

interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  lang?: string;
}

function SegmentedRow<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-sm font-medium text-ink">{label}</span>
      <div role="group" aria-label={label} className="flex rounded-xl border border-line bg-surface-2 p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            lang={o.lang}
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
              value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {o.icon}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Private mode (SPEC §11): this device hides every habit name until hovered. */
function PrivacySection() {
  const { t } = useI18n();
  const on = usePrivateMode();
  const ids = { label: useId(), help: useId() };
  return (
    <Section id="privacy" title={t('settings.privacy')}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id={ids.label} className="text-sm font-medium text-ink">
            {t('settings.privateMode')}
          </p>
          <p id={ids.help} className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
            {t('settings.privateModeHelp')}
          </p>
        </div>
        <Switch checked={on} onChange={setPrivateMode} labelledBy={ids.label} describedBy={ids.help} />
      </div>
    </Section>
  );
}

/** The daily reminder (SPEC §12): on / off and its time. */
function ReminderSection() {
  const db = useDb();
  const settings = useReminderSettings();
  const reportError = useReportError();
  const { t } = useI18n();
  const ids = { on: useId(), help: useId(), time: useId() };
  // A local copy: the time field follows typing at once and the database catches up.
  const [time, setTime] = useState<string | null>(null);
  if (!settings) return null;
  const shownTime = time ?? settings.time;
  const save = (patch: Partial<ReminderSettings>) => updateReminderSettings(db, patch).catch(reportError);

  return (
    <Section id="reminders" title={t('settings.reminders')}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id={ids.on} className="text-sm font-medium text-ink">
            {t('settings.reminderOn')}
          </p>
          <p id={ids.help} className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
            {t('settings.reminderHelp')}
          </p>
        </div>
        <Switch checked={settings.enabled} onChange={(enabled) => void save({ enabled })} labelledBy={ids.on} describedBy={ids.help} />
      </div>
      {settings.enabled ? (
        <div className="mt-4 max-w-[12rem]">
          <label htmlFor={ids.time} className="text-sm font-medium text-ink">
            {t('settings.reminderTime')}
          </label>
          <input
            id={ids.time}
            type="time"
            value={shownTime}
            onChange={(e) => {
              const value = e.target.value;
              setTime(value);
              if (isTimeStr(value)) void save({ time: value });
            }}
            onBlur={() => setTime(null)}
            className={`mt-2 ${FIELD} tabular-nums`}
          />
        </div>
      ) : null}
    </Section>
  );
}

function SoundSection() {
  const { t } = useI18n();
  const toast = useToast();
  const reportError = useReportError();
  const settings = useSoundSettings();
  const { playing } = useAmbient();
  const track = useLiveQuery(loadTrack);
  const fileRef = useRef<HTMLInputElement>(null);
  const ids = { sfx: useId(), sfxHelp: useId(), auto: useId(), autoHelp: useId(), volume: useId(), url: useId() };
  const [url, setUrl] = useState(settings.musicUrl);

  const pick = async (source: AmbientSource) => {
    updateSoundSettings({ ambient: source });
    // Switching while something plays swaps the sound right away.
    if (playing) {
      const result = await playAmbient(source);
      if (result === 'no-file') toast({ message: t('sound.noFile'), tone: 'error' });
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > MAX_TRACK_BYTES) {
        toast({ message: t('sound.tooLarge'), tone: 'error' });
        return;
      }
      await saveTrack(file);
      updateSoundSettings({ ambient: 'custom' });
      toast({ message: t('sound.imported', { name: file.name }) });
      if (playing) await playAmbient('custom');
    } catch (error) {
      reportError(error);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <Section id="sound" title={t('sound.title')}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id={ids.sfx} className="text-sm font-medium text-ink">{t('sound.sfx')}</p>
          <p id={ids.sfxHelp} className="mt-0.5 text-[13px] text-ink-3">{t('sound.sfxHelp')}</p>
        </div>
        <Switch checked={settings.sfx} onChange={(sfx) => updateSoundSettings({ sfx })} labelledBy={ids.sfx} describedBy={ids.sfxHelp} />
      </div>

      <div className="mt-5 border-t border-line pt-5">
        <p className="text-sm font-medium text-ink">{t('sound.ambient')}</p>
        <div role="radiogroup" aria-label={t('sound.ambient')} className="mt-3 flex flex-wrap gap-2">
          {AMBIENT_SOURCES.map((source) => (
            <button
              key={source}
              type="button"
              role="radio"
              aria-checked={settings.ambient === source}
              onClick={() => void pick(source)}
              className={`rounded-lg border px-3 py-1.5 text-[13px] font-medium transition ${
                settings.ambient === source
                  ? 'border-accent bg-accent-soft text-ink'
                  : 'border-line bg-surface-2 text-ink-2 hover:border-line-strong hover:text-ink'
              }`}
            >
              {t(`sound.source.${source}`)}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant={playing ? 'secondary' : 'primary'} size="sm" onClick={async () => {
            if (playing) return stopAmbient();
            const result = await playAmbient(settings.ambient);
            if (result === 'blocked') toast({ message: t('sound.blocked'), tone: 'error' });
            if (result === 'no-file') toast({ message: t('sound.noFile'), tone: 'error' });
          }}>
            {playing ? t('sound.stop') : t('sound.play')}
          </Button>
          <label htmlFor={ids.volume} className="text-[13px] text-ink-2">{t('sound.volume')}</label>
          <input
            id={ids.volume}
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => {
              const volume = Number(e.target.value);
              updateSoundSettings({ volume });
              setAmbientVolume(volume);
            }}
            className="w-36 accent-[var(--accent)]"
          />
          <span className="w-10 text-[13px] tabular-nums text-ink-3">{Math.round(settings.volume * 100)}%</span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 px-3.5 py-3">
          <FileAudio size={16} className="shrink-0 text-ink-3" />
          <p className="min-w-0 flex-1 truncate text-[13px] text-ink-2">{track ? track.name : t('sound.importHelp')}</p>
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            {t('sound.import')}
          </Button>
          {track ? (
            <Button size="sm" variant="ghost" onClick={async () => {
              if (playing === 'custom') stopAmbient();
              await removeTrack();
              if (settings.ambient === 'custom') updateSoundSettings({ ambient: 'lofi' });
            }}>
              {t('sound.remove')}
            </Button>
          ) : null}
          <input ref={fileRef} type="file" accept="audio/*" className="hidden" onChange={(e) => void importFile(e.target.files?.[0])} />
        </div>
      </div>

      <div className="mt-5 flex items-start justify-between gap-4 border-t border-line pt-5">
        <div>
          <p id={ids.auto} className="text-sm font-medium text-ink">{t('sound.autoplay')}</p>
          <p id={ids.autoHelp} className="mt-0.5 text-[13px] text-ink-3">{t('sound.autoplayHelp')}</p>
        </div>
        <Switch checked={settings.autoplay} onChange={(autoplay) => updateSoundSettings({ autoplay })} labelledBy={ids.auto} describedBy={ids.autoHelp} />
      </div>

      <div className="mt-5 border-t border-line pt-5">
        <label htmlFor={ids.url} className="text-sm font-medium text-ink">{t('sound.musicUrl')}</label>
        <p className="mt-0.5 text-[13px] text-ink-3">{t('sound.musicUrlHelp')}</p>
        <input
          id={ids.url}
          type="url"
          inputMode="url"
          placeholder="https://"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={() => {
            // Only http(s) links are kept; show what was actually saved.
            updateSoundSettings({ musicUrl: url.trim() });
            setUrl(getSoundSettings().musicUrl);
          }}
          className="mt-2 h-10 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-[15px] text-ink outline-none transition placeholder:text-ink-3 focus:border-accent pointer-coarse:text-base"
        />
      </div>
    </Section>
  );
}

const FIELD =
  'h-10 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-[15px] text-ink outline-none transition focus:border-accent pointer-coarse:text-base';

/** Goal lengths offered: 4–12 hours in half-hour steps. */
const GOAL_LENGTHS = Array.from({ length: (GOAL_MINUTES_MAX - GOAL_MINUTES_MIN) / 30 + 1 }, (_, i) => GOAL_MINUTES_MIN + i * 30);

/** Lengths offered for each focus setting; a stored value outside the list is still shown. */
const FOCUS_CHOICES = {
  focusMinutes: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90],
  shortBreakMinutes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30],
  longBreakMinutes: [5, 10, 15, 20, 25, 30, 40, 45, 50, 60],
  longBreakEvery: [2, 3, 4, 5, 6, 7, 8],
} as const;

type FocusNumber = keyof typeof FOCUS_CHOICES;

const FOCUS_FIELDS: { key: FocusNumber; label: MessageKey }[] = [
  { key: 'focusMinutes', label: 'focusSettings.focus' },
  { key: 'shortBreakMinutes', label: 'focusSettings.short' },
  { key: 'longBreakMinutes', label: 'focusSettings.long' },
  { key: 'longBreakEvery', label: 'focusSettings.every' },
];

function FocusSection() {
  const db = useDb();
  const settings = useFocusSettings();
  const { hash } = useLocation();
  const { t } = useI18n();
  const reportError = useReportError();
  const ids = { help: useId(), ambient: useId(), ambientHelp: useId() };
  const loaded = settings !== undefined;

  // The focus page's "change" link lands here (/settings#focus).
  useEffect(() => {
    if (loaded && hash === '#focus') document.getElementById('focus')?.scrollIntoView?.({ block: 'start' });
  }, [loaded, hash]);

  // Only the change is sent: it merges with the stored value, so quick changes never overwrite each other.
  const save = (patch: Partial<FocusSettings>) => {
    updateFocusSettings(db, patch).catch(reportError);
  };

  return (
    <Section id="focus" title={t('nav.focus')}>
      {settings ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {FOCUS_FIELDS.map(({ key, label }) => (
              <FocusSelect
                key={key}
                label={t(label)}
                describedBy={ids.help}
                value={settings[key]}
                choices={FOCUS_CHOICES[key]}
                format={(n) => (key === 'longBreakEvery' ? t('focusSettings.everyValue', { n }) : t('focus.minutes', { n }))}
                onChange={(n) => save({ [key]: n })}
              />
            ))}
          </div>
          <p id={ids.help} className="mt-2 text-[13px] leading-relaxed text-ink-3">
            {t('focusSettings.help')}
          </p>
          <div className="mt-5 flex items-start justify-between gap-4 border-t border-line pt-5">
            <div>
              <p id={ids.ambient} className="text-sm font-medium text-ink">
                {t('focusSettings.ambient')}
              </p>
              <p id={ids.ambientHelp} className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
                {t('focusSettings.ambientHelp')}
              </p>
            </div>
            <Switch
              checked={settings.autoAmbient}
              onChange={(v) => save({ autoAmbient: v })}
              labelledBy={ids.ambient}
              describedBy={ids.ambientHelp}
            />
          </div>
          <NotifyRow />
        </>
      ) : null}
    </Section>
  );
}

function FocusSelect({
  label,
  describedBy,
  value,
  choices,
  format,
  onChange,
}: {
  label: string;
  describedBy: string;
  value: number;
  choices: readonly number[];
  format: (n: number) => string;
  onChange: (n: number) => void;
}) {
  const id = useId();
  const options = choices.includes(value) ? choices : [...choices, value].sort((a, b) => a - b);
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative mt-2">
        <select
          id={id}
          value={value}
          aria-describedby={describedBy}
          onChange={(e) => onChange(Number(e.target.value))}
          className={`${FIELD} appearance-none pr-10`}
        >
          {options.map((n) => (
            <option key={n} value={n}>
              {format(n)}
            </option>
          ))}
        </select>
        <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
      </div>
    </div>
  );
}

const NOTIFY_TEXT: Record<NotifyState, MessageKey> = {
  unsupported: 'focusSettings.notifyUnsupported',
  default: 'focusSettings.notifyDefault',
  granted: 'focusSettings.notifyGranted',
  denied: 'focusSettings.notifyDenied',
};

/** Desktop notifications for the end of a focus or break: ask once, from this button. */
function NotifyRow() {
  const { t } = useI18n();
  const [state, setState] = useState<NotifyState>(notifyState);
  // The permission can change in the browser's own settings while the app is open.
  useEffect(() => {
    const recheck = () => setState(notifyState());
    window.addEventListener('focus', recheck);
    return () => window.removeEventListener('focus', recheck);
  }, []);

  return (
    <div className="mt-5 flex flex-wrap items-start justify-between gap-3 border-t border-line pt-5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{t('focusSettings.notify')}</p>
        <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">{t(NOTIFY_TEXT[state])}</p>
      </div>
      {state === 'default' ? (
        <Button size="sm" onClick={async () => setState(await requestNotify())}>
          {t('focusSettings.notifyAllow')}
        </Button>
      ) : null}
    </div>
  );
}

function SleepSection() {
  const goal = useSleepGoal();
  const habits = useHabits();
  const records = useSleepRecords();
  const { hash } = useLocation();
  const { t } = useI18n();
  const loaded = goal !== undefined && habits !== undefined && records !== undefined;

  // The sleep page's "change goal" link lands here (/settings#sleep).
  useEffect(() => {
    if (loaded && hash === '#sleep') document.getElementById('sleep')?.scrollIntoView?.({ block: 'start' });
  }, [loaded, hash]);

  return (
    <Section id="sleep" title={t('nav.sleep')}>
      {loaded ? (
        <>
          <SleepGoalFields goal={goal} />
          <SleepHabitStatus habits={habits} hasRecords={records.length > 0} />
        </>
      ) : null}
    </Section>
  );
}

function SleepGoalFields({ goal }: { goal: SleepGoal }) {
  const db = useDb();
  const { t } = useI18n();
  const reportError = useReportError();
  const ids = { bedtime: useId(), length: useId(), help: useId() };
  // Local copies: the inputs follow typing at once and the database catches up,
  // so a time field never jumps back to the old value mid-edit.
  const [bedtime, setBedtime] = useState(goal.bedtime);
  const [minutes, setMinutes] = useState(goal.minutes);
  useEffect(() => setBedtime(goal.bedtime), [goal.bedtime]);
  useEffect(() => setMinutes(goal.minutes), [goal.minutes]);
  const save = (next: SleepGoal) => saveSleepGoal(db, next).catch(reportError);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={ids.bedtime} className="text-sm font-medium text-ink">
            {t('sleepSettings.goalBedtime')}
          </label>
          <input
            id={ids.bedtime}
            type="time"
            value={bedtime}
            aria-describedby={ids.help}
            onChange={(e) => {
              const value = e.target.value;
              setBedtime(value);
              if (isTimeStr(value)) void save({ bedtime: value, minutes });
            }}
            onBlur={() => {
              if (!isTimeStr(bedtime)) setBedtime(goal.bedtime);
            }}
            className={`mt-2 ${FIELD} tabular-nums`}
          />
        </div>
        <div>
          <label htmlFor={ids.length} className="text-sm font-medium text-ink">
            {t('sleepSettings.goalHours')}
          </label>
          <div className="relative mt-2">
            <select
              id={ids.length}
              value={minutes}
              aria-describedby={ids.help}
              onChange={(e) => {
                const value = Number(e.target.value);
                setMinutes(value);
                void save({ bedtime: isTimeStr(bedtime) ? bedtime : goal.bedtime, minutes: value });
              }}
              className={`${FIELD} appearance-none pr-10`}
            >
              {GOAL_LENGTHS.map((m) => (
                <option key={m} value={m}>
                  {t('common.hm', { h: Math.floor(m / 60), m: m % 60 })}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          </div>
        </div>
      </div>
      <p id={ids.help} className="mt-2 text-[13px] leading-relaxed text-ink-3">
        {t('sleepSettings.goalHelp')}
      </p>
    </>
  );
}

/** The auto-checked early-night habit: on, archived, deleted (rebuild), or not made yet. */
function SleepHabitStatus({ habits, hasRecords }: { habits: Habit[]; hasRecords: boolean }) {
  const db = useDb();
  const today = useToday();
  const toast = useToast();
  const reportError = useReportError();
  const { t } = useI18n();
  const habitLabel = useHabitLabel();
  const habit = habits.find((h) => h.autoCheck === 'sleep');

  const rebuild = async () => {
    try {
      const created = await createSleepHabit(db, t('sleep.habitName'), today);
      toast({ message: t('sleepSettings.rebuilt', { name: habitLabel(created) }) });
    } catch (error) {
      reportError(error);
    }
  };

  let status: ReactNode;
  if (habit) {
    status = (
      <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
        {t(habit.archivedAt === null ? 'sleepSettings.habitOn' : 'sleepSettings.habitArchived', { name: habitLabel(habit) })}
      </p>
    );
  } else if (hasRecords) {
    status = (
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] leading-relaxed text-ink-3">{t('sleepSettings.habitDeleted')}</p>
        <Button size="sm" onClick={() => void rebuild()}>
          {t('sleepSettings.rebuild')}
        </Button>
      </div>
    );
  } else {
    status = <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">{t('sleepSettings.habitLater')}</p>;
  }

  return (
    <div className="mt-5 border-t border-line pt-5">
      <p className="text-sm font-medium text-ink">{t('sleepSettings.habit')}</p>
      {status}
    </div>
  );
}

function AppSection() {
  const { t } = useI18n();
  const reportError = useReportError();
  const install = useInstall();
  const offlineReady = useOfflineReady();
  const [standalone] = useState(isStandalone);
  const [installOpen, setInstallOpen] = useState(false);
  const OfflineIcon = offlineReady ? CircleCheck : CircleDashed;

  return (
    <Section id="app" title={t('settings.app')}>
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
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setInstallOpen(true)}>
          <Share2 size={14} />
          {t('install.settingsButton')}
        </Button>
        <Button size="sm" onClick={openTour} title={t('tour.replayHelp')}>
          <Sparkles size={14} />
          {t('tour.replay')}
        </Button>
      </div>
      {installOpen ? <InstallDialog onClose={() => setInstallOpen(false)} /> : null}
      <p className="mt-4 flex items-start gap-2 rounded-xl bg-surface-2 px-3.5 py-3 text-[13px] text-ink-2">
        <OfflineIcon size={16} className={`mt-0.5 shrink-0 ${offlineReady ? 'text-clover' : 'text-ink-3'}`} />
        {t(offlineReady ? 'settings.offlineReady' : 'settings.offlineNotReady')}
      </p>
      {IS_DESKTOP_APP ? <OpenAtLoginSwitch /> : (
      /* Browsers don't let a web app register itself to start at login, so these are steps to follow (SPEC §11). */
      <details className="group mt-4 rounded-xl border border-line px-3.5 py-3">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-ink">
          {t('autostart.title')}
          <ChevronDown size={16} aria-hidden className="shrink-0 text-ink-3 transition group-open:rotate-180" />
        </summary>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-3">{t('autostart.intro')}</p>
        <p className="mt-3 text-[13px] font-medium text-ink-2">{t('autostart.edgeTitle')}</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-ink-2">
          <li>{t('autostart.edge1')}</li>
          <li>{t('autostart.edge2')}</li>
        </ol>
        <p className="mt-3 text-[13px] font-medium text-ink-2">{t('autostart.anyTitle')}</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-ink-2">
          <li>{t('autostart.any1')}</li>
          <li>{t('autostart.any2')}</li>
          <li>{t('autostart.any3')}</li>
        </ol>
      </details>
      )}
    </Section>
  );
}

/** In the Windows app, starting at login is a real switch. */
function OpenAtLoginSwitch() {
  const { t } = useI18n();
  const reportError = useReportError();
  const ids = { label: useId(), help: useId() };
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    void desktop?.getOpenAtLogin().then(setOn, reportError);
  }, [reportError]);
  return (
    <div className="mt-4 flex items-start justify-between gap-4 rounded-xl border border-line px-3.5 py-3">
      <div>
        <p id={ids.label} className="text-sm font-medium text-ink">
          {t('autostart.desktopLabel')}
        </p>
        <p id={ids.help} className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
          {t('autostart.desktopHelp')}
        </p>
      </div>
      {on === null ? null : (
        <Switch
          checked={on}
          onChange={(next) => void desktop?.setOpenAtLogin(next).then(setOn, reportError)}
          labelledBy={ids.label}
          describedBy={ids.help}
        />
      )}
    </div>
  );
}

function DataSection() {
  const db = useDb();
  const syncedUser = useSync().session !== null;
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
    <Section id="data" title={t('settings.data')}>
      <p className="text-sm leading-relaxed text-ink-2">
        {t(syncedUser ? 'settings.dataSynced' : IS_DESKTOP_APP ? 'settings.dataDesktop' : 'settings.dataLocal')}
      </p>

      {/* The Windows app keeps its data in its own folder; nothing clears it, so the browser's persist switch doesn't apply. */}
      {persisted !== null && !IS_DESKTOP_APP ? (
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

      <AutoBackupBlock />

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
              pushEverythingNextSync();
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

/** Daily backup into a folder (SPEC §11): pick it once; the app writes a file each day it opens. */
function AutoBackupBlock() {
  const db = useDb();
  const today = useToday();
  const toast = useToast();
  const reportError = useReportError();
  const { t, fmt } = useI18n();
  const state = useLiveQuery(loadAutoBackup, []);
  const [permission, setPermission] = useState<'granted' | 'denied' | 'prompt' | null>(null);
  const folder = state?.folder ?? null;

  useEffect(() => {
    if (!folder) return;
    const check = () => void folderPermission(folder).then(setPermission, () => setPermission(null));
    check();
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [folder]);

  const backUpNow = async (ask: boolean) => {
    try {
      const result = await runAutoBackup(db, today, { force: true, ask });
      if (folder) setPermission(await folderPermission(folder));
      toast(result === 'done' ? { message: t('autoBackup.done') } : { message: t('autoBackup.needsPermission'), tone: 'error' });
    } catch (error) {
      reportError(error);
    }
  };

  const choose = async () => {
    let picked: BackupFolder;
    try {
      const picker = (window as unknown as { showDirectoryPicker(o: object): Promise<BackupFolder> }).showDirectoryPicker;
      picked = await picker({ id: 'purrsist-backup', mode: 'readwrite' });
    } catch {
      return; // closed the picker
    }
    const next: AutoBackupState = { folder: picked, lastAt: null, lastDate: null };
    await saveAutoBackup(next);
    setPermission('granted');
    await backUpNow(false);
  };

  const stop = () => saveAutoBackup({ folder: null, lastAt: null, lastDate: null }).catch(reportError);

  return (
    <div className="mt-5 border-t border-line pt-5">
      <p className="text-sm font-medium text-ink">{t('autoBackup.title')}</p>
      {IS_DEMO ? (
        <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">{t('demo.noBackup')}</p>
      ) : !autoBackupSupported() ? (
        <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">{t('autoBackup.unsupported')}</p>
      ) : !state ? null : !folder ? (
        <>
          <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">{t('autoBackup.help')}</p>
          <Button className="mt-3" onClick={choose}>
            <FolderOpen size={16} />
            {t('autoBackup.choose')}
          </Button>
        </>
      ) : (
        <>
          <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
            {t('autoBackup.into', { folder: folder.name })}{' '}
            {state.lastAt ? t('autoBackup.last', { date: fmt.dateTime(state.lastAt) }) : null}
          </p>
          {permission === 'prompt' || permission === 'denied' ? (
            <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{t('autoBackup.needsPermission')}</p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {permission === 'prompt' || permission === 'denied' ? (
              <Button variant="primary" onClick={() => void backUpNow(true)}>
                {t('autoBackup.continue')}
              </Button>
            ) : (
              <Button onClick={() => void backUpNow(false)}>{t('autoBackup.now')}</Button>
            )}
            <Button variant="ghost" onClick={choose}>
              {t('autoBackup.change')}
            </Button>
            <Button variant="ghost" onClick={stop}>
              {t('autoBackup.stop')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function ArchivedSection({ habits }: { habits: Habit[] }) {
  const db = useDb();
  const toast = useToast();
  const reportError = useReportError();
  const { t } = useI18n();
  const habitLabel = useHabitLabel();
  const [deleting, setDeleting] = useState<Habit | null>(null);

  return (
    <Section id="archived" title={t('settings.archived')}>
      {habits.length === 0 ? (
        <p className="text-sm text-ink-3">{t('settings.archivedEmpty')}</p>
      ) : (
        <ul className="-my-1 divide-y divide-line">
          {habits.map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-2">
              <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: habitColorVar(h.color) }} />
              <Link to={`/habit/${h.id}`} className="min-w-0 flex-1 truncate rounded-md text-sm text-ink hover:underline">
                <HabitName habit={h} />
              </Link>
              <IconButton
                label={t('common.restore')}
                onClick={() =>
                  restoreHabit(db, h.id).then(() => toast({ message: t('restore.done', { name: habitLabel(h) }) }), reportError)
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
          title={t('delete.title', { name: habitLabel(deleting) })}
          body={t('delete.body')}
          confirmLabel={t('common.delete')}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            try {
              await deleteHabit(db, deleting.id);
              toast({ message: t('delete.done', { name: habitLabel(deleting) }) });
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
    <Section id="about" title={t('settings.about')}>
      <p className="text-sm text-ink">
        {t('app.name')} · <span className="text-ink-2">{t('settings.version', { v: __APP_VERSION__ })}</span>
      </p>
      <a
        href={`${import.meta.env.BASE_URL}licenses/README.txt`}
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-block text-[13px] text-accent hover:underline"
      >
        {t('settings.licenses')}
      </a>
    </Section>
  );
}
