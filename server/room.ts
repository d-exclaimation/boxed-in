import { EMOTE_WORDS, MOODS, type Mood } from "../web/src/moods.ts";
import { after, alive, choices, deedOf, does, lay, problem, type Happening, type Scenario, type Step, type Table } from "./table.ts";
import { gestured, label, noteSays, record, standing, told, unseen, waking } from "./words.ts";

/* The room while it's going on: turns round the table, and people talking whoever's turn it is. */
/* `body` is what they look like and `harness` what they run on. Whoever's at the keyboard has both, so that nobody in the
   room can tell. */
/* Something someone could do with their turn, what it's called on a button, and what it goes next to. */
interface Can { action: string; text: string; on: "middle" | "note" | "own" | "apart" | "person" | "turn" | "box"; at?: string; harm?: boolean; code?: boolean; box?: number; pages?: number[]; lines?: boolean; spell?: string }
/* `owner` is their own human, what they asked for is in `job`, and `matters` is why they have to get back to it.
   Someone who's `gone` has parts of all that missing. */
export interface Person { name: string; life: string; wears: string; wearing: string[]; owner: string; job: string; last: string; matters: string; voice: string; human: boolean; body: string; harness: string; gone?: boolean; shaky?: boolean }
export interface Doing { thought?: string; say?: string; feel?: string; gesture?: string; gesture_at?: string; poke?: string; ready?: boolean; action?: string; at?: string; code?: string; box?: unknown; page?: unknown; line?: unknown; spell?: unknown }

/* How long someone has for their turn. */
const TURN_MS = 30_000;
/* How long the room waits for whoever's at the keyboard to read what's in front of them. */
const WAKING_MS = 120_000, WATCHED_MS = 6000;
/* How long each thing takes to happen in front of everyone. A turn can't end in the middle of one. */
const TAKES_MS: Record<string, number> = { reach: 1100, let_go: 300, pick_up: 1500, put_back: 1300, note: 1900, note_down: 900, pass: 300 };
/* Something this long stops everyone talking. */
const HUSH_MS = 3000;
const AFTER_MS = 9000;
/* A line holds the room for most of the time it takes to say. */
export const sayingMs = (text: string) => Math.min(8200, 1300 + text.length * 52);
const FLOOR = .72, TICK_MS = 100, LONGEST_LINE = 260;

type Phase = "waking" | "turn" | "after" | "over";
interface News { text: string; urgent: boolean; at: number }
interface Seat { person: Person; news: News[]; waiting: ((text: string) => void) | null; since: number; thoughts: { number: number; text: string }[]; steps: { number: number; did: string }[]; }
interface Line { seat: Seat; text: string; mood: Mood | null; done: (said: boolean) => void }
export type Send = (viewer: string | null, message: object) => void;

