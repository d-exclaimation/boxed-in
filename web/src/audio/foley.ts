import { RATE, Synth } from "./synth.ts";
import { arc, bubbles, chain, chink, page, rush, scrape, sparks, steel, steps, thump, wood } from "./materials.ts";

const tau = 2 * Math.PI;
const cue = (db: number, room: number, make: (s: Synth, take: number) => void, takes = 1) => ({ db, room, make, takes });

/* Anything that lasts for the whole round. Leave a second for the crossfade. */
export const loops = { buzz: 7, drone: 17, water: 13 };
export type LoopName = keyof typeof loops;
const steady = { attack: .05, decay: 0, release: .05 };

export const sounds = {
  // Fingers, clockwork and voices are the sounds we hear the most.
  tap: cue(-14, .025, (s) => {
    wood(s, 0, 835, .8);
    s.noise(.009, .031, 1740, .8, { q: 2.8 });
  }),
  key: cue(-13, .075, (s) => {
    s.noise(0, .047, 2340, .7, { to: 1390, q: 1.4 });
    wood(s, .004, 472, .72);
    steel(s, .057, 1730, .27, .045);
  }, 3),
  tick: cue(-18, .14, (s) => {
    s.noise(0, .022, 4200, .63);
    s.tone(0, .084, 2840, .38);
    s.tone(.003, .071, 1473, .56);
    steel(s, .023, 1730, .4, .038);
  }),
  say: cue(-15, .035, (s, take) => {
    // Small, rounded syllables. Vary the vowel and inflection under each speaker's pitch.
    const pitch = [234, 216, 247, 221, 239, 225][take];
    const vowel = [2, 3, 2, 4, 3, 2][take], bend = [18, -25, -12, 24, -14, 8][take];
    let phase = 0;
    s.layer(0, .084, 1, (t) => {
      const u = t / .084;
      phase += tau * (pitch + bend * u + 16 * Math.sin(u * Math.PI)) / RATE;
      return Math.sin(phase) + .22 * Math.sin(phase * 2) + .22 * Math.sin(phase * vowel) + .045 * Math.sin(phase * 5);
    }, { attack: .012, decay: .85, release: .034 });
    s.noise(0, .042, 1430, .107, { attack: .006 });
  }, 6),

  buzz: cue(-35, 0, (s) => {
    const length = loops.buzz + 1;
    s.layer(0, length, 1, (t) => {
      const phase = tau * 100 * t + .09 * Math.sin(tau * t / 7);
      const flutter = .92 + .05 * Math.sin(tau * t * 13) + .03 * Math.sin(tau * t * 38);
      return flutter * (Math.sin(phase) + .35 * Math.sin(2 * phase) + .15 * Math.sin(3 * phase) + .051 * Math.sin(9 * phase));
    }, steady);
    s.noise(0, length, 1420, .08, steady);
  }),
  drone: cue(-32, 0, (s) => {
    const length = loops.drone + 1;
    s.noise(0, length, 76, .77, { ...steady, low: true, q: 1.2 });
    s.noise(0, length, 262, .32, { ...steady, q: 1.7 });
    s.noise(0, length, 690, .09, { ...steady, q: 2 });
    s.layer(0, length, .48, (t) => {
      const turn = tau * t / loops.drone;
      return Math.sin(63 * tau * t + Math.sin(turn)) + .64 * Math.sin(126 * tau * t + 1.7 * Math.sin(turn * 3));
    }, steady);
  }),
  water: cue(-24, 0, (s) => {
    const length = loops.water + 1;
    s.noise(0, length, 286, .73, { ...steady, low: true });
    s.noise(0, length, 1170, .26, steady);
    for (let i = 0; i < length; i++) {
      rush(s, i, 1.72, s.random(172, 390), s.random(.4, .82));
      bubbles(s, i, 1.55, 105, 691, .36);
    }
  }),

  // The revolver. The hammer catching should be easy to tell from an empty chamber.
  cock: cue(-8, .17, (s) => {
    steel(s, 0, 1320, .58);
    scrape(s, .02, .133, 3860, .45);
    steel(s, .091, 1680, .57, .078);
    steel(s, .151, 758, 1.2, .24);
    steel(s, .169, 2200, .46);
  }),
  click: cue(-5, .23, (s) => {
    steel(s, 0, 1110, .8, .08);
    steel(s, .013, 2088, 1.16, .18);
    s.noise(.015, .095, 742, 1.3, { q: 1.8 });
    s.tone(.014, .21, 3270, .16);
  }),
  shot: cue(0, .6, (s) => {
    // Muzzle crack, pressure wave, then the slap coming off the far wall.
    s.noise(0, .086, 8150, 3.2, { to: 2380, low: true, attack: .00008, decay: 3 });
    s.noise(.002, .282, 2380, 2.21, { to: 270, low: true, decay: 3.8 });
    thump(s, .005, 127, 2.18, .74);
    s.noise(.036, .58, 970, 1.47, { to: 190, low: true, attack: .009 });
    s.noise(.078, .29, 3710, 1.13, { to: 610, low: true });
    s.noise(.141, .37, 1670, .92, { to: 430, low: true });
    s.noise(.127, 1.19, 243, 1.2, { low: true, to: 96, attack: .024 });
  }),
  aim: cue(-12, .1, (s) => {
    scrape(s, 0, .32, 1460, .71);
    steel(s, .044, 1070, .48, .074);
    steel(s, .229, 1490, .64);
  }),
  grab: cue(-9, .13, (s) => {
    scrape(s, 0, .377, 1110, .76);
    s.noise(.02, .36, 420, .73, { to: 680, attack: .16 });
    steel(s, .297, 856, .82, .093);
    chain(s, .32, .14, .36);
  }, 2),
  drop: cue(-8, .2, (s) => {
    wood(s, 0, 244, 1.25);
    steel(s, .002, 705, .96, .29);
    steel(s, .042, 1220, .48);
    wood(s, .093, 345, .51);
    steel(s, .156, 920, .39, .22);
    steel(s, .193, 1150, .16);
  }),
  spin: cue(-8, .14, (s) => {
    s.noise(0, 1.48, 2650, .29, { to: 560, attack: .078, decay: 2, q: 2.7 });
    for (let i = 0; i < 27; i++) {
      const t = i / 27;
      steel(s, .02 + .63 * t + .8 * t ** 3, s.random(2230, 2610) - t * 630, .33 + (i % 6 === 0 ? .31 : 0), .049);
    }
    steel(s, 1.433, 922, 1, .235);
    steel(s, 1.453, 1580, .49);
  }),
  sink: cue(-13, .27, (s) => {
    steel(s, 0, 475, .86);
    for (const [at, hz, to] of [[.03, 438, 184], [1.29, 162, 401]]) {
      s.noise(at, .67, hz, .8, { to, q: 5, attack: .1, decay: 1.3, release: .11 });
      s.tone(at, .68, hz * .42, .55, { to: to * .42, attack: .08, decay: .9, release: .09 });
    }
    thump(s, 1.85, 106, .91, .38);
  }),
  hit: cue(-3, .13, (s) => {
    thump(s, 0, 112, 1.6, .44);
    s.noise(.007, .154, 1500, .91, { low: true, to: 340 });
    s.noise(.028, .21, 320, .86, { q: 1.5 });
  }),
  fall: cue(-4, .27, (s) => {
    s.noise(0, .42, 760, .6, { to: 193, attack: .074 });
    thump(s, .082, 87, 1.5, .7);
    wood(s, .118, 202, .82);
    chain(s, .152, .46, .51);
  }),
  unlock: cue(-6, .23, (s) => {
    steel(s, 0, 1635, .72);
    steel(s, .071, 2180, .43);
    scrape(s, .14, .202, 2100, .51);
    steel(s, .294, 565, 1.08, .34);
    thump(s, .31, 154, .71, .35);
    chain(s, .39, .78, .71);
    steel(s, .843, 881, .51, .3);
  }),

  // At the table.
  paper: cue(-10, .05, (s) => {
    page(s, 0, .28, .93);
    page(s, .183, .19, .57);
    page(s, .364, .22, .73);
  }, 3),
  reach: cue(-19, .05, (s) => {
    scrape(s, 0, .41, 1280, .66);
    s.noise(.045, .47, 430, .87, { to: 1130, attack: .14 });
    s.noise(.252, .26, 1760, .45, { to: 400, attack: .05 });
  }, 3),
  slam: cue(-7, .24, (s) => {
    wood(s, .002, 229, 1.4);
    s.noise(0, .087, 1420, .83, { low: true });
    thump(s, .009, 132, .94, .45);
    steel(s, .07, 623, .19);
  }, 2),
  poke: cue(-13, .055, (s) => {
    s.noise(0, .091, 1100, .74, { to: 350, low: true });
    s.tone(.002, .1, 337, .68, { to: 137 });
    s.noise(.012, .092, 285, .46);
  }, 2),
  rip: cue(-8, .08, (s) => {
    scrape(s, 0, .52, 2900, .82);
    for (let i = 0; i < 39; i++) {
      const t = i / 39;
      s.noise(.016 + t * .395 + s.random(0, .005), .043, 1120 + t * 3400, s.random(.3, 1.18), { to: 1320, q: 1.7 });
    }
    page(s, .393, .193, .61);
  }),
  wrong: cue(-9, .21, (s) => {
    steel(s, 0, 770, .4);
    for (const [at, hz] of [[0, 163], [.364, 134]]) {
      s.layer(at, .32, .68, (t) => Math.tanh(3 * Math.sin(t * tau * hz)) * (.83 + .17 * Math.sin(t * tau * 32)), { attack: .016, decay: .45, release: .06 });
      s.tone(at, .32, hz * 2.02, .19, { attack: .008, decay: 1, release: .064 });
    }
  }),
  right: cue(-10, .17, (s) => {
    s.tone(0, .227, 740, .41, { attack: .009, decay: 3 });
    s.tone(.095, .4, 1110, .36, { attack: .007, decay: 4 });
    steel(s, .376, 1240, .53);
    steel(s, .472, 612, .91, .29);
    thump(s, .485, 178, .67, .35);
  }),
  lever: cue(-5, .29, (s) => {
    steel(s, 0, 680, .65, .22);
    s.noise(.028, .36, 320, .68, { to: 620, q: 5, attack: .124, decay: 1.9 });
    scrape(s, .043, .317, 1370, .49);
    steel(s, .312, 447, 1.23, .41);
    thump(s, .315, 94, 1.36, .68);
    steel(s, .352, 802, .65, .31);
    steel(s, .433, 528, .4);
  }),
  match: cue(-10, .1, (s) => {
    wood(s, 0, 812, .58);
    scrape(s, .012, .247, 5180, 1.2);
    s.noise(.248, .64, 3180, .91, { to: 690, attack: .022, decay: 4 });
    s.noise(.26, 1.47, 1380, .61, { to: 332, attack: .065, low: true });
    sparks(s, .255, 1.04, 49, .44);
  }),
  lid: cue(-8, .18, (s) => {
    steel(s, 0, 772, .77, .22);
    scrape(s, .016, .24, 2210, .6);
    steel(s, .271, 432, .97, .4);
    wood(s, .278, 345, .92);
    steel(s, .329, 1120, .45);
    steel(s, .413, 946, .24);
  }),

  // Through a wall. Little top end gets through, but the echoes do.
  door: cue(-5, .78, (s) => {
    s.noise(0, .31, 391, .54, { low: true });
    s.noise(.083, .61, 244, .37, { to: 176, q: 6, attack: .165, decay: 1.7 });
    thump(s, .57, 73, 1.81, 1.55);
    s.noise(.577, .87, 560, .83, { low: true, to: 160 });
    thump(s, .693, 114, .58, .57);
    s.tone(.609, 1.8, 126, .25, { attack: .046 });
  }),
  steps: cue(-9, .53, (s) => steps(s, [.16, .53, 1, .47, .19])),
  stops: cue(-7, .53, (s) => steps(s, [.21, .36, .72, 1])),
  drag: cue(-8, .54, (s) => {
    s.noise(0, 3.73, 129, .48, { low: true, attack: .33, decay: .71, release: .51 });
    for (const [at, hz, seconds] of [[.04, 351, 1.14], [1.23, 322, .89], [2.38, 247, 1.18]]) {
      s.noise(at, seconds, hz, .57, { q: 6, attack: seconds * .36, to: hz * .64, decay: 2 });
      scrape(s, at, seconds, hz, .57);
      thump(s, at + seconds * .79, 91, .6, .67);
    }
  }),
  bangs: cue(-5, .62, (s) => {
    for (const [at, strength] of [[0, .77], [.767, .91], [1.631, 1]]) {
      thump(s, at, 89, strength, .9);
      s.noise(at, .319, 716, strength * .79, { to: 260, low: true });
      s.tone(at + .016, .63, 377, strength * .22);
    }
  }),

  // The lamp and the flood.
  flicker: cue(-12, .17, (s) => {
    for (const [at, length] of [[0, .14], [.216, .28], [.597, .09], [.937, .27], [1.285, .069], [1.391, .041]]) {
      arc(s, at, length, .75);
      steel(s, at, 1680, .16, .055);
    }
    s.noise(.028, 1.65, 285, .47, { to: 97, low: true });
  }),
  shock: cue(-6, .26, (s) => {
    thump(s, 0, 142, .82, .29);
    s.noise(0, .127, 5400, 1.32, { to: 930 });
    arc(s, .008, 1.73, 1);
    s.noise(.015, 1.88, 493, .41, { q: 1.4, attack: .014, decay: 1.3, release: .29 });
    for (const t of [.219, .518, .56, 1.02, 1.4, 1.461, 1.66]) s.noise(t, .054, s.random(3100, 5600), .67, { to: 720 });
  }, 2),
  pour: cue(-6, .33, (s) => {
    s.noise(0, .62, 418, .9, { to: 2100, attack: .116, low: true });
    s.noise(.121, 3.72, 2170, .47, { to: 1340, attack: .17, decay: .45, release: .48 });
    s.noise(.191, 3.66, 318, .61, { low: true, attack: .064, decay: .4, release: .39 });
    for (let i = 0; i < 5; i++) {
      rush(s, .16 + .66 * i, 1.02, s.random(330, 560), .75);
      bubbles(s, .135 + .66 * i, 1.22, 239, 1010, .54);
    }
    bubbles(s, 3.48, .84, 37, 583, .37);
  }, 2),
  drown: cue(-5, .45, (s) => {
    rush(s, 0, 2.31, 431, 1.2);
    s.noise(.21, 4.81, 3120, .76, { to: 108, low: true, attack: .57, decay: 1.35, release: 1.28 });
    s.noise(.57, 4.77, 126, .96, { low: true, attack: 1.07, decay: 1.6, release: 1.52 });
    bubbles(s, .37, 1.72, 211, 760, .49);
    bubbles(s, .91, 3.84, 213, 238, .81);
    bubbles(s, 3.21, 1.97, 23, 153, .71);
  }),
  rise: cue(-5, .36, (s) => {
    rush(s, 0, 2.47, 228, 1.3);
    rush(s, .61, 2.34, 390, 1.06);
    s.noise(.09, 2.92, 87, .92, { to: 241, low: true, attack: 1.07, decay: 2.9 });
    bubbles(s, .12, 2.97, 352, 582, .63);
  }),
  drain: cue(-6, .31, (s) => {
    s.noise(0, 2.57, 544, .9, { to: 86, low: true, q: 1.9, attack: .4, decay: 1.7, release: .44 });
    for (let i = 0; i < 7; i++) {
      bubbles(s, i * .33, .67, 57 - i * 6, 550 - i * 62, .78);
      s.noise(i * .33, .43, 208 - i * 15, .68, { attack: .14, q: 2.1, to: 419 - i * 35 });
    }
  }),

  // The spellbook. Keep the peaks on the animation beats: the tip flashes at one second,
  // the fireball lands at .48 and the room whites out at 2.25.
  wand: cue(-8, .39, (s) => {
    s.noise(0, 1.11, 296, .78, { to: 1920, attack: .84, q: 1.4 });
    for (const [i, hz] of [641, 964, 1288, 1927, 2570].entries()) {
      s.tone(i * .097, 1.29 - i * .087, hz * .962, .23, { to: hz, attack: .76 - i * .1, decay: 4 });
      s.tone(i * .097, 1.29 - i * .087, hz * .997, .14, { to: hz * 1.007, attack: .75 - i * .1 });
    }
    for (let i = 0; i < 18; i++) chink(s, s.random(.23, .97), s.random(1720, 3960), .102, .32);
    chink(s, .99, 1902, .37, .66);
    s.noise(.984, .423, 3200, .93, { to: 317 });
  }),
  fire: cue(-3, .41, (s) => {
    s.noise(0, .62, 287, .96, { to: 2340, attack: .32, low: true });
    s.noise(.154, .47, 680, .78, { to: 245, attack: .119 });
    thump(s, .48, 93, 1.83, 1.17);
    s.noise(.484, .61, 3250, 1.18, { to: 360, low: true });
    s.noise(.5, 2.21, 405, .91, { to: 156, attack: .11, low: true, decay: 2.7, release: .49 });
    sparks(s, .52, 2.1, 173, .86);
  }),
  glass: cue(-8, .28, (s) => {
    s.noise(0, .19, 6380, 1.34, { to: 1640 });
    s.noise(.006, .14, 1240, .91, { low: true });
    for (let i = 0; i < 34; i++) {
      const at = s.random() ** 2 * .68, hz = s.random(1490, 4970), gain = s.random(.15, .49) * (1 - at);
      chink(s, at, hz, gain, s.random(.095, .51));
      chink(s, at + s.random(.09, .32), hz, gain * .36, .17);
    }
  }, 2),
  jewel: cue(-14, .19, (s) => {
    chink(s, 0, 2341, .82, .36);
    chink(s, .047, 3357, .49, .27);
    chink(s, .118, 2091, .21, .21);
  }, 2),
  hush: cue(-7, .38, (s) => {
    s.noise(0, .796, 690, .84, { to: 3010, attack: .71, q: 1.21 });
    s.noise(.027, .756, 342, .82, { to: 125, attack: .663, low: true });
    s.tone(0, .831, 438, .37, { to: 94, attack: .59 });
    thump(s, .753, 117, .8, .31);
  }),
  dark: cue(-5, .43, (s) => {
    steel(s, 0, 547, 1.13, .32);
    thump(s, .029, 125, .87, .65);
    s.layer(.051, 1.36, .47, (t) => Math.tanh(1.6 * Math.sin(tau * (157 * t - 45 * t * t))), { attack: .033, decay: 2, release: .48 });
    s.noise(.06, 1.37, 731, .65, { to: 78, low: true, attack: .069 });
  }),
  leap: cue(-6, .38, (s) => {
    for (let i = 0; i < 22; i++) {
      const u = i / 22;
      steel(s, 1.94 * (1 - (1 - u) ** 2), i % 2 ? 1060 : 1640, .5 + u * .29, .068);
    }
    s.noise(0, 2.06, 154, .93, { to: 1960, attack: 1.87, q: 1.63 });
    s.tone(0, 1.94, 138, .42, { to: 489, attack: 1.79 });
    thump(s, 1.99, 88, 1.65, 1.08);
    s.noise(2, .91, 2380, .86, { low: true, to: 184 });
  }),
  conjure: cue(-8, .36, (s) => {
    s.noise(0, .37, 410, 1.04, { to: 1920, attack: .251 });
    thump(s, .273, 154, .96, .42);
    for (const hz of [641, 964, 1288, 1927]) s.tone(.28, .9, hz * 1.04, .29, { to: hz, attack: .013 });
    for (let i = 0; i < 12; i++) chink(s, s.random(.284, .697), s.random(1190, 3270), .127, .39);
  }),
  voice: cue(-10, .71, (s) => {
    // Breath through two moving formants, with an unsteady voice under it.
    s.noise(0, 4.46, 393, .66, { to: 815, q: 5.6, attack: .87, release: 1.3, decay: 1.1 });
    s.noise(.32, 3.86, 1690, .35, { to: 1040, q: 7.1, attack: 1.11, release: 1.12, decay: .93 });
    for (const hz of [148, 151.4, 223, 299.2]) {
      s.layer(.13, 4.49, .27, (t) => {
        const phase = tau * hz * t + 2.5 * Math.sin(t * 3 + hz) + .39 * Math.sin(31 * t);
        return (Math.sin(phase) + .31 * Math.sin(2 * phase)) * (.69 + .31 * Math.sin(t * 7.4 + hz));
      }, { attack: 1.12, release: 1.41, decay: .89 });
    }
  }),
  mend: cue(-11, .49, (s) => {
    s.noise(0, 1.98, 361, .49, { to: 1610, q: 1.6, attack: .83, decay: 3.1 });
    for (const hz of [293, 440, 586, 879, 1180]) {
      s.tone(.025, 2.17, hz * .988, .21, { to: hz, attack: .82, decay: 3.6 });
    }
    chink(s, .885, 1759, .37, 1.28);
    chink(s, 1.2, 2347, .19, .99);
  }),
  moths: cue(-13, .21, (s) => {
    for (let i = 0; i < 11; i++) {
      const start = i * .179, beat = s.random(.039, .076), hz = s.random(540, 1700);
      s.noise(start, .82, hz * 1.9, .19, { attack: .26, to: hz, decay: 3.5 });
      for (let j = 0; j < 13; j++) {
        const at = start + j * beat + s.random(0, .009), gain = Math.sin(Math.PI * j / 13) * s.random(.17, .46);
        s.noise(at, beat * .93, hz, gain, { attack: .011, to: hz * .64, decay: 2.3 });
        s.noise(at + beat * .52, beat * .56, hz * 2.1, gain * .27, { attack: .008 });
      }
    }
  }),
  end: cue(0, .61, (s) => {
    s.noise(0, 2.137, 256, 1.03, { to: 2590, attack: 2.014, q: 1.68 });
    for (const hz of [87, 132, 176, 263]) s.tone(0, 2.137, hz, .36, { to: hz * 1.11, attack: 2.04 });
    for (const hz of [641, 964, 1288, 1927]) s.tone(.52, 1.617, hz * .85, .162, { to: hz, attack: 1.54 });
    // A moment of silence, then the flash.
    s.noise(2.25, .39, 8310, 1.89, { low: true, to: 1050 });
    thump(s, 2.252, 89, 2.6, 2.42);
    s.noise(2.283, 2.38, 1190, 1.24, { to: 184, low: true, attack: .093, decay: 4.1 });
    s.noise(2.43, 3.64, 139, 1.01, { to: 58, low: true, attack: .14, decay: 3.8, release: .74 });
    sparks(s, 2.76, 2.27, 82, .7);
    s.tone(2.36, 2.28, 2830, .091, { to: 2670, attack: .2, decay: 3.7 });
  }),
  page: cue(-10, .07, (s) => page(s, 0, .356, 1), 3),
  riffle: cue(-10, .07, (s) => {
    for (const at of [0, .083, .153, .224, .316, .423, .553, .715]) page(s, at, s.random(.103, .172), s.random(.52, .81));
    page(s, .92, .247, .94);
  }),
  book: cue(-8, .15, (s) => {
    wood(s, 0, 223, .85);
    s.noise(0, .261, 438, 1.22, { low: true });
    page(s, .031, .29, .56);
  }),
  wood: cue(-11, .12, (s) => {
    wood(s, 0, 681, 1);
    wood(s, .021, 443, .38);
  }),
};

export type SoundName = keyof typeof sounds;

export function render(name: SoundName, take = 0) {
  const seed = [...name].reduce((n, char) => Math.imul(n, 31) + char.charCodeAt(0), take + 1);
  const s = new Synth(seed);
  sounds[name].make(s, take);
  return s.finish(name in loops ? loops[name as LoopName] : 0);
}

/* The air and water surround the listener. Render independent sides for them, and keep
   everything with a particular position (including the lamp) mono until it's placed. */
export function renderClip(name: SoundName) {
  const { db, room, takes } = sounds[name];
  const samples = name === "drone" || name === "water"
    ? [[render(name), render(name, 1)]]
    : Array.from({ length: takes }, (_, i) => [render(name, i)]);
  return { name, db, room, samples };
}
