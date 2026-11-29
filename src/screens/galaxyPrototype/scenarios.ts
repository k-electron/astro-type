/**
 * PROTOTYPE (#199). Made-up Profiles, one per scenario, as small plain objects.
 * Part 2 adds Debrief scenarios by adding entries here.
 */
import { SECTORS, WAYPOINTS, waypoint } from './path';

export type ChipAction =
  | { kind: 'fly'; n: number }
  | { kind: 'detour'; n: number }
  | { kind: 'say'; line: CopilotLine }
  | { kind: 'jump'; sector: number }
  /** Part 2: close the Debrief, back to the map. */
  | { kind: 'close' };

export interface Chip {
  label: string;
  action: ChipAction;
}

export interface CopilotLine {
  text: string;
  chips: Chip[];
  /** Big moments only: the two short bars of numbers ("E 81%" against "your usual 95%"). */
  bars?: { label: string; value: number; usual: number };
  big?: boolean;
}

/**
 * Part 2: a Debrief scenario. The map opens already at the star system (back
 * from a Run), and the Debrief shows over it. Its Run is a real one: the
 * Waypoint's text played through a headless Game by the made-up beginner
 * typist (tests/shared/beginnerTypist), so its keyboard and strips are real.
 */
export interface DebriefSpec {
  kind: 'waypoint' | 'detour';
  waypoint: number;
  /** The typist's seed and tuning (pace below 1 is faster; miss scales the Misses). */
  seed: number;
  pace: number;
  miss: number;
  /** A Detour's key misses this much more often than the rest. */
  keyMiss?: number;
}

export interface Profile {
  /** Best Stars per Waypoint number. Missing means 0. */
  stars: Record<number, number>;
  credits: number;
  /** The next thing to do: where the opening zoom lands. */
  current: number;
  detour?: { waypoint: number; key: string; runsDone: number; runs: number };
  fixed: { waypoint: number; label: string }[];
  copilot: CopilotLine;
  /** Part 2: open on this Debrief, over the map at the star system. */
  debrief?: DebriefSpec;
  /** A Sector whose gate was just reached: the big flight plays after the opening. */
  sectorOpens?: {
    sector: number;
    /** The Star that reached the gate, shown arriving after the opening. */
    gain: { waypoint: number; from: number; to: number };
    /** What the Co-pilot says once the ship arrives. */
    arrival: CopilotLine;
  };
}

const fly = (n: number): Chip => ({
  label: `Fly ${waypoint(n).name}`,
  action: { kind: 'fly', n },
});

/** Stars for every Waypoint from `from` to `to`, cycling through a pattern. */
function filled(
  from: number,
  to: number,
  pattern: number[],
): Record<number, number> {
  const out: Record<number, number> = {};
  for (let n = from; n <= to; n++)
    out[n] = pattern[(n - from) % pattern.length];
  return out;
}

