/**
 * PROTOTYPE (#199), part 2. The one shared set of transition sounds, the same
 * for every player and every Sound Pack, synthesized with WebAudio (no files):
 * a whoosh for a flight, a soft click for a panel, and a tiny tick as a Star
 * or a Credit lands. The jump drive gets its own: a charge climbing, and a
 * boom as the ship bursts out of hyperspace. The HUD's sound button mutes them.
 *
 * The AudioContext is made at load and starts on the first key or click
 * (browsers allow sound only after one).
 */
class TransitionSounds {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private out: GainNode | null = null;
  muted = false;
  /** Every sound played, for the recorder: name and time. */
  readonly log: { name: string; at: number }[] = [];

  constructor() {
    // Made at load, suspended: opening the audio device took ~90 ms on the
    // main thread, a hitch in whichever flight the first key started.
    // The first key or click only resumes it, which is cheap.
    this.ensure();
    const unlock = () => {
      this.ensure();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
    };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const ctx = new AudioContext();
      const len = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      // Pink-ish noise: white noise through a cheap one-pole filter.
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = 0.97 * last + 0.03 * (Math.random() * 2 - 1);
        d[i] = last * 6;
      }
      const out = ctx.createGain();
      out.gain.value = 0.55;
      const comp = ctx.createDynamicsCompressor();
      out.connect(comp).connect(ctx.destination);
      this.ctx = ctx;
      this.noise = buf;
      this.out = out;
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private ready(name: string): AudioContext | null {
    this.log.push({ name, at: Math.round(performance.now()) });
    if (this.log.length > 200) this.log.shift();
    if (this.muted) return null;
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running' || !this.out) return null;
    return ctx;
  }

  /**
   * A flight: filtered noise whose band sweeps up (`in`, flying forward) or
   * down (`out`, pulling back), with a low hum under it. `ms` is the flight's
   * length; `pitch` shifts the band (lower for a turn, a fall).
   */
  whoosh(ms: number, dir: 'in' | 'out' = 'in', pitch = 1): void {
    const ctx = this.ready(`whoosh-${dir}`);
    if (!ctx || !this.noise || !this.out) return;
    const t = ctx.currentTime + 0.01;
    const dur = ms / 1000;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 1.1;
    const lo = 260 * pitch;
    const hi = 2600 * pitch;
    band.frequency.setValueAtTime(dir === 'in' ? lo : hi, t);
    band.frequency.exponentialRampToValueAtTime(
      dir === 'in' ? hi : lo,
      t + dur * 0.85,
    );
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.42, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(band).connect(g).connect(this.out);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
    // The hum: a sine gliding down an octave.
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(dir === 'in' ? 70 : 110, t);
    osc.frequency.exponentialRampToValueAtTime(
      dir === 'in' ? 120 : 55,
      t + dur,
    );
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.12, t + dur * 0.5);
    og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(og).connect(this.out);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /**
   * The jump drive charging: a low tone and a noise band both climbing, and
   * a fast tremolo tightening, for `ms`.
   */
  charge(ms: number): void {
    const ctx = this.ready('charge');
    if (!ctx || !this.noise || !this.out) return;
    const t = ctx.currentTime + 0.01;
    const dur = ms / 1000;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.exponentialRampToValueAtTime(2400, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + dur * 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
    // The tremolo: a gain wobbling faster and faster.
    const trem = ctx.createGain();
    trem.gain.value = 0.6;
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(6, t);
    lfo.frequency.exponentialRampToValueAtTime(28, t + dur);
    const depth = ctx.createGain();
    depth.gain.value = 0.4;
    lfo.connect(depth).connect(trem.gain);
    osc.connect(lp).connect(trem).connect(g).connect(this.out);
    osc.start(t);
    osc.stop(t + dur + 0.15);
    lfo.start(t);
    lfo.stop(t + dur + 0.15);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 3;
    band.frequency.setValueAtTime(400, t);
    band.frequency.exponentialRampToValueAtTime(3200, t + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.25, t + dur);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    src.connect(band).connect(ng).connect(this.out);
    src.start(t, Math.random());
    src.stop(t + dur + 0.15);
  }

  /** Bursting out of hyperspace: a deep boom, a sub drop under a burst of noise. */
  boom(): void {
    const ctx = this.ready('boom');
    if (!ctx || !this.noise || !this.out) return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.75, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    osc.connect(g).connect(this.out);
    osc.start(t);
    osc.stop(t + 1.35);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5000, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.8);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    src.connect(lp).connect(ng).connect(this.out);
    src.start(t, Math.random());
    src.stop(t + 1);
  }

  /** A panel: a soft, short two-tone click. `up` for opening, down for closing. */
  click(up = true): void {
    const ctx = this.ready(`click-${up ? 'open' : 'close'}`);
    if (!ctx || !this.out) return;
    const t = ctx.currentTime + 0.005;
    const tones = up ? [1180, 1580] : [1380, 980];
    for (const [i, f] of tones.entries()) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const at = t + i * 0.045;
      osc.frequency.setValueAtTime(f, at);
      osc.frequency.exponentialRampToValueAtTime(f * 0.82, at + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.16, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
      osc.connect(g).connect(this.out);
      osc.start(at);
      osc.stop(at + 0.1);
    }
  }

  /** A Star or a Credit landing: one bright tick, rising with `step`. */
  tick(step = 0): void {
    const ctx = this.ready('tick');
    if (!ctx || !this.out) return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1320 * 2 ** (step / 6), t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g).connect(this.out);
    osc.start(t);
    osc.stop(t + 0.2);
  }
}

export const sounds = new TransitionSounds();
