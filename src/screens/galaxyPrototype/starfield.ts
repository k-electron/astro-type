/**
 * PROTOTYPE (#199). The space the ship flies through, behind and in front of
 * the map: a far star tile, three cycling star layers, drifting nebulae and
 * motion streaks. Each star layer is one pre-painted tile drawn by a
 * TilingSprite; a frame only sets its scale, offset and alpha.
 *
 * The cycling layers make a zoom feel like flight: each layer grows with the
 * zoom, fades in small and out big, and wraps round, so stars keep streaming
 * past however far you fly. Panning moves nearer (bigger) layers faster.
 *
 * Second iteration: `flow` streams the cycling layers forward without moving
 * the camera (a Run's speed: faster with the Multiplier, fastest in
 * Overdrive), `panHold` stops the layers sliding while the jump drive moves
 * the camera across the galaxy inside its tunnel, and `setLook` blends the
 * map's own space toward a Run's equipped Backdrop.
 */
import {
  type BLEND_MODES,
  Container,
  Sprite,
  TilingSprite,
  type Texture,
} from 'pixi.js';
import type { BackdropId } from '../../game/schemas';
import { BACKDROPS } from '../backdrops';
import type { Camera } from './camera';
import { clamp01, smoothstep } from './camera';
import {
  auroraTexture,
  glowTexture,
  nebulaTexture,
  rng,
  starTile,
  streakTexture,
  vignetteTexture,
} from './textures';

/**
 * How the space looks: the map's own, or a Run's Backdrop (the Hangar's
 * cosmetic, "the space the stars drift in"). Multipliers on the map's look.
 */
export interface SkyLook {
  /** The near, streaming stars and the far ones. */
  stars: number;
  far: number;
  nebula: number;
  /** The Aurora's ribbons, the Deep Void's vignette and its violet glow below. */
  aurora: number;
  vignette: number;
  violet: number;
}

export const MAP_LOOK: SkyLook = {
  stars: 1,
  far: 1,
  nebula: 1,
  aurora: 0,
  vignette: 0,
  violet: 0,
};

/**
 * A Backdrop's look in the map's own star field: its star count and
 * brightness (from the real `BACKDROPS` table) set how many stars show, and
 * its ambient layer is drawn from textures painted once (Nebula's clouds are
 * the map's nebulae, brighter; Aurora's ribbons; Deep Void's vignette).
 */
export function backdropLook(id: BackdropId): SkyLook {
  const b = BACKDROPS[id];
  const density = b.stars / BACKDROPS.STARFIELD.stars;
  const stars = b.starAlpha * (0.35 + 0.65 * density);
  switch (id) {
    case 'NEBULA':
      return { ...MAP_LOOK, stars, far: stars, nebula: 1.7 };
    case 'AURORA':
      return { ...MAP_LOOK, stars, far: stars, nebula: 0.35, aurora: 1 };
    case 'DEEP_VOID':
      return {
        stars,
        far: stars * 0.6,
        nebula: 0,
        aurora: 0,
        vignette: 1,
        violet: 1,
      };
    default:
      return { ...MAP_LOOK, nebula: 0.55 };
  }
}

function mixLook(a: SkyLook, b: SkyLook, t: number): SkyLook {
  const m = (x: number, y: number) => x + (y - x) * t;
  return {
    stars: m(a.stars, b.stars),
    far: m(a.far, b.far),
    nebula: m(a.nebula, b.nebula),
    aurora: m(a.aurora, b.aurora),
    vignette: m(a.vignette, b.vignette),
    violet: m(a.violet, b.violet),
  };
}

const CYCLE = Math.log(3);
const LAYERS = 3;
/** How much of the zoom the cycling layers follow. */
const ZOOM_FOLLOW = 1.05;
/** Screen pan of a layer, per screen pixel of world pan, per unit of its scale. */
const PAN_DEPTH = 0.09;
const STREAKS = 56;

interface Streak {
  sprite: Sprite;
  x: number;
  y: number;
}

export class StarField {
  readonly back = new Container();
  readonly front = new Container();
  private readonly far: TilingSprite;
  private readonly layers: {
    sprite: TilingSprite;
    ox: number;
    oy: number;
    phase: number;
  }[] = [];
  private farOx = 0;
  private farOy = 0;
  private readonly nebulae = new Container();
  private nebOx = 0;
  private nebOy = 0;
  private readonly streaks: Streak[] = [];
  private readonly rand = rng(909);
  private readonly dpr: number;
  /** Extra forward travel of the cycling layers, in log-zoom units (wraps). */
  private flowLog = 0;
  /** 0 the layers follow the camera's pan; 1 they hold still (the jump's tunnel). */
  panHold = 0;
  private look: SkyLook = MAP_LOOK;
  private readonly aurora: Sprite;
  private readonly violet: Sprite;
  private readonly vignette: Sprite;

