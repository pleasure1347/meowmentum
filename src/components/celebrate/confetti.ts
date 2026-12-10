/** Party colors: the habit hues, clover green and medal gold. */
const COLORS = ['#a78bfa', '#5fd38d', '#f5c84c', '#e24d8b', '#338ced', '#e76624', '#00a888', '#fde68a'];

const BURST = 110;
const RAIN = 60;
const DURATION_MS = 3400;
const FADE_MS = 700;
/** px/s², and how fast the air slows a piece (per second): confetti floats rather than drops. */
const GRAVITY = 900;
const DRAG = 3.2;

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  /** Tumble: the piece's height swings with cos(phase + t·spin), so it seems to flip. */
  phase: number;
  spin: number;
  /** Sideways sway. */
  sway: number;
}

const random = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/**
 * Full-screen pixel confetti on `canvas` (a fixed, full-viewport layer): a
 * burst from `origin` plus a shower from the top, gone after a few seconds.
 * Returns a function that stops it early.
 */
export function startConfetti(canvas: HTMLCanvasElement, origin: { x: number; y: number }): () => void {
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    // No 2D canvas here: the party goes on without confetti.
  }
  if (!ctx) return () => {};
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);

  const pieces: Piece[] = [];
  for (let i = 0; i < BURST; i++) {
    // Upward cone, widest to the sides.
    const angle = -Math.PI / 2 + random(-1, 1) * Math.PI * 0.42;
    const speed = random(650, 1250);
    pieces.push({
      x: origin.x + random(-40, 40),
      y: origin.y + random(-20, 20),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 2 * Math.round(random(2, 4)),
      color: COLORS[i % COLORS.length]!,
      phase: random(0, Math.PI * 2),
      spin: random(5, 11),
      sway: random(10, 40),
    });
  }
  for (let i = 0; i < RAIN; i++) {
    pieces.push({
      x: random(0, width),
      y: random(-height * 0.6, -10),
      vx: random(-30, 30),
      vy: random(60, 220),
      size: 2 * Math.round(random(2, 3)),
      color: COLORS[(i * 3) % COLORS.length]!,
      phase: random(0, Math.PI * 2),
      spin: random(4, 9),
      sway: random(20, 50),
    });
  }

  const start = performance.now();
  let last = start;
  let frame = 0;
  const step = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const age = now - start;
    const t = age / 1000;
    const slow = Math.exp(-DRAG * dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = age > DURATION_MS - FADE_MS ? Math.max(0, (DURATION_MS - age) / FADE_MS) : 1;
    for (const p of pieces) {
      p.vy = p.vy * slow + GRAVITY * dt;
      p.vx *= slow;
      p.x += (p.vx + Math.sin(p.phase + t * 2.2) * p.sway) * dt;
      p.y += p.vy * dt;
      if (p.y > height + 20) continue;
      // Whole pixels, like the rest of the art.
      const h = Math.max(1, Math.round(p.size * Math.abs(Math.cos(p.phase + t * p.spin))));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y + (p.size - h) / 2), p.size, h);
    }
    if (age < DURATION_MS) frame = requestAnimationFrame(step);
    else ctx.clearRect(0, 0, width, height);
  };
  frame = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(frame);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}
