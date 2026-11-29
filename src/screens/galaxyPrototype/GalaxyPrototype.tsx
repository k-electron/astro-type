/**
 * PROTOTYPE (#199): the Galaxy Map as a place. Dev builds only, at
 * `?galaxy=<scenario>`. The PixiJS scene draws the map; these React overlays
 * are the HUD strip, the Waypoint card pinned to the selection, the Co-pilot's
 * speech bubble, the scenario switcher and the frame meter.
 */
import {
  Activity,
  Lock,
  Package,
  Rocket,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  COPILOT_LEFT,
  COPILOT_SIZE,
  CARD_W,
  copilotBottom,
  GalaxyScene,
  HUD_H,
  type UiState,
} from './GalaxyScene';
import { GameProvider } from '../../app/useGame';
import { Journey } from './journey';
import { SECTORS, waypoint } from './path';
import { BayFace, Places, useJourney } from './places';
import { createProtoGame, type ProtoGame } from './protoGame';
import { lockedReason, SCENARIO_NAMES, sectorStars } from './scenarios';
import './galaxy.css';
import './journey.css';

/**
 * A standalone build (`VITE_GALAXY_STANDALONE=1`, for a static page with no
 * dev server and no query string) mounts the prototype on its own.
 */
const STANDALONE = import.meta.env.VITE_GALAXY_STANDALONE === '1';

export function isGalaxyPrototype(): boolean {
  if (STANDALONE) return true;
  return (
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has('galaxy')
  );
}

function param(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

const noopSubscribe = () => () => {};

export function GalaxyPrototype() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scene, setScene] = useState<GalaxyScene | null>(null);
  const [journey, setJourney] = useState<Journey | null>(null);
  const chrome = param('chrome') !== '0';
  const showFps = param('fps') === '1';
  // Part 2: the prototype's own real Game, made once (its Save lives in memory).
  const [proto] = useState<ProtoGame>(() => createProtoGame(1610));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const s = new GalaxyScene(canvas, param('galaxy') ?? 'first-open', {
      chrome,
    });
    const j = new Journey(s, proto);
    setScene(s);
    setJourney(j);
    return () => {
      j.destroy();
      s.destroy();
    };
  }, [chrome, proto]);
  useEffect(() => () => proto.destroy(), [proto]);

  const ui = useSyncExternalStore(
    scene?.subscribe ?? noopSubscribe,
    () => scene?.getUi() ?? null,
  );

  return (
    <GameProvider game={proto.game} onFrame={proto.onFrame}>
      <div
        className="gx-root"
        style={{ ['--header-height' as string]: `${HUD_H}px` }}
      >
        <div className="gx-turn" ref={journey?.ref('turnWrap')}>
          <div className="gx-cube" ref={journey?.ref('cube')}>
            <div className="gx-stage" ref={journey?.ref('stage')}>
              <canvas ref={canvasRef} className="gx-canvas" />
              {scene && ui && (
                <>
                  <Card scene={scene} ui={ui} />
                  <Bubble scene={scene} ui={ui} chrome={chrome} />
                  <Toast ui={ui} />
                </>
              )}
            </div>
            {journey && <BayMount journey={journey} />}
          </div>
        </div>
        {journey && <Places journey={journey} chrome={chrome} />}
        {scene && ui && journey && (
          <Hud scene={scene} ui={ui} journey={journey} />
        )}
        <div className="gx-flylayer" ref={journey?.ref('fly')} />
        {scene && ui && chrome && journey && (
          <PillWhenAllowed journey={journey}>
            <ScenarioPill scene={scene} ui={ui} />
          </PillWhenAllowed>
        )}
        {scene && showFps && <FrameMeterView scene={scene} />}
      </div>
    </GameProvider>
  );
}

/** The scenario switcher shows on the map and the Debrief only. */
function PillWhenAllowed({
  journey,
  children,
}: {
  journey: Journey;
  children: React.ReactNode;
}) {
  const ui = useJourney(journey);
  return ui.place === 'map' || ui.place === 'debrief' ? <>{children}</> : null;
}

const BayMount = memo(function BayMount({ journey }: { journey: Journey }) {
  const ui = useJourney(journey);
  return <BayFace journey={journey} open={ui.hangar} />;
});

// ---------- HUD strip ----------

