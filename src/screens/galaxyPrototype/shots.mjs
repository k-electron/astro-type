// PROTOTYPE (#199): screenshots of every scenario, and frame times.
//   node src/screens/galaxyPrototype/shots.mjs [--gpu] [--only=name] [--sizes=1280x800,900x650]
// Needs the dev server: pnpm exec vite --port=3199 --strictPort
// --gpu launches Chromium headed with ANGLE on Metal for real GPU numbers.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../../node_modules/@playwright/test/index.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'shots');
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
const base = 'http://localhost:3199/';

const browser = await chromium.launch({
  headless: !gpu,
  args: gpu
    ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : [],
});
const results = [];
const scenarios = args.only ? String(args.only).split(',') : null;

async function shot(page, name) {
  await page.screenshot({ path: join(out, `${name}.png`) });
}
const idle = (page) => page.evaluate(() => window.__galaxy.idle());

for (const [w, h] of sizes) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: args.dpr ? Number(args.dpr) : 1,
  });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning')
      console.log(`[${m.type()}]`, m.text());
  });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${base}?galaxy=first-open&chrome=1`);
  await page.waitForFunction(() => window.__galaxy);
  const list =
    scenarios ?? (await page.evaluate(() => window.__galaxy.scenarios));
  for (const name of list) {
    const tag = `${name}-${w}x${h}`;
    await page.goto(`${base}?galaxy=${name}${args.fps ? '&fps=1' : ''}`);
    await page.waitForFunction(() => window.__galaxy?.state().busy);
    if (!args.fast) {
      await page.waitForTimeout(700);
      await shot(page, `${tag}-0-opening-mid`);
    }
    await idle(page);
    await page.waitForTimeout(450);
    await shot(page, `${tag}-1-system`);
    if (name === 'sector-opens' && !args.fast) {
      // Already flown by the time idle resolves; nothing more.
    }
    // Zoom out, mid frame, then the galaxy.
    await page.evaluate(() => window.__galaxy.zoomOut());
    if (!args.fast) {
      await page.waitForTimeout(450);
      await shot(page, `${tag}-2-zoomout-mid`);
    }
    await idle(page);
    await page.waitForTimeout(400);
    await shot(page, `${tag}-3-galaxy`);
    // Back in, then glide to the next Waypoint.
    await page.evaluate(() => window.__galaxy.zoomIn());
    await idle(page);
    await page.evaluate(() => window.__galaxy.move(1));
    await idle(page);
    await page.waitForTimeout(350);
    await shot(page, `${tag}-4-glide-next`);
    const stats = await page.evaluate(() => ({
      t: window.__galaxy.transitionStats(),
      f: window.__galaxy.frames(),
      s: window.__galaxy.state(),
    }));
    results.push({
      tag,
      renderer: stats.s.renderer,
      idle: stats.f,
      transitions: stats.t.filter(
        (r) => !r.name.endsWith('-in') && r.name !== 'panel-out',
      ),
    });
  }
  await ctx.close();
}
await browser.close();
writeFileSync(
  join(out, `frames-${gpu ? 'gpu' : 'headless'}.json`),
  JSON.stringify(results, null, 1),
);
for (const r of results) {
  console.log(
    r.tag,
    r.renderer,
    `idle avg ${r.idle.avgMs} p95 ${r.idle.p95Ms} worst ${r.idle.worstMs} work p95 ${r.idle.p95WorkMs}`,
  );
  for (const t of r.transitions)
    console.log(
      '   ',
      t.name.padEnd(20),
      `${t.durationMs}ms`,
      `frames ${t.frames}`,
      `p95 ${t.p95Ms}`,
      `worst ${t.worstMs} @${t.worstAtMs}`,
      `work p95 ${t.p95WorkMs} worst ${t.worstWorkMs}`,
    );
}
