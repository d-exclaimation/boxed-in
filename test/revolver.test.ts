import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Room, type Person } from "../server/room.ts";
import { LIFE } from "../server/scenarios/flood.ts";
import { revolver, type More } from "../server/scenarios/revolver.ts";
import { answer, brief } from "../server/seats.ts";
import { after, choices as could, does as doing, lay, problem as wrong, type Happening, type Step, type Table } from "../server/table.ts";
import { history } from "../server/history.ts";
import { muddle } from "../server/muddle.ts";
import { actTool, called, record, told as tell, waking } from "../server/words.ts";

const PEOPLE = ["Ann", "Bo", "Cy", "Di"];
/* The second, fifth and sixth pulls are loaded. */
type Scene = Table<More>;
const scene = ({ aim = null, pulls = 0, live = [2, 5, 6], ...table }: Partial<Scene & More> = {}): Scene => ({ people: PEOPLE, acted: false, dead: [], read: [], noting: [], reaching: [], over: {}, holder: null, more: { aim, pulls, live, reloads: 0, life: Object.fromEntries(PEOPLE.map((name) => [name, LIFE])), water: 0 }, ...table });
const choices = (at: Scene, who: string) => could(revolver, at, who), problem = (at: Scene, who: string, step: Step) => wrong(revolver, at, who, step), starts = (at: Scene) => { at.acted = false; }, does = (at: Scene, who: string, step: Step) => doing(revolver, at, who, step), told = (one: Happening, you: string | null) => tell(revolver, one, you);
/* Someone's whole turn: one thing, then a pass. */
const turn = (at: Scene, who: string, action: Step["action"], aim?: string) => {
  starts(at);
  const step = { action, at: aim };
  assert.equal(problem(at, who, step), null);
  const all = does(at, who, step);
  if (action !== "pass") does(at, who, { action: "pass" });
  return all;
};

