// PROTOTYPE: writes the #193 walkthrough page from the recordings.
// Usage: node page.mjs  (after one.sh A|B|C|D and shots.mjs out/shots)
import { readFileSync, writeFileSync } from 'node:fs';
import { VIDEOS } from './script.mjs';
import { MOMENTS } from './moments.mjs';

const videos = VIDEOS.map((v) => {
  const m = JSON.parse(readFileSync(new URL(`./out/${v.id}/marks.json`, import.meta.url), 'utf8'));
  return { id: v.id, name: v.name, intro: v.intro, outro: v.outro, seconds: Math.round(m.total), chapters: m.chapters.map((c) => ({ ...c, t: Math.max(0, Math.round(c.t * 10) / 10 - 0.3) })) };
});
const tpl = readFileSync(new URL('./page.template.html', import.meta.url), 'utf8');
writeFileSync(new URL('./out/index.html', import.meta.url), tpl.replace('/*DATA*/', () => `const VIDEOS = ${JSON.stringify(videos)};\nconst MOMENTS = ${JSON.stringify(MOMENTS)};`));
console.log('page written', videos.map((v) => `${v.id}:${v.seconds}s`).join(' '));
