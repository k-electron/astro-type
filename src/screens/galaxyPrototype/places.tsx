/**
 * PROTOTYPE (#199), part 2. The places beyond the map, as React layers the
 * journey mounts and moves: the real Flight Deck (HUD, text prompt, PixiJS
 * Action Deck), the Pause Menu over it, the Debrief panel over the map, the
 * ship's bay with the real Hangar, the console with today's real Analytics,
 * and the inside of the black hole with the real Free Flight screen.
 *
 * Every layer mounts hidden (opacity 0); the journey's tweens write its
 * transform and opacity each frame.
 */
import { RotateCcw, Map as MapIcon, Play, X } from 'lucide-react';
import { memo, useEffect, useRef, useSyncExternalStore } from 'react';
import { GameProvider, useGame } from '../../app/useGame';
import { useGameState } from '../../app/useGameState';
import { PixiActionDeck } from '../../deck/PixiActionDeck';
import { rhythmBand } from '../../game/rules';
import { Analytics } from '../Analytics';
import { FreeFlight } from '../FreeFlight';
import { Hangar } from '../Hangar';
import { HUD as RunHud } from '../HUD';
import { RunDetails } from '../RunDetails';
import { roundDown } from '../roundDown';
import { TextPromptStream } from '../TextPromptStream';
import { paintBay } from './bay';
import { debriefBox, HUD_H } from './GalaxyScene';
import type { DebriefModel, Journey, JourneyUi, PlaceLayer } from './journey';
import { SECTORS, waypoint } from './path';

export function useJourney(journey: Journey): JourneyUi {
  return useSyncExternalStore(journey.subscribe, journey.getUi);
}

/** A place's real screens read the place's own view of the game (frozen as it leaves). */
function PlaceGame({
  journey,
  layer,
  children,
}: {
  journey: Journey;
  layer: PlaceLayer;
  children: React.ReactNode;
}) {
  return (
    <GameProvider game={journey.gameFor(layer)} onFrame={journey.proto.onFrame}>
      {children}
    </GameProvider>
  );
}

/**
 * The layers above the map (not the bay: it is a face of the turning cube).
 * Memoised: the map's own state changes every move (busy, the card, the
 * Co-pilot); only the journey's should re-render the places (a Debrief's
 * charts took ~40 ms to render again).
 */
export const Places = memo(function Places({
  journey,
  chrome,
}: {
  journey: Journey;
  chrome: boolean;
}) {
  const ui = useJourney(journey);
  return (
    <>
      {(ui.warm || ui.run) && <RunLayer journey={journey} shown={ui.run} />}
      {ui.pause && (
        <PlaceGame journey={journey} layer="pause">
          <PauseLayer journey={journey} />
        </PlaceGame>
      )}
      {ui.analytics && (
        <PlaceGame journey={journey} layer="analytics">
          <AnalyticsLayer journey={journey} />
        </PlaceGame>
      )}
      {ui.freeFlight && (
        <PlaceGame journey={journey} layer="free-flight">
          <FreeFlightLayer journey={journey} />
        </PlaceGame>
      )}
      {ui.debrief && (
        <DebriefPanel
          key={ui.debrief.id}
          model={ui.debrief}
          journey={journey}
          chrome={chrome}
        />
      )}
    </>
  );
});

// ---------- The Run: the real Flight Deck ----------

/**
 * Mounted from load, unseen and out of reach until a Run: its first layout,
 * and the Action Deck's first draw, happen at load, not in the first flight.
 */
function RunLayer({ journey, shown }: { journey: Journey; shown: boolean }) {
  return (
    <PlaceGame journey={journey} layer="run">
      <div
        className="gx-run"
        ref={journey.ref('run')}
        inert={!shown}
        style={{ opacity: 0, visibility: shown ? 'visible' : 'hidden' }}
      >
        <div className="gx-run-col" style={{ top: HUD_H }}>
          <div ref={journey.ref('runHud')} style={{ opacity: 0 }}>
            <RunHud />
          </div>
          <div
            ref={journey.ref('runText')}
            style={{ opacity: 0, transformOrigin: '50% 50%' }}
          >
            <TextPromptStream />
          </div>
          <div
            ref={journey.ref('runDeck')}
            className="gx-run-deck"
            style={{ opacity: 0 }}
          >
            <PixiActionDeck />
          </div>
        </div>
        <div className="gx-form-ring" ref={journey.ref('runRing')} />
      </div>
    </PlaceGame>
  );
}

