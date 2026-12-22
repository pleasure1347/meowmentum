import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Pause, Play, Square, Volume2, VolumeX } from 'lucide-react';
import { playAmbient, stopAmbient, useAmbient } from '../src/audio/ambient';
import { playSfx } from '../src/audio/sfx';
import { CatFigure as CatCompanion, type CatMood } from '../src/components/pixel/CatCompanion';
import { Fish } from '../src/components/pixel/Fish';
import { Tomato } from '../src/components/pixel/Tomato';
import { Button } from '../src/components/ui/Button';
import { roomRemainingMs, type RoomTimer } from '../src/domain/focusRoom';
import { useI18n, type MessageKey } from '../src/i18n';
import { avatarUrl, type RoomPerson } from '../src/lib/roomProtocol';
import { connectToDiscord, OutsideDiscordError, type RoomSession } from './connect';
import { useRoom } from './useRoom';

const PHASE_LABEL: Record<RoomTimer['phase'], MessageKey> = {
  idle: 'room.phaseIdle',
  focus: 'room.phaseFocus',
  paused: 'room.phasePaused',
  break: 'room.phaseBreak',
};

const clock = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** Re-renders a few times a second while something is counting down. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function FocusRoomApp() {
  const { t } = useI18n();
  const [session, setSession] = useState<RoomSession | null>(null);
  const [startError, setStartError] = useState<'outside' | 'failed' | null>(null);

  useEffect(() => {
    connectToDiscord().then(setSession, (error: unknown) => {
      console.error(error);
      setStartError(error instanceof OutsideDiscordError ? 'outside' : 'failed');
    });
  }, []);

  const room = useRoom(session);

  if (startError || room.authFailed) {
    return <Notice title={t(startError === 'outside' ? 'room.outsideTitle' : 'room.failedTitle')} body={t(startError === 'outside' ? 'room.outsideBody' : 'room.failedBody')} />;
  }
  if (!room.state) return <Notice title={t('room.joining')} body="" mood="awake" />;
  return <Room room={room} />;
}

