import * as THREE from "three";
import type { SoundName } from "../sound";

/* Emotes, like in a game: a whole performance someone puts on for the table, with both arms if they have them and all of
   their body if they don't. Each one says where everything is `s` seconds in. */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/* Where a hand is, from their own middle, which way the fingers point and which way its back faces. */
export interface Reach { at: THREE.Vector3; way: THREE.Vector3; back: THREE.Vector3; curl: number; index?: number; thumb?: number }
export interface Act {
  /* Off their spot, in their own directions: across, up and towards the table. */
  x?: number; y?: number; z?: number;
  /* Leaning in, tipping over, turning round, and how much flatter or bigger they are. */
  lean?: number; tip?: number; turn?: number; squash?: number; grow?: number;
  /* Turned on the spot, all the way round, so it doesn't unwind at the end. */
  spin?: number;
  R?: Reach; L?: Reach;
}
/* `aim` is which way whoever they mean is, from their own middle. */
export type Play = (s: number, whole: number, arms: boolean, aim: THREE.Vector3) => Act;

const { sin, abs, max, min, PI } = Math;
const smooth = (t: number) => { const x = min(1, max(0, t)); return x * x * (3 - 2 * x); };
const bounce = (s: number, rate: number) => abs(sin(s * rate));
const hand = (x: number, y: number, z: number, way: [number, number, number], back: [number, number, number], curl: number, thumb = curl * .5): Reach => ({ at: V(x, y, z), way: V(...way), back: V(...back), curl, thumb });
const other = ({ at, way, back, ...rest }: Reach): Reach => ({ ...rest, at: V(-at.x, at.y, at.z), way: V(-way.x, way.y, way.z), back: V(-back.x, back.y, back.z) });
const both = (reach: Reach) => ({ R: reach, L: other(reach) });
/* A hand flat on the table is this high. */
const TABLE = 1.42;

/* How long one slam takes, and where in it the fists come down. */
const SLAM_S = .64, DOWN = .62;
const CLAP = 9;
/* When a poke lands. */
export const POKED_S = .5;

