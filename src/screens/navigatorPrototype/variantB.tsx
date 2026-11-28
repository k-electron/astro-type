/**
 * PROTOTYPE (#193) variant B, "Flight plan": the Navigator shows the next few
 * flights, not just the next one. The first step is the suggestion; the rest
 * are a forecast ("if it goes well") that can change after any Run. Each step
 * carries its reason. Home shows the plan as a route; the map numbers it.
 */
import type React from 'react';
import {
  Home,
  Map as MapIcon,
  Moon,
  Play,
  RotateCcw,
  Route,
  Sparkles,
} from 'lucide-react';
import type { Moment, PlanStep, Suggestion } from './story';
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

const Node: React.FC<{ step: PlanStep; i: number; big?: boolean }> = ({
  step,
  i,
  big,
}) => (
  <span
    className={`shrink-0 rounded-full flex items-center justify-center font-mono font-bold ${
      big ? 'w-9 h-9 text-sm' : 'w-7 h-7 text-xs'
    } ${
      step.detour
        ? 'border-2 border-dashed border-fuchsia-400 text-fuchsia-200 bg-fuchsia-950/50'
        : i === 0
          ? 'bg-cyan-400 text-slate-950'
          : 'border border-slate-600 text-slate-400 bg-slate-900'
    }`}
  >
    {step.detour ? '↺' : i + 1}
  </span>
);

