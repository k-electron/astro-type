/**
 * PROTOTYPE (#199). The Galaxy Map as a place: one PixiJS Application, full
 * window, drawn from textures painted once at load. A plain object outside
 * React; the React overlays (HUD, card, Co-pilot bubble) read its `ui`
 * snapshot and pin themselves to `anchor()` each frame.
 *
 * Layers, bottom to top: the star field and nebulae, the galaxy's haze, the
 * world (routes, orbits, stars, planets, the moon), the motion streaks, the
 * screen-space labels and reticle, the black hole at the galaxy's centre (its
 * own layer, so the fall can swirl the map into it), the dim (for panels over
 * the map), the warp (speed streaks, tunnel, flash), the fixed chrome (the
 * Co-pilot portrait) and the fade.
 *
 * Second iteration: the route runs from the galaxy's outer swirl inwards; the
 * black hole (Free Flight) is the galaxy's heart, shown and reachable at
 * galaxy zoom only; a Run's speed (Multiplier, Overdrive) streams the stars
 * and its Backdrop tints them; the jump drive blazes through hyperspace.
 *
 * Every camera move goes through `transitions`, so input is dropped while it
 * plays. Part 2 adds its transitions (Run, Debrief, Hangar, Analytics, Free
 * Flight, Pause) as more sequences on the same runner, and dims the map under
 * its panels with `dimTo`.
 */
import {
  Application,
  type BLEND_MODES,
  Container,
  GlobalResourceRegistry,
  Graphics,
  Sprite,
  Text,
  Texture,
  type TextStyleOptions,
} from 'pixi.js';
import {
  type Camera,
  clamp01,
  copyCamera,
  ease,
  flightPath,
  jumpPath,
  smoothstep,
} from './camera';
import {
  armPoint,
  GALAXY_BOUNDS,
  SECTORS,
  type Sector,
  type Waypoint,
  WAYPOINTS,
  waypoint,
} from './path';
import {
  type ChipAction,
  type CopilotLine,
  focusWaypoint,
  frontierSector,
  type Profile,
  SCENARIOS,
  SCENARIO_NAMES,
  sectorOpen,
  sectorStars,
  waypointOpen,
} from './scenarios';
import type { BackdropId } from '../../game/schemas';
import { BACKDROPS } from '../backdrops';
import { CentreHole } from './blackHole';
import { sounds } from './sound';
import { backdropLook, StarField } from './starfield';
import {
  discTexture,
  galaxyTextures,
  glowTexture,
  holeDiscTexture,
  holeTexture,
  lensTexture,
  softRingTexture,
  streakTexture,
  holoFaceTexture,
  holoFrameTexture,
  lockTexture,
  moonTexture,
  PLANET_LOOKS,
  PLANET_R,
  planetTexture,
  RING_LOOKS,
  reticleTexture,
  ringTexture,
  pulseTexture,
  spikesTexture,
  starPipTexture,
  sunTexture,
  trailTexture,
} from './textures';
import { FrameMeter, Transitions } from './transitions';
import { Warp, WARP_OFF, type WarpControls } from './warp';

export const HUD_H = 46;
export const COPILOT_SIZE = 84;
export const COPILOT_LEFT = 16;
export function copilotBottom(chrome: boolean): number {
  return chrome ? 66 : 20;
}

export type Zoom = 'galaxy' | 'system';

/** The Waypoint card's width (the card pins to the right of the Waypoint, or left). */
export const CARD_W = 268;
/** About how tall the card is, for framing. */
const CARD_H = 300;
/** How the card hangs beside its Waypoint: centred on it, mostly below it, or mostly above it (the share of the card above the Waypoint). */
type CardHang = 'mid' | 'low' | 'high';
const HANG: Record<CardHang, number> = { mid: 0.5, low: 0.17, high: 0.83 };

