/* What's the same whatever's going on in the room: turns round the table, a note on each person's own side, and whatever
   the scenario puts there: something in the middle that's anyone's, and things on each side that are only theirs.

   A turn is one action at most, which happens there and then in front of everyone, and it goes on until they pass it or run
   out of time. What there is, what it does and what it's all for comes from a scenario. */
export type Random = () => number;
export interface Happening { kind: string; who?: string; at?: string; [more: string]: unknown }
export interface Step { action: string; at?: string; code?: string; box?: number; spell?: string }
export interface Table<More = any> {
  people: string[];
  dead: string[];
  /* Whether whoever's turn it is has done their one thing. */
  acted: boolean;
  /* Who's read their note, who has theirs in their hand, whose hands are on the thing in the middle, and who has it. */
  read: string[];
  noting: string[];
  reaching: string[];
  /* Which one that is, when there are several. */
  over: Record<string, number>;
  holder: string | null;
  /* Whatever else the scenario keeps track of. */
  more: More;
}

/* Something you can do with the thing in the middle, or with what's on your own side. */
export interface Deed<More = any> {
  label: string;
  means: (table: Table<More>, who: string) => string;
  how: string;
  /* It needs someone named, or it's already about someone. */
  named?: boolean;
  /* You can do it to yourself, and that's what it's called when you do. */
  self?: string;
  on?: (table: Table<More>) => string | null;
  harm?: boolean;
  /* It needs four digits typing in. */
  code?: boolean;
  /* It needs one of several of them picking, by number. */
  picks?: (table: Table<More>, who: string) => number[];
  /* What those are, if they aren't boxes. */
  pages?: boolean;
  lines?: boolean;
  /* It needs one of these words. */
  spells?: (table: Table<More>, who: string) => string[];
  /* Nobody hears about it until it's there to be done. */
  later?: boolean;
  /* It's done to something of yours that's in its own place, apart from the rest. */
  apart?: boolean;
  /* It's done with a hand that's already on the thing in the middle, or puts one there. Anything else takes the hand away. */
  hand?: boolean;
  /* It's done to the one that hand's on. */
  under?: boolean;
  stops?: (table: Table<More>, who: string, at?: string) => string | null;
  does: (table: Table<More>, who: string, on: { at?: string; code?: string; box?: number; spell?: string }, random: Random) => Happening[];
}
export interface Scenario<More = any> {
  id: string;
  title: string;
  /* What it is, for whoever's choosing. */
  line: string;
  /* What's in the middle, if anything is. It gets picked up to be used, unless it's `fixed` there and gets used where it is. */
  middle?: {
    name: string;
    fixed?: boolean;
    /* There's more than one of them. */
    many?: boolean;
    /* They're all different and each can be taken, so someone leans in and nobody knows what for. This says what's where. */
    lies?: (table: Table<More>, you: string) => string;
    deeds: Record<string, Deed<More>>;
    /* How it is right now, in full and in short, and what happens to it when it leaves someone's hand. */
    state: (table: Table<More>) => string;
    about: (table: Table<More>) => string;
    left?: (table: Table<More>) => void;
  };
  /* What only you can use, on your own side, besides the note, and how it is right now. */
  own?: { deeds: Record<string, Deed<More>>; about: (table: Table<More>, who: string) => string };
  note: (people: number) => string[];
  /* What's in front of someone when they wake up, if it's more than something in the middle and a note. */
  front?: string[];
  /* What there is to know about it from the start: what counts as a turn here, and what to think about. */
  brief: { turn: string; plan: string };
  /* Whether someone's got something of their own in their hand, so there's no room in it for the note. */
  full?: (table: Table<More>, who: string) => boolean;
  /* What they've got from the middle, where there's more than one thing in it. */
  mine?: (table: Table<More>, who: string) => string | undefined;
  /* When there's something they have to settle before anything else, even passing: what they can do about it, and what they're told if they try something else. */
  must?: (table: Table<More>, who: string) => { one: string[]; why: string } | null;
  /* What something they've just done tells them and nobody else, what they've found out so far, what's on a page in
     their hand, a line and then the thing itself, and what they've seen inside something. */
  says?: (table: Table<More>, who: string, action: string) => string | null;
  knows?: (table: Table<More>, who: string) => string[];
  page?: (table: Table<More>, who: string) => string[] | null;
  seen?: (table: Table<More>, who: string) => string[] | null;
  /* What someone knows about each of the things in the middle, if there are several, and how it all was, for once it's over. */
  hints?: (table: Table<More>, who: string | null) => string[];
  was?: (table: Table<More>) => string;
  /* What becomes of anything of theirs when they're gone, and what happens as they pass their turn. */
  gone?: (table: Table<More>, who: string) => void;
  passes?: (table: Table<More>, who: string) => Happening[];
  /* Whether it's too dark to see what anyone else is doing, and which things that goes for. */
  unlit?: (table: Table<More>) => boolean;
  dim?: string[];
  /* Whether nobody can hear them. */
  mute?: (table: Table<More>, who: string) => boolean;
  /* What someone else sees of a thing that isn't what it looks like. */
  sees?: (one: Happening, you: string | null) => Happening;
  begins: (random: Random, people: string[]) => More;
  /* What else there is to say about someone. */
  is?: (table: Table<More>, who: string, you: string) => string[];
  told: (one: Happening, you: string | null) => string;
  /* How long each of its own things takes to happen, in milliseconds. */
  takes: Record<string, number>;
  view: (table: Table<More>, viewer?: string | null) => object;
  /* What happens to the room once everyone's had a turn. `number` is how many times round that makes. */
  round?: (table: Table<More>, number: number, random: Random) => Happening[];
  /* How the room is, for everyone, and how someone feels, which only they know. */
  place?: (table: Table<More>) => string;
  feels?: (table: Table<More>, who: string) => string;
  over: (table: Table<More>) => boolean;
  won: string;
}

