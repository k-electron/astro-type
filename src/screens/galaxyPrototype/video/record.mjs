// PROTOTYPE (#199): records one voiced walkthrough of the Galaxy Map journey.
//   node record.mjs <video id> <out dir> [port]      (see script.mjs for the videos)
// A headed Chromium on the GPU (ANGLE Metal) plays the prototype with real
// keys and mouse; the page is captured with a CDP screencast (60 fps; the
// Playwright recorder is capped at 25), a macOS `say` voice clip goes with each
// line, and overlays (spotlight, caption, title cards, key display, cursor)
// are drawn in the page. Writes frames, marks.json and stats.json; post.py
// makes the MP4 with the voice inside.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../../../node_modules/@playwright/test/index.mjs';
import { OVERLAY_CSS, overlayInstall } from './overlay.mjs';
import { VIDEOS } from './script.mjs';
import { beginner } from './typist.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [id, OUT, PORT = '3199'] = process.argv.slice(2);
const V = VIDEOS.find((v) => v.id === id);
if (!V || !OUT) throw new Error('usage: node record.mjs <video id> <out dir>');
const W = 1280;
const H = 800;
const FPS = 60;
const BASE = `http://localhost:${PORT}/`;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/frames`, { recursive: true });
mkdirSync(`${OUT}/clips`, { recursive: true });
const CACHE = join(here, 'cache', 'clips');
mkdirSync(CACHE, { recursive: true });

/** One voice line: a cached WAV and how long it runs. */
function synth(text) {
  const key = createHash('sha1').update(`Samantha 178 ${text}`).digest('hex').slice(0, 16);
  const wav = join(CACHE, `${key}.wav`);
  if (!existsSync(wav)) {
    const aiff = join(CACHE, `${key}.aiff`);
    execFileSync('say', ['-v', 'Samantha', '-r', '178', '-o', aiff, text]);
    execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@22050', '-c', '1', aiff, wav]);
    rmSync(aiff);
  }
  const info = execFileSync('afinfo', [wav]).toString();
  return { wav, seconds: Number(/estimated duration: ([\d.]+)/.exec(info)[1]) };
}

const browser = await chromium.launch({
  headless: false,
  args: [
    '--use-angle=metal',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    `--window-size=${W},${H + 120}`,
  ],
});
const context = await browser.newContext({ viewport: { width: W, height: H } });
const page = await context.newPage();
page.on('console', (m) => {
  const t = m.text();
  if ((m.type() === 'error' || m.type() === 'warning') && !t.includes('GL Driver'))
    console.log(`[${m.type()}]`, t.slice(0, 300));
});
page.on('pageerror', (e) => console.log('[pageerror]', e.message));

await page.goto(`${BASE}?galaxy=${V.start}&chrome=0`);
await page.waitForFunction(() => window.__galaxy?.place, null, { timeout: 30000 });
await page.evaluate(() => window.__galaxy.idle());
await page.addStyleTag({ content: OVERLAY_CSS });
await page.evaluate(overlayInstall);
// The page's own boot (a cold browser) is not what the video shows.
await page.evaluate(() => window.__galaxy.resetTransitionStats());

// ---------- the screencast ----------
const cdp = await context.newCDPSession(page);
const frameTimes = [];
let frameBusy = 0;
cdp.on('Page.screencastFrame', (f) => {
  const n = frameTimes.length;
  frameTimes.push(f.metadata.timestamp);
  frameBusy++;
  writeFile(`${OUT}/frames/${String(n).padStart(6, '0')}.jpg`, Buffer.from(f.data, 'base64')).then(() => {
    frameBusy--;
  });
  cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
});
// The title card first, so the recording opens on it.
await page.evaluate(([html]) => window.__vo.card(html, 0), [V.card]);
await page.waitForTimeout(300);
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
while (frameTimes.length === 0) await page.waitForTimeout(20);
const T0 = frameTimes[0];
const now = () => Date.now() / 1000 - T0;
const wait = (ms) => page.waitForTimeout(ms);

// ---------- the script's tools ----------
const marks = [];
const chapters = [];
const ff = [];
const stats = [];
const notes = [];
const idle = () => page.evaluate(() => window.__galaxy.idle());
const vo = (fn, arg) => page.evaluate(([f, a]) => window.__vo[f](a), [fn, arg]);
const state = () => page.evaluate(() => window.__galaxy.state());
let clipN = 0;
let currentSpot = null;
let hud = false;

const c = {
  page,
  wait,
  now,
  idle,
  state,
  vo,
  /** Settle: a moment for the transition to start, then wait for it to end. */
  async settle(ms = 150) {
    await wait(ms);
    await idle();
  },
  /** Lines to tell the owner about, kept in notes.json. */
  note(text) {
    notes.push({ t: Math.round(now() * 10) / 10, text });
    console.log('  NOTE', text);
  },
  /** Start a chapter (the page's chapter buttons). */
  chapter(label) {
    chapters.push({ label, t: now() });
  },
  async tag(text) {
    await vo('tag', text);
  },
  async caption(text, pos = 'bottom') {
    await page.evaluate(([t, p]) => window.__vo.cap(t, p), [text, pos]);
  },
  async spot(spec) {
    currentSpot = spec;
    return page.evaluate((s) => window.__vo.spot(s), spec ?? null);
  },
  /** Title or end card over the page: html, fade ms. */
  async card(html, ms = 350) {
    await page.evaluate(([h, m]) => window.__vo.card(h, m), [html, ms]);
    await wait(ms + 40);
  },
  /** Fade the card out while the scenario loads under it, so its opening plays live. */
  async reveal(scenario, { ms = 260 } = {}) {
    await page.evaluate(
      ([s, m]) => {
        window.__galaxy.setScenario(s);
        window.__vo.card(null, m);
      },
      [scenario, ms],
    );
  },
  /** Cover with a plain dark card, then switch scenario as it fades, so the new scenario's own opening plays live. */
  async switchTo(scenario) {
    await c.card('<div></div>', 220);
    await wait(80);
    await c.reveal(scenario, { ms: 220 });
    await wait(60);
  },
  /** A voice line: the caption, the spotlight(s), the clip. `during` runs while it plays. */
  async say(text, { spot, cap = 'bottom', during, tail = 300, lead = 0 } = {}) {
    const clip = synth(text);
    const i = clipN++;
    copyFileSync(clip.wav, `${OUT}/clips/${i}.wav`);
    if (lead) await wait(lead);
    await c.caption(text, cap);
    const spots = spot === undefined ? [] : Array.isArray(spot) && spot.length && typeof spot[0] !== 'number' ? spot : [spot];
    const t = now();
    marks.push({ i, t, text, seconds: clip.seconds });
    const ms = clip.seconds * 1000 + tail;
    const run = (async () => {
      if (!spots.length) return wait(ms);
      const each = ms / spots.length;
      for (const s of spots) {
        const ok = await c.spot(s);
        if (ok === false) console.warn('no spotlight for', JSON.stringify(s));
        await wait(each);
      }
    })();
    if (during) await Promise.all([run, during()]);
    else await run;
    // A step may run longer than its line: the next line starts after both.
    await c.spot(null);
    await c.caption('');
  },
  async pause(ms) {
    await wait(ms);
  },
  // ---- real input ----
  async key(k, { gap = 0 } = {}) {
    await page.keyboard.press(k);
    if (hud) await page.evaluate((x) => window.__vo.keyShown(x), k);
    if (gap) await wait(gap);
  },
  async mouseTo(x, y, steps = 28) {
    await page.mouse.move(x, y, { steps });
  },
  async click(x, y, { steps = 28, linger = 250 } = {}) {
    await page.mouse.move(x, y, { steps });
    await wait(linger);
    await page.mouse.down();
    await wait(70);
    await page.mouse.up();
  },
  async clickText(selector, text, opts) {
    const box = await page
      .locator(selector, { hasText: text })
      .first()
      .boundingBox();
    if (!box) throw new Error(`no ${selector} with ${text}`);
    await c.click(box.x + box.width / 2, box.y + box.height / 2, opts);
  },
  async clickSel(selector, opts) {
    const box = await page.locator(selector).first().boundingBox();
    if (!box) throw new Error(`no ${selector}`);
    await c.click(box.x + box.width / 2, box.y + box.height / 2, opts);
  },
  async hideCursor() {
    await vo('cursor', false);
  },
  async keysHud(on, keep = false) {
    hud = on;
    await page.evaluate(([o, k]) => window.__vo.keysOn(o, k), [on, keep]);
  },
  /** Collect the transitions that played since the last harvest. */
  async harvest(label) {
    const recs = await page.evaluate(() => {
      const r = window.__galaxy.transitionStats();
      window.__galaxy.resetTransitionStats();
      return r;
    });
    for (const r of recs) stats.push({ ...r, from: label });
    return recs;
  },
  /** The frame meter's last 2 s, kept under `name` (the Run, which is not a transition). */
  async sampleFrames(name) {
    const f = await page.evaluate(() => window.__galaxy.frames());
    stats.push({ name, idle: name.startsWith('idle'), frames: f.frames, avgMs: f.avgMs, p95Ms: f.p95Ms, worstMs: f.worstMs });
    return f;
  },
  /** The map at rest, 2 s of frames. */
  async idleFrames(label) {
    await idle();
    await wait(2300);
    const f = await page.evaluate(() => window.__galaxy.frames());
    stats.push({ name: `idle:${label}`, idle: true, ...f });
    return f;
  },
  /**
   * Type the Run like a beginner, with the keyboard, in real time. The first
   * `realSec` seconds play as they are; then, until `tailKeys` presses remain,
   * the recording is marked to be fast-forwarded x`k` (the HUD keeps true time).
   * Returns at once: `tail` resolves when the real-time tail starts, `done` when
   * the last key is pressed.
   */
  typeRun(text, { seed = 3, wpm = 13.5, realSec = 15, k = 8, tailKeys = 8 } = {}) {
    const presses = beginner(text, seed, wpm);
    let resolveTail;
    const tail = new Promise((r) => {
      resolveTail = r;
    });
    const done = (async () => {
      let elapsed = 0;
      let span = null;
      for (let n = 0; n < presses.length; n++) {
        const p = presses[n];
        if (!span && elapsed > realSec && presses.length - n > tailKeys + 20) {
          span = { a: now(), k };
          await vo('badge', `fast-forward ×${k}`);
        }
        if (span && presses.length - n <= tailKeys) {
          span.b = now();
          ff.push(span);
          span = null;
          await vo('badge', null);
          resolveTail();
        }
        await wait(p.ms);
        elapsed += p.ms / 1000;
        await page.keyboard.press(p.key === ' ' ? 'Space' : p.key);
      }
      resolveTail();
    })();
    return { tail, done };
  },
};

// ---------- go ----------
c.chapter('Intro');
await V.run(c);
await vo('badge', null);
await c.spot(null);
await wait(500);
await cdp.send('Page.stopScreencast');
await wait(300);
while (frameBusy > 0) await wait(30);
const total = now();
await browser.close();

// The concat list: each frame lasts until the next one arrives.
const lines = [];
frameTimes.forEach((t, n) => {
  const d = n + 1 < frameTimes.length ? frameTimes[n + 1] - t : 1 / FPS;
  lines.push(`file 'frames/${String(n).padStart(6, '0')}.jpg'`, `duration ${Math.max(d, 0.001).toFixed(5)}`);
});
lines.push(`file 'frames/${String(frameTimes.length - 1).padStart(6, '0')}.jpg'`);
writeFileSync(`${OUT}/frames.txt`, `${lines.join('\n')}\n`);
const gaps = frameTimes.slice(1).map((t, i) => t - frameTimes[i]);
const capture = {
  frames: frameTimes.length,
  seconds: total,
  avgFps: frameTimes.length / total,
  gapsOver50ms: gaps.filter((g) => g > 0.05).length,
  worstGapMs: Math.round(Math.max(...gaps) * 1000),
};
writeFileSync(
  `${OUT}/marks.json`,
  JSON.stringify({ id, fps: FPS, total, marks, ff, chapters, capture, title: V.title, card: V.card }, null, 1),
);
writeFileSync(`${OUT}/stats.json`, JSON.stringify(stats, null, 1));
writeFileSync(`${OUT}/notes.json`, JSON.stringify(notes, null, 1));
console.log(id, 'recorded', total.toFixed(1), 's', JSON.stringify(capture));