/** Where the Debrief panel sits: right of the Co-pilot's bubble, under the HUD. */
export function debriefBox(
  W: number,
  chrome: boolean,
): { left: number; width: number; top: number; bottom: number } {
  const left0 = COPILOT_LEFT + COPILOT_SIZE + 12 + Math.min(370, W - 140) + 22;
  const avail = W - left0 - 22;
  const width = Math.min(1120, avail);
  return {
    left: left0 + (avail - width) / 2,
    width,
    top: HUD_H + 14,
    bottom: chrome ? 62 : 18,
  };
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
function overlaps(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}
function inside(a: Box, b: Box): boolean {
  return a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;
}

export interface Gauge {
  sector: number;
  stars: number;
  gate: number | null;
  max: number;
  cells: number;
  /** The gate was just reached: the gauge flashes. */
  charged: boolean;
}

export interface UiState {
  scenario: string;
  profile: Profile;
  zoom: Zoom;
  sector: number;
  waypoint: number;
  busy: boolean;
  cardShown: boolean;
  copilot: CopilotLine | null;
  copilotId: number;
  gauge: Gauge;
  toast: { text: string; id: number } | null;
  /** Sector whose opening hasn't played yet (sector-opens). */
  hidden?: number;
  starOverride: Record<number, number>;
  droppedKeys: number;
  /** At galaxy zoom, the black hole at the centre is selected (not a system). */
  hole: boolean;
}

/** Part 2: what a Run tells the map's space (its speed and Backdrop). */
export interface RunFeed {
  multiplier: number;
  overdrive: boolean;
  backdrop: BackdropId;
}

/** Part 2: what the scene asks of the journey (the places beyond the map). */
export interface SceneHooks {
  /** A chip or [Fly] asks for a Run of Waypoint `n`. */
  launch(n: number, mode: 'waypoint' | 'detour'): void;
  /** A chip asks to close the Debrief. */
  closeDebrief(): void;
  /** The black hole was clicked (or chosen) at galaxy zoom. */
  freeFlight(): void;
  /** The Run playing now, if any: its speed and Backdrop (read each frame). */
  runFeed(): RunFeed | null;
  /** A scenario was loaded (or the first one): the journey resets, then opens it. */
  scenarioLoaded(): void;
  /** Who owns the keys now: the map, the Debrief over it, or the place on top (`pass`). */
  keyMode(): 'map' | 'debrief' | 'pass';
}

/**
 * PixiJS 8.23 keeps its pools (draw batches among them) global, one set for
 * every renderer on the page, and destroying a renderer with its global
 * resources (the Action Deck does, when its session is made again) destroys
 * every batch the pools ever handed out: the map's in-use ones too. The map
 * then throws on its next frame, every frame, and draws nothing. With two
 * renderers living on one page, the prototype keeps the pools: a release
 * only counts. (A finding for the spec: how the map and the deck share
 * PixiJS.)
 */
let pixiReleases = 0;
if (!(GlobalResourceRegistry as { kept?: boolean }).kept) {
  (GlobalResourceRegistry as { kept?: boolean }).kept = true;
  GlobalResourceRegistry.release = () => {
    pixiReleases++;
  };
}

const FONT_UI = 'Inter, ui-sans-serif, system-ui, sans-serif';
/** A step between Waypoints (or systems): about half a second with the card. */
const GLIDE_MS = 430;
/** Zooming between the galaxy and a star system: about a second with the card. */
const ZOOM_MS = 820;
/** The jump drive (a Sector opening): charge, hyperspace, burst out. */
const JUMP_MS = 2500;
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';
const LOCKED_TINT = 0x475569;

interface SystemView {
  sector: Sector;
  root: Container;
  glow: Sprite;
  sun: Sprite;
  spikes: Sprite;
  beacon: Sprite;
  orbits: Graphics;
  route: Graphics;
  label: Container;
  name: Text;
  sub: Text;
  hint: Text;
  lock: Sprite;
  lit: number;
  litTarget: number;
}

interface WaypointView {
  w: Waypoint;
  planet: Sprite;
  glow: Sprite;
  label: Container;
  name: Text;
  pips: Sprite[];
  lock: Sprite;
  lit: number;
  litTarget: number;
  /** A pop on a pip when a Star arrives. */
  pop: number;
}

function text(
  str: string,
  size: number,
  weight: string,
  fill: string | number,
  dpr: number,
  extra: Partial<TextStyleOptions> = {},
): Text {
  const t = new Text({
    text: str,
    style: {
      fontFamily: FONT_UI,
      fontSize: size,
      fontWeight: weight as TextStyleOptions['fontWeight'],
      fill,
      dropShadow: {
        alpha: 0.9,
        angle: 0,
        blur: 4,
        color: '#020617',
        distance: 0,
      },
      ...extra,
    },
    resolution: dpr,
  });
  t.anchor.set(0.5, 0);
  t.roundPixels = true;
  return t;
}

/** Change a label's colour only if it changes: each change paints its texture again. */
function setFill(t: Text, fill: string): void {
  if (t.style.fill !== fill) t.style.fill = fill;
}
function setText(t: Text, str: string): void {
  if (t.text !== str) t.text = str;
}

function lerpColor(a: number, b: number, t: number): number {
  const ch = (sh: number) =>
    Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export class GalaxyScene {
  readonly transitions = new Transitions();
  readonly meter = new FrameMeter();
  private app: Application | null = null;
  private destroyed = false;
  private dpr = Math.min(2, window.devicePixelRatio || 1);
  private W = window.innerWidth;
  private H = window.innerHeight;
  readonly chrome: boolean;

  // Layers
  private stars!: StarField;
  private readonly galaxyLayer = new Container();
  private readonly world = new Container();
  private readonly orbitLayer = new Container();
  private readonly routeLayer = new Container();
  private readonly systemLayer = new Container();
  private readonly moonBack = new Container();
  private readonly planetLayer = new Container();
  private readonly moonFront = new Container();
  private readonly fxLayer = new Container();
  private readonly labelLayer = new Container();
  private readonly screenFx = new Container();
  private readonly dim = new Graphics();
  /** The black hole at the galaxy's centre, above the map so the fall can swirl the map into it. */
  private readonly holeLayer = new Container();
  /** Speed streaks, the jump's tunnel and flash, above the dim. */
  private warp!: Warp;
  /** What the warp shows when a transition (the jump) drives it; null: a Run's speed does. */
  private warpFx: WarpControls | null = null;
  private readonly chromeLayer = new Container();
  private readonly fade = new Graphics();
  /** Part 2: holds every map layer, so the fall into the black hole can swirl them as one. */
  private readonly mapRoot = new Container();
  /** Part 2: 0 on the map, 1 dived into a Waypoint (the world fades, the stars stay). */
  diveFade = 0;
  /** Part 2: 0 on the map, 1 fallen into the black hole. */
  fall = 0;
  /** Part 2: the Co-pilot portrait's and black hole's alpha (they leave for the Run and the places). */
  chromeAlpha = 1;
  holeAlpha = 1;
  /** A Run's space: 0 the map's own, 1 the Run's (its Backdrop, its speed). The journey eases it. */
  runSky = 0;
  /** The whole map's alpha (out of the black hole into a Free Flight Run, the stars rise out of the dark). */
  mapAlpha = 1;
  /** A Run's speed now, eased: forward travel (log-zoom a second) and warp streaks (0..1). */
  private runSpeed = 0;
  private runWarp = 0;
  /** Debug: force the Run's Multiplier, Overdrive or Backdrop (null follows the real Run). */
  private forced: {
    multiplier: number | null;
    overdrive: boolean | null;
    backdrop: BackdropId | null;
  } = { multiplier: null, overdrive: null, backdrop: null };
  /** Part 2: a slow drift forward while a Run plays behind the deck (0 = none). */
  drift = 0;
  /** Part 2: the moon leaving its Waypoint (0..1). */
  private moonLeave = 0;
  hooks: SceneHooks | null = null;
  private galaxyRoute = new Graphics();
  private haze!: Sprite;
  private dust!: Sprite;
  private reticle!: Sprite;
  private reticleGlow!: Sprite;
  private reticleState = { x: 0, y: 0, r: 30, a: 0 };

  // Content
  private systems: SystemView[] = [];
  private waypoints: WaypointView[] = [];
  private moon: {
    root: Container;
    orbit: Container;
    trail: Sprite;
    body: Sprite;
    glow: Sprite;
    pips: Sprite[];
    label: Text;
    w: Waypoint;
    angle: number;
  } | null = null;
  private badges: { w: Waypoint; root: Container; pop?: number }[] = [];
  private chainMarks: { a: Waypoint; b: Waypoint; t: Text }[] = [];
  private pulses: {
    sprite: Sprite;
    age: number;
    life: number;
    size: number;
    wx: number;
    wy: number;
  }[] = [];

  // The black hole at the centre, and the chrome
  private hole!: CentreHole;
  private copilot!: {
    root: Container;
    frame: Sprite;
    ring: Sprite;
    face: Sprite;
    bars: Sprite[];
    speakUntil: number;
  };

  // Textures
  private tex!: Record<string, Texture>;
  private planetTex: Texture[] = [];
  private ringTex: Texture[] = [];

  // Camera
  camera: Camera = { x: 0, y: 0, s: 0.1 };
  private prevCamera: Camera = { x: 0, y: 0, s: 0.1 };
  private fadeAlpha = 1;
  private dimAlpha = 0;
  private time = 0;
  private last = performance.now();
  private lastCallback = performance.now();
  private lastWork = 0;
  private raf = 0;

  // State
  ui!: UiState;
  private listeners = new Set<() => void>();
  private frameListeners = new Set<() => void>();
  private drag: { x: number; y: number; cam: Camera; moved: boolean } | null =
    null;
  private wheelAcc = 0;
  private wheelTimer = 0;
  private toastId = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    scenario: string,
    opts: { chrome: boolean },
  ) {
    this.chrome = opts.chrome;
    this.ui = this.freshUi(scenario);
    // For recording: `?overdrive=1` holds every Run in Overdrive, `?multiplier=3`
    // holds its Multiplier, `?backdrop=NEBULA` gives its space that Backdrop.
    const q = new URLSearchParams(window.location.search);
    if (q.get('overdrive') === '1') this.forced.overdrive = true;
    const m = Number(q.get('multiplier'));
    if (m >= 1 && m <= 4) this.forced.multiplier = m;
    const b = q.get('backdrop');
    if (b && b in BACKDROPS) this.forced.backdrop = b as BackdropId;
    void this.start();
  }

  // ---------- Store for React ----------

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getUi = (): UiState => this.ui;
  onFrame(fn: () => void): () => void {
    this.frameListeners.add(fn);
    return () => this.frameListeners.delete(fn);
  }
  private set(patch: Partial<UiState>): void {
    this.ui = { ...this.ui, ...patch };
    for (const l of this.listeners) l();
  }

  private freshUi(scenario: string): UiState {
    const profile = SCENARIOS[scenario] ?? SCENARIOS['first-open'];
    const hidden = profile.sectorOpens?.sector;
    const starOverride: Record<number, number> = {};
    if (profile.sectorOpens)
      starOverride[profile.sectorOpens.gain.waypoint] =
        profile.sectorOpens.gain.from;
    const ui: UiState = {
      scenario: SCENARIOS[scenario] ? scenario : 'first-open',
      profile,
      zoom: 'galaxy',
      sector: waypoint(profile.current).sector,
      waypoint: profile.current,
      busy: true,
      cardShown: false,
      copilot: null,
      copilotId: 0,
      gauge: {
        sector: 0,
        stars: 0,
        gate: null,
        max: 0,
        cells: 0,
        charged: false,
      },
      toast: null,
      hidden,
      starOverride,
      droppedKeys: 0,
      hole: false,
    };
    ui.gauge = this.gaugeFor(ui);
    return ui;
  }

  /** The Stars a Waypoint shows now (a just-earned Star arrives later in sector-opens). */
  starsShown(n: number, ui = this.ui): number {
    return ui.starOverride[n] ?? ui.profile.stars[n] ?? 0;
  }

  private shownProfile(ui = this.ui): Profile {
    if (Object.keys(ui.starOverride).length === 0) return ui.profile;
    return {
      ...ui.profile,
      stars: { ...ui.profile.stars, ...ui.starOverride },
    };
  }

  private gaugeFor(ui: UiState): Gauge {
    const p = this.shownProfile(ui);
    const sector = frontierSector(p, ui.hidden);
    const next = SECTORS[sector + 1];
    let cells = 0;
    for (let i = 1; i <= sector; i++) if (sectorOpen(p, i, ui.hidden)) cells++;
    return {
      sector,
      stars: sectorStars(p, sector),
      gate: next ? (next.gate ?? null) : null,
      max: SECTORS[sector].maxStars,
      cells,
      charged: false,
    };
  }

  isOpen(n: number): boolean {
    return waypointOpen(this.shownProfile(), n, this.ui.hidden);
  }
  isSectorOpen(i: number): boolean {
    return sectorOpen(this.shownProfile(), i, this.ui.hidden);
  }

  // ---------- Start ----------

  private async start(): Promise<void> {
    await Promise.all([
      document.fonts.load(`600 13px Inter`),
      document.fonts.load(`500 11px "JetBrains Mono"`),
    ]).catch(() => {});
    const app = new Application();
    await app.init({
      canvas: this.canvas,
      width: this.W,
      height: this.H,
      resolution: this.dpr,
      autoDensity: true,
      antialias: true,
      background: '#020617',
      autoStart: false,
      preference: 'webgl',
    });
    if (this.destroyed) {
      app.destroy(false, { children: true });
      return;
    }
    app.ticker.stop();
    this.app = app;
    this.buildTextures();
    this.buildStatic();
    this.buildContent();
    this.layout();
    // Everything costly reaches the GPU now, before the first frame shows.
    this.warmAll();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKey, true);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.installDebug();
    this.last = performance.now();
    this.lastCallback = this.last;
    // The transitions' clock starts now, not when the scene was made.
    this.transitions.step(this.last, 0, 0);
    this.raf = requestAnimationFrame(this.loop);
    if (this.hooks) this.hooks.scenarioLoaded();
    else void this.opening();
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.transitions.cancelAll();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKey, true);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    const w = window as unknown as { __galaxy?: unknown };
    if (w.__galaxy) delete w.__galaxy;
    this.app?.destroy(false, { children: true, texture: true });
    this.app = null;
  }

  private buildTextures(): void {
    this.tex = {
      glow: glowTexture(),
      disc: discTexture(),
      ring: ringTexture(3),
      pulse: pulseTexture(),
      sun: sunTexture(),
      spikes: spikesTexture(),
      moon: moonTexture(),
      trail: trailTexture(),
      hole: holeTexture(),
      holeDisc: holeDiscTexture(),
      lens: lensTexture(),
      softRing: softRingTexture(),
      streak: streakTexture(),
      reticle: reticleTexture(),
      pip: starPipTexture(),
      lock: lockTexture(),
      holoFrame: holoFrameTexture(),
      holoFace: holoFaceTexture(),
    };
    this.planetTex = PLANET_LOOKS.map(planetTexture);
    this.ringTex = RING_LOOKS.map(planetTexture);
  }

  /** What doesn't change with the scenario: space, the galaxy, the chrome. */
  private buildStatic(): void {
    const app = this.app;
    if (!app) return;
    this.stars = new StarField(this.dpr, this.galaxyScale());
    // The galaxy's haze and dust, in world space, painted once along the same arms the systems sit on.
    const size = 2048;
    const span = Math.max(GALAXY_BOUNDS.w, GALAXY_BOUNDS.h) * 1.25;
    const worldPerPx = span / size;
    const toTex = (p: { x: number; y: number }) => ({
      x: size / 2 + p.x / worldPerPx,
      y: size / 2 + p.y / worldPerPx,
    });
    const { haze, dust } = galaxyTextures(size, armPoint, toTex, worldPerPx);
    this.haze = new Sprite(haze);
    this.dust = new Sprite(dust);
    for (const s of [this.haze, this.dust]) {
      s.anchor.set(0.5);
      s.scale.set(worldPerPx);
      s.blendMode = 'add' as BLEND_MODES;
    }
    this.galaxyLayer.addChild(this.haze, this.dust);

    this.world.addChild(
      this.routeLayer,
      this.orbitLayer,
      this.systemLayer,
      this.moonBack,
      this.planetLayer,
      this.moonFront,
      this.fxLayer,
    );
    this.reticleGlow = new Sprite(this.tex.glow);
    this.reticleGlow.anchor.set(0.5);
    this.reticleGlow.tint = 0x22d3ee;
    this.reticleGlow.blendMode = 'add' as BLEND_MODES;
    this.reticle = new Sprite(this.tex.reticle);
    this.reticle.anchor.set(0.5);
    this.reticle.tint = 0xa5f3fc;
    this.screenFx.addChild(this.reticleGlow, this.reticle);

    this.buildBlackHole();
    this.buildCopilot();
    this.warp = new Warp({
      streak: this.tex.streak,
      ring: this.tex.pulse,
      glow: this.tex.glow,
    });

    this.mapRoot.addChild(
      this.stars.back,
      this.galaxyLayer,
      this.world,
      this.stars.front,
      this.screenFx,
      this.labelLayer,
    );
    app.stage.addChild(
      this.mapRoot,
      this.holeLayer,
      this.dim,
      this.warp.root,
      this.chromeLayer,
      this.fade,
    );
  }

  /** The black hole at the galaxy's centre: Free Flight, always open. Its label sits with the galaxy's labels. */
  private buildBlackHole(): void {
    const name = text('FREE FLIGHT', 11, '600', '#e9d5ff', this.dpr, {
      fontFamily: FONT_MONO,
      letterSpacing: 1.5,
    });
    const sub = text('always open', 10.5, '500', '#c4b5fd', this.dpr, {
      fontFamily: FONT_MONO,
    });
    const hint = text('fall in ▸', 10.5, '600', '#67e8f9', this.dpr, {
      fontFamily: FONT_MONO,
      letterSpacing: 0.5,
    });
    this.hole = new CentreHole(
      {
        disc: this.tex.holeDisc,
        lens: this.tex.lens,
        softRing: this.tex.softRing,
        shadow: this.tex.hole,
        glow: this.tex.glow,
      },
      { name, sub, hint },
    );
    this.holeLayer.addChild(this.hole.root);
  }

  private buildCopilot(): void {
    const root = new Container();
    const ring = new Sprite(this.tex.reticle);
    ring.anchor.set(0.5);
    ring.tint = 0x22d3ee;
    ring.alpha = 0.45;
    ring.scale.set(COPILOT_SIZE / 160);
    const glow = new Sprite(this.tex.glow);
    glow.anchor.set(0.5);
    glow.tint = 0x0891b2;
    glow.blendMode = 'add' as BLEND_MODES;
    glow.scale.set(COPILOT_SIZE / 90);
    glow.alpha = 0.5;
    const frame = new Sprite(this.tex.holoFrame);
    frame.anchor.set(0.5);
    frame.scale.set((COPILOT_SIZE * 0.78) / 160);
    const face = new Sprite(this.tex.holoFace);
    face.anchor.set(0.5);
    face.tint = 0xa5f3fc;
    face.scale.set(0.46);
    face.position.set(0, -6);
    const bars: Sprite[] = [];
    root.addChild(glow, ring, frame, face);
    for (let i = 0; i < 5; i++) {
      const b = new Sprite(Texture.WHITE);
      b.anchor.set(0.5);
      b.tint = 0x67e8f9;
      b.width = 3;
      b.height = 3;
      b.position.set(-10 + i * 5, 14);
      bars.push(b);
      root.addChild(b);
    }
    this.copilot = { root, frame, ring, face, bars, speakUntil: 0 };
    this.chromeLayer.addChild(root);
  }

  /** Everything that depends on the Profile: rebuilt on a new scenario. */
  private buildContent(): void {
    // The black hole's label outlives a new scenario.
    this.labelLayer.removeChild(this.hole.label);
    for (const layer of [
      this.routeLayer,
      this.orbitLayer,
      this.systemLayer,
      this.moonBack,
      this.planetLayer,
      this.moonFront,
      this.fxLayer,
      this.labelLayer,
    ]) {
      for (const child of layer.removeChildren())
        child.destroy({ children: true });
    }
    this.systems = [];
    this.waypoints = [];
    this.moon = null;
    this.badges = [];
    this.chainMarks = [];
    this.pulses = [];
    const dpr = this.dpr;

    // The route between systems, along the arm.
    this.galaxyRoute = new Graphics();
    this.drawGalaxyRoute();
    this.routeLayer.addChild(this.galaxyRoute);

    for (const sector of SECTORS) {
      const open = this.isSectorOpen(sector.index);
      const root = new Container();
      root.position.set(sector.x, sector.y);
      const glow = new Sprite(this.tex.glow);
      glow.anchor.set(0.5);
      glow.scale.set(480 / 64);
      glow.blendMode = 'add' as BLEND_MODES;
      const spikes = new Sprite(this.tex.spikes);
      spikes.anchor.set(0.5);
      spikes.scale.set(230 / 256);
      spikes.blendMode = 'add' as BLEND_MODES;
      const sun = new Sprite(this.tex.sun);
      sun.anchor.set(0.5);
      sun.scale.set(170 / 128);
      sun.blendMode = 'add' as BLEND_MODES;
      root.addChild(glow, spikes, sun);
      this.systemLayer.addChild(root);
      // A beacon sized in screen pixels, so a system reads at galaxy zoom.
      const beacon = new Sprite(this.tex.glow);
      beacon.anchor.set(0.5);
      beacon.blendMode = 'add' as BLEND_MODES;
      this.fxLayer.addChild(beacon);

      // Orbits and the route inside the system.
      const orbits = new Graphics();
      for (const w of sector.waypoints) {
        orbits
          .circle(sector.x, sector.y, w.orbit)
          .stroke({ width: 1.1, color: sector.color, alpha: 0.22 });
      }
      this.orbitLayer.addChild(orbits);
      const route = new Graphics();
      this.drawSystemRoute(route, sector, true);
      this.routeLayer.addChild(route);

      // Galaxy label.
      const label = new Container();
      const name = text(sector.name, 13, '600', '#f1f5f9', dpr);
      const sub = text('', 11, '500', '#fcd34d', dpr, {
        fontFamily: FONT_MONO,
      });
      sub.position.set(0, 18);
      const lock = new Sprite(this.tex.lock);
      lock.anchor.set(1, 0);
      lock.scale.set(11 / 32);
      lock.tint = 0x94a3b8;
      // The selected system's label also says how to fly in.
      const hint = text(
        open ? 'fly in ▸' : 'look closer ▸',
        10.5,
        '600',
        '#67e8f9',
        dpr,
        { fontFamily: FONT_MONO, letterSpacing: 0.5 },
      );
      hint.position.set(0, 35);
      label.addChild(name, sub, lock, hint);
      this.labelLayer.addChild(label);
      const lit = open ? 1 : 0;
      const view: SystemView = {
        sector,
        root,
        glow,
        sun,
        spikes,
        beacon,
        orbits,
        route,
        label,
        name,
        sub,
        hint,
        lock,
        lit,
        litTarget: lit,
      };
      this.systems.push(view);
      this.refreshSystemLabel(view);
      this.applySystemLook(view);

      for (const w of sector.waypoints) {
        const look =
          w.kind === 'review'
            ? this.ringTex[sector.index % this.ringTex.length]
            : this.planetTex[(w.n * 3 + sector.index) % this.planetTex.length];
        const pglow = new Sprite(this.tex.glow);
        pglow.anchor.set(0.5);
        pglow.position.set(w.x, w.y);
        pglow.scale.set((w.radius * 3.4) / 64);
        pglow.tint = sector.color;
        pglow.blendMode = 'add' as BLEND_MODES;
        const planet = new Sprite(look);
        planet.anchor.set(0.5);
        planet.position.set(w.x, w.y);
        planet.scale.set(w.radius / PLANET_R);
        this.planetLayer.addChild(pglow, planet);
        const wl = new Container();
        const wname = text(w.name, 12, '600', '#e2e8f0', dpr);
        wl.addChild(wname);
        const pips: Sprite[] = [];
        for (let i = 0; i < 3; i++) {
          const p = new Sprite(this.tex.pip);
          p.anchor.set(0.5);
          p.scale.set(10 / 64);
          p.position.set((i - 1) * 12, 26);
          pips.push(p);
          wl.addChild(p);
        }
        const wlock = new Sprite(this.tex.lock);
        wlock.anchor.set(0.5, 0);
        wlock.scale.set(10 / 32);
        wlock.tint = 0x64748b;
        wlock.position.set(0, 20);
        wl.addChild(wlock);
        this.labelLayer.addChild(wl);
        const isOpen = this.isOpen(w.n);
        const v: WaypointView = {
          w,
          planet,
          glow: pglow,
          label: wl,
          name: wname,
          pips,
          lock: wlock,
          lit: isOpen ? 1 : 0,
          litTarget: isOpen ? 1 : 0,
          pop: 0,
        };
        this.waypoints.push(v);
        this.refreshWaypointLabel(v);
        this.applyWaypointLook(v);
      }
    }

    this.buildMoon();
    for (const f of this.ui.profile.fixed)
      this.buildBadge(waypoint(f.waypoint), f.label);
    this.labelLayer.addChild(this.hole.label);
  }

  /** The route between systems, along the arm: lit where the next system is open. */
  private drawGalaxyRoute(): void {
    const galS = this.galaxyScale();
    this.galaxyRoute.clear();
    for (let i = 0; i < SECTORS.length - 1; i++) {
      const a = SECTORS[i];
      const b = SECTORS[i + 1];
      const pts: { x: number; y: number }[] = [];
      for (let k = 0; k <= 40; k++)
        pts.push(armPoint(a.theta + ((b.theta - a.theta) * k) / 40));
      const open = this.isSectorOpen(b.index);
      const width = 2.2 / galS;
      if (open) {
        this.galaxyRoute.moveTo(pts[0].x, pts[0].y);
        for (const p of pts.slice(1)) this.galaxyRoute.lineTo(p.x, p.y);
        this.galaxyRoute.stroke({
          width: width * 3.5,
          color: 0x22d3ee,
          alpha: 0.14,
        });
        this.galaxyRoute.moveTo(pts[0].x, pts[0].y);
        for (const p of pts.slice(1)) this.galaxyRoute.lineTo(p.x, p.y);
        this.galaxyRoute.stroke({ width, color: 0x67e8f9, alpha: 0.8 });
      } else {
        for (let k = 0; k < pts.length - 1; k += 2) {
          this.galaxyRoute.moveTo(pts[k].x, pts[k].y);
          this.galaxyRoute.lineTo(pts[k + 1].x, pts[k + 1].y);
        }
        this.galaxyRoute.stroke({
          width: width * 0.8,
          color: 0x94a3b8,
          alpha: 0.4,
        });
      }
    }
  }

  /** The route inside a system, Waypoint to Waypoint: lit where the next one is open. */
  private drawSystemRoute(
    route: Graphics,
    sector: Sector,
    create: boolean,
  ): void {
    route.clear();
    for (let i = 0; i < sector.waypoints.length - 1; i++) {
      const a = sector.waypoints[i];
      const b = sector.waypoints[i + 1];
      // Bow the segment outward, along the orbits.
      const mx = (a.x + b.x) / 2 - sector.x;
      const my = (a.y + b.y) / 2 - sector.y;
      const ml = Math.hypot(mx, my) || 1;
      const bow = (a.orbit + b.orbit) / 2 - ml;
      const cx = sector.x + mx + (mx / ml) * bow * 1.9;
      const cy = sector.y + my + (my / ml) * bow * 1.9;
      const lit = this.isOpen(b.n);
      if (lit) {
        route
          .moveTo(a.x, a.y)
          .quadraticCurveTo(cx, cy, b.x, b.y)
          .stroke({ width: 6, color: sector.color, alpha: 0.14 });
        route
          .moveTo(a.x, a.y)
          .quadraticCurveTo(cx, cy, b.x, b.y)
          .stroke({ width: 1.8, color: 0xe0f2fe, alpha: 0.75 });
      } else {
        for (let k = 0; k < 14; k += 2) {
          const p = (t: number) => ({
            x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * cx + t * t * b.x,
            y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * cy + t * t * b.y,
          });
          const p0 = p(k / 14);
          const p1 = p((k + 1) / 14);
          route.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y);
        }
        route.stroke({ width: 1.4, color: 0x94a3b8, alpha: 0.45 });
      }
      if (sector.speed) {
        const fill = lit ? '#fcd34d' : '#64748b';
        const mark = this.chainMarks.find((c) => c.a === a && c.b === b);
        if (mark) setFill(mark.t, fill);
        else if (create) {
          const t = text('2★', 10, '600', fill, this.dpr, {
            fontFamily: FONT_MONO,
          });
          t.anchor.set(0.5);
          this.labelLayer.addChild(t);
          this.chainMarks.push({ a, b, t });
        }
      }
    }
  }

  private buildMoon(): void {
    const d = this.ui.profile.detour;
    if (!d) return;
    const w = waypoint(d.waypoint);
    const root = new Container();
    const orbit = new Container();
    orbit.position.set(w.x, w.y);
    orbit.scale.set(1, 0.42);
    orbit.rotation = 0;
    const R = w.radius * 3.1;
    const ringLine = new Graphics()
      .circle(0, 0, R)
      .stroke({ width: 1, color: 0xc4b5fd, alpha: 0.3 });
    const trail = new Sprite(this.tex.trail);
    trail.anchor.set(0.5);
    trail.scale.set(R / 118);
    trail.tint = 0xc4b5fd;
    trail.blendMode = 'add' as BLEND_MODES;
    orbit.addChild(ringLine, trail);
    root.addChild(orbit);
    this.moonBack.addChild(root);
    const glow = new Sprite(this.tex.glow);
    glow.anchor.set(0.5);
    glow.tint = 0xc4b5fd;
    glow.blendMode = 'add' as BLEND_MODES;
    glow.scale.set((w.radius * 1.8) / 64);
    const body = new Sprite(this.tex.moon);
    body.anchor.set(0.5);
    body.scale.set((w.radius * 0.42) / PLANET_R);
    this.moonFront.addChild(glow, body);
    const pips: Sprite[] = [];
    const lbl = text(`${d.key} Detour`, 11, '500', '#ddd6fe', this.dpr, {
      fontFamily: FONT_MONO,
    });
    this.labelLayer.addChild(lbl);
    for (let i = 0; i < d.runs; i++) {
      const done = i < d.runsDone;
      const p = new Sprite(done ? this.tex.disc : this.tex.ring);
      p.anchor.set(0.5);
      p.scale.set(done ? 7 / 64 : 8.5 / 128);
      p.tint = done ? 0xe9d5ff : 0xa78bfa;
      p.alpha = done ? 1 : 0.8;
      pips.push(p);
      this.labelLayer.addChild(p);
    }
    this.moon = {
      root,
      orbit,
      trail,
      body,
      glow,
      pips,
      label: lbl,
      w,
      angle: 0.6,
    };
  }

  private buildBadge(w: Waypoint, label: string): void {
    const root = new Container();
    const t = text(`✓ ${label}`, 10.5, '600', '#6ee7b7', this.dpr, {
      fontFamily: FONT_MONO,
      dropShadow: false,
    });
    t.anchor.set(0.5);
    const pad = 7;
    const g = new Graphics()
      .roundRect(-t.width / 2 - pad, -10, t.width + pad * 2, 20, 10)
      .fill({ color: 0x022c22, alpha: 0.85 })
      .stroke({ width: 1, color: 0x34d399, alpha: 0.8 });
    root.addChild(g, t);
    this.labelLayer.addChild(root);
    this.badges.push({ w, root });
  }

  private refreshSystemLabel(v: SystemView): void {
    const p = this.shownProfile();
    const i = v.sector.index;
    const open = v.litTarget > 0.5;
    setFill(v.name, open ? '#f1f5f9' : '#94a3b8');
    if (open) {
      setText(
        v.sub,
        v.sector.speed
          ? `★ ${sectorStars(p, i)}  ·  2★ chain`
          : `★ ${sectorStars(p, i)} / ${v.sector.maxStars}`,
      );
      setFill(v.sub, '#fcd34d');
      v.lock.visible = false;
    } else {
      const have = i > 0 ? sectorStars(p, i - 1) : 0;
      setText(
        v.sub,
        `${Math.min(have, v.sector.gate ?? 0)} of ${v.sector.gate} ★`,
      );
      const next = i === frontierSector(p, this.ui.hidden) + 1;
      setFill(v.sub, next ? '#fde68a' : '#94a3b8');
      v.lock.visible = true;
      v.lock.position.set(-v.sub.width / 2 - 4, 19);
    }
  }

  private refreshWaypointLabel(v: WaypointView): void {
    const open = v.litTarget > 0.5;
    const stars = this.starsShown(v.w.n);
    const current = v.w.n === this.ui.profile.current;
    setFill(v.name, !open ? '#8391a7' : current ? '#67e8f9' : '#e2e8f0');
    v.lock.visible = !open;
    for (const [i, p] of v.pips.entries()) {
      p.visible = open;
      p.tint = i < stars ? 0xfbbf24 : 0x334155;
      p.alpha = i < stars ? 1 : 0.9;
    }
  }

  private applySystemLook(v: SystemView): void {
    const t = v.lit;
    const c = lerpColor(LOCKED_TINT, v.sector.color, t);
    v.glow.tint = c;
    v.glow.alpha = 0.12 + 0.3 * t;
    v.sun.tint = lerpColor(
      0x64748b,
      lerpColor(v.sector.color, 0xffffff, 0.45),
      t,
    );
    v.sun.alpha = (0.5 + 0.5 * t) * (v.sector.speed ? 0.5 : 1);
    v.spikes.tint = c;
    v.spikes.alpha = (0.12 + 0.45 * t) * (v.sector.speed ? 0.6 : 1);
    v.beacon.tint = c;
    v.orbits.alpha = 0.4 + 0.6 * t;
  }

  private applyWaypointLook(v: WaypointView): void {
    const t = v.lit;
    v.planet.tint = lerpColor(LOCKED_TINT, 0xffffff, t);
    v.planet.alpha = 0.55 + 0.45 * t;
    v.glow.alpha = 0.05 + 0.3 * t;
  }

  // ---------- Camera targets ----------

  /** Where the ship's view is centred on screen. */
  viewCentre(): { x: number; y: number } {
    return { x: this.W * 0.47, y: HUD_H + (this.H - HUD_H) * 0.46 };
  }
  /** The galaxy fits between the HUD and the bottom row (the Co-pilot, the switcher). */
  private galaxyBox(): { top: number; bottom: number } {
    return { top: HUD_H + 16, bottom: this.H - (this.chrome ? 104 : 70) };
  }
  galaxyScale(): number {
    const b = GALAXY_BOUNDS;
    const box = this.galaxyBox();
    return Math.min((this.W * 0.96) / b.w, (box.bottom - box.top) / b.h);
  }
  systemScale(): number {
    return Math.max(
      0.75,
      Math.min(2.2, Math.min(this.W * 0.85, this.H - HUD_H) / 640),
    );
  }
  /** The lowest the card's foot goes: above the bottom row (the prototype's switcher). */
  cardFloor(): number {
    return this.H - (this.chrome ? 60 : 12);
  }
  /** The smallest scale a star system is framed at (the zoom mix reads 1 from here). */
  private systemFloor(): number {
    return this.systemScale() * 0.42;
  }

  /** Debug: how the last framing went (which set it kept, at what share of full scale). */
  private lastFrame: {
    n: number;
    mode: string;
    kept: number;
    s: number;
    side: string;
    hang: string;
    reach: number;
  } | null = null;

  /** The Co-pilot's bubble on screen, for a line (estimated; the DOM sizes it), with the portrait. */
  private bubbleBox(line: CopilotLine | null): Box {
    const left = COPILOT_LEFT + COPILOT_SIZE + 12;
    const w = Math.min(370, this.W - 140);
    const bottom = this.H - copilotBottom(this.chrome) - 4;
    let h = COPILOT_SIZE - 8;
    if (line) {
      const lines = Math.ceil(line.text.length / 44);
      h = Math.max(
        h,
        44 + lines * 19 + (line.chips.length ? 44 : 0) + (line.bars ? 48 : 0),
      );
    }
    return { x0: 0, y0: bottom - h, x1: left + w, y1: this.H };
  }

  /**
   * Frame Waypoint `n`'s star system: the Waypoint sits left of centre and a
   * little low, and the scale is the largest that keeps its neighbours and
   * the sun in the clear area: under the HUD, above the bottom row, off the
   * Co-pilot's bubble and the card (or, behind a Debrief, left of the
   * panel). The black hole is at the galaxy's centre, not in a corner. If nothing fits, the sun, then the neighbours, are
   * let go.
   */
  private frameView(
    n: number,
    mode: 'map' | 'debrief',
    line: CopilotLine | null,
  ): Camera & { side: 'right' | 'left'; hang: CardHang; reach: number } {
    const w = waypoint(n);
    const sector = SECTORS[w.sector];
    const list = sector.waypoints;
    const W = this.W;
    const H = this.H;
    const vc = this.viewCentre();
    const sMax = this.systemScale();
    const sMin = mode === 'debrief' ? this.systemFloor() : sMax * 0.6;
    const bub = this.bubbleBox(line);
    const top = HUD_H + 26;
    const bottom = H - (this.chrome ? 54 : 14);
    const right =
      mode === 'debrief' ? debriefBox(W, this.chrome).left - 18 : W - 14;
    const area: Box = { x0: 14, y0: top, x1: right, y1: bottom };
    const moon = this.ui.profile.detour?.waypoint === n;
    const near = (k: number) =>
      list.filter((x) => x !== w && Math.abs(x.index - w.index) <= k);
    const sun = { x: sector.x, y: sector.y, sun: true };
    const px0 = mode === 'debrief' ? right * 0.5 : W * 0.41;
    const py0 =
      mode === 'debrief' ? (top + bub.y0) / 2 : top + (bottom - top) * 0.55;
    const cands: { x: number; y: number }[] = [];
    for (let i = -5; i <= 5; i++)
      for (let j = -5; j <= 5; j++)
        cands.push({
          x: px0 + i * (mode === 'debrief' ? right * 0.07 : W * 0.04),
          y: py0 + j * H * 0.045,
        });
    cands.sort(
      (a, b) =>
        Math.hypot(a.x - px0, (a.y - py0) * 1.4) -
        Math.hypot(b.x - px0, (b.y - py0) * 1.4),
    );
    const fits = (
      P: { x: number; y: number },
      s: number,
      pts: { x: number; y: number; sun?: boolean }[],
      side: 'right' | 'left',
      hang: CardHang,
      reach: number,
    ): boolean => {
      const r = w.radius * s;
      const self: Box = {
        x0: P.x - Math.max(r, 44),
        y0: P.y - r - (moon ? 58 : 22),
        x1: P.x + Math.max(r, 44),
        y1: P.y + r + 34,
      };
      if (!inside(self, area) || overlaps(self, bub)) return false;
      let card: Box | null = null;
      if (mode === 'map') {
        const gap = Math.max(r * 1.75, 26) + 22;
        const cy0 = Math.max(
          HUD_H + 10,
          Math.min(this.cardFloor() - CARD_H, P.y - CARD_H * HANG[hang]),
        );
        const cx0 =
          side === 'right'
            ? P.x + gap + reach - 10
            : P.x - gap - reach - CARD_W - 10;
        card = { x0: cx0, y0: cy0, x1: cx0 + CARD_W + 20, y1: cy0 + CARD_H };
        if (card.x0 < 4 || card.x1 > W - 4 || overlaps(card, bub)) return false;
      }
      for (const p of pts) {
        const qx = P.x + (p.x - w.x) * s;
        const qy = P.y + (p.y - w.y) * s;
        const rr = p.sun ? 34 : 16 * s;
        const b: Box = p.sun
          ? { x0: qx - rr, y0: qy - rr, x1: qx + rr, y1: qy + rr }
          : { x0: qx - 42, y0: qy - rr - 4, x1: qx + 42, y1: qy + rr + 32 };
        if (!inside(b, area) || overlaps(b, bub)) return false;
        if (card && overlaps(b, card)) return false;
      }
      return true;
    };
    // What must be clear, most first: the whole system, then fewer.
    const sets: { x: number; y: number; sun?: boolean }[][] = [
      [sun, ...near(99)],
      [sun, ...near(2)],
      [sun, ...near(1)],
      near(1),
      [],
    ];
    const cam = (P: { x: number; y: number }, s: number): Camera => ({
      x: w.x - (P.x - vc.x) / s,
      y: w.y - (P.y - vc.y) / s,
      s,
    });
    const sides =
      mode === 'map' ? (['right', 'left'] as const) : (['right'] as const);
    const hangs: CardHang[] = mode === 'map' ? ['mid', 'low', 'high'] : ['mid'];
    // How much further out the card may sit, on a longer leader line, to
    // clear a ring of Waypoints around an inner one.
    const reaches = mode === 'map' ? [0, 80, 160] : [0];
    for (const [k, pts] of sets.entries())
      for (let s = sMax; s >= sMin * 0.999; s *= 0.94)
        for (const P of cands)
          for (const side of sides)
            for (const hang of hangs)
              for (const reach of reaches)
                if (fits(P, s, pts, side, hang, reach)) {
                  this.lastFrame = {
                    n,
                    mode,
                    kept: k,
                    s: s / sMax,
                    side,
                    hang,
                    reach,
                  };
                  return { ...cam(P, s), side, hang, reach };
                }
    this.lastFrame = {
      n,
      mode,
      kept: -1,
      s: sMin / sMax,
      side: 'right',
      hang: 'mid',
      reach: 0,
    };
    return {
      ...cam({ x: px0, y: py0 }, sMin),
      side: 'right',
      hang: 'mid',
      reach: 0,
    };
  }

  /**
   * Which side of its Waypoint the card goes, as the framing chose it (the
   * card the Card component pins). Cached per Waypoint, window and line.
   */
  cardPlace(n: number): {
    side: 'right' | 'left';
    hang: number;
    reach: number;
  } {
    const line = this.ui.copilot ?? this.ui.profile.copilot;
    const key = `${n}|${this.W}x${this.H}|${line?.text ?? ''}`;
    if (this.cardCache?.key !== key) {
      const f = this.frameView(n, 'map', line);
      this.cardCache = {
        key,
        side: f.side,
        hang: HANG[f.hang],
        reach: f.reach,
      };
    }
    return this.cardCache;
  }
  private cardCache: {
    key: string;
    side: 'right' | 'left';
    hang: number;
    reach: number;
  } | null = null;
  /** The galaxy view, leaning a little toward the selected system (or the black hole at the centre, `-1`). */
  galaxyView(sector: number): Camera {
    const s = sector < 0 ? { x: 0, y: 0 } : SECTORS[sector];
    const k = 0.12;
    const vc = this.viewCentre();
    // Keep the galaxy centred in the window, leaning a little toward the selected system.
    const offX = (this.W / 2 - vc.x) / this.galaxyScale();
    const box = this.galaxyBox();
    const offY = ((box.top + box.bottom) / 2 - vc.y) / this.galaxyScale();
    return {
      x: GALAXY_BOUNDS.cx - offX + (s.x - GALAXY_BOUNDS.cx) * k,
      y: GALAXY_BOUNDS.cy - offY + (s.y - GALAXY_BOUNDS.cy) * k,
      s: this.galaxyScale(),
    };
  }
  /** The star system framed on Waypoint `n`, for the map (the card and the bubble beside it). */
  systemView(n: number, line?: CopilotLine | null): Camera {
    const { x, y, s } = this.frameView(
      n,
      'map',
      line === undefined ? (this.ui.copilot ?? this.ui.profile.copilot) : line,
    );
    return { x, y, s };
  }
  /** The star system framed on Waypoint `n` in the clear area left of a Debrief panel. */
  debriefView(n: number, line: CopilotLine | null): Camera {
    const { x, y, s } = this.frameView(n, 'debrief', line);
    return { x, y, s };
  }
  /** 0 at galaxy zoom, 1 at system zoom. */
  zoomMix(s = this.camera.s): number {
    const g = Math.log(this.galaxyScale());
    const y = Math.log(this.systemFloor());
    return clamp01((Math.log(s) - g) / (y - g));
  }

  toScreen(x: number, y: number): { x: number; y: number } {
    const vc = this.viewCentre();
    return {
      x: vc.x + (x - this.camera.x) * this.camera.s,
      y: vc.y + (y - this.camera.y) * this.camera.s,
    };
  }

  /** Where the card pins: the selected Waypoint (system) or system (galaxy), on screen. */
  anchor(): { x: number; y: number; r: number; zoom: Zoom } {
    if (this.ui.zoom === 'system') {
      const w = waypoint(this.ui.waypoint);
      const p = this.toScreen(w.x, w.y);
      return { ...p, r: w.radius * this.camera.s, zoom: 'system' };
    }
    if (this.ui.hole) {
      const p = this.toScreen(0, 0);
      return {
        ...p,
        r: this.hole.hitRadius(this.camera.s) * 0.62,
        zoom: 'galaxy',
      };
    }
    const s = SECTORS[this.ui.sector];
    const p = this.toScreen(s.x, s.y);
    return { ...p, r: 26, zoom: 'galaxy' };
  }

  private layout(): void {
    const app = this.app;
    if (!app) return;
    this.stars.resize(this.W, this.H);
    this.dim.clear().rect(0, 0, this.W, this.H).fill({ color: 0x020617 });
    this.dim.alpha = this.dimAlpha;
    this.fade.clear().rect(0, 0, this.W, this.H).fill({ color: 0x000000 });
    this.warp.resize(this.W, this.H);
    const b = copilotBottom(this.chrome);
    this.copilot.root.position.set(
      COPILOT_LEFT + COPILOT_SIZE / 2,
      this.H - b - COPILOT_SIZE / 2,
    );
  }

  private onResize = (): void => {
    const app = this.app;
    if (!app) return;
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    app.renderer.resize(this.W, this.H);
    this.layout();
    if (!this.transitions.busy) {
      this.camera =
        this.ui.zoom === 'system'
          ? this.systemView(this.ui.waypoint)
          : this.galaxyView(this.ui.hole ? -1 : this.ui.sector);
      this.prevCamera = copyCamera(this.camera);
    }
  };

  // ---------- Frame ----------

  private loop = (now: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const t0 = performance.now();
    // The frame's time is its rAF timestamp, except the first one after a
    // long task at load, whose timestamp is from before it: that would read
    // as a 100 ms frame the eye never saw.
    const at = Math.max(now, this.lastCallback);
    this.lastCallback = t0;
    const interval = at - this.last;
    this.last = at;
    this.meter.push(now, interval, this.lastWork);
    this.prevCamera = copyCamera(this.camera);
    this.transitions.step(t0, interval, this.lastWork);
    if (this.ui.busy !== this.transitions.busy)
      this.set({ busy: this.transitions.busy });
    this.update(Math.min(interval, 100));
    this.app?.render();
    for (const f of this.frameListeners) f();
    this.lastWork = performance.now() - t0;
  };

  private update(dt: number): void {
    this.time += dt;
    if (this.drift > 0 && !this.transitions.busy) {
      this.camera = {
        ...this.camera,
        s: this.camera.s * (1 + this.drift * dt * 0.00004),
      };
    }
    const t = this.time / 1000;
    const cam = this.camera;
    const vc = this.viewCentre();
    const W = this.W;
    const H = this.H;
    const u = this.zoomMix();

    // A Run's space: its Backdrop's look, and its speed streaming the stars.
    const flow = this.runSpace(dt);
    this.stars.update(cam, this.prevCamera, vc, W, H, dt, flow);
    this.warp.update(this.warpFx ?? this.runWarpControls(), dt, vc.x, vc.y);

    // World and galaxy transforms.
    for (const layer of [this.world, this.galaxyLayer]) {
      layer.scale.set(cam.s);
      layer.position.set(vc.x - cam.x * cam.s, vc.y - cam.y * cam.s);
    }
    this.haze.alpha = 0.85 - 0.55 * u;
    this.dust.alpha = 1 - smoothstep(0.05, 0.55, u);
    this.galaxyRoute.alpha = 1 - smoothstep(0.35, 0.8, u);
    // Planets are specks at galaxy zoom: keep them faint so they don't sit on the labels.
    this.planetLayer.alpha = 0.3 + 0.7 * smoothstep(0.3, 0.85, u);

    // Systems.
    for (const v of this.systems) {
      if (v.lit !== v.litTarget) {
        v.lit +=
          Math.sign(v.litTarget - v.lit) *
          Math.min(Math.abs(v.litTarget - v.lit), dt / 600);
        this.applySystemLook(v);
      }
      const p = this.toScreen(v.sector.x, v.sector.y);
      const on = p.x > -400 && p.x < W + 400 && p.y > -400 && p.y < H + 400;
      v.root.visible = on;
      v.spikes.rotation = t * 0.03 + v.sector.index;
      v.spikes.scale.set(
        (230 / 256) * (1 + 0.04 * Math.sin(t * 1.7 + v.sector.index)),
      );
      // Beacon: a constant-size glow on screen at galaxy zoom.
      const beaconPx =
        (v.lit > 0.5 ? 34 : 20) * (1 + 0.06 * Math.sin(t * 2 + v.sector.index));
      v.beacon.position.set(v.sector.x, v.sector.y);
      v.beacon.scale.set(beaconPx / 64 / cam.s);
      v.beacon.alpha = (0.35 + 0.5 * v.lit) * (1 - smoothstep(0.15, 0.6, u));
      v.route.alpha = smoothstep(0.25, 0.75, u) * (0.6 + 0.4 * v.lit);
      v.orbits.alpha =
        (0.35 + 0.65 * smoothstep(0.2, 0.8, u)) * (0.4 + 0.6 * v.lit);
      const la = 1 - smoothstep(0.22, 0.55, u);
      v.label.visible = la > 0.01;
      if (v.label.visible) {
        const selected =
          this.ui.zoom === 'galaxy' &&
          !this.ui.hole &&
          this.ui.sector === v.sector.index;
        v.label.alpha = la * (selected ? 1 : 0.86);
        v.hint.visible = selected && this.ui.cardShown;
        v.hint.alpha = 0.75 + 0.25 * Math.sin(t * 3);
        v.label.position.set(Math.round(p.x), Math.round(p.y + 22));
      }
    }

    // Waypoints.
    const wa = smoothstep(0.62, 0.95, u);
    for (const v of this.waypoints) {
      if (v.lit !== v.litTarget) {
        v.lit +=
          Math.sign(v.litTarget - v.lit) *
          Math.min(Math.abs(v.litTarget - v.lit), dt / 600);
        this.applyWaypointLook(v);
      }
      const p = this.toScreen(v.w.x, v.w.y);
      const r = v.w.radius * cam.s;
      const on =
        wa > 0.01 && p.x > -80 && p.x < W + 80 && p.y > -60 && p.y < H + 60;
      v.label.visible = on;
      if (v.w.n === this.ui.profile.current && v.lit > 0.5) {
        v.glow.alpha = 0.3 + 0.18 * Math.sin(t * 2.4);
      }
      if (!on) continue;
      v.label.alpha =
        wa * this.edgeFade(p.x, p.y + r + 7, v.name.width / 2 + 4);
      v.label.position.set(Math.round(p.x), Math.round(p.y + r + 7));
      if (v.pop > 0) {
        v.pop = Math.max(0, v.pop - dt / 700);
        const stars = this.starsShown(v.w.n);
        const pip = v.pips[stars - 1];
        if (pip)
          pip.scale.set(
            (10 / 64) * (1 + 1.4 * Math.sin(Math.PI * (1 - v.pop)) * v.pop),
          );
      }
    }
    for (const c of this.chainMarks) {
      const p = this.toScreen((c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2);
      const mid = {
        x: (c.a.x + c.b.x) / 2 - SECTORS[c.a.sector].x,
        y: (c.a.y + c.b.y) / 2 - SECTORS[c.a.sector].y,
      };
      const ml = Math.hypot(mid.x, mid.y) || 1;
      c.t.position.set(
        Math.round(p.x + (mid.x / ml) * 22),
        Math.round(p.y + (mid.y / ml) * 22),
      );
      c.t.alpha = wa * this.edgeFade(c.t.x, c.t.y);
      c.t.visible = c.t.alpha > 0.01;
    }

    // The Detour moon: a tilted orbit, behind the planet on its far side.
    if (this.moon) {
      const m = this.moon;
      const lv = this.moonLeave;
      m.angle += (dt / 1000) * (0.9 + 5 * lv * lv);
      const R = m.w.radius * 3.1 * (1 + 5 * lv ** 2.2);
      const mx = m.w.x + Math.cos(m.angle) * R;
      const my = m.w.y + Math.sin(m.angle) * R * 0.42 - lv ** 2 * 260;
      m.trail.rotation = m.angle;
      const behind = Math.sin(m.angle) < 0;
      const parent = behind ? this.moonBack : this.moonFront;
      if (m.body.parent !== parent) {
        parent.addChild(m.glow, m.body);
      }
      const depth = (0.85 + 0.15 * Math.sin(m.angle)) * (1 - 0.6 * lv);
      m.body.position.set(mx, my);
      m.body.scale.set(((m.w.radius * 0.42) / PLANET_R) * depth);
      m.body.rotation = -m.angle * 0.3;
      m.body.alpha = 1 - smoothstep(0.7, 1, lv);
      m.glow.position.set(mx, my);
      m.glow.alpha =
        (0.45 + 0.15 * Math.sin(t * 3) + 0.8 * Math.sin(Math.PI * lv)) *
        (1 - smoothstep(0.75, 1, lv));
      m.glow.scale.set(((m.w.radius * 1.8) / 64) * (1 + 1.5 * lv));
      m.orbit.scale.set(1 + 5 * lv ** 2.2, 0.42 * (1 + 5 * lv ** 2.2));
      m.orbit.alpha = 1 - smoothstep(0, 0.6, lv);
      const p = this.toScreen(m.w.x, m.w.y);
      const vis = wa > 0.01;
      const top = p.y - m.w.radius * cam.s * 1.6 - 14;
      m.label.visible = vis;
      m.label.alpha =
        wa * (1 - smoothstep(0, 0.3, lv)) * this.edgeFade(p.x, top - 26);
      m.label.position.set(Math.round(p.x), Math.round(top - 26));
      for (const [i, pip] of m.pips.entries()) {
        pip.visible = vis;
        pip.alpha =
          wa *
          (i < (this.ui.profile.detour?.runsDone ?? 0) ? 1 : 0.85) *
          (1 - smoothstep(0, 0.3, lv));
        pip.position.set(
          Math.round(p.x + (i - (m.pips.length - 1) / 2) * 13),
          Math.round(top),
        );
      }
    }
    for (const b of this.badges) {
      const p = this.toScreen(b.w.x, b.w.y);
      const bf = this.edgeFade(p.x, p.y - b.w.radius * cam.s - 18);
      b.root.visible = wa * bf > 0.01;
      b.root.alpha = wa * bf;
      if (b.pop !== undefined && b.pop < 1) {
        b.pop = Math.min(1, b.pop + dt / 600);
        const e = b.pop;
        b.root.scale.set(
          e < 1
            ? 0.4 + 0.6 * ease.outCubic(e) + 0.25 * Math.sin(Math.PI * e)
            : 1,
        );
        b.root.alpha = wa * Math.min(1, e * 2.5);
      }
      b.root.position.set(
        Math.round(p.x),
        Math.round(p.y - b.w.radius * cam.s - 18),
      );
    }

    // Unlock pulses.
    for (const pulse of [...this.pulses]) {
      pulse.age += dt;
      const k = pulse.age / pulse.life;
      if (k >= 1) {
        pulse.sprite.destroy();
        this.pulses = this.pulses.filter((x) => x !== pulse);
        continue;
      }
      const p = this.toScreen(pulse.wx, pulse.wy);
      pulse.sprite.position.set(p.x, p.y);
      pulse.sprite.scale.set((pulse.size * ease.outCubic(k)) / 250);
      pulse.sprite.alpha = (1 - k) ** 1.5 * 0.85;
    }

    // Reticle: follows the selection on screen, softly.
    const a = this.anchor();
    const rs = this.reticleState;
    const target =
      a.zoom === 'system' ? Math.max(24, a.r * 1.75) : this.ui.hole ? a.r : 30;
    const f = 1 - Math.exp(-dt / 70);
    rs.x += (a.x - rs.x) * f;
    rs.y += (a.y - rs.y) * f;
    rs.r += (target - rs.r) * f;
    rs.a += ((this.fadeAlpha > 0.5 ? 0 : 1) - rs.a) * f;
    this.reticle.position.set(rs.x, rs.y);
    this.reticle.rotation = t * 0.35;
    this.reticle.scale.set((rs.r / 64) * (1 + 0.04 * Math.sin(t * 3)));
    this.reticle.alpha = rs.a * (0.7 + 0.2 * Math.sin(t * 3));
    this.reticleGlow.position.set(rs.x, rs.y);
    this.reticleGlow.scale.set((rs.r * 1.6) / 64);
    this.reticleGlow.alpha = rs.a * 0.18;

    // Co-pilot portrait: a hologram that flickers, blinks and speaks.
    const cp = this.copilot;
    cp.ring.rotation = -t * 0.4;
    cp.frame.alpha = 0.88 + 0.08 * Math.sin(t * 13) * Math.sin(t * 3.1);
    const blink = t % 4.2 < 0.12;
    cp.face.scale.set(0.46, blink ? 0.06 : 0.46);
    cp.face.position.y = -6 + Math.sin(t * 1.6) * 1.2;
    const speaking = this.time < cp.speakUntil;
    for (const [i, b] of cp.bars.entries()) {
      const amp = speaking
        ? 3 + 9 * Math.abs(Math.sin(t * (9 + i * 2.3) + i))
        : 2.5 + Math.sin(t * 2 + i) * 0.5;
      b.height = amp;
      b.alpha = speaking ? 1 : 0.6;
    }

    // Part 2: the dive into a Waypoint fades the world; the stars stay.
    const keep = 1 - this.diveFade;
    this.world.alpha = keep;
    this.galaxyLayer.alpha = keep;
    this.labelLayer.alpha = keep;
    this.screenFx.alpha = keep;
    this.world.visible = keep > 0.003;
    this.galaxyLayer.visible = keep > 0.003;
    // Part 2: the fall into the black hole at the centre swirls the whole
    // map into it as it drifts to the middle of the view and swells over it.
    const k = this.fall;
    const rest = this.toScreen(0, 0);
    let hx = rest.x;
    let hy = rest.y;
    if (k > 0) {
      const into = k ** 1.35;
      const c = smoothstep(0.05, 0.7, k);
      hx = rest.x + (this.W / 2 - rest.x) * c;
      hy = rest.y + (this.H * 0.55 - rest.y) * c;
      this.mapRoot.pivot.set(rest.x, rest.y);
      this.mapRoot.position.set(hx, hy);
      this.mapRoot.rotation = into * 2.6;
      this.mapRoot.scale.set(Math.max(0.02, 1 - 0.98 * into));
      this.mapRoot.alpha = (1 - smoothstep(0.5, 0.85, k)) * this.mapAlpha;
    } else {
      this.mapRoot.pivot.set(0, 0);
      this.mapRoot.position.set(0, 0);
      this.mapRoot.rotation = 0;
      this.mapRoot.scale.set(1);
      this.mapRoot.alpha = this.mapAlpha;
    }
    this.mapRoot.visible = this.mapRoot.alpha > 0.002;
    // Shown at galaxy zoom only: gone by the time a star system fills the view.
    const holeShown =
      this.holeAlpha *
      (k > 0 ? 1 : 1 - smoothstep(0.3, 0.62, u)) *
      (1 - this.diveFade);
    const onScreen = hx > -400 && hx < W + 400 && hy > -400 && hy < H + 400;
    this.hole.update({
      t,
      dt,
      x: hx,
      y: hy,
      s: cam.s,
      fall: k,
      alpha: onScreen || k > 0 ? holeShown : 0,
      labelAlpha: (1 - smoothstep(0.22, 0.55, u)) * (1 - this.diveFade),
      selected: this.ui.zoom === 'galaxy' && this.ui.hole && this.ui.cardShown,
    });
    cp.root.alpha = this.chromeAlpha * (1 - smoothstep(0, 0.3, k));
    cp.root.visible = cp.root.alpha > 0.003;

    this.dim.alpha = this.dimAlpha;
    this.fade.alpha = this.fadeAlpha;
    this.fade.visible = this.fadeAlpha > 0.001;
  }

  /**
   * A Run's space this frame: its Backdrop blends in with `runSky`, and its
   * speed eases toward what the Run asks (the stars drift faster as the
   * Multiplier climbs, and stream in Overdrive), easing back when it ends.
   * Returns the forward travel this frame (log-zoom units) for the stars.
   */
  private runSpace(dt: number): number {
    const feed = this.runSky > 0 ? (this.hooks?.runFeed() ?? null) : null;
    const f = this.forced;
    const backdrop = f.backdrop ?? feed?.backdrop ?? 'STARFIELD';
    this.stars.setLook(backdropLook(backdrop), this.runSky);
    let speed = 0;
    let warp = 0;
    if (feed) {
      const m = f.multiplier ?? feed.multiplier;
      const od = f.overdrive ?? feed.overdrive;
      // As today's game has it: x1 drifts, x2 quicker, x3 and x4 begin to
      // streak, Overdrive streams.
      speed = od ? 2.1 : 0.16 + (m - 1) * 0.2;
      warp = od ? 1 : m >= 4 ? 0.42 : m >= 3 ? 0.24 : 0;
    }
    // Speeding up is quick, slowing down is a glide.
    const up = (target: number, now: number) =>
      now + (target - now) * (1 - Math.exp(-dt / (target > now ? 260 : 700)));
    this.runSpeed = up(speed, this.runSpeed);
    this.runWarp = up(warp, this.runWarp);
    return (this.runSpeed * this.runSky * dt) / 1000;
  }

  /** The warp a Run's speed shows: streaks only, from the Multiplier's x3 up. */
  private runWarpControls(): WarpControls {
    const w = this.runWarp * this.runSky;
    if (w < 0.004) return WARP_OFF;
    return {
      ...WARP_OFF,
      streaks: Math.min(1, w * 0.85),
      speed: 0.35 + 1.5 * w,
      tint: 0x67e8f9,
    };
  }

  /** The Run's speed as the stars show it now (for the recorder). */
  runSpeedNow(): { speed: number; warp: number; sky: number } {
    return {
      speed: Math.round(this.runSpeed * 100) / 100,
      warp: Math.round(this.runWarp * 100) / 100,
      sky: Math.round(this.runSky * 100) / 100,
    };
  }

  /**
   * Labels fade as they reach the window's edges or slide under the HUD
   * strip, so none peeks out half cut ("Z and sla…") past a panel or the HUD.
   */
  private edgeFade(x: number, y: number, halfWidth = 30): number {
    return (
      smoothstep(HUD_H - 2, HUD_H + 22, y) *
      smoothstep(halfWidth - 10, halfWidth + 14, x) *
      smoothstep(this.W - halfWidth + 10, this.W - halfWidth - 14, x) *
      smoothstep(this.H - 4, this.H - 30, y)
    );
  }

  // ---------- Transitions ----------

  private fly(
    name: string,
    to: Camera,
    ms: number,
    rho: number,
    easing = ease.inOutCubic,
  ): Promise<boolean> {
    const from = copyCamera(this.camera);
    const path = flightPath(from, to, this.W, rho);
    return this.transitions.tween(name, ms, (t) => {
      this.camera = path(easing(t));
    });
  }

  /** How far a jump between systems pulls back: about 40% of the way out to the galaxy. */
  private jumpScale(): number {
    return Math.exp(
      Math.log(this.galaxyScale()) * 0.6 + Math.log(this.systemScale()) * 0.4,
    );
  }

  private jump(name: string, to: Camera, ms: number): Promise<boolean> {
    const path = jumpPath(copyCamera(this.camera), to, this.jumpScale());
    return this.transitions.tween(name, ms, (t) => {
      this.camera = path(t);
    });
  }

  /**
   * Draw everything once, nearly invisible: every node of the scene shown at
   * once, and every texture painted at load on a sprite of its own. Each
   * texture reaches the GPU, every Text is rasterised and each shader and
   * blend mode is compiled now, at load, not as a hitch in the first flight
   * that shows it. Called at load and after the content is rebuilt.
   */
  private warmAll(): void {
    const app = this.app;
    if (!app) return;
    const saved: { c: Container; visible: boolean; alpha: number }[] = [];
    const walk = (c: Container) => {
      saved.push({ c, visible: c.visible, alpha: c.alpha });
      c.visible = true;
      if (c.alpha <= 0) c.alpha = 1;
      for (const ch of c.children) walk(ch as Container);
    };
    const extra = new Container();
    for (const t of [
      ...Object.values(this.tex),
      ...this.planetTex,
      ...this.ringTex,
    ]) {
      const sp = new Sprite(t);
      sp.width = 8;
      sp.height = 8;
      extra.addChild(sp);
      const add = new Sprite(t);
      add.width = 8;
      add.height = 8;
      add.blendMode = 'add' as BLEND_MODES;
      extra.addChild(add);
    }
    app.stage.addChild(extra);
    walk(app.stage);
    const stageAlpha = app.stage.alpha;
    app.stage.alpha = 0.002;
    app.render();
    // Wait here, at load, for the GPU to take it all in, so the first frames
    // that show don't wait on it.
    (app.renderer as unknown as { gl?: WebGLRenderingContext }).gl?.finish();
    app.stage.alpha = stageAlpha;
    for (const { c, visible, alpha } of saved) {
      c.visible = visible;
      c.alpha = alpha;
    }
    app.stage.removeChild(extra);
    extra.destroy({ children: true });
  }

  /**
   * The opening: from the stars, the ship flies itself from the galaxy to the
   * next thing to do. About 2 s, unskippable. It comes in from outside the
   * galaxy, over the side the next thing to do is on, so a new player
   * arrives on the outer swirl, where the route begins.
   */
  async opening(): Promise<void> {
    const ui = this.ui;
    const sys = SECTORS[waypoint(ui.profile.current).sector];
    const start = this.galaxyView(ui.sector);
    start.x = GALAXY_BOUNDS.cx + (sys.x - GALAXY_BOUNDS.cx) * 0.3;
    start.y = GALAXY_BOUNDS.cy + (sys.y - GALAXY_BOUNDS.cy) * 0.3;
    start.s = this.galaxyScale() * 0.72;
    this.camera = start;
    this.prevCamera = copyCamera(start);
    // The stars show from the first frame, the galaxy rising out of them.
    this.fadeAlpha = 0.6;
    const target = this.systemView(ui.profile.current);
    await this.transitions.sequence('opening', async (alive) => {
      const path = flightPath(start, target, this.W, 1.25);
      const ok = await this.transitions.tween('opening-zoom', 1800, (t) => {
        this.fadeAlpha = 0.6 * (1 - smoothstep(0, 0.3, t));
        // Already moving from the first frame, slow at first.
        this.camera = path(ease.inOutCubic(t));
      });
      if (!ok || !alive()) return;
      this.set({
        zoom: 'system',
        sector: waypoint(ui.profile.current).sector,
        waypoint: ui.profile.current,
        cardShown: !ui.profile.sectorOpens,
      });
      if (ui.profile.sectorOpens) {
        await this.sectorOpens(alive);
        return;
      }
      this.say(ui.profile.copilot);
      await this.transitions.hold('panel-in', 150);
    });
  }

  /** The gate just reached: the last Star lands, the jump drive charges, and the ship flies across the galaxy to the new system. */
  private async sectorOpens(alive: () => boolean): Promise<void> {
    const ev = this.ui.profile.sectorOpens;
    if (!ev) return;
    this.say(this.ui.profile.copilot);
    if (!(await this.transitions.hold('panel-in', 220)) || !alive()) return;
    // The Star arrives on the Waypoint and in the gauge.
    const override = { ...this.ui.starOverride };
    delete override[ev.gain.waypoint];
    this.set({ starOverride: override });
    const wv = this.waypoints.find((v) => v.w.n === ev.gain.waypoint);
    if (wv) {
      wv.pop = 1;
      this.refreshWaypointLabel(wv);
    }
    this.set({ gauge: { ...this.gaugeFor(this.ui), charged: true } });
    if (!(await this.transitions.hold('gate-charge', 250)) || !alive()) return;
    // The jump. The bubble and the card go as the drive charges; the new
    // system lights up as the ship bursts out next to it.
    this.set({ copilot: null, cardShown: false });
    const target = SECTORS[ev.sector].waypoints[0].n;
    const ok = await this.hyperJump(
      'sector-flight',
      this.systemView(target, ev.arrival),
      ev.sector,
      () => this.reveal(ev.sector),
    );
    if (!ok || !alive()) return;
    this.set({
      zoom: 'system',
      sector: ev.sector,
      waypoint: target,
      cardShown: true,
      gauge: this.gaugeFor(this.ui),
    });
    this.say(ev.arrival);
    await this.transitions.hold('panel-in', 150);
  }

  /**
   * The jump drive, the big moment of a Sector opening (~2.5 s, one tween,
   * unskippable): the ship charges (it settles back and shudders, light
   * converging on the drive), blazes through a super zoom into hyperspace
   * (star streaks, tunnel rings rushing out, the world falling away behind),
   * a white flash, and bursts out at the new system, pulling back to reveal
   * it as it lights up (`arrive`). The camera crosses the galaxy inside the
   * tunnel, the stars held still behind it, so nothing cuts.
   */
  private hyperJump(
    name: string,
    to: Camera,
    sector: number,
    arrive?: () => void,
  ): Promise<boolean> {
    const from = copyCamera(this.camera);
    const tint = SECTORS[sector].color;
    const CHARGE = 0.24;
    const BURST = 0.58;
    // The super zoom in, and the zoom out from the same depth at the other end.
    const zIn = 5.5;
    const back = 0.9;
    const zOut = zIn + Math.log((back * from.s) / to.s);
    let arrived = false;
    let boomed = false;
    sounds.charge(JUMP_MS * CHARGE);
    const shake = (amp: number, t: number) => ({
      x: (Math.sin(t * 0.091) + Math.sin(t * 0.053 + 1)) * amp,
      y: (Math.sin(t * 0.077 + 2) + Math.sin(t * 0.041)) * amp,
    });
    return this.transitions
      .tween(name, JUMP_MS, (t) => {
        const ms = t * JUMP_MS;
        if (t < CHARGE) {
          // Charge: the ship settles back and shudders; light converges on the drive.
          const p = t / CHARGE;
          const e = ease.outCubic(p);
          const s = from.s * (1 - (1 - back) * e);
          const sh = shake(2.2 * p * p, ms);
          this.camera = { x: from.x + sh.x / s, y: from.y + sh.y / s, s };
          this.diveFade = 0;
          this.warpFx = {
            streaks: 0.75 * smoothstep(0.1, 0.8, p),
            speed: -0.5 - 0.6 * p,
            rings: 0,
            glow: 0.85 * ease.inCubic(p),
            flash: 0,
            tint,
          };
        } else if (t < BURST) {
          // Hyperspace: the super zoom, the world falling away, the tunnel.
          const p = (t - CHARGE) / (BURST - CHARGE);
          if (!boomed && p > 0.02) {
            boomed = true;
            sounds.whoosh(JUMP_MS * (BURST - CHARGE) * 1.1, 'in', 0.8);
          }
          const s = from.s * back * Math.exp(zIn * ease.inCubic(p));
          // Across the galaxy once the world has gone, the stars held still.
          const c = smoothstep(0.6, 0.97, p);
          this.stars.panHold = smoothstep(0.5, 0.6, p);
          this.camera = {
            x: from.x + (to.x - from.x) * c,
            y: from.y + (to.y - from.y) * c,
            s,
          };
          this.diveFade = smoothstep(0.12, 0.55, p);
          this.warpFx = {
            streaks: 0.75 + 0.25 * p,
            speed: 0.5 + 3.4 * ease.inCubic(p),
            rings: 7 * smoothstep(0.05, 0.35, p),
            glow: 0.85 - 0.45 * p,
            flash: 0.85 * smoothstep(0.86, 1, p),
            tint,
          };
        } else {
          // Out: the flash fades, the ship pulls back and the new system lights up.
          const p = (t - BURST) / (1 - BURST);
          if (boomed) {
            boomed = false;
            sounds.boom();
            sounds.whoosh(JUMP_MS * (1 - BURST), 'out', 0.7);
          }
          if (!arrived && p > 0.12) {
            arrived = true;
            arrive?.();
          }
          this.stars.panHold = 1 - smoothstep(0, 0.1, p);
          const s = to.s * Math.exp(zOut * (1 - ease.outCubic(p)));
          this.camera = { x: to.x, y: to.y, s };
          this.diveFade = 1 - smoothstep(0.04, 0.42, p);
          const out = 1 - smoothstep(0, 0.4, p);
          this.warpFx = {
            streaks: out,
            speed: 3.9 * out,
            rings: 0,
            glow: 0.5 * (1 - smoothstep(0, 0.5, p)),
            flash: 0.85 * (1 - smoothstep(0, 0.2, p)),
            tint,
          };
        }
      })
      .then((ok) => {
        this.warpFx = null;
        this.stars.panHold = 0;
        this.diveFade = 0;
        if (ok) this.camera = copyCamera(to);
        return ok;
      });
  }

  /** Debug: the jump drive on demand, to `sector`'s first Waypoint. */
  private jumpTo(sector?: number): boolean {
    if (this.transitions.busy || this.hooks?.keyMode() === 'pass') return false;
    const here =
      this.ui.zoom === 'system'
        ? waypoint(this.ui.waypoint).sector
        : this.ui.sector;
    const to =
      sector ?? (here + 1 < SECTORS.length ? here + 1 : Math.max(0, here - 1));
    if (to < 0 || to >= SECTORS.length) return false;
    const n = SECTORS[to].waypoints[0].n;
    void this.transitions.sequence('jump', async (alive) => {
      this.set({ cardShown: false });
      this.say(null);
      const ok = await this.hyperJump(
        'jump-drive',
        this.systemView(n),
        to,
        () =>
          this.pulseAt(SECTORS[to].x, SECTORS[to].y, SECTORS[to].color, 700),
      );
      if (!ok || !alive()) return;
      this.set({
        zoom: 'system',
        sector: to,
        waypoint: n,
        hole: false,
        cardShown: true,
      });
      await this.transitions.hold('panel-in', 150);
    });
    return true;
  }

  /** A hidden Sector opens: its star and first Waypoint light up with a pulse. */
  private reveal(sector: number): void {
    this.set({ hidden: undefined });
    const sv = this.systems[sector];
    sv.litTarget = 1;
    this.refreshSystemLabel(sv);
    for (const v of this.systems) this.refreshSystemLabel(v);
    for (const v of this.waypoints) {
      const open = this.isOpen(v.w.n);
      v.litTarget = open ? 1 : 0;
      this.refreshWaypointLabel(v);
    }
    // Rebuild the routes so the new segment shows lit (cheap: a few Graphics).
    this.redrawRoutes();
    for (const [size, life] of [
      [700, 1500],
      [420, 1100],
    ]) {
      const s = new Sprite(this.tex.pulse);
      s.anchor.set(0.5);
      s.tint = SECTORS[sector].color;
      s.blendMode = 'add' as BLEND_MODES;
      this.screenFx.addChild(s);
      this.pulses.push({
        sprite: s,
        age: 0,
        life,
        size,
        wx: SECTORS[sector].x,
        wy: SECTORS[sector].y,
      });
    }
  }

  /**
   * What is open changed: redraw only the routes (a few Graphics) and
   * refresh the labels in place. Rebuilding the content would make every
   * label's texture again: a hitch mid-moment.
   */
  private redrawRoutes(): void {
    this.drawGalaxyRoute();
    for (const v of this.systems) {
      this.drawSystemRoute(v.route, v.sector, false);
      this.refreshSystemLabel(v);
    }
    for (const v of this.waypoints) this.refreshWaypointLabel(v);
  }

  /** The moon's Run marks, in place: the done ones filled. */
  private refreshMoonPips(): void {
    const d = this.ui.profile.detour;
    if (!d || !this.moon) return;
    for (const [i, p] of this.moon.pips.entries()) {
      const done = i < d.runsDone;
      p.texture = done ? this.tex.disc : this.tex.ring;
      p.scale.set(done ? 7 / 64 : 8.5 / 128);
      p.tint = done ? 0xe9d5ff : 0xa78bfa;
      p.alpha = done ? 1 : 0.8;
    }
  }

  say(line: CopilotLine | null): void {
    this.set({ copilot: line, copilotId: this.ui.copilotId + 1 });
    if (line) this.copilot.speakUntil = this.time + 600 + line.text.length * 22;
  }

  /** Move to a Waypoint: a glide in the system, a flight across the galaxy, or a zoom in from the galaxy. */
  private goTo(n: number): Promise<boolean> {
    const w = waypoint(n);
    const fromZoom = this.ui.zoom;
    const sameSystem =
      fromZoom === 'system' && w.sector === waypoint(this.ui.waypoint).sector;
    const name =
      fromZoom === 'galaxy'
        ? 'zoom-in'
        : sameSystem
          ? 'glide'
          : 'sector-flight';
    return this.transitions.sequence(name, async (alive) => {
      this.set({ cardShown: false });
      const to = this.systemView(n);
      const ok =
        name === 'glide'
          ? await this.fly('glide-move', to, GLIDE_MS, 1.0, ease.inOutSine)
          : name === 'zoom-in'
            ? await this.fly('zoom-in-move', to, ZOOM_MS, 1.2)
            : await this.jump('sector-flight-move', to, 1200);
      if (!ok || !alive()) return;
      this.set({
        zoom: 'system',
        sector: w.sector,
        waypoint: n,
        cardShown: true,
        hole: false,
      });
      await this.transitions.hold('panel-in', name === 'glide' ? 70 : 120);
    });
  }

  /** After a drag, the view eases back to where it was. */
  private panBack(to: Camera): Promise<boolean> {
    const from = copyCamera(this.camera);
    if (Math.hypot(from.x - to.x, from.y - to.y) * to.s < 1)
      return Promise.resolve(true);
    return this.transitions.sequence('pan-back', async () => {
      await this.transitions.tween('pan-back-move', 380, (t) => {
        const e = ease.outCubic(t);
        this.camera = {
          x: from.x + (to.x - from.x) * e,
          y: from.y + (to.y - from.y) * e,
          s: to.s,
        };
      });
    });
  }

  zoomIn(): boolean {
    if (this.transitions.busy || this.ui.zoom !== 'galaxy') return false;
    // Zooming in on the black hole is the fall into it.
    if (this.ui.hole) return this.freeFlight();
    void this.goTo(
      focusWaypoint(this.shownProfile(), this.ui.sector, this.ui.hidden),
    );
    return true;
  }

  zoomOut(): boolean {
    if (this.transitions.busy || this.ui.zoom !== 'system') return false;
    void this.transitions.sequence('zoom-out', async (alive) => {
      this.set({ cardShown: false });
      const ok = await this.fly(
        'zoom-out-move',
        this.galaxyView(this.ui.sector),
        ZOOM_MS,
        1.2,
      );
      if (!ok || !alive()) return;
      this.set({ zoom: 'galaxy', cardShown: true, hole: false });
      await this.transitions.hold('panel-in', 120);
    });
    return true;
  }

  /**
   * Select a star system at galaxy zoom, or the black hole at the centre
   * (`SECTORS.length`: one step further in than the innermost system).
   */
  selectSystem(i: number): boolean {
    if (this.transitions.busy || this.ui.zoom !== 'galaxy') return false;
    if (i < 0 || i > SECTORS.length) return false;
    const hole = i === SECTORS.length;
    if (hole ? this.ui.hole : !this.ui.hole && i === this.ui.sector)
      return true;
    void this.transitions.sequence('glide-galaxy', async (alive) => {
      this.set(
        hole
          ? { cardShown: false, hole: true }
          : { cardShown: false, hole: false, sector: i },
      );
      const ok = await this.fly(
        'glide-galaxy-move',
        this.galaxyView(hole ? -1 : i),
        GLIDE_MS,
        1.0,
        ease.inOutSine,
      );
      if (!ok || !alive()) return;
      this.set({ cardShown: true });
      await this.transitions.hold('panel-in', 70);
    });
    return true;
  }

  glideTo(n: number): boolean {
    if (this.transitions.busy) return false;
    if (n < 1 || n > WAYPOINTS.length) return false;
    if (this.ui.zoom === 'system' && n === this.ui.waypoint) return true;
    void this.goTo(n);
    return true;
  }

  /** Arrow keys: the next or previous Waypoint in this system, or system in the galaxy. */
  move(dir: 1 | -1): boolean {
    if (this.ui.zoom === 'galaxy')
      return this.selectSystem(
        (this.ui.hole ? SECTORS.length : this.ui.sector) + dir,
      );
    const w = waypoint(this.ui.waypoint);
    const list = SECTORS[w.sector].waypoints;
    const next = list[w.index + dir];
    if (!next) return false;
    return this.glideTo(next.n);
  }

  pressChip(i: number): boolean {
    if (this.transitions.busy) return false;
    const chip = this.ui.copilot?.chips[i];
    if (!chip) return false;
    this.act(chip.action);
    return true;
  }

  /** The card's [Fly] button. */
  pressFly(n: number): boolean {
    if (this.transitions.busy) return false;
    this.act({ kind: 'fly', n });
    return true;
  }

  private act(a: ChipAction): void {
    if (a.kind === 'say') {
      void this.transitions.sequence('bubble', async () => {
        this.set({ copilot: null });
        await this.transitions.hold('bubble-out', 160);
        this.say(a.line);
        await this.transitions.hold('bubble-in', 330);
      });
      return;
    }
    if (a.kind === 'jump') {
      this.glideTo(SECTORS[a.sector].waypoints[0].n);
      return;
    }
    if (a.kind === 'close') {
      this.hooks?.closeDebrief();
      return;
    }
    const n = a.n;
    if (this.hooks) {
      this.hooks.launch(n, a.kind === 'detour' ? 'detour' : 'waypoint');
      return;
    }
    const label =
      a.kind === 'detour' ? 'Detour Run' : `${waypoint(n).name} Run`;
    void this.transitions.sequence('fly-chip', async (alive) => {
      if (this.ui.zoom !== 'system' || this.ui.waypoint !== n) {
        const ok = await this.goToInner(n);
        if (!ok || !alive()) return;
      }
      await this.launchStub(label);
    });
  }

  /** goTo without its own lock (inside a sequence already holding one). */
  async goToInner(n: number): Promise<boolean> {
    const w = waypoint(n);
    const fromZoom = this.ui.zoom;
    const sameSystem =
      fromZoom === 'system' && w.sector === waypoint(this.ui.waypoint).sector;
    this.set({ cardShown: false });
    const to = this.systemView(n);
    const ok =
      fromZoom === 'galaxy'
        ? await this.fly('zoom-in-move', to, ZOOM_MS, 1.2)
        : sameSystem
          ? await this.fly('glide-move', to, GLIDE_MS, 1.0, ease.inOutSine)
          : await this.jump('sector-flight-move', to, 1200);
    if (!ok) return false;
    this.set({
      zoom: 'system',
      sector: w.sector,
      waypoint: n,
      cardShown: true,
    });
    return true;
  }

  /** Part 2 replaces this with Waypoint → Run. For now the ship leans in, and a toast says so. */
  private async launchStub(label: string): Promise<boolean> {
    const base = copyCamera(this.camera);
    this.toast(`${label} launches here (part 2 builds Waypoint → Run)`);
    return this.transitions.tween('launch-stub', 520, (t) => {
      const k = Math.sin(Math.PI * t) * (t < 0.5 ? ease.outCubic(t * 2) : 1);
      this.camera = { ...base, s: base.s * (1 + 0.22 * k) };
    });
  }

  /** The fall into the black hole: from galaxy zoom only (from a system, Esc out first). */
  freeFlight(): boolean {
    if (this.transitions.busy || this.ui.zoom !== 'galaxy') return false;
    if (!this.ui.hole) this.set({ hole: true });
    this.hooks?.freeFlight();
    return true;
  }

  /** Dim the map under a panel (part 2's Debrief, Pause). */
  dimTo(alpha: number, ms = 330, name = 'dim'): Promise<boolean> {
    const from = this.dimAlpha;
    return this.transitions.tween(name, ms, (t) => {
      this.dimAlpha = from + (alpha - from) * ease.inOutSine(t);
    });
  }

  // ---------- Part 2: what the journey drives ----------

  /** Change the UI snapshot (the journey's moves). */
  patch(p: Partial<UiState>): void {
    this.set(p);
  }

  /** A camera move on the transition runner (recorded under `name`). */
  flyCamera(
    name: string,
    to: Camera,
    ms: number,
    rho = 1.2,
    easing = ease.inOutCubic,
  ): Promise<boolean> {
    return this.fly(name, to, ms, rho, easing);
  }

  /** Fade the whole view to black (1) or back (0). */
  fadeTo(alpha: number, ms: number, name = 'fade'): Promise<boolean> {
    const from = this.fadeAlpha;
    return this.transitions.tween(name, ms, (t) => {
      this.fadeAlpha = from + (alpha - from) * ease.inOutSine(t);
    });
  }
  setFade(alpha: number): void {
    this.fadeAlpha = alpha;
  }
  setDim(alpha: number): void {
    this.dimAlpha = alpha;
  }
  get dimNow(): number {
    return this.dimAlpha;
  }

  /** Park the camera at Waypoint `n`, at system zoom, with no flight (back from a Run). */
  parkAt(n: number, view?: Camera): void {
    const w = waypoint(n);
    this.camera = view ?? this.systemView(n);
    this.prevCamera = copyCamera(this.camera);
    this.set({ zoom: 'system', sector: w.sector, waypoint: n });
  }

  /** Where Waypoint `n` is on screen now, with its radius in pixels. */
  waypointOnScreen(n: number): { x: number; y: number; r: number } {
    const w = waypoint(n);
    const p = this.toScreen(w.x, w.y);
    return { ...p, r: w.radius * this.camera.s };
  }

  /** The black hole's centre on screen (the galaxy's centre). */
  blackHoleScreen(): { x: number; y: number } {
    return this.toScreen(0, 0);
  }

  /** One more Star shows in the fuel gauge (a Star flying in has landed). */
  bumpGauge(): void {
    const g = this.ui.gauge;
    this.set({ gauge: { ...g, stars: Math.min(g.max, g.stars + 1) } });
  }

  /** The best Stars on Waypoint `n` rise: the map, its unlocks and the gauge follow. */
  setBest(n: number, stars: number): void {
    const profile = {
      ...this.ui.profile,
      stars: { ...this.ui.profile.stars, [n]: stars },
    };
    this.set({ profile });
    const before = this.waypoints.map((v) => v.litTarget);
    for (const v of this.waypoints) {
      v.litTarget = this.isOpen(v.w.n) ? 1 : 0;
    }
    this.redrawRoutes();
    for (const [i, v] of this.waypoints.entries()) {
      v.litTarget = this.isOpen(v.w.n) ? 1 : 0;
      if (v.litTarget > before[i]) {
        v.lit = 0;
        this.pulseAt(v.w.x, v.w.y, SECTORS[v.w.sector].color, 260);
      }
      if (v.w.n === n) v.pop = 1;
      this.refreshWaypointLabel(v);
    }
    for (const v of this.systems) this.refreshSystemLabel(v);
    this.set({ gauge: this.gaugeFor(this.ui) });
  }

  addCredits(x: number): void {
    this.set({
      profile: { ...this.ui.profile, credits: this.ui.profile.credits + x },
    });
  }

  /** A Detour Run is done: its moon shows one more Run mark. */
  setDetourRuns(runsDone: number): void {
    const d = this.ui.profile.detour;
    if (!d) return;
    this.set({ profile: { ...this.ui.profile, detour: { ...d, runsDone } } });
    this.refreshMoonPips();
  }

  /** The Detour is passed: the moon spirals out and away, and the Waypoint gets its badge. */
  async moonLeaves(name = 'moon-leave'): Promise<boolean> {
    const d = this.ui.profile.detour;
    if (!d || !this.moon) return true;
    const w = waypoint(d.waypoint);
    this.moonLeave = 0;
    const ok = await this.transitions.tween(name, 1100, (t) => {
      this.moonLeave = ease.inOutSine(t);
    });
    if (!ok) return false;
    this.moonLeave = 0;
    this.set({
      profile: {
        ...this.ui.profile,
        detour: undefined,
        fixed: [
          ...this.ui.profile.fixed,
          { waypoint: w.n, label: `${d.key} fixed` },
        ],
      },
    });
    // The moon is gone: take its sprites down, and pin the badge.
    if (this.moon) {
      const m = this.moon;
      for (const c of [m.root, m.glow, m.body, m.label, ...m.pips]) {
        c.parent?.removeChild(c);
        c.destroy({ children: true });
      }
      this.moon = null;
    }
    this.buildBadge(w, `${d.key} fixed`);
    const badge = this.badges.find((b) => b.w.n === w.n);
    if (badge) badge.pop = 0;
    this.pulseAt(w.x, w.y, 0x34d399, 300);
    return true;
  }

  private pulseAt(wx: number, wy: number, color: number, size: number): void {
    const sp = new Sprite(this.tex.pulse);
    sp.anchor.set(0.5);
    sp.tint = color;
    sp.blendMode = 'add' as BLEND_MODES;
    this.screenFx.addChild(sp);
    this.pulses.push({ sprite: sp, age: 0, life: 1100, size, wx, wy });
  }

  /** The black hole pulses (it was clicked). */
  pulseHole(): void {
    this.hole.pulse = 1;
  }

  /** A transition the journey names, on the shared runner (its lock, its stats). */
  tween(
    name: string,
    ms: number,
    update: (t: number) => void,
  ): Promise<boolean> {
    return this.transitions.tween(name, ms, update);
  }

  /** The renderer and its viewport, for the recorder. */
  get rendererName(): string | undefined {
    return this.app?.renderer.name;
  }

  toast(text: string): void {
    this.toastId++;
    this.set({ toast: { text, id: this.toastId } });
  }

  loadScenario(name: string): void {
    if (!SCENARIOS[name]) return;
    this.transitions.cancelAll();
    this.ui = this.freshUi(name);
    for (const l of this.listeners) l();
    // Keep the scenario in the address (a dev server). A static page in an
    // iframe may refuse it; the scenario lives in memory either way.
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('galaxy', name);
      window.history.replaceState(null, '', url);
    } catch {
      // Nothing to keep it in: fine.
    }
    this.buildContent();
    this.reticleState.a = 0;
    this.diveFade = 0;
    this.fall = 0;
    this.chromeAlpha = 1;
    this.holeAlpha = 1;
    this.mapAlpha = 1;
    this.runSky = 0;
    this.warpFx = null;
    this.stars.panHold = 0;
    this.drift = 0;
    this.dimAlpha = 0;
    this.moonLeave = 0;
    if (this.hooks) this.hooks.scenarioLoaded();
    else void this.opening();
  }

  cycleScenario(dir: 1 | -1): void {
    const i = SCENARIO_NAMES.indexOf(this.ui.scenario);
    const next =
      SCENARIO_NAMES[(i + dir + SCENARIO_NAMES.length) % SCENARIO_NAMES.length];
    this.loadScenario(next);
  }

  // ---------- Input ----------

  private drop(e: Event): void {
    e.preventDefault();
    e.stopImmediatePropagation();
    this.set({ droppedKeys: this.ui.droppedKeys + 1 });
  }

  private onKey = (e: KeyboardEvent): void => {
    // Part 2: while any transition plays, every key is dropped, whatever
    // place is showing: none reaches the map, a panel or the real game.
    if (this.transitions.busy && !e.metaKey && !e.ctrlKey) {
      this.drop(e);
      return;
    }
    const mode = this.hooks?.keyMode() ?? 'map';
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'))
      return;
    if (mode === 'pass') return;
    // The prototype's own chrome: scenario cycling (Shift + arrows, or [ and ]).
    if (
      (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) ||
      e.key === '[' ||
      e.key === ']'
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.cycleScenario(e.key === 'ArrowLeft' || e.key === '[' ? -1 : 1);
      return;
    }
    const handled = [
      'Enter',
      'Escape',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      ' ',
    ];
    if (!handled.includes(e.key)) return;
    if (this.transitions.busy || e.repeat) {
      this.drop(e);
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (mode === 'debrief') {
      if (e.key === 'Enter') this.pressChip(0);
      else if (e.key === 'Escape') this.hooks?.closeDebrief();
      return;
    }
    if (e.key === 'Enter') this.pressChip(0);
    else if (e.key === 'Escape') this.zoomOut();
    else if (e.key === ' ') this.zoomIn();
    else this.move(e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1);
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.transitions.busy) {
      this.wheelAcc = 0;
      return;
    }
    this.wheelAcc += e.deltaY;
    window.clearTimeout(this.wheelTimer);
    this.wheelTimer = window.setTimeout(() => {
      this.wheelAcc = 0;
    }, 200);
    if (this.wheelAcc < -40) {
      this.wheelAcc = 0;
      this.zoomIn();
    } else if (this.wheelAcc > 40) {
      this.wheelAcc = 0;
      this.zoomOut();
    }
  };

  private hitTest(
    x: number,
    y: number,
  ):
    | { kind: 'waypoint'; n: number }
    | { kind: 'system'; i: number }
    | { kind: 'blackhole' }
    | null {
    if (this.ui.zoom === 'system') {
      let best: { n: number; d: number } | null = null;
      for (const w of WAYPOINTS) {
        const p = this.toScreen(w.x, w.y);
        const d = Math.hypot(p.x - x, p.y - y);
        const reach = Math.max(24, w.radius * this.camera.s + 12);
        if (d < reach && (!best || d < best.d)) best = { n: w.n, d };
      }
      return best ? { kind: 'waypoint', n: best.n } : null;
    }
    // The black hole at the centre: galaxy zoom only.
    const c = this.toScreen(0, 0);
    if (
      Math.hypot(x - c.x, (y - c.y) / 0.75) < this.hole.hitRadius(this.camera.s)
    )
      return { kind: 'blackhole' };
    let best: { i: number; d: number } | null = null;
    for (const s of SECTORS) {
      const p = this.toScreen(s.x, s.y);
      const d = Math.hypot(p.x - x, p.y - y);
      const dx = Math.abs(p.x - x);
      const dy = y - p.y;
      if ((d < 46 || (dx < 75 && dy > 0 && dy < 70)) && (!best || d < best.d))
        best = { i: s.index, d };
    }
    return best ? { kind: 'system', i: best.i } : null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    if (this.transitions.busy) {
      this.drop(e);
      return;
    }
    this.drag = {
      x: e.clientX,
      y: e.clientY,
      cam: copyCamera(this.camera),
      moved: false,
    };
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.drag) {
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      if (!this.drag.moved && Math.hypot(dx, dy) > 5) this.drag.moved = true;
      if (this.drag.moved && !this.transitions.busy) {
        // A rubber band: the view follows the hand less and less, so it
        // never pans off into empty space, and springs back on release.
        const R = Math.min(this.W, this.H) * 0.22;
        const band = (d: number) => R * Math.tanh(d / R);
        this.camera = {
          ...this.drag.cam,
          x: this.drag.cam.x - band(dx) / this.camera.s,
          y: this.drag.cam.y - band(dy) / this.camera.s,
        };
        this.canvas.style.cursor = 'grabbing';
      }
      return;
    }
    if (e.target !== this.canvas) return;
    const hit = this.hitTest(e.clientX, e.clientY);
    this.hole.hoverTarget = hit?.kind === 'blackhole' ? 1 : 0;
    this.canvas.style.cursor = hit ? 'pointer' : 'grab';
  };

  private onPointerUp = (e: PointerEvent): void => {
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    this.canvas.style.cursor = 'grab';
    if (drag.moved) {
      if (!this.transitions.busy) void this.panBack(drag.cam);
      return;
    }
    if (this.transitions.busy) return;
    const hit = this.hitTest(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === 'blackhole') this.freeFlight();
    else if (hit.kind === 'waypoint') this.glideTo(hit.n);
    else if (!this.ui.hole && hit.i === this.ui.sector) this.zoomIn();
    else this.selectSystem(hit.i);
  };

  // ---------- Debug API (for the Playwright recorder) ----------

  private debugLayers(): Record<string, Container> {
    return {
      farStars: this.stars.back.children[0] as Container,
      nebulae: this.stars.back.children[1] as Container,
      starLayers: this.stars.back,
      galaxy: this.galaxyLayer,
      world: this.world,
      streaks: this.stars.front,
      labels: this.labelLayer,
      screenFx: this.screenFx,
      chrome: this.chromeLayer,
    };
  }

  private installDebug(): void {
    const api = {
      scenarios: SCENARIO_NAMES,
      setScenario: (name: string) => this.loadScenario(name),
      state: () => ({
        scenario: this.ui.scenario,
        zoom: this.ui.zoom,
        sector: this.ui.sector,
        waypoint: this.ui.waypoint,
        camera: copyCamera(this.camera),
        zoomMix: this.zoomMix(),
        busy: this.transitions.busy,
        transitions: this.transitions.names,
        cardShown: this.ui.cardShown,
        copilot: this.ui.copilot?.text ?? null,
        chips: this.ui.copilot?.chips.map((c) => c.label) ?? [],
        droppedKeys: this.ui.droppedKeys,
        hole: this.ui.hole,
        /** The black hole's centre on screen (click it at galaxy zoom). */
        holeScreen: this.blackHoleScreen(),
        runSpeed: this.runSpeedNow(),
        viewport: { w: this.W, h: this.H, dpr: this.dpr },
        renderer: this.app?.renderer.name,
        pixiReleases,
      }),
      frames: () => this.meter.stats(),
      /** How the last star-system framing went: 0 kept the whole system clear, 1 two either side, 2 one, 3 no sun, 4 nothing. */
      lastFrame: () => this.lastFrame,
      transitionStats: () => [...this.transitions.records],
      /** Screenshots only: play every transition `k` times slower (frame stats then mean nothing). */
      slowmo: (k: number) => {
        this.transitions.timeScale = k;
      },
      resetTransitionStats: () => {
        this.transitions.records.length = 0;
      },
      zoomIn: () => this.zoomIn(),
      zoomOut: () => this.zoomOut(),
      glideTo: (n: number) => this.glideTo(n),
      selectSystem: (i: number) => this.selectSystem(i),
      move: (dir: 1 | -1) => this.move(dir),
      pressChip: (i: number) => this.pressChip(i),
      freeFlight: () => this.freeFlight(),
      /** At galaxy zoom: select the black hole at the centre (as the arrow keys reach it). */
      selectHole: () => this.selectSystem(SECTORS.length),
      /** Force a Run's Overdrive on or off (null follows the real Run). */
      overdrive: (on: boolean | null) => {
        this.forced.overdrive = on;
      },
      /** Force a Run's Multiplier (1 to 4; null follows the real Run). */
      multiplier: (m: number | null) => {
        this.forced.multiplier = m;
      },
      /** Force the Backdrop a Run's space takes (STARFIELD, NEBULA, AURORA, DEEP_VOID; null: the equipped one). */
      backdrop: (id: BackdropId | null) => {
        this.forced.backdrop = id;
      },
      /**
       * Play the jump drive now, from here to star system `sector` (default:
       * the next one in, or the one before at the core). For recording.
       */
      jump: (sector?: number) => this.jumpTo(sector),
      dimTo: (a: number, ms?: number) => this.dimTo(a, ms),
      layers: () => Object.keys(this.debugLayers()),
      setLayerVisible: (name: string, visible: boolean) => {
        const l = this.debugLayers()[name];
        if (l) l.visible = visible;
      },
      idle: () =>
        new Promise<void>((resolve) => {
          const check = () =>
            this.transitions.busy ? requestAnimationFrame(check) : resolve();
          check();
        }),
    };
    (window as unknown as { __galaxy: typeof api }).__galaxy = api;
  }
}
