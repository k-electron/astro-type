/**
 * PROTOTYPE (#199). The one transition runner. Every move between views is a
 * named transition; while any plays, the map's input is locked and keys are
 * dropped (never queued). Each transition records the frame times it played
 * at, under its name, for the frame meter and the debug API.
 */

export interface TransitionRecord {
  name: string;
  durationMs: number;
  frames: number;
  /** Frame interval: time between two frames, what the eye sees. */
  worstMs: number;
  /** When the worst frame came, in ms from the start. */
  worstAtMs: number;
  p95Ms: number;
  avgMs: number;
  /** Frame work: our update plus the render call, on the main thread. */
  worstWorkMs: number;
  p95WorkMs: number;
  /** The first frame intervals, for finding a first-frame hitch. */
  head: number[];
}

interface Running {
  name: string;
  start: number;
  ms: number;
  update: (t: number) => void;
  resolve: (done: boolean) => void;
  intervals: number[];
  works: number[];
  record: boolean;
  /** A sequence has no duration of its own: it ends when its function returns. */
  open: boolean;
  /** Does it hold the input lock? A free tween (a flyer still landing) does not. */
  locks: boolean;
}

function percentile(xs: number[], p: number): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

export class Transitions {
  private running: Running[] = [];
  private locks = 0;
  /** Moves the game already made whose transition hasn't started yet (see `reserve`). */
  private pending = 0;
  readonly records: TransitionRecord[] = [];
  private generation = 0;
  private now = performance.now();
  /** For the recorder's screenshots only: every tween takes this many times longer. */
  timeScale = 1;

  /** Is any transition playing? Input is dropped while it is. */
  get busy(): boolean {
    return this.pending > 0 || this.playing;
  }

  /** Is a transition playing now (not counting reserved ones)? */
  private get playing(): boolean {
    return this.locks > 0 || this.running.some((r) => !r.open && r.locks);
  }

  /**
   * Hold the lock from now until the returned release is called: the game
   * has moved (a Run's last key), and its transition starts on a later frame.
   * No key slips in between.
   */
  reserve(): () => void {
    this.pending++;
    let done = false;
    return () => {
      if (done) return;
      done = true;
      this.pending = Math.max(0, this.pending - 1);
    };
  }

  /** Resolves once nothing at all plays, free tweens (flyers) included, for a few frames. */
  whenQuiet(frames = 6): Promise<void> {
    return new Promise((resolve) => {
      let calm = 0;
      const check = () => {
        calm = this.running.length === 0 && this.pending === 0 ? calm + 1 : 0;
        if (calm >= frames) resolve();
        else requestAnimationFrame(check);
      };
      check();
    });
  }

  /** Resolves on the first frame no transition plays (reserved ones aside). */
  whenIdle(): Promise<void> {
    return new Promise((resolve) => {
      const check = () =>
        this.playing ? requestAnimationFrame(check) : resolve();
      check();
    });
  }

  /** The names playing now, outermost first. */
  get names(): string[] {
    return this.running.map((r) => r.name);
  }

