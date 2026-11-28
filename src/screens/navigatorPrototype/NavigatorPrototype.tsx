/**
 * PROTOTYPE (#193): what the player sees of the Navigator. Three variants
 * (`?navigator=A|B|C|D`) over one beginner's days 7–10 (`&moment=<id>`), each on
 * Home, the Debrief or the Galaxy Map (`&surface=home|debrief|map`).
 * Keys: ← → variant, ↑ ↓ moment, H D M surface. Dev builds only.
 * Throwaway: branch prototype/navigator-suggestions, never merged.
 */
import type React from 'react';
import { useEffect, useState } from 'react';
import { MOMENTS, type Surface } from './story';
import { A, D } from './variantA';
import { B } from './variantB';
import { C } from './variantC';

const VARIANTS = [A, B, C, D];
const SURFACES: Surface[] = ['home', 'debrief', 'map'];

interface Params {
  v: number;
  m: number;
  surface: Surface;
}

function read(): Params {
  const p = new URLSearchParams(window.location.search);
  const v = Math.max(
    0,
    VARIANTS.findIndex((x) => x.key === p.get('navigator')),
  );
  const m = Math.max(
    0,
    MOMENTS.findIndex((x) => x.id === p.get('moment')),
  );
  const asked = p.get('surface') as Surface | null;
  const surface =
    asked && MOMENTS[m].surfaces.includes(asked) ? asked : MOMENTS[m].primary;
  return { v, m, surface };
}

function write(next: Params, keepSurface: boolean) {
  const url = new URL(window.location.href);
  url.searchParams.set('navigator', VARIANTS[next.v].key);
  url.searchParams.set('moment', MOMENTS[next.m].id);
  if (keepSurface) url.searchParams.set('surface', next.surface);
  else url.searchParams.delete('surface');
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new Event('prototype-params'));
}

export function isNavigatorPrototype(): boolean {
  return (
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has('navigator')
  );
}

export const NavigatorPrototype: React.FC = () => {
  const [p, setP] = useState(read);
  useEffect(() => {
    const update = () => setP(read());
    window.addEventListener('prototype-params', update);
    return () => window.removeEventListener('prototype-params', update);
  }, []);
  const variant = VARIANTS[p.v];
  const moment = MOMENTS[p.m];
  const go = (dv: number, dm: number) =>
    write(
      {
        v: (p.v + dv + VARIANTS.length) % VARIANTS.length,
        m: (p.m + dm + MOMENTS.length) % MOMENTS.length,
        surface: p.surface,
      },
      dm === 0,
    );
  const show = (surface: Surface) => write({ ...p, surface }, true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowleft') go(-1, 0);
      else if (k === 'arrowright') go(1, 0);
      else if (k === 'arrowup') go(0, -1);
      else if (k === 'arrowdown') go(0, 1);
      else if (k === 'h' && moment.surfaces.includes('home')) show('home');
      else if (k === 'd' && moment.surfaces.includes('debrief'))
        show('debrief');
      else if (k === 'm' && moment.surfaces.includes('map')) show('map');
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const View =
    p.surface === 'home'
      ? variant.Home
      : p.surface === 'debrief'
        ? variant.Debrief
        : variant.Map;

  return (
    <>
      {/* The header's Stars and Credits are the real game's, not the story's: hide them. */}
      <style>{`header [title^="Stars earned"], header [title^="Starship Credits"] { visibility: hidden; }`}</style>
      <View m={moment} />
      <div
        data-vo="switcher"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2 rounded-full bg-fuchsia-700 text-white shadow-2xl shadow-black/60 px-2 py-1.5 font-mono text-xs"
      >
        <button
          type="button"
          onClick={() => go(-1, 0)}
          className="w-7 h-7 rounded-full hover:bg-fuchsia-500 cursor-pointer"
          aria-label="Previous variant"
        >
          ‹
        </button>
        <span className="min-w-44 text-center font-bold">
          {variant.key} · {variant.name}
        </span>
        <button
          type="button"
          onClick={() => go(1, 0)}
          className="w-7 h-7 rounded-full hover:bg-fuchsia-500 cursor-pointer"
          aria-label="Next variant"
        >
          ›
        </button>
        <span className="w-px h-5 bg-fuchsia-300/50" />
        <button
          type="button"
          onClick={() => go(0, -1)}
          className="w-7 h-7 rounded-full hover:bg-fuchsia-500 cursor-pointer"
          aria-label="Previous moment"
        >
          ↑
        </button>
        <span className="min-w-64 text-center">
          {p.m + 1}/{MOMENTS.length} · {moment.chapter}{' '}
          <span className="opacity-70">({moment.day})</span>
        </span>
        <button
          type="button"
          onClick={() => go(0, 1)}
          className="w-7 h-7 rounded-full hover:bg-fuchsia-500 cursor-pointer"
          aria-label="Next moment"
        >
          ↓
        </button>
        <span className="w-px h-5 bg-fuchsia-300/50" />
        {SURFACES.map((s) => (
          <button
            key={s}
            type="button"
            disabled={!moment.surfaces.includes(s)}
            onClick={() => show(s)}
            className={`px-2 h-7 rounded-full cursor-pointer disabled:opacity-30 disabled:cursor-default ${
              p.surface === s ? 'bg-white text-fuchsia-800 font-bold' : ''
            }`}
          >
            {s === 'home' ? 'Home' : s === 'debrief' ? 'Debrief' : 'Map'}
          </button>
        ))}
      </div>
    </>
  );
};
