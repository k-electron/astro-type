/**
 * PROTOTYPE (#199), part 2. The journey: every place beyond the map (the Run,
 * the Debrief, the Pause Menu, the Hangar, Analytics, Free Flight) and every
 * transition between them and the map.
 *
 * The prototype's real Game decides where the player is (ADR-0001): the
 * journey watches its screen and, when it changes, plays the transition from
 * the place showing to the new one. So a move made anywhere (a chip, the HUD,
 * the real Hangar's Back button, Esc through the real keyboard adapter, the
 * last key of a Run) plays the same transition.
 *
 * Every transition is a sequence on the scene's one transition runner: it
 * holds the input lock (keys and clicks are dropped, never queued), records
 * its frame times under its name, and the camera never cuts. DOM layers move
 * by inline styles written each frame from the tweens, never by React.
 */
import type { DebriefResult } from '../../game/run';
import type { Screen } from '../../game/machine';
import { roundDown } from '../roundDown';
import { clamp01, ease, smoothstep } from './camera';
import { COPILOT_LEFT, COPILOT_SIZE, type GalaxyScene, HUD_H } from './GalaxyScene';
import { SECTORS, waypoint } from './path';
import {
  detourText,
  keyAccuracy,
  playMadeUpRun,
  type ProtoGame,
  starsFor,
  waypointText,
} from './protoGame';
import type { Chip, CopilotLine, Profile } from './scenarios';
import { waypointOpen } from './scenarios';
import { sounds } from './sound';
import { getDeckSession } from '../../deck/deckSession';

export type Place =
  | 'map'
  | 'debrief'
  | 'run'
  | 'pause'
  | 'hangar'
  | 'analytics'
  | 'free-flight';

export interface DetourBoxes {
  key: string;
  runs: number;
  /** The Runs before this one: the key's accuracy in each. */
  history: number[];
  /** This Run's accuracy on the key. */
  pct: number;
  passPct: number;
  passed: boolean;
  /** The key's accuracy when the Detour began (the moon's "81%"). */
  before: number;
}

export interface DebriefModel {
  id: number;
  kind: 'waypoint' | 'detour' | 'practice';
  /** The Waypoint flown (null for a Free Flight). */
  n: number | null;
  result: DebriefResult;
  stars: number;
  bestBefore: number;
  bestAfter: number;
  detour?: DetourBoxes;
  /** Bonus Credits (a passed Detour). */
  bonus: number;
  copilot: CopilotLine;
  /** Was it a real Run just played (true) or a made-up one (a scenario)? */
  live: boolean;
}

export interface JourneyUi {
  place: Place;
  run: boolean;
  pause: boolean;
  hangar: boolean;
  analytics: boolean;
  freeFlight: boolean;
  debrief: DebriefModel | null;
  muted: boolean;
  /** Set once the real game exists (the places render from it). */
  ready: boolean;
}

type RunMode = 'waypoint' | 'detour' | 'free';
interface RunContext {
  mode: RunMode;
  n: number | null;
}

/** The made-up Detour history before the Runs we play: the key's accuracy each Run. */
const DETOUR_HISTORY = [84, 88, 91, 93];
const DETOUR_PASS = 95;
const DETOUR_BONUS = 150;
const FORM_MS = 360;
const PANEL_MS = 330;

const MAP_SCREENS: Screen[] = ['academy-home', 'galaxy-map'];

export class Journey {
  readonly proto: ProtoGame;
  ui: JourneyUi = {
    place: 'map',
    run: false,
    pause: false,
    hangar: false,
    analytics: false,
    freeFlight: false,
    debrief: null,
    muted: false,
    ready: false,
  };
  private listeners = new Set<() => void>();
  private els = new Map<string, HTMLElement>();
  private refs = new Map<string, (el: HTMLElement | null) => void>();
  private screen: Screen = 'academy-home';
  private driving = 0;
  private chain: Promise<unknown> = Promise.resolve();
  private run: RunContext = { mode: 'waypoint', n: null };
  /** Where the camera is: on the map, dived into a Waypoint, or fallen into the black hole. */
  private pose: 'map' | 'dived' | 'fallen' = 'map';
  private debriefId = 0;
  private stopGame: (() => void) | null = null;
  private generation = 0;

  constructor(
    readonly scene: GalaxyScene,
    proto: ProtoGame,
  ) {
    this.proto = proto;
    proto.game.send({ type: 'OPEN_GALAXY_MAP' });
    this.screen = proto.game.getState().screen;
    this.stopGame = proto.game.subscribe(this.onGame);
    this.ui = { ...this.ui, ready: true };
    // The Action Deck's PixiJS Application starts now, off the page, so the
    // first Run doesn't pay for it mid-flight.
    getDeckSession({ game: proto.game, onFrame: proto.onFrame });
    scene.hooks = {
      launch: (n, mode) => this.launch(n, mode),
      closeDebrief: () => this.closeDebrief(),
      freeFlight: () => this.openFreeFlight(),
      scenarioLoaded: () => this.scenarioLoaded(),
      keyMode: () =>
        this.ui.place === 'map'
          ? 'map'
          : this.ui.place === 'debrief'
            ? 'debrief'
            : 'pass',
    };
    // Clicks and scrolls during a transition are dropped too, whatever they land on.
    for (const type of ['pointerdown', 'mousedown', 'click', 'wheel'])
      window.addEventListener(type, this.dropPointer, {
        capture: true,
        passive: false,
      });
  }

  destroy(): void {
    this.stopGame?.();
    for (const type of ['pointerdown', 'mousedown', 'click', 'wheel'])
      window.removeEventListener(type, this.dropPointer, { capture: true });
  }

  private dropPointer = (e: Event): void => {
    if (!this.scene.transitions.busy) return;
    const t = e.target as HTMLElement | null;
    // The prototype's own switcher stays usable.
    if (t?.closest?.('.gx-pill')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'pointerdown') {
      this.scene.patch({ droppedKeys: this.scene.ui.droppedKeys + 1 });
    }
  };

