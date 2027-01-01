import type { LoopName, SoundName, renderClip } from "./audio/foley.ts";
import { reflections } from "./audio/room.ts";
import { RATE } from "./audio/synth.ts";

export type { SoundName };
type Options = { who?: string; at?: number; loud?: number; rate?: number };
type Clip = { buffers: AudioBuffer[]; gain: number; room: number; take: number };
const clips = new Map<SoundName, Clip>(), waiting = new Map<SoundName, Options[]>();
const wanted = new Map<SoundName, number>(), going = new Map<SoundName, GainNode>();
const talking = new Map<string, Map<AudioBufferSourceNode, GainNode>>();
const last = new Map<string, number>(), AGAIN_MS = 55;
let ctx: AudioContext | null = null, out: AudioNode, room: ConvolverNode;

/* Where each person's voice and hands come from, left to right, once they're sat down. */
export const pans = new Map<string, number>();

const worker = new Worker(new URL("./audio/render.ts", import.meta.url), { type: "module" });
worker.onmessage = ({ data: { name, db, room, samples } }: MessageEvent<ReturnType<typeof renderClip>>) => {
  const buffers = samples.map((channels) => {
    const buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: RATE });
    channels.forEach((data, i) => buffer.copyToChannel(data, i));
    return buffer;
  });
  clips.set(name, { buffers, gain: 10 ** (db / 20), room, take: -1 });
  if (wanted.has(name)) startLoop(name);
  for (const options of waiting.get(name) ?? []) play(name, options);
  waiting.delete(name);
};

/* A page can't make a sound until you've clicked on it. */
function wake() {
  if (!ctx) {
    ctx = new AudioContext();
    const limit = new DynamicsCompressorNode(ctx, { threshold: -5, knee: 4, ratio: 14, attack: .002, release: .18 });
    limit.connect(ctx.destination);
    out = limit;
    room = reflections(ctx);
    room.connect(out);
    wanted.forEach((_, name) => startLoop(name));
  }
  if (ctx.state === "suspended") void ctx.resume();
}
for (const kind of ["pointerdown", "keydown"]) addEventListener(kind, wake, { capture: true });
document.addEventListener("visibilitychange", () => void (document.hidden ? ctx?.suspend() : ctx?.resume()));

export function play(name: SoundName, { who, at = performance.now(), loud = 1, rate = 1 }: Options = {}) {
  if (!ctx || document.hidden) return;
  const clip = clips.get(name);
  if (!clip) {
    const pending = waiting.get(name) ?? [];
    pending.push({ who, at, loud, rate });
    waiting.set(name, pending);
    return;
  }
  const key = `${name} ${who}`, when = Math.max(at, (last.get(key) ?? -Infinity) + AGAIN_MS);
  if (when > at + AGAIN_MS * 5) return;
  last.set(key, when);
  // Avoid repeating a syllable or keypress. Long effects get less pitch variation
  // to keep their impacts in time with the animation.
  const count = clip.buffers.length;
  clip.take = (clip.take + 1 + Math.floor(Math.random() * (count - 1))) % count;
  const buffer = clip.buffers[clip.take], drift = buffer.duration < 1 ? .03 : .004;
  const playbackRate = rate * (1 + (2 * Math.random() - 1) * drift);
  const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate });
  const gain = new GainNode(ctx, { gain: clip.gain * loud });
  const pan = new StereoPannerNode(ctx, { pan: who ? pans.get(who) ?? 0 : 0 });
  source.connect(gain).connect(pan).connect(out);
  if (clip.room) gain.connect(new GainNode(ctx, { gain: clip.room })).connect(room);
  source.start(ctx.currentTime + Math.max(0, when - performance.now()) / 1000);
  if (name !== "say" || !who) return;
  const theirs = talking.get(who) ?? new Map();
  talking.set(who, theirs.set(source, gain));
  source.onended = () => theirs.delete(source);
}

/* Keep the voice tied to the seat, with a little stress at the start of a word and
   space to breathe between phrases. The bubble still sets the time available. */
export function chatter(who: string, text: string, ms: number) {
  const voice = .82 + (who.charCodeAt(0) * 7 + (who.charCodeAt(1) || 0) * 3) % 40 / 90;
  const start = performance.now(), duration = Math.min(ms * .7, text.length * 46);
  for (let t = 0; t < duration;) {
    const i = Math.floor(t / duration * text.length);
    const accent = !i || text[i - 1] === " ", question = text.endsWith("?") && t > duration - 320;
    const rate = voice + .045 * Math.sin(t * .009) + (question ? .1 : 0) + (accent ? .045 : 0);
    play("say", { who, at: start + t, rate, loud: accent ? 1 : .74 + .16 * Math.sin(t * .031) });
    const next = t + 91 + Math.random() * 24;
    t = next + (/[.,!?…]/.test(text.slice(i, Math.floor(next / duration * text.length))) ? 124 : 0);
  }
}

/* Stop scheduled syllables too. Give the current one a few milliseconds to avoid a click. */
export function hush(who: string) {
  const now = ctx?.currentTime ?? 0;
  talking.get(who)?.forEach((gain, source) => {
    gain.gain.setTargetAtTime(0, now, .002);
    source.stop(now + .012);
  });
  talking.delete(who);
  const pending = waiting.get("say");
  if (pending) waiting.set("say", pending.filter((one) => one.who !== who));
  last.delete(`say ${who}`);
}

/* Remember the lamp and water levels even before the first gesture or the end of synthesis. */
export function loop(name: LoopName) {
  if (!wanted.has(name)) wanted.set(name, name === "water" ? 0 : 1);
  startLoop(name);
}
function startLoop(name: SoundName) {
  const clip = clips.get(name);
  if (!ctx || !clip || going.has(name)) return;
  const source = new AudioBufferSourceNode(ctx, { buffer: clip.buffers[0], loop: true });
  const gain = new GainNode(ctx, { gain: 0 });
  gain.gain.setTargetAtTime(clip.gain * wanted.get(name)!, ctx.currentTime, .4);
  source.connect(gain).connect(out);
  source.start();
  going.set(name, gain);
}
export function level(name: LoopName, share: number) {
  if (wanted.get(name) === share) return;
  wanted.set(name, share);
  const gain = going.get(name);
  if (gain && ctx) gain.gain.setTargetAtTime(clips.get(name)!.gain * share, ctx.currentTime, .03);
}
