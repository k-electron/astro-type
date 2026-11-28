/**
 * PROTOTYPE (#193) variant A, "The next button": the suggestion is the main
 * button wherever there is one (Debrief, Home, Galaxy Map), with one line of
 * why beside it. No plan, no voice. Ignoring it is pressing another button.
 */
import type React from 'react';
import {
  ArrowRight,
  Home,
  Map as MapIcon,
  Moon,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { Moment, Suggestion } from './story';
import { Transmission } from './variantC';
import {
  BeforeAfter,
  btn,
  DebriefFrame,
  DebriefTitle,
  DetourMeter,
  goLook,
  HomeFrame,
  KeyBars,
  MapFrame,
  Numbers,
  RunText,
  SectorStrip,
  StarsRow,
} from './shared';

const Why: React.FC<{ s: Suggestion; center?: boolean }> = ({ s, center }) => (
  <div
    data-vo="why"
    className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-300 ${center ? 'justify-center text-center' : 'justify-between text-left'}`}
  >
    <p className="max-w-xl">
      <span className="font-mono text-xs uppercase tracking-wider text-cyan-400 mr-2">
        Why
      </span>
      {s.why}
    </p>
    <KeyBars s={s} />
  </div>
);

const Moment_: React.FC<{ s: Suggestion }> = ({ s }) =>
  s.moment ? (
    <div
      data-vo="moment"
      className={`w-full mb-3 p-3 rounded-xl border flex items-center justify-between gap-3 ${
        s.moment.tone === 'win'
          ? 'border-emerald-500/50 bg-emerald-950/40'
          : 'border-indigo-400/40 bg-indigo-950/30'
      }`}
    >
      <div className="flex items-center gap-2 text-left">
        <Sparkles
          className={`w-4 h-4 ${s.moment.tone === 'win' ? 'text-emerald-300' : 'text-indigo-300'}`}
        />
        <span className="font-bold text-white">{s.moment.title}</span>
        <BeforeAfter s={s} />
      </div>
      {s.bonus ? (
        <span className="font-mono text-sm font-bold text-amber-300">
          +{s.bonus} Credits
        </span>
      ) : (
        <span className="text-xs text-slate-400">No penalty</span>
      )}
    </div>
  ) : null;

const GoIcon: React.FC<{ s: Suggestion }> = ({ s }) =>
  s.kind === 'stop-today' ? (
    <Moon className="w-4 h-4" />
  ) : (
    <ArrowRight className="w-4 h-4" />
  );

/** Variant D: the moments that matter get the Navigator's voice in place of the why line. */
const BIG = new Set([
  'detour-offer',
  'detour-passed',
  'detour-capped',
  'ease-off',
  'stop-today',
  'fixed',
]);
const voiced = (m: Moment, voice?: boolean) =>
  voice && BIG.has(m.suggestion.kind);

export const DebriefA: React.FC<{ m: Moment; voice?: boolean }> = ({
  m,
  voice,
}) => {
  const run = m.run;
  if (!run) return null;
  const s = m.suggestion;
  return (
    <DebriefFrame
      footer={
        <div className="flex flex-col gap-3">
          {voiced(m, voice) ? (
            <Transmission m={m} line={m.nav} noButtons key={m.id} />
          ) : (
            <Why s={s} />
          )}
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button type="button" className={btn.side}>
              <RotateCcw className="w-4 h-4" /> Replay
            </button>
            <button type="button" className={btn.side}>
              <MapIcon className="w-4 h-4 text-cyan-400" /> Galaxy Map
            </button>
            <button type="button" className={btn.quiet}>
              <Home className="w-4 h-4" /> Academy Home
            </button>
            {s.decline && s.kind === 'detour-offer' && (
              <button type="button" className={btn.side}>
                Not now
              </button>
            )}
            <button
              type="button"
              data-vo="go"
              className={`${goLook(s)} flex-col !gap-0 min-w-56`}
            >
              <span className="inline-flex items-center gap-2">
                {s.go} <GoIcon s={s} />
              </span>
              <span className="text-[11px] font-medium opacity-75">
                {s.goSub}
              </span>
            </button>
          </div>
        </div>
      }
    >
      <DebriefTitle run={run} />
      {!voiced(m, voice) && <Moment_ s={s} />}
      <StarsRow run={run} />
      <DetourMeter run={run} />
      <Numbers run={run} bonus={s.bonus} />
      <p className="w-full text-left text-sm text-slate-300 bg-slate-950/70 border border-slate-800 rounded-xl p-3 mb-3">
        {run.workOn}
      </p>
      <RunText run={run} />
    </DebriefFrame>
  );
};

export const HomeA: React.FC<{ m: Moment; voice?: boolean }> = ({
  m,
  voice,
}) => {
  const s = m.suggestion;
  const stop = s.kind === 'stop-today';
  const detour = s.kind === 'detour-offer' || s.kind === 'detour-next';
  return (
    <HomeFrame m={m}>
      <div className="flex flex-col items-center gap-3 mb-6">
        {stop ? (
          <div
            data-vo="go"
            className="px-6 py-4 rounded-xl border border-indigo-400/40 bg-indigo-950/40 text-indigo-100 flex items-center gap-3"
          >
            <Moon className="w-5 h-5" />
            <span className="text-lg font-bold">Done for today</span>
            <span className="text-sm text-indigo-300">{s.goSub}</span>
          </div>
        ) : (
          <button
            type="button"
            data-vo="go"
            className={`${detour ? btn.detour : btn.primary} !px-8 !py-4 !text-lg flex-col !gap-0`}
          >
            <span className="inline-flex items-center gap-2">
              <Play className="w-5 h-5 fill-current" />
              {s.kind === 'detour-next' ? s.go : `Continue: ${s.go}`}
            </span>
            <span className="text-xs font-medium opacity-75">{s.goSub}</span>
          </button>
        )}
        <div className="max-w-xl w-full">
          {voiced(m, voice) ? (
            <Transmission m={m} line={m.nav} home noButtons key={m.id} />
          ) : (
            <Why s={s} center />
          )}
        </div>
      </div>
      <div className="flex gap-3">
        {stop && (
          <button type="button" className={btn.side}>
            <Play className="w-4 h-4" /> Keep flying: T and Y
          </button>
        )}
        <button type="button" className={btn.side}>
          <MapIcon className="w-4 h-4 text-cyan-400" /> View Galaxy Map
        </button>
      </div>
    </HomeFrame>
  );
};

export const MapA: React.FC<{ m: Moment }> = ({ m }) => {
  const s = m.suggestion;
  return (
    <MapFrame m={m}>
      <SectorStrip
        m={m}
        highlight={(w) =>
          w.n === s.at
            ? 'border-cyan-400 bg-cyan-950/60 shadow-[0_0_24px_rgba(34,211,238,0.5)] text-cyan-200'
            : undefined
        }
        mark={(w) =>
          w.n === s.at ? (
            <span
              data-vo="map-mark"
              className="px-2 py-0.5 rounded-full bg-cyan-400 text-slate-950 text-[11px] font-bold"
            >
              NEXT
            </span>
          ) : (
            <span className="h-[18px]" />
          )
        }
        under={(w) =>
          s.detourAt?.n === w.n ? (
            <span
              data-vo="map-detour"
              className="mt-1 px-2 py-0.5 rounded-full border border-dashed border-fuchsia-400 text-fuchsia-300 text-[11px] font-mono"
            >
              ↺ Detour: {s.detourAt.target}
            </span>
          ) : null
        }
      />
      <div className="mt-10 flex items-center justify-between gap-6 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <Why s={s} />
        <button type="button" data-vo="go" className={`${goLook(s)} shrink-0`}>
          {s.go} <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </MapFrame>
  );
};

export const A = {
  key: 'A',
  name: 'The next button',
  Home: HomeA,
  Debrief: DebriefA,
  Map: MapA,
};

export const D = {
  key: 'D',
  name: 'Button, voice for big moments',
  Home: (p: { m: Moment }) => <HomeA m={p.m} voice />,
  Debrief: (p: { m: Moment }) => <DebriefA m={p.m} voice />,
  Map: MapA,
};
