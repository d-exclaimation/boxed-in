import type { Person } from "./room.ts";
import type { Mind } from "./seats.ts";
import { shuffle, type Random } from "./table.ts";

/* Who's at the table: whoever was picked on the menu, and anyone at all in the seats nobody was picked for. */
export type Life = Pick<Person, "name" | "life" | "wears" | "wearing" | "owner" | "job" | "last" | "matters" | "voice" | "shaky"> & { mind?: string };
/* Someone made up on the menu, who's only there until that tab's shut. Anything they were left without gets filled in. */
export interface Made { name: string; does: string; story: string; voice: string }
/* One seat, as the menu asks for it: one of ours by name, or someone made up, and what they run on. Only someone made up gets a model of their own. */
export interface Picked { name?: string; made?: Made; mind: string; model: string }

export function drawMind<T extends { share: number }>(minds: T[], random: Random = Math.random) {
  let ticket = random() * minds.reduce((sum, one) => sum + one.share, 0);
  return minds.find((one) => (ticket -= one.share) < 0) ?? minds.at(-1)!;
}

const tidy = (text: unknown, most: number) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, most).trim(), ended = (text: string) => (/[.!?]["”']?$/.test(text) ? text : `${text}.`);
/* What a model's called when nobody's given it a name. */
const plain = ({ models }: Mind, model: string) => models.find(({ id }) => id === model)?.name.match(/\p{L}+/u)?.[0] ?? "Agent";
export function make(made: Made, mind: Mind): Life {
  // It's a file's name too, and it gets looked for in what people say.
  const name = tidy(String(made.name ?? "").replace(/[^\p{L}\p{N} -]/gu, ""), 14) || plain(mind, mind.model), does = tidy(made.does, 160).replace(/^(an? )?(ai )?agent (that|who) /i, "").replace(/[.\s]+$/, ""), story = tidy(made.story, 1200), voice = tidy(made.voice, 400);
  return {
    name, life: `an agent that ${does || "looks after everything for one person"}`, wears: "a plain body with nothing on it", wearing: [], owner: "your human",
    job: story ? ended(story) : "Your human leaves everything to you: the inbox, the calendar, the files and the bills.",
    last: story ? "You were in the middle of all that." : "They'd asked you for something, and you'd only got halfway.",
    matters: story ? "It still isn't done, and your human doesn't know where you've gone." : "They're still waiting for it, and they don't know where you've gone.",
    voice: voice ? `Your human taught you how to talk. This is how: ${ended(voice)}` : "You talk plainly, in short sentences, and you don't dress anything up.",
  };
}

export function cast(seats: (Picked | null)[], lives: Life[], all: Record<string, Mind>, watch: boolean, random: Random = Math.random) {
  const minds = Object.values(all), here: { life: Life; mind: Mind; open: boolean }[] = [], taken = (name: string) => here.some(({ life }) => life.name.toLowerCase() === name.toLowerCase());
  // Ours keep their names, whatever anyone made up is called.
  for (const one of seats.slice(0, 4).sort((a, b) => Number(!!b?.name) - Number(!!a?.name))) {
    const known = one?.name ? lives.find(({ name }) => name === one.name) : undefined, on = [one?.mind, known?.mind].find((id) => id && Object.hasOwn(all, id)), runs = on ? all[on] : null;
    if (!one || !runs || (!known && !one.made)) continue;
    const mind = { ...runs, model: !known && runs.models.some(({ id }) => id === one.model) ? one.model : runs.model }, life = known ?? make(one.made!, mind), { name } = life;
    if (known && taken(name)) continue;
    // Two of the same name would never know who was being talked to.
    for (let i = 2; taken(life.name); i++) life.name = `${name} ${i}`;
    here.push({ life, mind, open: false });
  }
  // Every open seat draws its own harness, so a table can be all of one. Some of them are only ever one kind.
  for (const life of shuffle(lives, random)) if (here.length < 4 && !taken(life.name)) here.push({ life, mind: (life.mind && all[life.mind]) || drawMind(minds, random), open: true });
  // You're never someone who was picked to be played, unless there's nobody else to be.
  const open = here.filter((one) => one.open), from = open.length ? open : here, you = watch ? null : from[Math.floor(random() * from.length)].life.name;
  const table = shuffle(here, random);
  return {
    you,
    // You pass for an agent like everyone else, harness and all.
    people: table.map(({ life: { mind: _, ...life }, mind }): Person => ({ ...life, human: life.name === you, body: mind.body, harness: mind.harness })),
    minds: new Map(table.map(({ life, mind }) => [life.name, mind])),
  };
}
