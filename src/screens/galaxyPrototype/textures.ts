/**
 * PROTOTYPE (#199). Every costly thing the map shows, painted once on a 2D
 * canvas at load into a texture. Frames then only move, rotate, scale and tint
 * sprites of these. All randomness is seeded, so every load looks the same.
 */
import { Texture } from 'pixi.js';

export function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  return Texture.from(canvas);
}

function rgba(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Fade a painted canvas to transparent toward its edges (a round mask, full inside 55% of the radius). */
function fadeEdges(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const r = Math.min(w, h) / 2;
  const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.55, w / 2, h / 2, r);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function mix(a: string, b: string, t: number): string {
  const na = Number.parseInt(a.slice(1), 16);
  const nb = Number.parseInt(b.slice(1), 16);
  const ch = (sh: number) =>
    Math.round(((na >> sh) & 255) * (1 - t) + ((nb >> sh) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

const STAR_COLORS = [
  '#ffffff',
  '#ffffff',
  '#bae6fd',
  '#38bdf8',
  '#c4b5fd',
  '#fef08a',
];

/** A soft star with an optional glow and cross flare, at (x, y), in device pixels. */
function paintStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
  flare: boolean,
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.3, rgba(color, alpha * 0.55));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgba('#ffffff', Math.min(1, alpha * 1.1));
  ctx.beginPath();
  ctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
  ctx.fill();
  if (flare) {
    const len = r * 9;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ]) {
      const lg = ctx.createLinearGradient(
        x - dx * len,
        y - dy * len,
        x + dx * len,
        y + dy * len,
      );
      lg.addColorStop(0, rgba(color, 0));
      lg.addColorStop(0.5, rgba(color, alpha * 0.7));
      lg.addColorStop(1, rgba(color, 0));
      ctx.strokeStyle = lg;
      ctx.lineWidth = Math.max(1, r * 0.35);
      ctx.beginPath();
      ctx.moveTo(x - dx * len, y - dy * len);
      ctx.lineTo(x + dx * len, y + dy * len);
      ctx.stroke();
    }
  }
}

/**
 * A seamless tile of stars for one parallax layer. `size` is the tile's side
 * in device pixels; stars near an edge are painted on the far edge too.
 */
export function starTile(opts: {
  seed: number;
  size: number;
  count: number;
  rMin: number;
  rMax: number;
  alphaMin: number;
  alphaMax: number;
  flares: number;
  dpr: number;
}): Texture {
  const { size, dpr } = opts;
  const rand = rng(opts.seed);
  return canvasTexture(size, size, (ctx) => {
    for (let i = 0; i < opts.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const t = rand() ** 2.2;
      const r = (opts.rMin + (opts.rMax - opts.rMin) * t) * dpr;
      const a = opts.alphaMin + (opts.alphaMax - opts.alphaMin) * rand();
      const c = STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)];
      const flare = rand() < opts.flares;
      const pad = r * 10;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = x + ox;
          const py = y + oy;
          if (px < -pad || px > size + pad || py < -pad || py > size + pad)
            continue;
          paintStar(ctx, px, py, r, c, a, flare);
        }
      }
    }
  });
}

