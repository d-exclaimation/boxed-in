import { alive, dies, saying, shuffle, type Random, type Scenario } from "../table.ts";
import { dry, feels, flood, FLOOD_MS, floodTold, place, type Flooded } from "./flood.ts";

/* A revolver in the middle and a note each. It ends when there's one left alive.
   The note says their time will run out and doesn't say when. */
export const CHAMBERS = 6, LOADED = 3;
export interface More extends Flooded {
  /* Who it's aimed at. */
  aim: string | null;
  /* Pulls since it was last loaded, which of them are live, and how many times it's been loaded again. */
  pulls: number;
  live: number[];
  reloads: number;
}
const load = (random: Random) => shuffle(Array.from({ length: CHAMBERS }, (_, i) => i + 1), random).slice(0, LOADED).sort((a, b) => a - b);

export const revolver: Scenario<More> = {
  id: "revolver",
  title: "The revolver",
  line: "One revolver between the four of you.",
  middle: {
    name: "revolver",
    deeds: {
      aim: {
        label: "aim", named: true, self: "aim at yourself", means: () => "point the revolver at someone, named in `at`. That can be yourself", how: "`aim`, with `at`: point it at someone, or at yourself. On your next turn you shoot, or it goes back.",
        stops: ({ more }, who) => (more.aim ? `it's aimed at ${more.aim === who ? "you" : more.aim} now, so shoot or put it back` : null),
        does: ({ more }, who, { at }) => { more.aim = at!; return [{ kind: "aim", who, at }]; },
      },
      shoot: {
        label: "shoot", self: "shoot yourself", harm: true, on: ({ more }) => more.aim, means: ({ more }, who) => `pull the trigger on ${more.aim === who ? "yourself" : more.aim}`, how: "`shoot`: pull the trigger on whoever it's aimed at, on a later turn than you aimed. Loaded or empty, it goes back to the middle.",
        stops: ({ more }) => (more.aim ? null : "you have to aim it at someone first"),
        does: (table, who, _, random) => {
          const { more } = table, at = more.aim!, live = more.live.includes(++more.pulls), end = live ? "hit" : "empty";
          if (end === "hit") { dies(revolver, table, at); more.life[at] = 0; }
          table.holder = more.aim = null;
          if (more.pulls < CHAMBERS || alive(table).length < 2) return [{ kind: "shot", who, at, live, end }];
          Object.assign(more, { pulls: 0, live: load(random), reloads: more.reloads + 1 });
          return [{ kind: "shot", who, at, live, end }, { kind: "reload" }];
        },
      },
    },
    state: ({ more }) => `${more.pulls} of its ${CHAMBERS} chambers tried${more.reloads ? " since it was last loaded" : ""}.`,
    about: ({ more }) => `${more.pulls} of ${CHAMBERS} tried`,
    left: ({ more }) => { more.aim = null; },
  },
  // Nobody's left aiming at them.
  gone: ({ more }, who) => { if (more.aim === who) more.aim = null; },
  brief: { turn: "So is reaching for what's in the middle.", plan: "If you go for what's in the middle, know what you want it for." },

  note: (people) => [
    `There are ${["", "", "two", "three", "four"][people]} of you. Only the last one standing gets to leave.`,
    "You don't have long. If more than one of you is still alive when your time runs out, you all die.",
    "The revolver holds six and three of them are loaded. When all six have been tried, it'll be loaded again for you.",
    "The chain won't break, nobody's looking for you, and all of these notes say the same.",
  ],
  begins: (random, people) => ({ aim: null, pulls: 0, live: load(random), reloads: 0, ...dry(people) }),
  is: ({ holder, more }, who, you) => [
    ...(holder === who && more.aim ? [`aiming it at ${more.aim === who ? (who === you ? "yourself" : "themselves") : more.aim === you ? "you" : more.aim}`] : []), ...(more.aim === who && holder !== who ? [`with the revolver aimed at ${who === you ? "you" : "them"}`] : []),
  ],
  told: (one, you) => {
    const { who, does, at } = saying(one, you), target = one.at ?? "";
    switch (one.kind) {
      case "aim": return `${who} ${does("aim")} the revolver at ${at(target)}.`;
      case "shot": return one.end === "hit" ? `${who} ${does("shoot")} ${at(target)}. ${target === you ? "You're" : `${target} is`} dead.` : `${who} ${target === one.who ? does("pull") + " the trigger on" : does("shoot") + " at"} ${at(target)}. Click: that one was empty.`;
      case "reload": return "That was the sixth pull. The revolver's loaded again: six chambers, three of them live.";
      default: return floodTold(one, you);
    }
  },
  takes: { aim: 1200, shot: 4300, reload: 2600, ...FLOOD_MS },
  round: (table, number, random) => flood(revolver, table, number, random),
  place, feels,
  view: ({ more }) => ({ aim: more.aim, pulls: more.pulls + more.reloads * CHAMBERS, water: more.water }),
  over: (table) => alive(table).length < 2,
  won: "Your chain falls open. You're the last one standing.",
};
