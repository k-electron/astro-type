/**
 * PROTOTYPE (#199). The Path as the prototype draws it: the 9 Sectors from the
 * path-outline prototype's path.json, with the rules the map shows (Stars,
 * gates, unlocks) and where every system and Waypoint sits in the galaxy.
 */
import raw from './path.json';

export type WaypointKind = 'keys' | 'review' | 'shift' | 'text' | 'speed';

export interface Waypoint {
  /** 1-based number along the whole Path. */
  n: number;
  name: string;
  kind: WaypointKind;
  /** Keycaps to show as "new keys" (may be empty for a review). */
  newKeys: string[];
  tip: string;
  /** The Star bars' WPM for 2 and 3 Stars (made up outside the speed Sector). */
  wpm2: number;
  wpm3: number;
  sector: number;
  index: number;
  /** World position (filled by layout). */
  x: number;
  y: number;
  /** Planet radius in world units. */
  radius: number;
  /** Orbit radius around its star. */
  orbit: number;
}

export interface Sector {
  index: number;
  id: string;
  name: string;
  stretch: string;
  speed: boolean;
  color: number;
  colorCss: string;
  waypoints: Waypoint[];
  /** Stars needed in the Sector before to open this one (null for the first). */
  gate: number | null;
  maxStars: number;
  x: number;
  y: number;
  /** Its angle on the spiral arm. */
  theta: number;
}

interface RawWaypoint {
  n: number;
  name: string;
  kind: WaypointKind;
  new?: string;
  tip: string;
  wpm?: number;
}
interface RawSector {
  id: string;
  name: string;
  stretch: string;
  waypoints: RawWaypoint[];
}

const SECTOR_COLORS = [
  '#22d3ee',
  '#38bdf8',
  '#818cf8',
  '#a78bfa',
  '#f472b6',
  '#fbbf24',
  '#34d399',
  '#fb7185',
  '#e0f2fe',
];

function keycaps(w: RawWaypoint): string[] {
  const s = w.new ?? '';
  if (w.kind === 'review' || w.kind === 'speed' || s === '') return [];
  if (w.kind === 'shift' && s.length > 4) return [w.name];
  return [...s].map((c) => (c === ' ' ? 'Space' : c.toUpperCase()));
}

/** Points along one arm of a logarithmic spiral, tilted like a disc seen at an angle. */
export const GALAXY = {
  tilt: 0.56,
  rotation: -0.1,
  /** Spins the arms in the disc's plane, so the systems leave the bottom left (the Co-pilot's corner) empty. */
  spin: -0.75,
  b: 0.26,
  a: 520,
};

export function armPoint(theta: number, arm = 0): { x: number; y: number } {
  const r = GALAXY.a * Math.exp(GALAXY.b * theta);
  const t = theta + arm * Math.PI + GALAXY.spin;
  const x0 = r * Math.cos(t);
  const y0 = r * Math.sin(t) * GALAXY.tilt;
  const c = Math.cos(GALAXY.rotation);
  const s = Math.sin(GALAXY.rotation);
  return { x: x0 * c - y0 * s, y: x0 * s + y0 * c };
}

/** The spiral angle for a radius on the arm. */
export function thetaFor(r: number): number {
  return Math.log(r / GALAXY.a) / GALAXY.b;
}

const rawSectors = (raw as { sectors: RawSector[] }).sectors;

export const SECTORS: Sector[] = rawSectors.map((rs, index) => {
  const speed = rs.id === 's9';
  const color = SECTOR_COLORS[index];
  const waypoints: Waypoint[] = rs.waypoints.map((w, i) => {
    const wpm2 = w.wpm ?? Math.round(9 + w.n * 0.55);
    return {
      n: w.n,
      name: w.name,
      kind: w.kind,
      newKeys: keycaps(w),
      tip: w.tip,
      wpm2,
      wpm3: w.wpm ? w.wpm + 5 : wpm2 + 6,
      sector: index,
      index: i,
      x: 0,
      y: 0,
      radius: 0,
      orbit: 0,
    };
  });
  return {
    index,
    id: rs.id,
    name: speed ? 'Open space' : rs.name,
    stretch: rs.stretch,
    speed,
    color: Number.parseInt(color.slice(1), 16),
    colorCss: color,
    waypoints,
    gate: null,
    maxStars: waypoints.length * 3,
    x: 0,
    y: 0,
    theta: 0,
  };
});

// Gates: about two Stars a Waypoint of the Sector before.
for (const s of SECTORS) {
  if (s.index > 0) s.gate = SECTORS[s.index - 1].waypoints.length * 2;
}

// Systems sit along one spiral arm, from the outer swirl in towards the
// core: Sector 1 on the rim, the speed Sector (Open space) nearest the black
// hole at the centre. The route winds inwards Sector by Sector.
const R_IN = 1500;
const R_OUT = 4300;
for (const s of SECTORS) {
  const r = R_OUT - (s.index / (SECTORS.length - 1)) * (R_OUT - R_IN);
  s.theta = thetaFor(r);
  const p = armPoint(s.theta);
  s.x = p.x;
  s.y = p.y;
  // Waypoints: a spiral of orbits around the system's star, from the
  // outermost orbit in: the first Waypoint farthest out, the review nearest
  // the sun.
  const m = s.waypoints.length;
  const start = Math.PI * 0.75 + s.index * 1.1;
  const step = m > 6 ? 0.78 : 0.95;
  for (const w of s.waypoints) {
    const orbit = 130 + (m - 1 - w.index) * (m > 6 ? 23 : 28);
    const a = start + w.index * step;
    w.orbit = orbit;
    w.x = s.x + Math.cos(a) * orbit;
    w.y = s.y + Math.sin(a) * orbit;
    w.radius =
      w.kind === 'review' ? 21 : w.kind === 'speed' ? 17 + w.index : 16;
  }
}

export const WAYPOINTS: Waypoint[] = SECTORS.flatMap((s) => s.waypoints);

export function waypoint(n: number): Waypoint {
  const w = WAYPOINTS[n - 1];
  if (!w || w.n !== n) throw new Error(`no Waypoint ${n}`);
  return w;
}

/** Galaxy bounds in world units, for fitting the galaxy view. */
export const GALAXY_BOUNDS = (() => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of SECTORS) {
    minX = Math.min(minX, s.x - 480);
    maxX = Math.max(maxX, s.x + 480);
    minY = Math.min(minY, s.y - 260);
    maxY = Math.max(maxY, s.y + 440);
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    w: maxX - minX,
    h: maxY - minY,
  };
})();
