// PROTOTYPE (#199), part 2: drive every transition and Debrief, screenshot
// mid-frames, record frame stats per transition, and check that keys pressed
// during each transition are dropped.
//   node src/screens/galaxyPrototype/record.mjs [--gpu] [--sizes=1280x800,1920x1080] [--only=debriefs,run,hangar,analytics,free-flight] [--noshots] [--slow=4]
// Frame stats: run with --gpu --noshots. Mid-frame screenshots: run with --slow=4
// (every transition 4x slower, so a capture lands at the time it names).
// Needs the dev server: pnpm exec vite --port=3199 --strictPort
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../../node_modules/@playwright/test/index.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'shots', 'journey');
mkdirSync(out, { recursive: true });
const args = Object.fromEntries(
  process.argv
    .slice(2)
    .map((a) => a.replace(/^--/, '').split('='))
    .map(([k, v]) => [k, v ?? true]),
);
const gpu = Boolean(args.gpu);
const sizes = (args.sizes ?? '1280x800,1920x1080')
  .split(',')
  .map((s) => s.split('x').map(Number));
/** Screenshots only: transitions play this many times slower, so a capture lands where it says. */
const slow = Number(args.slow ?? 1);
const only = args.only ? String(args.only).split(',') : null;
const want = (part) => !only || only.includes(part);
const base = 'http://localhost:3199/';

const browser = await chromium.launch({
  headless: !gpu,
  args: gpu
    ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : [],
});

const report = { renderer: null, sizes: {} };

