/**
 * PROTOTYPE (#199). Speed you can see, in screen space: star streaks
 * radiating from (or converging on) a vanishing point, tunnel rings rushing
 * out of it, a glow at its mouth and a white flash. One effect, two users:
 * a Run's speed-up (streaks as the Multiplier climbs, full warp in
 * Overdrive) and the jump drive (charge, hyperspace, burst out).
 *
 * Every sprite shares two textures painted once at load; a frame only moves,
 * stretches and fades them. Nothing updates while it is off.
 */
import {
  type BLEND_MODES,
  Container,
  Graphics,
  Sprite,
  type Texture,
} from 'pixi.js';
import { smoothstep } from './camera';
import { rng } from './textures';

const STREAKS = 220;
const RINGS = 14;

/** What the warp shows this frame. Anything left out is off. */
export interface WarpControls {
  /** Streaks' opacity, 0..1. */
  streaks: number;
  /** Radial speed in view radii a second: positive rushes out, negative converges in. */
  speed: number;
  /** Tunnel rings a second. */
  rings: number;
  /** The glow at the vanishing point, 0..1 (about a third of the view at 1). */
  glow: number;
  /** A white flash over everything, 0..1. */
  flash: number;
  /** The colour the streaks and rings lean to. */
  tint: number;
}

export const WARP_OFF: WarpControls = {
  streaks: 0,
  speed: 0,
  rings: 0,
  glow: 0,
  flash: 0,
  tint: 0xffffff,
};

interface Streak {
  s: Sprite;
  a: number;
  r: number;
  v: number;
  /** How far it leans to the tint (0 white). */
  hue: number;
}

function lerpColor(a: number, b: number, t: number): number {
  const ch = (sh: number) =>
    Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export class Warp {
  readonly root = new Container();
  private readonly streaks: Streak[] = [];
  private readonly rings: { s: Sprite; age: number; life: number }[] = [];
  private readonly glow: Sprite;
  private readonly flash = new Graphics();
  private readonly rand = rng(4242);
  private ringDebt = 0;
  private lastTint = -1;
  private w = 0;
  private h = 0;

  constructor(tex: { streak: Texture; ring: Texture; glow: Texture }) {
    const add = 'add' as BLEND_MODES;
    this.glow = new Sprite(tex.glow);
    this.glow.anchor.set(0.5);
    this.glow.blendMode = add;
    this.glow.visible = false;
    this.root.addChild(this.glow);
    for (let i = 0; i < RINGS; i++) {
      const s = new Sprite(tex.ring);
      s.anchor.set(0.5);
      s.blendMode = add;
      s.visible = false;
      this.rings.push({ s, age: 0, life: 0 });
      this.root.addChild(s);
    }
    for (let i = 0; i < STREAKS; i++) {
      const s = new Sprite(tex.streak);
      s.anchor.set(1, 0.5);
      s.blendMode = add;
      s.visible = false;
      this.streaks.push({
        s,
        a: this.rand() * Math.PI * 2,
        r: this.rand(),
        v: 0.55 + this.rand() * 0.9,
        hue: this.rand() ** 1.5,
      });
      this.root.addChild(s);
    }
    this.flash.visible = false;
    this.root.addChild(this.flash);
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.flash.clear().rect(0, 0, w, h).fill({ color: 0xffffff });
  }

  /** Advance one frame with the vanishing point at (cx, cy). */
  update(c: WarpControls, dt: number, cx: number, cy: number): void {
    const R = Math.hypot(this.w, this.h) * 0.6;
    const sec = dt / 1000;
    if (c.tint !== this.lastTint) {
      this.lastTint = c.tint;
      for (const st of this.streaks)
        st.s.tint = lerpColor(0xffffff, c.tint, st.hue);
      for (const r of this.rings) r.s.tint = lerpColor(0xffffff, c.tint, 0.7);
    }
    // Streaks: nearer the edge they move faster and stretch longer (perspective).
    const on = c.streaks > 0.004;
    for (const st of this.streaks) {
      if (!on) {
        st.s.visible = false;
        continue;
      }
      const persp = 0.12 + st.r;
      st.r += c.speed * persp * st.v * sec;
      if (st.r > 1) {
        st.r = 0.015 + this.rand() * 0.25;
        st.a = this.rand() * Math.PI * 2;
      } else if (st.r < 0.015) {
        st.r = 0.6 + this.rand() * 0.4;
        st.a = this.rand() * Math.PI * 2;
      }
      const d = st.r * R;
      // Never longer than the way back to the vanishing point.
      const len = Math.max(
        3,
        Math.min(
          R * 0.7,
          d * 0.85,
          Math.abs(c.speed) * persp * st.v * R * 0.11,
        ),
      );
      const s = st.s;
      s.visible = true;
      s.position.set(cx + Math.cos(st.a) * d, cy + Math.sin(st.a) * d);
      s.rotation = c.speed >= 0 ? st.a : st.a + Math.PI;
      s.scale.set(len / 128, (0.5 + 1.1 * st.r) * (0.6 + 0.4 * st.v));
      s.alpha =
        c.streaks * smoothstep(0.015, 0.2, st.r) * (0.45 + 0.55 * st.v * 0.75);
    }
    // Tunnel rings: born small at the mouth, rushing out past the edges.
    this.ringDebt += c.rings * sec;
    for (const r of this.rings) {
      if (r.life > 0) {
        r.age += dt;
        const k = r.age / r.life;
        if (k >= 1) {
          r.life = 0;
          r.s.visible = false;
          continue;
        }
        const rad = R * 1.25 * k ** 2.4;
        r.s.visible = true;
        r.s.position.set(cx, cy);
        r.s.scale.set(Math.max(0.002, rad / 250));
        r.s.alpha = Math.sin(Math.PI * k) * (0.35 + 0.65 * k);
      } else if (this.ringDebt >= 1) {
        this.ringDebt -= 1;
        r.age = 0;
        r.life = 520 + this.rand() * 160;
      }
    }
    this.ringDebt = Math.min(this.ringDebt, 2);
    this.glow.visible = c.glow > 0.004;
    if (this.glow.visible) {
      this.glow.position.set(cx, cy);
      this.glow.tint = lerpColor(0xffffff, c.tint, 0.5);
      this.glow.scale.set((R * 0.55 * (0.3 + 0.7 * c.glow)) / 64);
      this.glow.alpha = c.glow;
    }
    this.flash.visible = c.flash > 0.004;
    this.flash.alpha = c.flash;
  }
}