  // ---------- Store and element refs for React ----------

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getUi = (): JourneyUi => this.ui;
  private set(p: Partial<JourneyUi>): void {
    this.ui = { ...this.ui, ...p };
    for (const l of this.listeners) l();
  }

  /** A stable callback ref that registers the element under `name`. */
  ref(name: string): (el: HTMLElement | null) => void {
    let r = this.refs.get(name);
    if (!r) {
      r = (el) => {
        if (el) this.els.set(name, el);
        else this.els.delete(name);
      };
      this.refs.set(name, r);
    }
    return r;
  }
  el(name: string): HTMLElement | undefined {
    return this.els.get(name);
  }
  /** Wait (holding the lock) until React has mounted the element. */
  private async mounted(...names: string[]): Promise<void> {
    for (let i = 0; i < 90; i++) {
      if (names.every((n) => this.els.has(n))) {
        // One more frame, so layout has settled.
        await new Promise((r) => requestAnimationFrame(r));
        return;
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
  }
  private style(name: string, css: Partial<CSSStyleDeclaration>): void {
    const el = this.els.get(name);
    if (el) Object.assign(el.style, css);
  }

  // ---------- The real game, and where it says the player is ----------

  private ensureGame(): ProtoGame {
    return this.proto;
  }

  private get game() {
    return this.proto.game;
  }

  /** Housekeeping sends that play no transition. */
  private quietly(e: Parameters<ProtoGame['game']['send']>[0]): void {
    this.driving++;
    try {
      this.game.send(e);
    } finally {
      this.driving--;
      this.screen = this.game.getState().screen;
    }
  }

  private onGame = (): void => {
    const to = this.game.getState().screen;
    if (to === this.screen) return;
    this.screen = to;
    if (this.driving > 0) return;
    this.queue(() => this.route(to));
  };

  private queue(fn: () => Promise<unknown>): void {
    const gen = this.generation;
    this.chain = this.chain
      .then(async () => {
        await this.scene.transitions.whenIdle();
        if (gen === this.generation) await fn();
      })
      .catch((e) => console.error(e));
  }

  /** The game's screen changed to `to`: play the way there from the place showing. */
  private async route(to: Screen): Promise<void> {
    const from = this.ui.place;
    if (to === 'flight-deck') {
      if (from === 'pause') return void (await this.pauseOut());
      if (from === 'free-flight') return void (await this.freeFlightLaunch());
      if (from === 'map' || from === 'debrief')
        return void (await this.runIn());
      return;
    }
    if (to === 'debrief' && from === 'run') return void (await this.runOut());
    if (to === 'pause-menu' && from === 'run')
      return void (await this.pauseIn());
    if (MAP_SCREENS.includes(to)) {
      if (to === 'academy-home') this.quietly({ type: 'OPEN_GALAXY_MAP' });
      if (from === 'pause') return void (await this.abandonToMap());
      if (from === 'hangar') return void (await this.hangarOut());
      if (from === 'analytics') return void (await this.analyticsOut());
      if (from === 'free-flight') return void (await this.freeFlightOut());
      return;
    }
    if (from === 'map') {
      if (to === 'hangar') return void (await this.hangarIn());
      if (to === 'analytics') return void (await this.analyticsIn());
      if (to === 'free-flight') return void (await this.freeFlightIn());
    }
    console.warn(`[journey] no transition from ${from} to ${to}`);
  }

  // ---------- Moves the map and the HUD ask for ----------

  /** A Run of Waypoint `n` (a chip, [Fly], or the Debrief's chip). */
  launch(n: number, mode: 'waypoint' | 'detour'): void {
    if (this.scene.transitions.busy) return;
    if (this.ui.place !== 'map' && this.ui.place !== 'debrief') return;
    const detour = this.scene.ui.profile.detour;
    const text =
      mode === 'detour' && detour
        ? detourText(detour.waypoint, detour.key)
        : waypointText(n);
    this.run = { mode: mode === 'detour' ? 'detour' : 'waypoint', n };
    this.ensureGame().hold(true);
    this.game.send({ type: 'LAUNCH_FREE_FLIGHT', text });
  }

  openHangar(): void {
    if (this.scene.transitions.busy || this.ui.place !== 'map') return;
    this.game.send({ type: 'OPEN_HANGAR' });
  }
  openAnalytics(): void {
    if (this.scene.transitions.busy || this.ui.place !== 'map') return;
    this.game.send({ type: 'OPEN_ANALYTICS' });
  }
  openFreeFlight(): void {
    if (this.scene.transitions.busy || this.ui.place !== 'map') return;
    this.scene.pulseHole();
    this.game.send({ type: 'OPEN_FREE_FLIGHT' });
  }

  toggleMute(): void {
    sounds.muted = !sounds.muted;
    this.set({ muted: sounds.muted });
  }

  // ---------- Waypoint → Run ----------

  /** Fly into the Waypoint as the Action Deck forms around the text. */
  private async runIn(): Promise<void> {
    const proto = this.ensureGame();
    proto.hold(true);
    const scene = this.scene;
    const n = this.run.n ?? scene.ui.waypoint;
    await scene.transitions.sequence('run-in', async (alive) => {
      if (this.ui.place === 'debrief') {
        if (!(await this.debriefPanelOut(alive, true))) return;
      }
      scene.patch({ cardShown: false });
      scene.say(null);
      // Mount the Flight Deck first, unseen, so its first layout and draw
      // don't land in the flight.
      this.set({ run: true, place: 'run' });
      await this.mounted('run', 'runText', 'runHud', 'runDeck');
      if (!alive()) return;
      if (!(await scene.tween('run-in-mount', 60, () => {})) || !alive())
        return;
      if (scene.ui.zoom !== 'system' || scene.ui.waypoint !== n) {
        if (!(await scene.goToInner(n)) || !alive()) return;
        scene.patch({ cardShown: false });
      }
      // Where the text sits once formed, and where the planet is now.
      this.style('run', { opacity: '1' });
      const textEl = this.el('runText');
      const box = textEl?.getBoundingClientRect();
      const w = waypoint(n);
      const from = { ...scene.camera };
      const to = { x: w.x, y: w.y, s: from.s * 36 };
      const dim0 = scene.dimNow;
      sounds.whoosh(1000, 'in');
      const ok = await scene.tween('run-in-dive', 1000, (t) => {
        const e = t * t;
        // The ship flies into the planet: scale in log space, so it accelerates.
        const c = ease.inOutSine(clamp01(t / 0.5));
        scene.camera = {
          x: from.x + (to.x - from.x) * c,
          y: from.y + (to.y - from.y) * c,
          s: Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e),
        };
        const planet = scene.waypointOnScreen(n);
        scene.diveFade = smoothstep(0.72, 1, t);
        scene.chromeAlpha = 1 - smoothstep(0, 0.35, t);
        scene.holeAlpha = 1 - smoothstep(0, 0.35, t);
        scene.setDim(dim0 + (0.5 - dim0) * smoothstep(0.3, 1, t));
        // The text grows out of the planet.
        const k = ease.outCubic(clamp01((t - 0.55) / 0.45));
        if (textEl && box) {
          const dx = planet.x - (box.left + box.width / 2);
          const dy = planet.y - (box.top + box.height / 2);
          textEl.style.transform = `translate(${dx * (1 - k)}px, ${dy * (1 - k)}px) scale(${0.12 + 0.88 * k})`;
          textEl.style.opacity = String(clamp01(k * 1.6));
        }
      });
      if (!ok || !alive()) return;
      this.pose = 'dived';
      await this.formDeck(alive);
    });
    if (this.ui.place === 'run') {
      scene.drift = 1;
      proto.hold(false);
    }
  }

  /** The Action Deck forms around the text: readouts drop in, the deck rises, a ring flashes out. */
  private async formDeck(alive: () => boolean): Promise<boolean> {
    sounds.click(true);
    const ring = this.el('runRing');
    const text = this.el('runText');
    const tb = text?.getBoundingClientRect();
    if (ring && tb) {
      ring.style.left = `${tb.left + tb.width / 2}px`;
      ring.style.top = `${tb.top + tb.height / 2}px`;
    }
    const ok = await this.scene.tween('run-in-form', FORM_MS, (t) => {
      const e = ease.outCubic(t);
      this.style('runText', { transform: 'none', opacity: '1' });
      this.style('runHud', {
        transform: `translateY(${-28 * (1 - e)}px)`,
        opacity: String(e),
      });
      this.style('runDeck', {
        transform: `translateY(${90 * (1 - e)}px) scale(${0.94 + 0.06 * e})`,
        opacity: String(clamp01(e * 1.4)),
      });
      if (ring) {
        ring.style.transform = `translate(-50%, -50%) scale(${0.4 + 2.2 * e})`;
        ring.style.opacity = String(0.9 * (1 - t));
      }
    });
    return ok && alive();
  }

  // ---------- Run → Debrief ----------

  /** The Run fades back to the map, and the Debrief panel slides over it. */
  private async runOut(): Promise<void> {
    const scene = this.scene;
    const result = this.game.getState().debrief;
    if (!result) return;
    const model = this.liveDebrief(result);
    await scene.transitions.sequence('run-out', async (alive) => {
      scene.drift = 0;
      const back = this.backToMap('run-out', 950);
      sounds.whoosh(950, 'out');
      const fade = scene.tween('run-out-fade', 420, (t) => {
        const e = ease.inOutSine(t);
        this.style('run', {
          opacity: String(1 - e),
          transform: `scale(${1 - 0.04 * e})`,
        });
      });
      const [a, b] = await Promise.all([fade, back]);
      if (!a || !b || !alive()) return;
      this.set({ run: false });
      await this.debriefIn(model, alive);
    });
  }

  /** The camera comes back out of the Waypoint (or up out of the black hole), dim for a panel. */
  private async backToMap(name: string, ms: number, dimTo = 0.62, hole = false) {
    const scene = this.scene;
    const n = scene.ui.waypoint;
    const to = scene.systemView(n);
    const from = { ...scene.camera };
    const dim0 = scene.dimNow;
    const fall0 = scene.fall;
    const dive0 = scene.diveFade;
    const ok = await scene.tween(`${name}-pull`, ms, (t) => {
      const e = ease.inOutCubic(t);
      if (this.pose === 'dived') {
        scene.camera = {
          x: from.x + (to.x - from.x) * e,
          y: from.y + (to.y - from.y) * e,
          s: Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e),
        };
      }
      scene.fall = fall0 * (1 - e);
      scene.diveFade = dive0 * (1 - smoothstep(0.3, 0.75, t));
      scene.chromeAlpha = smoothstep(0.5, 1, t);
      // The black hole shows again only on the bare map (a Debrief covers its corner).
      scene.holeAlpha =
        this.pose === 'fallen' ? 1 - (hole ? 0 : smoothstep(0.6, 1, t)) : hole ? smoothstep(0.5, 1, t) : 0;
      scene.setDim(dim0 + (dimTo - dim0) * e);
    });
    if (ok) {
      if (this.pose === 'dived') scene.camera = to;
      this.pose = 'map';
    }
    return ok;
  }