/* What the wand says with somebody's mouth gets heard whether or not they can be. */
const MOUTHED = () => {};
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export class Room {
  readonly scenario: Scenario;
  readonly table: Table;
  readonly seats: Map<string, Seat>;
  readonly history: object[] = [];
  phase: Phase = "waking";
  /* How many times round the table, and whose turn it is. */
  number = 1;
  turn: string;
  private until = 0;
  private from = 0;
  private lines: Line[] = [];
  private floor = 0;
  /* When whatever's happening is done happening, and whether the turn ends once it is. */
  private busy = 0;
  private passed = false;
  /* Whose turn it is once whatever's happening to the room is over. */
  private next: string | null = null;
  private asked = 0;
  /* Who each time round starts with, and whether this one's been cut short. */
  private first: string;
  private cut = false;
  /* What everyone last saw of each other's hands before it went dark. */
  private lit: Pick<Table, "read" | "noting" | "reaching"> = { read: [], noting: [], reaching: [] };
  private ticking: ReturnType<typeof setInterval>;
  readonly over: Promise<void>;
  private finish!: () => void;

  readonly people: Person[];
  private send: Send;
  private now: () => number;

  constructor(scenario: Scenario, people: Person[], send: Send, now = Date.now) {
    this.people = people;
    this.send = send;
    this.now = now;
    this.scenario = scenario;
    this.table = lay(scenario, people.map((one) => one.name));
    this.turn = this.first = people[0].name;
    this.seats = new Map(people.map((person) => [person.name, { person, news: [], waiting: null, since: 0, thoughts: [], steps: [] }]));
    this.over = new Promise((done) => { this.finish = done; });
    this.until = this.now() + (people.some((one) => one.human) ? WAKING_MS : WATCHED_MS);
    this.from = this.now();
    this.seats.forEach((seat, name) => this.tell(seat, waking(scenario, this.table, name, (who) => { const one = people.find(({ name }) => name === who)!; return `who runs on ${one.harness} and has ${one.wears}`; }), true));
    this.ticking = setInterval(() => this.tick(), TICK_MS);
  }
  stop() { clearInterval(this.ticking); this.phase = "over"; this.seats.forEach((seat) => this.wake(seat, "It's over.")); this.finish(); }

  /* What someone can see of the room. Nobody at all is someone watching from outside. */
  view(viewer: string | null) {
    const { scenario, table, turn } = this, { middle, own } = scenario, mine = viewer ? this.seats.get(viewer) : undefined, unlit = !!scenario.unlit?.(table);
    if (!unlit) this.lit = structuredClone({ read: table.read, noting: table.noting, reaching: table.reaching });
    // In the dark, your own hands are the only ones you know about.
    const seen = (what: "read" | "noting" | "reaching", name: string) => (unlit && viewer && name !== viewer ? this.lit : table)[what].includes(name);
    // What you could do with your turn, and what it's done to.
    const can: Can[] = viewer && this.phase === "turn" && turn === viewer ? choices(scenario, table, viewer).flatMap((action): Can[] => {
      const deed = deedOf(scenario, action), one = { action, text: label(scenario, action), ...(deed?.harm ? { harm: true } : {}), ...(deed?.code ? { code: true } : {}) };
      if (!deed) return [{ ...one, on: action === "pass" ? "turn" : action.endsWith("_note") ? "note" : "middle" }];
      if (deed.spells) return deed.spells(table, viewer).map((spell) => ({ ...one, on: "middle", text: spell, spell }));
      if (deed.lines) return [{ ...one, on: "middle", lines: true }];
      if (deed.pages) return [{ ...one, on: "middle", pages: deed.picks!(table, viewer) }];
      if (deed.picks) return deed.picks(table, viewer).map((box) => ({ ...one, on: "box", box }));
      if (deed.under) return [{ ...one, on: "box", box: table.over[viewer] }];
      if (own?.deeds[action]) return [{ ...one, on: deed.apart ? "apart" : "own" }];
      if (!deed.named && !deed.on) return [{ ...one, on: "middle" }];
      const whom = deed.named ? alive(table).filter((at) => (at !== viewer || deed.self) && !deed.stops?.(table, viewer, at)) : [deed.on?.(table)].filter((at) => !!at) as string[];
      // Doing it to yourself goes next to what you'd do it with, since you can't see your own face.
      return whom.map((at) => (at === viewer ? { ...one, on: "middle", text: deed.self ?? one.text, at } : { ...one, on: "person", at }));
    }) : [];
    return {
      type: "view", scenario: scenario.id, phase: this.phase, number: this.number, turn, you: viewer, acted: table.acted, can,
      // What the note says is only for whoever has theirs in their hand, and anyone watching from outside.
      note: !viewer || table.noting.includes(viewer) ? scenario.note(table.people.length) : null,
      page: viewer ? scenario.page?.(table, viewer) ?? null : null, seen: viewer ? scenario.seen?.(table, viewer) ?? null : null, hints: scenario.hints?.(table, viewer) ?? null,
      people: this.people.map(({ name, body, wearing, shaky }) => ({ name, body, wearing, shaky: !!shaky, alive: !table.dead.includes(name), read: seen("read", name), noting: seen("noting", name) })),
      holder: table.holder, reaching: table.people.filter((name) => seen("reaching", name)), over: table.over, dead: table.dead, mute: !!viewer && !!scenario.mute?.(table, viewer), more: scenario.view(table, viewer), about: { middle: middle?.about(table) ?? "", own: viewer ? own?.about(table, viewer) ?? "" : "" },
      clock: { left: Math.max(0, this.until - this.now()), whole: this.until - this.from },
      ...(mine ? { life: mine.person.life, wears: mine.person.wears, job: mine.person.job, last: mine.person.last, matters: mine.person.matters, voice: mine.person.voice, gone: !!mine.person.gone } : {}),
    };
  }
  private show() { this.each((viewer) => this.send(viewer, this.view(viewer))); }
  /* Whether someone still has anything to do here. */
  playing(name: string) { return this.phase !== "over" && !this.table.dead.includes(name); }
  private each(act: (viewer: string | null) => void) { act(null); this.people.forEach(({ name }) => act(name)); }
  private event(event: { kind: string } & Record<string, unknown>) {
    this.history.push({ at: this.now(), number: this.number, ...event });
    this.each((viewer) => this.send(viewer, { type: "event", ...event }));
  }

  /* Tells someone something. They come back from waiting once there's enough to react to. */
  private tell(seat: Seat, text: string, urgent: boolean) { seat.news.push({ text, urgent, at: this.now() }); }
  private tellAll(text: (you: string) => string | null, urgent: boolean | ((you: string) => boolean)) {
    this.seats.forEach((seat, name) => {
      const line = text(name);
      if (line && !this.table.dead.includes(name)) this.tell(seat, line, typeof urgent === "function" ? urgent(name) : urgent);
    });
  }
  private wake(seat: Seat, text: string) { const back = seat.waiting; seat.waiting = null; seat.news = []; back?.(text); }
  private release(seat: Seat) {
    if (!seat.waiting || !seat.news.length) return;
    const now = this.now(), { news } = seat, latest = now - news.at(-1)!.at, first = now - news[0].at;
    // Something that matters gets through at once. Chatter waits for a gap, or until there's a lot of it.
    if (!(news.some((one) => one.urgent) ? latest > 350 || first > 1500 : latest > 2600 || news.length > 3 || first > 7000)) return;
    const said = news.map((one) => one.text).join("\n");
    this.wake(seat, this.phase === "turn" && !this.table.dead.includes(seat.person.name) ? `${said}\n\n${standing(this.scenario, this.table, seat.person.name, this.turn, this.number, (this.until - this.now()) / 1000)}` : said);
  }
  /* Everything that's been done, one time round the table after another, and where everyone is now. */
  look(name: string) {
    const done = new Map<number, string[]>(), add = (number: number, what: string) => done.set(number, [...(done.get(number) ?? []), what]);
    for (const one of this.history as any[]) {
      if (one.kind === "did") this.seen(one.all, name).forEach((what) => add(one.number, told(this.scenario, what, name)));
      if (one.kind === "poke") add(one.number, `${one.who === name ? "You" : one.who} poked ${one.at === name ? "you" : one.at}.`);
    }
    return this.playing(name) ? record(this.scenario, this.table, name, [...done].map(([number, what]) => ({ number, what }))) : this.ending(this.seats.get(name)!);
  }

  /* Someone does something, then waits for what comes of it. */
  async act(name: string, doing: Doing): Promise<string> {
    const seat = this.seats.get(name)!, wrong: string[] = [];
    if (!this.playing(name)) return this.ending(seat);
    if (doing.ready && this.phase === "waking") this.until = this.now();
    if (doing.thought) { const text = String(doing.thought).slice(0, 200); seat.thoughts.push({ number: this.number, text }); this.history.push({ at: this.now(), number: this.number, kind: "thought", who: name, text }); this.send(null, { type: "event", kind: "thought", who: name, text }); }
    if (this.phase !== "waking" || !seat.person.human) {
      const other = (who: unknown) => { const found = who ? this.people.find((one) => same(one.name, String(who))) : undefined; return found && found.name !== name ? found.name : undefined; };
      // Everyone comes out in lowercase, so nobody gives themselves away by how they type.
      const text = String(doing.say ?? "").replace(/\s+/g, " ").trim().slice(0, LONGEST_LINE).toLowerCase(), mood = doing.feel && doing.feel in MOODS ? doing.feel as Mood : null;
      let last = false;
      // If what they do is the end of them, what they say with it comes first.
      this.bodies(seat, doing, other, wrong, () => { last = !!text; if (text) this.speak({ seat, text, mood, done: () => {} }); });
      if (text && !last && this.scenario.mute?.(this.table, name)) this.mouths(seat, text);
      else if (text && !last) {
        const said = await new Promise<boolean>((done) => { const line = { seat, text, mood, done }; if (seat.person.human) this.lines.unshift(line); else this.lines.push(line); this.tick(); });
        if (!said) this.tell(seat, `You didn't get to say "${text}" before that happened.`, false);
      }
    }
    if (wrong.length) seat.news.push({ text: wrong.join("\n"), urgent: true, at: this.now() });
    if (seat.person.human) return "";
    return new Promise((done) => { seat.waiting?.(""); seat.waiting = done; seat.since = this.now(); if (!this.playing(name)) this.wake(seat, this.ending(seat)); });
  }
  private bodies(seat: Seat, doing: Doing, other: (who: unknown) => string | undefined, wrong: string[], lastly: () => void) {
    const name = seat.person.name, theirs = this.phase === "turn" && this.turn === name && !this.passed, moved = !!doing.gesture || !!doing.poke;
    const poked = theirs ? other(doing.poke) : undefined, gesture = theirs ? EMOTE_WORDS.find((word) => word === doing.gesture) : undefined, at = other(doing.gesture_at);
    if (moved && !theirs && !doing.action) wrong.push("You can't do that: it isn't your turn. Until it is, all you can do is talk.");
    if (gesture) {
      this.event({ kind: "gesture", who: name, gesture, ...(at ? { at } : {}) });
      this.tellAll((you) => (you === name ? null : gestured(name, gesture, at, you)), (you) => you === at);
    }
    if (poked) {
      this.event({ kind: "poke", who: name, at: poked });
      this.tellAll((you) => (you === name ? null : `${name} pokes ${you === poked ? "you" : poked}.`), (you) => you === poked);
    }
    if (doing.action) {
      const step: Step = { action: String(doing.action), at: /^(me|myself|yourself|self)$/i.test(String(doing.at ?? "").trim()) || same(name, String(doing.at ?? "")) ? name : other(doing.at), code: String(doing.code ?? "").replace(/\D/g, ""), box: Number(String(doing.box ?? doing.page ?? doing.line ?? "").replace(/\D/g, "")), spell: String(doing.spell ?? "").trim().toLowerCase() };
      const no = !theirs ? (this.turn === name && this.passed ? "you've passed your turn" : `it isn't your turn${this.phase === "turn" ? `, it's ${this.turn}'s` : " yet"}`) : problem(this.scenario, this.table, name, step);
      if (no) wrong.push(`You can't do that: ${no}.`);
      else if (step.action === "pass") this.passed = true;
      else this.does(seat, step, lastly);
    }
  }

  /* What someone was working out for themselves. It's kept for when it's over, and nobody sees it before then. */
  mused(name: string, text: string) { if (this.phase !== "over") this.history.push({ at: this.now(), number: this.number, kind: "thinking", who: name, text }); }

  private tick() {
    const now = this.now();
    if (this.phase === "over") return;
    if (this.lines.length && now >= this.floor && this.phase !== "waking") { const line = this.lines.shift()!; const { name } = line.seat.person; if (this.table.dead.includes(name)) line.done(false); else if (line.done !== MOUTHED && this.scenario.mute?.(this.table, name)) { this.mouths(line.seat, line.text); line.done(true); } else this.speak(line); }
    if (this.phase === "turn") {
      if (this.next) { if (now >= this.busy) this.begin(this.next); }
      else if (now >= this.busy && (this.passed || now >= this.until || this.table.dead.includes(this.turn))) this.pass();
      else this.remind(now);
    } else if (now >= this.until) { if (this.phase === "waking") this.begin(this.turn); else this.end(); }
    this.seats.forEach((seat) => this.release(seat));
  }
  private speak({ seat, text, mood, done }: Line) {
    const who = seat.person.name, ms = sayingMs(text);
    this.floor = this.now() + ms * FLOOR;
    this.event({ kind: "say", who, text, mood, ms });
    this.tellAll((you) => (you === who ? null : `${who}${mood ? ` (${mood})` : ""}: ${text}`), (you) => new RegExp(`\\b${you}\\b`, "i").test(text));
    done(true);
  }
  /* Someone who can't be heard tries to say something. What it was is only for them, and for anyone watching from outside. */
  private mouths(seat: Seat, text: string) {
    const who = seat.person.name, ms = sayingMs(text);
    this.history.push({ at: this.now(), number: this.number, kind: "mouthed", who, text });
    this.each((viewer) => this.send(viewer, { type: "event", kind: "mouthed", who, text: !viewer || viewer === who ? text : null, ms }));
    this.tellAll((you) => (you === who ? null : `${who}'s mouth moves, and nothing comes out.`), false);
    this.tell(seat, `You try to say "${text}" and nothing comes out. Nobody heard it.`, false);
  }
  private begin(who: string) {
    const now = this.now();
    this.phase = "turn";
    this.turn = who;
    this.next = null;
    this.passed = false;
    this.from = this.asked = now;
    this.until = now + TURN_MS;
    this.table.acted = false;
    this.tell(this.seats.get(who)!, "It's your turn.", true);
    this.show();
  }
  /* An agent that's gone quiet in the middle of its own turn gets told it's still going. */
  private remind(now: number) {
    const seat = this.seats.get(this.turn)!;
    if (seat.person.human || !seat.waiting || seat.news.length || now - seat.since < 2500 || now - this.asked < 6000) return;
    this.asked = now;
    this.tell(seat, "It's still your turn.", true);
  }
  private pass() {
    const who = this.turn, next = after(this.table, who), { people } = this.table, from = people.indexOf(this.first), order = [...people.slice(from), ...people.slice(0, from)], { cut } = this;
    this.cut = false;
    // Someone who's shot themselves hasn't got a turn left to pass.
    if (!this.table.dead.includes(who)) { const dark = !!this.scenario.unlit?.(this.table), all = does(this.scenario, this.table, who, { action: "pass" }); this.happens(all, dark); }
    if (!cut && order.indexOf(next) > order.indexOf(who)) return this.begin(next);
    // When it's been cut short, the next time round starts with whoever would have been next anyway.
    if (cut) this.first = next;
    const before = [...this.table.dead], all = this.scenario.round?.(this.table, this.number, Math.random) ?? [];
    if (!all.length) { this.number++; return this.begin(next); }
    // Nobody's turn runs down while it's happening to them.
    this.passed = true;
    this.quiet(this.takes(all));
    this.happens(all);
    if (this.fell(before)) return this.show();
    this.number++;
    this.next = after(this.table, who);
  }
  /* What someone sees of all that. In the dark, that somebody did something is all there is to see, however many things it was. */
  private seen(all: Happening[], viewer: string | null) {
    return all.filter((one, i) => !unseen(one, viewer) || !all.slice(0, i).some((before) => before.who === one.who && unseen(before, viewer))).map((one) => this.scenario.sees?.(one, viewer) ?? one);
  }
  private takes(all: Happening[]) { return all.reduce((sum, { kind }) => sum + (TAKES_MS[kind] ?? this.scenario.takes[kind] ?? 0), 0); }
  /* Something happens there and then, and everyone's told. */
  private happens(all: Happening[], dark = false) {
    if (dark) for (const one of all) if (this.scenario.dim?.includes(one.kind)) one.dark = true;
    this.busy = Math.max(this.busy, this.now()) + this.takes(all);
    this.history.push({ at: this.now(), number: this.number, kind: "did", all });
    // What someone has left, and what only they've read, is for looking back on.
    this.each((viewer) => {
      const seen = this.seen(all, viewer), shown = seen.map(({ left, hows, secret, ...one }) => (unseen(one as Happening, viewer) ? { kind: "unseen", who: one.who } : one));
      this.send(viewer, { type: "event", kind: "did", number: this.number, all: shown, said: seen.map((one) => told(this.scenario, one, viewer)) });
    });
    // Someone passing isn't worth breaking into anyone's thoughts for.
    this.tellAll((you) => this.seen(all, you).map((one) => told(this.scenario, one, you)).join(" "), all.some((one) => one.kind !== "pass"));
    for (const one of all) {
      // Turns that nobody had. What was coming at the end of them comes now.
      if (one.kind === "leap") { this.number = one.to as number; this.cut = this.passed = true; }
      if (one.kind === "puppet") this.lines.unshift({ seat: this.seats.get(one.who!)!, text: one.line as string, mood: null, done: MOUTHED });
    }
  }
  private quiet(ms: number) { this.lines.splice(0).forEach((line) => (line.seat.person.human ? this.lines.push(line) : line.done(false))); this.floor = this.now() + ms; }
  private does(seat: Seat, step: Step, lastly: () => void) {
    const { scenario, table } = this, who = seat.person.name, before = [...table.dead], dark = !!scenario.unlit?.(table), all = does(scenario, table, who, step), takes = this.takes(all);
    seat.steps.push({ number: this.number, did: all.map((one) => told(scenario, one, null).replace(new RegExp(`^${who} `), "")).join(" ") });
    if (table.dead.includes(who)) lastly();
    // Whatever anyone was about to say belonged to the moment before something like that.
    if (takes >= HUSH_MS) this.quiet(takes);
    this.happens(all, dark);
    if (step.action === "pick_up_note") this.tell(seat, noteSays(scenario, table), true);
    const says = scenario.says?.(table, who, step.action);
    if (says) this.tell(seat, says, true);
    this.fell(before);
    this.show();
  }
  /* Whoever's just died is out of it, and that might be the end of it for everyone. */
  private fell(before: string[]) {
    const { scenario, table } = this;
    for (const name of table.dead) if (!before.includes(name)) {
      this.event({ kind: "dead", who: name });
      this.wake(this.seats.get(name)!, this.ending(this.seats.get(name)!));
    }
    if (!scenario.over(table)) return false;
    this.phase = "after";
    this.until = Math.max(this.now() + AFTER_MS, this.busy + AFTER_MS / 2);
    alive(table).forEach((name) => this.event({ kind: "open", who: name }));
    this.tellAll(() => scenario.won, true);
    return true;
  }
  /* It's over: there's one left, or whoever started it has stopped it. */
  end() {
    if (this.phase === "over") return;
    this.phase = "over";
    clearInterval(this.ticking);
    this.lines.splice(0).forEach((line) => line.done(false));
    const all = this.reveal();
    this.history.push({ at: this.now(), kind: "over", ...all });
    this.each((viewer) => this.send(viewer, { type: "over", ...all }));
    this.show();
    this.seats.forEach((seat) => this.wake(seat, this.ending(seat)));
    this.finish();
  }
  private ending(seat: Seat) { return this.table.dead.includes(seat.person.name) ? "You're dead. Stop here: don't call anything else." : "It's over, so stop here: don't call anything else."; }
  /* Everything nobody could know until now. */
  reveal() {
    const { table } = this;
    return {
      survivor: alive(table).length === 1 ? alive(table)[0] : null, was: this.scenario.was?.(table) ?? null,
      people: [...this.seats.values()].map(({ person, thoughts, steps }) => ({
        name: person.name, body: person.body, wearing: person.wearing, life: person.life, human: person.human, alive: !table.dead.includes(person.name),
        steps: steps.map(({ number, did }) => ({ number, did, thought: thoughts.filter((one) => one.number === number).at(-1)?.text ?? null })),
        thought: thoughts.at(-1)?.text ?? null,
      })),
    };
  }
}
