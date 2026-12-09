import { LOFI_BPM, lofiBar, midiToHz, PROGRESSIONS, type LofiEvent } from './lofiScore';
import { noiseSamples, rng } from './noise';

const LOOKAHEAD_S = 0.25;
const TICK_MS = 50;

/**
 * Plays the generated lofi loop into `out`: soft keys, bass, swung drums and
 * vinyl hiss, all synthesized, through a warm low-pass. A lookahead scheduler
 * keeps timing tight even when the main thread is busy.
 */
export class LofiPlayer {
  private readonly ctx: AudioContext;
  private readonly bus: GainNode;
  private readonly random = rng(Date.now());
  private readonly progression: number[][];
  private noise: AudioBuffer;
  private hiss: AudioBufferSourceNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBarTime = 0;
  private bar = 0;

  constructor(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    const warm = ctx.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 2600;
    warm.Q.value = 0.5;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.9;
    this.bus.connect(warm).connect(out);
    // A different loop each time it starts ("lofi 随机").
    this.progression = PROGRESSIONS[Math.floor(this.random() * PROGRESSIONS.length)] ?? PROGRESSIONS[0]!;
    const data = noiseSamples('white', ctx.sampleRate, ctx.sampleRate, rng(3));
    this.noise = ctx.createBuffer(1, data.length, ctx.sampleRate);
    this.noise.copyToChannel(data, 0);
  }

  start() {
    this.nextBarTime = this.ctx.currentTime + 0.1;
    this.bar = 0;
    this.startHiss();
    this.timer = setInterval(() => this.schedule(), TICK_MS);
    this.schedule();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.hiss?.stop();
    this.hiss = null;
    this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    setTimeout(() => this.bus.disconnect(), 400);
  }

  private get beat() {
    return 60 / LOFI_BPM;
  }

  private schedule() {
    while (this.nextBarTime < this.ctx.currentTime + LOOKAHEAD_S) {
      for (const event of lofiBar(this.bar, this.progression, this.random)) {
        this.play(event, this.nextBarTime + event.beat * this.beat);
      }
      this.nextBarTime += 4 * this.beat;
      this.bar++;
    }
  }

  private play(e: LofiEvent, at: number) {
    switch (e.voice) {
      case 'keys':
        e.notes.forEach((n, i) => this.key(midiToHz(n), at + i * 0.012, e.length * this.beat, e.velocity * 0.12));
        break;
      case 'bass':
        this.tone(midiToHz(e.notes[0] ?? 36), at, e.length * this.beat, 'sine', e.velocity * 0.32);
        break;
      case 'kick':
        this.kick(at, e.velocity);
        break;
      case 'snare':
        this.hit(at, 'bandpass', 1800, 0.16, e.velocity * 0.22);
        break;
      case 'hat':
        this.hit(at, 'highpass', 7000, 0.035, e.velocity * 0.08);
        break;
    }
  }

  /** Electric-piano-ish: sine body + a little triangle overtone, soft decay. */
  private key(freq: number, at: number, length: number, gain: number) {
    this.tone(freq, at, length, 'sine', gain);
    this.tone(freq * 2, at, length * 0.5, 'triangle', gain * 0.18);
  }

  private tone(freq: number, at: number, length: number, type: OscillatorType, gain: number) {
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = (this.random() - 0.5) * 8;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain, at + 0.015);
    env.gain.exponentialRampToValueAtTime(gain * 0.5, at + Math.min(0.4, length));
    env.gain.exponentialRampToValueAtTime(0.0001, at + length + 0.6);
    osc.connect(env).connect(this.bus);
    osc.start(at);
    osc.stop(at + length + 0.7);
  }

  private kick(at: number, velocity: number) {
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.frequency.setValueAtTime(120, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.14);
    env.gain.setValueAtTime(0.5 * velocity, at);
    env.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    osc.connect(env).connect(this.bus);
    osc.start(at);
    osc.stop(at + 0.32);
  }

  private hit(at: number, type: BiquadFilterType, freq: number, decay: number, gain: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    src.connect(filter).connect(env).connect(this.bus);
    src.start(at, this.random() * 0.5);
    src.stop(at + decay + 0.02);
  }

  /** Quiet record hiss under everything. */
  private startHiss() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200;
    filter.Q.value = 0.4;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.012;
    src.connect(filter).connect(gain).connect(this.bus);
    src.start();
    this.hiss = src;
  }
}