const Plan: React.FC<{ m: Moment }> = ({ m }) => {
  const s = m.suggestion;
  return (
    <div
      data-vo="plan"
      className="w-full h-full rounded-xl border border-slate-700 bg-slate-950/70 p-4 text-left flex flex-col"
    >
      <div className="flex items-center justify-between mb-3">
        <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-300">
          <Route className="w-4 h-4" /> Flight plan
        </span>
        <span className="text-[11px] font-mono text-slate-500">
          {m.today.runs} Runs today · {m.today.detours} of 2 Detours
        </span>
      </div>
      <ol className="flex flex-col gap-0">
        {m.plan.map((step, i) => (
          <li
            key={step.title}
            className={`relative flex gap-3 pb-4 ${i > 0 ? 'opacity-70' : ''}`}
          >
            {i < m.plan.length - 1 && (
              <span className="absolute left-[17px] top-9 bottom-0 w-px bg-slate-700" />
            )}
            <Node step={step} i={i} big={i === 0} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`font-semibold ${i === 0 ? 'text-white text-base' : 'text-slate-300 text-sm'}`}
                >
                  {step.title}
                </span>
                {step.isNew && (
                  <span className="px-1.5 rounded text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40">
                    NEW IN PLAN
                  </span>
                )}
                {i === 1 && (
                  <span className="text-[10px] font-mono text-slate-500">
                    then, if it goes well
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{step.line}</p>
              {i === 0 && (
                <div className="mt-2 flex flex-col gap-2">
                  <KeyBars s={s} />
                  {s.kind === 'stop-today' ? null : (
                    <button
                      type="button"
                      data-vo="go"
                      className={`${goLook(s)} self-start !py-2`}
                    >
                      <Play className="w-4 h-4 fill-current" /> {s.go}
                    </button>
                  )}
                  {s.decline && (
                    <span className="text-[11px] text-slate-500">
                      {s.decline}
                    </span>
                  )}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
};

const Banner: React.FC<{ s: Suggestion }> = ({ s }) =>
  s.moment ? (
    <div
      data-vo="moment"
      className={`w-full mb-3 p-3 rounded-xl border text-left ${
        s.moment.tone === 'win'
          ? 'border-emerald-500/50 bg-emerald-950/40'
          : 'border-indigo-400/40 bg-indigo-950/30'
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 font-bold text-white">
          <Sparkles className="w-4 h-4 text-emerald-300" />
          {s.moment.title}
        </span>
        {s.bonus ? (
          <span className="font-mono text-sm font-bold text-amber-300">
            +{s.bonus} Credits
          </span>
        ) : null}
      </div>
      <div className="mt-1">
        <BeforeAfter s={s} />
      </div>
    </div>
  ) : null;

export const DebriefB: React.FC<{ m: Moment }> = ({ m }) => {
  const run = m.run;
  if (!run) return null;
  const s = m.suggestion;
  return (
    <DebriefFrame
      width="max-w-6xl"
      footer={
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button type="button" className={btn.side}>
            <RotateCcw className="w-4 h-4" /> Replay
          </button>
          <button type="button" className={btn.side}>
            <MapIcon className="w-4 h-4 text-cyan-400" /> Galaxy Map
          </button>
          <button type="button" className={btn.quiet}>
            <Home className="w-4 h-4" /> Academy Home
          </button>
        </div>
      }
    >
      <div className="w-full grid grid-cols-[1fr_22rem] gap-6 items-stretch">
        <div className="flex flex-col items-center">
          <DebriefTitle run={run} />
          <Banner s={s} />
          <StarsRow run={run} />
          <DetourMeter run={run} />
          <Numbers run={run} bonus={s.bonus} />
          <p className="w-full text-left text-sm text-slate-300 bg-slate-950/70 border border-slate-800 rounded-xl p-3 mb-3">
            {run.workOn}
          </p>
          <RunText run={run} />
        </div>
        <Plan m={m} />
      </div>
    </DebriefFrame>
  );
};

export const HomeB: React.FC<{ m: Moment }> = ({ m }) => {
  const s = m.suggestion;
  return (
    <HomeFrame m={m}>
      <div
        data-vo="plan"
        className="w-full rounded-2xl border border-slate-700 bg-slate-950/70 p-6 text-left"
      >
        <div className="flex items-center justify-between mb-5">
          <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-300">
            <Route className="w-4 h-4" /> Today's flight plan
          </span>
          <span className="text-[11px] font-mono text-slate-500">
            {m.today.runs} Runs today · {m.today.detours} of 2 Detours
          </span>
        </div>
        <div className="relative grid grid-flow-col auto-cols-fr gap-4">
          <span className="absolute left-8 right-8 top-[18px] h-px bg-slate-700" />
          {m.plan.map((step, i) => (
            <div
              key={step.title}
              className={`relative flex flex-col gap-2 ${i > 0 ? 'opacity-70' : ''}`}
            >
              <Node step={step} i={i} big />
              <span
                className={`font-semibold ${i === 0 ? 'text-white text-lg' : 'text-slate-300'}`}
              >
                {step.title}
              </span>
              <span className="text-xs text-slate-400">{step.line}</span>
              {i === 0 && <KeyBars s={s} />}
              {i === 0 &&
                (s.kind === 'stop-today' ? (
                  <span className="inline-flex items-center gap-2 text-indigo-300 text-sm">
                    <Moon className="w-4 h-4" /> {s.why}
                  </span>
                ) : (
                  <button
                    type="button"
                    data-vo="go"
                    className={`${goLook(s)} self-start`}
                  >
                    <Play className="w-4 h-4 fill-current" /> {s.go}
                  </button>
                ))}
            </div>
          ))}
        </div>
      </div>
      <button type="button" className={`${btn.side} mt-6`}>
        <MapIcon className="w-4 h-4 text-cyan-400" /> View Galaxy Map
      </button>
    </HomeFrame>
  );
};

export const MapB: React.FC<{ m: Moment }> = ({ m }) => {
  const s = m.suggestion;
  const order = new Map<number, number>();
  m.plan.forEach((step, i) => {
    if (step.detour) return;
    const w = m.path.find((p) => step.title.startsWith(p.name));
    if (w && !order.has(w.n)) order.set(w.n, i);
  });
  return (
    <MapFrame m={m}>
      <SectorStrip
        m={m}
        highlight={(w) =>
          order.get(w.n) === 0
            ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200'
            : order.has(w.n)
              ? 'border-cyan-700 bg-slate-900'
              : undefined
        }
        mark={(w) =>
          order.has(w.n) ? (
            <span
              data-vo={order.get(w.n) === 0 ? 'map-mark' : undefined}
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-mono ${
                order.get(w.n) === 0
                  ? 'bg-cyan-400 text-slate-950'
                  : 'border border-cyan-700 text-cyan-300'
              }`}
            >
              {(order.get(w.n) ?? 0) + 1}
            </span>
          ) : (
            <span className="h-6" />
          )
        }
        under={(w) =>
          s.detourAt?.n === w.n ? (
            <span
              data-vo="map-detour"
              className="mt-1 px-2 py-0.5 rounded-full border border-dashed border-fuchsia-400 text-fuchsia-300 text-[11px] font-mono"
            >
              ↺ step 1: Detour {s.detourAt.target}
            </span>
          ) : null
        }
      />
      <div className="mt-10 grid grid-cols-[1fr_auto] gap-6 items-center rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-left">
        <ol className="text-sm text-slate-300 space-y-1">
          {m.plan.map((step, i) => (
            <li key={step.title} className={i > 0 ? 'opacity-70' : ''}>
              <span className="font-mono text-cyan-400 mr-2">{i + 1}.</span>
              <span className="font-semibold">{step.title}</span>
              <span className="text-slate-500">: {step.line}</span>
            </li>
          ))}
        </ol>
        {s.kind !== 'stop-today' && (
          <button type="button" data-vo="go" className={goLook(s)}>
            <Play className="w-4 h-4 fill-current" /> {s.go}
          </button>
        )}
      </div>
    </MapFrame>
  );
};

export const B = {
  key: 'B',
  name: 'Flight plan',
  Home: HomeB,
  Debrief: DebriefB,
  Map: MapB,
};