  // ---------- The Debrief panel ----------

  private async debriefIn(
    model: DebriefModel,
    alive: () => boolean,
  ): Promise<boolean> {
    const scene = this.scene;
    scene.patch({ cardShown: false });
    this.set({ debrief: model, place: 'debrief' });
    await this.mounted('debrief');
    if (!alive()) return false;
    scene.holeAlpha = 0;
    sounds.click(true);
    scene.say(model.copilot);
    const ok = await scene.tween('debrief-in', PANEL_MS, (t) => {
      const e = ease.outCubic(t);
      this.style('debrief', {
        transform: `translateX(${56 * (1 - e)}px)`,
        opacity: String(clamp01(e * 1.3)),
      });
      if (scene.dimNow < 0.6) scene.setDim(0.62 * e);
    });
    if (!ok || !alive()) return false;
    return this.debriefMoments(model, alive);
  }

  /** The Stars light one by one; a best that rises flies into the gauge; Credits fly into cargo. */
  private async debriefMoments(
    model: DebriefModel,
    alive: () => boolean,
  ): Promise<boolean> {
    const scene = this.scene;
    if (model.kind === 'waypoint' && model.stars > 0) {
      const stars = [0, 1, 2].map((i) => this.el(`dstar${i}`));
      const per = 170;
      let ticked = -1;
      const ok = await scene.tween(
        'debrief-stars',
        per * model.stars + 260,
        (t) => {
          const at = t * (per * model.stars + 260);
          for (let i = 0; i < model.stars; i++) {
            const k = clamp01((at - i * per) / 300);
            const s = stars[i];
            if (!s) continue;
            if (k > 0 && ticked < i) {
              ticked = i;
              sounds.tick(i);
              s.classList.add('gx-dstar-on');
            }
            s.style.transform = `scale(${k === 0 ? 1 : 1 + 0.45 * Math.sin(Math.PI * k)})`;
          }
        },
      );
      if (!ok || !alive()) return false;
    }
    const flights: Promise<boolean>[] = [];
    if (model.kind === 'waypoint' && model.bestAfter > model.bestBefore) {
      const from: HTMLElement[] = [];
      for (let i = model.bestBefore; i < model.bestAfter; i++) {
        const s = this.el(`dstar${i}`);
        if (s) from.push(s);
      }
      this.el('dbest')?.classList.add('gx-best-up');
      flights.push(
        this.flyTo('stars-to-gauge', from, '.gx-gauge-bar', '★', 'gx-flyer-star', () =>
          scene.bumpGauge(),
        ).then((ok) => {
          if (ok && model.n !== null) scene.setBest(model.n, model.bestAfter);
          return ok;
        }),
      );
    }
    const credits = model.result.creditsEarned;
    if (credits > 0 || model.bonus > 0) {
      const src: HTMLElement[] = [];
      const c = this.el('dcredits');
      if (c) src.push(c);
      const b = this.el('dbonus');
      if (b && model.bonus > 0) src.push(b, b, b);
      const share = (credits + model.bonus) / Math.max(1, src.length);
      let left = credits + model.bonus;
      flights.push(
        this.flyTo('credits-to-cargo', src, '.gx-cargo', '◆', 'gx-flyer-credit', () => {
          const x = Math.min(left, Math.round(share));
          left -= x;
          scene.addCredits(x);
        }).then((ok) => {
          if (ok && left > 0) scene.addCredits(left);
          return ok;
        }),
      );
    }
    const done = await Promise.all(flights);
    return done.every(Boolean) && alive();
  }