export function shuffle<T>(list: T[], random: Random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
export function lay<More>(scenario: Scenario<More>, people: string[], random: Random = Math.random): Table<More> {
  return { people, dead: [], acted: false, read: [], noting: [], reaching: [], over: {}, holder: null, more: scenario.begins(random, people) };
}
export const alive = (table: Table) => table.people.filter((name) => !table.dead.includes(name));
/* Whose turn comes after someone's, going round the table. */
export function after({ people, dead }: Table, who: string) {
  const from = people.indexOf(who);
  return people.map((_, i) => people[(from + 1 + i) % people.length]).find((name) => !dead.includes(name))!;
}

/* What can be done with whatever's in the middle, what's on your own side, and passing. */
export const actions = ({ middle, own }: Scenario) => [...(!middle ? [] : middle.fixed ? Object.keys(middle.deeds) : ["reach", "pick_up", ...Object.keys(middle.deeds), "put_back"]), ...Object.keys(own?.deeds ?? {}), "pick_up_note", "put_down_note", "pass"];
export const deedOf = ({ middle, own }: Pick<Scenario, "middle" | "own">, action: string): Deed | undefined => middle?.deeds[action] ?? own?.deeds[action];
/* A hand on something that stays where it is, for everyone to see a turn before it's used. */
export const reach = <More>({ picks, means, how }: Pick<Deed<More>, "means" | "how" | "picks">): Deed<More> => ({
  label: "reach for it", hand: true, means, how, ...(picks ? { picks: (table, who) => picks(table, who).filter((one) => table.over[who] !== one) } : {}),
  stops: (table, who) => (!picks && table.reaching.includes(who) ? "your hand's already on it" : null),
  does: (table, who, { box }) => { if (!table.reaching.includes(who)) table.reaching.push(who); if (box) table.over[who] = box; return [{ kind: "reach", who, ...(box ? { box } : {}) }]; },
});
export function unhand(table: Table, who: string): Happening { const box = table.over[who]; table.reaching = table.reaching.filter((name) => name !== who); delete table.over[who]; return { kind: "let_go", who, ...(box ? { box } : {}) }; }
/* Someone's gone. Whatever they had in their hands is back where it was. */
export function dies({ middle, gone }: Pick<Scenario, "middle" | "gone">, table: Table, who: string) {
  if (table.dead.includes(who)) return;
  table.dead.push(who);
  table.noting = table.noting.filter((name) => name !== who);
  unhand(table, who);
  if (table.holder === who) { table.holder = null; middle?.left?.(table); }
  gone?.(table, who);
}
/* What someone can do with their turn. */
export function choices({ middle, own, full, must }: Scenario, table: Table, who: string): string[] {
  if (table.dead.includes(who)) return [];
  const able = (deeds: Record<string, Deed> = {}) => Object.keys(deeds).filter((one) => !deeds[one].stops?.(table, who)), first = must?.(table, who);
  if (first) return able(middle?.deeds).filter((one) => first.one.includes(one));
  if (table.acted) return ["pass"];
  const noting = table.noting.includes(who);
  // Your note takes up your hand until you put it down.
  const taking = !middle || middle.fixed || noting ? [] : table.holder === who ? [...able(middle.deeds), "put_back"] : table.holder ? [] : table.reaching.includes(who) ? ["pick_up"] : ["reach"];
  return [...(middle?.fixed ? able(middle.deeds) : taking), ...able(own?.deeds), ...(noting ? ["put_down_note"] : full?.(table, who) ? [] : ["pick_up_note"]), "pass"];
}
export function problem(scenario: Scenario, table: Table, who: string, { action, at, code, box, spell }: Step): string | null {
  const { middle } = scenario, deed = deedOf(scenario, action), { holder } = table;
  if (!choices(scenario, table, who).includes(action)) {
    if (!actions(scenario).includes(action)) return "there's no such thing to do";
    const first = scenario.must?.(table, who);
    if (first && !first.one.includes(action)) return first.why;
    if (table.acted && !first) return "you've already done your one thing this turn, so all that's left is to pass";
    if (action === "put_down_note") return "your note isn't in your hand";
    if (middle?.fixed || !middle || scenario.own?.deeds[action]) return deed?.stops?.(table, who, at) ?? (table.noting.includes(who) ? "your note's already in your hand" : "your hand's full, so you have to put down what's in it first");
    if (table.noting.includes(who)) return action === "pick_up_note" ? "your note's already in your hand" : "you've got your note in your hand, so you have to put it down first";
    if (action === "reach" || action === "pick_up") return holder === who ? `you've already got the ${middle.name}` : holder ? `${holder} has the ${middle.name}` : action === "reach" ? "your hand's already on it" : "you have to reach for it first";
    if (holder !== who) return `you aren't holding the ${middle.name}`;
  }
  if (deed?.code && !/^\d{4}$/.test(code ?? "")) return "it takes four digits, in `code`";
  if (deed?.under && box && box !== table.over[who]) return `your hand's on box ${table.over[who]}, not that one`;
  if (deed?.spells && !deed.spells(table, who).includes(spell ?? "")) return `which one? you know ${deed.spells(table, who).join(", ")}, so give one of those in \`spell\``;
  if (deed?.pages && !deed.picks!(table, who).includes(box!)) return `which page? give its number in \`page\`, from ${Math.min(...deed.picks!(table, who))} to ${Math.max(...deed.picks!(table, who))}`;
  if (deed?.lines && !deed.picks!(table, who).includes(box!)) return `which line? give its number in \`line\`, from 1 to ${deed.picks!(table, who).length}`;
  if (deed?.picks && !deed.picks(table, who).includes(box!)) return `which one? give the number of one that's still shut, in \`box\``;
  if (deed?.named && (!at || (at === who && !deed.self) || !alive(table).includes(at))) return `at whom? name one of the others${deed.self ? ", or yourself" : ""}`;
  return deed?.stops?.(table, who, at) ?? null;
}

/* Someone does one thing. */
export function does(scenario: Scenario, table: Table, who: string, { action, at, code, box, spell }: Step, random: Random = Math.random): Happening[] {
  const { middle } = scenario, out: Happening[] = [], drop = () => { table.holder = null; middle?.left?.(table); out.push({ kind: "put_back", who }); };
  if (!table.acted) {
    // A hand that was on it from last time either picks it up or comes away.
    if (table.reaching.includes(who) && action !== "pick_up" && !deedOf(scenario, action)?.hand) out.push(unhand(table, who));
    // Nobody sits there with it either: they do something with it on their next turn, or it goes back.
    if (table.holder === who && action !== "put_back" && !middle?.deeds[action]) drop();
  }
  if (action !== "pass") table.acted = true;
  const deed = deedOf(scenario, action);
  if (deed) return [...out, ...deed.does(table, who, { at, code, box, spell }, random)];
  switch (action) {
    case "reach": table.reaching.push(who); out.push({ kind: "reach", who }); break;
    case "pick_up": table.holder = who; table.reaching = []; out.push({ kind: "pick_up", who }); break;
    case "put_back": drop(); break;
    case "pick_up_note": table.noting.push(who); if (!table.read.includes(who)) table.read.push(who); out.push({ kind: "note", who }); break;
    case "put_down_note": table.noting = table.noting.filter((name) => name !== who); out.push({ kind: "note_down", who }); break;
    case "pass": out.push({ kind: "pass", who }, ...(scenario.passes?.(table, who) ?? [])); break;
  }
  return out;
}

/* Names and verbs, for saying who did what to whom. */
export function saying(one: Happening, you: string | null) {
  const mine = !!one.who && one.who === you;
  return {
    who: mine ? "You" : one.who ?? "", their: mine ? "your" : "their", at: (name: string) => (name === one.who ? (mine ? "yourself" : "themselves") : name === you ? "you" : name),
    does: (words: string) => (mine ? words : words.replace(/^\w+/, (verb) => (/(s|ch|sh)$/.test(verb) ? `${verb}es` : `${verb}s`))),
  };
}
