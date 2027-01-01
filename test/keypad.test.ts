import assert from "node:assert/strict";
import { test } from "node:test";
import { history } from "../server/history.ts";
import { Room, type Person } from "../server/room.ts";
import { LIFE } from "../server/scenarios/flood.ts";
import { keypad, type More } from "../server/scenarios/keypad.ts";
import { brief } from "../server/seats.ts";
import { choices, does, lay, problem, type Happening, type Table } from "../server/table.ts";
import { actTool, noteSays, record, told, waking } from "../server/words.ts";

const PEOPLE = ["Ann", "Bo", "Cy", "Di"], CODES = { Ann: "1110", Bo: "2220", Cy: "3330", Di: "4440" }, HOLDS = { Ann: "Bo", Bo: "Cy", Cy: "Di", Di: "Ann" };
const scene = (more: Partial<More> = {}, table: Partial<Table<More>> = {}): Table<More> => ({ ...lay(keypad, PEOPLE), ...table, more: { ...lay(keypad, PEOPLE).more, codes: { ...CODES }, holds: { ...HOLDS }, ...more } });
/* Someone's one thing. Typing something in takes a turn before it, to reach. */
const turn = (at: Table<More>, who: string, action: string, code?: string) => { if (action === "enter" && !at.reaching.includes(who)) turn(at, who, "reach"); at.acted = false; assert.equal(problem(keypad, at, who, { action, code }), null); const all = does(keypad, at, who, { action, code }); at.acted = false; return all; };
const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);

