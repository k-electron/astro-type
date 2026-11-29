// PROTOTYPE (#199): writes out/index.html from page.template.html, the five
// recordings (marks.json, stats.json, the MP4s) and the frame stats they took.
//   node page.mjs      (after ./one.sh for every video)
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { VIDEOS } from './script.mjs';

const BLURB = {
  map: 'The opening flight into the Home row system, the Co-pilot and the Waypoint card, arrows, Esc out to the galaxy and back in, the slim strip and the black hole.',
  run: 'Enter on the Co-pilot chip, the flight into the Waypoint as the Action Deck forms, a beginner typing a Run, the Debrief sliding over the map, and the next Run straight from it.',
  detours: 'The moon and its Run marks, the big-moment bubble with two bars and two chips, a Detour Run Debrief, and the passed Detour with its bonus Credits.',
  gates: 'One Star short of a gate, the flight across the galaxy when a Sector opens, and the speed Sector chain of 2 Stars.',
  places: 'The Hangar, Analytics and Free Flight, each with its own way in and out, and what happens to keys pressed during a transition.',
};

// Chapters: a label and the start of the voice line it begins at.
const CHAPTERS = {
  map: [['Intro', 'This is the Galaxy Map'], ['The Co-pilot and the card', 'That took about'], ['Arrow keys', 'The arrow keys'], ['Esc out to the galaxy', 'Escape pulls'], ['Scroll and Space in', 'Scrolling the mouse'], ['A week in: the strip', 'Now a player a week'], ['The black hole', 'And in the corner']],
  run: [['Intro', 'A Run, from'], ['Enter: the flight in', 'Enter presses'], ['A beginner types', 'The beginner types'], ['Run to Debrief', 'Nearly done'], ['The Debrief', 'This is the Debrief'], ['Next Run from the chip', 'The Co-pilot is at the side'], ['Pause and leave', 'Escape pauses']],
  detours: [['Intro', 'A Detour is extra'], ['The moon', 'A live Detour'], ['The big moment', 'This is a big moment'], ['A Detour Run Debrief', 'Now the Debrief of a Detour'], ['A passed Detour', 'Now the fourth Run'], ['The moon leaves, "fixed"', 'When I close']],
  gates: [['Intro', 'A new Sector opens'], ['One Star short', 'The Jump drive says'], ['A Sector opens', 'Now the moment'], ['The speed Sector', 'The last Sector']],
  places: [['Intro', 'Every other place'], ['Hangar', 'First the Hangar'], ['Analytics', 'Analytics rises'], ['Free Flight', 'Free Flight is the black'], ['Keys during a transition', 'Last thing']],
};
const here = (f) => new URL(f, import.meta.url);
const videos = [];
const stats = [];
const notes = [];
for (const v of VIDEOS) {
  const m = JSON.parse(readFileSync(here(`./out/${v.id}/marks.json`), 'utf8'));
  // The chapter times are recording times; the MP4 is shorter where it was fast-forwarded.
  const outT = (t) => {
    let cut = 0;
    for (const s of m.ff) {
      if (t <= s.a) break;
      cut += (Math.min(t, s.b) - s.a) * (1 - 1 / s.k);
    }
    return t - cut;
  };
  const seconds = outT(m.total);
  videos.push({
    id: v.id,
    name: v.name,
    blurb: BLURB[v.id],
    seconds,
    mb: (statSync(here(`./out/${v.id}.mp4`)).size / 1e6).toFixed(1),
    chapters: CHAPTERS[v.id].map(([label, prefix]) => {
      const mk = m.marks.find((x) => x.text.startsWith(prefix));
      if (!mk) throw new Error(`no line for chapter ${label}`);
      return { label, t: Math.max(0, Math.round((outT(mk.t) - 0.6) * 10) / 10) };
    }),
  });
  for (const s of JSON.parse(readFileSync(here(`./out/${v.id}/stats.json`), 'utf8'))) stats.push({ video: v.id, ...s });
  for (const n of JSON.parse(readFileSync(here(`./out/${v.id}/notes.json`), 'utf8'))) notes.push({ video: v.id, ...n });
}

// The table: which transition records make up each row.
const is = (...names) => (s) => names.includes(s.name);
const ROWS = [
  ['Map, at rest', (s) => s.idle],
  ['The opening (about 2 s)', is('opening')],
  ['Zoom between galaxy and star system', is('zoom-in', 'zoom-out')],
  ['Glide between Waypoints', is('glide')],
  ['Waypoint, or Debrief chip, to Run (flight in)', is('run-in')],
  ['Run (typing, both canvases)', is('run-typing')],
  ['Run to Debrief', is('run-out')],
  ['Stars flying into the gauge', is('stars-to-gauge')],
  ['Credits flying into cargo', is('credits-to-cargo')],
  ['Pause Menu (the view dims)', is('pause-in')],
  ['Hangar in (the turn)', is('hangar-in')],
  ['Hangar out', is('hangar-out')],
  ['Analytics in (rising)', is('analytics-in')],
  ['Analytics out', is('analytics-out')],
  ['Free Flight in (the fall)', is('free-flight-in')],
  ['Free Flight out', is('free-flight-out')],
  ['A Sector opens (the flight across)', is('sector-flight')],
];
const FRAMES = [];
for (const [label, pick] of ROWS) {
  const rs = stats.filter(pick);
  if (!rs.length) {
    FRAMES.push({ label, frames: 0, avg: '–', p95: 0, worst: 0, missing: true });
    continue;
  }
  const frames = rs.reduce((a, r) => a + r.frames, 0);
  const avg = rs.reduce((a, r) => a + r.avgMs * r.frames, 0) / Math.max(1, frames);
  FRAMES.push({
    label,
    frames,
    avg: avg.toFixed(1),
    p95: Math.max(...rs.map((r) => r.p95Ms)),
    worst: Math.max(...rs.map((r) => r.worstMs)),
  });
}
const FRAMES_NOTE =
  'Average is weighted by frames. p95 and worst are the highest over every time the move played in the recordings. The recorder was running, so these are a little pessimistic. The few frames over 20 ms are single frames (the opening 32.8 is its second frame in one recording).';

const tpl = readFileSync(here('./page.template.html'), 'utf8');
writeFileSync(
  here('./out/index.html'),
  tpl.replace(
    '/*DATA*/',
    () => `const VIDEOS = ${JSON.stringify(videos)};\nconst FRAMES = ${JSON.stringify(FRAMES)};\nconst FRAMES_NOTE = ${JSON.stringify(FRAMES_NOTE)};`,
  ),
);
writeFileSync(here('./out/frames.json'), JSON.stringify({ FRAMES, names: [...new Set(stats.map((s) => s.name))], notes }, null, 1));
console.log('page written', videos.map((v) => `${v.id}:${v.seconds.toFixed(0)}s ${v.mb}MB`).join(' '));
console.log(FRAMES.map((r) => `${r.label}: ${r.frames} frames avg ${r.avg} p95 ${r.p95} worst ${r.worst}`).join('\n'));
