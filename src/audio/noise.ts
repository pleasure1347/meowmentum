/**
 * Noise textures, generated as sample arrays (pure, so they can be tested).
 * Each is made loop-seamless by crossfading its tail into its head.
 */
export type NoiseColor = 'white' | 'pink' | 'brown' | 'rain';

/** Small deterministic PRNG (mulberry32) so textures are reproducible in tests. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function noiseSamples(color: NoiseColor, length: number, sampleRate: number, random = rng(7)): Float32Array<ArrayBuffer> {
  const out = new Float32Array(length);
  const white = () => random() * 2 - 1;
  if (color === 'white') {
    for (let i = 0; i < length; i++) out[i] = white() * 0.5;
  } else if (color === 'pink' || color === 'rain') {
    // Paul Kellet's pink filter.
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const w = white();
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    if (color === 'rain') addRain(out, sampleRate, random);
  } else {
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.02 * white()) / 1.02;
      out[i] = last * 3.5;
    }
  }
  return makeSeamless(out, Math.min(Math.floor(sampleRate * 0.25), Math.floor(length / 4)));
}

/** Soft high-passed hiss plus scattered droplets: short, bright, decaying ticks. */
function addRain(out: Float32Array, sampleRate: number, random: () => number) {
  // Thin the low end so it sounds like falling water, not wind.
  let prevIn = 0;
  let prevOut = 0;
  const a = 0.96;
  for (let i = 0; i < out.length; i++) {
    const x = out[i] ?? 0;
    prevOut = a * (prevOut + x - prevIn);
    prevIn = x;
    out[i] = prevOut * 0.9;
  }
  const drops = Math.floor((out.length / sampleRate) * 55);
  for (let d = 0; d < drops; d++) {
    const at = Math.floor(random() * out.length);
    const size = random();
    const amp = 0.08 + size * size * 0.35;
    const len = Math.floor(sampleRate * (0.004 + size * 0.012));
    for (let i = 0; i < len && at + i < out.length; i++) {
      const env = Math.exp((-6 * i) / len);
      out[at + i] = (out[at + i] ?? 0) + (random() * 2 - 1) * amp * env;
    }
  }
}

/** Crossfade the last `fade` samples toward the first ones so a loop has no click. */
export function makeSeamless(samples: Float32Array<ArrayBuffer>, fade: number): Float32Array<ArrayBuffer> {
  const n = samples.length;
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    const tail = n - fade + i;
    samples[tail] = (samples[tail] ?? 0) * Math.cos((t * Math.PI) / 2) + (samples[i] ?? 0) * Math.sin((t * Math.PI) / 2);
  }
  return samples;
}
