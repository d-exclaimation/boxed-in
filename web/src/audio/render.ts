import { renderClip, sounds, type SoundName } from "./foley.ts";

/* Make the small, frequent cues first. Hand over each buffer as soon as it's ready, then
   retire the worker. The room doesn't have to wait for the flood to finish rendering. */
const names = Object.keys(sounds) as SoundName[];
const flood = new Set<SoundName>(["water", "drown", "rise", "drain", "pour"]);
names.sort((a, b) => Number(flood.has(a)) - Number(flood.has(b)));
for (const name of names) {
  const clip = renderClip(name);
  postMessage(clip, { transfer: clip.samples.flat().map((channel) => channel.buffer) });
}
self.close();
