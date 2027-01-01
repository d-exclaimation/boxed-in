import assert from "node:assert/strict";
import { test } from "node:test";
import { history } from "../server/history.ts";
import { Room, type Person } from "../server/room.ts";
import { FULL, LIFE } from "../server/scenarios/flood.ts";
import { revolver } from "../server/scenarios/revolver.ts";
import { FAILS, READS, screen, SHOWS, terminal, there, type Line, type More } from "../server/scenarios/terminal.ts";
import { alive, choices, does, lay, problem, type Happening, type Step, type Table } from "../server/table.ts";
import { actTool, noteSays, record, standing, told, waking } from "../server/words.ts";

const PEOPLE = ["Ann", "Bo", "Cy", "Di"], LINES: Line[] = ["zap", "pour", "pours", "soak", "dark", "rise", "shocks", "safe", "fix"];
const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);
/* The lines in an order that's known, with Ann holding it. */
const scene = (more: Partial<More> = {}, holder: string | null = "Ann"): Table<More> => { const at = lay(terminal, PEOPLE); Object.assign(at.more, { lines: LINES, ...more }); at.holder = holder; return at; };
const run = (at: Table<More>, line: Line, who = "Ann", random = Math.random) => { at.acted = false; at.holder = who; const step: Step = { action: "run", box: there(at).findIndex((one) => one.line === line) + 1 }; assert.equal(problem(terminal, at, who, step), null); return does(terminal, at, who, step, random); };
const say = (all: Happening[], you: string | null) => all.map((one) => told(terminal, one, you)).join(" ");
const hurt = (at: Table<More>) => PEOPLE.filter((who) => at.more.life[who] < LIFE);

