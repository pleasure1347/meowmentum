// Records the showcase video from the demo (made-up data only).
//
//   1. npm run build, then serve it:  node node_modules/vite/bin/vite.js preview --port 4748 --strictPort
//   2. node scripts/record-demo.mjs [en|zh]   → release/video/meowmentum-demo-<lang>.mp4
//
// Needs Google Chrome and ffmpeg on PATH. Chrome runs headless; frames come from
// the DevTools screencast, so nothing on the real screen is captured.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const LANG = process.argv[2] === 'zh' ? 'zh' : 'en';
const BASE = process.env.DEMO_URL ?? 'http://localhost:4748';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT_DIR = path.resolve('release/video');
const FRAMES = path.join(OUT_DIR, `frames-${LANG}`);
const FPS = 30;

const T = {
  en: {
    title: 'Meowmentum',
    tagline: 'A cozy habit tracker with a pixel-art cat',
    today: 'Check off today’s habits: the cat wakes up and you earn fish',
    focus: 'A pomodoro timer with ambient sound. Each one finished brings a fish',
    sleep: 'Log sleep. 1 a.m. still counts as last night',
    journal: 'Rate the day and name the feeling. Write more when you have the energy',
    journalText: 'Long walk after lunch, finished the book I was reading.',
    stats: 'Stats: streaks, heatmaps, and when your mood is better',
    cat: 'Spend fish in the shop. Every cat and outfit is hand-drawn pixel art',
    outro1: 'Works offline · iPhone & desktop · Windows app',
    outro2: 'Your data stays on your device',
    mood: 'Good',
    tags: ['Grateful', 'Productive'],
    nav: { focus: 'Focus', sleep: 'Sleep', journal: 'Journal', stats: 'Stats', cat: 'Cat' },
    start: 'Start focus',
    abandon: 'Give up',
    save: 'Save',
    pet: 'Pet the cat',
    putOn: 'Put on',
    choose: 'Choose',
    checkIn: 'Check in',
  },
  zh: {
    title: 'Meowmentum',
    tagline: '有小猫陪你的习惯打卡',
    today: '打卡今天的习惯：小猫醒来，你赚小鱼干',
    focus: '番茄钟配白噪音，每完成一个奖励小鱼干',
    sleep: '记录睡眠：凌晨一点睡也算前一晚',
    journal: '给今天打个心情、选个感觉，有力气再写几句',
    journalText: '午饭后散步了很久，还把那本书看完了。',
    stats: '统计：连续天数、热力图，还有什么时候心情更好',
    cat: '用小鱼干逛商店，每只猫和每件装扮都是手绘像素画',
    outro1: '可离线 · iPhone 和电脑 · Windows 版',
    outro2: '数据只存在你自己的设备上',
    mood: '不错',
    tags: ['感恩', '充实'],
    nav: { focus: '专注', sleep: '睡眠', journal: '日记', stats: '统计', cat: '猫咪' },
    start: '开始专注',
    abandon: '放弃',
    save: '保存',
    pet: '摸摸小猫',
    putOn: '戴上',
    choose: '换成它',
    checkIn: '签到',
  },
}[LANG];