test("everyone's code is in somebody else's note, and no two are the same", () => {
  for (let i = 0; i < 300; i++) {
    const { codes, holds } = lay(keypad, PEOPLE).more;
    assert.equal(new Set(Object.values(codes)).size, 4);
    for (const code of Object.values(codes)) assert.match(code, /^\d{4}$/);
    assert.deepEqual(Object.values(holds).sort(), PEOPLE);
    for (const who of PEOPLE) assert.notEqual(holds[who], who);
  }
});
test("the sealed note takes one turn to rip and another to read, and only its holder finds out", () => {
  const at = scene();
  assert.deepEqual(choices(keypad, at, "Ann"), ["reach", "rip", "pick_up_note", "pass"]);
  assert.match(problem(keypad, at, "Ann", { action: "read_sealed" })!, /rip it open first/);
  assert.equal(told(keypad, turn(at, "Ann", "rip")[0], "Bo"), "Ann rips their sealed note open.");
  assert.deepEqual(choices(keypad, at, "Ann"), ["reach", "read_sealed", "pick_up_note", "pass"]);
  const [read] = turn(at, "Ann", "read_sealed");
  assert.equal(told(keypad, read, "Bo"), "Ann reads their sealed note.");
  assert.equal(told(keypad, read, null), "Ann reads their sealed note. Bo's code is 2220.");
  assert.equal(keypad.says!(at, "Ann", "read_sealed"), "Your sealed note says:\n\n> Bo's code is 2220.");
  assert.match(record(keypad, at, "Ann", []), /Your sealed note says Bo's code is 2220\./);
  for (const who of ["Bo", "Cy", "Di"]) assert.doesNotMatch(record(keypad, at, who, []), /2220/);
  assert.doesNotMatch(JSON.stringify(keypad.view(at)), /2220/);
  // One hand's got it now, so there's one left to type with.
  assert.deepEqual(choices(keypad, at, "Ann"), ["reach", "put_down_sealed", "pass"]);
  assert.match(problem(keypad, at, "Ann", { action: "pick_up_note" })!, /hand's full/);
  turn(at, "Ann", "put_down_sealed");
  turn(at, "Ann", "pick_up_note");
  assert.deepEqual(choices(keypad, at, "Ann"), ["reach", "put_down_note", "pass"]);
  assert.match(problem(keypad, at, "Ann", { action: "read_sealed" })!, /put it down first/);
});
test("a hand goes out to it for everyone to see, a turn before anything's typed", () => {
  const at = scene();
  assert.match(problem(keypad, at, "Ann", { action: "enter", code: "2220" })!, /hand on it first, a turn before/);
  const [hand] = turn(at, "Ann", "reach");
  assert.equal(told(keypad, hand, "Bo"), "Ann reaches for the keypad."); assert.match(record(keypad, at, "Bo", []), /- Ann: alive, hand on the keypad/);
  assert.deepEqual(choices(keypad, at, "Ann"), ["enter", "rip", "pick_up_note", "pass"]);
  // More than one of them can have a hand on it, and doing anything else takes it away.
  turn(at, "Bo", "reach");
  assert.deepEqual(at.reaching, ["Ann", "Bo"]);
  assert.deepEqual(turn(at, "Ann", "pass").map((one) => told(keypad, one, "Bo")), ["Ann takes their hand off the keypad.", "Ann passes the turn."]);
  // Passing the same turn you reached leaves it there.
  at.acted = false; does(keypad, at, "Ann", { action: "reach" }); does(keypad, at, "Ann", { action: "pass" });
  assert.deepEqual(at.reaching, ["Bo", "Ann"]);
  turn(at, "Ann", "enter", "9999");
  assert.deepEqual(at.reaching, ["Bo"]);
});
test("a code is four digits, and a wrong one waters everybody once", () => {
  const at = scene();
  turn(at, "Bo", "reach");
  assert.match(problem(keypad, at, "Bo", { action: "enter" })!, /four digits/);
  assert.match(problem(keypad, at, "Bo", { action: "enter", code: "12" })!, /four digits/);
  const [typed, water] = turn(at, "Bo", "enter", "9999");
  assert.equal(told(keypad, typed, "Ann"), "Bo types 9999 into the keypad. The screen says WRONG.");
  assert.match(told(keypad, water, "Ann"), /^Water pours down on all of you at once.*You're alive, but you can't keep surviving this\.$/);
  assert.match(told(keypad, water, null), /^Water pours down on all of them at once/);
  assert.deepEqual(Object.values(at.more.life), PEOPLE.map(() => LIFE - 1));
  assert.match(record(keypad, at, "Ann", []), /Typed in so far: 9999 by Bo, wrong\./);
});
test("it can kill some of them, and everyone's told who", () => {
  const at = scene({ life: { Ann: 5, Bo: 1, Cy: 1, Di: 4 } });
  const [, water] = turn(at, "Di", "enter", "9999");
  assert.deepEqual(at.dead, ["Bo", "Cy"]);
  assert.match(told(keypad, water, "Di"), /You could go at any moment\. Bo and Cy are dead\.$/);
  assert.match(told(keypad, water, "Bo"), /You're dead\. Cy is dead\.$/);
});
test("the right one drowns everyone but whoever it's for, whoever typed it", () => {
  for (const who of ["Ann", "Bo"]) {
    const at = scene(), [typed, water] = turn(at, who, "enter", "2220");
    assert.equal(typed.right, true);
    assert.deepEqual([...at.dead].sort(), ["Ann", "Cy", "Di"]);
    assert.ok(keypad.over(at));
    assert.equal(told(keypad, water, "Ann"), "Water comes down on everyone but Bo, and this time it doesn't stop. You, Cy and Di are dead.");
    assert.equal(told(keypad, water, "Bo"), "Water comes down on everyone but you, and this time it doesn't stop. Ann, Cy and Di are dead.");
  }
});
test("somebody's code backwards kills them, and nobody else", () => {
  const codes = { Ann: "1112", Bo: "2234", Cy: "3345", Di: "4456" }, at = scene({ codes }), [typed, shock] = turn(at, "Ann", "enter", "4322");
  assert.equal(told(keypad, typed, "Di"), "Ann types 4322 into the keypad. The screen says SHOCK.");
  assert.equal(told(keypad, shock, "Di"), "Electricity goes into Bo, and it doesn't stop. Bo is dead.");
  assert.equal(told(keypad, shock, "Bo"), "Electricity goes into you, and it doesn't stop. You're dead.");
  assert.deepEqual([at.dead, at.more.life.Ann, at.more.life.Cy, at.more.water], [["Bo"], LIFE, LIFE, 0]);
  assert.match(record(keypad, at, "Di", []), /4322 by Ann, which killed Bo\./);
  // It's only wrong once they're dead, and it does the same to whoever's typing it.
  assert.equal(turn(at, "Ann", "enter", "4322")[1].kind, "soak");
  assert.equal(turn(at, "Ann", "enter", "2111")[1].kind, "jolt");
  assert.ok(!keypad.over(at));
  turn(at, "Cy", "enter", "6544");
  assert.ok(keypad.over(at));
  for (let i = 0; i < 500; i++) { const all = Object.values(lay(keypad, PEOPLE).more.codes); for (const code of all) assert.ok(!all.includes([...code].reverse().join(""))); }
});
test("a dead person's code doesn't open anything", () => {
  const at = scene({}, { dead: ["Bo"] });
  assert.equal(turn(at, "Ann", "enter", "2220")[0].right, false);
  assert.deepEqual(at.dead, ["Bo"]);
});
test("the water and the electricity keep the same time here", () => {
  const at = scene(), kinds = (n: number, luck: number) => keypad.round!(at, n, () => luck).map((one) => one.kind);
  assert.deepEqual([kinds(4, 0), kinds(5, .99), kinds(10, .99), kinds(10, 0)], [[], ["pour"], ["pour", "outside"], ["pour", "outside", "shock"]]);
});
test("what they're told says what's there, and that only one gets out", () => {
  const woke = waking(keypad, scene(), "Ann", () => "who has a hat"), note = noteSays(keypad, scene()), tool = JSON.stringify(actTool(keypad));
  assert.match(woke, /there's a keypad fixed to the table/); assert.match(woke, /One's face down, and the other's sealed shut/);
  assert.match(note, /It only opens once\. Whoever's code it is walks out, and the water takes everyone else\./); assert.doesNotMatch(note, /~|\.\.\.|smudged|turns?\b|last one standing/);
  assert.match(tool, /`enter`, with `code`/); assert.match(tool, /`reach`: put your hand on the keypad/); assert.doesNotMatch(tool, /pick it up, on|undefined|"box"/);
  assert.match(brief({ ...people[0], name: "Ann" }, keypad), /typing in a code once your hand's on it\./);
  assert.doesNotMatch([woke, note, record(keypad, scene(), "Ann", [])].join(), /undefined|\{\w+\}/);
});
test("in the room, nobody's sent a code that isn't theirs to see", async () => {
  let now = 0;
  const sent = new Map<string | null, any[]>(), room = new Room(keypad, people, (viewer, message) => { sent.set(viewer, [...(sent.get(viewer) ?? []), message]); }, () => now), on = async (ms: number) => { now += ms; await new Promise((done) => setTimeout(done, 130)); };
  try {
    Object.assign(room.table.more, { codes: { ...CODES }, holds: { ...HOLDS } });
    await room.act("Ann", { ready: true }); await on(1);
    assert.deepEqual(sent.get("Ann")!.at(-1).can.map((one: any) => [one.action, one.on, !!one.code]), [["reach", "middle", false], ["rip", "own", false], ["pick_up_note", "note", false], ["pass", "turn", false]]);
    await room.act("Ann", { action: "rip" }); room.table.acted = false;
    await room.act("Ann", { action: "read_sealed" });
    assert.deepEqual(sent.get("Ann")!.at(-1).page, ["Bo's code", "2220"]);
    assert.doesNotMatch(JSON.stringify(sent.get("Bo")), /2220/);
    room.table.acted = false;
    await room.act("Ann", { action: "enter", code: "2220" });
    assert.equal(room.table.more.typed.length, 0);
    await room.act("Ann", { action: "reach" }); room.table.acted = false;
    assert.deepEqual([sent.get("Bo")!.at(-1).reaching, sent.get("Ann")!.at(-1).can.length], [["Ann"], 1]);
    await room.act("Ann", { action: "enter", code: " 9 9-99 " });
    assert.doesNotMatch(JSON.stringify(sent.get("Bo")), /"hows"|"left":\{/);
    await on(12_000); room.table.acted = false;
    await room.act("Ann", { action: "reach" }); room.table.acted = false;
    await room.act("Ann", { action: "enter", code: "2220", say: "You're first, Bo" });
    assert.equal(room.phase, "after");
    // The last thing she says is before it kills her.
    const went = (room.history as any[]).map((one) => (one.kind === "did" ? one.all[0].code : one.text)).filter((one) => one === "2220" || one === "you're first, bo");
    assert.deepEqual(went, ["you're first, bo", "2220"]);
    await on(30_000);
    assert.equal(room.reveal().survivor, "Bo");
    const { moments } = history({ people, scenario: "keypad", dead: room.table.dead, all: room.history as any[] }), all = moments.map((one) => one.text).join("\n");
    assert.match(all, /Ann reads their sealed note\. Bo's code is 2220\./);
    assert.match(all, /\(Out of 10: Ann 9, Bo 9, Cy 9, Di 9\.\)/);
    assert.match(all, /Bo's chain falls open\./);
  } finally { room.stop(); }
});