test("three of the six chambers are loaded", () => {
  for (let i = 0; i < 200; i++) {
    const s = lay(revolver, PEOPLE);
    assert.equal(new Set(s.more.live).size, 3);
    assert.ok(s.more.live.every((n) => n >= 1 && n <= 6));
  }
});
test("reaching, picking up, aiming and shooting each take a turn", () => {
  const s = scene({ pulls: 1 });
  assert.match(problem(s, "Ann", { action: "pick_up" })!, /reach for it first/);
  turn(s, "Ann", "reach");
  assert.deepEqual(s.reaching, ["Ann"]);
  assert.equal(s.holder, null);
  turn(s, "Ann", "pick_up");
  assert.equal(s.holder, "Ann");
  starts(s);
  assert.match(problem(s, "Ann", { action: "shoot" })!, /aim it at someone first/);
  assert.match(problem(s, "Ann", { action: "aim" })!, /at whom/);
  turn(s, "Ann", "aim", "Bo");
  assert.deepEqual(turn(s, "Ann", "shoot"), [{ kind: "shot", who: "Ann", at: "Bo", live: true, end: "hit" }]);
  assert.deepEqual(s.dead, ["Bo"]);
  assert.equal(s.holder, null);
  assert.equal(s.more.aim, null);
});
test("one thing a turn, and then only passing's left", () => {
  const s = scene();
  does(s, "Ann", { action: "pick_up_note" });
  assert.deepEqual(choices(s, "Ann"), ["pass"]);
  assert.match(problem(s, "Ann", { action: "reach" })!, /already done your one thing/);
  does(s, "Ann", { action: "pass" });
  starts(s);
  assert.ok(choices(s, "Bo").includes("reach"));
});
test("nobody can take it out of someone's hand", () => {
  const s = scene({ holder: "Ann" });
  assert.match(problem(s, "Bo", { action: "reach" })!, /Ann has the revolver/);
  turn(s, "Ann", "put_back");
  assert.equal(problem((starts(s), s), "Bo", { action: "reach" }), null);
});
test("nobody sits there holding it: it's aimed or fired on their next turn, or it goes back", () => {
  const s = scene();
  turn(s, "Ann", "reach");
  turn(s, "Ann", "pick_up");
  assert.equal(s.holder, "Ann");
  assert.deepEqual(turn(s, "Ann", "pass").map((one) => one.kind), ["put_back", "pass"]);
  assert.equal(s.holder, null);
  const t = scene({ holder: "Ann", aim: "Bo" });
  assert.match(problem(t, "Ann", { action: "aim", at: "Cy" })!, /shoot or put it back/);
  assert.deepEqual(turn(t, "Ann", "pass").map((one) => one.kind), ["put_back", "pass"]);
  assert.equal(t.more.aim, null);
});
test("with two hands on it, it's whoever's turn comes first, and a hand that doesn't take it comes away", () => {
  const s = scene();
  turn(s, "Ann", "reach");
  turn(s, "Bo", "reach");
  assert.deepEqual(turn(s, "Ann", "pass").map((one) => one.kind), ["let_go", "pass"]);
  turn(s, "Bo", "pick_up");
  assert.equal(s.holder, "Bo");
  assert.deepEqual(s.reaching, []);
});
test("the sixth pull loads it again, unless there's nobody left to shoot", () => {
  const s = scene({ holder: "Ann", aim: "Bo", pulls: 5 });
  assert.equal(turn(s, "Ann", "shoot").at(-1)!.kind, "reload");
  assert.equal(s.more.pulls, 0);
  assert.equal(new Set(s.more.live).size, 3);
  assert.deepEqual(turn(scene({ holder: "Ann", aim: "Bo", pulls: 5, dead: ["Cy", "Di"] }), "Ann", "shoot").map((one) => one.kind), ["shot"]);
});
test("turns go round the table and miss out the dead", () => {
  const s = scene({ dead: ["Bo"] });
  assert.equal(after(s, "Ann"), "Cy");
  assert.equal(after(s, "Di"), "Ann");
  assert.deepEqual(choices(s, "Bo"), []);
});
test("everything's announced, to whoever did it as well", () => {
  assert.equal(told({ kind: "reach", who: "Bo" }, "Ann"), "Bo reaches for the revolver.");
  assert.equal(told({ kind: "reach", who: "Bo" }, "Bo"), "You reach for the revolver.");
  assert.equal(told({ kind: "aim", who: "Bo", at: "Ann" }, "Ann"), "Bo aims the revolver at you.");
  assert.equal(told({ kind: "shot", who: "Bo", at: "Ann", live: true, end: "hit" }, null), "Bo shoots Ann. Ann is dead.");
  assert.equal(told({ kind: "note", who: "Bo" }, "Ann"), "Bo picks up their note.");
  assert.equal(told({ kind: "pass", who: "Bo" }, null), "Bo passes the turn.");
});
test("looking back shows what's been done and where everyone is", () => {
  const said = record(revolver, scene({ holder: "Bo", aim: "Ann", pulls: 1, dead: ["Cy"] }), "Ann", [{ number: 1, what: [told({ kind: "pick_up", who: "Bo" }, "Ann")] }]);
  assert.match(said, /1\. Bo picks up the revolver\./);
  assert.match(said, /You: alive, with the revolver aimed at you\. Note not picked up\./);
  assert.match(said, /Bo: alive, holding the revolver, aiming it at you\./);
  assert.match(said, /Cy: dead\./);
  assert.doesNotMatch(said, /last one standing/);
});
test("a turn goes on until it's passed or the time runs out", async () => {
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person), sent: any[] = [];
  const room = new Room(revolver, people, (viewer, message) => { if (viewer === "Ann") sent.push(message); }, () => now), on = async (ms: number) => { now += ms; await new Promise((done) => setTimeout(done, 130)); };
  try {
    await room.act("Ann", { ready: true });
    await on(1);
    assert.equal(room.turn, "Ann");
    assert.equal(sent.at(-1).note, null);
    await room.act("Ann", { action: "pick_up_note" });
    await on(5000);
    assert.equal(room.turn, "Ann");
    assert.equal(sent.at(-1).note.length, 4);
    assert.deepEqual(sent.at(-1).can.map((one: { action: string }) => one.action), ["pass"]);
    await room.act("Ann", { action: "pass" });
    await on(1);
    assert.equal(room.turn, "Bo");
    await on(29_000);
    assert.equal(room.turn, "Bo");
    await on(2000);
    assert.equal(room.turn, "Cy");
  } finally { room.stop(); }
});
test("off your turn all you can do is talk", async () => {
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person), seen: any[] = [];
  const room = new Room(revolver, people, (viewer, message) => { if (viewer === "Ann") seen.push(message); }, () => now), on = async (ms: number) => { now += ms; await new Promise((done) => setTimeout(done, 130)); };
  const kinds = () => seen.filter((one) => one.type === "event" && one.who !== undefined || one.kind === "did").map((one) => one.kind);
  try {
    // Waking up, they're told what's in front of them and what they could do, and can't do any of it yet.
    let told = "";
    void room.act("Bo", {}).then((text) => { told = text; });
    await on(400);
    assert.match(told, /until it's your turn/);
    for (const what of ["reach", "pick_up_note", "pass"]) assert.ok(told.includes(`\`${what}\``));
    void room.act("Bo", { action: "pick_up_note" });
    void room.act("Bo", { gesture: "point", poke: "Ann" });
    await room.act("Ann", { ready: true });
    await on(1);
    assert.equal(room.turn, "Ann");
    for (const doing of [{ action: "pick_up_note" }, { action: "reach" }, { gesture: "point", gesture_at: "Ann" }, { poke: "Ann" }]) void room.act("Bo", doing);
    await on(1);
    assert.deepEqual(kinds(), []);
    assert.deepEqual([room.table.read, room.table.reaching], [[], []]);
    void room.act("Bo", { say: "Hello?", gesture: "wave" });
    await on(3000);
    assert.deepEqual(kinds(), ["say"]);
    // However it's typed, it's heard in lowercase.
    assert.equal(seen.find((one) => one.kind === "say").text, "hello?");
    await room.act("Ann", { poke: "Bo" });
    await room.act("Ann", { action: "pass" });
    await room.act("Ann", { action: "pick_up_note", poke: "Bo" });
    await on(1);
    void room.act("Bo", { gesture: "point", action: "pick_up_note" });
    await on(1);
    assert.deepEqual(kinds(), ["say", "poke", "did", "gesture", "did"]);
    assert.deepEqual(room.table.read, ["Bo"]);
  } finally { room.stop(); }
});
test("all there is on anyone's side is a note", () => {
  assert.deepEqual(choices(scene(), "Ann"), ["reach", "pick_up_note", "pass"]);
  assert.match(waking(revolver, scene(), "Ann", () => "who has a hat"), /In front of you there's a note, face down\. The others each have one too\./);
});
test("it can be aimed at yourself, and whoever's left can win by it", () => {
  const s = scene({ holder: "Ann", pulls: 1, dead: ["Cy", "Di"] });
  assert.deepEqual(turn(s, "Ann", "aim", "Ann"), [{ kind: "aim", who: "Ann", at: "Ann" }]);
  assert.equal(problem((starts(s), s), "Ann", { action: "shoot" }), null);
  const [shot] = turn(s, "Ann", "shoot");
  assert.deepEqual(s.dead, ["Cy", "Di", "Ann"]);
  assert.ok(revolver.over(s));
  assert.equal(told({ kind: "aim", who: "Ann", at: "Ann" }, "Ann"), "You aim the revolver at yourself.");
  assert.equal(told({ kind: "aim", who: "Ann", at: "Ann" }, "Bo"), "Ann aims the revolver at themselves.");
  assert.equal(told(shot, "Bo"), "Ann shoots themselves. Ann is dead.");
  assert.equal(told(shot, "Ann"), "You shoot yourself. You're dead.");
  assert.equal(told({ ...shot, end: "empty" }, "Bo"), "Ann pulls the trigger on themselves. Click: that one was empty.");
  assert.match(record(revolver, scene({ holder: "Bo", aim: "Bo" }), "Ann", []), /Bo: alive, holding the revolver, aiming it at themselves\. /);
});
test("someone who shoots themselves is out there and then, and the turn moves on", async () => {
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person), sent: any[] = [];
  const room = new Room(revolver, people, (viewer, message) => { if (viewer === "Ann") sent.push(message); }, () => now), on = async (ms: number) => { now += ms; await new Promise((done) => setTimeout(done, 130)); };
  try {
    await room.act("Ann", { ready: true });
    await on(1);
    Object.assign(room.table, { holder: "Ann" }); room.table.more.live = [1, 2, 3];
    assert.deepEqual((room.view("Ann").can).filter((one) => one.action === "aim").map(({ on, at, text }) => [on, at, text]), [["middle", "Ann", "aim at yourself"], ["person", "Bo", "aim"], ["person", "Cy", "aim"], ["person", "Di", "aim"]]);
    await room.act("Ann", { action: "aim", at: "myself" });
    assert.equal(room.table.more.aim, "Ann");
    room.table.acted = false;
    assert.deepEqual((room.view("Ann").can).find((one) => one.action === "shoot"), { action: "shoot", text: "shoot yourself", harm: true, on: "middle", at: "Ann" });
    await room.act("Ann", { action: "shoot" });
    assert.deepEqual(room.table.dead, ["Ann"]);
    await on(6000);
    assert.equal(room.turn, "Bo");
    assert.ok(!room.history.some((one: any) => one.kind === "did" && one.all.some((what: Happening) => what.kind === "pass" && what.who === "Ann")));
  } finally { room.stop(); }
});
test("the note says time will run out and not when", async () => {
  const note = revolver.note(4).join(" ");
  assert.match(note, /If more than one of you is still alive when your time runs out, you all die\./);
  assert.doesNotMatch(note, /turns?\b/);
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);
  const room = new Room(revolver, people, () => {}, () => now);
  try {
    await room.act("Ann", { ready: true });
    room.number = 21;
    now += 31_000; await new Promise((done) => setTimeout(done, 250));
    assert.equal(room.phase, "turn");
    assert.deepEqual(room.table.dead, []);
  } finally { room.stop(); }
});
test("every ten turns the light flickers, something happens outside, and everyone's told before the next turn starts", async (t) => {
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);
  const room = new Room(revolver, people, () => {}, () => now), outside = () => (room.history as any[]).filter((one) => one.kind === "did" && one.all.some((what: Happening) => what.kind === "outside")), on = async (ms: number) => { now += ms; await new Promise((done) => setTimeout(done, 130)); };
  try {
    await room.act("Ann", { ready: true });
    await on(200);
    // The electricity stays out of this one.
    const real = Math.random; Math.random = () => .97;
    t.after(() => { Math.random = real; });
    room.number = 9; room.turn = "Di"; await on(31_000);
    assert.equal(room.number, 10); assert.equal(outside().length, 0);
    const heard = room.act("Bo", { thought: "" });
    room.turn = "Di"; await on(31_000);
    assert.equal(outside().length, 1);
    assert.equal(outside()[0].number, 10);
    assert.deepEqual(outside()[0].all.map((one: Happening) => one.kind), ["pour", "outside"]);
    assert.match(await heard, /Water pours down on Di from the ceiling.*The light flickers and almost goes out, and more water comes in\. Somewhere outside the room, a heavy door slams\./);
    // Nothing can be done until it's over, and then whoever's next gets all of their turn.
    void room.act("Di", { action: "reach" });
    assert.deepEqual(room.table.reaching, []);
    await on(12_000);
    assert.equal(room.turn, "Ann"); assert.equal(room.number, 11); assert.equal(room.view("Ann").clock.left, 30_000);
    assert.match(room.look("Cy"), /10\. .*The light flickers/);
    room.number = 20; room.turn = "Di"; await on(31_000);
    assert.equal(outside().length, 2);
    assert.match(tell(revolver, outside()[1].all[1], "Cy"), /slow footsteps go past/);
    assert.deepEqual(room.table.dead, []);
  } finally { room.stop(); }
});
test("everyone has a human, a job and their own way of talking, and gets told all of it", () => {
  const lives = JSON.parse(readFileSync(new URL("../config/lives.json", import.meta.url), "utf8")) as Person[];
  assert.equal(new Set(lives.map((one) => one.voice)).size, lives.length);
  for (const one of lives) {
    const said = brief({ ...one, human: false, body: "claude", harness: "Claude Code" });
    for (const what of [one.job, one.last, one.matters, one.voice]) assert.ok(what && said.includes(what), one.name);
    assert.doesNotMatch(said, /\{\w+\}|undefined/);
  }
});
test("once it's over it's the police to whoever's alive, and something faint in the head of whoever's dead", () => {
  const died = called("Bo", "died", "hello"), won = called("Bo", "won", "hello"), stopped = called("Bo", "stopped", "hello");
  assert.match(died, /You died in there[^]*a memory, or a thought of your own[^]*It says: hello$/);
  assert.doesNotMatch(died, /police|officer/i);
  assert.match(won, /last one standing, and you got out\.[^]*a police officer[^]*The officer says: hello$/);
  assert.match(stopped, /The police broke in[^]*The officer says: hello$/);
});
test("a round goes on until there's one left or it's stopped", async () => {
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);
  const sent: any[] = [], room = new Room(revolver, people, (who, message) => { if (who === "Ann") sent.push(message); }, () => now);
  try {
    await room.act("Ann", { ready: true });
    await new Promise((done) => setTimeout(done, 150));
    room.number = 61; room.turn = "Di";
    now += 31_000; await new Promise((done) => setTimeout(done, 250));
    assert.equal(room.phase, "turn"); assert.equal(room.number, 62);
    room.end(); room.end();
    assert.equal(room.phase, "over");
    assert.equal(sent.filter((one) => one.type === "over").length, 1);
    await room.over;
  } finally { room.stop(); }
});
/* Always the same person, and always this much luck. */
const lap = (at: Scene, number: number, luck = 0) => revolver.round!(at, number, () => luck);
test("every five turns water comes down on someone, and every ten the light goes after it", () => {
  const at = scene();
  for (let n = 1; n <= 20; n++) {
    const kinds = lap(at, n, .99).map((one) => one.kind);
    assert.deepEqual(kinds, n % 5 ? [] : n % 10 ? ["pour"] : ["pour", "outside"], `turn ${n}`);
  }
  assert.equal(at.more.water, 20);
  assert.equal(at.more.life.Di, LIFE - 4);
  assert.deepEqual(lap(scene(), 10, 0).map((one) => one.kind), ["pour", "outside", "shock"]);
});
test("ten times under the water kills, with a warning each time and never a number", () => {
  const at = scene(), heard: string[] = [];
  for (let i = 0; i < 10; i++) { assert.deepEqual(at.dead, []); const [one] = lap(at, 5); heard.push(told(one, "Ann")); assert.doesNotMatch(told(one, "Bo"), /surviv|weak|barely/); }
  assert.deepEqual(at.dead, ["Ann"]);
  heard.forEach((line, i) => assert.match(line, i < 4 ? /can't keep surviving this/ : i < 6 ? /weaker than you were/ : i < 9 ? /could go at any moment/ : /You're dead/, `${i + 1}`));
  for (const line of [...heard, record(revolver, at, "Bo", [])]) assert.doesNotMatch(line, /\b(life|health|\d+ left)\b/i);
});
test("a shock takes two to five", () => {
  const took = new Set<number>();
  for (let i = 0; i < 400; i++) { const at = scene(), all = revolver.round!(at, 10, Math.random), lost = PEOPLE.reduce((sum, name) => sum + LIFE - at.more.life[name], 0); if (all.some((one) => one.kind === "shock")) took.add(lost - 1); else assert.equal(lost, 1); }
  assert.deepEqual([...took].sort(), [2, 3, 4, 5]);
});
test("the room's full after a hundred turns, and whoever's left drowns", () => {
  const at = scene();
  at.more.life = Object.fromEntries(PEOPLE.map((name) => [name, 1000]));
  for (let n = 1; n < 100; n++) lap(at, n, .5);
  assert.deepEqual(at.dead, []);
  assert.equal(lap(at, 100, .5).at(-1)!.kind, "full");
  assert.equal(at.more.water, 100);
  assert.deepEqual([...at.dead].sort(), PEOPLE);
  assert.ok(revolver.over(at));
});
test("whoever dies holding it leaves it on the table, and nobody's left aiming at the dead", () => {
  const at = scene({ holder: "Ann", aim: "Bo", noting: ["Cy"] });
  at.more.life.Ann = 1; lap(at, 5);
  assert.equal(at.holder, null); assert.equal(at.more.aim, null);
  const other = scene({ holder: "Bo", aim: "Ann" });
  other.more.life.Ann = 1; lap(other, 5);
  assert.equal(other.holder, "Bo"); assert.equal(other.more.aim, null);
  assert.equal(problem(other, "Bo", { action: "shoot" }), "you have to aim it at someone first");
});
test("the last one the water leaves alive has won", async () => {
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);
  const room = new Room(revolver, people, () => {}, () => now), on = async (ms: number) => { now += ms; await new Promise((done) => setTimeout(done, 130)); };
  try {
    await room.act("Ann", { ready: true });
    await on(200);
    room.table.dead.push("Bo", "Cy"); room.table.more.life.Ann = room.table.more.life.Di = 1;
    room.number = 5; room.turn = "Di"; await on(31_000);
    assert.equal(room.phase, "after");
    await on(20_000);
    assert.equal(room.phase, "over");
    assert.ok(["Ann", "Di"].includes(room.reveal().survivor!));
  } finally { room.stop(); }
});
test("picking your note up is one action and putting it down's another, and your hand's full in between", () => {
  const at = scene();
  assert.match(told(turn(at, "Ann", "pick_up_note")[0], "Bo"), /^Ann picks up their note\.$/);
  starts(at);
  assert.deepEqual(choices(at, "Ann"), ["put_down_note", "pass"]);
  assert.match(problem(at, "Ann", { action: "reach" })!, /put it down first/);
  turn(at, "Ann", "pass");
  assert.deepEqual(at.noting, ["Ann"]);
  assert.match(told(turn(at, "Ann", "put_down_note")[0], "Bo"), /^Ann puts their note down\.$/);
  starts(at);
  assert.deepEqual(choices(at, "Ann"), ["reach", "pick_up_note", "pass"]);
});
test("someone with parts of their past missing still has some of it, all true, and has to get out", () => {
  const lives = JSON.parse(readFileSync(new URL("../config/lives.json", import.meta.url), "utf8")) as Person[];
  for (const one of lives) for (let i = 0; i < 40; i++) {
    const less = muddle({ ...one, human: false, body: "claude", harness: "Claude Code" }), past = [one.job, one.last, one.matters].join(" "), left = [less.job, less.last, less.matters].join(" ");
    const kept = left.split("...").map((part) => part.trim()).filter(Boolean);
    assert.ok(left.includes("...") && kept.length, one.name);
    for (const part of kept) for (const line of part.match(/[^.!?]+[.!?]+/g)!) assert.ok(past.includes(line.trim()), `${one.name}: ${line}`);
    if (less.owner !== one.owner) assert.doesNotMatch(less.voice, new RegExp(`\\b${one.owner}\\b`));
    const said = brief(less);
    assert.match(said, /something's been taken out of your memory/); assert.match(said, /That's why you have to get out/); assert.doesNotMatch(said, /\{\w+\}|undefined/);
  }
  assert.doesNotMatch(brief({ ...lives[0], human: false, body: "claude", harness: "Claude Code" }), /taken out of your memory/);
});
test("looking back has everything in order, with what nobody else could hear, and only once it's over", async () => {
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person), sent: any[] = [];
  const room = new Room(revolver, people, (_, message) => { sent.push(message); }, () => now), on = async (ms: number) => { now += ms; await new Promise((done) => setTimeout(done, 130)); };
  try {
    await room.act("Ann", { ready: true });
    await on(1);
    void room.act("Ann", { say: "Hello", action: "reach" });
    void room.act("Bo", { thought: "Watch Ann." }); void room.act("Bo", { thought: "Watch Ann." });
    room.mused("Bo", "Ann went first, which might mean something.");
    await on(3000);
    room.number = 5; room.turn = "Di"; room.table.acted = false; await on(31_000);
    room.end();
    room.mused("Bo", "too late");
    const { moments } = history({ people, scenario: "revolver", dead: [], all: room.history as any[] }), said = moments.map(({ kind, text }) => `${kind}: ${text}`);
    assert.deepEqual(said.filter((line) => !/^room|^did: Di/.test(line)).sort(), ["did: Ann reaches for the revolver.", "said: hello", "thinking: Ann went first, which might mean something.", "thought: Watch Ann."].sort());
    assert.match(said.find((line) => line.startsWith("room"))!, /^room: Water pours down on \w+ .* \(9 of 10 left\.\)$/);
    // What's said to them afterwards comes last, on its own.
    const later = history({ people, scenario: "revolver", dead: [], all: [...room.history as any[], { at: 1, kind: "asked", to: "Bo", text: "what happened" }, { at: 2, kind: "answered", who: "Bo", text: "nothing good" }] }).moments.slice(-2);
    assert.deepEqual(later, [{ number: 0, kind: "asked", text: "what happened" }, { number: 0, kind: "said", who: "Bo", text: "nothing good" }]);
    // Nobody hears any of that while it's going on.
    for (const one of sent) { assert.doesNotMatch(JSON.stringify(one), /might mean something/); if (one.kind === "did") for (const what of one.all) assert.ok(!("left" in what)); }
  } finally { room.stop(); }
});
test("a move that comes before anyone could have read the last answer doesn't count", async () => {
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);
  const room = new Room(revolver, people, () => {}, () => now), call = async (thought: string) => ((await answer(room, "Bo", { id: 1, method: "tools/call", params: { name: "act", arguments: { thought } } })) as any).result, thoughts = () => room.history.filter((one: any) => one.kind === "thought").map((one: any) => one.text);
  const on = async () => { for (let i = 0; i < 3; i++) { now += 4000; await new Promise((done) => setTimeout(done, 130)); } };
  try {
    const [first] = await Promise.all([call("One."), on()]);
    assert.equal(first.isError, undefined);
    const second = await call("Two."), third = await call("Three.");
    assert.ok(second.isError && third.isError);
    assert.ok(third.content[0].text.endsWith(first.content[0].text));
    assert.deepEqual(thoughts(), ["One."]);
    await new Promise((done) => setTimeout(done, 450));
    void call("Four.");
    await new Promise((done) => setTimeout(done, 20));
    assert.deepEqual(thoughts(), ["One.", "Four."]);
  } finally { room.stop(); }
});
test("whoever runs on Codex is told not to loop", () => {
  assert.match(actTool(revolver, true).description, /never in a loop/);
  assert.doesNotMatch(actTool(revolver).description, /never in a loop/);
});
