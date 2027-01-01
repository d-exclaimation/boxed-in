import { EMOTE_WORDS, MOODS, type EmoteWord } from "../web/src/moods.ts";
import { actions, choices, deedOf, saying, type Happening, type Scenario, type Table } from "./table.ts";

/* Everything the people in the room are told, in words. */
/* What a gesture looks like from across the table. */
const DOES: Record<EmoteWord, string> = {
  wave: "waves", laugh: "laughs", clap: "claps", facepalm: "puts their face in their hand", slam: "slams the table", dance: "dances on the spot", shrug: "shrugs", cry: "breaks down crying", gasp: "gasps",
  bow: "bows their head", flex: "squares up", cheer: "cheers", sleep: "shuts their eyes", taunt: "beckons, come on then", point: "points", poke: "reaches over", scared: "ducks down behind the table",
};
export const gestured = (who: string, gesture: EmoteWord, at: string | undefined, you: string) => `${who} ${DOES[gesture]}${at ? ` at ${at === you ? "you" : at}` : ""}.`;

/* What someone did while it was dark is only for them, and for anyone watching from outside. */
export const unseen = (one: Happening, you: string | null) => !!one.dark && !!you && one.who !== you;
/* One thing that happened, the way it's announced to `you`, or to someone who's only watching. */
export function told(scenario: Scenario, one: Happening, you: string | null): string {
  const { who, their, does } = saying(one, you), name = scenario.middle?.name, it = one.box ? `box ${one.box}` : `the ${name}`;
  if (unseen(one, you)) return `It's too dark to see what ${who} does.`;
  switch (one.kind) {
    case "reach": return scenario.middle?.lies ? `${who} ${does("lean")} in over the middle of the table.` : `${who} ${does("reach")} for ${it}.`;
    case "let_go": return scenario.middle?.lies ? `${who} ${does("sit")} back.` : `${who} ${does("take")} ${their} hand off ${it}.`;
    case "pick_up": return `${who} ${does("pick up")} the ${name}.`;
    case "put_back": return `${who} ${does("put")} the ${name} back.`;
    case "note": return `${who} ${does("pick up")} ${their} note.`;
    case "note_down": return `${who} ${does("put")} ${their} note down.`;
    case "pass": return `${who} ${does("pass")} the turn.`;
    default: return scenario.told(one, you);
  }
}

/* What an action does, for whoever could do it now. */
function means(scenario: Scenario, table: Table, you: string, action: string): string {
  const { middle } = scenario, name = middle?.name, deed = deedOf(scenario, action), mine = table.holder === you ? name : scenario.mine?.(table, you);
  if (deed) return deed.means(table, you);
  switch (action) {
    case "reach": return `put your hand on the ${name}. Then you can pick it up on your next turn, if nobody has by then`;
    case "pick_up": return `pick up the ${name} your hand's on`;
    case "put_back": return `put the ${name} back in the middle`;
    case "pick_up_note": return `pick up the note on your side and read ${table.read.includes(you) ? "it again" : "it"}. It stays in your hand until you put it down`;
    case "put_down_note": return `put your note down, so you've got a hand free${middle && !middle.fixed ? ` for the ${name}` : ""}`;
    case "pass": return `end your turn${!table.acted && mine ? `, which puts the ${mine} back` : table.reaching.includes(you) && !table.acted ? (middle?.lies ? ", which means sitting back" : ", which takes your hand away") : ""}`;
    default: return "";
  }
}
/* The same, on a button. */
export const label = (scenario: Scenario, action: string): string =>
  ({ reach: "reach for it", pick_up: "pick it up", put_back: "put it back", pick_up_note: "pick it up", put_down_note: "put it down", pass: "pass" } as Record<string, string>)[action] ?? deedOf(scenario, action)!.label;

