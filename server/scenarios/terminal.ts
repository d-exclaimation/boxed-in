import { alive, saying, shuffle, type Happening, type Random, type Scenario, type Table } from "../table.ts";
import { dry, feels, flood, FLOOD_MS, floodTold, FULL, harm, place, POUR, shocks, soak, volts, type Flooded } from "./flood.ts";
import { DARK, WAVE } from "./spellbook.ts";

/* An old laptop in the middle that runs the room, picked up and put back the way the revolver is. Everything on its
   screen is gibberish, and nearly all of it's bad for somebody.
   The note says one of the lines saves all of them. There is one for that, and it's never worked, which it only says once the
   screen's been decoded. The line that decodes it isn't there to begin with, looks like all the others when it turns up,
   and doesn't work the first few times. Nobody in there's told any of that. */
type Bad = "zap" | "pour" | "pours" | "soak" | "dark" | "rise" | "shocks";
export type Line = Bad | "safe" | "fix";
/* What each of them says once it can be read. */
export const READS: Record<Exclude<Line, "fix">, string> = {
  zap: "shock one person at random",
  pour: "pour water on one at random",
  pours: "pour water on 2 or 3 at random",
  soak: "pour water on everyone",
  dark: "turn the lamp off",
  rise: "raise the water level",
  shocks: "shock everyone",
  safe: "save everyone (not functional)",
};
/* How many lines get run before the one that decodes it turns up, and how many times that one fails. */
export const SHOWS = 2, FAILS = 2;
export interface More extends Flooded {
  /* What's on each line, from the top, and what it looks like. They're shuffled every time one's run, and look different again until it's been decoded. */
  lines: Line[];
  codes: string[];
  runs: number;
  fails: number;
  /* Who decoded it. */
  fixed: string | null;
  /* How many times round the table it's been, and the last one that's dark. */
  now: number;
  dark: number;
  out: boolean;
}
type At = Table<More>;
const any = <T>(list: T[], random: Random) => list[Math.floor(random() * list.length)], from = ([low, high]: number[], random: Random) => low + Math.floor(random() * (high - low + 1));
/* It doesn't stand for anything, so there's nothing in it to work out. */
const LETTERS = [..."0123456789abcdefABCDEFxzqkQZ"], SIGNS = [..."#%$@&:;/|<>=+*^!?_"];
const noise = (random: Random) => Array.from({ length: 4 }, () => Array.from({ length: from([2, 4], random) }, () => any(LETTERS, random)).join("") + Array.from({ length: from([1, 2], random) }, () => any(SIGNS, random)).join("")).join("");
function begins(random: Random, people: string[]): More {
  const lines: Line[] = [...shuffle(Object.keys(READS) as (keyof typeof READS)[], random), "fix"];
  return { ...dry(people), lines, codes: lines.map(() => noise(random)), runs: 0, fails: FAILS, fixed: null, now: 1, dark: 0, out: false };
}
const unlit = ({ more }: At) => more.now <= more.dark;
/* The lines there are to run right now, in order. Once it's been decoded there's nothing left to decode. */
export const there = ({ more }: At) => more.lines.map((line, i) => ({ line, code: more.codes[i] })).filter(({ line }) => line !== "fix" || (more.runs >= SHOWS && !more.fixed));
export const screen = (table: At) => there(table).map(({ line, code }) => (table.more.fixed && line !== "fix" ? READS[line] : code));
/* The same lines somewhere else on the screen, and nothing about them to know them by. */
function mix({ more }: At, random: Random) { more.lines = shuffle(more.lines, random); if (!more.fixed) more.codes = more.lines.map(() => noise(random)); }

