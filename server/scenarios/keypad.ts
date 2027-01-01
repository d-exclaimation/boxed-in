import { alive, reach, saying, shuffle, unhand, type Random, type Scenario, type Table } from "../table.ts";
import { dry, feels, flood, FLOOD_MS, floodTold, jolt, place, soak, takes, type Flooded } from "./flood.ts";
import { deal, sealed, SEALED_MS, sealedTold, shutNotes, type Sealed } from "./sealed.ts";

/* A keypad fixed in the middle, and two notes each: one like everyone else's, and one that's sealed. A code opens one person's
   chain, and it's in somebody else's sealed note. Anyone can type any code. A wrong one brings the water down on everyone, and
   a right one brings it down on everyone but whoever it's for, until they're dead. So one of them gets out, and the note
   says so. Someone's code typed in backwards puts the electricity through them until they're dead. */
export interface More extends Flooded, Sealed {
  /* Everyone's code, and whose is in each sealed note. */
  codes: Record<string, string>;
  holds: Record<string, string>;
  typed: { who: string; code: string; right: boolean; kills?: string }[];
}
const turned = (code: string) => [...code].reverse().join("");
function begins(random: Random, people: string[]): More {
  const codes = new Set<string>();
  // Backwards has to mean something else, so none of them reads the same both ways, or is another one turned round.
  while (codes.size < people.length) { const code = String(Math.floor(random() * 10_000)).padStart(4, "0"); if (turned(code) !== code && !codes.has(turned(code))) codes.add(code); }
  return { ...dry(people), codes: Object.fromEntries([...codes].map((code, i) => [people[i], code])), holds: deal(people, () => shuffle(people, random)), ...shutNotes(), typed: [] };
}
const note = sealed<More>(({ more }, who) => { const whose = more.holds[who]; return `${whose}'s code is ${more.codes[whose]}`; });

export const keypad: Scenario<More> = {
  id: "keypad",
  title: "The keypad",
  line: "Someone else has the code to your chain.",
  middle: {
    name: "keypad", fixed: true,
    deeds: {
      reach: reach({ means: () => "put your hand on the keypad. Then you can type a code into it on your next turn", how: "`reach`: put your hand on the keypad, for everyone to see. You can do it with a note in your other hand. If you don't type anything on your next turn, your hand comes off it." }),
      enter: {
        label: "type a code", code: true, hand: true, stops: (table, who) => (table.reaching.includes(who) ? null : "you have to put your hand on it first, a turn before"),
        means: () => "type four digits into the keypad, in `code`. Everyone sees which ones", how: "`enter`, with `code`: type four digits into the keypad, on the turn after you reached for it. Everyone sees what you type.",
        does: (table, who, { code }) => {
          // The code of someone who's dead doesn't open anything any more.
          const { more } = table, whose = alive(table).find((name) => more.codes[name] === code), kills = whose ? undefined : alive(table).find((name) => more.codes[name] === turned(code!));
          unhand(table, who);
          more.typed.push({ who, code: code!, right: !!whose, ...(kills ? { kills } : {}) });
          if (whose) return [{ kind: "code", who, code, right: true }, takes(keypad, table, whose)];
          if (kills) return [{ kind: "code", who, code, right: false, kills }, jolt(keypad, table, kills)];
          return [{ kind: "code", who, code, right: false }, soak(keypad, table)];
        },
      },
    },
    state: ({ more }) => (more.typed.length ? `Typed in so far: ${more.typed.map(({ who, code, kills }) => `${code} by ${who}, ${kills ? `which killed ${kills}` : "wrong"}`).join("; ")}.` : "Nothing's been typed into it."),
    about: ({ more }) => { const last = more.typed.at(-1); return last ? (last.kills ? `${last.code} killed ${last.kills}` : `${last.code} was wrong`) : "nothing typed yet"; },
  },
  own: note.own, gone: note.gone, full: note.full,
  front: [
    "In the middle, where any of you could reach it, there's a keypad fixed to the table: ten buttons and a small screen on each side.",
    "In front of you there are two notes. One's face down, and the other's sealed shut. The others each have the same.",
  ],
  brief: { turn: "So is ripping your sealed note open, reading what's inside it, reaching for the keypad, and typing in a code once your hand's on it.", plan: "A hand goes out to the keypad a turn before anything's typed, so you'll see theirs coming and they'll see yours. If you find something out, think about who it matters to, what it's worth, and what they'd do once they knew it." },

  note: () => [
    "The door's locked, and so are your chains. You've each got a code, four digits long, and the keypad's waiting for one of them.",
    "None of you has your own. It's in somebody else's sealed note, and you've got somebody else's in yours. Anyone can type in any code.",
    "Get one wrong and the water comes down on all of you. Type someone's in backwards and the electricity goes through them until they're dead.",
    "You don't have long. If you're all still in here when your time runs out, you all die.",
    "It only opens once. Whoever's code it is walks out, and the water takes everyone else.",
  ],
  begins,
  is: (table, who) => [note.is(table, who)],
  says: note.says, knows: note.knows,
  page: (table, who) => (table.more.paging.includes(who) ? [`${table.more.holds[who]}'s code`, table.more.codes[table.more.holds[who]]] : null),
  told: (one, you) => {
    const { who, does } = saying(one, you);
    switch (one.kind) {
      case "code": return `${who} ${does("type")} ${one.code} into the keypad. The screen says ${one.right ? "OPEN" : one.kills ? "SHOCK" : "WRONG"}.`;
      default: return sealedTold(one, you) ?? floodTold(one, you);
    }
  },
  takes: { code: 3600, ...SEALED_MS, ...FLOOD_MS },
  round: (table, number, random) => flood(keypad, table, number, random),
  place, feels,
  view: (table) => ({ water: table.more.water, typed: table.more.typed.at(-1) ?? null, ...note.view(table) }),
  over: (table) => alive(table).length < 2,
  won: "Your chain falls open. You're the last one standing.",
};