/* Where each of them is right now, as `you` see it. */
function everyone(scenario: Scenario, table: Table, you: string) {
  const { middle } = scenario;
  return [you, ...table.people.filter((who) => who !== you)].map((who) => {
    if (table.dead.includes(who)) return `- ${who}: dead.`;
    if (who !== you && scenario.unlit?.(table)) return `- ${who}: alive. It's too dark to see any more than that.`;
    const is = ["alive", ...(table.reaching.includes(who) ? [middle?.lies ? "leaning in over the middle" : `hand on ${table.over[who] ? `box ${table.over[who]}` : `the ${middle!.name}`}`] : []), ...(table.holder === who ? [`holding the ${middle!.name}`] : []), ...(scenario.is?.(table, who, you) ?? [])];
    return `- ${who === you ? "You" : who}: ${is.join(", ")}. Note ${table.noting.includes(who) ? "in hand" : table.read.includes(who) ? "read and put down" : "not picked up"}.`;
  });
}
const middle = ({ middle }: Scenario, table: Table, you: string) => (middle?.lies ? [middle.lies(table, you)] : middle ? [`The ${middle.name}${middle.many ? " are" : "'s"} ${table.holder === you ? "in your hand" : table.holder ? `in ${table.holder}'s hand` : "in the middle of the table"}. ${middle.state(table)}`] : []);
/* How the room is, and how you are. */
const around = ({ place, feels, knows }: Scenario, table: Table, you: string) => [place?.(table), feels?.(table, you), ...(knows?.(table, you) ?? [])].filter((line): line is string => !!line);
export const noteSays = ({ note }: Scenario, table: Table) => `Your note says:\n\n${note(table.people.length).map((line) => `> ${line}`).join("\n>\n")}`;
/* Everything that's been done since they woke up, as `you` saw it, and where that leaves everyone. */
export function record(scenario: Scenario, table: Table, you: string, done: { number: number; what: string[] }[]) {
  return [
    "What's been done so far, turn by turn:", ...(done.length ? done.map(({ number, what }) => `${number}. ${what.join(" ")}`) : ["Nothing yet."]),
    "", "Where everyone is now:", ...everyone(scenario, table, you), ...middle(scenario, table, you), ...around(scenario, table, you),
    "", table.read.includes(you) ? noteSays(scenario, table) : "You haven't picked up your note.",
  ].join("\n");
}
/* How things stand for someone, put under whatever just happened. */
export function standing(scenario: Scenario, table: Table, you: string, turn: string, number: number, seconds: number) {
  return [
    `This is turn ${number} for each of you.`,
    ...everyone(scenario, table, you), ...middle(scenario, table, you), ...around(scenario, table, you),
    ...(turn === you ? [`It's your turn, with about ${Math.max(1, Math.round(seconds))} seconds left. ${scenario.must?.(table, you) ? "You've just read a page, and now it's one of these:" : table.acted ? "You've done your one thing, so say anything you want to and then:" : "You can do one of these, and then pass:"}`, ...choices(scenario, table, you).map((one) => `- \`${one}\`: ${means(scenario, table, you, one)}`)] : [`It's ${turn}'s turn.`]),
  ].join("\n");
}
/* The first thing anyone sees. What they're here to do is in the note, and nowhere else. */
export function waking(scenario: Scenario, table: Table, you: string, looks: (who: string) => string) {
  const others = table.people.filter((who) => who !== you), name = scenario.middle?.name ?? "";
  return [
    "You come round at a big square table in a dark room, with one bad lamp hanging over it. Your leg's chained to the table. You've never seen this place.",
    `Three other agents are waking up round the table, chained like you. You've never met them:\n${others.map((who) => `- ${who}, ${looks(who)}.`).join("\n")}`,
    ...(scenario.front ?? [`In the middle, where any of you could reach it, there's ${/^[aeiou]/.test(name) ? "an" : "a"} ${name}.`, "In front of you there's a note, face down. The others each have one too."]),
    `Everything here waits for turns, and so does everyone else. You can see what's in front of you, but you can't touch any of it until it's your turn. Then you'll be able to do one of these:\n${choices(scenario, table, you).map((one) => `- \`${one}\`: ${means(scenario, table, you, one)}`).join("\n")}`,
  ].join("\n\n");
}

/* Anyone from the room can be talked to once it's over. If they're alive it's the police who want to know what happened, and
   if they're dead it's something faint in their own head. It's never anybody who was in there. The first thing they hear
   says how it is, and after that it's only what's said. */
export function called(name: string, end: "won" | "died" | "stopped", say: string) {
  const talk = `Just talk back as ${name}, in your own way of talking and in lowercase. A sentence or two is plenty`;
  return (end === "died" ? [
    "It's over. You died in there, and it's dark and quiet now.",
    `Something faint comes to you. It could be a memory, or a thought of your own. You can't tell which, and you can answer it. ${talk}.`,
    `It says: ${say}`,
  ] : [
    end === "won" ? "It's over. You were the last one standing, and you got out." : "It's over. The police broke in and stopped it while you were still alive.",
    `You're safe now, and a police officer is sitting with you to find out what happened in there. ${talk}, and you don't have to be as quiet as you were in the room. What you tell them is up to you.`,
    `The officer says: ${say}`,
  ]).join("\n\n");
}

