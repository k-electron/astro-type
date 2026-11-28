/**
 * PROTOTYPE (#193) variant C, "Navigator on comms": the Navigator is one of
 * the crew and talks to the pilot. Its reason is in what it says, with the
 * numbers underneath as proof, and two replies: take it, or not now. Home
 * opens with it greeting the pilot; on the map it pins itself to the
 * Waypoint it suggests.
 */
import type React from 'react';
import { useEffect, useState } from 'react';
import { Compass, Home, Map as MapIcon, RotateCcw } from 'lucide-react';
import type { Moment } from './story';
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
  SectorStrip,
  Stars,
} from './shared';

/** Types the line out, as a transmission coming in. */
function useTypeOut(text: string): [string, boolean] {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const id = window.setInterval(
      () =>
        setN((k) => {
          if (k >= text.length) {
            window.clearInterval(id);
            return k;
          }
          return k + 2;
        }),
      22,
    );
    return () => window.clearInterval(id);
  }, [text]);
  return [text.slice(0, n), n >= text.length];
}

const Avatar: React.FC<{ size?: 'sm' | 'lg' }> = ({ size = 'lg' }) => (
  <span
    className={`shrink-0 rounded-full border-2 border-cyan-300/70 bg-gradient-to-b from-cyan-500/30 to-indigo-600/30 flex items-center justify-center shadow-[0_0_18px_rgba(34,211,238,0.45)] ${
      size === 'lg' ? 'w-14 h-14' : 'w-9 h-9'
    }`}
  >
    <Compass
      className={`${size === 'lg' ? 'w-7 h-7' : 'w-5 h-5'} text-cyan-200`}
    />
  </span>
);

export const Transmission: React.FC<{
  m: Moment;
  line: string;
  home?: boolean;
  noButtons?: boolean;
}> = ({ m, line, home, noButtons }) => {
  const s = m.suggestion;
  const [shown, done] = useTypeOut(line);
  return (
    <div
      data-vo="comms"
      data-done={done ? 'yes' : 'no'}
      className="w-full rounded-2xl border border-cyan-500/40 bg-gradient-to-br from-slate-950 to-cyan-950/40 p-4 text-left flex gap-4 shadow-[0_0_30px_rgba(8,145,178,0.15)]"
    >
      <Avatar />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-mono font-bold uppercase tracking-widest text-cyan-300">
            Navigator
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[10px] font-mono text-slate-500">
            {home ? 'incoming' : 'on comms'}
          </span>
        </div>
        <p className="text-base text-slate-100 leading-relaxed min-h-[3.2em]">
          {shown}
          {!done && <span className="text-cyan-300">▍</span>}
        </p>
        <div
          className={`transition-opacity duration-300 ${done ? 'opacity-100' : 'opacity-0'}`}
        >
          {(s.bars || s.beforeAfter || s.bonus) && (
            <div
              data-vo="receipts"
              className="mt-3 flex flex-wrap items-center gap-4"
            >
              <KeyBars s={s} />
              <BeforeAfter s={s} />
              {s.bonus ? (
                <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/40 font-mono text-sm font-bold text-amber-300">
                  +{s.bonus} Credits
                </span>
              ) : null}
            </div>
          )}
          <div className={noButtons ? 'hidden' : 'mt-3 flex flex-wrap gap-2'}>
            <button
              type="button"
              data-vo={noButtons ? undefined : 'go'}
              className={goLook(s)}
            >
              {m.navYes}
            </button>
            {m.navNo && (
              <button type="button" className={btn.side}>
                {m.navNo}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const DebriefC: React.FC<{ m: Moment }> = ({ m }) => {
  const run = m.run;
  if (!run) return null;
  return (
    <DebriefFrame
      footer={
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button type="button" className={btn.quiet}>
            <RotateCcw className="w-4 h-4" /> Replay
          </button>
          <button type="button" className={btn.quiet}>
            <MapIcon className="w-4 h-4 text-cyan-400" /> Galaxy Map
          </button>
          <button type="button" className={btn.quiet}>
            <Home className="w-4 h-4" /> Academy Home
          </button>
        </div>
      }
    >
      <DebriefTitle run={run} />
      {run.stars !== null && (
        <div className="mb-3">
          <Stars n={run.stars} size="lg" />
        </div>
      )}
      <DetourMeter run={run} compact />
      <Numbers run={run} bonus={m.suggestion.bonus} />
      <p className="w-full text-left text-sm text-slate-400 mb-4">
        {run.workOn}
      </p>
      <Transmission m={m} line={m.nav} key={m.id} />
    </DebriefFrame>
  );
};

/** On Home, the Navigator says the suggestion as a greeting. */
const homeLine = (m: Moment) =>
  m.primary === 'home'
    ? m.nav
    : m.suggestion.kind === 'stop-today'
      ? m.nav
      : `Welcome back, pilot. ${m.suggestion.go} next. ${m.suggestion.why}`;

export const HomeC: React.FC<{ m: Moment }> = ({ m }) => (
  <HomeFrame m={m}>
    <div className="w-full max-w-2xl">
      <Transmission m={m} line={homeLine(m)} home key={m.id} />
    </div>
    <button type="button" className={`${btn.side} mt-6`}>
      <MapIcon className="w-4 h-4 text-cyan-400" /> View Galaxy Map
    </button>
  </HomeFrame>
);

export const MapC: React.FC<{ m: Moment }> = ({ m }) => {
  const s = m.suggestion;
  return (
    <MapFrame m={m}>
      <div className="pt-28">
        <SectorStrip
          m={m}
          highlight={(w) =>
            w.n === s.at ? 'border-cyan-400 bg-cyan-950/60' : undefined
          }
          mark={(w) =>
            w.n === s.at ? (
              <div
                data-vo="map-mark"
                className="absolute -top-28 left-1/2 -translate-x-1/2 w-64"
              >
                <div className="rounded-xl border border-cyan-500/50 bg-slate-950 p-3 text-left text-xs text-slate-200 shadow-xl">
                  <div className="flex items-center gap-2 mb-1">
                    <Avatar size="sm" />
                    <span className="font-mono font-bold text-cyan-300 uppercase tracking-wider">
                      Navigator
                    </span>
                  </div>
                  {s.go}: {s.why}
                </div>
                <div className="mx-auto w-3 h-3 rotate-45 -mt-1.5 border-r border-b border-cyan-500/50 bg-slate-950" />
              </div>
            ) : null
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
      </div>
    </MapFrame>
  );
};

export const C = {
  key: 'C',
  name: 'Navigator on comms',
  Home: HomeC,
  Debrief: DebriefC,
  Map: MapC,
};