test("it's picked up the way the revolver is, and it goes back once it's been used", () => {
  const at = scene({}, null), turn = (step: Step) => { at.acted = false; assert.equal(problem(terminal, at, "Ann", step), null); return does(terminal, at, "Ann", step); };
  assert.deepEqual(choices(terminal, at, "Ann"), choices(revolver, lay(revolver, PEOPLE), "Ann"));
  assert.match(problem(terminal, at, "Ann", { action: "pick_up" })!, /reach for it first/);
  turn({ action: "reach" }); turn({ action: "pick_up" }); at.acted = false;
  assert.deepEqual(choices(terminal, at, "Ann"), ["run", "put_back", "pick_up_note", "pass"]); assert.match(problem(terminal, at, "Bo", { action: "run", box: 1 })!, /aren't holding the laptop/);
  assert.match(problem(terminal, at, "Ann", { action: "run" })!, /which line\? give its number in `line`, from 1 to 8/);
  turn({ action: "run", box: LINES.indexOf("rise") + 1 }); assert.equal(at.holder, null); at.acted = false; assert.ok(!choices(terminal, at, "Ann").includes("run"));
});
test("each line does what it's for", () => {
  const one = scene(); run(one, "zap"); assert.equal(hurt(one).length, 1);
  const two = scene(); run(two, "pour"); assert.deepEqual(hurt(two).map((who) => two.more.life[who]), [LIFE - 1]);
  const some = new Set<number>(); for (let i = 0; i < 60; i++) { const at = scene(); run(at, "pours"); some.add(hurt(at).length); } assert.deepEqual([...some].sort(), [2, 3]);
  const all = scene(); run(all, "soak"); assert.deepEqual(hurt(all), PEOPLE);
  const shocked = scene(), said = run(shocked, "shocks"); assert.deepEqual(hurt(shocked), PEOPLE); assert.ok(PEOPLE.every((who) => shocked.more.life[who] <= LIFE - 2 && shocked.more.life[who] >= LIFE - 5)); assert.match(say(said, "Bo"), /into all of you at once\. You're /);
  const up = scene(); run(up, "rise"); assert.ok(up.more.water > 0 && up.more.water < FULL); assert.deepEqual(hurt(up), []);
  const safe = scene(); assert.match(say(run(safe, "safe"), "Bo"), /^Ann runs line 8 on the laptop: ".+" Nothing happens\.$/); assert.deepEqual([hurt(safe), safe.more.water], [[], 0]);
});
test("whoever ran it can be the one it goes for, and everyone going at once ends it", () => {
  const who = new Set<string>(); for (let i = 0; i < 200; i++) { const at = scene(); run(at, "zap"); who.add(hurt(at)[0]); } assert.deepEqual([...who].sort(), PEOPLE);
  const at = scene({ life: { Ann: 2, Bo: 2, Cy: 2, Di: 2 } }), all = run(at, "shocks"); assert.deepEqual(alive(at), []); assert.ok(terminal.over(at)); assert.match(say(all, null), /Ann, Bo, Cy and Di are dead\./);
});
test("nobody can read it, and nothing they're told says there's a way to", () => {
  for (let i = 0; i < 50; i++) {
    const at = scene(), all = screen(at); assert.equal(new Set(all).size, 8); assert.ok(all.every((text) => !/[~"`\[\]]/.test(text) && !/shock|water|lamp|safe|person/i.test(text)));
    const words = [JSON.stringify(actTool(terminal)), waking(terminal, at, "Ann", () => ""), standing(terminal, at, "Ann", "Ann", 1, 30), standing(terminal, at, "Bo", "Ann", 1, 30), record(terminal, at, "Ann", []), JSON.stringify(terminal.brief), noteSays(terminal, at)].join(" ");
    assert.doesNotMatch(words, /decod|encod|encrypt|gibberish|hidden|functional|can be read|flicker/i);
  }
  // Only whoever's got it sees what's on it.
  const at = scene(); assert.match(standing(terminal, at, "Ann", "Ann", 1, 30), /The laptop's screen says:\n1\. /); assert.doesNotMatch(standing(terminal, at, "Bo", "Ann", 1, 30), /screen says/);
  assert.deepEqual([(terminal.view(at, "Ann") as any).screen?.length, (terminal.view(at, "Bo") as any).screen, (terminal.view(at, null) as any).screen?.length], [8, null, 8]);
});
test("the line that decodes it turns up later and fails before it works, and then everything's plain", () => {
  const at = scene(); assert.match(problem(terminal, at, "Ann", { action: "run", box: 9 })!, /from 1 to 8/);
  for (let i = 0; i < SHOWS; i++) { assert.equal(screen(at).length, 8); run(at, "safe"); }
  assert.equal(screen(at).length, 9); assert.ok(there(at).some((one) => one.line === "fix"));
  for (let i = 0; i < FAILS; i++) { const all = run(at, "fix"); assert.match(say(all, "Bo"), /The screen flickers, and nothing happens\.$/); assert.doesNotMatch(say(all, "Ann"), /decode/); assert.match(say(all, null), /That's the line that decodes it/); assert.equal(at.more.fixed, null); }
  assert.match(say(run(at, "fix", "Cy"), "Bo"), /Everything on the laptop can be read now\.$/); assert.equal(at.more.fixed, "Cy");
  assert.deepEqual([...screen(at)].sort(), Object.values(READS).sort()); assert.match(terminal.was!(at), /The line that saves everyone never worked\. Cy got the laptop decoded/);
  at.holder = "Bo"; for (const line of [/^\d\. shock everyone$/m, /^\d\. save everyone \(not functional\)$/m]) assert.match(standing(terminal, at, "Bo", "Bo", 9, 30), line);
  assert.match(say(run(at, "soak", "Bo"), "Ann"), /^Bo runs line \d on the laptop: "pour water on everyone"/); assert.match(say(run(at, "safe", "Bo"), "Ann"), /Nothing happens\.$/);
});
test("every run shuffles the lines and scrambles them again, until it's decoded", () => {
  const spots = new Set<number>(), late = new Set<number>();
  for (let i = 0; i < 200; i++) {
    const at = scene(), seen = new Set(at.more.codes);
    for (let n = 1; n <= SHOWS; n++) { run(at, "safe"); at.more.codes.forEach((code) => seen.add(code)); assert.equal(seen.size, 9 * (n + 1)); }
    assert.deepEqual([...at.more.lines].sort(), [...LINES].sort());
    spots.add(there(at).findIndex((one) => one.line === "soak")); late.add(there(at).findIndex((one) => one.line === "fix"));
    // Run by the number it has now.
    run(at, "soak"); assert.deepEqual(hurt(at), PEOPLE);
  }
  assert.equal(spots.size, 9); assert.equal(late.size, 9);
  // Once it can be read they still move, and still say what they do.
  const at = scene({ fixed: "Cy" }), orders = new Set<string>(); for (let i = 0; i < 20; i++) { run(at, "safe"); orders.add(screen(at).join()); assert.deepEqual([...screen(at)].sort(), Object.values(READS).sort()); } assert.ok(orders.size > 15);
  // Putting it back without running anything leaves them as they were.
  const still = scene(), was = screen(still); does(terminal, still, "Ann", { action: "put_back" }); assert.deepEqual(screen(still), was);
});
test("the note's the revolver's, but for saying outright that one of the lines saves them all", () => {
  const is = terminal.note(4), was = revolver.note(4); assert.equal(is.length, was.length); assert.deepEqual(is.filter((line) => !was.includes(line)), [is[2]]);
  assert.match(is[2], /one of the lines on its screen saves all of you\./); assert.doesNotMatch(is[2], /safe mode|chain|open|walk|shock|water|lamp|functional/i);
});
test("with the lamp out, only the laptop can be seen, until the next time round's over", () => {
  const at = scene(); assert.match(say(run(at, "dark"), "Bo"), /The lamp goes out and stays out/); assert.ok(terminal.unlit!(at)); assert.match(standing(terminal, at, "Bo", "Bo", 1, 30), /- Ann: alive\. It's too dark/);
  assert.deepEqual(terminal.round!(at, 1, Math.random).map((one) => one.kind), []); assert.ok(terminal.unlit!(at));
  assert.deepEqual(terminal.round!(at, 2, Math.random).map((one) => one.kind), ["light"]); assert.ok(!terminal.unlit!(at));
});
test("a whole round's told from start to finish", async () => {
  const sent: any[] = [], room = new Room(terminal, people, (_, what) => sent.push(what)); room.stop();
  Object.assign(room.table.more, { lines: LINES });
  room.table.holder = "Ann"; (room as any).phase = "turn"; void room.act("Ann", { action: "run", line: 4 });
  const did = sent.findLast((one) => one.kind === "did"); assert.deepEqual(did.all.map((one: any) => one.kind), ["run", "soak"]); assert.ok(!("left" in did.all[1]) && !("hows" in did.all[1]));
  const back = history({ people, scenario: "terminal", dead: [], all: room.history, table: room.table }); assert.match(back.moments.map((one) => one.text).join(" "), /Ann runs line 4.*Water pours down on all of them at once.*Out of 10: Ann 9/); assert.match(back.was!, /nobody got it to work/);
});
