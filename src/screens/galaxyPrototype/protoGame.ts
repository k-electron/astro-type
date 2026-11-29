/**
 * PROTOTYPE (#199), part 2. The prototype's own real Game: built through
 * `createGame` (ADR-0003) with Save storage in memory (nothing persists), the
 * real wall clock, its own Run-clock frame loop and the real keyboard
 * adapter. The real Flight Deck (HUD, text prompt, PixiJS Action Deck) and
 * the real Hangar, Analytics and Free Flight screens render from it.
 *
 * The frame loop can be held: while a transition plays, the Run clock stands
 * still (the loop sees the Run as not running), so the Drones don't move and
 * no Run Time passes before the player can type.
 *
 * Made-up Debriefs come from real Runs too: a headless Game plays the
 * Waypoint's text with the made-up beginner typist from tests/shared.
 */
import { attachKeyboard } from '../../app/attachKeyboard';
import { browserFrameEnvironment } from '../../app/frameSource';
import { createRealtimeClock } from '../../game/clock';
import { startFrameLoop, type OnFrame } from '../../game/frameLoop';
import { createGame, type Game } from '../../game/game';
import type { DebriefResult } from '../../game/run';
import { FREE_FLIGHT_PRESETS } from '../../curriculum/curriculum';
import {
  beginnerLogbook,
  beginnerPresses,
  EIGHT_WEEKS_OF_PLAY,
  type Press,
} from '../../../tests/shared/beginnerTypist';
import { createMemoryStorage } from '../../../tests/shared/memoryStorage';
import { asCurrentSave } from '../../../tests/shared/saves';
import { localDay } from '../../game/clock';
import { exportBackup } from '../../game/save';
import type { PlayerProfile } from '../../game/schemas';
import raw from './path.json';
import { rng } from './textures';

export interface ProtoGame {
  game: Game;
  onFrame: OnFrame;
  /** Hold the Run clock still (during a transition), or let it run. */
  hold(on: boolean): void;
  readonly held: boolean;
  /** Set the Profile's Credits (a scenario's, or what landed in cargo): one source of truth. */
  setCredits(credits: number): void;
  destroy(): void;
}

/**
 * The prototype's game. Its Save (in memory) holds 8 weeks of a beginner's
 * play ending today, played by the made-up typist, so Analytics shows today's
 * content with something in it.
 */
