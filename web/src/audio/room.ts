import { Synth } from "./synth.ts";

/* One stereo impulse response shared by everything in the room. The sides have different
   paths back from the walls. The diffuse tail loses treble faster than the first echoes. */
export function reflections(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate, impulse = ctx.createBuffer(2, Math.round(rate * 1.61), rate);
  const s = new Synth(731);
  for (const side of [0, 1]) {
    const channel = impulse.getChannelData(side);
    let low = 0, bass = 0, energy = 0;
    for (let i = Math.round(rate * .017); i < channel.length; i++) {
      const t = i / rate;
      low += (.52 / (1 + 2 * t)) * (s.random(-1, 1) - low);
      bass += .014 * (low - bass);
      channel[i] = (low - bass) * Math.exp(-4.6 * t);
      energy += channel[i] ** 2;
    }
    const gain = .42 / Math.sqrt(energy);
    for (let i = 0; i < channel.length; i++) channel[i] *= gain;
    for (const [left, right, level] of [[8, 13, .17], [17, 11, -.14], [24, 32, .12], [38, 29, .083], [49, 55, -.06]]) {
      channel[Math.round((side ? right : left) * rate / 1000)] += level;
    }
  }
  return new ConvolverNode(ctx, { buffer: impulse, disableNormalization: true });
}
