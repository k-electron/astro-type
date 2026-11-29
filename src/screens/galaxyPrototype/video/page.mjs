// PROTOTYPE (#199): writes out/index.html from page.template.html, the five
// recordings (marks.json, stats.json, the MP4s) and the frame stats they took.
//   node page.mjs      (after ./one.sh for every video)
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { VIDEOS } from './script.mjs';

const BLURB = {
  map: 'The opening from outside the galaxy onto the rim, the route winding inwards to Open space, the black hole at the centre (Free Flight), arrows from the outside in, and Esc and scroll between the two zooms.',
  run: 'Enter on the Co-pilot chip, a beginner typing a Run, the Debrief, the next Run, and a Run whose stars speed up with the Multiplier, break into warp streaks in Overdrive and wear a Backdrop.',
  detours: 'The moon and its Run marks, the big-moment bubble with two bars and two chips, a Detour Run Debrief, and the passed Detour with its bonus Credits.',
  gates: 'One Star short of a gate, the jump drive (charge, hyperspace zoom, white flash, reveal), and the speed Sector chain of 2 Stars.',
  places: 'The Hangar, Analytics and Free Flight from the black hole at the galaxy centre, each with its own way in and out, and what happens to keys pressed during a transition.',
};

// Chapters: a label and the start of the voice line it begins at.
const CHAPTERS = {
  map: [['Intro', 'This is the Galaxy Map'], ['The Co-pilot and the card', 'That took about'], ['Arrow keys', 'The arrow keys move between Waypoints'], ['Esc out to the galaxy', 'Escape pulls'], ['The route winds inwards', 'The route winds inwards'], ['The black hole at the centre', 'And at the very centre'], ['Arrows walk the route', 'The arrow keys move between systems'], ['Scroll and Space in', 'Scrolling the mouse'], ['A week in: the strip', 'Now a player a week'], ['No corner hole', 'The corner at the bottom right']],
  run: [['Intro', 'A Run, from'], ['Enter: the flight in', 'Enter presses'], ['A beginner types', 'The beginner types'], ['Run to Debrief', 'Nearly done'], ['The Debrief', 'This is the Debrief'], ['Next Run from the chip', 'The Co-pilot is at the side'], ['Stars speed up, Overdrive', 'The Run\'s space speeds up'], ['Backdrops', 'The Hangar sells Backdrops'], ['Pause and leave', 'Escape pauses']],
  detours: [['Intro', 'A Detour is extra'], ['The moon', 'A live Detour'], ['The big moment', 'This is a big moment'], ['A Detour Run Debrief', 'Now the Debrief of a Detour'], ['A passed Detour', 'Now the fourth Run'], ['The moon leaves, "fixed"', 'When I close']],
  gates: [['Intro', 'A new Sector opens'], ['One Star short', 'The Jump drive says'], ['The jump drive', 'Now the gate is reached'], ['The speed Sector', 'The last Sector']],
  places: [['Intro', 'Every other place'], ['Hangar', 'First the Hangar'], ['Analytics', 'Analytics rises'], ['Free Flight from the centre', 'Free Flight is the black'], ['Keys during a transition', 'Last thing']],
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
  ['The jump drive (a Sector opens)', is('sector-flight')],
  ['Run: stars speeding up, Overdrive (both canvases)', is('run-x2', 'run-overdrive')],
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
// The second iteration's big moments, measured on their own with no recorder running (measured.mjs).
if (existsSync(here('./out/measured.json'))) {
  const m = JSON.parse(readFileSync(here('./out/measured.json'), 'utf8'));
  for (const [label, sizes] of Object.entries(m))
    for (const [tag, r] of Object.entries(sizes))
      FRAMES.push({ label: `${label} · ${tag}`, frames: r.frames, avg: r.avg.toFixed(1), p95: r.p95, worst: r.worst });
}
const FRAMES_NOTE =
  'Average is weighted by frames. p95 and worst are the highest over every time the move played in the recordings. The first rows were taken while recording, so they are a little pessimistic; the rows with a window size were measured on their own, without the recorder. The few frames over 20 ms are single frames: the second frame of the opening, one frame of Analytics, and the first frame of the Free Flight screen after the fall (37 ms once at 1280×800).';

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