/** Fake cursor, captions and title cards, drawn over the app (headless Chrome has no visible cursor). */
const overlayScript = () => {
  const install = () => {
    if (document.getElementById('rec-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #rec-cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:opacity .2s}
      #rec-cursor svg{filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}
      .rec-ripple{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2px solid #c7b3ff;z-index:2147483646;pointer-events:none;animation:rec-ripple .5s ease-out forwards}
      @keyframes rec-ripple{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}
      #rec-caption{position:fixed;left:50%;bottom:28px;transform:translate(-50%,16px);opacity:0;z-index:2147483645;pointer-events:none;
        max-width:min(860px,90vw);padding:12px 22px;border-radius:16px;background:rgba(18,13,30,.88);border:1px solid rgba(199,179,255,.28);
        color:#f3efff;font:600 19px/1.4 'Inter Variable','Noto Sans SC Variable',sans-serif;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.45);
        transition:opacity .35s ease, transform .35s ease;backdrop-filter:blur(8px)}
      #rec-caption.show{opacity:1;transform:translate(-50%,0)}
      #rec-card{position:fixed;inset:0;z-index:2147483644;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
        background:radial-gradient(ellipse at 50% 35%,#2a1d4d 0%,#120d1e 55%,#0c0914 100%);color:#f3efff;opacity:0;transition:opacity .6s ease;pointer-events:none}
      #rec-card.show{opacity:1}
      #rec-card img{width:120px;height:120px;image-rendering:pixelated}
      #rec-card h1{margin:0;font:400 64px/1 'Fusion Pixel 12px Proportional SC',monospace;letter-spacing:.02em}
      #rec-card p{margin:0;font:500 24px/1.5 'Inter Variable','Noto Sans SC Variable',sans-serif;color:#c9c0e6;text-align:center}
      #rec-card p.small{font-size:19px;color:#9d93bd}
      #rec-card code{margin-top:10px;padding:8px 16px;border-radius:12px;background:rgba(199,179,255,.12);font:500 20px/1.4 'Inter Variable',sans-serif;color:#d9ccff}`;
    document.head.appendChild(style);
    const cursor = document.createElement('div');
    cursor.id = 'rec-cursor';
    cursor.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26"><path d="M3 2 L3 21 L8 16.5 L11.5 24 L15 22.5 L11.6 15.2 L18 15.2 Z" fill="#fff" stroke="#120d1e" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(cursor);
    const caption = document.createElement('div');
    caption.id = 'rec-caption';
    document.body.appendChild(caption);
    const card = document.createElement('div');
    card.id = 'rec-card';
    document.body.appendChild(card);
    addEventListener('mousemove', (e) => (cursor.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`), true);
    addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.className = 'rec-ripple';
      r.style.left = `${e.clientX}px`;
      r.style.top = `${e.clientY}px`;
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 600);
    }, true);
  };
  if (document.body) install();
  else addEventListener('DOMContentLoaded', install);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

fs.rmSync(FRAMES, { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25, colorScheme: 'dark', locale: LANG === 'zh' ? 'zh-CN' : 'en-US' });
await ctx.addInitScript(
  ({ lang }) => {
    localStorage.setItem('purrsist.locale', lang);
    localStorage.setItem('purrsist.tourSeen.demo', '1');
  },
  { lang: LANG },
);
await ctx.addInitScript(overlayScript);
const page = await ctx.newPage();

await page.goto(`${BASE}/demo`);
const habitList = page.getByRole('list').filter({ has: page.getByRole('checkbox') }).first();
await habitList.waitFor({ timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
await sleep(1500);

// --- helpers ---------------------------------------------------------------
let mouse = { x: 768, y: 500 };
/** Glides the cursor by wall-clock time, so slow round trips skip steps instead of stretching the move. */
async function moveTo(x, y, ms = 550) {
  const from = { ...mouse };
  const start = Date.now();
  for (;;) {
    const t = Math.min(1, (Date.now() - start) / ms);
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // ease in-out
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    if (t >= 1) break;
    await sleep(12);
  }
  mouse = { x, y };
}
let mark = Date.now();
const lap = (label) => {
  console.log(`${label}: ${((Date.now() - mark) / 1000).toFixed(1)}s`);
  mark = Date.now();
};
async function clickOn(locator, { pause = 220, ms } = {}) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error(`not visible: ${locator}`);
  await moveTo(box.x + box.width / 2, box.y + box.height / 2, ms);
  await sleep(pause);
  await page.mouse.down();
  await sleep(70);
  await page.mouse.up();
  await sleep(150);
}
async function caption(text) {
  await page.evaluate((t) => {
    const el = document.getElementById('rec-caption');
    if (!t) return el.classList.remove('show');
    el.classList.remove('show');
    setTimeout(() => {
      el.textContent = t;
      el.classList.add('show');
    }, el.textContent ? 250 : 0);
  }, text);
  await sleep(400);
}
async function card(html) {
  await page.evaluate((h) => {
    const el = document.getElementById('rec-card');
    if (h === null) return el.classList.remove('show');
    el.innerHTML = h;
    el.classList.add('show');
  }, html);
  await sleep(700);
}
async function scrollBy(total, ms = 1600) {
  const start = Date.now();
  let done = 0;
  for (;;) {
    const t = Math.min(1, (Date.now() - start) / ms);
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const step = total * e - done;
    if (Math.abs(step) >= 1) {
      await page.mouse.wheel(0, step);
      done += step;
    }
    if (t >= 1) break;
    await sleep(16);
  }
}
async function go(name) {
  await caption('');
  const link = page.getByRole('navigation').first().getByRole('link', { name, exact: true });
  await link.waitFor({ timeout: 5000 }).catch(async (error) => {
    await page.screenshot({ path: path.join(OUT_DIR, `failed-${LANG}.png`) });
    throw error;
  });
  await clickOn(link);
  await sleep(900);
}

// --- recording -------------------------------------------------------------
const cdp = await ctx.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const file = path.join(FRAMES, `${String(frames.length).padStart(6, '0')}.jpg`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ file, t: metadata.timestamp });
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
});

const logo = `${BASE}/favicon.svg`;
await card(`<img src="${logo}" alt=""><h1>${T.title}</h1><p>${T.tagline}</p>`);
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
await sleep(2800);
await card(null);
await sleep(500);

// Today: check what's left (the habits a pomodoro or sleep record checks are skipped).
await caption(T.today);
const open = habitList.locator('[role=checkbox][aria-checked=false]:not([disabled]):not([aria-disabled=true])');
for (let i = 0; i < 2 && (await open.count()) > 0; i++) {
  await clickOn(open.first());
  await sleep(1100);
  // A follow-up dialog (e.g. "How did you sleep?") would hide the page: close it.
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
}
const checkIn = page.getByRole('button', { name: new RegExp(`^${T.checkIn}`) }).first();
if (await checkIn.count()) {
  await clickOn(checkIn);
  await sleep(1600);
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
}
const pet = page.getByTitle(T.pet).first();
if (await pet.count()) {
  await clickOn(pet);
  await sleep(400);
  await clickOn(pet, { pause: 120, ms: 200 });
}
await sleep(1000);

lap('intro+today');
// Focus
await go(T.nav.focus);
await caption(T.focus);
await clickOn(page.getByRole('button', { name: new RegExp(`^${T.start}`) }));
await sleep(2200);
await clickOn(page.getByRole('button', { name: T.abandon, exact: true }));
await sleep(700);
const dialog = page.getByRole('dialog');
if (await dialog.count()) await clickOn(dialog.getByRole('button', { name: T.abandon, exact: true }));
await sleep(600);
await scrollBy(420, 1100);
await sleep(900);

lap('focus');
// Sleep
await go(T.nav.sleep);
await caption(T.sleep);
await sleep(800);
await scrollBy(480, 1300);
await sleep(1300);

lap('sleep');
// Journal
await go(T.nav.journal);
await caption(T.journal);
await clickOn(page.getByRole('button', { name: T.mood, exact: true }).first());
for (const tag of T.tags) await clickOn(page.getByRole('button', { name: tag, exact: true }).first(), { pause: 200 });
const box = page.getByRole('textbox').first();
await clickOn(box, { pause: 200 });
await box.pressSequentially(T.journalText, { delay: LANG === 'zh' ? 75 : 26 });
await sleep(400);
await clickOn(page.getByRole('button', { name: T.save, exact: true }));
await sleep(1300);

lap('journal');
// Stats, down to the mood section
await go(T.nav.stats);
await caption(T.stats);
await sleep(700);
await scrollBy(700, 1800);
await sleep(600);
// Then down to the mood section (its range filter sits at the top).
const moodTop = await page.evaluate(() => {
  const el = [...document.querySelectorAll('section,h2,h3,p')].find((e) => /^(Mood|心情)$/.test(e.textContent.trim()));
  return el ? el.getBoundingClientRect().top - 90 : 1500;
});
await scrollBy(moodTop, 2400);
await sleep(1600);
await scrollBy(560, 1500);
await sleep(1800);

lap('stats');
// Cat
await go(T.nav.cat);
await caption(T.cat);
await sleep(600);
const choose = page.getByRole('button', { name: T.choose, exact: true });
if ((await choose.count()) > 1) {
  await clickOn(choose.nth(1));
  await sleep(1000);
}
const putOn = page.getByRole('button', { name: T.putOn, exact: true });
if (await putOn.count()) {
  await clickOn(putOn.first());
  await sleep(800);
}
await scrollBy(-2000, 700);
await sleep(1300);

lap('cat');
// Outro
await caption('');
await card(`<img src="${logo}" alt=""><h1>${T.title}</h1><p>${T.outro1}</p><p class="small">${T.outro2}</p><code>pleasure1347.github.io/meowmentum</code>`);
await sleep(3400);

lap('outro');
await cdp.send('Page.stopScreencast');
await sleep(300);
await browser.close();

// --- encode ----------------------------------------------------------------
// Screencast frames arrive only when something changes; each one lasts until the next.
const list = frames
  .map((f, i) => {
    const next = frames[i + 1]?.t ?? f.t + 0.5;
    return `file '${f.file.replace(/\\/g, '/')}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}`;
  })
  .join('\n');
const listFile = path.join(FRAMES, 'list.txt');
fs.writeFileSync(listFile, `${list}\nfile '${frames.at(-1).file.replace(/\\/g, '/')}'\n`);
const mp4 = path.join(OUT_DIR, `meowmentum-demo-${LANG}.mp4`);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile,
  '-vf', `fps=${FPS},scale=1920:1080:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-movflags', '+faststart', mp4], { stdio: 'inherit' });
console.log(`${frames.length} frames → ${mp4}`);