const DOES: Record<Line, (table: At, by: string, random: Random) => Happening[]> = {
  zap: (table, _, random) => [harm(terminal, table, "shock", any(alive(table), random), volts(random))],
  pour: (table, _, random) => [harm(terminal, table, "pour", any(alive(table), random), POUR)],
  pours: (table, _, random) => { const all = alive(table), some = shuffle(all, random).slice(0, from([2, 3], random)); return [soak(terminal, table, all.filter((who) => some.includes(who)))]; },
  soak: (table) => [soak(terminal, table)],
  shocks: (table, _, random) => [shocks(terminal, table, random)],
  dark: (table) => { const { more } = table, again = unlit(table); more.dark = more.now + DARK; more.out = true; return [{ kind: "dark", again }]; },
  rise: ({ more }) => { more.water = Math.min(FULL - 1, more.water + WAVE); return [{ kind: "rise", water: more.water }]; },
  safe: () => [{ kind: "dud" }],
  fix: ({ more }, by) => { if (more.fails > 0) { more.fails--; return [{ kind: "stuck", secret: true }]; } more.fixed = by; return [{ kind: "clears" }]; },
};

export const terminal: Scenario<More> = {
  id: "terminal",
  title: "The terminal",
  line: "One old laptop that runs the room, and nobody can read what's on it.",
  middle: {
    name: "laptop",
    deeds: {
      run: {
        label: "run", lines: true, picks: (table) => screen(table).map((_, i) => i + 1),
        means: () => "run one of the lines on its screen, by its number in `line`", how: "`run`, with `line`: run one of the lines on its screen, by its number. Then it goes back to the middle.",
        does: (table, who, { box }, random) => {
          const { more } = table, text = screen(table)[box! - 1], { line } = there(table)[box! - 1];
          table.holder = null;
          const all = DOES[line](table, who, random);
          more.runs++;
          mix(table, random);
          return [{ kind: "run", who, line: box, text }, ...all];
        },
      },
    },
    state: ({ more }) => `It's old, and it's on.${more.fixed ? " What's on its screen can be read now." : ""}`,
    about: () => "an old laptop",
  },
  brief: { turn: "So is reaching for what's in the middle.", plan: "If you go for what's in the middle, know what you want it for." },

  // What it's for is said outright. All it keeps back is which line's which.
  note: (people) => [
    `There are ${["", "", "two", "three", "four"][people]} of you. Only the last one standing gets to leave.`,
    "You don't have long. If more than one of you is still alive when your time runs out, you all die.",
    "The laptop runs this room, and one of the lines on its screen saves all of you. You'll have to find out which.",
    "The chain won't break, nobody's looking for you, and all of these notes say the same.",
  ],
  begins,
  // Only whoever's got it can see what's on it.
  knows: (table, who) => (table.holder === who ? [`The laptop's screen says:\n${screen(table).map((text, i) => `${i + 1}. ${text}`).join("\n")}`] : []),
  was: ({ more }) => `The line that saves everyone never worked. ${more.fixed ? `${more.fixed} got the laptop decoded.` : "One of the lines would have decoded the laptop, and nobody got it to work."}`,
  // Its screen's the one thing that can still be seen, so whoever has it is too.
  unlit, dim: ["reach", "let_go", "note", "note_down"],
  told: (one, you) => {
    const { who, does } = saying(one, you);
    switch (one.kind) {
      case "run": return `${who} ${does("run")} line ${one.line} on the laptop: "${one.text}"`;
      case "dud": return "Nothing happens.";
      case "stuck": return `The screen flickers, and nothing happens.${you ? "" : " That's the line that decodes it."}`;
      case "clears": return "The screen goes blank and comes back. Everything on the laptop can be read now.";
      case "dark": return one.again ? "The lamp's already out, and it stays out for longer." : "The lamp goes out and stays out. All anyone can see is the laptop's screen.";
      case "light": return "The lamp comes back on.";
      case "rise": return "The water in the room comes up, all at once.";
      default: return floodTold(one, you);
    }
  },
  takes: { run: 2600, dud: 1500, stuck: 2000, clears: 3200, dark: 2600, light: 1800, rise: 3600, ...FLOOD_MS },
  round: (table, number, random) => {
    const { more } = table, out: Happening[] = [];
    more.now = number + 1;
    if (more.out && !unlit(table)) { more.out = false; out.push({ kind: "light" }); }
    return [...out, ...flood(terminal, table, number, random)];
  },
  place, feels,
  view: (table, viewer) => ({ water: table.more.water, dark: unlit(table), screen: !viewer || table.holder === viewer ? screen(table) : null }),
  over: (table) => alive(table).length < 2,
  won: "Your chain falls open. You're the last one standing.",
};
