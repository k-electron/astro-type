// PROTOTYPE (#199): frame times of the second iteration's big moments, measured on their own
// (no recorder running), at 1280x800 and 1920x1080: the galaxy at rest, the fall into the black hole
// and the climb out, the jump drive, and a Run in Overdrive. Real keys and clicks, headed Chromium on ANGLE Metal.
//   node measured.mjs      (needs the dev server on 3199; writes out/measured.json for page.mjs)
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '../../../../node_modules/@playwright/test/index.mjs';

const base = 'http://localhost:3199/';
const browser = await chromium.launch({
  headless: false,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const rows = {};
const open = async (w, h, q) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(`${base}?galaxy=mid-sector${q ?? ''}`);
  await page.waitForFunction(() => window.__galaxy?.place);
  await page.evaluate(() => window.__galaxy.idle());
  await page.waitForTimeout(1500);
  return page;
};
const pick = (r) => ({ frames: r.frames, avg: r.avgMs, p95: r.p95Ms, worst: r.worstMs });
const tpick = (r) => ({ frames: r.frames, avg: r.avgMs, p95: r.p95Ms, worst: r.worstMs });
for (const [w, h] of [[1280, 800], [1920, 1080]]) {
  const tag = `${w}x${h}`;
  const put = (label, v) => ((rows[label] ??= {})[tag] = v);
  let page = await open(w, h);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__galaxy.idle());
  await page.waitForTimeout(2300);
  put('Galaxy at rest (the black hole)', pick(await page.evaluate(() => window.__galaxy.frames())));
  await page.evaluate(() => window.__galaxy.resetTransitionStats());
  const hs = (await page.evaluate(() => window.__galaxy.state())).holeScreen;
  await page.mouse.click(hs.x, hs.y);
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__galaxy.idle());
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__galaxy.idle());
  await page.waitForTimeout(300);
  const ts = await page.evaluate(() => window.__galaxy.transitionStats());
  const by = (n) => ts.find((t) => t.name === n);
  put('Fall into the black hole', tpick(by('black-hole-fall')));
  put('Free Flight in (the fall and the screen)', tpick(by('free-flight-in')));
  put('Climb back out', tpick(by('black-hole-rise')));
  await page.close();
  page = await open(w, h);
  await page.evaluate(() => window.__galaxy.resetTransitionStats());
  await page.evaluate(() => window.__galaxy.jump());
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__galaxy.idle());
  put('The jump drive (2.5 s)', tpick((await page.evaluate(() => window.__galaxy.transitionStats())).find((t) => t.name === 'jump-drive')));
  await page.close();
  page = await open(w, h);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__galaxy.idle());
  await page.waitForTimeout(500);
  const g = await page.evaluate(() => window.__galaxy.game());
  let i = g.typed;
  for (let k = 0; k < 60; k++, i++) {
    await page.keyboard.press(g.text[i] === ' ' ? 'Space' : g.text[i]);
    await page.waitForTimeout(110);
  }
  put('A Run in Overdrive (warp streaks, both canvases)', pick(await page.evaluate(() => window.__galaxy.frames())));
  await page.close();
}
await browser.close();
mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
writeFileSync(new URL('./out/measured.json', import.meta.url), JSON.stringify(rows, null, 1));
console.log(JSON.stringify(rows, null, 1));