  /**
   * Fly a token from each source element to the target (the gauge, cargo),
   * staggered, along a curve. `land` runs as each one lands.
   */
  private flyTo(
    name: string,
    sources: HTMLElement[],
    targetSel: string,
    glyph: string,
    cls: string,
    land: () => void,
  ): Promise<boolean> {
    const layer = this.el('fly');
    const target = document.querySelector(targetSel) as HTMLElement | null;
    if (!layer || !target || sources.length === 0) return Promise.resolve(true);
    const tr = target.getBoundingClientRect();
    const tx = targetSel === '.gx-gauge-bar' ? tr.left + tr.width * 0.5 : tr.left + 18;
    const ty = tr.top + tr.height / 2;
    const tokens = sources.map((src) => {
      const r = src.getBoundingClientRect();
      const el = document.createElement('div');
      el.className = `gx-flyer ${cls}`;
      el.textContent = glyph;
      layer.appendChild(el);
      return { el, x: r.left + r.width / 2, y: r.top + r.height / 2, landed: false };
    });
    const each = 640;
    const gap = 140;
    const total = each + gap * (tokens.length - 1);
    return this.scene
      .tween(name, total, (t) => {
        const at = t * total;
        for (const [i, tok] of tokens.entries()) {
          const k = clamp01((at - i * gap) / each);
          const e = ease.inOutCubic(k);
          // A curve that rises and swings toward the target.
          const cx = (tok.x + tx) / 2 + (tok.x > tx ? 60 : -60);
          const cy = Math.min(tok.y, ty) - 140;
          const x = (1 - e) ** 2 * tok.x + 2 * (1 - e) * e * cx + e * e * tx;
          const y = (1 - e) ** 2 * tok.y + 2 * (1 - e) * e * cy + e * e * ty;
          const sc = k === 0 ? 0 : 0.6 + 0.9 * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k) + 0.5 * (1 - k);
          tok.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${sc})`;
          tok.el.style.opacity = k === 0 || k === 1 ? '0' : '1';
          if (k >= 1 && !tok.landed) {
            tok.landed = true;
            land();
            sounds.tick(4 + i);
            target.classList.remove('gx-hit');
            void target.offsetWidth;
            target.classList.add('gx-hit');
          }
        }
      })
      .then((ok) => {
        for (const tok of tokens) tok.el.remove();
        return ok;
      });
  }

  private async debriefPanelOut(
    alive: () => boolean,
    undim: boolean,
  ): Promise<boolean> {
    const scene = this.scene;
    sounds.click(false);
    scene.say(null);
    const dim0 = scene.dimNow;
    const ok = await scene.tween('debrief-out', 300, (t) => {
      const e = ease.inCubic(t);
      this.style('debrief', {
        transform: `translateX(${56 * e}px)`,
        opacity: String(1 - e),
      });
      if (undim) {
        scene.setDim(dim0 * (1 - ease.inOutSine(t)));
        scene.holeAlpha = t;
      }
    });
    if (!ok || !alive()) return false;
    this.set({ debrief: null, place: 'map' });
    return true;
  }

  /** Close the Debrief: back to the map at the star system. A passed Detour's moon leaves. */
  closeDebrief(): void {
    if (this.scene.transitions.busy || this.ui.place !== 'debrief') return;
    const model = this.ui.debrief;
    if (this.game.getState().screen === 'debrief')
      this.quietly({ type: 'OPEN_GALAXY_MAP' });
    const scene = this.scene;
    void scene.transitions.sequence('debrief-close', async (alive) => {
      if (!(await this.debriefPanelOut(alive, true))) return;
      scene.holeAlpha = 1;
      if (model?.detour) {
        const d = model.detour;
        if (d.passed) {
          if (!(await scene.moonLeaves()) || !alive()) return;
        } else {
          scene.setDetourRuns(d.history.length + 1);
        }
      }
      scene.patch({ cardShown: true });
      scene.say(this.mapLine(model));
      await scene.tween('panel-in', PANEL_MS, () => {});
    });
  }

  // ---------- Pause ----------

  /** The view dims, and the Pause Menu shows over the Run. */
  private async pauseIn(): Promise<void> {
    await this.scene.transitions.sequence('pause-in', async (alive) => {
      this.set({ pause: true, place: 'pause' });
      await this.mounted('pause', 'pauseCard');
      if (!alive()) return;
      sounds.click(true);
      await this.scene.tween('pause-dim', 300, (t) => {
        const e = ease.outCubic(t);
        this.style('pause', { opacity: String(e) });
        this.style('pauseCard', {
          transform: `scale(${0.94 + 0.06 * e})`,
          opacity: String(e),
        });
        this.style('run', { filter: `saturate(${1 - 0.6 * e})` });
      });
    });
  }

  private async pauseOut(): Promise<void> {
    const proto = this.ensureGame();
    proto.hold(true);
    await this.scene.transitions.sequence('pause-out', async (alive) => {
      sounds.click(false);
      const ok = await this.scene.tween('pause-undim', 300, (t) => {
        const e = ease.inOutSine(t);
        this.style('pause', { opacity: String(1 - e) });
        this.style('pauseCard', {
          transform: `scale(${1 - 0.04 * e})`,
          opacity: String(1 - e),
        });
        this.style('run', { filter: `saturate(${0.4 + 0.6 * e})` });
      });
      if (!ok || !alive()) return;
      this.style('run', { filter: '' });
      this.set({ pause: false, place: 'run' });
    });
    if (this.ui.place === 'run') proto.hold(false);
  }

  /** Back to the map from the Pause Menu: the Run is abandoned, and the ship pulls back out. */
  private async abandonToMap(): Promise<void> {
    const scene = this.scene;
    await scene.transitions.sequence('run-abandon', async (alive) => {
      scene.drift = 0;
      sounds.whoosh(950, 'out');
      const fade = scene.tween('run-abandon-fade', 420, (t) => {
        const e = ease.inOutSine(t);
        this.style('pause', { opacity: String(1 - e) });
        this.style('run', {
          opacity: String(1 - e),
          transform: `scale(${1 - 0.04 * e})`,
        });
      });
      const back = this.backToMap('run-abandon', 950, 0, true);
      const [a, b] = await Promise.all([fade, back]);
      if (!a || !b || !alive()) return;
      this.set({ run: false, pause: false, place: 'map' });
      scene.holeAlpha = 1;
      scene.patch({ cardShown: true });
      scene.say({
        text: 'Run left behind. The map is here when you are ready.',
        chips: [
          {
            label: `Fly ${waypoint(scene.ui.waypoint).name}`,
            action: { kind: 'fly', n: scene.ui.waypoint },
          },
        ],
      });
      await scene.tween('panel-in', PANEL_MS, () => {});
    });
  }

  // ---------- Hangar: a turn into the ship's bay ----------

  private turn(k: number): void {
    const W = window.innerWidth;
    const P = W / 2;
    // A cube seen from inside: the map is the face ahead, the bay the face to the right.
    this.style('cube', {
      transform: `translateZ(${P}px) rotateY(${90 * k}deg) translateZ(${-P}px)`,
    });
  }

  private async hangarIn(): Promise<void> {
    const scene = this.scene;
    await scene.transitions.sequence('hangar-in', async (alive) => {
      scene.patch({ cardShown: false });
      scene.say(null);
      this.set({ hangar: true, place: 'hangar' });
      await this.mounted('bay', 'hangarPanel');
      if (!alive()) return;
      this.style('turnWrap', { perspective: `${window.innerWidth / 2}px` });
      this.style('hangarPanel', { opacity: '0', transform: 'translateY(26px)' });
      sounds.whoosh(1000, 'in', 0.6);
      const ok = await scene.tween('hangar-turn', 1000, (t) => {
        this.turn(ease.inOutCubic(t));
        scene.setDim(0.35 * ease.inOutSine(t));
      });
      if (!ok || !alive()) return;
      // At rest in the bay, lay its face flat (the same picture): 3D faces
      // don't take clicks reliably, and the map behind takes none.
      this.style('stage', { visibility: 'hidden' });
      this.style('cube', { transform: '' });
      this.style('bay', { transform: 'none' });
      sounds.click(true);
      await scene.tween('hangar-panel', PANEL_MS, (t) => {
        const e = ease.outCubic(t);
        this.style('hangarPanel', {
          opacity: String(e),
          transform: `translateY(${26 * (1 - e)}px)`,
        });
      });
    });
  }

  private async hangarOut(): Promise<void> {
    const scene = this.scene;
    await scene.transitions.sequence('hangar-out', async (alive) => {
      sounds.click(false);
      let ok = await scene.tween('hangar-panel-out', 240, (t) => {
        const e = ease.inCubic(t);
        this.style('hangarPanel', {
          opacity: String(1 - e),
          transform: `translateY(${20 * e}px)`,
        });
      });
      if (!ok || !alive()) return;
      this.style('stage', { visibility: '' });
      this.style('bay', { transform: '' });
      this.turn(1);
      sounds.whoosh(1000, 'out', 0.6);
      ok = await scene.tween('hangar-turn-back', 1000, (t) => {
        this.turn(1 - ease.inOutCubic(t));
        scene.setDim(0.35 * (1 - ease.inOutSine(t)));
      });
      if (!ok || !alive()) return;
      this.style('cube', { transform: '' });
      this.set({ hangar: false, place: 'map' });
      await this.mapBack(alive);
    });
  }

  /** Back on the map: the card and the Co-pilot come back. */
  private async mapBack(alive: () => boolean): Promise<void> {
    if (!alive()) return;
    const scene = this.scene;
    scene.chromeAlpha = 1;
    scene.holeAlpha = 1;
    scene.patch({ cardShown: true });
    scene.say(scene.ui.profile.copilot);
    await scene.tween('panel-in', PANEL_MS, () => {});
  }

  // ---------- Analytics: the dashboard rises out of the console ----------

  private async analyticsIn(): Promise<void> {
    const scene = this.scene;
    await scene.transitions.sequence('analytics-in', async (alive) => {
      scene.patch({ cardShown: false });
      scene.say(null);
      this.set({ analytics: true, place: 'analytics' });
      await this.mounted('console', 'dash');
      if (!alive()) return;
      sounds.whoosh(1000, 'in', 0.8);
      let clicked = false;
      const ok = await scene.tween('dashboard-rise', 1000, (t) => {
        const c = ease.outCubic(clamp01(t / 0.45));
        const d = ease.inOutCubic(clamp01((t - 0.3) / 0.7));
        this.style('console', { transform: `translateY(${100 * (1 - c)}%)` });
        this.style('dash', {
          transform: `translateY(${104 * (1 - d)}%)`,
          opacity: String(clamp01(d * 3)),
        });
        this.style('stage', {
          transform: `translateY(${-34 * c}px) scale(${1 + 0.05 * c})`,
        });
        scene.setDim(0.7 * c);
        scene.chromeAlpha = 1 - c;
        scene.holeAlpha = 1 - c;
        if (!clicked && t > 0.92) {
          clicked = true;
          sounds.click(true);
        }
      });
      if (!ok || !alive()) return;
    });
  }

  private async analyticsOut(): Promise<void> {
    const scene = this.scene;
    await scene.transitions.sequence('analytics-out', async (alive) => {
      sounds.whoosh(800, 'out', 0.8);
      const ok = await scene.tween('dashboard-sink', 800, (t) => {
        const d = ease.inOutCubic(clamp01(t / 0.65));
        const c = 1 - ease.inCubic(clamp01((t - 0.45) / 0.55));
        this.style('dash', {
          transform: `translateY(${104 * d}%)`,
          opacity: String(1 - smoothstep(0.7, 1, d)),
        });
        this.style('console', { transform: `translateY(${100 * (1 - c)}%)` });
        this.style('stage', {
          transform: `translateY(${-34 * c}px) scale(${1 + 0.05 * c})`,
        });
        scene.setDim(0.7 * c);
      });
      if (!ok || !alive()) return;
      this.style('stage', { transform: '' });
      this.set({ analytics: false, place: 'map' });
      await this.mapBack(alive);
    });
  }

  // ---------- Free Flight: a fall into the black hole ----------

  private async freeFlightIn(): Promise<void> {
    const scene = this.scene;
    await scene.transitions.sequence('free-flight-in', async (alive) => {
      scene.patch({ cardShown: false });
      scene.say(null);
      // Mount the real Free Flight screen first, unseen.
      this.set({ freeFlight: true, place: 'free-flight' });
      await this.mounted('ff', 'ffPanel');
      if (!alive()) return;
      sounds.whoosh(1100, 'in', 0.45);
      let ok = await scene.tween('black-hole-fall', 1100, (t) => {
        scene.fall = ease.inOutCubic(t);
      });
      if (!ok || !alive()) return;
      this.pose = 'fallen';
      sounds.click(true);
      ok = await scene.tween('free-flight-panel', PANEL_MS, (t) => {
        const e = ease.outCubic(t);
        this.style('ff', { opacity: String(clamp01(e * 2)) });
        this.style('ffPanel', {
          opacity: String(e),
          transform: `scale(${0.86 + 0.14 * e})`,
        });
      });
      if (ok) this.el('ffPanel')?.querySelector('textarea')?.focus();
    });
  }

  private async freeFlightOut(): Promise<void> {
    const scene = this.scene;
    await scene.transitions.sequence('free-flight-out', async (alive) => {
      sounds.click(false);
      (document.activeElement as HTMLElement | null)?.blur?.();
      let ok = await scene.tween('free-flight-panel-out', 240, (t) => {
        const e = ease.inCubic(t);
        this.style('ff', { opacity: String(1 - e) });
        this.style('ffPanel', {
          opacity: String(1 - e),
          transform: `scale(${1 - 0.12 * e})`,
        });
      });
      if (!ok || !alive()) return;
      this.set({ freeFlight: false });
      sounds.whoosh(1000, 'out', 0.45);
      ok = await scene.tween('black-hole-rise', 1000, (t) => {
        scene.fall = 1 - ease.inOutCubic(t);
      });
      if (!ok || !alive()) return;
      this.pose = 'map';
      this.set({ place: 'map' });
      await this.mapBack(alive);
    });
  }

  /** Free Flight's Start: its panel folds into the text, and the deck forms around it. */
  private async freeFlightLaunch(): Promise<void> {
    const proto = this.ensureGame();
    proto.hold(true);
    this.run = { mode: 'free', n: null };
    await this.scene.transitions.sequence('free-flight-launch', async (alive) => {
      sounds.whoosh(600, 'in', 0.7);
      let ok = await this.scene.tween('free-flight-fold', 300, (t) => {
        const e = ease.inCubic(t);
        this.style('ffPanel', {
          opacity: String(1 - e),
          transform: `scale(${1 - 0.25 * e})`,
        });
      });
      if (!ok || !alive()) return;
      this.set({ freeFlight: false, run: true, place: 'run' });
      await this.mounted('run', 'runText', 'runHud', 'runDeck');
      if (!alive()) return;
      this.style('run', { opacity: '1' });
      ok = await this.scene.tween('free-flight-text', 260, (t) => {
        const e = ease.outCubic(t);
        this.style('runText', {
          transform: `scale(${0.7 + 0.3 * e})`,
          opacity: String(e),
        });
      });
      if (!ok || !alive()) return;
      await this.formDeck(alive);
    });
    if (this.ui.place === 'run') proto.hold(false);
  }

  // ---------- Debrief models ----------

  private liveDebrief(result: DebriefResult): DebriefModel {
    const scene = this.scene;
    const { mode, n } = this.run;
    if (mode === 'free' || n === null) {
      const cur = scene.ui.profile.current;
      return {
        id: ++this.debriefId,
        kind: 'practice',
        n: null,
        result,
        stars: 0,
        bestBefore: 0,
        bestAfter: 0,
        bonus: 0,
        live: true,
        copilot: {
          text: `Free Flight logged: ${roundDown(result.wpm)} WPM at ${roundDown(result.accuracy)}%. It counts in Analytics, not for Stars.`,
          chips: [
            { label: `Fly ${waypoint(cur).name}`, action: { kind: 'fly', n: cur } },
            { label: 'Back to the map', action: { kind: 'close' } },
          ],
        },
      };
    }
    if (mode === 'detour') {
      const d = scene.ui.profile.detour;
      if (d) return this.detourModel(result, n, d, true);
    }
    return this.waypointModel(result, n, true);
  }

  private waypointModel(
    result: DebriefResult,
    n: number,
    live: boolean,
    bestOverride?: number,
  ): DebriefModel {
    const w = waypoint(n);
    const profile = this.scene.ui.profile;
    const stars = starsFor(result.wpm, result.accuracy, w);
    const bestBefore = bestOverride ?? profile.stars[n] ?? 0;
    const bestAfter = Math.max(bestBefore, stars);
    const after: Profile = { ...profile, stars: { ...profile.stars, [n]: bestAfter } };
    const next = SECTORS[w.sector].waypoints[w.index + 1];
    const nextOpens = next && !waypointOpen(profile, next.n) && waypointOpen(after, next.n);
    let text: string;
    const chips: Chip[] = [];
    if (stars === 0) {
      text = `${roundDown(result.accuracy)}% this time; the first Star needs 90%. Same again, a little slower?`;
      chips.push({ label: `Fly ${w.name} again`, action: { kind: 'fly', n } });
    } else if (bestAfter > bestBefore) {
      text = nextOpens
        ? `${stars} ★ on ${w.name}, and ${next.name} is open.`
        : `${stars} ★ on ${w.name}, a new best: ${bestAfter - bestBefore} more ★ in the jump drive.`;
      chips.push(
        nextOpens || (next && stars >= 2)
          ? { label: `Fly ${next.name}`, action: { kind: 'fly', n: next.n } }
          : { label: `Fly ${w.name} again`, action: { kind: 'fly', n } },
      );
    } else {
      const want = Math.min(3, bestBefore + 1);
      text =
        bestBefore >= 3
          ? `${stars} ★ this Run. ${w.name} is done at 3 ★.`
          : `${stars} ★ this Run; your best here is ${bestBefore}. ${want} ★ needs ${want === 2 ? `95% at ${w.wpm2}` : `98% at ${w.wpm3}`} WPM.`;
      chips.push({ label: `Fly ${w.name} again`, action: { kind: 'fly', n } });
    }
    chips.push({ label: 'Back to the map', action: { kind: 'close' } });
    return {
      id: ++this.debriefId,
      kind: 'waypoint',
      n,
      result,
      stars,
      bestBefore,
      bestAfter,
      bonus: 0,
      live,
      copilot: { text, chips },
    };
  }

  private detourModel(
    result: DebriefResult,
    n: number,
    d: NonNullable<Profile['detour']>,
    live: boolean,
  ): DebriefModel {
    const pct = keyAccuracy(result, d.key) ?? 0;
    const passed = pct >= DETOUR_PASS && result.wpm >= 10;
    const history = DETOUR_HISTORY.slice(0, d.runsDone);
    const left = d.runs - d.runsDone - 1;
    const w = waypoint(n);
    const copilot: CopilotLine = passed
      ? {
          text: `${d.key} is back to ${pct}%. The Detour is done, and the bonus is yours.`,
          chips: [
            { label: `Fly ${w.name}`, action: { kind: 'fly', n } },
            { label: 'Back to the map', action: { kind: 'close' } },
          ],
        }
      : {
          text:
            left > 0
              ? `${d.key} at ${pct}% this Run${pct > (history.at(-1) ?? 81) ? `, up from ${history.at(-1) ?? 81}%` : ''}. It passes at ${DETOUR_PASS}%; ${left} Detour ${left === 1 ? 'Run' : 'Runs'} left.`
              : `${d.key} at ${pct}%. That was the last Detour Run; the moon goes for now.`,
          chips: [
            { label: 'Fly the Detour', action: { kind: 'detour', n } },
            { label: 'Back to the map', action: { kind: 'close' } },
          ],
        };
    return {
      id: ++this.debriefId,
      kind: 'detour',
      n,
      result,
      stars: 0,
      bestBefore: 0,
      bestAfter: 0,
      detour: {
        key: d.key,
        runs: d.runs,
        history,
        pct,
        passPct: DETOUR_PASS,
        passed,
        before: 81,
      },
      bonus: passed ? DETOUR_BONUS : 0,
      live,
      copilot,
    };
  }

  /** What the Co-pilot says on the map once the Debrief closes. */
  private mapLine(model: DebriefModel | null): CopilotLine {
    const p = this.scene.ui.profile;
    if (!model || model.n === null) return p.copilot;
    const w = waypoint(model.n);
    if (model.detour?.passed)
      return {
        text: `${model.detour.key} fixed. ${w.name} still needs its first Star.`,
        chips: [{ label: `Fly ${w.name}`, action: { kind: 'fly', n: w.n } }],
      };
    if (model.detour)
      return {
        text: `${model.detour.key} Detour: ${model.detour.history.length + 1} of ${model.detour.runs} Runs done.`,
        chips: [
          { label: 'Fly the Detour', action: { kind: 'detour', n: w.n } },
        ],
      };
    const next = SECTORS[w.sector].waypoints[w.index + 1];
    if (next && waypointOpen(p, next.n) && (p.stars[next.n] ?? 0) === 0)
      return {
        text: `${next.name} is open. New keys, slow and sure.`,
        chips: [{ label: `Fly ${next.name}`, action: { kind: 'fly', n: next.n } }],
      };
    return {
      text: `${w.name} holds ${p.stars[w.n] ?? 0} ★.`,
      chips: [{ label: `Fly ${w.name}`, action: { kind: 'fly', n: w.n } }],
    };
  }

  // ---------- Scenarios ----------

  /** A scenario was loaded: everything beyond the map closes, then it opens. */
  private scenarioLoaded(): void {
    this.generation++;
    this.chain = Promise.resolve();
    const proto = this.ensureGame();
    proto.hold(false);
    const st = proto.game.getState();
    if (st.phase === 'running' || st.phase === 'paused')
      this.quietly({ type: 'PRESS_HOME' });
    if (!MAP_SCREENS.includes(this.game.getState().screen))
      this.quietly({ type: 'PRESS_HOME' });
    if (this.game.getState().screen !== 'galaxy-map')
      this.quietly({ type: 'OPEN_GALAXY_MAP' });
    this.pose = 'map';
    for (const name of ['stage', 'cube', 'run'])
      this.style(name, { transform: '', filter: '', opacity: '', visibility: '' });
    this.set({
      place: 'map',
      run: false,
      pause: false,
      hangar: false,
      analytics: false,
      freeFlight: false,
      debrief: null,
    });
    this.installDebug();
    const spec = this.scene.ui.profile.debrief;
    if (!spec) {
      void this.scene.opening();
      return;
    }
    void this.returnToDebrief();
  }

  /** A Debrief scenario: back from a Run, the map is already at the star system, and the Debrief shows. */
  private async returnToDebrief(): Promise<void> {
    const scene = this.scene;
    const profile = scene.ui.profile;
    const spec = profile.debrief;
    if (!spec) return;
    scene.parkAt(spec.waypoint);
    scene.setFade(1);
    scene.setDim(0.62);
    scene.patch({ cardShown: false });
    await scene.transitions.sequence('return', async (alive) => {
      // Play the made-up Run for real, behind the black frame.
      const d = profile.detour;
      const text =
        spec.kind === 'detour' && d
          ? detourText(d.waypoint, d.key)
          : waypointText(spec.waypoint);
      if (!(await scene.tween('preroll', 120, () => {})) || !alive()) return;
      const result = playMadeUpRun(text, {
        seed: spec.seed,
        pace: spec.pace,
        miss: spec.miss,
        key: d?.key,
        keyMiss: spec.keyMiss,
      });
      const model =
        spec.kind === 'detour' && d
          ? this.detourModel(result, spec.waypoint, d, false)
          : this.waypointModel(result, spec.waypoint, false);
      if (!(await scene.fadeTo(0, 380, 'return-fade')) || !alive()) return;
      await this.debriefIn(model, alive);
    });
  }

  // ---------- Debug API (for the Playwright recorder) ----------

  private installDebug(): void {
    const w = window as unknown as { __galaxy?: Record<string, unknown> };
    if (!w.__galaxy) return;
    const g = () => this.game.getState();
    Object.assign(w.__galaxy, {
      place: () => this.ui.place,
      game: () => {
        const s = g();
        return {
          screen: s.screen,
          phase: s.phase,
          typed: s.run.currentCharIndex,
          length: s.run.stage.sampleText.length,
          runTime: s.runTime,
          held: this.proto.held ?? false,
        };
      },
      debrief: () => {
        const m = this.ui.debrief;
        return m && {
          kind: m.kind,
          n: m.n,
          stars: m.stars,
          bestBefore: m.bestBefore,
          bestAfter: m.bestAfter,
          wpm: m.result.wpm,
          accuracy: m.result.accuracy,
          detour: m.detour,
          bonus: m.bonus,
          live: m.live,
        };
      },
      /** Waypoint → Run: fly the Waypoint (`detour` for its Detour). */
      fly: (n?: number, mode: 'waypoint' | 'detour' = 'waypoint') =>
        this.launch(n ?? this.scene.ui.waypoint, mode),
      /** Type the Run's text as key events, at `wpm` with about `miss` of keys wrong first. */
      autoType: (opts: { wpm?: number; miss?: number } = {}) =>
        this.autoType(opts.wpm ?? 40, opts.miss ?? 0.03),
      closeDebrief: () => this.closeDebrief(),
      openHangar: () => this.openHangar(),
      openAnalytics: () => this.openAnalytics(),
      openFreeFlight: () => this.openFreeFlight(),
      /** Free Flight's Start, through the real screen's button. */
      launchFreeFlight: () => {
        const b = [...document.querySelectorAll('button')].find((x) =>
          x.textContent?.includes('Start Free Flight'),
        );
        b?.click();
      },
      /** Close the place on top, as its Back button does (PRESS_CLOSE). */
      closePlace: () => this.game.send({ type: 'PRESS_CLOSE' }),
      pause: () => this.game.send({ type: 'PRESS_ESC' }),
      resume: () => this.game.send({ type: 'PRESS_RESUME' }),
      /** From the Pause Menu, back to the map (abandons the Run). */
      abandon: () => this.game.send({ type: 'PRESS_HOME' }),
      sounds: () => [...sounds.log],
      mute: (on: boolean) => {
        sounds.muted = on;
        this.set({ muted: on });
      },
    });
  }

  private async autoType(wpm: number, miss: number): Promise<void> {
    const ms = 12000 / wpm;
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const press = (key: string) => {
      const target = document.activeElement ?? document.body;
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      target.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }));
    };
    for (let guard = 0; guard < 2000; guard++) {
      const s = this.game.getState();
      if (s.phase !== 'running' && s.phase !== 'paused') return;
      if (s.phase === 'paused' || this.scene.transitions.busy || this.proto.held) {
        await new Promise((r) => setTimeout(r, 50));
        continue;
      }
      const c = s.run.stage.sampleText[s.run.currentCharIndex];
      if (c === undefined) return;
      if (rand() < miss && c !== ' ') press(c === 'q' ? 'w' : 'q');
      else press(c);
      await new Promise((r) => setTimeout(r, ms * (0.6 + 0.8 * rand())));
    }
  }
}

export { COPILOT_LEFT, COPILOT_SIZE, HUD_H };
