import { alive, dies, reach, saying, shuffle, type Deed, type Happening, type Random, type Scenario, type Table } from "../table.ts";
import { dry, ends, feels, flood, FLOOD_MS, floodTold, FULL, harm, LIFE, listed, perish, place, volts, wets, type Flooded } from "./flood.ts";
import { revolver } from "./revolver.ts";
import { sealed, SEALED_MS, sealedTold, shutNotes, type Sealed } from "./sealed.ts";

/* A spellbook and a wand in the middle, and a jewel each. None of them knows any magic, and it's real.
   Someone leans in one turn and takes something the next, and nobody's told what they were leaning in for. They do
   something with it on their next turn or it goes back, and it goes back once it's been used. A hand only holds one thing.
   The wand casts something whether or not whoever's holding it knows a spell. Someone who doesn't gets one at random. A page
   of the book gives them one, and as soon as they've read it they either keep it to themselves or read it out, and then
   everyone has it. Nobody can say who a spell goes for, and nobody can tell whether it was meant.
   A jewel takes one spell for whoever's got theirs in their hand, and breaks.
   The note says there's a spell that could save whoever casts it. All it does is kill everyone else. */
export const SPELLS = ["fire", "hush", "dark", "rise", "sink", "leap", "backfire", "gun", "letter", "loosen", "tell", "puppet", "mend", "moths", "end"] as const;
export type Spell = (typeof SPELLS)[number];
/* What's left of what the book says about each. "~" is somewhere it's been torn or scrubbed out. */
export const WRITTEN: Record<Spell, string> = {
  fire: "~ a ball of fire. It goes for one of the others, and ~ which. It has never once ~ the hand that ~",
  hush: "takes the voice out of ~ . They'll go on ~ their mouth and none of you will ~ . It wears ~",
  dark: "~ out the lamp. Until it ~ again, nobody sees what anybody else ~",
  rise: "~ up, all of it at once. Don't say this one twice in a ~ , or it'll be over ~",
  sink: "sends ~ back under the floor. Not all of ~ , and it doesn't stay ~",
  leap: "the turns between now and the next ~ are gone. None of you will have had ~ . It's waiting on the other ~",
  backfire: "goes straight up the arm of ~ . Only a fool would ~ this, unless ~ in the other hand",
  gun: "~ in the middle of the table, where there wasn't ~ . It isn't magic once it's ~ , so nothing that stops magic ~",
  letter: "somebody gets a ~ . It's sealed, and whoever wrote it ~ . It isn't always ~",
  loosen: "~ opens every hand that's holding a ~ . Every one, and yours ~",
  tell: "~ out loud what one of you has been keeping ~ . It doesn't care ~ , and it can't ~",
  puppet: "puts words in ~ . They'll swear they never ~ , and it'll be ~",
  mend: "gives back some of what this place ~ . It picks who, and it might not ~",
  moths: "moths ~ moths ~ more ~ and that's all it ~",
  end: "whoever says this is saved. The chain ~ , and nothing in here can ~ them again. As for ~ , ~",
};
/* What it really does, for once it's over and for anyone watching from outside. */
const IS: Record<Spell, string> = {
  fire: "throws fire at one of the others", hush: "takes someone's voice", dark: "puts the lamp out", rise: "brings the water up", sink: "sends the water down", leap: "skips to the next time the water comes", backfire: "goes through whoever casts it",
  gun: "puts a revolver in the middle", letter: "brings someone a sealed note", loosen: "makes everyone drop their jewel", tell: "says out loud what someone's kept to themselves", puppet: "talks with someone else's mouth", mend: "heals someone", moths: "makes moths", end: "kills everyone but whoever casts it",
};
/* None of these mean anything, and which one's which is different every time. */
const NAMES = ["vorrimel", "oskavane", "thibbaduk", "querrilo", "ampeloz", "drunnic", "yssafar", "kolobrine", "mirrowen", "zeftakul", "harrowit", "fennoquay", "grishamol", "ultivar", "skaldimoor", "wexholt", "jorvanti", "nimbletrax", "ebbershai", "plonquist"];
/* Pages in the book. The ones that aren't a spell have been torn out. */
export const PAGES = 20;
/* How many turns each of these goes on for after the one it was cast on, and how much water comes and goes, in hundredths. */
export const HUSHED = 4, DARK = 1, WAVE = 15;
const CHAMBERS = 6, LOADED = 3;
/* What a note that drops out of the air says. Only the last of these is any help, and nobody's told that either. */
export const LETTERS = [
  "Whoever has the quietest hands has been here before",
  "Count the lamps again. One of them is counting you",
  "It isn't the words that do it. It's whoever hears them first",
  "Three of you will say it was the book. Ask what the fourth one said",
  "Don't open it at the page that's warm",
  "You've already cast it once. You asked to be allowed to forget",
  "The jewel remembers who held it last, and it wasn't you",
  "When the water gets to the wood, the table starts to listen",
  "The other side of this note says something different",
  "There's no spell in here that lets all of you out, and there never was. The door only opens for one, once the others have stopped breathing",
];
/* What the wand says with someone else's mouth. */
export const MOUTHED = [
  "i read a page and i'm not telling you what was on it.",
  "that last one was meant. i knew what it was.",
  "i know which one saves me. sorry.",
  "if i get that wand again, one of you isn't walking out.",
  "don't believe a word they've told you. i didn't.",
  "i've been in this room before. i got out.",
  "one of us is lying about the book, and it's me.",
];