function Hud({
  scene,
  ui,
  journey,
}: {
  scene: GalaxyScene;
  ui: UiState;
  journey: Journey;
}) {
  const sector = SECTORS[ui.sector];
  const ju = useJourney(journey);
  const onMap = ju.place === 'map';
  return (
    <header className="gx-hud" style={{ height: HUD_H }}>
      <nav className="gx-hud-where">
        <button
          type="button"
          className="gx-crumb"
          onClick={() => scene.zoomOut()}
          disabled={ui.zoom === 'galaxy' || !onMap}
        >
          <span className="gx-crumb-dot" />
          Galaxy
        </button>
        {ui.zoom === 'system' && (
          <>
            <span className="gx-crumb-sep">›</span>
            <span className="gx-crumb-here">
              <span className="gx-mono gx-dim">S{sector.index + 1}</span>{' '}
              {sector.name}
            </span>
          </>
        )}
      </nav>
      <FuelGauge ui={ui} />
      <div className="gx-hud-right">
        <span className="gx-cargo" title="Credits: cargo, spent in the Hangar">
          <Package size={15} strokeWidth={2} />
          <span className="gx-mono">
            {ui.profile.credits.toLocaleString('en-US')}
          </span>
          <span className="gx-cargo-label">cargo</span>
        </span>
        <button
          type="button"
          className={`gx-hud-btn${ju.place === 'analytics' ? ' gx-hud-on' : ''}`}
          onClick={() => journey.openAnalytics()}
          disabled={!onMap && ju.place !== 'analytics'}
          title="Analytics"
        >
          <Activity size={15} />
          <span className="gx-hud-btn-label">Analytics</span>
        </button>
        <button
          type="button"
          className={`gx-hud-btn${ju.place === 'hangar' ? ' gx-hud-on' : ''}`}
          onClick={() => journey.openHangar()}
          disabled={!onMap && ju.place !== 'hangar'}
          title="Hangar"
        >
          <Rocket size={15} />
          <span className="gx-hud-btn-label">Hangar</span>
        </button>
        <button
          type="button"
          className="gx-hud-btn gx-icon-only"
          onClick={() => journey.toggleMute()}
          title={ju.muted ? 'Transition sounds off' : 'Transition sounds on'}
        >
          {ju.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>
      </div>
    </header>
  );
}

function FuelGauge({ ui }: { ui: UiState }) {
  const g = ui.gauge;
  const sector = SECTORS[g.sector];
  const pct = (g.stars / g.max) * 100;
  const gatePct = g.gate != null ? (g.gate / g.max) * 100 : null;
  const reached = g.gate != null && g.stars >= g.gate;
  return (
    <div
      className={`gx-gauge${g.charged ? ' gx-charged' : ''}`}
      key={`${ui.scenario}-${g.sector}`}
    >
      <div className="gx-gauge-cells" title="Jumps made">
        {SECTORS.slice(1).map((s, i) => (
          <span
            key={s.id}
            className={`gx-cell${i < g.cells ? ' gx-cell-on' : ''}`}
          />
        ))}
      </div>
      <div className="gx-gauge-body">
        <div className="gx-gauge-bar">
          <div className="gx-gauge-fill" style={{ width: `${pct}%` }} />
          {Array.from({ length: g.max - 1 }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed tick marks
              key={i}
              className="gx-gauge-tick"
              style={{ left: `${((i + 1) / g.max) * 100}%` }}
            />
          ))}
          {gatePct != null && (
            <span
              className={`gx-gauge-gate${reached ? ' gx-gate-on' : ''}`}
              style={{ left: `${gatePct}%` }}
            />
          )}
        </div>
        <div className="gx-gauge-label">
          {sector.speed ? (
            <>
              <span className="gx-dim">Jump drive</span> <b>{g.stars} ★</b>{' '}
              <span className="gx-dim">· open space</span>
            </>
          ) : reached ? (
            <>
              <span className="gx-dim">Jump drive</span> <b>charged</b>{' '}
              <span className="gx-dim">· {g.stars} ★</span>
            </>
          ) : (
            <>
              <span className="gx-dim">Jump drive</span>{' '}
              <b>
                {g.stars} / {g.gate} ★
              </b>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- The card pinned to the selection ----------

function Card({ scene, ui }: { scene: GalaxyScene; ui: UiState }) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const [side, setSide] = useState<'right' | 'left'>('right');
  const sideRef = useRef(side);
  // The card's height, kept by a ResizeObserver: reading offsetHeight every
  // frame forced a layout each frame.
  const height = useRef(0);
  useEffect(() => {
    const card = inner.current;
    if (!card) return;
    height.current = card.offsetHeight;
    const ro = new ResizeObserver(() => {
      height.current = card.offsetHeight;
    });
    ro.observe(card);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    return scene.onFrame(() => {
      const el = wrap.current;
      const card = inner.current;
      if (!el || !card) return;
      const a = scene.anchor();
      const W = window.innerWidth;
      const H = window.innerHeight;
      const gap = Math.max(a.r * 1.75, 26) + 22;
      const h = height.current;
      // The side (and height) the framing chose, clear of the Waypoint's
      // neighbours, unless it runs off the window.
      const place =
        a.zoom === 'system'
          ? scene.cardPlace(scene.ui.waypoint)
          : { side: sideRef.current, hang: 0.5, reach: 0 };
      let s = place.side;
      const reach = place.reach;
      if (s === 'right' && a.x + gap + reach + CARD_W > W - 12) s = 'left';
      else if (s === 'left' && a.x - gap - reach - CARD_W < 12) s = 'right';
      if (s !== sideRef.current) {
        sideRef.current = s;
        setSide(s);
      }
      const x = s === 'right' ? a.x + gap + reach : a.x - gap - reach - CARD_W;
      const minY = HUD_H + 10;
      const maxY = scene.cardFloor() - h;
      const y = Math.max(minY, Math.min(maxY, a.y - h * place.hang));
      el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      card.style.setProperty('--lead-y', `${Math.round(a.y - y)}px`);
      card.style.setProperty('--lead-w', `${14 + reach}px`);
    });
  }, [scene]);

  return (
    <div ref={wrap} className="gx-card-wrap" style={{ width: CARD_W }}>
      <div
        ref={inner}
        className={`gx-card gx-card-${side}${ui.cardShown && ui.zoom === 'system' ? ' gx-shown' : ''}`}
      >
        {ui.zoom === 'system' && <WaypointCard scene={scene} ui={ui} />}
      </div>
    </div>
  );
}

function Stars({ n, size = 15 }: { n: number; size?: number }) {
  return (
    <span className="gx-stars" style={{ fontSize: size }}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? 'gx-star-on' : 'gx-star-off'}>
          ★
        </span>
      ))}
    </span>
  );
}