// ---------- The Pause Menu: the view dims ----------

function PauseLayer({ journey }: { journey: Journey }) {
  const { send } = useGame();
  const { title, subtitle, typed, length } = useGameState((s) => ({
    title: s.run.stage.title,
    subtitle: s.run.stage.subtitle,
    typed: s.run.currentCharIndex,
    length: s.run.stage.sampleText.length,
  }));
  return (
    <div className="gx-pause" ref={journey.ref('pause')} style={{ opacity: 0 }}>
      <div
        className="gx-pause-card"
        ref={journey.ref('pauseCard')}
        style={{ opacity: 0 }}
      >
        <div className="gx-eyebrow">Flight paused</div>
        <h3>{title}</h3>
        <p className="gx-dim gx-pause-sub">{subtitle}</p>
        <div className="gx-pause-progress">
          <span style={{ width: `${(typed / Math.max(1, length)) * 100}%` }} />
        </div>
        <p className="gx-dim gx-mono gx-pause-count">
          {typed} / {length} letters
        </p>
        <button
          type="button"
          className="gx-btn gx-btn-primary"
          onClick={() => send({ type: 'PRESS_RESUME' })}
        >
          <Play size={14} /> Resume <kbd>Esc</kbd>
        </button>
        <button
          type="button"
          className="gx-btn"
          onClick={() => send({ type: 'PRESS_REPLAY' })}
        >
          <RotateCcw size={14} /> Restart
        </button>
        <button
          type="button"
          className="gx-btn gx-btn-quiet"
          onClick={() => send({ type: 'PRESS_HOME' })}
        >
          <MapIcon size={14} /> Back to the map
          <span className="gx-btn-note">leaves this Run</span>
        </button>
      </div>
    </div>
  );
}

// ---------- The Hangar: the ship's bay, a face of the cube ----------

/**
 * The bay is mounted (and painted) from load, a face of the cube turned away
 * from the view; the real Hangar mounts in it when the Hangar opens.
 */
export function BayFace({
  journey,
  open,
}: {
  journey: Journey;
  open: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (canvas.current)
      paintBay(canvas.current, window.innerWidth, window.innerHeight);
  }, []);
  return (
    <div className="gx-bay" ref={journey.ref('bay')} inert={!open}>
      <canvas ref={canvas} className="gx-bay-canvas" />
      <div className="gx-bay-sign gx-mono" style={{ top: HUD_H + 14 }}>
        HANGAR · BAY 01
      </div>
      <div
        className="gx-place gx-hangar"
        ref={journey.ref('hangarPanel')}
        style={{ opacity: 0 }}
      >
        {open && (
          <PlaceGame journey={journey} layer="hangar">
            <Hangar />
          </PlaceGame>
        )}
      </div>
    </div>
  );
}

// ---------- Analytics: the dashboard rises out of the console ----------

function AnalyticsLayer({ journey }: { journey: Journey }) {
  return (
    <>
      <div className="gx-dash-clip" style={{ top: HUD_H }}>
        <div
          className="gx-dash gx-place"
          ref={journey.ref('dash')}
          style={{ transform: 'translateY(104%)' }}
        >
          <Analytics />
        </div>
      </div>
      <div
        className="gx-console"
        ref={journey.ref('console')}
        style={{ transform: 'translateY(100%)' }}
      >
        <div className="gx-console-lip" />
        <div className="gx-console-lights">
          {Array.from({ length: 9 }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed lights
              key={i}
              style={{ animationDelay: `${(i * 137) % 900}ms` }}
            />
          ))}
        </div>
        <div className="gx-console-readout gx-mono">
          <span>NAV</span> <b>ONLINE</b> <span>· LOG</span> <b>56 D</b>
        </div>
        <div className="gx-console-lights gx-console-lights-r">
          {Array.from({ length: 7 }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed lights
              key={i}
              style={{ animationDelay: `${(i * 251) % 1100}ms` }}
            />
          ))}
        </div>
      </div>
    </>
  );
}

