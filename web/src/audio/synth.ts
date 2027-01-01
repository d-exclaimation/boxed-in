/* The sound is made at a fixed rate. Web Audio takes care of the device rate and playback speed. */
export const RATE = 44_100;
const TAU = 2 * Math.PI;
const next = (seed: number) => (Math.imul(1664525, seed) + 1013904223) | 0;
const samples = (seconds: number) => Math.round(seconds * RATE);

type Shape = {
  attack?: number;  // seconds to the crest
  decay?: number;   // exponential fall from there to the end, zero to hold
  release?: number; // soften the last part of the tail
  to?: number;      // final pitch or centre of the noise band
};

/* Each layer has its own start and envelope. The same seed makes the same take, even if the
   room asks for sounds in a different order. */
export class Synth {
  private seed: number;
  private mix = new Float32Array(0);
  private end = 0;
  private envelope = new Float32Array(0);

  constructor(seed: number) { this.seed = seed; }
  random(lo = 0, hi = 1) {
    this.seed = next(this.seed);
    return lo + (hi - lo) * (this.seed >>> 0) / 4294967296;
  }

  // Reuse the envelope for the next layer. There can be over a thousand in a single pour.
  private prepare(at: number, seconds: number, gain: number,
    { attack = .0007, decay = 6, release = Math.min(.012, seconds * .2) }: Shape = {}) {
    const offset = samples(at), n = samples(seconds), rise = Math.max(1, samples(attack)), fall = Math.max(1, samples(release));
    this.end = Math.max(this.end, offset + n);
    if (this.mix.length < this.end) {
      const more = new Float32Array(Math.max(this.mix.length * 2, this.end));
      more.set(this.mix);
      this.mix = more;
    }
    if (this.envelope.length < n) this.envelope = new Float32Array(n);
    const loss = Math.exp(-decay / Math.max(1, n - rise));
    let level = gain;
    for (let i = 0; i < n; i++) {
      const edge = Math.min(1, i / rise, (n - 1 - i) / fall);
      this.envelope[i] = level * edge;
      if (i >= rise) level *= loss;
    }
    return { mix: this.mix, envelope: this.envelope, offset, n };
  }

  layer(at: number, seconds: number, gain: number, wave: (t: number) => number, shape: Shape = {}) {
    const { mix, envelope, offset, n } = this.prepare(at, seconds, gain, shape);
    for (let i = 0; i < n; i++) mix[offset + i] += wave(i / RATE) * envelope[i];
  }

  tone(at: number, seconds: number, hz: number, gain: number, shape: Shape = {}) {
    let phase = 0, step = TAU * hz / RATE;
    const glide = ((shape.to ?? hz) / hz) ** (1 / samples(seconds));
    const { mix, envelope, offset, n } = this.prepare(at, seconds, gain, shape);
    for (let i = 0; i < n; i++) {
      phase += step;
      step *= glide;
      mix[offset + i] += Math.sin(phase) * envelope[i];
    }
  }

  /* A two-pole state variable filter. Sweep its centre in small blocks and compensate for the
     bandwidth so a rumble and a hiss at the same gain have comparable energy. */
  noise(at: number, seconds: number, hz: number, gain: number, shape: Shape & { q?: number; low?: boolean } = {}) {
    const k = 1 / (shape.q ?? .8), glide = ((shape.to ?? hz) / hz) ** (32 / samples(seconds));
    let seed = this.seed | 0, band = 0, low = 0, g = 0, a = 0, trim = 0;
    const { mix, envelope, offset, n } = this.prepare(at, seconds, gain, shape), lowPass = shape.low;
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0) {
        g = Math.tan(Math.PI * hz / RATE);
        a = 1 / (1 + g * (g + k));
        trim = Math.sqrt(2 * k / g);
        hz *= glide;
      }
      seed = next(seed);
      const white = (seed >>> 0) / 2147483648 - 1;
      const b = (band + g * (white - low)) * a;
      const l = low + g * b;
      band = 2 * b - band;
      low = 2 * l - low;
      mix[offset + i] += (lowPass ? l : b) * trim * envelope[i];
    }
    this.seed = seed;
  }

  /* Fold the extra second of a continuous sound into the end, so the seam joins adjacent
     samples. For one-shots every layer already starts and ends at zero. */
  finish(loopSeconds = 0) {
    const mix = this.mix.subarray(0, this.end);
    const data = loopSeconds ? mix.slice(RATE, RATE + samples(loopSeconds)) : mix;
    if (loopSeconds) {
      for (let i = 0; i < RATE; i++) {
        const j = data.length - RATE + i, share = (1 - Math.cos(Math.PI * i / (RATE - 1))) / 2;
        data[j] += (mix[i] - data[j]) * share;
      }
    }

    // Match the loudest 60 ms, counting less of the sub-bass. Keep room for overlapping hits.
    const window = samples(.06), energy = new Float32Array(window);
    let bass = 0, total = 0, loudest = 0;
    for (let i = 0; i < data.length; i++) {
      bass += .012 * (data[i] - bass);
      const power = (data[i] - bass) ** 2;
      total += power - energy[i % window];
      energy[i % window] = power;
      loudest = Math.max(loudest, total);
    }
    const gain = .18 / Math.sqrt(loudest / window);
    for (let i = 0; i < data.length; i++) data[i] = .89 * Math.tanh(data[i] * gain);
    return data;
  }
}