  constructor(dpr: number, refScale: number) {
    this.dpr = dpr;
    this.refScale = refScale;
    const size = dpr >= 1.5 ? 2048 : 1024;
    const k = size / 1024;
    this.far = new TilingSprite({
      texture: starTile({
        seed: 1,
        size,
        count: Math.round(1500 * k * k),
        rMin: 0.35,
        rMax: 0.9,
        alphaMin: 0.15,
        alphaMax: 0.55,
        flares: 0,
        dpr,
      }),
      width: 100,
      height: 100,
    });
    this.aurora = new Sprite(auroraTexture());
    this.aurora.blendMode = 'add' as BLEND_MODES;
    this.aurora.visible = false;
    this.violet = new Sprite(glowTexture());
    this.violet.anchor.set(0.5);
    this.violet.tint = 0x6d28d9;
    this.violet.blendMode = 'add' as BLEND_MODES;
    this.violet.visible = false;
    this.vignette = new Sprite(vignetteTexture());
    this.vignette.visible = false;
    this.back.addChild(this.far, this.nebulae, this.aurora, this.violet);
    for (let i = 0; i < LAYERS; i++) {
      const sprite = new TilingSprite({
        texture: starTile({
          seed: 10 + i,
          size,
          count: Math.round(170 * k * k),
          rMin: 0.55,
          rMax: 1.7,
          alphaMin: 0.45,
          alphaMax: 1,
          flares: 0.025,
          dpr,
        }),
        width: 100,
        height: 100,
      });
      sprite.blendMode = 'add' as BLEND_MODES;
      this.layers.push({
        sprite,
        ox: 300 * i,
        oy: 170 * i,
        phase: (i * CYCLE) / LAYERS,
      });
      this.back.addChild(sprite);
    }
    this.back.addChild(this.vignette);
    // Nebulae: big soft clouds in the palette, a little nearer than the far stars.
    const tex: Texture[] = [
      nebulaTexture(5),
      nebulaTexture(6),
      nebulaTexture(7),
    ];
    const colors = [0x6366f1, 0xa855f7, 0x0ea5e9, 0xec4899, 0x14b8a6, 0x4f46e5];
    const r = rng(42);
    for (let i = 0; i < 16; i++) {
      const s = new Sprite(tex[i % 3]);
      s.anchor.set(0.5);
      s.tint = colors[i % colors.length];
      s.alpha = 0.55 + r() * 0.35;
      s.blendMode = 'add' as BLEND_MODES;
      s.position.set((r() - 0.5) * 4200, (r() - 0.5) * 2600);
      s.scale.set((2.2 + r() * 2.2) * (r() < 0.5 ? 1 : -1), 1.6 + r() * 1.8);
      s.rotation = r() * Math.PI;
      this.nebulae.addChild(s);
    }
    const streak = streakTexture();
    for (let i = 0; i < STREAKS; i++) {
      const sprite = new Sprite(streak);
      sprite.anchor.set(1, 0.5);
      sprite.blendMode = 'add' as BLEND_MODES;
      sprite.tint = [0xffffff, 0xa5f3fc, 0xc4b5fd, 0x7dd3fc][i % 4];
      sprite.alpha = 0;
      this.streaks.push({
        sprite,
        x: (this.rand() - 0.5) * 1600,
        y: (this.rand() - 0.5) * 1000,
      });
      this.front.addChild(sprite);
    }
  }

  private readonly refScale: number;

  /** Blend the map's look toward `look` by `mix` (0 the map's own, 1 the look). */
  setLook(look: SkyLook, mix: number): void {
    this.look = mix <= 0 ? MAP_LOOK : mixLook(MAP_LOOK, look, clamp01(mix));
  }

  resize(w: number, h: number): void {
    this.vignette.width = w;
    this.vignette.height = h;
    this.aurora.width = w * 1.25;
    this.aurora.height = h * 0.62;
    this.violet.scale.set((Math.max(w, h) * 0.6) / 64, (h * 0.5) / 64);
    this.far.width = w;
    this.far.height = h;
    for (const l of this.layers) {
      l.sprite.width = w;
      l.sprite.height = h;
    }
  }

