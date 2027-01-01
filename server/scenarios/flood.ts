import { alive, dies, saying, type Happening, type Random, type Scenario, type Table } from "../table.ts";

/* The water, and how much anyone can take. It's the same whatever else is going on in the room.
   Every five turns it's poured on one of them, and it stays in the room. Every ten, after that, the light flickers, more
   water gets in, there's something going on outside, a little nearer each time, and the electricity might go through someone.
   It's a hundred turns until the water's over their heads. If they've kept it down for long enough, it's poured every turn. */
export const WET = 5, EVERY = 10, LATE = 150;
/* Whether water comes down at the end of this turn. */
export const wets = (number: number) => number > LATE || number % WET === 0;
/* How much anyone can take, what a pour and a shock take of it, and how much of the room each time fills, in hundredths. */
export const LIFE = 10, POUR = 1, SHOCK = [2, 5], POURED = 4, LEAKED = 2, FULL = 100;
/* The more water there is, the likelier it is that the electricity finds somebody. */
export const shocking = (water: number) => Math.min(.95, .45 + water * .005);
const OUTSIDE = [
  "Somewhere outside the room, a heavy door slams.",
  "Outside, slow footsteps go past on the other side of the wall.",
  "Something heavy is dragged along the other side of the wall.",
  "Something bangs on the outside of the wall, three times.",
  "The footsteps come back, and stop right outside.",
];
/* What everyone has left, which nobody's ever told, and how full the room is. */
export interface Flooded { life: Record<string, number>; water: number }
type How = "hurt" | "half" | "low" | "dead";
const how = (left: number): How => (left <= 0 ? "dead" : left <= LIFE * .3 ? "low" : left <= LIFE / 2 ? "half" : "hurt");
/* What it's like, for whoever it happens to, there and then and afterwards. They never get a number. */
const WARNED: Record<How, string> = {
  hurt: "You're alive, but you can't keep surviving this.",
  half: "You're weaker than you were and slowly getting worse. You can't take much more of this.",
  low: "You're barely holding on. You could go at any moment.",
  dead: "You're dead.",
};
const FEELS: Record<How, string> = { hurt: "You're hurt. You can't keep surviving that.", half: "You're weak, and slowly getting worse.", low: "You're barely holding on. You could go at any moment.", dead: "" };
const DEEP: [number, string][] = [[0, ""], [1, "There's water on the floor."], [15, "The water's up round the table legs."], [40, "The water's most of the way up to the tabletop."], [65, "The water's right under the tabletop."], [78, "The water's over the table and up to your chest."], [90, "The water's up to your chin."]];

export const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
/* "You and Bo are dead.", for whoever it's said to. */
const lost = (names: string[], you: string | null) => { const all = [...names].sort((a, b) => Number(b === you) - Number(a === you)).map((name) => (name === you ? "you" : name)), said = listed(all); return !names.length ? "" : `${said[0].toUpperCase()}${said.slice(1)} ${names.length > 1 || names[0] === you ? "are" : "is"} dead.`; };

