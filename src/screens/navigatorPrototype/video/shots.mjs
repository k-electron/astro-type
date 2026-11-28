// PROTOTYPE (#193): a screenshot of every variant × moment × surface.
// Usage: node shots.mjs <out dir> [port]
import { chromium } from '/Users/karim/Documents/repos/astro-type/node_modules/@playwright/test/index.mjs';
import { mkdirSync } from 'node:fs';
const [OUT, PORT = '3193'] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const { MOMENTS } = await import('./moments.mjs');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
for (const v of ['A', 'B', 'C', 'D']) {
  for (const m of MOMENTS) {
    for (const s of m.surfaces) {
      await page.goto(
        `http://localhost:${PORT}/?navigator=${v}&moment=${m.id}&surface=${s}`,
      );
      await page.waitForTimeout(400);
      if (v === 'C' || v === 'D')
    await page.waitForFunction(
      () => {
        const c = document.querySelector('[data-vo="comms"]');
        return !c || c.dataset.done === 'yes';
      },
      null,
      { timeout: 15000 },
    );
      await page.waitForTimeout(450);
      await page.evaluate(() => {
        const b = document.querySelector('[data-vo="switcher"]');
        if (b) b.style.display = 'none';
      });
      await page.screenshot({
        path: `${OUT}/${v}-${m.id}-${s}.jpg`,
        type: 'jpeg',
        quality: 82,
      });
    }
  }
}
await browser.close();
console.log('done');