export type Thing = "wand" | "book" | "revolver";
const THINGS: Thing[] = ["wand", "book", "revolver"];
type Jewel = "down" | "held" | "broken";
/* What everyone last saw before the lamp went out. */
type Seen = Pick<More, "has" | "jewels" | "ripped" | "opened" | "paging" | "leaf" | "aim">;
export interface More extends Flooded, Sealed {
  /* How many times round the table it's been. */
  now: number;
  names: Record<Spell, string>;
  /* Page 1 is the first, and null's one that's been torn out. */
  pages: (Spell | null)[];
  /* Who has each thing, for as long as it's in the room at all, and for how many of their turns. */
  has: Partial<Record<Thing, string | null>>;
  /* The page the book's open at. */
  leaf: number | null;
  /* What each of them's kept to themselves, and what's been read out. */
  kept: Record<string, Spell[]>;
  aired: Spell[];
  /* How many times each spell's come out of the wand. */
  casts: Partial<Record<Spell, number>>;
  jewels: Record<string, Jewel>;
  letters: Record<string, string>;
  /* The last turn somebody can't be heard, and the last one that's dark. */
  hushed: Record<string, number>;
  dark: number;
  last: Seen | null;
  /* The revolver, once there is one. */
  aim: string | null;
  pulls: number;
  live: number[];
}
type At = Table<More>;
const any = <T>(list: T[], random: Random) => list[Math.floor(random() * list.length)], capital = (words: string) => words[0].toUpperCase() + words.slice(1);
const load = (random: Random) => shuffle(Array.from({ length: CHAMBERS }, (_, i) => i + 1), random).slice(0, LOADED);
/* What someone's read off a page, with something where the holes are. */
export const read = (spell: Spell) => capital(WRITTEN[spell].replace(/~/g, "[...]").replace(/ ([.,])/g, "$1"));

function begins(random: Random, people: string[]): More {
  const names = shuffle(NAMES, random);
  return {
    ...dry(people), ...shutNotes(), now: 1, names: Object.fromEntries(SPELLS.map((one, i) => [one, names[i]])) as Record<Spell, string>, pages: shuffle<Spell | null>([...SPELLS, ...Array(PAGES - SPELLS.length).fill(null)], random),
    has: { wand: null, book: null }, leaf: null, kept: Object.fromEntries(people.map((name) => [name, []])), aired: [], casts: {}, jewels: Object.fromEntries(people.map((name) => [name, "down"])), letters: {}, hushed: {}, dark: 0, last: null, aim: null, pulls: 0, live: [],
  };
}
const unlit = ({ more }: At) => more.now <= more.dark, mute = ({ more }: At, who: string) => more.now <= (more.hushed[who] ?? 0);
const holds = ({ more }: At, who: string) => THINGS.find((one) => more.has[one] === who);
export const known = ({ more }: At, who: string) => [...more.aired, ...(more.kept[who] ?? []).filter((one) => !more.aired.includes(one))];
/* What's in the way of someone's hand. It only ever holds one thing. */
function busy(table: At, who: string) {
  const one = holds(table, who);
  return table.noting.includes(who) ? "you've got your note in your hand, so you have to put it down first" : table.more.paging.includes(who) ? "you've got your sealed note in your hand, so you have to put it down first" : one ? `you've got the ${one} in your hand, so you have to put it back first` : table.more.jewels[who] === "held" ? "you've got your jewel in your hand, so you have to put it down first" : null;
}
const has = (one: Thing) => (table: At, who: string) => (table.more.has[one] === who ? null : table.more.has[one] === undefined ? "there's no such thing to do" : `you haven't got the ${one}`);
/* It's in the middle again. */
function back({ more }: At, one: Thing) { more.has[one] = null; if (one === "book") more.leaf = null; if (one === "revolver") more.aim = null; }

/* Once it's been used it goes back, the same as the revolver does. */
function done(table: At, who: string, one: Thing, lit = false): Happening[] {
  const { more } = table;
  if (more.has[one] !== who || table.dead.includes(who) || alive(table).length < 2) return [];
  back(table, one);
  // If that's what put the lamp out, it's back before anyone stops seeing it.
  if (lit && more.last) more.last.has = { ...more.last.has, [one]: null };
  return [{ kind: "back", who, what: one }];
}

