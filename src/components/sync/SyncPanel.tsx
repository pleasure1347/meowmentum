import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { CircleAlert, CircleCheck, Cloud, Copy, KeyRound, LoaderCircle, LogOut, Plus, RefreshCw, Smartphone, Trash2 } from 'lucide-react';
import { normalizePairingCode, normalizeRecoveryKey } from '../../domain/syncAuth';
import { useI18n } from '../../i18n';
import { syncErrorCode, type SyncBackend, type SyncDevice, type SyncErrorCode } from '../../sync/backend';
import { useSync } from '../../sync/SyncProvider';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Modal } from '../ui/Modal';

const INPUT =
  'h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-[15px] text-ink pointer-coarse:text-base outline-none transition placeholder:text-ink-3 focus:border-accent';

/** Settings → Sync (SPEC §14, step 2b). */
export function SyncPanel() {
  const sync = useSync();
  // Lives here: setting up signs the device in, which swaps the sign-in form for the status view.
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  if (!sync.backend) return null;
  return (
    <>
      {!sync.session ? (
        <SignIn backend={sync.backend} onRecoveryKey={setRecoveryKey} />
      ) : (
        <div className="space-y-4">
          {sync.status === 'needs-choice' ? <FirstSyncChoice /> : <Status />}
          <Devices backend={sync.backend} onRecoveryKey={setRecoveryKey} />
        </div>
      )}
      {recoveryKey ? <RecoveryKeyDialog recoveryKey={recoveryKey} onClose={() => setRecoveryKey(null)} /> : null}
    </>
  );
}

function ErrorText({ code }: { code: SyncErrorCode }) {
  const { t } = useI18n();
  return (
    <p role="alert" className="flex items-start gap-2 text-[13px] text-danger">
      <CircleAlert size={15} className="mt-0.5 shrink-0" />
      {t(`sync.error.${code}`)}
    </p>
  );
}

/** Run an action with a busy flag and a user-facing error. */
function useAttempt() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SyncErrorCode | null>(null);
  const attempt = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(syncErrorCode(e));
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, attempt };
}

// ---- signed out ---------------------------------------------------------------

function SignIn({ backend, onRecoveryKey }: { backend: SyncBackend; onRecoveryKey: (key: string) => void }) {
  const sync = useSync();
  const { t } = useI18n();
  const [setUp, setSetUp] = useState<boolean | null>(null);
  const [checkError, setCheckError] = useState<SyncErrorCode | null>(null);
  const [mode, setMode] = useState<'code' | 'recovery'>('code');

  const check = useCallback(() => {
    setCheckError(null);
    backend.isSetUp().then(setSetUp, (e: unknown) => setCheckError(syncErrorCode(e)));
  }, [backend]);
  useEffect(check, [check]);

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-ink-2">{t('sync.intro')}</p>
      {sync.error === 'device-removed' ? <ErrorText code="device-removed" /> : null}
      {checkError ? (
        <div className="flex flex-wrap items-center gap-3">
          <ErrorText code={checkError} />
          <Button size="sm" onClick={check}>
            {t('sync.retry')}
          </Button>
        </div>
      ) : setUp === null ? (
        <p className="flex items-center gap-2 text-sm text-ink-3">
          <LoaderCircle size={15} className="animate-spin" />
          {t('sync.checking')}
        </p>
      ) : !setUp ? (
        <SecretForm
          title={t('sync.setupTitle')}
          help={t('sync.setupHelp')}
          label={t('sync.setupCode')}
          button={t('sync.setupButton')}
          clean={(v) => (v.trim().length >= 8 ? v.trim() : null)}
          submit={async (code) => onRecoveryKey(await backend.setUp(code))}
        />
      ) : mode === 'code' ? (
        <>
          <SecretForm
            title={t('sync.pairTitle')}
            help={t('sync.pairHelp')}
            label={t('sync.pairCode')}
            button={t('sync.pairButton')}
            numeric
            clean={normalizePairingCode}
            submit={(code) => backend.pair(code)}
          />
          <Button size="sm" variant="ghost" onClick={() => setMode('recovery')}>
            <KeyRound size={14} />
            {t('sync.useRecovery')}
          </Button>
        </>
      ) : (
        <>
          <SecretForm
            title={t('sync.recoveryLabel')}
            label={t('sync.recoveryLabel')}
            button={t('sync.recoverButton')}
            placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
            clean={normalizeRecoveryKey}
            submit={(key) => backend.recover(key)}
          />
          <Button size="sm" variant="ghost" onClick={() => setMode('code')}>
            <Smartphone size={14} />
            {t('sync.useCode')}
          </Button>
        </>
      )}
    </div>
  );
}

