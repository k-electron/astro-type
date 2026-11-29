/**
 * PROTOTYPE (#199). The supermassive black hole at the galaxy's centre, where
 * Free Flight is: always open, shown at galaxy zoom only. It sits at world
 * (0, 0), in the galaxy's own tilted plane: a bulge of old warm stars, an
 * accretion disc turning the way the arms trail, the shadow, the lensed light
 * bent round it, and stars peeling off the arms' inner ends and swirling in.
 *
 * Everything costly (the disc, the lensing) is painted once into textures;
 * a frame only turns, moves and tints sprites. The scene draws it in its own
 * layer above the map, so the fall can swirl the map into it while it grows
 * over the view.
 */
import {
  type BLEND_MODES,
  Container,
  Sprite,
  type Text,
  type Texture,
} from 'pixi.js';
import { clamp01, smoothstep } from './camera';
import { GALAXY, thetaFor } from './path';
import { rng } from './textures';

/** Sizes in world units. */
export const HOLE = {
  /** The shadow's solid radius. */
  shadow: 90,
  /** The disc's outer radius (its texture is 500 px across the radius). */
  disc: 500,
  /** Where stars peel off the arms to fall in. */
  reach: 1250,
};

interface Infall {
  s: Sprite;
  r: number;
  a: number;
  r0: number;
  size: number;
}

export interface HoleTextures {
  disc: Texture;
  lens: Texture;
  shadow: Texture;
  glow: Texture;
  /** A soft ring that takes over from the lens's thin stroke as the fall magnifies it. */
  softRing: Texture;
}

export interface HoleFrame {
  /** Seconds and frame milliseconds. */
  t: number;
  dt: number;
  /** The hole's centre on screen, and screen pixels per world unit. */
  x: number;
  y: number;
  s: number;
  /** 0 on the map, 1 fallen in. */
  fall: number;
  alpha: number;
  /** How far the label shows (it goes with the galaxy's labels as you zoom in). */
  labelAlpha: number;
  /** Selected at galaxy zoom: the label says how to go in. */
  selected: boolean;
}

export class CentreHole {
  /** Screen space: the frame puts it at the hole's centre, scaled to the camera. */
  readonly root = new Container();
  /** Screen-space label (the scene puts it in its label layer). */
  readonly label = new Container();
  private readonly bulge: Sprite;
  private readonly bulgeWarm: Sprite;
  private readonly flat = new Container();
  private readonly disc: Sprite;
  private readonly discGlow: Sprite;
  private readonly shadow: Sprite;
  private readonly lens: Sprite;
  private readonly softRing: Sprite;
  private readonly infall: Infall[] = [];
  private readonly rand = rng(1234);
  private spin = 0;
  private readonly name: Text;
  private readonly sub: Text;
  private readonly hint: Text;
  /** 0..1, eased toward the pointer being over it. */
  hover = 0;
  hoverTarget = 0;
  /** A click's pulse (1, fading). */
  pulse = 0;

  constructor(
    tex: HoleTextures,
    labels: { name: Text; sub: Text; hint: Text },
  ) {
    const add = 'add' as BLEND_MODES;
    // The bulge: old, warm stars thick around the centre.
    this.bulge = new Sprite(tex.glow);
    this.bulge.anchor.set(0.5);
    this.bulge.tint = 0x8b5cf6;
    this.bulge.blendMode = add;
    this.bulge.scale.set(2300 / 64, (2300 / 64) * GALAXY.tilt);
    this.bulgeWarm = new Sprite(tex.glow);
    this.bulgeWarm.anchor.set(0.5);
    this.bulgeWarm.tint = 0xfde68a;
    this.bulgeWarm.blendMode = add;
    this.bulgeWarm.scale.set(1100 / 64, (1100 / 64) * GALAXY.tilt);
    // The galaxy's plane: turned like the arms, squashed by the tilt.
    const plane = new Container();
    plane.rotation = GALAXY.rotation;
    this.flat.scale.set(1, GALAXY.tilt);
    plane.addChild(this.flat);
    this.discGlow = new Sprite(tex.glow);
    this.discGlow.anchor.set(0.5);
    this.discGlow.tint = 0xfb923c;
    this.discGlow.blendMode = add;
    this.discGlow.scale.set((HOLE.disc * 1.5) / 64);
    this.discGlow.alpha = 0.5;
    this.disc = new Sprite(tex.disc);
    this.disc.anchor.set(0.5);
    this.disc.blendMode = add;
    this.disc.scale.set(HOLE.disc / 500);
    this.flat.addChild(this.discGlow, this.disc);
    for (let i = 0; i < 70; i++) {
      const s = new Sprite(tex.glow);
      s.anchor.set(0.5);
      s.blendMode = add;
      s.tint = [0xfde68a, 0xfff7ed, 0xf9a8d4, 0xc4b5fd, 0xfdba74][i % 5];
      const p: Infall = { s, r: 0, a: 0, r0: 0, size: 0 };
      this.spawn(p, true);
      this.infall.push(p);
      this.flat.addChild(s);
    }
    // The shadow: solid to its radius, soft beyond (texture solid to 46 px).
    this.shadow = new Sprite(tex.shadow);
    this.shadow.anchor.set(0.5);
    this.shadow.scale.set(HOLE.shadow / 46);
    // The lensed light, seen straight on (shadow at 100 px in the texture).
    this.lens = new Sprite(tex.lens);
    this.lens.anchor.set(0.5);
    this.lens.blendMode = add;
    this.lens.scale.set(HOLE.shadow / 100);
    // Its ring (216 px in a 512 texture, radius 256) on the photon ring (108 px per 100 of shadow).
    this.softRing = new Sprite(tex.softRing);
    this.softRing.anchor.set(0.5);
    this.softRing.blendMode = add;
    this.softRing.scale.set(((HOLE.shadow * 1.08) / 0.62 / 256) * 1);
    this.softRing.alpha = 0;
    this.root.addChild(
      this.bulge,
      this.bulgeWarm,
      plane,
      this.shadow,
      this.lens,
      this.softRing,
    );
    this.name = labels.name;
    this.sub = labels.sub;
    this.hint = labels.hint;
    this.sub.position.set(0, 17);
    this.hint.position.set(0, 33);
    this.label.addChild(this.name, this.sub, this.hint);
  }

