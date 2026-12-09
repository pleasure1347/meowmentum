import { ExternalLink, Pause, Play } from 'lucide-react';
import { playAmbient, stopAmbient, useAmbient } from '../../audio/ambient';
import { useSoundSettings } from '../../audio/settings';
import { useI18n } from '../../i18n';
import { useToast } from '../ui/Toast';

/** The whole player: one on/off switch for the chosen ambient sound (SPEC §8). */
export function useToggleAmbient() {
  const { t } = useI18n();
  const toast = useToast();
  const { ambient } = useSoundSettings();
  const { playing } = useAmbient();
  const toggle = async () => {
    if (playing) {
      stopAmbient();
      return;
    }
    const result = await playAmbient(ambient);
    if (result === 'blocked') toast({ message: t('sound.blocked'), tone: 'error' });
    if (result === 'no-file') toast({ message: t('sound.noFile'), tone: 'error' });
  };
  return { playing, ambient, toggle };
}

/** Sidebar version: play/stop plus the current source, and the "my music" link. */
export function SoundToggle() {
  const { t } = useI18n();
  const { musicUrl } = useSoundSettings();
  const { playing, ambient, toggle } = useToggleAmbient();
  const name = t(`sound.source.${playing ?? ambient}`);
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-pressed={playing !== null}
        aria-label={playing ? t('sound.stop') : t('sound.play')}
        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-2 transition hover:bg-surface-2 hover:text-ink"
      >
        <span className={`grid size-7 place-items-center rounded-lg ${playing ? 'bg-accent text-on-accent' : 'bg-surface-3 text-ink-2'}`}>
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </span>
        <span className="min-w-0 truncate">{playing ? t('sound.nowPlaying', { name }) : name}</span>
        {playing ? <EqualizerBars /> : null}
      </button>
      {musicUrl ? (
        <a
          href={musicUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] text-ink-3 transition hover:bg-surface-2 hover:text-ink"
        >
          <ExternalLink size={14} className="ml-1.5" />
          {t('sound.openMusic')}
        </a>
      ) : null}
    </div>
  );
}

/** Three little pixel bars bouncing while sound plays. */
function EqualizerBars() {
  return (
    <span aria-hidden className="ml-auto flex h-3 items-end gap-[2px]">
      {[0, 1, 2].map((i) => (
        <span key={i} className="eq-bar w-[3px] bg-accent" style={{ animationDelay: `${i * 0.18}s` }} />
      ))}
    </span>
  );
}