function SecretForm(props: {
  title: string;
  help?: string;
  label: string;
  button: string;
  placeholder?: string;
  numeric?: boolean;
  clean: (value: string) => string | null;
  submit: (value: string) => Promise<void>;
}) {
  const id = useId();
  const [value, setValue] = useState('');
  const { busy, error, attempt } = useAttempt();
  const clean = props.clean(value);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (clean) void attempt(() => props.submit(clean));
  };

  return (
    <form onSubmit={onSubmit} className="space-y-2.5 rounded-xl bg-surface-2 p-3.5">
      <p className="text-sm font-medium text-ink">{props.title}</p>
      {props.help ? <p className="text-[13px] leading-relaxed text-ink-2">{props.help}</p> : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className={props.numeric ? 'w-44' : 'min-w-60 flex-1'}>
          <label htmlFor={id} className="sr-only">
            {props.label}
          </label>
          <input
            id={id}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            inputMode={props.numeric ? 'numeric' : 'text'}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={props.numeric ? 8 : 40}
            placeholder={props.placeholder ?? props.label}
            className={`${INPUT} bg-surface ${props.numeric ? 'tracking-[0.3em]' : 'font-mono'}`}
          />
        </div>
        <Button type="submit" variant="primary" size="lg" disabled={busy || clean === null}>
          {busy ? <LoaderCircle size={16} className="animate-spin" /> : null}
          {props.button}
        </Button>
      </div>
      {error ? <ErrorText code={error} /> : null}
    </form>
  );
}

function RecoveryKeyDialog({ recoveryKey, onClose }: { recoveryKey: string; onClose: () => void }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(recoveryKey).then(() => setCopied(true), () => undefined);
  };
  return (
    <Modal
      title={t('sync.recoveryTitle')}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          {t('sync.recoverySaved')}
        </Button>
      }
    >
      <p className="text-sm leading-relaxed text-ink-2">{t('sync.recoveryBody')}</p>
      <p className="mt-4 select-all break-all rounded-xl bg-surface-2 px-4 py-3 text-center font-mono text-lg tracking-wider text-ink" data-testid="recovery-key">
        {recoveryKey}
      </p>
      <div className="mt-3 flex justify-center">
        <Button size="sm" onClick={copy}>
          {copied ? <CircleCheck size={14} className="text-clover" /> : <Copy size={14} />}
          {t(copied ? 'sync.copied' : 'sync.copy')}
        </Button>
      </div>
    </Modal>
  );
}

// ---- signed in ------------------------------------------------------------------

function Status() {
  const sync = useSync();
  const { t, fmt } = useI18n();
  const syncing = sync.status === 'syncing';
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-3.5 py-3">
        <p className="flex items-center gap-2 text-[13px] text-ink-2" aria-live="polite">
          {syncing ? (
            <LoaderCircle size={15} className="shrink-0 animate-spin text-ink-3" />
          ) : sync.status === 'synced' ? (
            <CircleCheck size={15} className="shrink-0 text-clover" />
          ) : (
            <Cloud size={15} className="shrink-0 text-ink-3" />
          )}
          {syncing
            ? t('sync.syncing')
            : sync.lastSyncedAt !== null
              ? t('sync.synced', { time: fmt.dateTime(sync.lastSyncedAt) })
              : t('sync.connected')}
        </p>
        <Button size="sm" onClick={sync.syncNow} disabled={syncing}>
          <RefreshCw size={14} />
          {t('sync.syncNow')}
        </Button>
      </div>
      {sync.status === 'error' && sync.error ? <ErrorText code={sync.error} /> : null}
    </div>
  );
}

