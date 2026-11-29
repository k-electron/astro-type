// PROTOTYPE (#199), second iteration: the big moments, with real input on the GPU.
//   node src/screens/galaxyPrototype/moments.mjs [--sizes=1280x800,1920x1080] [--noshots]
// Headed Chromium on ANGLE Metal. Needs the dev server on 3199.
// - galaxy idle frames
// - the jump drive (sector-opens): ~100 ms frames, keys mashed during it, stats
// - the fall into the centre (real click on the hole) and the climb out (real Esc): frames, key drops, stats
// - a Run into Overdrive (real keys, no misses) and out of it (one wrong key): frames, stats
// Frames go to shots/moments/; with --noshots no screenshots are taken (cleaner frame numbers).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../../node_modules/@playwright/test/index.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'shots', 'moments');
mkdirSync(out, { recursive: true });
const args = Object.fromEntries(
  process.argv
    .slice(2)
    .map((a) => a.replace(/^--/, '').split('='))
    .map(([k, v]) => [k, v ?? true]),
);
const sizes = (args.sizes ?? '1280x800,1920x1080')
  .split(',')
  .map((s) => s.split('x').map(Number));
const noshots = Boolean(args.noshots);
const base = 'http://localhost:3199/';
const browser = await chromium.launch({
  headless: false,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const report = {};
for (const [w, h] of sizes) {
  const tag = `${w}x${h}`;
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const G = (f, a) => page.evaluate(f, a);
  const idle = () => G(() => window.__galaxy.idle());
  const state = () => G(() => window.__galaxy.state());
  const go = async (scenario, q = '') => {
    await page.goto(`${base}?galaxy=${scenario}${q}`);
    await page.waitForFunction(() => window.__galaxy?.place);
  };
  /** Screenshots every ~100 ms (each capture takes some of that). */
  const seq = async (name, n) => {
    for (let i = 0; i < n; i++) {
      const t0 = Date.now();
      if (!noshots)
        await page.screenshot({
          path: join(out, `${name}-${tag}-${String(i).padStart(2, '0')}.png`),
        });
      const d = 100 - (Date.now() - t0);
      if (d > 0) await page.waitForTimeout(d);
    }
  };
  const stats = async (re) =>
    (await G(() => window.__galaxy.transitionStats()))
      .filter((r) => re.test(r.name))
      .map((r) => ({
        name: r.name,
        ms: r.durationMs,
        avg: r.avgMs,
        p95: r.p95Ms,
        worst: r.worstMs,
        at: r.worstAtMs,
      }));
  const r = (report[tag] = {});

  // Galaxy idle.
  await go('mid-sector');
  await idle();
  await page.keyboard.press('Escape');
  await idle();
  await page.waitForTimeout(2200);
  r.galaxyIdle = await G(() => window.__galaxy.frames());

  // The jump drive: a Sector opens after the opening. Keys mashed in the middle of it.
  await go('sector-opens');
  await page.waitForFunction(() =>
    window.__galaxy.state().transitions.includes('sector-flight'),
  );
  const d0 = (await state()).droppedKeys;
  const jumpShots = seq('jump', 28);
  await page.waitForTimeout(700);
  for (const k of ['Enter', 'Escape', 'ArrowRight', ' '])
    await page.keyboard.press(k);
  await jumpShots;
  await idle();
  let s = await state();
  r.jump = {
    dropped: s.droppedKeys - d0,
    landed: { zoom: s.zoom, sector: s.sector, waypoint: s.waypoint },
    stats: await stats(/^(opening|opening-zoom|sector-flight|gate-charge)$/),
  };

  // The fall into the black hole at the centre (real click), and the climb out (real Esc).
  await go('mid-sector');
  await idle();
  await page.keyboard.press('Escape');
  await idle();
  await page.waitForTimeout(300);
  const hs = (await state()).holeScreen;
  await page.mouse.move(hs.x, hs.y);
  await page.waitForTimeout(300);
  await G(() => window.__galaxy.resetTransitionStats());
  const f0 = (await state()).droppedKeys;
  await page.mouse.click(hs.x, hs.y);
  for (const k of ['Enter', 'Escape', 'ArrowLeft'])
    await page.keyboard.press(k);
  await seq('fall', 10);
  await idle();
  const f1 = (await state()).droppedKeys;
  const placeIn = await G(() => window.__galaxy.place());
  await page.waitForTimeout(400);
  await page.mouse.click(8, h - 8);
  await page.keyboard.press('Escape');
  for (const k of ['Enter', 'ArrowRight', 'Escape'])
    await page.keyboard.press(k);
  await seq('climb', 10);
  await idle();
  s = await state();
  r.fall = {
    droppedIn: f1 - f0,
    placeIn,
    droppedOut: s.droppedKeys - f1,
    after: {
      place: await G(() => window.__galaxy.place()),
      zoom: s.zoom,
      hole: s.hole,
    },
    stats: await stats(
      /^(free-flight-in|black-hole-fall|free-flight-out|black-hole-rise)$/,
    ),
  };

  // A Run into Overdrive for real, and out of it.
  await go('mid-sector');
  await idle();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  await idle();
  await page.waitForTimeout(300);
  const text = (await G(() => window.__galaxy.game())).text;
  let i = (await G(() => window.__galaxy.game())).typed;
  const type = async (n, gap) => {
    for (let k = 0; k < n && i < text.length - 3; k++, i++) {
      await page.keyboard.press(text[i] === ' ' ? 'Space' : text[i]);
      await page.waitForTimeout(gap);
    }
  };
  const climb = [];
  for (let k = 0; k < 8; k++) {
    await type(6, 110);
    const rs = (await state()).runSpeed;
    climb.push([i, rs.speed, rs.warp]);
    if (!noshots && k % 2 === 1)
      await page.screenshot({ path: join(out, `run-climb-${tag}-${k}.png`) });
  }
  await type(16, 120);
  const odFrames = await G(() => window.__galaxy.frames());
  if (!noshots)
    await page.screenshot({ path: join(out, `run-overdrive-${tag}.png`) });
  const odState = await G(() => window.__galaxy.game());
  await page.keyboard.press('Backquote');
  await seq('run-easing', 10);
  r.overdrive = {
    climb,
    frames: odFrames,
    after: (await state()).runSpeed,
    typed: odState.typed,
  };
  r.errors = errors.slice(0, 5);
  await page.close();
}
await browser.close();
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