export function createProtoGame(credits: number): ProtoGame {
  const logbook = beginnerLogbook(EIGHT_WEEKS_OF_PLAY, {
    today: localDay(Date.now()),
  });
  const game = createGame({
    storage: createMemoryStorage(
      asCurrentSave({ totalCredits: credits, logbook }),
    ),
    clock: createRealtimeClock(),
    onRefusedMove: (error) => console.warn('[prototype game]', error.message),
  });
  let held = false;
  const listeners = new Set<(fraction: number) => void>();
  const onFrame: OnFrame = (listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const gated = {
    step: (count: number) => game.step(count),
    getState: () =>
      held ? { phase: 'paused' as const } : { phase: game.getState().phase },
  };
  const stopLoop = startFrameLoop(gated, browserFrameEnvironment(), (f) => {
    for (const l of listeners) l(f);
  });
  const detachKeys = attachKeyboard(game, window);
  return {
    game,
    onFrame,
    hold: (on) => {
      held = on;
    },
    get held() {
      return held;
    },
    setCredits: (credits) => {
      const profile = game.getState().profile;
      if (profile.totalCredits === credits) return;
      const result = game.importBackup(
        exportBackup({ ...profile, totalCredits: credits } as PlayerProfile),
      );
      if (!result.ok) console.warn('[prototype game]', result.message);
    },
    destroy: () => {
      stopLoop();
      detachKeys();
    },
  };
}

// ---------- The texts a Run flies ----------

interface RawWaypoint {
  n: number;
  sample?: string;
  known?: string;
}
const RAW: RawWaypoint[] = (
  raw as { sectors: { waypoints: RawWaypoint[] }[] }
).sectors.flatMap((s) => s.waypoints);

/** The Waypoint's text: its `sample` from the path outline, or a preset where it has none (the speed Sector). */
export function waypointText(n: number): string {
  const s = RAW[n - 1]?.sample;
  if (s && s.length > 10) return s.trim();
  return FREE_FLIGHT_PRESETS[0].text;
}

/** A Detour's text for `key`: words from the texts so far that hold the key, about 130 characters. */
export function detourText(n: number, key: string): string {
  const k = key.toLowerCase();
  const known = new Set((RAW[n - 1]?.known ?? '').split(''));
  const words: string[] = [];
  for (let i = n; i >= 1 && words.length < 60; i--) {
    for (const w of waypointText(i).split(/\s+/)) {
      if (
        w.includes(k) &&
        w.length >= 3 &&
        [...w].every((c) => known.has(c)) &&
        !words.includes(w)
      )
        words.push(w);
    }
  }
  const drill = `${k}${k}${k} d${k}d k${k}k`;
  let text = drill;
  const r = rng(n * 31 + k.charCodeAt(0));
  const pool = [...words];
  while (text.length < 130 && pool.length) {
    const i = Math.floor(r() * pool.length);
    text += ` ${pool.splice(i, 1)[0]}`;
  }
  return text;
}

// ---------- Made-up Runs, played for real ----------

const NEIGHBOURS: Record<string, string> = {
  e: 'wrd',
  i: 'uok',
  r: 'etf',
  o: 'ipl',
  a: 'sq',
  s: 'adw',
};

/**
 * Play `text` through a headless Game with the made-up beginner, and return
 * its Debrief result (a Free Flight: Stars are the prototype's to work out).
 * `keyMiss` adds Misses on one key: before a press of it, a neighbour key is
 * pressed that often.
 */
export function playMadeUpRun(
  text: string,
  opts: {
    seed: number;
    pace: number;
    miss: number;
    key?: string;
    keyMiss?: number;
  },
): DebriefResult {
  const game = createGame({ storage: createMemoryStorage() });
  game.send({ type: 'LAUNCH_FREE_FLIGHT', text });
  let presses: Press[] = beginnerPresses(text, opts.seed, {
    pace: opts.pace,
    miss: opts.miss,
  });
  if (opts.key && opts.keyMiss !== undefined) {
    const k = opts.key.toLowerCase();
    const r = rng(opts.seed * 7 + 1);
    const out: Press[] = [];
    for (const p of presses) {
      if (p.key === k && r() < Math.min(0.9, 0.08 * opts.keyMiss)) {
        const n = NEIGHBOURS[k] ?? 'x';
        out.push({ key: n[Math.floor(r() * n.length)], steps: p.steps });
        out.push({ key: k, steps: 26 + Math.floor(r() * 20) });
        continue;
      }
      out.push(p);
    }
    presses = out;
  }
  for (const p of presses) {
    game.step(p.steps);
    game.pressKey(p.key, p.shift ? { shift: p.shift } : undefined);
  }
  const result = game.getState().debrief;
  if (!result) throw new Error('the made-up Run did not clear');
  return result;
}

/** The prototype's Star rule over a Run's numbers, with the Waypoint's bars (as the card shows them). */
export function starsFor(
  wpm: number,
  accuracy: number,
  bars: { wpm2: number; wpm3: number },
): number {
  if (accuracy >= 98 && wpm >= bars.wpm3) return 3;
  if (accuracy >= 95 && wpm >= bars.wpm2) return 2;
  if (accuracy >= 90) return 1;
  return 0;
}

/** One key's First-attempt accuracy in a Run, in %, or null if the Run never typed it. */
export function keyAccuracy(result: DebriefResult, key: string): number | null {
  let first = 0;
  let misses = 0;
  for (const [c, t] of Object.entries(result.report.keys)) {
    if (c.toLowerCase() !== key.toLowerCase()) continue;
    first += t.firstAttempts;
    misses += t.misses;
  }
  if (first === 0) return null;
  return Math.floor(((first - misses) / first) * 100);
}
