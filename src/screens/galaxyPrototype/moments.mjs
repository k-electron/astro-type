// PROTOTYPE (#199): frames through the big moments, and the key-drop check.
//   node src/screens/galaxyPrototype/moments.mjs [--gpu] [--size=1280x800]
import { mkdirSync } from 'node:fs';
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
const [w, h] = (args.size ?? '1280x800').split('x').map(Number);
const gpu = Boolean(args.gpu);
const browser = await chromium.launch({
  headless: !gpu,
  args: gpu
    ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : [],
});
const page = await browser.newPage({ viewport: { width: w, height: h } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
const base = 'http://localhost:3199/';
const tag = `${w}x${h}`;

async function timeline(name, times, prefix, before) {
  await page.goto(`${base}?galaxy=${name}`);
  await page.waitForFunction(() => window.__galaxy?.state().busy);
  if (before) await before();
  const t0 = Date.now();
  for (const t of times) {
    const wait = t - (Date.now() - t0);
    if (wait > 0) await page.waitForTimeout(wait);
    const s = await page.evaluate(() => window.__galaxy.state());
    await page.screenshot({
      path: join(out, `${prefix}-${tag}-${String(t).padStart(4, '0')}.png`),
    });
    console.log(
      prefix,
      t,
      s.transitions.join('>'),
      'zoomMix',
      s.zoomMix.toFixed(2),
    );
  }
}

// The opening and the sector flight.
await timeline(
  'sector-opens',
  [300, 1000, 1600, 2600, 3300, 4100, 4500, 4850, 5200, 5600, 6400],
  'm-sector-opens',
);

// Key drop: press keys during the opening; none may act.
await page.goto(`${base}?galaxy=detour-moon`);
await page.waitForFunction(() => window.__galaxy?.state().busy);
await page.waitForTimeout(300);
for (const k of ['Enter', 'Escape', 'ArrowRight', 'Enter'])
  await page.keyboard.press(k);
await page.evaluate(() => window.__galaxy.idle());
const afterDrop = await page.evaluate(() => window.__galaxy.state());
console.log(
  'dropped',
  afterDrop.droppedKeys,
  'zoom',
  afterDrop.zoom,
  'waypoint',
  afterDrop.waypoint,
  'copilot',
  afterDrop.copilot,
);

// Glide mid-frame and moon close-up.
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(gpu ? 300 : 350);
await page.screenshot({ path: join(out, `m-glide-mid-${tag}.png`) });
await page.evaluate(() => window.__galaxy.idle());
await page.keyboard.press('ArrowLeft');
await page.evaluate(() => window.__galaxy.idle());
// Not now: the bubble changes line.
await page.evaluate(() => window.__galaxy.pressChip(1));
await page.evaluate(() => window.__galaxy.idle());
await page.waitForTimeout(400);
await page.screenshot({ path: join(out, `m-not-now-${tag}.png`) });
// Enter presses the first chip: fly W and O (already there): the launch stub.
await page.keyboard.press('Enter');
await page.waitForTimeout(250);
await page.screenshot({ path: join(out, `m-launch-stub-${tag}.png`) });
await page.evaluate(() => window.__galaxy.idle());
// Black hole click.
await page.mouse.click(w - 58, h - 58);
await page.waitForTimeout(200);
await page.screenshot({ path: join(out, `m-black-hole-${tag}.png`) });
await page.evaluate(() => window.__galaxy.idle());
// Galaxy: select the next system with the arrow, then fly in by click.
await page.keyboard.press('Escape');
await page.evaluate(() => window.__galaxy.idle());
await page.keyboard.press('ArrowRight');
await page.evaluate(() => window.__galaxy.idle());
await page.waitForTimeout(300);
await page.screenshot({ path: join(out, `m-galaxy-select-${tag}.png`) });
// Scroll in on the selected system, drag to pan, scroll back out.
await page.mouse.move(w / 2, h / 2);
await page.mouse.wheel(0, -120);
await page.waitForTimeout(100);
const afterWheel = await page.evaluate(() => window.__galaxy.state());
await page.evaluate(() => window.__galaxy.idle());
const before = await page.evaluate(() => window.__galaxy.state().camera);
await page.mouse.move(w / 2, h / 2);
await page.mouse.down();
await page.mouse.move(w / 2 - 120, h / 2 - 60, { steps: 6 });
await page.mouse.up();
const after = await page.evaluate(() => window.__galaxy.state().camera);
await page.screenshot({ path: join(out, `m-dragged-${tag}.png`) });
console.log(
  'wheel->',
  afterWheel.transitions.join('>'),
  'drag moved camera by',
  Math.round(after.x - before.x),
  Math.round(after.y - before.y),
);
await page.mouse.wheel(0, 120);
await page.waitForTimeout(100);
console.log(
  'wheel out->',
  (await page.evaluate(() => window.__galaxy.state())).transitions.join('>'),
);
await page.evaluate(() => window.__galaxy.idle());
console.log('final', await page.evaluate(() => window.__galaxy.state()));
await browser.close();