export const SCENARIOS: Record<string, Profile> = {
  'first-open': {
    stars: {},
    credits: 0,
    current: 1,
    fixed: [],
    copilot: {
      text: "I'm your Co-pilot. We start out here on the rim. Let's find the home keys.",
      chips: [fly(1)],
    },
  },
  'mid-sector': {
    stars: { ...filled(1, 8, [3, 2, 2, 3, 2, 2, 3, 2]), 9: 3, 10: 2, 11: 1 },
    credits: 1240,
    current: 12,
    fixed: [],
    copilot: {
      text: 'Q and P are open. Little fingers reach up this time.',
      chips: [fly(12)],
    },
  },
  'detour-moon': {
    stars: { ...filled(1, 8, [3, 2, 2, 2, 2, 2, 3, 2]), 9: 2, 10: 2 },
    credits: 1610,
    current: 11,
    detour: { waypoint: 11, key: 'E', runsDone: 2, runs: 5 },
    fixed: [{ waypoint: 3, label: 'S fixed' }],
    copilot: {
      text: 'E keeps slipping since the top row came in. Two Detour Runs done; three to go.',
      big: true,
      bars: { label: 'E', value: 81, usual: 95 },
      chips: [
        { label: 'Fly the Detour', action: { kind: 'detour', n: 11 } },
        {
          label: 'Not now',
          action: {
            kind: 'say',
            line: {
              text: 'Fine by me. W and O still needs its first Star.',
              chips: [fly(11)],
            },
          },
        },
      ],
    },
  },
  'one-star-short': {
    stars: { 1: 3, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 7: 1, 8: 1 },
    credits: 820,
    current: 8,
    fixed: [],
    copilot: {
      text: 'One more Star opens the top row. Two Stars here would do it.',
      chips: [fly(8)],
    },
  },
  'sector-opens': {
    stars: { 1: 3, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 7: 1, 8: 2 },
    credits: 905,
    current: 8,
    fixed: [],
    copilot: { text: 'That Star does it…', chips: [] },
    sectorOpens: {
      sector: 1,
      gain: { waypoint: 8, from: 1, to: 2 },
      arrival: {
        text: 'Jump drive full: the top row is open, one swirl further in. Your fingers reach up from here, R and U first.',
        big: true,
        chips: [
          fly(9),
          {
            label: 'Not now',
            action: {
              kind: 'say',
              line: {
                text: 'Take a look around. R and U is ready when you are.',
                chips: [fly(9)],
              },
            },
          },
        ],
      },
    },
  },
  'speed-chain': {
    stars: { ...filled(1, 45, [3, 2, 2, 3, 2, 3, 2]), 46: 3, 47: 2, 48: 1 },
    credits: 18450,
    current: 48,
    fixed: [
      { waypoint: 16, label: 'C fixed' },
      { waypoint: 31, label: '8 fixed' },
    ],
    copilot: {
      text: 'Cruise 35 needs 2 Stars to open Cruise 40: 35 WPM at 95% does it.',
      chips: [fly(48)],
    },
  },
  'debrief-waypoint': {
    stars: {
      ...filled(1, 8, [3, 2, 2, 3, 2, 2, 3, 2]),
      9: 3,
      10: 2,
      11: 2,
      12: 1,
    },
    credits: 1385,
    current: 12,
    fixed: [],
    copilot: {
      text: 'Q and P has its first Star. A and ; would like a second.',
      chips: [fly(12)],
    },
    debrief: { kind: 'waypoint', waypoint: 12, seed: 7, pace: 0.62, miss: 0.3 },
  },
  'debrief-detour': {
    stars: { ...filled(1, 8, [3, 2, 2, 2, 2, 2, 3, 2]), 9: 2, 10: 2 },
    credits: 1610,
    current: 11,
    detour: { waypoint: 11, key: 'E', runsDone: 2, runs: 5 },
    fixed: [{ waypoint: 3, label: 'S fixed' }],
    copilot: {
      text: 'E keeps slipping since the top row came in. Two Detour Runs done; three to go.',
      chips: [{ label: 'Fly the Detour', action: { kind: 'detour', n: 11 } }],
    },
    debrief: {
      kind: 'detour',
      waypoint: 11,
      seed: 3,
      pace: 0.85,
      miss: 0.5,
      keyMiss: 0.5,
    },
  },
  'debrief-detour-passed': {
    stars: { ...filled(1, 8, [3, 2, 2, 2, 2, 2, 3, 2]), 9: 2, 10: 2 },
    credits: 1610,
    current: 11,
    detour: { waypoint: 11, key: 'E', runsDone: 3, runs: 5 },
    fixed: [{ waypoint: 3, label: 'S fixed' }],
    copilot: {
      text: 'E is back where it was. W and O still needs its first Star.',
      chips: [fly(11)],
    },
    debrief: {
      kind: 'detour',
      waypoint: 11,
      seed: 8,
      pace: 0.8,
      miss: 0.5,
      keyMiss: 0.6,
    },
  },
};

export const SCENARIO_NAMES = Object.keys(SCENARIOS);

// ---- The rules the map shows (read-only over a Profile) ----

export function starsOf(p: Profile, n: number): number {
  return p.stars[n] ?? 0;
}

export function sectorStars(p: Profile, sector: number): number {
  return SECTORS[sector].waypoints.reduce((sum, w) => sum + starsOf(p, w.n), 0);
}

/** A Sector opens on its gate's total of Stars in the Sector before. `hidden` holds Sectors whose opening hasn't been shown yet. */
export function sectorOpen(
  p: Profile,
  sector: number,
  hidden?: number,
): boolean {
  if (sector === hidden) return false;
  if (sector === 0) return true;
  const gate = SECTORS[sector].gate ?? 0;
  return (
    sectorOpen(p, sector - 1, hidden) && sectorStars(p, sector - 1) >= gate
  );
}

/** A Waypoint's first Star opens the next one; in the speed Sector, its second does. */
export function waypointOpen(p: Profile, n: number, hidden?: number): boolean {
  const w = waypoint(n);
  if (!sectorOpen(p, w.sector, hidden)) return false;
  if (w.index === 0) return true;
  const need = SECTORS[w.sector].speed ? 2 : 1;
  return starsOf(p, n - 1) >= need;
}

/** The Sector the player is working through: the last one open. */
export function frontierSector(p: Profile, hidden?: number): number {
  let last = 0;
  for (const s of SECTORS) if (sectorOpen(p, s.index, hidden)) last = s.index;
  return last;
}

/** Where to land when flying into a system: the next thing to do if it is here, else its last open Waypoint. */
export function focusWaypoint(
  p: Profile,
  sector: number,
  hidden?: number,
): number {
  const s = SECTORS[sector];
  if (waypoint(p.current).sector === sector) return p.current;
  let focus = s.waypoints[0].n;
  for (const w of s.waypoints) if (waypointOpen(p, w.n, hidden)) focus = w.n;
  return focus;
}

export function lockedReason(p: Profile, n: number, hidden?: number): string {
  const w = waypoint(n);
  if (!sectorOpen(p, w.sector, hidden)) {
    const s = SECTORS[w.sector];
    return `Opens with ${s.gate} ★ in ${SECTORS[w.sector - 1].name}`;
  }
  const prev = WAYPOINTS[n - 2];
  const need = SECTORS[w.sector].speed ? 2 : 1;
  return `Opens with ${need} ★ on ${prev.name}`;
}
