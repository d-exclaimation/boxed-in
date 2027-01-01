import assert from "node:assert/strict";
import { test } from "node:test";
import { Room, type Person } from "../server/room.ts";
import { LIFE } from "../server/scenarios/flood.ts";
import { levers, type More } from "../server/scenarios/levers.ts";
import { brief } from "../server/seats.ts";
import { choices, does, lay, problem, type Table } from "../server/table.ts";
import { actTool, noteSays, record, told, waking } from "../server/words.ts";

const PEOPLE = ["Ann", "Bo", "Cy", "Di"];
const scene = (more: Partial<More> = {}, table: Partial<Table<More>> = {}): Table<More> => ({ ...lay(levers, PEOPLE), ...table, more: { ...lay(levers, PEOPLE).more, ...more } });
const turn = (at: Table<More>, who: string, action: string) => { at.acted = false; assert.equal(problem(levers, at, who, { action }), null); const all = does(levers, at, who, { action }); at.acted = false; return all; };

test("a lever stays down until whoever's holding it lets go, and leaves a hand for the note", () => {
  const at = scene();
  assert.deepEqual(choices(levers, at, "Ann"), ["pull", "pick_up_note", "pass"]);
  assert.equal(told(levers, turn(at, "Ann", "pull")[0], "Bo"), "Ann pulls their lever down and holds it there.");
  turn(at, "Ann", "pass");
  assert.deepEqual(at.more.down, ["Ann"]);
  assert.deepEqual(choices(levers, at, "Ann"), ["let_go", "pick_up_note", "pass"]);
  assert.match(problem(levers, at, "Ann", { action: "pull" })!, /already down/);
  turn(at, "Ann", "pick_up_note");
  assert.deepEqual(choices(levers, at, "Ann"), ["let_go", "put_down_note", "pass"]);
  assert.match(record(levers, at, "Bo", []), /- Ann: alive, holding their lever down\. Note in hand\./);
  assert.equal(told(levers, turn(at, "Ann", "let_go")[0], "Ann"), "You let go of your lever, and it goes back up.");
  assert.deepEqual(at.more.down, []);
});
test("three down lets the fourth one go, and the three who did it drown", () => {
  const at = scene();
  turn(at, "Ann", "pull"); turn(at, "Cy", "pull");
  assert.deepEqual(at.dead, []);
  const all = turn(at, "Di", "pull");
  assert.deepEqual(all.map((one) => one.kind), ["pull", "freed", "taken"]);
  assert.equal(told(levers, all[1], "Bo"), "That's three levers down. Your chain comes open.");
  assert.deepEqual([...at.dead].sort(), ["Ann", "Cy", "Di"]);
  assert.ok(levers.over(at));
});
test("the water leaves anyone holding theirs alone", () => {
  const at = scene({ down: ["Ann", "Bo"] });
  for (let i = 0; i < 9; i++) for (const one of levers.round!(at, 5, () => i / 9)) assert.ok(["Cy", "Di"].includes(one.who!));
  assert.deepEqual([at.more.life.Ann, at.more.life.Bo], [LIFE, LIFE]);
});
test("someone who dies falls on theirs, and it can be the third one", () => {
  const at = scene({ life: { Ann: LIFE, Bo: LIFE, Cy: 1, Di: LIFE } });
  assert.deepEqual(levers.round!(at, 5, () => .5).map((one) => one.kind), ["pour", "slump"]);
  assert.deepEqual(at.more.down, ["Cy"]);
  turn(at, "Ann", "pull");
  assert.deepEqual(turn(at, "Di", "pull").map((one) => one.kind), ["pull", "freed", "taken"]);
  const other = scene({ down: ["Ann", "Bo"], life: { Ann: LIFE, Bo: LIFE, Cy: 1, Di: LIFE } });
  // It stops there, whatever else was coming that turn.
  assert.deepEqual(levers.round!(other, 10, () => 0).map((one) => one.kind), ["pour", "slump", "freed", "taken"]);
  assert.deepEqual([...other.dead].sort(), ["Ann", "Bo", "Cy"]);
});
test("everyone still drowns if they're all there at the end", () => {
  const at = scene({ life: Object.fromEntries(PEOPLE.map((name) => [name, 1000])) });
  for (let n = 1; n <= 100; n++) levers.round!(at, n, () => .5);
  assert.deepEqual([...at.dead].sort(), PEOPLE);
});
test("what they're told is about levers, with nothing in the middle", () => {
  const said = [waking(levers, scene(), "Ann", () => "who has a hat"), noteSays(levers, scene()), record(levers, scene(), "Ann", []), JSON.stringify(actTool(levers)), brief({ name: "Ann", life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: false, body: "claude", harness: "Claude Code" }, levers)];
  for (const one of said) assert.doesNotMatch(one, /undefined|\{\w+\}|in the middle of the table|reach for/, one);
  assert.match(said[1], /Anyone who dies falls on their lever, and it stays down\./); assert.match(said[1], /It only opens once\. The fourth one walks out, and the water takes the three who were holding it open\./); assert.doesNotMatch(said[1], /~|\.\.\.|smudged|turns?\b/);
});
test("in the room, the third one ends it", async () => {
  let now = 0;
  const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);
  const room = new Room(levers, people, () => {}, () => now), on = async (ms: number) => { now += ms; await new Promise((done) => setTimeout(done, 130)); };
  try {
    await room.act("Ann", { ready: true }); await on(1);
    room.table.more.down = ["Bo", "Cy"];
    assert.deepEqual(room.view("Ann").can.map((one) => [one.action, one.on]), [["pull", "own"], ["pick_up_note", "note"], ["pass", "turn"]]);
    await room.act("Ann", { action: "pull" });
    assert.equal(room.phase, "after");
    await on(40_000);
    assert.equal(room.phase, "over");
    assert.equal(room.reveal().survivor, "Di");
  } finally { room.stop(); }
});
