/** One shared AudioContext with separate buses for effects and ambient sound. */
export interface AudioGraph {
  ctx: AudioContext;
  sfx: GainNode;
  ambient: GainNode;
}

let graph: AudioGraph | null = null;

export function audioGraph(): AudioGraph | null {
  if (graph) return graph;
  if (typeof AudioContext === 'undefined') return null;
  const ctx = new AudioContext();
  const sfx = ctx.createGain();
  sfx.gain.value = 0.35;
  sfx.connect(ctx.destination);
  const ambient = ctx.createGain();
  ambient.gain.value = 0.4;
  ambient.connect(ctx.destination);
  graph = { ctx, sfx, ambient };
  return graph;
}

/** True once the browser lets us make sound (autoplay allowed, or after a click). */
export async function unlockAudio(): Promise<boolean> {
  const g = audioGraph();
  if (!g) return false;
  if (g.ctx.state !== 'running') {
    try {
      // Browsers that block autoplay leave this pending; don't wait forever.
      await Promise.race([g.ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
    } catch {
      return false;
    }
  }
  return g.ctx.state === 'running';
}
