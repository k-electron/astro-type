/**
 * PROTOTYPE (#199). The camera is the ship: a world point at the view's
 * centre and a scale (screen pixels per world unit). Every move is one smooth
 * zoom-and-pan path (van Wijk and Nuij, "Smooth and efficient zooming and
 * panning", 2003, as d3-interpolate's interpolateZoom does it): a short glide
 * stays near one scale, a long flight pulls back, crosses and pushes in.
 */

export interface Camera {
  x: number;
  y: number;
  /** Screen pixels per world unit. */
  s: number;
}

export function copyCamera(c: Camera): Camera {
  return { x: c.x, y: c.y, s: c.s };
}

/**
 * The path from `a` to `b`, as a function of t in [0, 1]. `viewWidth` is the
 * screen width in pixels (the path is planned in world widths). A larger
 * `rho` pulls back further on long moves.
 */
export function flightPath(
  a: Camera,
  b: Camera,
  viewWidth: number,
  rho = Math.SQRT2,
): (t: number) => Camera {
  const rho2 = rho * rho;
  const rho4 = rho2 * rho2;
  const w0 = viewWidth / a.s;
  const w1 = viewWidth / b.s;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  if (d2 < 1e-6) {
    const S = Math.log(w1 / w0) / rho;
    return (t) => ({
      x: a.x + t * dx,
      y: a.y + t * dy,
      s: viewWidth / (w0 * Math.exp(rho * t * S)),
    });
  }
  const d1 = Math.sqrt(d2);
  const b0 = (w1 * w1 - w0 * w0 + rho4 * d2) / (2 * w0 * rho2 * d1);
  const b1 = (w1 * w1 - w0 * w0 - rho4 * d2) / (2 * w1 * rho2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (r1 - r0) / rho;
  const coshr0 = Math.cosh(r0);
  const sinhr0 = Math.sinh(r0);
  return (t) => {
    if (t >= 1) return copyCamera(b);
    const s = t * S;
    const u = (w0 / (rho2 * d1)) * (coshr0 * Math.tanh(rho * s + r0) - sinhr0);
    const w = (w0 * coshr0) / Math.cosh(rho * s + r0);
    return { x: a.x + u * dx, y: a.y + u * dy, s: viewWidth / w };
  };
}

/**
 * The jump between star systems, a big moment: pull back to `midScale` while
 * crossing, then push in. The scale moves in log space so the pull-back and
 * the push-in feel the same; the crossing happens mostly while pulled back.
 */
export function jumpPath(
  a: Camera,
  b: Camera,
  midScale: number,
): (t: number) => Camera {
  const l0 = Math.log(a.s);
  const l1 = Math.log(b.s);
  const lm = Math.log(midScale);
  return (t) => {
    if (t >= 1) return copyCamera(b);
    // Out for the first half, in for the second, each eased.
    const ls =
      t < 0.5
        ? l0 + (lm - l0) * ease.inOutSine(t * 2)
        : lm + (l1 - lm) * ease.inOutSine(t * 2 - 1);
    const u = ease.inOutCubic(clamp01((t - 0.12) / 0.76));
    return {
      x: a.x + (b.x - a.x) * u,
      y: a.y + (b.y - a.y) * u,
      s: Math.exp(ls),
    };
  };
}

export const ease = {
  inOutCubic: (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inCubic: (t: number) => t * t * t,
  /** Slow start, long glide in: for the big flights. */
  inOutQuart: (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2),
  linear: (t: number) => t,
};

export function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
