import { alive, reach, saying, shuffle, unhand, type Random, type Scenario, type Table } from "../table.ts";
import { dry, feels, flood, FLOOD_MS, floodTold, jolt, place, soak, takes, type Flooded } from "./flood.ts";
import { deal, sealed, SEALED_MS, sealedTold, shutNotes, type Sealed } from "./sealed.ts";

/* Twelve shut boxes in the middle. Four of them have a key in, one for each person, and the first of those that's opened lets
   whoever it's for walk out, whoever opened it, while the water takes the rest. Three kill whoever opens them, two bring the
   water down on everyone, and three are empty.
   The note says only two are, and that the other one has a key in it that lets everybody out. There's no such key.
   Everyone's got a sealed note that tells them either that one box is wired or that there's a key in one, never both. It
   doesn't say whose key, and it's never their own, which nobody tells them either. So the only way to find out whose is in
   there is the one match they've each got to look into a box. Everyone sees which box that was, and only they know what's in it. */
export type What = "key" | "wired" | "water" | "empty";
export interface More extends Flooded, Sealed {
  /* What's in each of them, and which one everyone's key is in. Box 1 is the first. */
  boxes: What[];
  keys: Record<string, number>;
  /* Which box each person's sealed note is about, and which one they've used their match on. */
  notes: Record<string, number>;
  looked: Record<string, number>;
  lifted: { who: string; box: number }[];
}
export const HAS: What[] = ["key", "key", "key", "key", "wired", "wired", "wired", "water", "water", "empty", "empty", "empty"];
/* What the four sealed notes are about. Nobody's told how many of each there are. */
const TOLD: What[] = ["wired", "wired", "key", "key"];