function FirstSyncChoice() {
  const sync = useSync();
  const { t } = useI18n();
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [busy, setBusy] = useState(false);

  const merge = async () => {
    setBusy(true);
    try {
      await sync.choose('merge');
    } catch {
      // shown through sync.error
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-accent/40 bg-surface-2 p-3.5">
      <p className="text-sm font-medium text-ink">{t('sync.choiceTitle')}</p>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{t('sync.choiceBody')}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <Button variant="primary" className="w-full" onClick={merge} disabled={busy}>
            {t('sync.merge')}
          </Button>
          <p className="mt-1.5 text-[12px] leading-relaxed text-ink-3">{t('sync.mergeHelp')}</p>
        </div>
        <div>
          <Button className="w-full" onClick={() => setConfirmReplace(true)} disabled={busy}>
            {t('sync.replace')}
          </Button>
          <p className="mt-1.5 text-[12px] leading-relaxed text-ink-3">{t('sync.replaceHelp')}</p>
        </div>
      </div>
      {sync.error ? (
        <div className="mt-3">
          <ErrorText code={sync.error} />
        </div>
      ) : null}
      {confirmReplace ? (
        <ConfirmDialog
          title={t('sync.replaceTitle')}
          body={t('sync.replaceBody')}
          confirmLabel={t('sync.replaceConfirm')}
          tone="danger"
          onConfirm={() => sync.choose('replace').catch(() => undefined)}
          onClose={() => setConfirmReplace(false)}
        />
      ) : null}
    </div>
  );
}

function Devices({ backend, onRecoveryKey }: { backend: SyncBackend; onRecoveryKey: (key: string) => void }) {
  const { t, fmt } = useI18n();
  const [list, setList] = useState<{ devices: SyncDevice[]; current: string } | null>(null);
  const [pairing, setPairing] = useState(false);
  const [removing, setRemoving] = useState<SyncDevice | null>(null);
  const [rotating, setRotating] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { error, attempt } = useAttempt();

  const load = useCallback(() => attempt(async () => setList(await backend.devices())), [attempt, backend]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-ink-2">{t('sync.devices')}</p>
        <Button size="sm" variant="primary" onClick={() => setPairing(true)}>
          <Plus size={14} />
          {t('sync.addDevice')}
        </Button>
      </div>
      {list ? (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {list.devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm text-ink">
                  {d.name}
                  {d.id === list.current ? <span className="ml-2 rounded-md bg-accent/15 px-1.5 py-0.5 text-[11px] text-accent">{t('sync.thisDevice')}</span> : null}
                </p>
                <p className="text-[12px] text-ink-3">{t('sync.lastSeen', { time: fmt.dateTime(d.lastSeenAt) })}</p>
              </div>
              {d.id === list.current ? null : (
                <Button size="sm" variant="ghost" onClick={() => setRemoving(d)} aria-label={`${t('sync.remove')} ${d.name}`}>
                  <Trash2 size={14} />
                  {t('sync.remove')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <ErrorText code={error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" onClick={() => setRotating(true)}>
          <KeyRound size={14} />
          {t('sync.newRecovery')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setSigningOut(true)}>
          <LogOut size={14} />
          {t('sync.signOut')}
        </Button>
      </div>

      {pairing ? (
        <PairingDialog
          backend={backend}
          onClose={() => {
            setPairing(false);
            void load();
          }}
        />
      ) : null}
      {removing ? (
        <ConfirmDialog
          title={t('sync.removeTitle', { name: removing.name })}
          body={t('sync.removeBody')}
          confirmLabel={t('sync.remove')}
          tone="danger"
          onConfirm={() => attempt(async () => {
            await backend.removeDevice(removing.id);
            setList(await backend.devices());
          })}
          onClose={() => setRemoving(null)}
        />
      ) : null}
      {rotating ? (
        <ConfirmDialog
          title={t('sync.newRecoveryTitle')}
          body={t('sync.newRecoveryBody')}
          confirmLabel={t('sync.newRecoveryConfirm')}
          onConfirm={() => attempt(async () => onRecoveryKey(await backend.rotateRecoveryKey()))}
          onClose={() => setRotating(false)}
        />
      ) : null}
      {signingOut ? (
        <ConfirmDialog
          title={t('sync.signOutTitle')}
          body={t('sync.signOutBody')}
          confirmLabel={t('sync.signOut')}
          onConfirm={() => backend.signOut()}
          onClose={() => setSigningOut(false)}
        />
      ) : null}
    </div>
  );
}

function PairingDialog({ backend, onClose }: { backend: SyncBackend; onClose: () => void }) {
  const { t, fmt } = useI18n();
  const [code, setCode] = useState<{ code: string; expiresAt: number } | null>(null);
  const { busy, error, attempt } = useAttempt();

  const fresh = useCallback(() => attempt(async () => setCode(await backend.startPairing())), [attempt, backend]);
  useEffect(() => {
    void fresh();
  }, [fresh]);

  return (
    <Modal title={t('sync.addTitle')} onClose={onClose} footer={<Button onClick={onClose}>{t('common.close')}</Button>}>
      <p className="text-sm leading-relaxed text-ink-2">{t('sync.addHelp')}</p>
      {code ? (
        <>
          <p className="mt-4 text-center font-mono text-4xl font-semibold tracking-[0.3em] text-ink" data-testid="pairing-code">
            {code.code}
          </p>
          <p className="mt-2 text-center text-[13px] text-ink-3">{t('sync.addExpires', { time: fmt.clock(code.expiresAt) })}</p>
          <div className="mt-3 flex justify-center">
            <Button size="sm" variant="ghost" onClick={() => void fresh()} disabled={busy}>
              <RefreshCw size={14} />
              {t('sync.addNew')}
            </Button>
          </div>
        </>
      ) : busy ? (
        <p className="mt-4 flex justify-center">
          <LoaderCircle size={20} className="animate-spin text-ink-3" />
        </p>
      ) : null}
      {error ? (
        <div className="mt-3">
          <ErrorText code={error} />
        </div>
      ) : null}
    </Modal>
  );
}
