/**
 * PROTOTYPE (#193): the pieces every variant draws with: a Debrief card in
 * the real Debrief's look, the Run's Stars and numbers, a Detour's progress,
 * the key bars, and a stand-in Sector strip for the Galaxy Map (its real
 * redesign is #194). Throwaway: branch prototype/navigator-suggestions.
 */
import type React from 'react';
import type { ReactNode } from 'react';
import { Lock, Sparkles, Star } from 'lucide-react';
import type { Moment, RunCard, Suggestion, WaypointDot } from './story';

export const Stars: React.FC<{ n: number; size?: 'sm' | 'lg' }> = ({
  n,
  size = 'sm',
}) => (
  <span className="inline-flex gap-0.5 align-middle">
    {[1, 2, 3].map((i) => (
      <Star
        key={i}
        className={`${size === 'lg' ? 'w-8 h-8' : 'w-3.5 h-3.5'} ${
          i <= n
            ? 'fill-amber-400 text-amber-400'
            : 'fill-slate-800 text-slate-600'
        }`}
      />
    ))}
  </span>
);

/** The Debrief's card, framed as the real one: a centred panel over a dark backdrop. */
export const DebriefFrame: React.FC<{
  children: ReactNode;
  footer: ReactNode;
  width?: string;
}> = ({ children, footer, width = 'max-w-4xl' }) => (
  <div className="fixed inset-x-0 bottom-0 top-[var(--header-height,0px)] z-40 px-3 py-2 sm:px-6 bg-slate-950/85 backdrop-blur-md flex items-center justify-center">
    <div
      className={`w-full ${width} max-h-full flex flex-col text-center rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl`}
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-8 pt-6 pb-3 flex flex-col items-center">
        {children}
      </div>
      <div className="shrink-0 border-t border-slate-800 px-8 pb-6 pt-3">
        {footer}
      </div>
    </div>
  </div>
);

export const DebriefTitle: React.FC<{ run: RunCard }> = ({ run }) => (
  <>
    <span className="text-xs uppercase font-mono tracking-wider text-cyan-400 mb-1">
      Debrief · {run.stageLabel}
    </span>
    <h2 className="text-2xl font-bold font-display text-white mb-3">
      {run.detour ? (
        <>
          Detour: {run.detour.target}
          <span className="text-base font-normal text-slate-400">
            {' '}
            from {run.waypoint}
          </span>
        </>
      ) : (
        run.waypoint
      )}
    </h2>
  </>
);

export const RunText: React.FC<{ run: RunCard }> = ({ run }) => (
  <p className="w-full font-mono text-sm text-slate-500 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2 mb-3 truncate">
    {run.text}
  </p>
);

export const StarsRow: React.FC<{ run: RunCard }> = ({ run }) =>
  run.stars === null ? null : (
    <div className="flex items-center justify-center gap-3 mb-4">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className={`p-2.5 rounded-2xl border ${
            i <= (run.stars ?? 0)
              ? 'border-amber-400/80 bg-amber-500/20 shadow-[0_0_20px_rgba(245,158,11,0.5)]'
              : 'border-slate-800 bg-slate-950/60 opacity-40'
          }`}
        >
          <Star
            className={`w-8 h-8 ${
              i <= (run.stars ?? 0)
                ? 'fill-amber-400 text-amber-400'
                : 'text-slate-600 fill-slate-800'
            }`}
          />
        </div>
      ))}
    </div>
  );

export const Numbers: React.FC<{ run: RunCard; bonus?: number }> = ({
  run,
  bonus,
}) => (
  <div className="w-full grid grid-cols-3 gap-3 mb-3">
    <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
      <span className="type-label text-slate-500 block">Speed</span>
      <span className="font-mono font-bold text-cyan-400 text-lg">
        {run.wpm} <span className="text-xs text-slate-500">WPM</span>
      </span>
    </div>
    <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
      <span className="type-label text-slate-500 block">Accuracy</span>
      <span className="font-mono font-bold text-emerald-400 text-lg">
        {run.accuracy}%
      </span>
    </div>
    <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
      <span className="type-label text-slate-500 block">Credits</span>
      <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-400 text-lg">
        <Sparkles className="w-3.5 h-3.5" />+{run.credits}
        {bonus ? (
          <span className="text-xs text-emerald-300"> +{bonus} bonus</span>
        ) : null}
      </span>
    </div>
  </div>
);

