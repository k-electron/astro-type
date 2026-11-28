/**
 * PROTOTYPE (#193): one beginner's days 7–10 on the Phase 3 Path, as the
 * moments the Navigator speaks up. Made-up numbers, beginner-shaped (about
 * 12–14 WPM, 88–96% accuracy). Throwaway: branch prototype/navigator-suggestions.
 */

export type Surface = 'home' | 'debrief' | 'map';

export interface WaypointDot {
  n: number;
  name: string;
  stars: number;
  flights: number;
  review?: boolean;
  open: boolean;
}

/** What the Run just flown was, for the Debrief. */
export interface RunCard {
  waypoint: string;
  /** "R and U · Stage 7" or "Detour · E · Run 1 of up to 5". */
  stageLabel: string;
  kind: 'ladder' | 'drill' | 'words';
  /** null on a Detour Run: it earns no Stars. */
  stars: number | null;
  newStars?: number;
  wpm: number;
  accuracy: number;
  credits: number;
  workOn: string;
  text: string;
  detour?: {
    target: string;
    run: number;
    of: number;
    /** The Target's accuracy on each Detour Run so far (null for the drill, which doesn't count). */
    tests: (number | null)[];
    bar: number;
    start: number;
  };
}

export type SuggestionKind =
  | 'waypoint-again'
  | 'detour-offer'
  | 'detour-next'
  | 'detour-passed'
  | 'detour-capped'
  | 'next-waypoint'
  | 'ease-off'
  | 'stop-today'
  | 'fixed'
  | 'fewest-stars';

export interface Suggestion {
  kind: SuggestionKind;
  /** The main button: what to fly. */
  go: string;
  /** Under the button, or the plan step's line. */
  goSub: string;
  /** The plain reason, one line. */
  why: string;
  /** The numbers behind it, when a key is the reason. */
  bars?: { label: string; value: number; tone: 'bad' | 'ok' | 'good' }[];
  /** A before and after, for a passed or capped Detour, or a fixed check. */
  beforeAfter?: { label: string; before: string; after: string };
  /** Credits the moment pays on top of the Run. */
  bonus?: number;
  /** What declining is, said plainly. */
  decline?: string;
  /** A banner moment that isn't the next step (fixed, passed, capped). */
  moment?: { title: string; line: string; tone: 'win' | 'calm' };
  /** Which Waypoint the suggestion points at, for the map. */
  at: number;
  /** A Detour hanging off a Waypoint, for the map. */
  detourAt?: { n: number; target: string; run?: number; of: number };
}

/** Variant B: the next few flights. The first is the suggestion; the rest are a forecast. */
export interface PlanStep {
  title: string;
  line: string;
  detour?: boolean;
  isNew?: boolean;
  done?: boolean;
}

export interface Moment {
  id: string;
  chapter: string;
  day: string;
  primary: Surface;
  surfaces: Surface[];
  run?: RunCard;
  suggestion: Suggestion;
  plan: PlanStep[];
  /** Variant C: what the Navigator says, as a crew voice. */
  nav: string;
  /** Variant C: the reply buttons. */
  navYes: string;
  navNo?: string;
  sector: { name: string; have: number; need: number; next: string };
  path: WaypointDot[];
  today: { runs: number; detours: number };
}

const S2 = (
  stars: number[],
  flights: number[],
  openTo: number,
): WaypointDot[] =>
  [
    { n: 9, name: 'R and U' },
    { n: 10, name: 'T and Y' },
    { n: 11, name: 'W and O' },
    { n: 12, name: 'Q and P' },
    { n: 13, name: 'Top row', review: true },
  ].map((w, i) => ({
    ...w,
    stars: stars[i] ?? 0,
    flights: flights[i] ?? 0,
    open: w.n <= openTo,
  }));

const SECTOR = (have: number) => ({
  name: 'Top row',
  have,
  need: 10,
  next: 'Bottom row',
});

