// PROTOTYPE recorder for the #193 walkthrough videos.
// Usage: node record.mjs <A|B|C> <out dir> [port]
// Steps the prototype through the story with a voice clip per line and a
// yellow spotlight on what is being talked about; writes marks.json.
import { chromium } from '/Users/karim/Documents/repos/astro-type/node_modules/@playwright/test/index.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { VIDEOS } from './script.mjs';
import { MOMENTS } from './moments.mjs';

const [id, OUT, PORT = '3193'] = process.argv.slice(2);
const V = VIDEOS.find((v) => v.id === id);

const lines = [V.intro, ...V.steps.map((s) => s[2]), V.outro].map((text) => ({
  text,
}));
rmSync(`${OUT}/clips`, { recursive: true, force: true });
mkdirSync(`${OUT}/clips`, { recursive: true });
for (const [i, l] of lines.entries()) {
  const aiff = `${OUT}/clips/${i}.aiff`;
  execFileSync('say', ['-v', 'Samantha', '-r', '178', '-o', aiff, l.text]);
  execFileSync('afconvert', [
    '-f',
    'WAVE',
    '-d',
    'LEI16@22050',
    '-c',
    '1',
    aiff,
    `${OUT}/clips/${i}.wav`,
  ]);
  l.seconds = Number(
    /estimated duration: ([\d.]+)/.exec(
      execFileSync('afinfo', [aiff]).toString(),
    )[1],
  );
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: `${OUT}/video`, size: { width: 1280, height: 800 } },
});
const page = await context.newPage();
const t0 = Date.now();
const now = () => (Date.now() - t0) / 1000;
const wait = (ms) => page.waitForTimeout(ms);
await page.goto(
  `http://localhost:${PORT}/?navigator=${id}&moment=stay&surface=home`,
);
await wait(1200);
await page.addStyleTag({
  content: `
  [data-vo="switcher"] { display: none !important; }
  #vo-card { position: fixed; inset: 0; z-index: 9990; background: rgba(2,6,23,0.96); display: flex; align-items: center; justify-content: center; opacity: 0; transition: opacity .35s; pointer-events: none; }
  #vo-card .box { width: 900px; font-family: Inter, system-ui, sans-serif; color: #e2e8f0; }
  #vo-card .eyebrow { font: 600 13px/1 'JetBrains Mono', ui-monospace, monospace; letter-spacing: .12em; text-transform: uppercase; color: #22d3ee; }
  #vo-card h1 { font: 700 40px/1.2 Inter, sans-serif; margin: 12px 0 16px; color: #f8fafc; }
  #vo-card p { font: 500 21px/1.5 Inter, sans-serif; color: #cbd5e1; }
  #vo-hl { position: fixed; z-index: 9980; border: 3px solid #facc15; border-radius: 14px; box-shadow: 0 0 0 9999px rgba(2,6,23,0.35), 0 0 24px rgba(250,204,21,.6); pointer-events: none; opacity: 0; transition: all .35s ease; }
  #vo-cap { position: fixed; z-index: 9995; left: 50%; bottom: 12px; transform: translateX(-50%); width: 960px; background: rgba(2,6,23,0.94); color: #f1f5f9; border: 1px solid #facc15; border-radius: 10px; padding: 10px 16px; font: 500 16px/1.45 Inter, system-ui, sans-serif; text-align: center; opacity: 0; transition: opacity .3s; }
  #vo-tag { position: fixed; z-index: 9995; left: 16px; top: 72px; background: #facc15; color: #111827; font: 700 12px/1.35 'JetBrains Mono', ui-monospace, monospace; padding: 7px 10px; border-radius: 8px; opacity: 0; transition: opacity .3s; white-space: pre-line; }
`,
});
await page.evaluate(() => {
  for (const id of ['vo-card', 'vo-hl', 'vo-cap', 'vo-tag']) {
    const d = document.createElement('div');
    d.id = id;
    document.body.appendChild(d);
  }
});

const esc = (s) =>
  s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const card = (html) =>
  page.evaluate((h) => {
    const c = document.getElementById('vo-card');
    if (h) c.innerHTML = `<div class="box">${h}</div>`;
    c.style.opacity = h ? '1' : '0';
  }, html);
const caption = (t) =>
  page.evaluate((t) => {
    const c = document.getElementById('vo-cap');
    c.textContent = t;
    c.style.opacity = t ? '1' : '0';
  }, t);
const tag = (t) =>
  page.evaluate((t) => {
    const c = document.getElementById('vo-tag');
    c.textContent = t;
    c.style.opacity = t ? '1' : '0';
  }, t);
const spot = (sel) =>
  page.evaluate((sel) => {
    const h = document.getElementById('vo-hl');
    const el = sel && document.querySelector(`[data-vo="${sel}"]`);
    if (!el) {
      h.style.opacity = '0';
      return false;
    }
    const r = el.getBoundingClientRect();
    Object.assign(h.style, {
      left: `${r.left - 7}px`,
      top: `${r.top - 7}px`,
      width: `${r.width + 14}px`,
      height: `${r.height + 14}px`,
      opacity: '1',
    });
    return true;
  }, sel);
const show = (moment, surface) =>
  page.evaluate(
    ([m, s]) => {
      const url = new URL(window.location.href);
      url.searchParams.set('moment', m);
      url.searchParams.set('surface', s);
      window.history.replaceState(null, '', url);
      window.dispatchEvent(new Event('prototype-params'));
    },
    [moment, surface],
  );

const marks = [];
const chapters = [];
async function say(i, spots = []) {
  marks.push({ i, t: now() });
  const ms = lines[i].seconds * 1000 + 500;
  if (!spots.length) return wait(ms);
  const each = ms / spots.length;
  for (const s of spots) {
    const ok = await spot(s);
    if (!ok) console.warn('no spotlight for', s);
    await wait(each);
  }
  await spot(null);
}

await card(
  `<div class="eyebrow">What the player sees of a suggestion · prototype</div><h1>${esc(id)} · ${esc(V.name)}</h1><p>${esc(V.intro)}</p>`,
);
chapters.push({ label: 'Intro', t: now() });
await wait(500);
await say(0);
await card('');
await wait(400);

for (const [k, [moment, surface, text, spots]] of V.steps.entries()) {
  const m = MOMENTS.find((x) => x.id === moment);
  await show(moment, surface);
  chapters.push({
    label: `${m.chapter} · ${surface}`,
    moment,
    surface,
    t: now(),
  });
  await tag(
    `${id} · ${V.name}\n${m.day} · ${m.chapter}\non ${surface === 'home' ? 'Academy Home' : surface === 'map' ? 'the Galaxy Map' : 'the Debrief'}`,
  );
  await wait(700);
  if ((id === 'C' || id === 'D') && surface !== 'map')
    await page.waitForFunction(
      () => {
        const c = document.querySelector('[data-vo="comms"]');
        return !c || c.dataset.done === 'yes';
      },
      null,
      { timeout: 15000 },
    );
  await caption(text);
  await say(k + 1, spots);
  await caption('');
  await wait(250);
}
await tag('');
await card(
  `<div class="eyebrow">${esc(id)} · ${esc(V.name)}</div><h1>In short</h1><p>${esc(V.outro)}</p>`,
);
chapters.push({ label: 'In short', t: now() });
await say(lines.length - 1);
await wait(600);
const video = page.video();
await context.close();
await browser.close();
const path = await video.path();
writeFileSync(
  `${OUT}/marks.json`,
  JSON.stringify(
    { id, path, total: now(), marks, ff: [], chapters, lines },
    null,
    1,
  ),
);
console.log(id, 'recorded', now().toFixed(1), 's');