/** Where a Detour has got to: one pip a Run, the test's bar, and each words Run's result. */
export const DetourMeter: React.FC<{ run: RunCard; compact?: boolean }> = ({
  run,
  compact,
}) => {
  const d = run.detour;
  if (!d) return null;
  const mixUp = d.bar < 10;
  return (
    <div
      data-vo="detour-meter"
      className="w-full rounded-xl border border-dashed border-fuchsia-500/50 bg-fuchsia-950/20 p-3 mb-3 text-left"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-mono uppercase tracking-wider text-fuchsia-300">
          Detour · {d.target} · no Stars, just this
        </span>
        <span className="text-xs font-mono text-slate-400">
          {mixUp
            ? `Passes at ${d.bar} or fewer a Run, twice in a row`
            : `Passes at ${d.bar}%, twice in a row`}
        </span>
      </div>
      <div className="flex items-stretch gap-2">
        {Array.from({ length: d.of }, (_, i) => {
          const t = d.tests[i];
          const flown = i < d.tests.length;
          const passed =
            t !== undefined && t !== null && (mixUp ? t <= d.bar : t >= d.bar);
          return (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: prototype, fixed list
              key={i}
              className={`flex-1 rounded-lg border px-2 py-1.5 text-center ${
                !flown
                  ? 'border-slate-800 bg-slate-950/40 text-slate-600'
                  : passed
                    ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-300'
                    : 'border-fuchsia-500/40 bg-slate-950/60 text-slate-300'
              }`}
            >
              <div className="type-caption font-mono">
                Run {i + 1}
                {i === 0 ? ' · drill' : ' · words'}
              </div>
              {!compact && (
                <div className="font-mono font-bold text-sm">
                  {!flown
                    ? '·'
                    : t === null
                      ? 'warm-up'
                      : mixUp
                        ? `${t}×`
                        : `${t}%`}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** The numbers behind a key reason, as two bars. */
export const KeyBars: React.FC<{ s: Suggestion; wide?: boolean }> = ({
  s,
  wide,
}) => {
  if (!s.bars) return null;
  const max = Math.max(...s.bars.map((b) => b.value));
  return (
    <div
      data-vo="key-bars"
      className={`flex flex-col gap-1 ${wide ? 'w-full' : 'w-56'}`}
    >
      {s.bars.map((b) => (
        <div key={b.label} className="flex items-center gap-2 text-xs">
          <span className="w-20 text-right font-mono text-slate-300 whitespace-nowrap">
            {b.label}
          </span>
          <span className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
            <span
              className={`block h-full rounded-full ${
                b.tone === 'bad' ? 'bg-rose-400' : 'bg-slate-400'
              }`}
              style={{ width: `${(b.value / max) * 100}%` }}
            />
          </span>
          <span className="w-20 font-mono text-slate-400">
            {b.value} in 100
          </span>
        </div>
      ))}
    </div>
  );
};

export const BeforeAfter: React.FC<{ s: Suggestion }> = ({ s }) =>
  s.beforeAfter ? (
    <span className="font-mono text-sm">
      <span className="text-slate-400">{s.beforeAfter.label}: </span>
      <span className="text-slate-300">{s.beforeAfter.before}</span>
      <span className="text-slate-500"> → </span>
      <span className="text-emerald-300 font-bold">{s.beforeAfter.after}</span>
    </span>
  ) : null;

/** The Home screen's frame: the real title block, with the variant's content under it. */
export const HomeFrame: React.FC<{ m: Moment; children: ReactNode }> = ({
  m,
  children,
}) => (
  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 max-w-4xl mx-auto my-auto w-full">
    <span className="text-xs uppercase font-mono tracking-widest text-cyan-400 mb-2">
      Deep Space Flight Academy
    </span>
    <h1 className="text-4xl font-extrabold font-display text-white mb-2">
      AstroType
    </h1>
    <p className="text-sm text-slate-500 mb-8 font-mono">
      {m.day.replace(/,.*/, '')} · Sector 2: {m.sector.name} · {m.sector.have}{' '}
      of {m.sector.need} Stars to open {m.sector.next}
    </p>
    {children}
  </div>
);

/** A stand-in for the Galaxy Map: the open Sector's Waypoints in a row. */
export const SectorStrip: React.FC<{
  m: Moment;
  mark?: (w: WaypointDot) => ReactNode;
  under?: (w: WaypointDot) => ReactNode;
  highlight?: (w: WaypointDot) => string | undefined;
  between?: ReactNode;
}> = ({ m, mark, under, highlight }) => (
  <div className="w-full">
    <div className="relative flex items-start justify-between gap-2 px-2">
      <div className="absolute left-10 right-10 top-8 h-px bg-slate-700" />
      {m.path.map((w) => (
        <div
          key={w.n}
          className="relative flex-1 flex flex-col items-center gap-1.5"
        >
          {mark?.(w)}
          <div
            className={`relative w-16 h-16 rounded-2xl border-2 flex flex-col items-center justify-center font-mono ${
              highlight?.(w) ??
              (w.open
                ? 'border-slate-600 bg-slate-900'
                : 'border-slate-800 bg-slate-950 text-slate-600')
            }`}
          >
            {w.open ? (
              <span className="text-xs text-slate-400">{w.n}</span>
            ) : (
              <Lock className="w-4 h-4" />
            )}
          </div>
          <span
            className={`text-sm font-semibold ${w.open ? 'text-slate-200' : 'text-slate-600'}`}
          >
            {w.name}
          </span>
          {w.open && <Stars n={w.stars} />}
          {under?.(w)}
        </div>
      ))}
    </div>
  </div>
);

/** The Galaxy Map's frame: a window panel with the Sector header. */
export const MapFrame: React.FC<{ m: Moment; children: ReactNode }> = ({
  m,
  children,
}) => (
  <div className="fixed inset-x-0 bottom-0 top-[var(--header-height,0px)] z-40 p-6 bg-slate-950/80 backdrop-blur-md flex items-start justify-center">
    <div className="w-full max-w-5xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-950/70">
        <div className="text-left">
          <span className="text-xs uppercase font-mono text-cyan-400">
            Galaxy Map · stand-in (its redesign is #194)
          </span>
          <h2 className="text-2xl font-bold font-display text-white">
            Sector 2: {m.sector.name}
          </h2>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-amber-500/30 bg-amber-950/30 font-mono">
          <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
          <span className="text-lg font-bold text-amber-300">
            {m.sector.have}
          </span>
          <span className="text-xs text-amber-500">
            / {m.sector.need} to open {m.sector.next}
          </span>
        </div>
      </div>
      <div className="p-8">{children}</div>
    </div>
  </div>
);

export const btn = {
  primary:
    'px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/50 cursor-pointer',
  detour:
    'px-5 py-2.5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-950/50 cursor-pointer',
  calm: 'px-5 py-2.5 rounded-xl bg-indigo-400 hover:bg-indigo-300 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer',
  side: 'px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer',
  quiet:
    'px-3.5 py-2.5 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-800 text-slate-400 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer',
};

/** Which button look a suggestion's main action takes. */
export const goLook = (s: Suggestion) =>
  s.kind === 'detour-offer' || s.kind === 'detour-next'
    ? btn.detour
    : s.kind === 'stop-today' || s.kind === 'ease-off'
      ? btn.calm
      : btn.primary;