export const PLAYS = {
  wave: (s, _, arms) => {
    const w = sin(s * 8);
    return arms ? { tip: w * .09, y: bounce(s, 4) * .06, R: hand(1.55 + w * .62, 3.05 - abs(w) * .15, .9, [w * .7, 1, .1], [0, 0, -1], 6, -12) } : { tip: sin(s * 6) * .38, x: sin(s * 6) * .16, y: bounce(s, 6) * .20 };
  },
  laugh: (s, _, arms) => {
    const b = bounce(s, 8);
    if (!arms) return { lean: -.30 + b * .16, tip: sin(s * 3.2) * .26, y: b * .22, squash: (1 - b) * .12 };
    // One hand on their belly, and the other slapping the table.
    return { lean: -.20 + b * .12, tip: sin(s * 2) * .10, y: b * .10, squash: (1 - b) * .06, L: other(hand(.62, 1.62, 1.42, [-.9, .1, .3], [0, .1, 1], 20)), R: hand(1.35, TABLE + bounce(s, 6) * .85, 1.55, [-.1, -.1, 1], [0, 1, 0], 6) };
  },
  clap: (s, _, arms) => {
    const b = bounce(s, CLAP);
    return arms ? { y: b * .06, tip: sin(s * 4.5) * .06, lean: .06, ...both(hand(.10 + b * .58, 2.18, 1.68, [-.1, .85, .45], [1, 0, -.1], 4, 0)) } : { y: bounce(s, 7) * .34, squash: (1 - bounce(s, 7)) * .16, tip: sin(s * 7) * .12 };
  },
  facepalm: (s, whole, arms) => {
    const hit = smooth((s - .30) / .14), jolt = max(0, 1 - abs(s - .46) / .14), no = hit * smooth((s - .8) / .3) * sin(s * 5.2);
    if (!arms) { const up = smooth((s - whole + .5) / .4); return { lean: (.92 * hit - .10 * smooth(s / .25) * (1 - hit)) * (1 - up), z: -.25 * hit * (1 - up), squash: jolt * .14, turn: no * .22 }; }
    return { lean: .16 * hit - jolt * .12, turn: no * .34, y: -.10 * hit, R: hand(.18 + (1 - hit) * 1.1, 2.18 + (1 - hit) * .5, 1.42 + (1 - hit) * .35, [-.45, .9, -.05], [.1, .1, 1], 14) };
  },
  slam: (s, _, arms) => {
    const p = (s % SLAM_S) / SLAM_S, up = p < DOWN ? smooth(p / DOWN * 1.25) : 1 - min(1, (p - DOWN) / .13), jolt = p >= DOWN + .1 ? max(0, 1 - (p - DOWN - .1) / .24) : 0;
    if (!arms) return { y: up * .62, squash: jolt * .30 - up * .08, lean: jolt * .26, x: jolt * sin(s * 60) * .03 };
    return { y: up * .16, lean: -.10 * up + jolt * .34, squash: jolt * .16 - up * .05, x: jolt * sin(s * 60) * .03, ...both(hand(1.12, TABLE + up * 1.75, 1.55 - up * .45, [-.1, -.1 + up, 1 - up * .7], [0, 1, -up], 88, 45)) };
  },
  dance: (s, _, arms) => {
    // Two steps each way, then all the way round.
    const p = s % 3, round = smooth((p - 2.2) / .75) * PI * 2, w = sin(s * PI * 2 / 1.1), b = bounce(s, PI * 2 / 1.1);
    const body = { x: w * .30, tip: w * .20, y: b * .20, spin: round, squash: (1 - b) * .08 };
    const arm = (up: number) => hand(1.65, 2.15 + up * .95, 1.05, [.3, 1, .1], [0, 0, -1], 88, -10);
    return arms ? { ...body, R: arm(w), L: other(arm(-w)) } : { ...body, x: w * .38, tip: w * .32, y: b * .30, spin: round * 2 };
  },
  shrug: (s, whole, arms) => {
    const up = smooth(s / .28), way = s < whole * .52 ? 1 : -1, tip = way * smooth(abs(s - whole * .52) / .3);
    return arms ? { y: up * .12, tip: tip * .17, ...both(hand(1.95, 1.98 + bounce(s, 2.4) * .08, 1.28, [.85, .3, .5], [0, -1, .15], 8, -12)) } : { squash: -.15 * up, y: up * .12, tip: tip * .30 };
  },
  cry: (s, _, arms) => {
    // Down on the table, sobbing.
    const down = smooth(s / .5), sob = bounce(s, 6);
    return arms ? { lean: down * .78, z: down * -.10, y: -.30 * down + sob * .06, squash: sob * .05, turn: sin(s * 1.7) * .10, ...both(hand(.42, TABLE + .04, 1.75, [-1, 0, .25], [0, 1, 0], 14)) } : { lean: down * .86, z: down * -.22, y: sob * .05, squash: down * .06 + sob * .07, turn: sin(s * 1.7) * .14 };
  },
  gasp: (s, _, arms) => {
    const leap = s < .5 ? sin(s / .5 * PI) : 0, back = smooth(s / .3), shiver = s > .5 ? sin(s * 52) * .022 : 0;
    return { y: leap * (arms ? .55 : .75), z: -.38 * back, lean: -.28 * back, squash: -.12 * back - leap * .08, x: shiver, ...(arms ? both(hand(.98, 2.22, 1.18, [-.35, .95, -.05], [.25, .1, 1], 12)) : {}) };
  },
  bow: (s, whole, arms) => {
    const down = smooth(s / .45) * (1 - smooth((s - whole + .55) / .45));
    return { lean: down * (arms ? .82 : .74), z: down * -.15, ...(arms ? { R: hand(.45, 1.80 - down * .25, 1.45, [-1, .15, .2], [0, .2, 1], 10), L: other(hand(1.95, 1.75 + down * .55, .15, [.8, .4, -.5], [0, 1, 0], 6)) } : { y: down * .04 }) };
  },
  flex: (s, _, arms) => {
    const on = smooth(s / .3), pump = bounce(s, 4.2);
    return arms ? { lean: -.14 * on, tip: sin(s * 2.1) * .14, grow: .06 * on + pump * .05, ...both(hand(1.72, 2.72 + pump * .28, .62, [-.75, .75, .05], [.5, .2, -1], 92, 50)) } : { lean: -.20 * on, tip: sin(s * 2.1) * .16, grow: .14 * on + pump * .07, y: pump * .06 };
  },
  cheer: (s, _, arms) => {
    const b = bounce(s, 6), body = { y: b * .55, squash: (1 - b) * .16 - .05, tip: sin(s * 3) * .06 };
    return arms ? { ...body, ...both(hand(1.42 + (1 - b) * .25, 3.05 + b * .30, .70, [.15, 1, .1], [0, 0, -1], 8, -14)) } : { ...body, y: b * .72, spin: smooth((s - .5) / .9) * PI * 2 };
  },
  sleep: (s, whole, arms) => {
    // Their head sinks, and sinks, and then they catch themselves.
    const wake = whole - .75, down = smooth(s / (wake * .9)), up = smooth((s - wake) / .16), start = s > wake ? sin(min(1, (s - wake) / .4) * PI) : 0, off = down * (1 - up);
    return { lean: off * .46, tip: off * .34, y: off * -.12 + start * .30, squash: off * (.05 + sin(s * 2.2) * .03) - start * .10, ...(arms ? { R: hand(1.02, 1.72 - off * .22, 1.55, [-.5, .85, .1], [.2, .1, 1], 70) } : {}) };
  },
  taunt: (s, _, arms) => {
    const on = smooth(s / .3), w = sin(s * 7);
    // Come on, then.
    return arms ? { lean: .30 * on, tip: sin(s * 3.5) * .10, y: bounce(s, 3.5) * .05, R: hand(1.12, 2.02 + w * .10, 1.95 + w * .22, [-.1, .8, .5 - w * .4], [0, -.4, 1], 42 - w * 40, 0) } : { lean: .36 * on, tip: w * .24, x: w * .12, y: bounce(s, 7) * .08 };
  },
  point: (s, _, arms, aim) => {
    // Straight at them, with a few jabs to make sure they know.
    const out = smooth((s - .10) / .18), jab = s > .3 && s < 1.7 ? max(0, sin((s - .3) * 9)) : 0, round = Math.atan2(aim.x, aim.z);
    if (!arms) return { lean: -.18 * smooth(s / .1) * (1 - out) + out * .30 + jab * .20, turn: round * .7 * out, y: jab * .10, squash: jab * -.06 };
    // Straight ahead, the hand comes round in front of them, or all anyone sees is the end of it.
    const left = aim.x < -.3, ahead = max(0, 1 - abs(aim.x) * 2.5), arm: Reach = { at: V((left ? -1.22 : 1.22) - ahead * .42, 1.95 + ahead * .30, .5 + ahead * .55).addScaledVector(aim, .4 + out * 1.1 + jab * .4), way: aim.clone(), back: V(0, 1, .1), curl: 88, index: 2, thumb: 40 };
    return { lean: out * .14 + jab * .07, turn: round * .35 * out, y: jab * .04, ...(left ? { L: arm } : { R: arm }) };
  },
  poke: (s, whole, arms, aim) => {
    // Over to them on tiptoe, one good prod, and back as if nothing happened.
    const over = smooth(s / .34) * (1 - smooth((s - whole + .5) / .45)), prod = max(0, 1 - abs(s - POKED_S) / .13), round = Math.atan2(aim.x, aim.z), left = aim.x < -.3;
    const body = { x: aim.x * (.55 * over + .20 * prod), turn: round * .55 * over, tip: -aim.x * (.20 * over + .10 * prod), lean: .16 * over + .12 * prod, y: .12 * over };
    if (!arms) return { ...body, x: aim.x * (.60 * over + .55 * prod), squash: prod * -.10 };
    const arm: Reach = { at: V(left ? -1.10 : 1.10, 2.05, .75).addScaledVector(aim, .25 + over * .7 + prod * .85), way: aim.clone(), back: V(0, 1, .1), curl: 88, index: 2, thumb: 40 };
    return { ...body, ...(left ? { L: arm } : { R: arm }) };
  },
  scared: (s, whole, arms) => {
    // Down behind the table, shaking, with one look over the edge of it.
    const down = smooth(s / .32) * (1 - smooth((s - whole + .5) / .45)), look = smooth((s - 1.4) / .25) * (1 - smooth((s - 2.2) / .2)), sunk = down * (arms ? .78 : .46) * (1 - look * .5);
    return { x: sin(s * 50) * .028 * down, y: -sunk, z: -.12 * down, squash: .08 * down, turn: look * sin((s - 1.4) * 6) * .3, ...(arms ? both(hand(.92, TABLE + sunk, 1.38, [0, -.25, 1], [0, 1, .2], 34)) : {}) };
  },
} satisfies Record<string, Play>;
export type PlayName = keyof typeof PLAYS;

/* What each one sounds like, and how many seconds in. */
const every = (from: number, gap: number, until: number) => Array.from({ length: max(0, Math.ceil((until - from) / gap)) }, (_, i) => from + i * gap);
export const beatsOf = (name: PlayName, whole: number, arms: boolean): [SoundName, number][] => {
  if (name === "slam") return every(SLAM_S * (DOWN + .1), SLAM_S, whole - .2).map((t) => ["slam", t]);
  if (name === "clap" && arms) return every(PI / CLAP, PI / CLAP, whole - .2).map((t) => ["poke", t]);
  if (name === "laugh" && arms) return every(PI / 6, PI / 6, whole - .2).map((t) => ["poke", t]);
  if (name === "facepalm") return [["poke", .44]];
  return [];
};