function WaypointCard({ scene, ui }: { scene: GalaxyScene; ui: UiState }) {
  const w = waypoint(ui.waypoint);
  const s = SECTORS[w.sector];
  const open = scene.isOpen(w.n);
  const stars = scene.starsShown(w.n);
  const detour =
    ui.profile.detour?.waypoint === w.n ? ui.profile.detour : undefined;
  const fixed = ui.profile.fixed.find((f) => f.waypoint === w.n);
  return (
    <div className={open ? '' : 'gx-locked'}>
      <div className="gx-eyebrow">
        Sector {s.index + 1} · Waypoint {w.index + 1}/{s.waypoints.length}
        {w.kind === 'review' && <span className="gx-tag">review</span>}
      </div>
      <div className="gx-card-title">
        <h2>{w.name}</h2>
        {open && <Stars n={stars} />}
      </div>
      <div className="gx-keys">
        {w.kind === 'speed' ? (
          <span className="gx-dim">Every key, at speed</span>
        ) : w.newKeys.length ? (
          <>
            <span className="gx-dim gx-keys-label">New</span>
            {w.newKeys.map((k) => (
              <kbd key={k} className={k.length > 2 ? 'gx-wide' : ''}>
                {k}
              </kbd>
            ))}
          </>
        ) : (
          <span className="gx-dim">
            {w.kind === 'review'
              ? 'Review: everything so far'
              : 'New: real English text'}
          </span>
        )}
      </div>
      <p className="gx-tip">{w.tip}</p>
      <div className="gx-bars">
        <div className={stars >= 1 ? 'gx-bar-on' : ''}>
          <span>★</span>90%
        </div>
        <div className={stars >= 2 ? 'gx-bar-on' : ''}>
          <span>★★</span>95% · {w.wpm2} WPM
        </div>
        <div className={stars >= 3 ? 'gx-bar-on' : ''}>
          <span>★★★</span>98% · {w.wpm3} WPM
        </div>
      </div>
      {detour && (
        <div className="gx-note gx-note-moon">
          <span className="gx-moon-dot" /> {detour.key} Detour circling ·{' '}
          {detour.runsDone} of {detour.runs} Runs
        </div>
      )}
      {fixed && (
        <div className="gx-note gx-note-fixed">✓ {fixed.label} by a Detour</div>
      )}
      {open ? (
        <button
          type="button"
          className="gx-fly"
          onClick={() => scene.pressFly(w.n)}
        >
          Fly <span aria-hidden>▸</span>
        </button>
      ) : (
        <div className="gx-lock-reason">
          <Lock size={12} /> {lockedReason(ui.profile, w.n, ui.hidden)}
        </div>
      )}
    </div>
  );
}