  /**
   * Play `update(t)` from t = 0 to 1 over `ms`. Resolves true when it ends,
   * false if it was cancelled (a new scenario).
   */
  tween(
    name: string,
    ms: number,
    update: (t: number) => void,
    record = true,
    locks = true,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      update(0);
      this.running.push({
        name,
        start: this.now,
        ms: Math.max(1, ms) * this.timeScale,
        update,
        resolve,
        intervals: [],
        works: [],
        record,
        open: false,
        locks,
      });
    });
  }

  /**
   * A tween that does not hold the input lock: something still settling after
   * the place is live (a Star or Credit still flying into the HUD). The player
   * can act; it carries on, or a new scenario cancels it.
   */
  free(
    name: string,
    ms: number,
    update: (t: number) => void,
  ): Promise<boolean> {
    return this.tween(name, ms, update, true, false);
  }

  /** Wait without holding the lock. */
  wait(ms: number): Promise<boolean> {
    return this.tween('wait', ms, () => {}, false, false);
  }

  /** Wait, holding the lock. */
  hold(name: string, ms: number): Promise<boolean> {
    return this.tween(name, ms, () => {}, false);
  }

  /**
   * Run a chain of tweens as one named transition: the lock holds from start
   * to end, so no key slips in between its steps. Returns false if cancelled.
   */
  async sequence(
    name: string,
    fn: (alive: () => boolean) => Promise<unknown>,
  ): Promise<boolean> {
    const gen = this.generation;
    const alive = () => gen === this.generation;
    const seq: Running = {
      name,
      start: this.now,
      ms: 0,
      update: () => {},
      resolve: () => {},
      intervals: [],
      works: [],
      record: true,
      open: true,
      locks: true,
    };
    this.running.push(seq);
    this.locks++;
    try {
      await fn(alive);
    } finally {
      if (alive()) {
        this.locks--;
        this.running = this.running.filter((r) => r !== seq);
        this.finish(seq, this.now - seq.start);
      }
    }
    return alive();
  }

  /** Stop everything now (a new scenario): every pending tween resolves false. */
  cancelAll(): void {
    this.generation++;
    const was = this.running;
    this.running = [];
    this.locks = 0;
    this.pending = 0;
    for (const r of was) r.resolve(false);
  }

  /** Advance one frame. `intervalMs` and `workMs` are the last frame's times. */
  step(now: number, intervalMs: number, workMs: number): void {
    this.now = now;
    const done: Running[] = [];
    for (const r of [...this.running]) {
      r.intervals.push(intervalMs);
      r.works.push(workMs);
      if (r.open) continue;
      const t = Math.min(1, (now - r.start) / r.ms);
      r.update(t);
      if (t >= 1) done.push(r);
    }
    if (done.length) {
      this.running = this.running.filter((r) => !done.includes(r));
      for (const r of done) {
        this.finish(r, r.ms);
        r.resolve(true);
      }
    }
  }

  private finish(r: Running, durationMs: number): void {
    if (!r.record || r.intervals.length === 0) return;
    // The first sample is the frame before the transition started.
    const iv = r.intervals.slice(1);
    const wk = r.works.slice(1);
    if (iv.length === 0) return;
    this.records.push({
      name: r.name,
      durationMs: Math.round(durationMs),
      frames: iv.length,
      worstMs: round(Math.max(...iv)),
      worstAtMs: Math.round(
        iv.slice(0, iv.indexOf(Math.max(...iv)) + 1).reduce((a, b) => a + b, 0),
      ),
      p95Ms: round(percentile(iv, 0.95)),
      avgMs: round(iv.reduce((a, b) => a + b, 0) / iv.length),
      worstWorkMs: round(Math.max(...wk)),
      p95WorkMs: round(percentile(wk, 0.95)),
      head: iv.slice(0, 10).map(round),
    });
    if (this.records.length > 200) this.records.shift();
  }
}

function round(x: number): number {
  return Math.round(x * 100) / 100;
}

/** Frame times over the last ~2 s, for the meter. */
export class FrameMeter {
  private samples: { at: number; interval: number; work: number }[] = [];

  push(at: number, interval: number, work: number): void {
    this.samples.push({ at, interval, work });
    while (this.samples.length && this.samples[0].at < at - 2000)
      this.samples.shift();
  }

  stats(): {
    frames: number;
    currentMs: number;
    avgMs: number;
    p95Ms: number;
    worstMs: number;
    avgWorkMs: number;
    p95WorkMs: number;
    worstWorkMs: number;
  } {
    const iv = this.samples.map((s) => s.interval);
    const wk = this.samples.map((s) => s.work);
    const last = this.samples[this.samples.length - 1];
    return {
      frames: iv.length,
      currentMs: round(last?.interval ?? 0),
      avgMs: round(iv.reduce((a, b) => a + b, 0) / Math.max(1, iv.length)),
      p95Ms: round(percentile(iv, 0.95)),
      worstMs: round(iv.length ? Math.max(...iv) : 0),
      avgWorkMs: round(wk.reduce((a, b) => a + b, 0) / Math.max(1, wk.length)),
      p95WorkMs: round(percentile(wk, 0.95)),
      worstWorkMs: round(wk.length ? Math.max(...wk) : 0),
    };
  }
}