// ---------- Free Flight: inside the black hole ----------

function FreeFlightLayer({ journey }: { journey: Journey }) {
  return (
    <div className="gx-ff" ref={journey.ref('ff')} style={{ opacity: 0 }}>
      <div className="gx-ff-swirl-wrap" ref={journey.ref('ffSwirl')}>
        <div className="gx-ff-swirl" />
      </div>
      <div
        className="gx-place gx-ff-panel"
        ref={journey.ref('ffPanel')}
        style={{ opacity: 0, top: HUD_H }}
      >
        <FreeFlight />
      </div>
    </div>
  );
}

// ---------- The Debrief, over the map ----------

/** Where the panel goes: right of the Co-pilot's bubble, under the HUD (the camera frames the system left of it). */
function panelBox(chrome: boolean): React.CSSProperties {
  return debriefBox(window.innerWidth, chrome);
}

function DebriefPanel({
  model,
  journey,
  chrome,
}: {
  model: DebriefModel;
  journey: Journey;
  chrome: boolean;
}) {
  const w = model.n !== null ? waypoint(model.n) : null;
  const sector = w ? SECTORS[w.sector] : null;
  const r = model.result;
  const band = rhythmBand(r.rhythm);
  const eyebrow =
    model.kind === 'practice'
      ? 'Debrief · Free Flight'
      : model.kind === 'detour'
        ? `Debrief · ${model.detour?.key} Detour · Run ${(model.detour?.history.length ?? 0) + 1} of ${model.detour?.runs}`
        : `Debrief · Sector ${(sector?.index ?? 0) + 1} · Waypoint ${(w?.index ?? 0) + 1}/${sector?.waypoints.length}`;
  const title =
    model.kind === 'practice'
      ? 'Your own text'
      : model.kind === 'detour'
        ? `${model.detour?.key} Detour over ${w?.name}`
        : w?.name;
  return (
    <div
      className={`gx-debrief gx-debrief-${model.kind}`}
      ref={journey.ref('debrief')}
      style={{ ...panelBox(chrome), opacity: 0 }}
    >
      <header className="gx-db-head">
        <div>
          <div className="gx-eyebrow">{eyebrow}</div>
          <h2>{title}</h2>
        </div>
        <button
          type="button"
          className="gx-db-close"
          onClick={() => journey.closeDebrief()}
          title="Back to the map"
        >
          <X size={14} /> Map <kbd>Esc</kbd>
        </button>
      </header>
      <section className="gx-db-hero">
        {model.kind === 'waypoint' && w && (
          <StarsBlock
            model={model}
            journey={journey}
            wpm2={w.wpm2}
            wpm3={w.wpm3}
          />
        )}
        {model.kind === 'detour' && model.detour && (
          <DetourBlock model={model} journey={journey} />
        )}
        {model.kind === 'practice' && (
          <div className="gx-db-practice">
            <div className="gx-db-practice-mark">∞</div>
            <div>
              <b>Practice</b>
              <p className="gx-dim">
                Free Flight earns no Stars. It counts in Analytics.
              </p>
            </div>
          </div>
        )}
        <div className="gx-db-stats">
          <Stat
            label="Speed"
            value={`${roundDown(r.wpm)}`}
            unit="WPM"
            tone="cyan"
          />
          <Stat
            label="Accuracy"
            value={`${roundDown(r.accuracy)}`}
            unit="%"
            tone="green"
          />
          <Stat
            label="Rhythm"
            value={`${r.rhythm}`}
            unit="%"
            tone="violet"
            sub={band}
          />
          <div className="gx-stat" ref={journey.ref('dcredits')}>
            <span className="gx-stat-label">Credits</span>
            <span className="gx-stat-value gx-gold">
              +{r.creditsEarned}
              <span className="gx-stat-unit">◆</span>
            </span>
          </div>
        </div>
      </section>
      <div className="gx-db-body">
        <div className="gx-db-misses-label gx-mono">How this Run went</div>
        <RunDetails report={r.report} />
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  tone,
  sub,
}: {
  label: string;
  value: string;
  unit: string;
  tone: string;
  sub?: string;
}) {
  return (
    <div className="gx-stat">
      <span className="gx-stat-label">
        {label}
        {sub && <span className={`gx-stat-sub gx-tone-${tone}`}> {sub}</span>}
      </span>
      <span className={`gx-stat-value gx-tone-${tone}`}>
        {value}
        <span className="gx-stat-unit">{unit}</span>
      </span>
    </div>
  );
}