/** A soft round glow: white at the middle, gone at the edge. Radius 64. */
export function glowTexture(): Texture {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.15, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.04)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** A solid white disc, radius 32. */
export function discTexture(): Texture {
  return canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(32, 32, 31, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** A thin white ring, radius 60, for pulses and orbits. */
export function ringTexture(width = 3): Texture {
  return canvasTexture(128, 128, (ctx) => {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = width;
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(64, 64, 60 - width, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/** A star's body: a white-hot core in a corona. Radius 128 (core ~ 22). */
export function sunTexture(): Texture {
  return canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.13, 'rgba(255,255,255,1)');
    g.addColorStop(0.19, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.32, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.07)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
}

/** Diffraction spikes: a long cross and a short one. Radius 256. */
export function spikesTexture(): Texture {
  return canvasTexture(512, 512, (ctx) => {
    const c = 256;
    const spike = (angle: number, len: number, w: number, a: number) => {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(angle);
      const g = ctx.createLinearGradient(-len, 0, len, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(0, -w);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, w);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    spike(0, 250, 3.2, 0.9);
    spike(Math.PI / 2, 250, 3.2, 0.9);
    spike(Math.PI / 4, 120, 1.8, 0.45);
    spike(-Math.PI / 4, 120, 1.8, 0.45);
  });
}

export interface PlanetLook {
  base: string;
  light: string;
  dark: string;
  style: 'gas' | 'rock' | 'ice';
  ring?: string;
  seed: number;
}

/** Radius, in texture pixels, of every planet's disc. */
export const PLANET_R = 64;

/** A shaded planet with atmosphere, bands or craters, and maybe a ring. Its disc has radius PLANET_R; the canvas is 4.4 R wide. */
export function planetTexture(look: PlanetLook): Texture {
  const R = PLANET_R;
  const W = R * 4.4;
  const H = R * 3;
  const cx = W / 2;
  const cy = H / 2;
  const rand = rng(look.seed);
  const ringTilt = -0.32;
  const paintRing = (front: boolean) => {
    if (!look.ring) return;
    ctx0Ring(front);
  };
  let ctxRef: CanvasRenderingContext2D | null = null;
  const ctx0Ring = (front: boolean) => {
    const ctx = ctxRef;
    if (!ctx || !look.ring) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ringTilt);
    ctx.beginPath();
    if (front) ctx.rect(-W, 0, W * 2, H);
    else ctx.rect(-W, -H, W * 2, H);
    ctx.clip();
    for (let i = 0; i < 7; i++) {
      const rx = R * (1.45 + i * 0.09);
      ctx.strokeStyle = rgba(
        look.ring,
        0.2 + 0.5 * rand() * (i % 3 === 0 ? 0.4 : 1),
      );
      ctx.lineWidth = R * 0.06;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, rx * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };
  return canvasTexture(W, H, (ctx) => {
    ctxRef = ctx;
    // Atmosphere glow.
    const atm = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.45);
    atm.addColorStop(0, rgba(look.light, 0.55));
    atm.addColorStop(0.35, rgba(look.light, 0.18));
    atm.addColorStop(1, rgba(look.light, 0));
    ctx.fillStyle = atm;
    ctx.fillRect(0, 0, W, H);
    paintRing(false);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    const body = ctx.createRadialGradient(
      cx - R * 0.4,
      cy - R * 0.45,
      R * 0.1,
      cx,
      cy,
      R * 1.05,
    );
    body.addColorStop(0, look.light);
    body.addColorStop(0.55, look.base);
    body.addColorStop(1, look.dark);
    ctx.fillStyle = body;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    if (look.style === 'gas') {
      for (let i = 0; i < 14; i++) {
        const y = cy - R + (i + rand() * 0.6) * ((R * 2) / 14);
        const h = R * (0.05 + rand() * 0.12);
        ctx.fillStyle = rgba(
          i % 2 ? look.light : look.dark,
          0.16 + rand() * 0.22,
        );
        ctx.beginPath();
        ctx.moveTo(cx - R, y);
        for (let x = -R; x <= R; x += 4) {
          ctx.lineTo(cx + x, y + Math.sin(x * 0.07 + i) * R * 0.03);
        }
        ctx.lineTo(cx + R, y + h);
        ctx.lineTo(cx - R, y + h);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const n = look.style === 'rock' ? 16 : 7;
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2;
        const d = rand() ** 0.6 * R * 0.85;
        const x = cx + Math.cos(a) * d;
        const y = cy + Math.sin(a) * d;
        const r = R * (0.05 + rand() * (look.style === 'rock' ? 0.16 : 0.24));
        ctx.fillStyle = rgba(
          look.style === 'rock' ? look.dark : look.light,
          0.35,
        );
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(look.light, 0.25);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x - r * 0.15, y - r * 0.15, r, Math.PI * 0.9, Math.PI * 1.7);
        ctx.stroke();
      }
    }
    // Night side.
    const night = ctx.createRadialGradient(
      cx - R * 0.55,
      cy - R * 0.55,
      R * 0.5,
      cx - R * 0.2,
      cy - R * 0.2,
      R * 1.9,
    );
    night.addColorStop(0, 'rgba(2,6,23,0)');
    night.addColorStop(0.55, 'rgba(2,6,23,0.25)');
    night.addColorStop(1, 'rgba(2,6,23,0.92)');
    ctx.fillStyle = night;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.restore();
    // Rim light on the lit side.
    ctx.strokeStyle = rgba(mix(look.light, '#ffffff', 0.5), 0.85);
    ctx.lineWidth = R * 0.05;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.985, Math.PI * 0.95, Math.PI * 1.75);
    ctx.stroke();
    paintRing(true);
  });
}

export const PLANET_LOOKS: PlanetLook[] = [
  {
    base: '#0e7490',
    light: '#67e8f9',
    dark: '#083344',
    style: 'ice',
    seed: 11,
  },
  {
    base: '#6d28d9',
    light: '#c4b5fd',
    dark: '#2e1065',
    style: 'gas',
    seed: 12,
  },
  {
    base: '#be185d',
    light: '#f9a8d4',
    dark: '#500724',
    style: 'gas',
    seed: 13,
  },
  {
    base: '#b45309',
    light: '#fcd34d',
    dark: '#451a03',
    style: 'rock',
    seed: 14,
  },
  {
    base: '#0f766e',
    light: '#5eead4',
    dark: '#042f2e',
    style: 'ice',
    seed: 15,
  },
  {
    base: '#4338ca',
    light: '#a5b4fc',
    dark: '#1e1b4b',
    style: 'gas',
    seed: 16,
  },
  {
    base: '#0369a1',
    light: '#7dd3fc',
    dark: '#082f49',
    style: 'rock',
    seed: 17,
  },
  {
    base: '#9f1239',
    light: '#fda4af',
    dark: '#4c0519',
    style: 'rock',
    seed: 18,
  },
];

export const RING_LOOKS: PlanetLook[] = [
  {
    base: '#7c3aed',
    light: '#ddd6fe',
    dark: '#2e1065',
    style: 'gas',
    ring: '#e9d5ff',
    seed: 21,
  },
  {
    base: '#0891b2',
    light: '#a5f3fc',
    dark: '#164e63',
    style: 'gas',
    ring: '#cffafe',
    seed: 22,
  },
  {
    base: '#c2410c',
    light: '#fed7aa',
    dark: '#431407',
    style: 'gas',
    ring: '#fde68a',
    seed: 23,
  },
];

/** The Detour's moon: small, cratered, lavender-grey. Disc radius PLANET_R. */
export function moonTexture(): Texture {
  return planetTexture({
    base: '#94a3b8',
    light: '#f1f5f9',
    dark: '#1e293b',
    style: 'rock',
    seed: 31,
  });
}

/** The moon's trail: an arc of ring that fades from its head (at angle 0) back over 150°. Radius 120. */
export function trailTexture(): Texture {
  return canvasTexture(256, 256, (ctx) => {
    const c = 128;
    const R = 118;
    const steps = 60;
    for (let i = 0; i < steps; i++) {
      const a0 = -((i + 1) / steps) * (Math.PI * 0.85);
      const a1 = -(i / steps) * (Math.PI * 0.85);
      const t = 1 - i / steps;
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * t * t})`;
      ctx.lineWidth = 2 + 4 * t;
      ctx.beginPath();
      ctx.arc(c, c, R, a0, a1 + 0.01);
      ctx.stroke();
    }
  });
}

/** The black hole's accretion disc, face on: hot spiral streaks around a hole. Radius 256. */
export function accretionTexture(
  seed: number,
  hot: string,
  cool: string,
): Texture {
  const rand = rng(seed);
  return canvasTexture(512, 512, (ctx) => {
    const c = 256;
    const base = ctx.createRadialGradient(c, c, 60, c, c, 250);
    base.addColorStop(0, rgba('#ffffff', 0.0));
    base.addColorStop(0.06, rgba(hot, 0.9));
    base.addColorStop(0.25, rgba(hot, 0.45));
    base.addColorStop(0.55, rgba(cool, 0.22));
    base.addColorStop(1, rgba(cool, 0));
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(c, c, 250, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const a0 = rand() * Math.PI * 2;
      const r0 = 70 + rand() * 40;
      const r1 = 140 + rand() * 105;
      const wind = 2.2 + rand() * 1.2;
      const col = rand() < 0.5 ? hot : cool;
      ctx.lineWidth = 1 + rand() * 3.5;
      ctx.beginPath();
      for (let k = 0; k <= 40; k++) {
        const t = k / 40;
        const r = r0 + (r1 - r0) * t;
        const a = a0 + wind * Math.log(r / r0);
        const x = c + Math.cos(a) * r;
        const y = c + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const g = ctx.createRadialGradient(c, c, r0, c, c, r1);
      g.addColorStop(0, rgba(mix(col, '#ffffff', 0.5), 0.75));
      g.addColorStop(1, rgba(col, 0));
      ctx.strokeStyle = g;
      ctx.stroke();
    }
  });
}

/** The event horizon: black, with a soft edge so it sits in the glow. Radius 64 (solid to ~48). */
export function holeTexture(): Texture {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.72, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** The reticle: four bracket arcs and tick marks. Radius 80 (arcs at 64). */
export function reticleTexture(): Texture {
  return canvasTexture(160, 160, (ctx) => {
    const c = 80;
    ctx.strokeStyle = '#fff';
    ctx.lineCap = 'round';
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 5;
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(c, c, 64, a - 0.38, a + 0.38);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 70, c + Math.sin(a) * 70);
      ctx.lineTo(c + Math.cos(a) * 76, c + Math.sin(a) * 76);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(c, c, 54, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/** A five-point star, radius 32. */
export function starPipTexture(): Texture {
  return canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 13 : 30;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(32 + Math.cos(a) * r, 33 + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  });
}

/** A padlock glyph, 32 px. */
export function lockTexture(): Texture {
  return canvasTexture(32, 32, (ctx) => {
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(16, 13, 6.5, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(7, 13, 18, 14, 3);
    ctx.fill();
  });
}

/** A motion streak: a line fading from its head (right) to nothing. 128 x 8. */
export function streakTexture(): Texture {
  return canvasTexture(128, 8, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.85, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(120, 1.5);
    ctx.arc(124, 4, 2.5, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(120, 6.5);
    ctx.closePath();
    ctx.fill();
  });
}

/** A nebula cloud: overlapping soft blobs, white, for tinting. 512 px. */
export function nebulaTexture(seed: number): Texture {
  const rand = rng(seed);
  return canvasTexture(512, 512, (ctx) => {
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2;
      const d = rand() ** 0.7 * 150;
      const x = 256 + Math.cos(a) * d * 1.2;
      const y = 256 + Math.sin(a) * d * 0.8;
      const r = 50 + rand() * 120;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const al = 0.05 + rand() * 0.09;
      g.addColorStop(0, `rgba(255,255,255,${al})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
    // Blobs reach past the canvas: fade it all to nothing before the edge,
    // or a scaled cloud shows a hard straight cut.
    fadeEdges(ctx, 512, 512);
  });
}

/** The galaxy's haze: core glow and two soft spiral arms. Painted in a square of `size`; world maps via `toTex`. */
export function galaxyTextures(
  size: number,
  arm: (theta: number, which: number) => { x: number; y: number },
  toTex: (p: { x: number; y: number }) => { x: number; y: number },
  worldPerPx: number,
): { haze: Texture; dust: Texture } {
  const rand = rng(77);
  const haze = canvasTexture(size, size, (ctx) => {
    const c = size / 2;
    const core = ctx.createRadialGradient(c, c, 0, c, c, size * 0.2);
    core.addColorStop(0, 'rgba(255,241,220,0.95)');
    core.addColorStop(0.12, 'rgba(253,224,200,0.55)');
    core.addColorStop(0.4, 'rgba(167,139,250,0.2)');
    core.addColorStop(1, 'rgba(99,102,241,0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, size, size);
    const colors = ['#6366f1', '#a855f7', '#0ea5e9', '#ec4899', '#22d3ee'];
    for (let which = 0; which < 2; which++) {
      for (let k = 0; k < 220; k++) {
        const theta = -1.2 + (k / 220) * 9.2;
        const p = arm(theta + (rand() - 0.5) * 0.25, which);
        const q = toTex(p);
        const r = ((90 + rand() * 260) / worldPerPx) * (0.5 + theta / 9);
        const col = colors[Math.floor(rand() * colors.length)];
        const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
        g.addColorStop(0, rgba(col, 0.09));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // No hard square edge however far out the camera pulls.
    const edge = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.4,
      size / 2,
      size / 2,
      size * 0.5,
    );
    edge.addColorStop(0, 'rgba(0,0,0,1)');
    edge.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, size, size);
  });
  const dust = canvasTexture(size, size, (ctx) => {
    for (let which = 0; which < 2; which++) {
      for (let k = 0; k < 2600; k++) {
        const theta = -1.5 + rand() * 9.6;
        const spread = (rand() - 0.5) * 2;
        const p = arm(theta + spread * 0.22, which);
        const q = toTex(p);
        const jitter = 4 + theta * 2;
        const x = q.x + (rand() - 0.5) * jitter * 2;
        const y = q.y + (rand() - 0.5) * jitter * 2;
        const a = (0.25 + rand() * 0.6) * (1 - Math.abs(spread) * 0.6);
        const col = STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)];
        ctx.fillStyle = rgba(col, a);
        const r = 0.5 + rand() ** 3 * 1.8;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Core dust.
    const c = size / 2;
    for (let k = 0; k < 900; k++) {
      const a = rand() * Math.PI * 2;
      const d = rand() ** 2 * size * 0.12;
      ctx.fillStyle = rgba('#fef3c7', 0.3 + rand() * 0.5);
      ctx.beginPath();
      ctx.arc(
        c + Math.cos(a) * d,
        c + Math.sin(a) * d * 0.7,
        0.6 + rand(),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  });
  return { haze, dust };
}

/** The Co-pilot stand-in's frame: a glowing hexagon with scanlines. 160 px, hex radius 70. */
export function holoFrameTexture(): Texture {
  return canvasTexture(160, 160, (ctx) => {
    const c = 80;
    const hex = (r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
      ctx.closePath();
    };
    hex(66);
    const fill = ctx.createRadialGradient(c, c - 10, 4, c, c, 70);
    fill.addColorStop(0, 'rgba(34,211,238,0.32)');
    fill.addColorStop(1, 'rgba(8,47,73,0.55)');
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.save();
    hex(66);
    ctx.clip();
    ctx.fillStyle = 'rgba(165,243,252,0.10)';
    for (let y = 0; y < 160; y += 4) ctx.fillRect(0, y, 160, 1.5);
    ctx.restore();
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = 'rgba(103,232,249,0.95)';
    ctx.lineWidth = 2.5;
    hex(66);
    ctx.stroke();
  });
}

/** The Co-pilot stand-in's face: a visor with two eyes, white for tinting. 96 x 48. */
export function holoFaceTexture(): Texture {
  return canvasTexture(96, 48, (ctx) => {
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(8, 10, 80, 26, 13);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(33, 23, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(63, 23, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** A thin glowing ring of radius 250, for the big unlock pulse. */
export function pulseTexture(): Texture {
  return canvasTexture(512, 512, (ctx) => {
    ctx.strokeStyle = '#fff';
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(256, 256, 246, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(256, 256, 243, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/**
 * The supermassive black hole's accretion disc, seen face on (the scene
 * squashes it to the galaxy's tilt): white-hot at the inner edge, through
 * gold and rose to violet, with spiral filaments wound the way the galaxy
 * turns. Outer radius 500 px, inner edge 182 px (the shadow sits inside it at
 * any tilt). Painted once.
 */
export function holeDiscTexture(): Texture {
  const rand = rng(31);
  return canvasTexture(1024, 1024, (ctx) => {
    const c = 512;
    const rIn = 182;
    const rOut = 500;
    const base = ctx.createRadialGradient(c, c, rIn - 6, c, c, rOut);
    base.addColorStop(0, 'rgba(255,255,255,0)');
    base.addColorStop(0.02, 'rgba(255,250,235,0.95)');
    base.addColorStop(0.1, 'rgba(254,215,140,0.8)');
    base.addColorStop(0.28, 'rgba(251,146,60,0.45)');
    base.addColorStop(0.5, 'rgba(236,72,153,0.26)');
    base.addColorStop(0.75, 'rgba(139,92,246,0.12)');
    base.addColorStop(1, 'rgba(99,102,241,0)');
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(c, c, rOut, 0, Math.PI * 2);
    ctx.arc(c, c, rIn - 6, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const cols = ['#fde68a', '#fdba74', '#f9a8d4', '#fef3c7', '#c4b5fd'];
    for (let i = 0; i < 120; i++) {
      const a0 = rand() * Math.PI * 2;
      const r0 = rIn + rand() * 60;
      const r1 = r0 + 80 + rand() * (rOut - r0 - 80);
      const wind = -(1.6 + rand() * 1.4);
      const col = cols[Math.floor(rand() * cols.length)];
      ctx.lineWidth = 0.8 + rand() * 3.2;
      ctx.beginPath();
      for (let k = 0; k <= 48; k++) {
        const t = k / 48;
        const r = r0 + (r1 - r0) * t;
        const a = a0 + wind * Math.log(r / r0);
        const x = c + Math.cos(a) * r;
        const y = c + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const g = ctx.createRadialGradient(c, c, r0, c, c, r1);
      g.addColorStop(0, rgba(mix(col, '#ffffff', 0.6), 0.7));
      g.addColorStop(1, rgba(col, 0));
      ctx.strokeStyle = g;
      ctx.stroke();
    }
    // The hot inner rim.
    ctx.shadowColor = '#fff7ed';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = 'rgba(255,251,240,0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(c, c, rIn + 3, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/**
 * The lensing around the shadow, seen straight on whatever the disc's tilt:
 * a thin, bright photon ring (shadow radius 100 px, ring at 108), a second
 * fainter ring, and a broad halo of bent light, brighter on the side the disc
 * turns towards the viewer. 512 px.
 */
export function lensTexture(): Texture {
  return canvasTexture(512, 512, (ctx) => {
    const c = 256;
    const halo = ctx.createRadialGradient(c, c, 96, c, c, 250);
    halo.addColorStop(0, 'rgba(254,243,199,0.55)');
    halo.addColorStop(0.12, 'rgba(253,186,116,0.32)');
    halo.addColorStop(0.4, 'rgba(244,114,182,0.12)');
    halo.addColorStop(1, 'rgba(139,92,246,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(c, c, 250, 0, Math.PI * 2);
    ctx.arc(c, c, 96, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    // Doppler beaming: the approaching side is brighter.
    const beam = ctx.createLinearGradient(c - 130, 0, c + 130, 0);
    beam.addColorStop(0, 'rgba(255,255,255,0.95)');
    beam.addColorStop(1, 'rgba(255,237,213,0.35)');
    ctx.shadowColor = '#fff7ed';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = beam;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(c, c, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 4;
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255,247,237,0.45)';
    ctx.beginPath();
    ctx.arc(c, c, 121, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/** A screen-filling vignette for the Deep Void Backdrop: clear in the middle, dark at the edges. 512 px. */
export function vignetteTexture(): Texture {
  return canvasTexture(512, 512, (ctx) => {
    const g = ctx.createRadialGradient(256, 256, 120, 256, 256, 362);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  });
}

/** The Aurora Backdrop's ribbons of green, teal and indigo light, wavering, painted once. 1024 x 512. */
export function auroraTexture(): Texture {
  return canvasTexture(1024, 512, (ctx) => {
    const ribbons = [
      { rgb: '52,211,153', y: 0.32, phase: 0 },
      { rgb: '45,212,191', y: 0.48, phase: 2 },
      { rgb: '129,140,248', y: 0.64, phase: 4 },
    ];
    // Soft edges: the ribbons are light, not shapes.
    ctx.filter = 'blur(16px)';
    for (const rb of ribbons) {
      const baseY = rb.y * 512;
      const g = ctx.createLinearGradient(0, baseY - 120, 0, baseY + 150);
      g.addColorStop(0, `rgba(${rb.rgb},0)`);
      g.addColorStop(0.35, `rgba(${rb.rgb},0.32)`);
      g.addColorStop(1, `rgba(${rb.rgb},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, baseY + 150);
      for (let x = 0; x <= 1024; x += 16) {
        const y =
          baseY +
          Math.sin(x * 0.006 + rb.phase) * 44 +
          Math.sin(x * 0.017 + rb.phase) * 16;
        ctx.lineTo(x, y - 70);
      }
      ctx.lineTo(1024, baseY + 150);
      ctx.closePath();
      ctx.fill();
    }
  });
}

/**
 * The photon ring for the fall: a soft band of light with no hard stroke,
 * so it stays smooth magnified fifty times (the lens texture's thin stroke
 * shows its pixels). Ring at 216 px of 256, fading to nothing either side.
 */
export function softRingTexture(): Texture {
  return canvasTexture(512, 512, (ctx) => {
    const g = ctx.createRadialGradient(256, 256, 150, 256, 256, 256);
    g.addColorStop(0, 'rgba(255,237,213,0)');
    g.addColorStop(0.45, 'rgba(253,186,116,0.25)');
    g.addColorStop(0.62, 'rgba(255,247,237,0.95)');
    g.addColorStop(0.78, 'rgba(244,114,182,0.3)');
    g.addColorStop(1, 'rgba(139,92,246,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  });
}