export const dry = (people: string[]): Flooded => ({ life: Object.fromEntries(people.map((name) => [name, LIFE])), water: 0 });
/* Whatever it takes to kill them has happened. */
export function perish(scenario: Scenario, { more }: Table<Flooded>, table: Table, who: string) { more.life[who] = 0; dies(scenario, table, who); }
export function harm(scenario: Scenario, table: Table<Flooded>, kind: string, who: string, by: number): Happening {
  const { more } = table;
  more.life[who] -= by;
  if (more.life[who] <= 0) perish(scenario, table, table, who);
  return { kind, who, how: how(more.life[who]), left: Math.max(0, more.life[who]), water: more.water };
}
/* It comes down on everyone at once, or on some of them. */
export function soak(scenario: Scenario, table: Table<Flooded>, all = alive(table)): Happening {
  const { more } = table, some = all.length < alive(table).length;
  more.water = Math.min(FULL - 1, more.water + POURED);
  for (const who of all) { more.life[who] -= POUR; if (more.life[who] <= 0) perish(scenario, table, table, who); }
  return { kind: "soak", all, some, ...after(table, all) };
}
/* How a thing that happened to several of them left each one. */
const after = ({ more, dead }: Table<Flooded>, all: string[]) => ({ dead: all.filter((who) => dead.includes(who)), water: more.water, hows: Object.fromEntries(all.map((who) => [who, how(more.life[who])])), left: Object.fromEntries(all.map((who) => [who, Math.max(0, more.life[who])])) });
/* What a shock takes. */
export const volts = (random: Random) => SHOCK[0] + Math.floor(random() * (SHOCK[1] - SHOCK[0] + 1));
/* The electricity goes through everyone at once. It's worse for some of them than others. */
export function shocks(scenario: Scenario, table: Table<Flooded>, random: Random): Happening {
  const { more } = table, all = alive(table);
  for (const who of all) { more.life[who] -= volts(random); if (more.life[who] <= 0) perish(scenario, table, table, who); }
  return { kind: "shocks", all, ...after(table, all) };
}
/* It comes down on everyone but one of them, and doesn't stop until they're dead. */
export function takes(scenario: Scenario, table: Table<Flooded>, spared: string): Happening {
  const all = alive(table).filter((who) => who !== spared);
  all.forEach((who) => perish(scenario, table, table, who));
  return { kind: "taken", all, for: spared, water: table.more.water };
}
/* The electricity goes through one of them, and doesn't stop until they're dead. */
export function jolt(scenario: Scenario, table: Table<Flooded>, who: string): Happening { perish(scenario, table, table, who); return { kind: "jolt", who, how: "dead", water: table.more.water }; }
/* What happens once everyone's had a turn. Whoever's `spared` isn't somebody it can happen to, and `then` is anything that comes of someone dying of it. */
export function flood(scenario: Scenario, table: Table<Flooded>, number: number, random: Random, { spared = () => false, then = () => [] }: { spared?: (who: string) => boolean; then?: () => Happening[] } = {}): Happening[] {
  if (!wets(number)) return [];
  const { more } = table, out: Happening[] = [], anyone = () => { const left = alive(table).filter((who) => !spared(who)); return left[Math.floor(random() * left.length)]; };
  const hit = (kind: string, by: number) => { out.push(harm(scenario, table, kind, anyone(), by)); const more = then(); out.push(...more); return alive(table).length < 2; };
  const drowns = (): Happening[] => { const all = alive(table); if (more.water < FULL) return []; all.forEach((who) => perish(scenario, table, table, who)); return [{ kind: "full", all, water: more.water }]; };
  more.water += POURED;
  if (hit("pour", POUR)) return out;
  if (number % EVERY) return number > LATE ? [...out, ...drowns()] : out;
  more.water += LEAKED;
  out.push({ kind: "outside", what: Math.min(number / EVERY, OUTSIDE.length) - 1, water: more.water });
  if (random() < shocking(more.water) && hit("shock", volts(random))) return out;
  return [...out, ...drowns()];
}

/* How each of those is told, how long it takes, and how the room and everyone in it is. */
export const ends = (one: Happening, you: string | null) => (!!you && one.who === you ? WARNED[one.how as How] : one.how === "dead" ? `${one.who} is dead.` : "");
export function floodTold(one: Happening, you: string | null): string {
  const { who } = saying(one, you), mine = !!you && one.who === you, then = ends(one, you), all = (one.all ?? []) as string[];
  switch (one.kind) {
    case "outside": return `The light flickers and almost goes out${"water" in one ? ", and more water comes in" : ""}. ${OUTSIDE[one.what as number]}`;
    case "pour": return `Water pours down on ${mine ? "you" : who} from the ceiling, and ${mine ? "you" : "they"} can't breathe until it stops. ${then}`.trim();
    case "shock": return `Electricity comes down through the water and into ${mine ? "you" : who}. ${then}`.trim();
    case "jolt": return `Electricity goes into ${mine ? "you" : who}, and it doesn't stop. ${then}`;
    case "soak": {
      const dead = one.dead as string[], in_ = !!you && all.includes(you), others = dead.filter((name) => name !== you);
      return [one.some ? `Water pours down on ${listed([...(in_ ? ["you"] : []), ...all.filter((name) => name !== you)])} at once, and ${in_ ? "you" : "they"} can't breathe until it stops.` : `Water pours down on all of ${in_ ? "you" : "them"} at once, and nobody can breathe until it stops.`, in_ ? WARNED[(one.hows as Record<string, How>)[you]] : "", lost(others, you)].filter(Boolean).join(" ");
    }
    case "shocks": {
      const dead = one.dead as string[], in_ = !!you && all.includes(you);
      return [`Electricity comes down through the water and into all of ${in_ ? "you" : "them"} at once.`, in_ ? WARNED[(one.hows as Record<string, How>)[you]] : "", lost(dead.filter((name) => name !== you), you)].filter(Boolean).join(" ");
    }
    case "taken": return `Water comes down on everyone but ${one.for === you ? "you" : one.for}, and this time it doesn't stop. ${lost(all, you)}`.trim();
    case "full": return `The water's over everyone's head, and there's no air left. ${you ? "You all drown." : "They all drown."}`;
    default: return "";
  }
}
export const FLOOD_MS = { outside: 6000, pour: 5200, shock: 3600, jolt: 4800, soak: 5600, shocks: 4200, taken: 8600, full: 8000 };
export const place = ({ more }: Table<Flooded>) => DEEP.findLast(([from]) => more.water >= from)![1];
export const feels = ({ more }: Table<Flooded>, who: string) => (more.life[who] < LIFE ? FEELS[how(more.life[who])] : "");
