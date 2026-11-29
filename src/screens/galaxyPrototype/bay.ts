/**
 * PROTOTYPE (#199), part 2. The ship's bay, the room the Hangar sits in,
 * painted once into a canvas when the Hangar opens (no per-frame cost): a
 * deep hangar in one-point perspective, with a grid floor, light strips
 * along the ceiling, wall ribs, a lit bay door at the back and hazard edges.
 */
export function paintBay(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.scale(dpr, dpr);

  const vx = w * 0.5;
  const vy = h * 0.46;
  // The back wall: the bay door's rectangle, at depth.
  const bw = w * 0.34;
  const bh = h * 0.3;
  const bx0 = vx - bw / 2;
  const by0 = vy - bh * 0.55;
  const bx1 = vx + bw / 2;
  const by1 = vy + bh * 0.45;

  // Base: deep blue-black.
  const base = g.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#050b1c');
  base.addColorStop(0.5, '#0a1428');
  base.addColorStop(1, '#03060f');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  // The four surfaces, each a trapezoid from the screen edge to the back wall.
  const quad = (
    pts: [number, number][],
    fill: string | CanvasGradient,
  ): void => {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  const ceil = g.createLinearGradient(0, 0, 0, by0);
  ceil.addColorStop(0, '#0b1426');
  ceil.addColorStop(1, '#16223b');
  quad(
    [
      [0, 0],
      [w, 0],
      [bx1, by0],
      [bx0, by0],
    ],
    ceil,
  );
  const floor = g.createLinearGradient(0, by1, 0, h);
  floor.addColorStop(0, '#13203a');
  floor.addColorStop(1, '#050a16');
  quad(
    [
      [0, h],
      [w, h],
      [bx1, by1],
      [bx0, by1],
    ],
    floor,
  );
  const left = g.createLinearGradient(0, 0, bx0, 0);
  left.addColorStop(0, '#070e1e');
  left.addColorStop(1, '#122039');
  quad(
    [
      [0, 0],
      [bx0, by0],
      [bx0, by1],
      [0, h],
    ],
    left,
  );
  const right = g.createLinearGradient(w, 0, bx1, 0);
  right.addColorStop(0, '#070e1e');
  right.addColorStop(1, '#122039');
  quad(
    [
      [w, 0],
      [bx1, by0],
      [bx1, by1],
      [w, h],
    ],
    right,
  );

  // A point on the room, from the back wall's edge (d = 0) to the screen's (d = 1).
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  // Depth goes as 1/z: rings closer together toward the back.
  const depth = (i: number, n: number) =>
    (1 - 1 / (1 + (i / n) * 5)) / (1 - 1 / 6);

  // Floor grid.
  g.lineWidth = 1;
  for (let i = 1; i <= 14; i++) {
    const t = depth(i, 14);
    const y = lerp(by1, h, t);
    const x0 = lerp(bx0, 0, t);
    const x1 = lerp(bx1, w, t);
    g.strokeStyle = `rgba(34, 211, 238, ${0.08 + 0.18 * t})`;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x1, y);
    g.stroke();
  }
  for (let i = -10; i <= 10; i++) {
    const fx = vx + (i / 10) * (w * 0.9);
    const bxp = vx + (i / 10) * (bw / 2);
    g.strokeStyle = `rgba(34, 211, 238, ${0.1 + 0.06 * (1 - Math.abs(i) / 10)})`;
    g.beginPath();
    g.moveTo(bxp, by1);
    g.lineTo(fx, h);
    g.stroke();
  }
  // A landing ring on the floor, in perspective.
  g.save();
  g.translate(vx, lerp(by1, h, 0.55));
  g.scale(1, 0.22);
  for (const [r, a] of [
    [w * 0.2, 0.5],
    [w * 0.16, 0.25],
  ] as const) {
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.strokeStyle = `rgba(251, 191, 36, ${a})`;
    g.lineWidth = 6;
    g.stroke();
  }
  g.restore();

  // Wall ribs and ceiling beams: the same depth rings, drawn as frames.
  for (let i = 0; i <= 8; i++) {
    const t = depth(i, 8);
    const x0 = lerp(bx0, 0, t);
    const x1 = lerp(bx1, w, t);
    const y0 = lerp(by0, 0, t);
    const y1 = lerp(by1, h, t);
    g.strokeStyle = `rgba(148, 163, 184, ${0.1 + 0.25 * t})`;
    g.lineWidth = 1 + 5 * t;
    g.beginPath();
    g.moveTo(x0, y1);
    g.lineTo(x0, y0);
    g.lineTo(x1, y0);
    g.lineTo(x1, y1);
    g.stroke();
    // A light on each rib, both walls.
    for (const x of [x0, x1]) {
      const ly = lerp(y0, y1, 0.32);
      const r = 3 + 16 * t;
      const glow = g.createRadialGradient(x, ly, 0, x, ly, r * 3);
      glow.addColorStop(0, 'rgba(165, 243, 252, 0.9)');
      glow.addColorStop(0.3, 'rgba(34, 211, 238, 0.35)');
      glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
      g.fillStyle = glow;
      g.fillRect(x - r * 3, ly - r * 3, r * 6, r * 6);
    }
  }
  // Ceiling light strips running to the back.
  for (const side of [-1, 1]) {
    const grad = g.createLinearGradient(0, 0, 0, by0);
    grad.addColorStop(0, 'rgba(224, 242, 254, 0.75)');
    grad.addColorStop(1, 'rgba(224, 242, 254, 0.15)');
    g.fillStyle = grad;
    g.beginPath();
    const fx = vx + side * w * 0.18;
    const bxp = vx + side * bw * 0.18;
    g.moveTo(fx - 8, 0);
    g.lineTo(fx + 8, 0);
    g.lineTo(bxp + 1.5, by0);
    g.lineTo(bxp - 1.5, by0);
    g.closePath();
    g.fill();
  }

  // The bay door at the back: open onto space, a lit frame.
  const space = g.createLinearGradient(bx0, by0, bx1, by1);
  space.addColorStop(0, '#1e1b4b');
  space.addColorStop(0.6, '#0c0a2a');
  space.addColorStop(1, '#020617');
  g.fillStyle = space;
  g.fillRect(bx0 + 6, by0 + 6, bw - 12, bh - 12);
  let seed = 3;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 140; i++) {
    g.fillStyle = `rgba(255,255,255,${0.2 + rand() * 0.8})`;
    const r = rand() * 1.2 + 0.3;
    g.beginPath();
    g.arc(
      bx0 + 8 + rand() * (bw - 16),
      by0 + 8 + rand() * (bh - 16),
      r,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  const neb = g.createRadialGradient(
    bx1 - bw * 0.3,
    by0 + bh * 0.4,
    0,
    bx1 - bw * 0.3,
    by0 + bh * 0.4,
    bw * 0.5,
  );
  neb.addColorStop(0, 'rgba(168, 85, 247, 0.35)');
  neb.addColorStop(1, 'rgba(168, 85, 247, 0)');
  g.fillStyle = neb;
  g.fillRect(bx0, by0, bw, bh);
  g.strokeStyle = 'rgba(103, 232, 249, 0.9)';
  g.lineWidth = 3;
  g.strokeRect(bx0 + 3, by0 + 3, bw - 6, bh - 6);
  g.shadowColor = '#22d3ee';
  g.shadowBlur = 24;
  g.strokeRect(bx0 + 3, by0 + 3, bw - 6, bh - 6);
  g.shadowBlur = 0;

  // Hazard stripes along the floor's front edge.
  const stripeY = h - 18;
  g.save();
  g.beginPath();
  g.rect(0, stripeY, w, 18);
  g.clip();
  for (let x = -40; x < w + 40; x += 36) {
    g.fillStyle = 'rgba(251, 191, 36, 0.55)';
    g.beginPath();
    g.moveTo(x, stripeY + 18);
    g.lineTo(x + 18, stripeY);
    g.lineTo(x + 36, stripeY);
    g.lineTo(x + 18, stripeY + 18);
    g.closePath();
    g.fill();
  }
  g.restore();

  // A vignette, so the panel in front reads.
  const vig = g.createRadialGradient(
    vx,
    vy,
    Math.min(w, h) * 0.2,
    vx,
    vy,
    Math.max(w, h) * 0.75,
  );
  vig.addColorStop(0, 'rgba(2, 6, 23, 0)');
  vig.addColorStop(1, 'rgba(2, 6, 23, 0.7)');
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);
}