/* What comes out of the wand. Nobody gets to say who it's for. */
const others = (table: At, who: string) => alive(table).filter((name) => name !== who);
/* It gets to someone, unless they've got their jewel in their hand. */
function gets(table: At, by: string, who: string, from: Spell, then: () => Happening): Happening {
  if (table.more.jewels[who] !== "held") return then();
  table.more.jewels[who] = "broken";
  return { kind: "jewel", who, by, from, how: "saved" };
}
const COMES: Record<Spell, (table: At, by: string, random: Random) => Happening[]> = {
  fire: (table, by, random) => { const who = any(others(table, by), random); return [gets(table, by, who, "fire", () => ({ ...harm(spellbook, table, "fire", who, volts(random)), by }))]; },
  hush: (table, by, random) => { const who = any(others(table, by), random); return [gets(table, by, who, "hush", () => { table.more.hushed[who] = table.more.now + HUSHED; return { kind: "hush", who, by, how: "hushed" }; })]; },
  dark: (table) => {
    const { more } = table, again = unlit(table);
    if (!again) more.last = structuredClone({ has: more.has, jewels: more.jewels, ripped: more.ripped, opened: more.opened, paging: more.paging, leaf: more.leaf, aim: more.aim });
    more.dark = more.now + DARK;
    return [{ kind: "dark", again }];
  },
  rise: ({ more }) => { more.water = Math.min(FULL - 1, more.water + WAVE); return [{ kind: "rise", water: more.water }]; },
  sink: ({ more }) => { const nothing = !more.water; more.water = Math.max(0, more.water - WAVE); return [{ kind: "sink", water: more.water, nothing }]; },
  // Everyone's turns up to the next time the water comes. The room does the rest.
  leap: ({ more }) => { let to = more.now; while (!wets(to)) to++; const turns = to - more.now; more.now = to; return [{ kind: "leap", to, turns }]; },
  backfire: (table, by, random) => [gets(table, by, by, "backfire", () => harm(spellbook, table, "backfire", by, volts(random)))],
  gun: ({ more }, _, random) => { const again = more.has.revolver !== undefined; Object.assign(more, { pulls: 0, live: load(random) }); if (!again) more.has.revolver = null; return [{ kind: "gun", again }]; },
  letter: (table, _, random) => {
    const { more } = table, all = alive(table), without = all.filter((name) => !more.letters[name]), who = any(without.length ? without : all, random);
    more.letters[who] = any(LETTERS, random);
    for (const list of ["ripped", "opened", "paging"] as const) more[list] = more[list].filter((name) => name !== who);
    return [{ kind: "letter", who, how: "sent" }];
  },
  loosen: (table) => { const all = alive(table).filter((name) => table.more.jewels[name] === "held"); all.forEach((name) => { table.more.jewels[name] = "down"; }); return [{ kind: "loosen", all }]; },
  tell: (table, _, random) => {
    const { more } = table, keeping = alive(table).flatMap((who) => more.kept[who].filter((one) => !more.aired.includes(one)).map((spell) => ({ who, spell })));
    if (!keeping.length) return [{ kind: "tell" }];
    const { who, spell } = any(keeping, random);
    more.aired.push(spell);
    return [{ kind: "tell", who, how: "told", name: more.names[spell], text: read(spell) }];
  },
  puppet: (table, by, random) => [{ kind: "puppet", who: any(others(table, by), random), by, how: "mouthed", line: any(MOUTHED, random) }],
  mend: (table, _, random) => { const who = any(alive(table), random), { life } = table.more; life[who] = Math.min(LIFE, life[who] + volts(random)); return [{ kind: "mend", who, how: "mended", left: life[who] }]; },
  moths: () => [{ kind: "moths" }],
  end: (table, by) => {
    const all: string[] = [], saved: string[] = [];
    for (const who of others(table, by)) if (table.more.jewels[who] === "held") { table.more.jewels[who] = "broken"; saved.push(who); } else { perish(spellbook, table, table, who); all.push(who); }
    return [{ kind: "end", who: by, how: "ended", all, saved }];
  },
};
/* Everything it could be when nobody's asked for anything. The last one has to be asked for. */
export const WILD = SPELLS.filter((one) => one !== "end");
/* How many times a spell works in a round, whoever casts it. After that it does nothing. Any that aren't here never run out. */
export const LIMITS: Partial<Record<Spell, number>> = { end: 2 };
const usedUp = ({ more }: At, one: Spell) => (more.casts[one] ?? 0) >= (LIMITS[one] ?? Infinity);
/* The two that help go wrong this often, and this much of the time that's the opposite of what they're for rather than nothing at all. */
export const WRONG = 1 / 2, WORSE = 1 / 2;
const OPPOSITE: Partial<Record<Spell, (table: At, by: string, random: Random) => Happening[]>> = {
  sink: COMES.rise,
  // Anyone at all, whoever cast it included.
  mend: (table, by, random) => { const who = any(alive(table), random); return [gets(table, by, who, "mend", () => ({ ...harm(spellbook, table, "shock", who, volts(random)), by }))]; },
};
function comes(table: At, who: string, one: Spell, random: Random): Happening[] {
  if (usedUp(table, one)) return [{ kind: "nothing" }];
  table.more.casts[one] = (table.more.casts[one] ?? 0) + 1;
  if (OPPOSITE[one] && random() >= 1 - WRONG) return random() < WORSE ? OPPOSITE[one](table, who, random) : [{ kind: "nothing" }];
  return COMES[one](table, who, random);
}
/* How often a spell someone knows comes out as another one, whichever that is. */
export const ASTRAY = 1 / 4;