for (const [w, h] of sizes) {
  const tag = `${w}x${h}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    const t = m.text();
    if (
      (m.type() === 'error' || m.type() === 'warning') &&
      !t.includes('GL Driver')
    )
      console.log(`[${m.type()}]`, t.slice(0, 300));
  });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  const G = (fn, arg) => page.evaluate(fn, arg);
  const idle = () => G(() => window.__galaxy.idle());
  const state = () => G(() => window.__galaxy.state());
  const shot = async (name) => {
    if (!args.noshots)
      await page.screenshot({ path: join(out, `${name}-${tag}.png`) });
  };
  /** Screenshot at each time (ms from now), naming each frame. */
  const frames = async (name, times) => {
    const t0 = Date.now();
    for (const t of times) {
      const wait = t * slow - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
      const s = await state();
      await shot(`${name}-${String(t).padStart(4, '0')}`);
      console.log(`  ${name} @${t}`, s.transitions.join(' > ') || '(idle)');
    }
  };
  const checks = [];
  /**
   * Keys pressed while a transition plays must be dropped: start it, press
   * `keys` at once, then check nothing they would have done happened.
   */
  const dropCheck = async (label, start, keys, verify) => {
    const before = await state();
    await start();
    await page.waitForTimeout(60);
    const busy = (await state()).busy;
    for (const k of keys) await page.keyboard.press(k);
    await idle();
    const after = await state();
    const v = verify ? await verify() : true;
    const ok =
      busy && after.droppedKeys - before.droppedKeys >= keys.length && v;
    checks.push({
      label,
      busy,
      dropped: after.droppedKeys - before.droppedKeys,
      pressed: keys.length,
      verified: v,
      ok,
    });
    console.log(
      `  drop-check ${label}: busy=${busy} dropped ${after.droppedKeys - before.droppedKeys}/${keys.length} verified=${v} ${ok ? 'OK' : 'FAIL'}`,
    );
  };
  const allStats = [];
  const keepStats = async () => {
    try {
      allStats.push(
        ...(await G(() => window.__galaxy?.transitionStats() ?? [])),
      );
    } catch {}
  };
  const go = async (scenario) => {
    await keepStats();
    await page.goto(`${base}?galaxy=${scenario}${args.fps ? '&fps=1' : ''}`);
    await page.waitForFunction(() => window.__galaxy?.place, null, {
      timeout: 30000,
    });
    report.renderer = (await state()).renderer;
    if (slow !== 1) await G((k) => window.__galaxy.slowmo(k), slow);
  };
  const runFrames = [];

  // ---------- Debriefs over the map ----------
  if (want('debriefs')) {
    for (const name of [
      'debrief-waypoint',
      'debrief-detour',
      'debrief-detour-passed',
    ]) {
      console.log(tag, name);
      await go(name);
      await frames(`${name}-in`, [350, 700]);
      await idle();
      await page.waitForTimeout(300);
      await shot(`${name}`);
      // Debrief frame stats while it shows, still.
      await page.waitForTimeout(2100);
      const f = await G(() => window.__galaxy.frames());
      runFrames.push({ what: `${name} (showing)`, ...f });
      if (name === 'debrief-detour-passed') {
        await dropCheck(
          'debrief-close (moon leaves)',
          () => page.keyboard.press('Escape'),
          ['Enter', 'ArrowRight', 'Escape'],
          async () => (await G(() => window.__galaxy.place())) === 'map',
        );
        await go(name);
        await idle();
        await page.keyboard.press('Escape');
        await frames(`${name}-close`, [150, 500, 900, 1300, 1800]);
        await idle();
        await page.waitForTimeout(400);
        await shot(`${name}-closed`);
      }
    }
  }

  // ---------- Waypoint → Run → Pause → Run → Debrief → Run → Pause → map ----------
  if (want('run')) {
    console.log(tag, 'run');
    await go('mid-sector');
    await idle();
    await G(() => window.__galaxy.resetTransitionStats());
    await dropCheck(
      'run-in (Waypoint → Run)',
      () => page.keyboard.press('Enter'),
      ['r', 'e', 's', 'Enter', 'Escape', ' '],
      async () => {
        const g = await G(() => window.__galaxy.game());
        return (
          g.typed === 0 && g.screen === 'flight-deck' && g.phase === 'running'
        );
      },
    );
    // The same flight again, for frames.
    await page.keyboard.press('Escape');
    await idle();
    await G(() => window.__galaxy.abandon());
    await idle();
    await page.keyboard.press('Enter');
    await frames('run-in', [150, 450, 750, 1000, 1200, 1450]);
    await idle();
    await shot('run-playing');
    // The Run itself: two PixiJS canvases on the page, typing at about 40 WPM.
    const typing = G(() => window.__galaxy.autoType({ wpm: 40, miss: 0.03 }));
    await page.waitForTimeout(2600);
    runFrames.push({
      what: 'Run (typing, both canvases)',
      ...(await G(() => window.__galaxy.frames())),
    });
    await shot('run-typing');
    // Pause: the view dims.
    await dropCheck(
      'pause-in',
      () => page.keyboard.press('Escape'),
      ['a', 'Enter'],
      async () => (await G(() => window.__galaxy.game())).phase === 'paused',
    );
    await shot('pause');
    await page.keyboard.press('Escape');
    await frames('pause-out', [120]);
    await idle();
    await page.keyboard.press('Escape');
    await frames('pause-in', [120]);
    await idle();
    await page.keyboard.press('Escape');
    await idle();
    await typing.catch(() => {});
    // Finish fast; the last key ends the Run.
    await G(() => window.__galaxy.autoType({ wpm: 600, miss: 0.02 }));
    await frames('run-out', [100, 350, 700, 1000, 1400, 1900, 2400]);
    await idle();
    await page.waitForTimeout(300);
    await shot('run-debrief');
    console.log(
      '  debrief',
      JSON.stringify(await G(() => window.__galaxy.debrief())),
    );
    // Enter presses the Co-pilot's first chip: the next Run, straight from the Debrief.
    await dropCheck(
      'debrief → run',
      () => page.keyboard.press('Enter'),
      ['q', 'Enter', 'Escape'],
      async () => (await G(() => window.__galaxy.game())).typed === 0,
    );
    await page.keyboard.press('Escape');
    await idle();
    // Back to the map from the Pause Menu: abandons the Run.
    await dropCheck(
      'run-abandon (Pause → map)',
      () => G(() => window.__galaxy.abandon()),
      ['Enter', 'ArrowLeft'],
      async () => (await G(() => window.__galaxy.place())) === 'map',
    );
    await page.keyboard.press('Enter');
    await idle();
    await page.keyboard.press('Escape');
    await idle();
    await G(() => window.__galaxy.abandon());
    await frames('run-abandon', [150, 500, 900]);
    await idle();
    await shot('run-abandoned-map');
  }

  // ---------- Hangar ----------
  if (want('hangar')) {
    console.log(tag, 'hangar');
    await go('mid-sector');
    await idle();
    await dropCheck(
      'hangar-in',
      () => G(() => window.__galaxy.openHangar()),
      ['Escape', 'Enter'],
      async () => (await G(() => window.__galaxy.place())) === 'hangar',
    );
    await dropCheck(
      'hangar-out',
      () => page.keyboard.press('Escape'),
      ['Escape', 'Enter'],
      async () => (await G(() => window.__galaxy.place())) === 'map',
    );
    await page.click('button[title="Hangar"]');
    await frames('hangar-in', [200, 400, 550, 750, 1150]);
    await idle();
    await page.waitForTimeout(200);
    await shot('hangar');
    // Back through the real Hangar's own Back button.
    await page.getByRole('button', { name: /Back to Galaxy Map/ }).click();
    await frames('hangar-out', [150, 500, 800]);
    await idle();
  }

  // ---------- Analytics ----------
  if (want('analytics')) {
    console.log(tag, 'analytics');
    await go('mid-sector');
    await idle();
    await dropCheck(
      'analytics-in',
      () => G(() => window.__galaxy.openAnalytics()),
      ['Escape', 'Enter'],
      async () => (await G(() => window.__galaxy.place())) === 'analytics',
    );
    await dropCheck(
      'analytics-out',
      () => page.keyboard.press('Escape'),
      ['Escape'],
      async () => (await G(() => window.__galaxy.place())) === 'map',
    );
    await page.click('button[title="Analytics"]');
    await frames('analytics-in', [200, 400, 650, 900]);
    await idle();
    await page.waitForTimeout(300);
    await shot('analytics');
    await page.keyboard.press('Escape');
    await frames('analytics-out', [200, 500]);
    await idle();
  }

  // ---------- Free Flight ----------
  if (want('free-flight')) {
    console.log(tag, 'free-flight');
    await go('mid-sector');
    await idle();
    // The black hole is the galaxy's centre, at galaxy zoom only: Esc out, then click it.
    const toHole = async () => {
      if ((await state()).zoom !== 'galaxy') {
        await page.keyboard.press('Escape');
        await idle();
      }
      const hs = (await state()).holeScreen;
      await page.mouse.click(hs.x, hs.y);
    };
    await page.keyboard.press('Escape');
    await idle();
    await dropCheck(
      'free-flight-in',
      toHole,
      ['Escape', 'Enter'],
      async () => (await G(() => window.__galaxy.place())) === 'free-flight',
    );
    await dropCheck(
      'free-flight-out',
      () => G(() => window.__galaxy.closePlace()),
      ['Escape', 'Enter'],
      async () => (await G(() => window.__galaxy.place())) === 'map',
    );
    await toHole();
    await frames('free-flight-in', [200, 500, 800, 1050, 1300]);
    await idle();
    await page.waitForTimeout(200);
    await shot('free-flight');
    await G(() => window.__galaxy.launchFreeFlight());
    await frames('free-flight-launch', [150, 400]);
    await idle();
    await shot('free-flight-run');
    await G(() => window.__galaxy.autoType({ wpm: 900, miss: 0.02 }));
    await frames('free-flight-run-out', [150, 500, 900, 1300]);
    await idle();
    await page.waitForTimeout(300);
    await shot('free-flight-debrief');
    await page.keyboard.press('Escape');
    await idle();
    await toHole();
    await idle();
    await page.keyboard.press('Escape');
    await frames('free-flight-out', [150, 450, 800]);
    await idle();
  }

  await keepStats();
  const stats = allStats;
  report.sizes[tag] = { stats, runFrames, checks };
  await ctx.close();
}
await browser.close();
writeFileSync(
  join(out, `journey-${gpu ? 'gpu' : 'headless'}.json`),
  JSON.stringify(report, null, 1),
);

// A table per size: each named transition, worst-case over its plays.
console.log(
  `\nrenderer: ${report.renderer} (${gpu ? 'headed Chromium, ANGLE Metal' : 'headless'})`,
);
for (const [tag, r] of Object.entries(report.sizes)) {
  console.log(`\n${tag}`);
  const by = {};
  for (const s of r.stats) (by[s.name] ??= []).push(s);
  for (const [name, list] of Object.entries(by)) {
    const p95 = Math.max(...list.map((x) => x.p95Ms));
    const worst = Math.max(...list.map((x) => x.worstMs));
    const avg = list.reduce((a, x) => a + x.avgMs, 0) / list.length;
    const work = Math.max(...list.map((x) => x.p95WorkMs));
    console.log(
      `  ${name.padEnd(24)} x${list.length} ${String(list[0].durationMs).padStart(5)}ms  avg ${avg.toFixed(1)}  p95 ${p95.toFixed(1)}  worst ${worst.toFixed(1)}  work p95 ${work.toFixed(1)}`,
    );
  }
  for (const f of r.runFrames)
    console.log(
      `  ${f.what.padEnd(34)} avg ${f.avgMs} p95 ${f.p95Ms} worst ${f.worstMs} work p95 ${f.p95WorkMs}`,
    );
  const failed = r.checks.filter((c) => !c.ok);
  console.log(
    `  key-drop checks: ${r.checks.length - failed.length}/${r.checks.length} OK`,
  );
  for (const c of failed) console.log('   FAIL', JSON.stringify(c));
}