  /**
   * Follow the camera from `prev` to `cam` this frame. `vc` is the view's
   * centre on screen, `dt` the frame's milliseconds.
   */
  update(
    cam: Camera,
    prev: Camera,
    vc: { x: number; y: number },
    w: number,
    h: number,
    dt: number,
    /** Extra forward travel this frame, in log-zoom units (a Run's speed). */
    flow = 0,
  ): void {
    // World pan this frame, in screen pixels at the current scale.
    const hold = 1 - clamp01(this.panHold);
    const panX = (cam.x - prev.x) * cam.s * hold;
    const panY = (cam.y - prev.y) * cam.s * hold;
    const logS = Math.log(cam.s / this.refScale);
    this.flowLog = (this.flowLog + flow) % (CYCLE * 64);
    const look = this.look;

    this.farOx += panX * 0.025;
    this.farOy += panY * 0.025;
    const farM = Math.exp(logS * 0.06);
    this.far.tileScale.set(farM / this.dpr);
    this.far.alpha = look.far;
    this.far.tilePosition.set(
      vc.x - this.farOx * farM,
      vc.y - this.farOy * farM,
    );

    for (const l of this.layers) {
      const cyc =
        (((logS * ZOOM_FOLLOW + this.flowLog + l.phase) % CYCLE) + CYCLE) %
        CYCLE;
      const frac = cyc / CYCLE;
      const m = Math.exp(cyc);
      l.ox += panX * PAN_DEPTH;
      l.oy += panY * PAN_DEPTH;
      l.sprite.tileScale.set(m / this.dpr);
      l.sprite.tilePosition.set(vc.x - l.ox * m, vc.y - l.oy * m);
      l.sprite.alpha = Math.sin(Math.PI * frac) ** 0.8 * look.stars;
    }

    // Nebulae: a deep layer that follows half the zoom.
    const nm = 0.32 * Math.exp(logS * 0.45);
    this.nebOx += (panX * 0.3) / nm;
    this.nebOy += (panY * 0.3) / nm;
    this.nebulae.scale.set(nm);
    this.nebulae.position.set(vc.x - this.nebOx * nm, vc.y - this.nebOy * nm);
    this.nebulae.alpha =
      (0.55 + 0.45 * smoothstep(0, 2.2, logS)) * Math.min(1.8, look.nebula);
    this.nebulae.visible = this.nebulae.alpha > 0.003;
    // A Backdrop's own layer: Aurora's ribbons sway across the top, Deep
    // Void's vignette closes in with a violet glow breathing below.
    const tt = performance.now() / 1000;
    this.aurora.visible = look.aurora > 0.003;
    if (this.aurora.visible) {
      this.aurora.alpha = look.aurora * (0.8 + 0.2 * Math.sin(tt * 0.7));
      this.aurora.position.set(
        -w * 0.125 + Math.sin(tt * 0.23) * w * 0.08,
        // Across the middle, where the Action Deck's stage lets it show.
        h * 0.3 + Math.sin(tt * 0.31) * 10,
      );
    }
    this.violet.visible = look.violet > 0.003;
    if (this.violet.visible) {
      this.violet.position.set(w / 2, h * 1.02);
      this.violet.alpha = look.violet * (0.32 + 0.1 * Math.sin(tt * 0.6));
    }
    this.vignette.visible = look.vignette > 0.003;
    this.vignette.alpha = look.vignette;

    // Streaks: the world's own flow on screen this frame, drawn as motion blur.
    const per = 16.67 / Math.max(1, dt);
    const R = Math.hypot(w, h) * 0.6;
    const ratio = cam.s / prev.s;
    for (const st of this.streaks) {
      // A point at screen offset (x, y) from the centre: its world point, then where that is now.
      const wx = prev.x + st.x / prev.s;
      const wy = prev.y + st.y / prev.s;
      const nx = (wx - (prev.x + (cam.x - prev.x) * hold)) * cam.s;
      const ny = (wy - (prev.y + (cam.y - prev.y) * hold)) * cam.s;
      const fx = nx - st.x;
      const fy = ny - st.y;
      const speed = Math.hypot(fx, fy) * per;
      st.x = nx;
      st.y = ny;
      const d = Math.hypot(st.x, st.y);
      if (d > R) {
        const a = this.rand() * Math.PI * 2;
        const rr = (0.1 + this.rand() * 0.6) * R;
        st.x = Math.cos(a) * rr;
        st.y = Math.sin(a) * rr;
      } else if (ratio < 0.999 && d < 30) {
        const a = this.rand() * Math.PI * 2;
        const rr = (0.7 + this.rand() * 0.3) * R;
        st.x = Math.cos(a) * rr;
        st.y = Math.sin(a) * rr;
      }
      const s = st.sprite;
      const a = smoothstep(4, 20, speed) * 0.38;
      s.alpha = a;
      s.visible = a > 0.01;
      if (!s.visible) continue;
      s.position.set(vc.x + st.x, vc.y + st.y);
      s.rotation = Math.atan2(fy, fx);
      s.scale.set(
        clamp01((speed * 2.2) / 128) * 1.6,
        0.35 + 0.35 * clamp01(speed / 30),
      );
    }
  }
}