  /** A star peels off one arm's inner end (or anywhere on the way in, at load). */
  private spawn(p: Infall, anywhere: boolean): void {
    const which = this.rand() < 0.5 ? 0 : 1;
    const r = HOLE.reach * (0.62 + this.rand() * 0.38);
    // The arm's angle at that radius, in the galaxy's plane (as `armPoint` has it).
    const armA = thetaFor(r) + which * Math.PI + GALAXY.spin;
    p.r0 = r;
    p.r = anywhere ? 200 + this.rand() * (r - 200) : r;
    p.a = armA + (this.rand() - 0.5) * 0.5 - (anywhere ? this.wind(r, p.r) : 0);
    p.size = 2 + this.rand() ** 2 * 3.5;
  }

  /** How far a star turns falling from r0 to r: it follows the arm's own wind, tighter near the hole. */
  private wind(r0: number, r: number): number {
    return (Math.log(r0 / r) / GALAXY.b) * 0.55;
  }

  /** The hole's radius on screen that takes a click. */
  hitRadius(s: number): number {
    return Math.max(34, HOLE.disc * s * 0.8);
  }

  update(f: HoleFrame): void {
    const { t, dt, fall: k } = f;
    this.hover += (this.hoverTarget - this.hover) * (1 - Math.exp(-dt / 90));
    this.pulse = Math.max(0, this.pulse - dt / 500);
    const pop =
      this.pulse > 0 ? 0.25 * Math.sin(Math.PI * (1 - this.pulse)) : 0;
    // The fall: it swells over the whole view, the disc fading before it coarsens.
    const grow =
      1 + 3 * smoothstep(0, 0.55, k) + 75 * smoothstep(0.45, 1, k) ** 2;
    this.root.position.set(f.x, f.y);
    this.root.scale.set(f.s * grow * (1 + 0.08 * this.hover + pop));
    this.root.alpha = f.alpha;
    this.root.visible = f.alpha > 0.003;
    this.spin += (dt / 1000) * (0.35 + k * k * 14);
    // Turning the way the arms trail (the angle falls).
    this.disc.rotation = -this.spin;
    const disc = 1 - smoothstep(0.55, 0.9, k);
    this.disc.alpha = (0.95 + 0.25 * this.hover) * disc;
    this.discGlow.alpha = (0.4 + 0.08 * Math.sin(t * 1.3)) * disc;
    // The photon ring stays longest: falling in, you pass through it, a ring
    // of light rushing out past the edges of the view.
    // The thin ring hands over to a soft one before it is magnified enough
    // to show its pixels.
    this.lens.alpha =
      (0.9 + 0.1 * Math.sin(t * 2.1)) * (1 - smoothstep(0.12, 0.3, k));
    this.softRing.alpha =
      1.4 * smoothstep(0.1, 0.3, k) * (1 - smoothstep(0.8, 0.96, k));
    this.softRing.visible = this.softRing.alpha > 0.003;
    const glow = 1 - smoothstep(0.35, 0.6, k);
    this.bulge.alpha = (0.32 + 0.15 * this.hover) * glow;
    this.bulgeWarm.alpha = (0.3 + 0.05 * Math.sin(t * 0.9)) * glow;
    // Stars swirling in, faster the closer they get; quicker still in the fall.
    const fast = 1 + 10 * k * k;
    const px = f.s * grow;
    for (const p of this.infall) {
      const vr = (40 + 26000 / p.r) * fast;
      const dr = (vr * dt) / 1000;
      p.a -= (dr / (GALAXY.b * p.r)) * 0.55;
      p.r -= dr;
      if (p.r < HOLE.disc * 0.36) this.spawn(p, false);
      p.s.position.set(Math.cos(p.a) * p.r, Math.sin(p.a) * p.r);
      const life = clamp01((p.r0 - p.r) / (p.r0 * 0.18));
      const near = 1 - smoothstep(HOLE.disc * 0.36, HOLE.disc * 0.55, p.r);
      const scr = (p.size * (1 + near)) / 64 / Math.max(px, 1e-4);
      p.s.scale.set(scr, scr / GALAXY.tilt);
      p.s.alpha = life * (0.55 + 0.45 * near) * (1 - smoothstep(0.3, 0.55, k));
    }
    // The label: with the galaxy's labels, gone as the fall begins.
    const la = f.labelAlpha * (1 - smoothstep(0, 0.2, k));
    this.label.visible = la > 0.01;
    if (this.label.visible) {
      this.label.alpha = la * (f.selected ? 1 : 0.86);
      this.hint.visible = f.selected;
      this.hint.alpha = 0.75 + 0.25 * Math.sin(t * 3);
      const below = HOLE.disc * GALAXY.tilt * f.s * 0.95 + 10;
      this.label.position.set(Math.round(f.x), Math.round(f.y + below));
    }
  }
}