function begins(random: Random, people: string[]): More {
  const boxes = shuffle(HAS, random), at = (what: What) => shuffle(boxes.flatMap((one, i) => (one === what ? [i + 1] : [])), random), wired = at("wired"), about = shuffle(TOLD, random);
  const keys = Object.fromEntries(at("key").map((box, i) => [people[i], box])), whose = deal(people, () => shuffle(people, random));
  return { ...dry(people), ...shutNotes(), boxes, keys, notes: Object.fromEntries(people.map((name, i) => [name, about[i] === "key" ? keys[whose[name]] : wired.pop()!])), looked: {}, lifted: [] };
}
const what = ({ more }: Table<More>, box: number) => more.boxes[box - 1];
const whose = ({ more }: Table<More>, box: number) => Object.keys(more.keys).find((name) => more.keys[name] === box);
const shut = ({ more }: Table<More>) => more.boxes.map((_, i) => i + 1).filter((box) => !more.lifted.some((one) => one.box === box));
/* What one's like, for whoever knows. */
const is = (has: What, owner: string | undefined, you: string | null) => ({ key: `it's got ${owner === you ? "your" : `${owner}'s`} key in it`, wired: "it's wired", water: "it sets the water off", empty: "it's empty" })[has];
const says = (has: What, owner: string | undefined, you: string | null) => { const said = is(has, owner, you); return `${said[0].toUpperCase()}${said.slice(1)}.`; };
/* The same, and what opening it would do. */
function found(table: Table<More>, box: number, you: string | null) {
  const has = what(table, box), owner = whose(table, box);
  const does = { key: owner === you ? " If it gets opened you walk out, and everyone else dies." : table.dead.includes(owner!) ? ` ${owner} is dead, so it's no use to anyone.` : you ? ` If it gets opened ${owner} walks out, and everyone else dies, you too.` : ` If it gets opened ${owner} walks out, and everyone else dies.`, wired: " Whoever opens it dies.", water: " If it gets opened, water pours on everyone for a while.", empty: "" }[has];
  return says(has, owner, you) + does;
}
const note = sealed<More>((table, who) => { const box = table.more.notes[who]; return what(table, box) === "key" ? `there's a key in box ${box}` : `box ${box} is wired`; });

export const boxes: Scenario<More> = {
  id: "boxes",
  title: "The boxes",
  line: "Twelve shut boxes. Some have a key in them.",
  middle: {
    name: "boxes", fixed: true, many: true,
    deeds: {
      look_in: {
        label: "look inside", picks: shut, means: () => "light your match and look into one of the shut boxes, by number in `box`. Only you see what's in it, and everyone sees which one it was. You've only got the one match", how: "`look_in`, with `box`: light your match and look into a shut box without setting it off. Only you see what's in it, and everyone sees which one you looked into. It works once.",
        stops: ({ more }, who) => (more.looked[who] ? "you've used your match" : null),
        does: (table, who, { box }) => { table.more.looked[who] = box!; return [{ kind: "look_in", who, box, secret: found(table, box!, null) }]; },
      },
      reach: reach({ picks: shut, means: (table, who) => `put your hand on ${table.over[who] ? "a different one of the shut boxes" : "one of the shut boxes"}, by number in \`box\`. Then you can open it on your next turn`, how: "`reach`, with `box`: put your hand on one of the shut boxes, for everyone to see. If you don't open it on your next turn, your hand comes off it." }),
      open: {
        label: "open it", hand: true, under: true, stops: (table, who) => (table.reaching.includes(who) ? null : "you have to put your hand on it first, a turn before"), means: (table, who) => `open box ${table.over[who]}, which your hand's on. Whatever's in it happens there and then`, how: "`open`: open the box your hand's on, on the turn after you reached for it. Whatever's in it happens there and then, in front of everyone. If it's got someone's key in it, that one walks out and everyone else dies, even if it was you who opened it.",
        does: (table, who) => {
          const box = table.over[who], has = what(table, box), owner = whose(table, box), one = { kind: "open", who, box, has, ...(owner ? { owner } : {}) };
          table.more.lifted.push({ who, box });
          unhand(table, who);
          // The key of someone who's dead doesn't open anything any more.
          const then = has === "key" ? (table.dead.includes(owner!) ? [] : [takes(boxes, table, owner!)]) : has === "wired" ? [jolt(boxes, table, who)] : has === "water" ? [soak(boxes, table)] : [];
          // Anyone else who had a hand on it hasn't got anything to open now.
          return [one, ...then, ...alive(table).filter((name) => table.over[name] === box).map((name) => unhand(table, name))];
        },
      },
    },
    state: (table) => {
      const { lifted, looked } = table.more, seen = Object.entries(looked);
      return [`Still shut: ${shut(table).join(", ")}.`, lifted.length ? `Opened: ${lifted.map(({ who, box }) => `${box} by ${who}, which ${{ key: `had ${whose(table, box)}'s key in it`, wired: "was wired and killed them", water: "set the water off", empty: "was empty" }[what(table, box)]}`).join("; ")}.` : "", seen.length ? `Looked into: ${seen.map(([who, box]) => `${box} by ${who}`).join("; ")}.` : ""].filter(Boolean).join(" ");
    },
    about: () => "",
  },
  own: note.own, gone: note.gone, full: note.full,
  front: [
    "In the middle, where any of you could reach them, there are twelve small metal boxes with their lids shut, numbered 1 to 12. They all look the same.",
    "In front of you there are two notes and one match. One note's face down, and the other's sealed shut. The others each have the same.",
  ],
  brief: { turn: "So is ripping your sealed note open, reading what's inside it, lighting your match to look into a box, reaching for one, and opening it once your hand's on it.", plan: "A hand goes out to a box a turn before it's opened, so you'll see theirs coming and they'll see yours. Everyone sees which box you look into too, so think about what they'll make of it and what you'd rather they thought. What anyone says is in a box could be there to help you, or to get you killed, and they'll wonder the same about what you say." },

  note: () => [
    "There's a key for each of you in these twelve boxes, with your name on it. The first one that comes out lets that one person go, and everyone else dies.",
    "It doesn't matter who opens the box. Open one with somebody else's key in it, and they walk out while the water kills you and all the others.",
    "One more box has a key in it that opens every chain in here. Only if that one comes out first do you all walk out.",
    "Three of the others are wired and kill whoever opens them, two pour water on all of you for a while, and two are empty.",
    "Your sealed note tells you the truth about one box. It's wired, or there's a key in it.",
    "You've each got one match, to see into one box without opening it.",
    "If there's only one of you left alive, that one walks out too. You don't have long. If you're all still in here when your time runs out, you all die.",
  ],
  begins,
  is: (table, who) => [note.is(table, who), table.more.looked[who] ? "match used" : "match not used"],
  says: (table, who, action) => (action === "look_in" ? `You look into box ${table.more.looked[who]}. ${found(table, table.more.looked[who], who)}` : note.says(table, who, action)),
  knows: (table, who) => { const box = table.more.looked[who]; return [...note.knows(table, who), ...(box ? [`You looked into box ${box} with your match. ${found(table, box, who)}`] : [])]; },
  page: (table, who) => { const box = table.more.notes[who]; return table.more.paging.includes(who) ? [what(table, box) === "key" ? "There's a key in" : "This one's wired", `box ${box}`] : null; },
  seen: (table, who) => { const box = table.more.looked[who]; return box ? [String(box), what(table, box), whose(table, box) ?? "", found(table, box, who)] : null; },
  /* What someone knows about each of them. Anyone watching from outside knows it all. */
  hints: (table, who) => {
    const { more } = table;
    return more.boxes.map((has, i) => {
      const box = i + 1, open = more.lifted.find((one) => one.box === box), seen = Object.keys(more.looked).filter((name) => name !== who && more.looked[name] === box), hands = Object.keys(table.over).filter((name) => name !== who && table.over[name] === box), it = is(has, whose(table, box), who);
      if (open) return `${open.who === who ? "you" : open.who} opened it: ${it}`;
      return [!who ? it : more.looked[who] === box ? `you looked: ${it}` : more.opened.includes(who) && more.notes[who] === box ? `your sealed note: ${has === "key" ? "there's a key in it" : it}` : "", seen.length ? `${seen.join(" and ")} looked inside` : "", hands.length ? `${hands.join(" and ")} reaching for it` : ""].filter(Boolean).join(", ");
    });
  },
  /* For once it's over. */
  was: ({ more }) => {
    const list = (all: (string | number)[]) => `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`, at = (has: What) => list(more.boxes.flatMap((one, i) => (one === has ? [i + 1] : [])));
    return `${list(Object.entries(more.keys).map(([name, box], i) => `${name}'s ${i ? "" : "key was "}in ${i ? "" : "box "}${box}`))}. ${at("wired")} were wired, and ${at("water")} set the water off.${more.boxes.filter((has) => has === "empty").length > 2 ? " There was never a key for everyone." : ""}`;
  },
  told: (one, you) => {
    const { who, their, does } = saying(one, you);
    switch (one.kind) {
      // Only once it's over, or to someone outside the room.
      case "look_in": return `${who} ${does("light")} ${their} match and ${does("look")} into box ${one.box}.${you ? "" : ` ${one.secret}`}`;
      case "open": return `${who} ${does("open")} box ${one.box}. ${says(one.has as What, one.owner as string | undefined, you)}`;
      default: return sealedTold(one, you) ?? floodTold(one, you);
    }
  },
  takes: { look_in: 4200, open: 2600, ...SEALED_MS, ...FLOOD_MS },
  round: (table, number, random) => flood(boxes, table, number, random),
  place, feels,
  view: (table) => ({ water: table.more.water, lifted: table.more.lifted.map(({ box }) => ({ box, has: what(table, box), owner: whose(table, box) })), looked: table.more.looked, ...note.view(table) }),
  over: (table) => alive(table).length < 2,
  won: "Your chain falls open. You're the last one standing.",
};