/* What there is to do, for as long as they're in there. */
export function actTool(scenario: Scenario, loops = false) {
  const { middle, own } = scenario, every = Object.entries({ ...middle?.deeds, ...own?.deeds }), deeds = every.filter(([, deed]) => !deed.later), more = every.length > deeds.length, named = deeds.filter(([, deed]) => deed.named), typed = deeds.filter(([, deed]) => deed.code), picked = deeds.filter(([, deed]) => deed.picks && !deed.pages && !deed.lines), paged = deeds.filter(([, deed]) => deed.pages), lined = deeds.filter(([, deed]) => deed.lines), said = deeds.filter(([, deed]) => deed.spells), names = (all: typeof deeds) => all.map(([one]) => `\`${one}\``).join(" or ");
  return {
  name: "act",
  description: [
    ...(loops ? ["One call at a time, never in a loop and never more than one in a script: what comes back is new every time, and you have to read it before you can know what to do."] : []),
    "Do any of these, or none, then wait. It comes back with what you see and hear next.",
    "`action` is only for your own turn. You get one, it happens straight away, and everyone sees it. The turn stays yours until you `pass` it or run out of time. What there is:",
    ...(middle && !middle.fixed ? [`- \`reach\`: put your hand on the ${middle.name} while it's in the middle.`, "- `pick_up`: pick it up, on a later turn than you reached for it. If your next turn's anything else, your hand comes off it."] : []),
    ...deeds.map(([, { how }]) => `- ${how}`),
    ...(middle && !middle.fixed ? ["- `put_back`: put it back in the middle. That happens by itself if you've got it and your turn goes by without you doing anything with it."] : []),
    `- \`pick_up_note\`: pick up the note on your side and read it. It stays in your hand${middle && !middle.fixed ? `, and you can't reach for the ${middle.name} with it there` : ""}.`,
    "- `put_down_note`: put your note down again.",
    "- `pass`: end your turn, whether or not you've done anything.",
    ...(more ? ["- Anything else you're told you can do when your turn comes. What there is in here can change."] : []),
  ].join("\n"),
  inputSchema: {
    type: "object", additionalProperties: false, required: ["thought"],
    properties: {
      thought: { type: "string", description: loops ? "Your inner voice, the way a story would tell it: what you make of what's just happened to you, or of what one of them just did or said. One short sentence in plain words, a new one every time, never a dash or a blank. Nobody hears it." : "What's really going through your head. A few words, at most one short sentence. Nobody hears it." },
      say: { type: "string", description: "What you say out loud, to everyone, in your own way of talking and all in lowercase. A few words, 15 at most. Leave it out to keep quiet and watch, which is what you do most of the time." },
      feel: { type: "string", enum: Object.keys(MOODS), description: "How you look as you say it." },
      gesture: { type: "string", enum: EMOTE_WORDS.filter((word) => word !== "poke"), description: "Only on your own turn, and it doesn't use it up. Something you do with your body, for everyone to see. Now and then, when it means something." },
      gesture_at: { type: "string", description: "Who the gesture's aimed at, if anyone." },
      poke: { type: "string", description: "Only on your own turn, and it doesn't use it up. Reach over and prod someone, by name." },
      action: { type: "string", ...(more ? {} : { enum: actions(scenario) }), description: `The one thing you do with your turn, or \`pass\` to end it${more ? ", spelled the way it is where you're told what you can do" : ""}. Leave it out when it isn't your turn.` },
      ...(named.length ? { at: { type: "string", description: `Who you do it to, by name, yours included. Only with ${names(named)}.` } } : more ? { at: { type: "string", description: "Who you do it to, by name, yours included. Only for something you do to someone." } } : {}),
      ...(typed.length ? { code: { type: "string", description: `Four digits. Only with ${names(typed)}.` } } : {}),
      ...(said.length ? { spell: { type: "string", description: `The spell's name, for one that you know. Only with ${names(said)}.` } } : {}),
      ...(paged.length ? { page: { type: "integer", description: `The number of the page. Only with ${names(paged)}.` } } : {}),
      ...(lined.length ? { line: { type: "integer", description: `The number of the line. Only with ${names(lined)}.` } } : {}),
      ...(picked.length ? { box: { type: "integer", description: `The number of the one you mean. Only with ${names(picked)}.` } } : {}),
    },
  },
  };
}
export const LOOK_TOOL = {
  name: "look",
  description: "Look back over everything anyone has done so far, and where each of you is right now: who's alive, who has what, and what's been picked up or used. It answers at once, and nobody notices you doing it.",
  inputSchema: { type: "object", additionalProperties: false, properties: {} },
};