// ---------- The Co-pilot's speech bubble ----------

function Bubble({
  scene,
  ui,
  chrome,
}: {
  scene: GalaxyScene;
  ui: UiState;
  chrome: boolean;
}) {
  const [shown, setShown] = useState(ui.copilot);
  useEffect(() => {
    if (ui.copilot) setShown(ui.copilot);
  }, [ui.copilot]);
  const line = ui.copilot ?? shown;
  const bottom = copilotBottom(chrome);
  return (
    <div
      className={`gx-bubble${ui.copilot ? ' gx-shown' : ''}${line?.big ? ' gx-big' : ''}`}
      key={ui.copilotId}
      style={{
        left: COPILOT_LEFT + COPILOT_SIZE + 12,
        bottom: bottom + 4,
        minHeight: COPILOT_SIZE - 8,
      }}
    >
      <div className="gx-bubble-who">
        <span className="gx-live" />
        Co-pilot
      </div>
      {line && (
        <>
          <p className="gx-bubble-text">{line.text}</p>
          {line.bars && (
            <div className="gx-cbars">
              <div className="gx-cbar">
                <span className="gx-cbar-label">{line.bars.label}</span>
                <span className="gx-cbar-track">
                  <span
                    className="gx-cbar-fill gx-warn"
                    style={{ width: `${line.bars.value}%` }}
                  />
                </span>
                <span className="gx-mono">{line.bars.value}%</span>
              </div>
              <div className="gx-cbar">
                <span className="gx-cbar-label gx-dim">your usual</span>
                <span className="gx-cbar-track">
                  <span
                    className="gx-cbar-fill"
                    style={{ width: `${line.bars.usual}%` }}
                  />
                </span>
                <span className="gx-mono gx-dim">{line.bars.usual}%</span>
              </div>
            </div>
          )}
          {line.chips.length > 0 && (
            <div className="gx-chips">
              {line.chips.map((c, i) => (
                <button
                  key={c.label}
                  type="button"
                  className={i === 0 ? 'gx-chip gx-chip-first' : 'gx-chip'}
                  onClick={() => scene.pressChip(i)}
                >
                  {c.label}
                  {i === 0 && <kbd className="gx-enter">↵</kbd>}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------- Toast, scenario switcher, frame meter ----------

function Toast({ ui }: { ui: UiState }) {
  if (!ui.toast) return null;
  return (
    <div className="gx-toast" key={ui.toast.id} style={{ top: HUD_H + 12 }}>
      {ui.toast.text}
    </div>
  );
}

function ScenarioPill({ scene, ui }: { scene: GalaxyScene; ui: UiState }) {
  const i = SCENARIO_NAMES.indexOf(ui.scenario);
  return (
    <div className="gx-pill">
      <span className="gx-pill-tag">prototype #199</span>
      <button
        type="button"
        onClick={() => scene.cycleScenario(-1)}
        aria-label="Previous scenario"
      >
        ‹
      </button>
      <span className="gx-pill-name">{ui.scenario}</span>
      <button
        type="button"
        onClick={() => scene.cycleScenario(1)}
        aria-label="Next scenario"
      >
        ›
      </button>
      <span className="gx-pill-count">
        {i + 1}/{SCENARIO_NAMES.length}
      </span>
      <span className="gx-pill-hint">shift ← →</span>
    </div>
  );
}

function FrameMeterView({ scene }: { scene: GalaxyScene }) {
  const [stats, setStats] = useState(scene.meter.stats());
  const [last, setLast] = useState(scene.transitions.records.at(-1));
  useEffect(() => {
    const id = window.setInterval(() => {
      setStats(scene.meter.stats());
      setLast(scene.transitions.records.at(-1));
    }, 250);
    return () => window.clearInterval(id);
  }, [scene]);
  return (
    <div className="gx-fps" style={{ top: HUD_H + 8 }}>
      <div>
        frame <b>{stats.currentMs.toFixed(1)}</b> avg {stats.avgMs.toFixed(1)}{' '}
        p95 {stats.p95Ms.toFixed(1)} worst {stats.worstMs.toFixed(1)} ms
      </div>
      <div className="gx-dim">
        work avg {stats.avgWorkMs.toFixed(1)} p95 {stats.p95WorkMs.toFixed(1)}{' '}
        worst {stats.worstWorkMs.toFixed(1)} ms · {stats.frames} f / 2 s
      </div>
      {last && (
        <div className="gx-dim">
          last {last.name}: worst {last.worstMs} p95 {last.p95Ms} ms (
          {last.frames} f)
        </div>
      )}
    </div>
  );
}