export const MOMENTS: Moment[] = [
  {
    id: 'stay',
    chapter: 'Stay a little longer',
    day: 'Day 7, first flight',
    primary: 'home',
    surfaces: ['home', 'map'],
    suggestion: {
      kind: 'waypoint-again',
      go: 'R and U',
      goSub: '1 of 3 Stars · flown 2 times',
      why: 'One more Star here first, so R and U settle before the next reach. Stay until 2 Stars or 5 flights.',
      decline: 'T and Y is already open if you want it.',
      at: 9,
    },
    plan: [
      {
        title: 'R and U',
        line: 'For a second Star (2 or 5 flights, whichever comes first)',
      },
      { title: 'T and Y', line: 'Next pair: the longest index reaches yet' },
      { title: 'W and O', line: 'Ring fingers reach up' },
    ],
    nav: 'Morning, pilot. R and U again today: one more Star there and those reaches will have settled. T and Y is open if you want to push on.',
    navYes: 'Fly R and U',
    navNo: 'Show me the map',
    sector: SECTOR(4),
    path: S2([1], [2], 10),
    today: { runs: 0, detours: 0 },
  },
  {
    id: 'detour-offer',
    chapter: 'A Detour is offered',
    day: 'Day 7, Run 3',
    primary: 'debrief',
    surfaces: ['debrief', 'home', 'map'],
    run: {
      waypoint: 'R and U',
      stageLabel: 'R and U · Stage 7',
      kind: 'ladder',
      stars: 1,
      wpm: 12,
      accuracy: 91,
      credits: 162,
      workOn: 'Work on E: missed 12 times, mostly typed as R.',
      text: 'frf juj ru ur fur rude our sure rue due user ride ruse dure',
    },
    suggestion: {
      kind: 'detour-offer',
      go: 'Detour: E',
      goSub: '3 to 5 short Runs, about 10 minutes · bonus Credits when E holds',
      why: 'E stands out: missed 12 times in 100, your other keys about 4.',
      bars: [
        { label: 'E', value: 12, tone: 'bad' },
        { label: 'Your keys', value: 4, tone: 'ok' },
      ],
      decline: 'Not now: R and U again instead.',
      at: 9,
      detourAt: { n: 9, target: 'E', of: 5 },
    },
    plan: [
      {
        title: 'Detour: E',
        line: 'E missed 12 in 100, your keys about 4',
        detour: true,
        isNew: true,
      },
      {
        title: 'R and U',
        line: 'Back with a Stage full of E, for the second Star',
      },
      { title: 'T and Y', line: 'Next pair, once R and U has 2 Stars' },
    ],
    nav: 'Your E is slipping: 12 misses in 100, against about 4 on your other keys, and mostly as R. Want a quick Detour to tighten it up? Three to five short Runs, and a bonus if it sticks.',
    navYes: 'Take the Detour',
    navNo: 'Not now',
    sector: SECTOR(4),
    path: S2([1], [3], 10),
    today: { runs: 3, detours: 0 },
  },
  {
    id: 'detour-run',
    chapter: 'Inside a Detour',
    day: 'Day 7, Detour Run 1',
    primary: 'debrief',
    surfaces: ['debrief', 'home', 'map'],
    run: {
      waypoint: 'R and U',
      stageLabel: 'Detour · E · Run 1 of up to 5',
      kind: 'drill',
      stars: null,
      wpm: 13,
      accuracy: 96,
      credits: 148,
      workOn: 'E: 47 of 49 right first time.',
      text: 'ded ede ded eed dee ede ded ere ede red ded ere',
      detour: { target: 'E', run: 1, of: 5, tests: [null], bar: 95, start: 88 },
    },
    suggestion: {
      kind: 'detour-next',
      go: 'Detour Run 2: E in words',
      goSub: 'Run 2 of up to 5',
      why: 'A drill makes any key look good, so the test is in words: E right 95 in 100 on 2 words Runs in a row.',
      decline: 'Leave the Detour: no penalty, it can come back later.',
      at: 9,
      detourAt: { n: 9, target: 'E', run: 1, of: 5 },
    },
    plan: [
      {
        title: 'Detour Run 2: E in words',
        line: 'The test starts here: 95 in 100, twice in a row',
        detour: true,
      },
      {
        title: 'Detour Run 3',
        line: 'If Run 2 passes, this one can finish it',
        detour: true,
      },
      { title: 'R and U', line: 'Back with a Stage full of E' },
    ],
    nav: "Good drill. Drills make every key look easy, though, so now let's see E inside real words. Hit 95 in 100 on two words Runs in a row and we're done.",
    navYes: 'Fly Run 2',
    navNo: 'Leave the Detour',
    sector: SECTOR(4),
    path: S2([1], [3], 10),
    today: { runs: 4, detours: 1 },
  },
  {
    id: 'detour-passed',
    chapter: 'A Detour passes',
    day: 'Day 7, Detour Run 3',
    primary: 'debrief',
    surfaces: ['debrief', 'home', 'map'],
    run: {
      waypoint: 'R and U',
      stageLabel: 'Detour · E · Run 3 of up to 5',
      kind: 'words',
      stars: null,
      wpm: 13,
      accuracy: 95,
      credits: 171,
      workOn: 'E: 56 of 58 right first time.',
      text: 'keel fee idle sire ease desk free here reef seed jeer deer side fed',
      detour: {
        target: 'E',
        run: 3,
        of: 5,
        tests: [null, 95, 96],
        bar: 95,
        start: 88,
      },
    },
    suggestion: {
      kind: 'detour-passed',
      go: 'Back to R and U',
      goSub: 'A Stage full of E words, for that second Star',
      why: "The first Run back checks E against R and U's own bars.",
      beforeAfter: { label: 'E right first time', before: '88%', after: '96%' },
      bonus: 150,
      moment: {
        title: 'Detour passed',
        line: 'E: 88% → 96%, twice in a row.',
        tone: 'win',
      },
      at: 9,
    },
    plan: [
      {
        title: 'R and U',
        line: 'A Stage full of E words, for the second Star',
        isNew: true,
      },
      { title: 'T and Y', line: 'Next pair, once R and U has 2 Stars' },
      { title: 'W and O', line: 'Ring fingers reach up' },
    ],
    nav: "That's it, E is back: 88 in 100 when we started, 96 now, twice in a row. Here's 150 Credits. Let's take it back to R and U; I picked a Stage with plenty of E.",
    navYes: 'Back to R and U',
    sector: SECTOR(4),
    path: S2([1], [3], 10),
    today: { runs: 6, detours: 1 },
  },
  {
    id: 'next-waypoint',
    chapter: 'On to the next Waypoint',
    day: 'Day 7, Run 7',
    primary: 'debrief',
    surfaces: ['debrief', 'home', 'map'],
    run: {
      waypoint: 'R and U',
      stageLabel: 'R and U · Stage 12',
      kind: 'ladder',
      stars: 2,
      newStars: 1,
      wpm: 14,
      accuracy: 96,
      credits: 196,
      workOn: 'Clean Run. Your slowest key was U.',
      text: 'juj frf ur ru rule fuse seer rude sure eerie lure user here fuel',
    },
    suggestion: {
      kind: 'next-waypoint',
      go: 'Next: T and Y',
      goSub: 'The longest index reaches yet',
      why: 'R and U has 2 Stars. A third is there any time you like.',
      at: 10,
    },
    plan: [
      {
        title: 'T and Y',
        line: 'Next pair: the longest index reaches yet',
        isNew: true,
      },
      { title: 'W and O', line: 'Ring fingers reach up' },
      { title: 'Q and P', line: 'Little fingers reach up' },
    ],
    nav: 'Two Stars on R and U. Nice flying. T and Y next: the longest reach so far, so stretch the finger, not the hand.',
    navYes: 'Fly T and Y',
    navNo: 'Replay R and U',
    sector: SECTOR(5),
    path: S2([2], [4], 10),
    today: { runs: 7, detours: 1 },
  },
  {
    id: 'ease-off',
    chapter: 'Easing off',
    day: 'Day 7, Run 10',
    primary: 'debrief',
    surfaces: ['debrief', 'home', 'map'],
    run: {
      waypoint: 'T and Y',
      stageLabel: 'T and Y · Stage 3',
      kind: 'ladder',
      stars: 0,
      wpm: 11,
      accuracy: 87,
      credits: 109,
      workOn: 'Misses spread over many keys: no one key stands out.',
      text: 'ftf jyj ty yt try yet tidy duty yeti they stay tray jetty tyre',
    },
    suggestion: {
      kind: 'ease-off',
      go: 'One Run of R and U',
      goSub: 'Then back to T and Y',
      why: 'Three T and Y Runs without a Star, and no one key to blame. Accuracy first: slow down a little.',
      decline: 'Or keep at T and Y.',
      at: 9,
    },
    plan: [
      {
        title: 'R and U',
        line: 'One easy Run: accuracy first, slow down a little',
        isNew: true,
      },
      { title: 'T and Y', line: 'Back for the first Star' },
      { title: 'W and O', line: 'Ring fingers reach up' },
    ],
    nav: "Tough stretch. Three tries at T and Y and nothing's clicking yet, and it's not any one key. Let's do one easy lap of R and U, a little slower. Accuracy first. Then we come back.",
    navYes: 'One lap of R and U',
    navNo: 'Stay on T and Y',
    sector: SECTOR(5),
    path: S2([2], [4, 3], 10),
    today: { runs: 10, detours: 1 },
  },
  {
    id: 'stop-today',
    chapter: 'Come back tomorrow',
    day: 'Day 7, Run 13',
    primary: 'debrief',
    surfaces: ['debrief', 'home'],
    run: {
      waypoint: 'T and Y',
      stageLabel: 'T and Y · Stage 5',
      kind: 'ladder',
      stars: 0,
      wpm: 11,
      accuracy: 88,
      credits: 112,
      workOn: 'Misses spread over many keys: no one key stands out.',
      text: 'jyj ftf yt ty trey tidy stay yeti duty jetty they tray fifty',
    },
    suggestion: {
      kind: 'stop-today',
      go: 'Done for today',
      goSub: '13 Runs today',
      why: 'New reaches settle overnight. T and Y will feel easier tomorrow.',
      decline: 'Everything stays open if you want to keep flying.',
      at: 10,
    },
    plan: [
      {
        title: 'Done for today',
        line: 'New reaches settle overnight',
        isNew: true,
      },
      { title: 'Tomorrow: T and Y', line: 'Fresh fingers, first Star' },
    ],
    nav: "Let's call it a day. New reaches settle while you sleep; T and Y will feel easier tomorrow. Everything stays open if you want to keep going.",
    navYes: 'Done for today',
    navNo: 'Keep flying',
    sector: SECTOR(5),
    path: S2([2], [4, 6], 10),
    today: { runs: 13, detours: 1 },
  },
  {
    id: 'fixed',
    chapter: '"E is holding up"',
    day: 'Day 8, Run 2',
    primary: 'debrief',
    surfaces: ['debrief', 'home'],
    run: {
      waypoint: 'T and Y',
      stageLabel: 'T and Y · Stage 8',
      kind: 'ladder',
      stars: 1,
      newStars: 1,
      wpm: 13,
      accuracy: 92,
      credits: 158,
      workOn: 'Work on Y: missed 5 times, mostly typed as T.',
      text: 'ftf jyj yet try they eyed tidy ready yeti seedy dirty fiery',
    },
    suggestion: {
      kind: 'fixed',
      go: 'T and Y again',
      goSub: '1 of 3 Stars · flown 8 times',
      why: 'One more Star here, or 5 flights, then W and O.',
      beforeAfter: {
        label: 'E right first time',
        before: '88% on day 7',
        after: '97% today',
      },
      bonus: 50,
      moment: {
        title: 'E is holding up',
        line: "97% today, in ordinary Runs. Yesterday's Detour stuck.",
        tone: 'win',
      },
      at: 10,
    },
    plan: [
      { title: 'T and Y', line: 'For a second Star' },
      { title: 'W and O', line: 'Ring fingers reach up' },
      { title: 'Q and P', line: 'Little fingers reach up' },
    ],
    nav: "Remember E? 97 in 100 today, in ordinary Runs, not a drill. Yesterday's Detour stuck. That's 50 Credits, and it's in E's Key story now. And T and Y has its first Star.",
    navYes: 'T and Y again',
    navNo: "Open E's Key story",
    sector: SECTOR(6),
    path: S2([2, 1], [4, 8], 11),
    today: { runs: 2, detours: 0 },
  },
  {
    id: 'detour-capped',
    chapter: 'A Detour runs out',
    day: 'Day 9, Detour Run 5',
    primary: 'debrief',
    surfaces: ['debrief', 'home', 'map'],
    run: {
      waypoint: 'W and O',
      stageLabel: 'Detour · O typed as I · Run 5 of up to 5',
      kind: 'words',
      stars: null,
      wpm: 12,
      accuracy: 93,
      credits: 151,
      workOn: 'O typed as I: 3 times.',
      text: 'oil lion idol solo polo iris onion fool silo wool loiter folio',
      detour: {
        target: 'O typed as I',
        run: 5,
        of: 5,
        tests: [null, 6, 4, 3, 3],
        bar: 1,
        start: 7,
      },
    },
    suggestion: {
      kind: 'detour-capped',
      go: 'Back to W and O',
      goSub: 'No harm done: your Stars and Credits are all kept',
      why: "Five Runs is the most a Detour takes. It's better (7 → 3) but not there yet; it can come back another day.",
      beforeAfter: { label: 'O typed as I, per Run', before: '7', after: '3' },
      moment: {
        title: 'Detour over',
        line: 'O as I: 7 → 3 a Run. Better, not there yet.',
        tone: 'calm',
      },
      at: 11,
    },
    plan: [
      { title: 'W and O', line: 'Back where you were', isNew: true },
      { title: 'Q and P', line: 'Little fingers reach up' },
      { title: 'Top row', line: "The Sector's review" },
    ],
    nav: "That's five, so we'll head back. O-for-I went from 7 a Run to 3: better, not there yet. No harm done; we'll have another go another day.",
    navYes: 'Back to W and O',
    sector: SECTOR(7),
    path: S2([2, 2, 1], [4, 9, 4], 12),
    today: { runs: 7, detours: 1 },
  },
  {
    id: 'fewest-stars',
    chapter: 'One Star short',
    day: 'Day 10, Run 5',
    primary: 'map',
    surfaces: ['map', 'debrief', 'home'],
    run: {
      waypoint: 'Top row',
      stageLabel: 'Top row · Stage 4',
      kind: 'ladder',
      stars: 2,
      newStars: 1,
      wpm: 13,
      accuracy: 93,
      credits: 166,
      workOn: 'Work on P: missed 4 times, mostly typed as O.',
      text: 'The quiet poet wrote a witty story; a pretty tower of paper.',
    },
    suggestion: {
      kind: 'fewest-stars',
      go: 'Q and P',
      goSub: '1 of 3 Stars · your fewest',
      why: 'Bottom row opens at 10 Stars in this Sector; you have 9. Q and P has the fewest, so a second Star there is closest.',
      decline: 'Any Star in this Sector counts.',
      at: 12,
    },
    plan: [
      {
        title: 'Q and P',
        line: 'Your fewest Stars: one more opens Bottom row',
        isNew: true,
      },
      { title: 'Bottom row: V and M', line: 'A new Sector' },
    ],
    nav: "One Star short of Bottom row: 9 of 10. Q and P has the fewest, so that's your best shot. Any Star in this Sector counts, though.",
    navYes: 'Fly Q and P',
    navNo: 'Show me the map',
    sector: SECTOR(9),
    path: S2([2, 2, 2, 1, 2], [4, 9, 6, 5, 4], 13),
    today: { runs: 5, detours: 0 },
  },
];

// The Sector's Star total is the sum of its Waypoints' Stars.
for (const m of MOMENTS)
  m.sector.have = m.path.reduce((sum, w) => sum + w.stars, 0);
