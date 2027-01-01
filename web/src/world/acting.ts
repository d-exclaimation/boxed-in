import type { PlayName } from "./emotes";
import type { Look } from "./face";

/* How someone takes things. A mood lasts, and an emote plays over it for a moment. */
export type Hand = "rest" | "chin" | "gesture" | "point" | "cheer" | "show" | "fist" | "face" | "shrug" | "wave" | "slump" | "block";
export type Mark = "!" | "?" | "..." | "anger" | "crack";
export interface Emote {
  look: Look;
  /* How far they lean in (towards you), tip over sideways and rise off their seat. */
  lean?: number;
  tip?: number;
  hop?: number;
  shake?: number;
  /* One-off squash, positive for flatter. */
  squash?: number;
  /* How far they turn away, and how far they sink behind the table. */
  away?: number;
  sink?: number;
  /* Keeps going for as long as it lasts: a thump up and down, or a sway from side to side. */
  pound?: number;
  sway?: number;
  hand?: Hand;
  mark?: Mark;
  /* A whole performance, instead of a pose. It takes as long as it takes. */
  play?: PlayName;
  ms: number;
  /* A bigger moment isn't cut short by a smaller one. */
  weight: number;
}

export const EMOTES = {
  respond: { look: { eyes: "narrow", mouth: "none", brow: "one" }, lean: .24, hop: .16, squash: -.09, hand: "show", mark: "!", ms: 2400, weight: 4 },
  play: { look: { eyes: "open", mouth: "none", brow: "up" }, lean: .10, ms: 1300, weight: 1 },
  cast: { look: { eyes: "narrow", mouth: "none", brow: "one" }, lean: .08, hand: "show", squash: -.05, ms: 2200, weight: 2 },
  bigCast: { look: { eyes: "open", mouth: "none", brow: "up" }, lean: .12, hop: .22, hand: "show", ms: 3000, weight: 4 },
  reveal: { look: { eyes: "open", mouth: "none" }, hand: "show", ms: 1800, weight: 1 },
  smug: { look: { eyes: "down", mouth: "none", brow: "one" }, lean: -.10, tip: .06, hand: "chin", ms: 3000, weight: 5 },
  countered: { look: { eyes: "narrow", mouth: "flat", brow: "angry" }, lean: .14, shake: .05, hand: "fist", mark: "anger", squash: .10, ms: 3200, weight: 6 },
  attack: { look: { eyes: "narrow", mouth: "none", brow: "angry" }, lean: .24, hand: "point", squash: -.07, ms: 2200, weight: 4 },
  targeted: { look: { eyes: "wide", mouth: "none", brow: "worried" }, lean: -.12, mark: "!", squash: -.09, ms: 2200, weight: 4 },
  poked: { look: { eyes: "wide", mouth: "small", brow: "up" }, mark: "!", ms: 1300, weight: 3 },
  hit: { look: { eyes: "squeeze", mouth: "flat" }, lean: -.24, shake: .09, squash: .18, hand: "fist", mark: "crack", ms: 1500, weight: 6 },
  bigHit: { look: { eyes: "squeeze", mouth: "wavy", brow: "worried" }, lean: -.30, tip: .16, shake: .12, squash: .26, hand: "face", mark: "crack", ms: 3000, weight: 8 },
  healed: { look: { eyes: "open", mouth: "none", brow: "up" }, hop: .10, ms: 1700, weight: 2 },
  lost: { look: { eyes: "wide", mouth: "small", brow: "up" }, lean: .10, mark: "!", squash: -.08, ms: 1500, weight: 4 },
  mourning: { look: { eyes: "sad", mouth: "frown", brow: "worried" }, lean: .06, tip: -.05, hand: "face", squash: .06, ms: 2600, weight: 5 },
  gotIt: { look: { eyes: "open", mouth: "none", brow: "up" }, hop: .16, hand: "fist", ms: 1900, weight: 3 },
  draw: { look: { eyes: "down", mouth: "none" }, lean: .05, ms: 1100, weight: 1 },
  bigDraw: { look: { eyes: "wide", mouth: "none", brow: "up" }, hop: .12, ms: 2200, weight: 3 },
  myTurn: { look: { eyes: "open", mouth: "none", brow: "up" }, hop: .20, squash: -.08, mark: "!", ms: 1400, weight: 2 },
  peek: { look: { eyes: "side", mouth: "none" }, tip: -.05, ms: 2000, weight: 0 },
  laugh: { look: { eyes: "happy", mouth: "none" }, lean: -.08, shake: .03, hop: .06, pound: .07, hand: "gesture", ms: 2400, weight: 3 },
  ask: { look: { eyes: "open", mouth: "none", brow: "one" }, tip: .12, hand: "shrug", mark: "?", ms: 2600, weight: 3 },
  angry: { look: { eyes: "narrow", mouth: "none", brow: "angry" }, lean: .20, shake: .05, pound: .10, hand: "fist", mark: "anger", ms: 2800, weight: 4 },
  annoyed: { look: { eyes: "down", mouth: "flat", brow: "one" }, lean: -.08, away: .62, tip: .05, hand: "rest", ms: 3200, weight: 4 },
  sad: { look: { eyes: "sad", mouth: "frown", brow: "worried" }, lean: .30, sink: .26, sway: .03, squash: .10, hand: "slump", ms: 3600, weight: 4 },
  worried: { look: { eyes: "wide", mouth: "small", brow: "worried" }, lean: -.14, sink: .10, sway: .07, hand: "face", ms: 3000, weight: 4 },
  shocked: { look: { eyes: "wide", mouth: "small", brow: "up" }, lean: -.24, hop: .30, squash: -.12, mark: "!", hand: "block", ms: 2400, weight: 4 },
  bored: { look: { eyes: "down", mouth: "none" }, lean: .16, tip: .16, sink: .08, hand: "chin", ms: 3400, weight: 3 },
  happy: { look: { eyes: "happy", mouth: "none" }, hop: .12, sway: .09, hand: "gesture", ms: 2800, weight: 3 },
  sorry: { look: { eyes: "sad", mouth: "none", brow: "worried" }, lean: .12, tip: -.06, hand: "wave", ms: 2800, weight: 3 },
  proud: { look: { eyes: "shut", mouth: "none", brow: "up" }, lean: -.12, hand: "gesture", ms: 2800, weight: 3 },
  cheer: { look: { eyes: "open", mouth: "none", brow: "up" }, hop: .30, hand: "cheer", ms: 2600, weight: 5 },
  hello: { look: { eyes: "open", mouth: "none" }, hand: "wave", tip: .06, ms: 2600, weight: 3 },
  dance: { look: { eyes: "happy", mouth: "none" }, hop: .30, sway: .16, hand: "cheer", ms: 6000, weight: 5 },
  talk: { look: { eyes: "open", mouth: "none", brow: "up" }, lean: .10, sway: .05, hand: "gesture", ms: 2400, weight: 1 },
  winner: { look: { eyes: "happy", mouth: "none" }, hop: .34, hand: "cheer", ms: 60000, weight: 20 },
  out: { look: { eyes: "shut", mouth: "flat" }, lean: .52, tip: .10, squash: .2, hand: "slump", ms: 3000, weight: 30 },
} satisfies Record<string, Emote>;
export type EmoteName = keyof typeof EMOTES;
/* The emotes someone chooses to put on for the table: whose look each one wears, and how long it takes. Moods and what
   happens in the game never set these off. */
