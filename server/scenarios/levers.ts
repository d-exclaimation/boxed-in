import { alive, saying, type Happening, type Scenario, type Table } from "../table.ts";
import { dry, feels, flood, FLOOD_MS, floodTold, place, takes, type Flooded } from "./flood.ts";

/* A lever each. While three of them are down, whoever's left has their chain open, so it takes three to let one of them out.
   It doesn't happen twice: the water takes the three who did it, and the note says so.
   Holding yours down keeps the water off you, so everyone's got a reason to, up to the third one. Somebody who dies falls
   on theirs, and that counts. */
export interface More extends Flooded {
  /* Whose lever's down, the dead's too, and who's just fallen on theirs. */
  down: string[];
  fallen: string[];
}
/* Once it takes three, it's whoever the fourth is who goes free. */
function sprung(table: Table<More>): Happening[] {
  const { people, more } = table, free = people.filter((who) => !more.down.includes(who));
  return free.length === 1 && alive(table).length > 1 ? [{ kind: "freed", for: free[0] }, takes(levers, table, free[0])] : [];
}

export const levers: Scenario<More> = {
  id: "levers",
  title: "The levers",
  line: "Three hold on and the fourth gets out.",
  own: {
    deeds: {
      pull: {
        label: "pull it down", means: () => "pull your lever down and hold it there. It stays down until you let go of it", how: "`pull`: pull your lever down and hold it there, turn after turn, until you let go. It only takes one hand.",
        stops: ({ more }, who) => (more.down.includes(who) ? "your lever's already down" : null),
        does: (table, who) => { table.more.down.push(who); return [{ kind: "pull", who }, ...sprung(table)]; },
      },
      let_go: {
        label: "let go of it", means: () => "let go of your lever, and it goes back up", how: "`let_go`: let go of your lever, and it goes back up.",
        stops: ({ more }, who) => (more.down.includes(who) ? null : "your lever isn't down"),
        does: ({ more }, who) => { more.down = more.down.filter((name) => name !== who); return [{ kind: "release", who }]; },
      },
    },
    about: ({ more }, who) => (more.down.includes(who) ? "you're holding it down" : ""),
  },
  // They fall across it, and it stays down.
  gone: ({ more }, who) => { if (!more.down.includes(who)) { more.down.push(who); more.fallen.push(who); } },
  front: ["In front of you there's a lever sticking up out of the table, and a note, face down. The others each have the same. Nobody can reach anyone else's lever."],
  brief: { turn: "So is pulling your lever down, and so is letting go of it.", plan: "If you pull your lever, or talk someone else into pulling theirs, know what you want to come of it, and who else has theirs down." },

  note: () => [
    "There's a lever in front of each of you. While three of them are held down, the fourth one's chain comes open.",
    "It only opens once. The fourth one walks out, and the water takes the three who were holding it open.",
    "So it takes three of you to get one out, dead or alive. Anyone who dies falls on their lever, and it stays down. Decide between you who walks.",
    "Until then, the water won't come down on anyone who's holding their lever. You don't have long. If you're all still in here when your time runs out, you all die.",
  ],
  begins: (_, people) => ({ ...dry(people), down: [], fallen: [] }),
  is: ({ more }, who) => [more.down.includes(who) ? "holding their lever down" : "lever up"],
  told: (one, you) => {
    const { who, their, does } = saying(one, you);
    switch (one.kind) {
      case "pull": return `${who} ${does("pull")} ${their} lever down and ${does("hold")} it there.`;
      case "release": return `${who} ${does("let")} go of ${their} lever, and it goes back up.`;
      case "slump": return `${who} ${does("fall")} across ${their} lever, and it goes down.`;
      case "freed": return `That's three levers down. ${one.for === you ? "Your" : `${one.for}'s`} chain comes open.`;
      default: return floodTold(one, you);
    }
  },
  takes: { pull: 1500, release: 1200, slump: 1600, freed: 2400, ...FLOOD_MS },
  round: (table, number, random) => flood(levers, table, number, random, {
    spared: (who) => table.more.down.includes(who),
    then: () => [...table.more.fallen.splice(0).map((who) => ({ kind: "slump", who })), ...sprung(table)],
  }),
  place, feels,
  view: ({ more }) => ({ water: more.water, down: more.down }),
  over: (table) => alive(table).length < 2,
  won: "Your chain falls open. You're the last one standing.",
};