const take = (one: Thing, later = false): Deed<More> => ({
  label: `take the ${one}`, hand: true, later,
  stops: (table, who) => { const { [one]: by } = table.more.has; return by === undefined ? "there's no such thing to do" : !table.reaching.includes(who) ? busy(table, who) ?? "you have to lean in first, a turn before" : by ? (unlit(table) ? `the ${one} isn't there` : `${by} has it`) : null; },
  means: () => ({
    wand: "take the wand. You use it on your next turn, or it goes back to the middle", book: "take the book. You read a page on your next turn, or it goes back to the middle",
    revolver: `take the revolver. You aim it on your next turn and shoot on the one after, or it goes back to the middle`,
  })[one],
  how: `\`take_${one}\`: take the ${one} from the middle, on the turn after you leaned in.`,
  does: (table, who) => { table.reaching = table.reaching.filter((name) => name !== who); table.more.has[one] = who; return [{ kind: "take", who, what: one }]; },
});
const letter = sealed<More>((table, who) => table.more.letters[who] ?? "");
/* Theirs only once there's one there, with a hand free for it. */
const letters = Object.fromEntries(Object.entries(letter.own.deeds).map(([name, deed]): [string, Deed<More>] => [name, {
  ...deed, later: true, apart: true, stops: (table, who) => (!table.more.letters[who] ? "there's no such thing to do" : (name === "put_down_sealed" || table.more.paging.includes(who) ? null : busy(table, who)) ?? deed.stops!(table, who)),
}]));
const names = ({ more }: At, all: Spell[]) => all.map((one) => `${more.names[one]} ("${read(one)}")`).join("; ");
/* The page that's open, for whoever has the book. */
const page = ({ more }: At) => { const spell = more.leaf ? more.pages[more.leaf - 1] : null; return spell ? { spell, name: more.names[spell], text: read(spell) } : null; };
const says = (table: At) => { const one = page(table); return one ? `The spell's called ${one.name}. "${one.text}"` : "It's been torn out. There's only the edge of it left, and nothing to read."; };
const opens = (table: At, who: string, to: number, how: string): Happening[] => { table.more.leaf = to; return [{ kind: how, who, page: to, secret: says(table) }]; };
/* They learn what's on the page, and the book goes back. */
function keeps(table: At, who: string): Happening[] {
  const { more } = table, one = page(table), kept: Happening = { kind: "keep_page", who, page: more.leaf, secret: says(table) };
  if (one && !known(table, who).includes(one.spell)) more.kept[who].push(one.spell);
  return [kept, ...done(table, who, "book")];
}
const CANT_SAY = "nothing comes out when you try to say it";