function StarsBlock({
  model,
  journey,
  wpm2,
  wpm3,
}: {
  model: DebriefModel;
  journey: Journey;
  wpm2: number;
  wpm3: number;
}) {
  return (
    <div className="gx-db-stars">
      <div className="gx-db-run-stars">
        <span className="gx-stat-label">This Run</span>
        <div className="gx-dstars">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              ref={journey.ref(`dstar${i}`)}
              className={`gx-dstar${i < model.stars ? ' gx-dstar-earned' : ''}`}
            >
              ★
            </span>
          ))}
        </div>
        <div className="gx-db-bars gx-mono">
          <span className={model.stars >= 1 ? 'gx-bar-hit' : ''}>★ 90%</span>
          <span className={model.stars >= 2 ? 'gx-bar-hit' : ''}>
            ★★ 95% · {wpm2}
          </span>
          <span className={model.stars >= 3 ? 'gx-bar-hit' : ''}>
            ★★★ 98% · {wpm3}
          </span>
        </div>
      </div>
      <div className="gx-db-best" ref={journey.ref('dbest')}>
        <span className="gx-stat-label">Best here</span>
        <div className="gx-best-stars">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={
                i < model.bestBefore
                  ? 'gx-on'
                  : i < model.bestAfter
                    ? 'gx-rise'
                    : ''
              }
            >
              ★
            </span>
          ))}
        </div>
        <span className="gx-best-note">
          {model.bestAfter > model.bestBefore
            ? `+${model.bestAfter - model.bestBefore} ★ to the jump drive`
            : 'unchanged'}
        </span>
      </div>
    </div>
  );
}

function DetourBlock({
  model,
  journey,
}: {
  model: DebriefModel;
  journey: Journey;
}) {
  const d = model.detour;
  if (!d) return null;
  const thisIndex = d.history.length;
  return (
    <div className="gx-db-detour">
      <div className="gx-db-boxes-wrap">
        <span className="gx-stat-label">
          {d.key} each Detour Run · passes at {d.passPct}%
        </span>
        <div className="gx-db-boxes">
          {Array.from({ length: d.runs }, (_, i) => {
            const pct =
              i < thisIndex ? d.history[i] : i === thisIndex ? d.pct : null;
            const cls =
              i === thisIndex
                ? d.passed
                  ? 'gx-box gx-box-this gx-box-pass'
                  : 'gx-box gx-box-this'
                : pct !== null
                  ? 'gx-box gx-box-done'
                  : 'gx-box';
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed boxes
              <div key={i} className={cls}>
                <span
                  className="gx-box-fill"
                  style={{ height: `${pct ?? 0}%` }}
                />
                <span className="gx-box-pct gx-mono">
                  {pct !== null ? `${pct}%` : ''}
                </span>
                <span className="gx-box-n gx-mono">{i + 1}</span>
              </div>
            );
          })}
        </div>
        <span className="gx-dim gx-db-nostars">Detours earn no Stars.</span>
      </div>
      {d.passed && (
        <div className="gx-db-pass">
          <span className="gx-stat-label">{d.key}, before and after</span>
          <div className="gx-ba">
            <div className="gx-ba-row">
              <span className="gx-mono gx-dim">before</span>
              <span className="gx-ba-track">
                <span
                  className="gx-ba-fill gx-ba-before"
                  style={{ width: `${d.before}%` }}
                />
              </span>
              <b className="gx-mono">{d.before}%</b>
            </div>
            <div className="gx-ba-row">
              <span className="gx-mono">after</span>
              <span className="gx-ba-track">
                <span
                  className="gx-ba-fill gx-ba-after"
                  style={{ width: `${d.pct}%` }}
                />
              </span>
              <b className="gx-mono gx-tone-green">{d.pct}%</b>
            </div>
          </div>
          <div className="gx-bonus" ref={journey.ref('dbonus')}>
            +{model.bonus} <span>◆ bonus</span>
          </div>
        </div>
      )}
    </div>
  );
}
