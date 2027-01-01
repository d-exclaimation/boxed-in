import type { Synth } from "./synth.ts";

/* The initial contact and the parts left vibrating afterwards. Wood dies quickly, steel
   carries a few unevenly spaced overtones, glass keeps ringing as it bounces. */
export function wood(s: Synth, at: number, hz: number, gain: number) {
  s.noise(at, .038, hz * 4.5, gain * .78, { to: hz * 2 });
  s.noise(at, .12, hz * 1.3, gain * .8, { q: 2 });
  s.tone(at, .17, hz, gain * .65, { to: hz * .96 });
  s.tone(at, .091, hz * 2.67, gain * .26);
  s.tone(at, .052, hz * 4.4, gain * .11);
}

export function steel(s: Synth, at: number, hz: number, gain: number, ring = .15) {
  s.noise(at, .024, 4700, gain, { to: 2500, attack: .0002 });
  s.noise(at + .001, .066, hz, gain * .97, { q: 1.6 });
  s.tone(at, ring, hz, gain * .32);
  s.tone(at, ring * .86, hz * 1.49, gain * .24);
  s.tone(at, ring * .62, hz * 2.81, gain * .2);
  s.tone(at, ring * .41, hz * 4.15, gain * .13);
}

export function chink(s: Synth, at: number, hz: number, gain: number, ring: number) {
  s.noise(at, .022, 7400, gain * .53);
  s.tone(at, ring, hz, gain, { decay: 5 });
  s.tone(at, ring * .7, hz * 1.006, gain * .36);
  s.tone(at, ring * .48, hz * 2.36, gain * .38);
}

export function chain(s: Synth, at: number, seconds: number, gain: number) {
  for (let t = 0; t < seconds; t += s.random(.017, .041)) {
    const pitch = s.random(1220, 2810), loud = gain * s.random(.25, 1) * (1 - t / seconds);
    steel(s, at + t, pitch, loud, .19);
    steel(s, at + t + .009, pitch * .72, loud * .54, .11);
  }
}

export function thump(s: Synth, at: number, hz: number, gain: number, length: number) {
  s.noise(at, length * .55, hz * 3, gain, { to: hz, low: true });
  s.noise(at + .008, length, hz, gain * .68, { q: 1.4, low: true, attack: .018 });
  s.tone(at, length * .39, hz * 1.7, gain * .58, { to: hz * .61, attack: .003 });
  s.tone(at + .012, length * .73, hz, gain * .4, { to: hz * .67, attack: .012 });
}

/* Friction is lots of small catches rather than one smooth hiss. */
export function scrape(s: Synth, at: number, seconds: number, hz: number, gain: number) {
  s.noise(at, seconds, hz, gain * .6, { to: hz * .47, attack: seconds * .42, decay: 3 });
  for (let t = 0; t < seconds; t += s.random(.004, .021)) {
    const weight = Math.sin(Math.PI * t / seconds);
    s.noise(at + t, s.random(.013, .054), s.random(.52, 1.78) * hz, s.random(.2, .8) * gain * weight, { q: 2 });
  }
}

export function page(s: Synth, at: number, seconds: number, gain: number) {
  // The edge catches under a thumb, the sheet buckles, then the far corner slaps down.
  const bend = s.random(.13, .26), pitch = s.random(580, 890);
  s.noise(at, seconds * .79, 3410, gain * .52, { to: 1880, attack: seconds * .16, decay: 2.7 });
  s.noise(at + seconds * bend, seconds * .67, pitch, gain * .79, { to: pitch * 1.86, attack: seconds * .16, q: 1.9, decay: 3.1 });
  for (let i = 0; i < 29; i++) {
    const t = s.random() ** 1.7;
    s.noise(at + seconds * t, s.random(.009, .052), s.random(1320, 6510), gain * s.random(.09, .58), { q: 1.6 });
  }
  s.noise(at + seconds * .69, seconds * .33, pitch * 1.73, gain * .44, { low: true, attack: .009 });
  s.noise(at + seconds * .75, seconds * .29, pitch * .72, gain * .39, { q: 1.7, attack: .007 });
}

export function sparks(s: Synth, at: number, seconds: number, count: number, gain: number) {
  for (let i = 0; i < count; i++) {
    const t = s.random(), loud = gain * s.random(.18, 1) * (1 - t * .8);
    s.noise(at + t * seconds, s.random(.004, .035), s.random(850, 7300), loud, { attack: .0001 });
  }
}

/* A live arc follows the mains cycle. The thin whine and the hiss break up together as
   the gap changes. A short arc is also the starter trying to light the lamp. */
export function arc(s: Synth, at: number, seconds: number, gain: number) {
  const sustain = { attack: .003, decay: .6, release: Math.min(.1, seconds * .25) };
  s.layer(at, seconds, gain, (t) => {
    const phase = 2 * Math.PI * 100 * t;
    const gap = Math.sin(37 * t) + .73 * Math.sin(103 * t) + .41 * Math.sin(179 * t);
    const hum = Math.tanh(4.6 * Math.sin(phase + .18 * gap));
    const spit = Math.sin(phase * 8 + 4.1 * Math.sin(phase * 3) + 1.7 * gap);
    return (.48 * hum + .17 * spit + .23 * s.random(-1, 1)) * (gap < -1 ? .11 : 1);
  }, sustain);
  s.noise(at, seconds, 3620, gain * .33, { ...sustain, to: 1630, q: 1.6 });
  sparks(s, at, seconds, Math.ceil(seconds * 127), gain * .94);
}

/* A trapped bubble rings higher as it shrinks. Group the small ones around broad moving
   bands of noise so a stream still has a surface, even at low volume. */
export function bubbles(s: Synth, at: number, seconds: number, count: number, hz: number, gain: number) {
  for (let i = 0; i < count; i++) {
    const t = s.random(), f = hz * 2 ** s.random(-1.4, 1.6), loud = gain * s.random(.13, 1) * Math.sin(t * Math.PI);
    const length = Math.min(.15, 33 / f);
    s.tone(at + t * seconds, length, f, loud, { to: f * s.random(1.16, 1.83), attack: length * .1 });
    s.noise(at + t * seconds, length * 1.4, f * 1.3, loud * .73, { q: 2.8 });
  }
}

export function rush(s: Synth, at: number, seconds: number, hz: number, gain: number) {
  const swell = { attack: seconds * .32, decay: 2.3, release: seconds * .41 };
  s.noise(at, seconds, hz, gain, { ...swell, to: hz * .54, low: true });
  s.noise(at, seconds, hz * 2.3, gain * .55, { ...swell, to: hz * 4.3 });
  for (let t = 0; t < seconds * .82; t += s.random(.035, .12)) {
    s.noise(at + t, s.random(.11, .32), hz * s.random(.35, 5), gain * s.random(.15, .61) * Math.sin(t * Math.PI / seconds), { attack: .055, q: 1.5 });
  }
}

/* A distant footfall has a heel, sole and a little grit. */
export function steps(s: Synth, levels: number[]) {
  levels.forEach((gain, i) => {
    const at = i * .94 + (i % 2) * .057, pitch = i % 2 ? 97 : 85;
    thump(s, at, pitch, gain, .71);
    s.noise(at + .084, .26, pitch * 3, gain * .68, { low: true });
    s.noise(at + .102, .24, pitch * 6, gain * .25, { attack: .033, low: true });
  });
}