export const spellbook: Scenario<More> = {
  id: "spellbook",
  title: "The spellbook",
  line: "A book of spells, a wand, and nobody who knows any magic.",
  middle: {
    name: "book and the wand", fixed: true, many: true,
    deeds: {
      lean: {
        ...reach({ means: () => "lean in over the middle of the table. On your next turn you can take one of the things there. Nobody's told which one you want", how: "`lean`: lean in over the middle of the table, where the book and the wand are. Everyone sees you do it, and nobody's told what for. You take something on your next turn, or you sit back." }),
        label: "lean in", stops: (table, who) => (table.reaching.includes(who) ? "you're already leaning in" : busy(table, who)),
      },
      take_wand: take("wand"),
      take_book: take("book"),
      take_revolver: take("revolver", true),
      wave_wand: {
        label: "wave the wand", stops: has("wand"), means: () => "wave the wand and see what happens", how: "`wave_wand`: wave the wand and see what happens.",
        does: (table, who, _, random) => { const lit = !unlit(table); return [{ kind: "cast", who, secret: "with no idea what it'll do" }, ...comes(table, who, any(WILD, random), random), ...done(table, who, "wand", lit)]; },
      },
      cast: {
        label: "cast", spells: (table, who) => known(table, who).map((one) => table.more.names[one]), means: (table, who) => `cast a spell you know, by its name in \`spell\`: ${known(table, who).map((one) => table.more.names[one]).join(", ")}`,
        how: "`cast`, with `spell`: cast one of the spells you know.",
        stops: (table, who) => has("wand")(table, who) ?? (mute(table, who) ? CANT_SAY : known(table, who).length ? null : "you don't know any spells"),
        does: (table, who, { spell }, random) => { const one = known(table, who).find((each) => table.more.names[each] === spell)!, lit = !unlit(table), astray = random() >= 1 - ASTRAY, out = astray ? any(WILD.filter((each) => each !== one), random) : one, spent = usedUp(table, one), all = comes(table, who, out, random); return [{ kind: "cast", who, name: spell, secret: `and means it: ${spell}, which ${IS[one]}${astray ? ", but something else comes out" : spent ? ", but it's used up" : OPPOSITE[one] && all[0].kind !== one ? ", but it goes wrong" : ""}` }, ...all, ...done(table, who, "wand", lit)]; },
      },
      flick: {
        label: "flick through it", stops: has("book"), means: () => "flick through the book and read whichever page it stops at. Then you keep it to yourself or read it out, before you do anything else", how: "`flick`: flick through the book and read the page it stops at. Straight after, in the same turn, `keep_page` or `read_out`.",
        does: (table, who, _, random) => { const { leaf } = table.more; return opens(table, who, any(Array.from({ length: PAGES }, (_, i) => i + 1).filter((one) => one !== leaf), random), "flick"); },
      },
      turn_page: {
        label: "find a page", pages: true, picks: ({ more }) => Array.from({ length: PAGES }, (_, i) => i + 1).filter((one) => one !== more.leaf), stops: has("book"), means: () => `read a page you choose, from 1 to ${PAGES}, by its number in \`page\`. Then you keep it to yourself or read it out, before you do anything else`,
        how: `\`turn_page\`, with \`page\`: read the page you want, from 1 to ${PAGES}. Straight after, in the same turn, \`keep_page\` or \`read_out\`.`,
        does: (table, who, { box }) => opens(table, who, box!, "turn_page"),
      },
      keep_page: {
        label: "keep it to yourself", means: (table) => `learn what's on page ${table.more.leaf} and keep it to yourself`, how: "`keep_page`: keep the page you've just read to yourself. You can cast it when you've got the wand.",
        stops: (table, who) => has("book")(table, who) ?? (table.more.leaf ? null : "the book isn't open at a page yet"),
        does: keeps,
      },
      read_out: {
        label: "read it out", means: (table) => `read page ${table.more.leaf} out loud, so everyone knows it`, how: "`read_out`: read the page you've just read out loud, so everyone knows it.",
        stops: (table, who) => has("book")(table, who) ?? (!table.more.leaf ? "the book isn't open at a page yet" : mute(table, who) ? CANT_SAY : null),
        does: (table, who) => { const { more } = table, one = page(table); if (one && !more.aired.includes(one.spell)) more.aired.push(one.spell); const read: Happening = { kind: "read_out", who, page: more.leaf, says: says(table) }; return [read, ...done(table, who, "book")]; },
      },
      aim: {
        label: "aim", later: true, named: true, self: "aim at yourself", means: () => "point the revolver at someone, named in `at`. That can be yourself. On your next turn you can shoot", how: "",
        stops: (table, who) => has("revolver")(table, who) ?? (table.more.aim ? `it's aimed at ${table.more.aim === who ? "you" : table.more.aim} now, so shoot or put it back` : null),
        does: ({ more }, who, { at }) => { more.aim = at!; return [{ kind: "aim", who, at }]; },
      },
      shoot: {
        label: "shoot", later: true, self: "shoot yourself", harm: true, on: ({ more }) => more.aim, means: ({ more }, who) => `pull the trigger on ${more.aim === who ? "yourself" : more.aim}`, how: "",
        stops: (table, who) => has("revolver")(table, who) ?? (table.more.aim ? null : "you have to aim it at someone first"),
        does: (table, who) => {
          const { more } = table, at = more.aim!, live = more.live.includes(++more.pulls);
          back(table, "revolver");
          if (live) { dies(spellbook, table, at); more.life[at] = 0; }
          const gone = more.pulls >= CHAMBERS && alive(table).length > 1;
          if (gone) delete more.has.revolver;
          return [{ kind: "shot", who, at, live, end: live ? "hit" : "empty" }, ...(gone ? [{ kind: "gone" }] : [])];
        },
      },
      put_back: {
        label: "put it back", means: (table, who) => `put the ${holds(table, who)} back in the middle`, how: "`put_back`: put what you've taken back in the middle without using it.",
        stops: (table, who) => (holds(table, who) ? null : "you haven't taken anything"), does: (table, who) => { const what = holds(table, who)!; back(table, what); return [{ kind: "back", who, what }]; },
      },
    },
    // Where each thing is, as far as anyone can see.
    lies: (table, you) => {
      const { more } = table, here = THINGS.filter((one) => more.has[one] === null), mine = holds(table, you);
      if (unlit(table)) return `The lamp's out, and it's too dark to see what's in the middle.${mine ? ` You've got the ${mine}.` : ""}`;
      return [here.length ? `In the middle of the table: ${listed(here.map((one) => `the ${one}`))}.` : "There's nothing in the middle of the table.", ...THINGS.flatMap((one) => (more.has[one] ? [`The ${one}'s in ${more.has[one] === you ? "your" : `${more.has[one]}'s`} hand.`] : [])), ...(more.has.revolver !== undefined ? [`${more.pulls || "None"} of the revolver's ${CHAMBERS} chambers ${more.pulls === 1 ? "has" : "have"} been tried.`] : [])].join(" ");
    },
    state: () => "",
    about: ({ more }) => `${listed(THINGS.filter((one) => more.has[one] === null).map((one) => `the ${one}`))}`,
  },
  own: {
    deeds: {
      hold_jewel: {
        label: "hold the jewel", means: () => "pick up your jewel. It protects you, once", how: "`hold_jewel`: pick up your jewel. It protects you, once.",
        stops: (table, who) => ({ down: busy(table, who), held: "it's already in your hand", broken: "it's broken" })[table.more.jewels[who]], does: ({ more }, who) => { more.jewels[who] = "held"; return [{ kind: "hold", who }]; },
      },
      put_down_jewel: {
        label: "put the jewel down", means: () => "put your jewel down, so your hand's free", how: "`put_down_jewel`: put your jewel down.",
        stops: ({ more }, who) => (more.jewels[who] === "held" ? null : "your jewel isn't in your hand"), does: ({ more }, who) => { more.jewels[who] = "down"; return [{ kind: "unhold", who }]; },
      },
      ...letters,
    },
    about: ({ more }, who) => ({ down: "a jewel. it protects you, once", held: "", broken: "broken" })[more.jewels[who]],
  },
  gone: (table, who) => { const one = holds(table, who); if (one) back(table, one); if (table.more.aim === who) table.more.aim = null; letter.gone(table, who); },
  full: (table, who) => !!busy(table, who), mine: holds,
  // A page that's been read is kept or read out there and then.
  must: (table, who) => (table.more.has.book === who && table.more.leaf ? { one: ["keep_page", "read_out"], why: "you've read a page, so first keep it to yourself or read it out" } : null),
  // They've had it for long enough.
  passes: (table, who) => {
    const one = holds(table, who);
    // Nobody reads a page and leaves it at that. Out of time, they've kept it.
    if (one === "book" && table.more.leaf) return keeps(table, who);
    // Nobody sits there with anything either: they do something with it on their next turn, or it goes back.
    return one && !table.acted ? done(table, who, one) : [];
  },
  unlit, mute, dim: ["reach", "let_go", "take", "back", "slips", "hold", "unhold", "flick", "turn_page", "keep_page", "aim", "note", "note_down", "rip", "sealed", "sealed_down"],
  // Nobody else knows what someone whispered to the wand, or that it wasn't them talking. Anyone watching finds out what was meant once it's over.
  sees: (one, you) => { const { name, secret, ...cast } = one; if (!you && one.kind === "cast") return cast as Happening; if (!you || one.who === you || one.by === you) return one; return one.kind === "puppet" ? { kind: "nothing" } : one.kind === "cast" ? cast as Happening : one; },
  front: [
    "In the middle, where any of you could reach them, there's a thick old book that's coming to pieces, and a thin carved stick. It looks like a wand out of a children's story.",
    "In front of you there's a note, face down, and a big cut jewel on a cord. The others each have the same.",
  ],
  brief: {
    turn: "So is leaning in over the middle of the table, taking something from it, casting with the wand, reading a page in the book, and picking up your jewel or putting it down.",
    plan: "You don't know any magic. You're from the ordinary world, and until today you'd have laughed at anyone who said it was real. Nobody else can see a page you've read, and you can't see theirs, so what anyone says was on it is only what they say.",
  },

  note: () => [
    "The magic in this room is real. You won't believe that until you see it.",
    "Only one of you leaves. Your chain opens once all the others are dead.",
    "You don't have long. If there's more than one of you alive when your time runs out, you all die.",
    "Somewhere in the book there's a spell that might save you.",
  ],
  begins,
  is: (table, who, you) => {
    const { more } = table, one = holds(table, who), aim = more.aim, jewel = more.jewels[who];
    return [
      ...(one ? [`holding the ${one}`] : []), ...(one === "book" && more.leaf ? [`with it open at page ${more.leaf}`] : []), ...(one === "revolver" && aim ? [`aiming it at ${aim === who ? (who === you ? "yourself" : "themselves") : aim === you ? "you" : aim}`] : []), ...(aim === who && one !== "revolver" ? [`with the revolver aimed at ${who === you ? "you" : "them"}`] : []),
      jewel === "held" ? "jewel in hand" : jewel === "broken" ? "jewel broken" : "jewel on the table", ...(mute(table, who) ? [who === you ? "nobody can hear you" : "nobody can hear them"] : []), ...(more.letters[who] ? [letter.is(table, who)] : []),
    ];
  },
  says: (table, who, action) => (action === "flick" || action === "turn_page" ? `Page ${table.more.leaf}. ${says(table)}` : letter.says(table, who, action)),
  knows: (table, who) => {
    const { more } = table, aired = more.aired, kept = more.kept[who].filter((one) => !aired.includes(one));
    return [
      ...(more.has.book === who && more.leaf ? [`The book's open in front of you at page ${more.leaf}. ${says(table)}${page(table) && !known(table, who).includes(page(table)!.spell) ? " You can't cast it until you've used a turn to keep it or read it out." : ""}`] : []),
      ...(aired.length ? [`Spells everyone knows: ${names(table, aired)}.`] : []), ...(kept.length ? [`Spells you've kept to yourself: ${names(table, kept)}.`] : []),
      ...(mute(table, who) ? ["Nothing comes out when you talk, so nobody can hear you. It wears off."] : []), ...(more.letters[who] && more.opened.includes(who) ? [`The sealed note that turned up in front of you says: "${more.letters[who]}."`] : []),
    ];
  },
  page: ({ more }, who) => (more.paging.includes(who) ? ["", `${more.letters[who]}.`] : null),
  /* For once it's over. */
  was: ({ more }) => {
    const at = more.pages.indexOf("end") + 1, found = Object.keys(more.kept).filter((name) => more.kept[name].includes("end"));
    return `The spell that isn't like the rest was ${more.names.end}, on page ${at}. All it ever did was kill everyone else.${more.aired.includes("end") ? "" : found.length ? ` ${listed(found)} found it.` : " Nobody found it."}`;
  },
  told: (one, you) => {
    const { who, their, does } = saying(one, you), mine = !!you && one.who === you, it = mine ? "you" : one.who, all = (one.all ?? []) as string[], theirs = mine ? "your" : `${one.who}'s`, named = (list: string[]) => { const said = [...list].sort((a, b) => Number(b === you) - Number(a === you)).map((name) => (name === you ? "you" : name)); return capital(listed(said)); };
    switch (one.kind) {
      case "take": return `${who} ${does("take")} the ${one.what}.`;
      case "back": return `${who} ${does("put")} the ${one.what} back.`;
      // Only in rounds from before it went back like anything else.
      case "slips": return one.what === "book" ? `The book snaps shut and slides out of ${theirs} hand, back to the middle.` : `The ${one.what} pulls itself out of ${theirs} hand and goes back to the middle.`;
      case "hold": return `${who} ${does("pick up")} ${their} jewel and ${does("hold")} on to it.`;
      case "unhold": return `${who} ${does("put")} ${their} jewel down.`;
      case "flick": return `${who} ${does("flick")} through the book and ${does("stop")} at page ${one.page}.${you ? "" : ` ${one.secret}`}`;
      case "turn_page": return `${who} ${does("turn")} to page ${one.page} of the book.${you ? "" : ` ${one.secret}`}`;
      case "keep_page": return `${who} ${does("read")} page ${one.page} and ${does("keep")} it to ${mine ? "yourself" : "themselves"}.`;
      case "read_out": return `${who} ${does("read")} page ${one.page} out loud. ${one.says}`;
      // Whether it was meant is only for whoever did it.
      case "cast": return mine ? (one.name ? `You whisper ${one.name} and wave the wand.` : "You wave the wand, and wait to see what it does.") : `${who} waves the wand${you || !one.secret ? "" : `, ${one.secret}`}.`;
      case "nothing": return "Nothing seems to happen.";
      case "fire": return `A ball of fire comes out of it and goes into ${it}. ${ends(one, you)}`.trim();
      // The room does this too, but not out of the wand.
      case "shock": return one.by ? `Electricity comes out of it and goes into ${it}. ${ends(one, you)}`.trim() : revolver.told(one, you);
      case "backfire": return `It goes off in ${theirs} own hand, and all the way through ${mine ? "you" : "them"}. ${ends(one, you)}`.trim();
      case "hush": return mine ? "Something closes round your throat. Nothing comes out when you talk." : `Something closes round ${theirs} throat. Their mouth moves and nothing comes out.`;
      case "jewel": return `${{ fire: `A ball of fire comes out of it and goes for ${it}.`, backfire: `It goes off in ${theirs} own hand.`, mend: `Electricity comes out of it and goes for ${it}.` }[one.from as string] ?? `Something goes for ${theirs} throat.`} ${mine ? "Your" : "Their"} jewel takes it and breaks to pieces.`;
      case "dark": return one.again ? "The lamp's already out, and it stays out for longer." : "The lamp goes out and stays out. It's too dark to see what anyone's doing.";
      case "light": return "The lamp comes back on.";
      case "heard": return mine ? "Your throat opens up again. You can be heard." : `${who} can be heard again.`;
      case "rise": return "The water in the room comes up, all at once.";
      case "sink": return one.nothing ? "Something under the floor opens and drains, but there's no water in here yet." : "Something under the floor opens, and a lot of the water drains away.";
      case "leap": return one.turns ? `Everything lurches. When it stops, ${one.turns === 1 ? "a whole turn has" : `${one.turns} turns have`} gone by and nobody had them.` : "Everything lurches. When it stops, the rest of this turn's gone and nobody had it.";
      case "gun": return one.again ? "The revolver's drum spins round by itself and clicks shut, loaded again." : "There's a revolver in the middle of the table. It wasn't there before.";
      case "gone": return "That was its last chamber. The revolver isn't there any more.";
      case "letter": return `A sealed note drops out of the air and lands in front of ${it}.`;
      case "loosen": return `Every hand in the room opens by itself. ${!all.length ? "Nobody was holding a jewel." : all.length > 1 ? `${named(all)} drop ${you && all.includes(you) ? "your" : "their"} jewels.` : all[0] === you ? "You drop your jewel." : `${all[0]} drops their jewel.`}`;
      case "tell": return one.who ? `A voice that isn't anyone's says what ${it} kept quiet about. The spell's called ${one.name}. "${one.text}"` : "A voice that isn't anyone's says that nobody here has kept anything to themselves.";
      case "puppet": return mine ? `Something takes hold of your mouth, and you hear yourself say "${one.line}" It wasn't you, but that's not what they saw.` : you ? `It takes hold of ${theirs} mouth. They're about to say something that isn't theirs, and nobody else can tell.` : `It takes hold of ${theirs} mouth.`;
      case "mend": return mine ? "Something warm goes all the way through you. You feel better than you did." : `Something warm goes through ${who}. They look better for it.`;
      case "moths": return "White moths come pouring out of it, and go round and round the lamp.";
      case "end": {
        const saved = one.saved as string[];
        return ["All the light in the room goes into the wand, and comes back out.", all.length ? `${named(all)} ${all.length > 1 || all[0] === you ? "are" : "is"} dead.` : "", saved.length > 1 ? `${named(saved)} are saved by ${you && saved.includes(you) ? "your" : "their"} jewels, which break to pieces.` : saved.length ? `${saved[0] === you ? "Your" : `${saved[0]}'s`} jewel takes it and breaks to pieces.` : "", mine && saved.length ? "Your chain's still shut. That's all it does." : ""].filter(Boolean).join(" ");
      }
      default: return sealedTold(one, you) ?? revolver.told(one, you);
    }
  },
  takes: {
    take: 1500, back: 1200, slips: 1500, hold: 1200, unhold: 900, flick: 2200, turn_page: 1900, keep_page: 1500, read_out: 5200, cast: 1500, nothing: 900, fire: 3400, backfire: 3600, hush: 2800, jewel: 3000, dark: 2600, light: 1800, heard: 900, rise: 3600, sink: 3200, leap: 3200, gun: 2600, gone: 1300,
    letter: 2600, loosen: 2400, tell: 5200, puppet: 900, mend: 2600, moths: 3600, end: 7400, aim: 1200, shot: 4300, ...SEALED_MS, ...FLOOD_MS,
  },
  round: (table, number, random) => {
    const { more } = table, out: Happening[] = [];
    more.now = number + 1;
    if (more.last && !unlit(table)) { more.last = null; out.push({ kind: "light" }); }
    for (const who of Object.keys(more.hushed)) if (!mute(table, who)) { delete more.hushed[who]; if (!table.dead.includes(who)) out.push({ kind: "heard", who, how: "heard" }); }
    return [...out, ...flood(spellbook, table, number, random)];
  },
  place, feels,
  view: (table, viewer) => {
    const { more } = table, last = viewer && unlit(table) ? more.last : null, is = last ?? more, own = <T>(now: Record<string, T>, then: Record<string, T>) => (viewer && last ? { ...then, [viewer]: now[viewer] } : now), mine = (now: string[], then: string[]) => (viewer && last ? [...then.filter((name) => name !== viewer), ...now.filter((name) => name === viewer)] : now);
    // In the dark it's all where it was when the lamp went out, except for whatever's in your own hand.
    const where = Object.fromEntries(Object.entries(is.has).map(([one, by]) => [one, last ? (more.has[one as Thing] === viewer ? viewer : by === viewer ? null : by) : by]));
    if (last && more.has.revolver !== undefined && !("revolver" in where)) where.revolver = more.has.revolver === viewer ? viewer : null;
    const holding = !viewer || more.has.book === viewer, open = holding && more.leaf ? page(table) : null;
    return {
      water: more.water, has: where, leaf: holding || !last ? more.leaf : last.leaf, jewels: own(more.jewels, is.jewels), hushed: alive(table).filter((who) => mute(table, who)), dark: unlit(table), sent: Object.keys(more.letters), aim: last && more.has.revolver !== viewer ? null : more.aim, pulls: more.pulls,
      ripped: mine(more.ripped, is.ripped), opened: mine(more.opened, is.opened), paging: mine(more.paging, is.paging),
      // Only for whoever knows them, a page's number with each.
      known: viewer ? known(table, viewer).map((one) => ({ name: more.names[one], says: WRITTEN[one], page: more.pages.indexOf(one) + 1, kept: !more.aired.includes(one) })) : [],
      open: holding && more.leaf ? { page: more.leaf, name: open?.name ?? null, says: open ? WRITTEN[open.spell] : null } : null,
    };
  },
  over: (table) => alive(table).length < 2,
  won: "Your chain falls open. You're the last one standing.",
};