function Room({ room }: { room: ReturnType<typeof useRoom> }) {
  const { t } = useI18n();
  const { timer, people, you, durations } = room.state!;
  const running = timer.phase === 'focus' || timer.phase === 'break';
  const now = useNow(running) + room.clockOffset;
  const remaining = roomRemainingMs(timer, now, durations);
  const me = people.find((p) => p.id === you);
  const ambient = useAmbient();
  const celebrating = room.completed !== null && Date.now() - room.completed.at < 6000;

  useEffect(() => {
    document.title = timer.phase === 'idle' ? 'Meowmentum' : `${clock(remaining)} · ${t(PHASE_LABEL[timer.phase])}`;
  }, [remaining, timer.phase, t]);

  useEffect(() => {
    if (room.completed) playSfx('focusDone');
  }, [room.completed]);

  const mood: CatMood = celebrating ? 'fish' : timer.phase === 'focus' ? 'focus' : timer.phase === 'break' ? 'break' : timer.phase === 'paused' ? 'awake' : 'happy';
  const sorted = useMemo(() => [...people].sort((a, b) => (a.id === you ? -1 : b.id === you ? 1 : b.today - a.today)), [people, you]);

  return (
    <div className="relative flex min-h-dvh flex-col items-center px-4 py-6">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_50%_0%,var(--accent-soft),transparent_70%)]" />

      <header className="relative flex w-full max-w-xl items-center justify-between gap-3">
        <span className="pixel pixel-12 text-ink-3">{t('room.title')}</span>
        <div className="flex items-center gap-2">
          {me ? (
            <span className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-[13px]" title={t('room.fishHelp')}>
              <Fish scale={1} />
              <span className="pixel pixel-12">{me.fish}</span>
            </span>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={ambient.playing !== null}
            onClick={() => (ambient.playing ? stopAmbient() : void playAmbient('lofi'))}
            title={t('room.music')}
          >
            {ambient.playing ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span className="hidden sm:inline">{t('room.music')}</span>
          </Button>
        </div>
      </header>

      <main className="relative mt-6 flex w-full max-w-xl flex-1 flex-col items-center">
        <CatCompanion mood={mood} scale={5} />
        <p className="mt-4 text-sm font-medium text-ink-2" aria-live="polite">
          {t(PHASE_LABEL[timer.phase])}
        </p>
        <p className="pixel pixel-72 mt-1 tabular-nums" role="timer" aria-label={t('room.timeLeft', { time: clock(remaining) })}>
          {clock(remaining)}
        </p>
        <p className="mt-1 h-5 text-[13px] text-ink-3">{timer.by ? t(`room.by.${timer.phase}` as MessageKey, { name: timer.by }) : ''}</p>

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {timer.phase === 'idle' || timer.phase === 'break' ? (
            <Button variant="primary" size="lg" onClick={() => room.send('start')}>
              <Play size={17} />
              {t(timer.phase === 'break' ? 'room.skipBreak' : 'room.start')}
            </Button>
          ) : null}
          {timer.phase === 'focus' ? (
            <Button size="lg" onClick={() => room.send('pause')}>
              <Pause size={17} />
              {t('room.pause')}
            </Button>
          ) : null}
          {timer.phase === 'paused' ? (
            <Button variant="primary" size="lg" onClick={() => room.send('resume')}>
              <Play size={17} />
              {t('room.resume')}
            </Button>
          ) : null}
          {timer.phase !== 'idle' ? (
            <Button size="lg" variant="ghost" onClick={() => room.send('stop')}>
              <Square size={15} />
              {t('room.stop')}
            </Button>
          ) : null}
        </div>
        <p className="mt-3 max-w-sm text-center text-[13px] leading-relaxed text-ink-3">{t('room.rule')}</p>

        <section aria-labelledby="room-people" className="mt-8 w-full">
          <h2 id="room-people" className="text-[13px] font-medium text-ink-2">
            {t('room.people', { n: people.length })}
          </h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {sorted.map((p) => (
              <Person key={p.id} person={p} isYou={p.id === you} />
            ))}
          </ul>
        </section>

        {!room.connected ? <p className="mt-4 text-[13px] text-ink-3">{t('room.reconnecting')}</p> : null}
      </main>

      <AnimatePresence>
        {celebrating && room.completed ? (
          <motion.div
            key={room.completed.at}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
            className="fixed bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-sm shadow-xl"
          >
            {room.completed.earned ? <Fish scale={2} /> : <Tomato scale={2} />}
            {room.completed.earned ? t('room.earned', { fish: room.completed.fish }) : t('room.tooLate')}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function Person({ person, isYou }: { person: RoomPerson; isYou: boolean }) {
  const { t } = useI18n();
  const url = avatarUrl(person);
  return (
    <li className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${isYou ? 'border-accent/40 bg-accent-soft' : 'border-line bg-surface'}`}>
      {url ? (
        <img src={url} alt="" width={32} height={32} className="size-8 rounded-full" />
      ) : (
        <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-surface-3 text-sm font-semibold text-ink-2">
          {person.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate text-sm text-ink">
        {person.name}
        {isYou ? <span className="ml-1.5 text-xs text-ink-3">{t('room.you')}</span> : null}
      </span>
      <span className="flex items-center gap-1 text-[13px] text-ink-2" title={t('room.todayHelp')}>
        <Tomato scale={1} />
        {person.today}
      </span>
    </li>
  );
}

function Notice({ title, body, mood = 'asleep' }: { title: string; body: string; mood?: CatMood }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <CatCompanion mood={mood} scale={4} />
      <h1 className="text-lg font-semibold text-ink">{title}</h1>
      {body ? <p className="max-w-sm text-sm leading-relaxed text-ink-2">{body}</p> : null}
    </div>
  );
}
