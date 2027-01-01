import assert from "node:assert/strict";
import { test } from "node:test";
import { loops, render, renderClip, sounds, type LoopName, type SoundName } from "../web/src/audio/foley.ts";
import { RATE } from "../web/src/audio/synth.ts";

test("every take is audible, has headroom and starts and ends cleanly", () => {
  for (const name of Object.keys(sounds) as SoundName[]) {
    const { takes, db } = sounds[name];
    assert.ok(takes > 0 && Number.isFinite(db), name);
    for (let i = 0; i < takes; i++) {
      const data = render(name, i);
      let power = 0, peak = 0;
      for (const sample of data) {
        power += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
      }
      assert.ok(Math.sqrt(power / data.length) > .01, `${name} take ${i} is silent or invalid`);
      assert.ok(peak * 10 ** (db / 20) < .95, `${name} take ${i} clips`);
      if (!(name in loops)) {
        assert.equal(data[0], 0, name);
        assert.equal(data.at(-1), 0, name);
      }
    }
  }
});

test("the seam of a room loop is no bigger than a normal change between samples", () => {
  for (const name of Object.keys(loops) as LoopName[]) {
    const [channels] = renderClip(name).samples;
    assert.equal(channels.length, name === "buzz" ? 1 : 2);
    if (name !== "buzz") assert.notDeepEqual(channels[0], channels[1]);
    for (const data of channels) {
      assert.equal(data.length, loops[name] * RATE);
      let sum = 0;
      for (let i = 1; i < data.length; i++) sum += (data[i] - data[i - 1]) ** 2;
      const typical = Math.sqrt(sum / (data.length - 1));
      assert.ok(Math.abs(data[0] - data.at(-1)!) < 4 * typical, name);
    }
  }
});

test("the same syllable is repeatable, with distinct takes for a line of speech", () => {
  const first = render("say");
  assert.deepEqual(render("say"), first);
  assert.ok(sounds.say.takes > 1);
  for (let i = 1; i < sounds.say.takes; i++) assert.notDeepEqual(render("say", i), first);
});

test("impacts line up with the animation, including the fireball and the final flash", () => {
  const beats = { match: .26, lid: .27, lever: .31, fire: .48, leap: 2, end: 2.25 };
  for (const name of Object.keys(beats) as (keyof typeof beats)[]) {
    const data = render(name), width = Math.round(.025 * RATE);
    let energy = 0, peak = 0, at = 0;
    for (let i = 0; i < data.length; i++) {
      energy += data[i] ** 2 - (data[i - width] ?? 0) ** 2;
      if (energy > peak) { peak = energy; at = (i - width / 2) / RATE; }
    }
    assert.ok(Math.abs(at - beats[name]) < .09, `${name} peaked at ${at}s`);
  }
});