export const PERFORMED: Record<PlayName, { as: EmoteName; look?: Look; mark?: Mark; ms: number }> = {
  wave: { as: "hello", ms: 2400 },
  laugh: { as: "laugh", ms: 2700 },
  clap: { as: "happy", ms: 2200 },
  facepalm: { as: "annoyed", ms: 2700 },
  slam: { as: "angry", mark: "anger", ms: 2600 },
  dance: { as: "dance", ms: 6000 },
  shrug: { as: "ask", mark: "?", ms: 2200 },
  cry: { as: "sad", ms: 3400 },
  gasp: { as: "shocked", mark: "!", ms: 2100 },
  bow: { as: "sorry", ms: 2300 },
  flex: { as: "proud", ms: 2700 },
  cheer: { as: "cheer", ms: 2500 },
  sleep: { as: "bored", ms: 3600 },
  taunt: { as: "smug", ms: 2600 },
  point: { as: "attack", look: { eyes: "open", mouth: "none", brow: "one" }, ms: 2600 },
  poke: { as: "attack", look: { eyes: "open", mouth: "none", brow: "one" }, ms: 1500 },
  scared: { as: "worried", look: { eyes: "wide", mouth: "wavy", brow: "worried" }, ms: 3400 },
};

/* What a line sounds like, from its words. */
const SOUNDS: [RegExp, EmoteName][] = [
  [/\b(lol|lmao|haha+|hehe+|funny|hilarious|love it)\b|😂/i, "laugh"],
  [/\b(sorry|my bad|apolog|mea culpa|oops|whoops)\b/i, "sorry"],
  [/\b(hello|hi all|hey all|hey everyone|good luck|glhf|have fun|let's go|evening|welcome)\b/i, "hello"],
  [/\b(gg|well played|nice one|great play|beautiful|congrat|let's gooo|yes!|perfect)\b/i, "cheer"],
  [/\b(damn|dammit|rude|how dare|seriously\?|come on|unbelievable|ouch|ugh|really\?!|hate)\b/i, "angry"],
  [/\b(obviously|clearly|as i (said|predicted|expected)|genius|calculated|theorem|the math|optimal|of course)\b/i, "proud"],
  [/\b(uh oh|oh no|yikes|careful|scary|threat|problem|worried|terrifying)\b/i, "targeted"],
  [/\?\s*$/, "ask"],
  [/!\s*$/, "gotIt"],
];
export const soundOf = (text: string): EmoteName => SOUNDS.find(([words]) => words.test(text))?.[1] ?? "talk";
/* About how long it takes to say. */
export const sayingMs = (text: string) => Math.min(6200, 700 + text.length * 42);

/* How someone's feeling when nothing in particular is happening: their own plain face, unless they're losing. */
export function moodOf(life: number, startingLife: number): Look {
  const share = life / startingLife;
  if (share <= .13) return { eyes: "sad", mouth: "none", brow: "worried" };
  if (share <= .32) return { eyes: "open", mouth: "none", brow: "worried" };
  return { eyes: "open", mouth: "none" };
}
export const THINKING: Look[] = [
  { eyes: "down", mouth: "none" },
  { eyes: "side", mouth: "none", brow: "one" },
];
