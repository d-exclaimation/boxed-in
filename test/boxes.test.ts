import assert from "node:assert/strict";
import { test } from "node:test";
import { history } from "../server/history.ts";
import { Room, type Person } from "../server/room.ts";
import { boxes, HAS, type More, type What } from "../server/scenarios/boxes.ts";
import { LIFE } from "../server/scenarios/flood.ts";
import { brief } from "../server/seats.ts";
import { choices, does, lay, problem, type Table } from "../server/table.ts";
import { actTool, noteSays, record, standing, told, waking } from "../server/words.ts";

/* Ann's key is in 1, Bo's in 2, Cy's in 3 and Di's in 4. Ann's sealed note's about 5, Bo's 6, Cy's 1 and Di's 2. */
const PEOPLE = ["Ann", "Bo", "Cy", "Di"], IN: What[] = ["key", "key", "key", "key", "wired", "wired", "wired", "empty", "water", "water", "empty", "empty"], KEYS = { Ann: 1, Bo: 2, Cy: 3, Di: 4 }, NOTES = { Ann: 5, Bo: 6, Cy: 1, Di: 2 };
const scene = (more: Partial<More> = {}, table: Partial<Table<More>> = {}): Table<More> => ({ ...lay(boxes, PEOPLE), ...table, more: { ...lay(boxes, PEOPLE).more, boxes: [...IN], keys: { ...KEYS }, notes: { ...NOTES }, ...more } });
/* Someone's one thing. Opening one takes a turn before it, to reach. */
const turn = (at: Table<More>, who: string, action: string, box?: number) => { if (action === "open" && at.over[who] !== box) turn(at, who, "reach", box); at.acted = false; assert.equal(problem(boxes, at, who, { action, box }), null); const all = does(boxes, at, who, { action, box }); at.acted = false; return all; };
const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);

test("everyone's key is in a box, and every sealed note is about a wired one or somebody else's key", () => {
  const where = new Set<number>();
  for (let i = 0; i < 500; i++) {
    const { boxes: all, notes, keys } = lay(boxes, PEOPLE).more, about = Object.values(notes);
    assert.deepEqual([...all].sort(), [...HAS].sort()); assert.equal(all.length, 12);
    assert.deepEqual(Object.values(keys).sort((a, b) => a - b), all.flatMap((what, i) => (what === "key" ? [i + 1] : [])));
    assert.equal(new Set(about).size, 4);
    assert.deepEqual(about.map((box) => all[box - 1]).sort(), ["key", "key", "wired", "wired"]);
    for (const who of PEOPLE) assert.notEqual(notes[who], keys[who]);
    where.add(keys.Ann);
  }
  assert.equal(where.size, 12);
});
test("the sealed note says one or the other, and only to whoever's it is", () => {
  const at = scene();
  assert.deepEqual(choices(boxes, at, "Ann"), ["look_in", "reach", "rip", "pick_up_note", "pass"]);
  assert.match(problem(boxes, at, "Ann", { action: "read_sealed" })!, /rip it open first/);
  turn(at, "Ann", "rip");
  const [read] = turn(at, "Ann", "read_sealed");
  assert.equal(told(boxes, read, "Bo"), "Ann reads their sealed note."); assert.equal(told(boxes, read, null), "Ann reads their sealed note. Box 5 is wired.");
  assert.equal(boxes.says!(at, "Ann", "read_sealed"), "Your sealed note says:\n\n> Box 5 is wired."); assert.deepEqual(boxes.page!(at, "Ann"), ["This one's wired", "box 5"]);
  assert.match(record(boxes, at, "Ann", []), /Your sealed note says box 5 is wired\./); assert.equal(boxes.hints!(at, "Ann")[4], "your sealed note: it's wired");
  turn(at, "Cy", "rip"); turn(at, "Cy", "read_sealed");
  assert.deepEqual(boxes.page!(at, "Cy"), ["There's a key in", "box 1"]); assert.match(record(boxes, at, "Cy", []), /Your sealed note says there's a key in box 1\./);
  assert.equal(boxes.hints!(at, "Cy")[0], "your sealed note: there's a key in it");
  // Whose it is, and that it's never theirs, nobody says.
  assert.doesNotMatch([record(boxes, at, "Cy", []), ...boxes.hints!(at, "Cy"), noteSays(boxes, at)].join(), /Ann's key|your own/);
  for (const who of ["Bo", "Di"]) assert.doesNotMatch([record(boxes, at, who, []), ...boxes.hints!(at, who), JSON.stringify(boxes.view(at))].join(), /is wired|it's wired|a key in|key in it/);
  // There's one hand left for a box or a match, but not for the other note.
  assert.deepEqual(choices(boxes, at, "Ann"), ["look_in", "reach", "put_down_sealed", "pass"]);
});
test("a match shows one person what's in one box, once, and the others only see which", () => {
  const at = scene();
  for (const box of [undefined, 0, 13, 1.5, NaN]) assert.match(problem(boxes, at, "Ann", { action: "look_in", box })!, /which one\?/);
  const [look] = turn(at, "Ann", "look_in", 2);
  assert.equal(told(boxes, look, "Bo"), "Ann lights their match and looks into box 2."); assert.equal(told(boxes, look, "Ann"), "You light your match and look into box 2.");
  assert.equal(told(boxes, look, null), "Ann lights their match and looks into box 2. It's got Bo's key in it. If it gets opened Bo walks out, and everyone else dies.");
  assert.equal(boxes.says!(at, "Ann", "look_in"), "You look into box 2. It's got Bo's key in it. If it gets opened Bo walks out, and everyone else dies, you too.");
  for (const who of ["Bo", "Cy", "Di"]) { const all = [record(boxes, at, who, []), standing(boxes, at, who, "Ann", 1, 9), ...boxes.hints!(at, who)].join(); assert.match(all, /Looked into: 2 by Ann/); assert.match(all, /Ann looked inside/); assert.doesNotMatch(all, /key in it/); }
  assert.deepEqual(choices(boxes, at, "Ann"), ["reach", "rip", "pick_up_note", "pass"]); assert.match(problem(boxes, at, "Ann", { action: "look_in", box: 1 })!, /used your match/);
  assert.deepEqual(boxes.seen!(at, "Ann")!.slice(0, 3), ["2", "key", "Bo"]); assert.equal(boxes.seen!(at, "Bo"), null);
  turn(at, "Cy", "look_in", 3);
  assert.equal(boxes.says!(at, "Cy", "look_in"), "You look into box 3. It's got your key in it. If it gets opened you walk out, and everyone else dies.");
  assert.match(record(boxes, scene({ looked: { Ann: 2 } }, { dead: ["Bo"] }), "Ann", []), /It's got Bo's key in it\. Bo is dead, so it's no use to anyone\./);
});
test("a hand goes out to a box for everyone to see, a turn before it's opened", () => {
  const at = scene();
  assert.match(problem(boxes, at, "Ann", { action: "open", box: 1 })!, /hand on it first, a turn before/); assert.match(problem(boxes, at, "Ann", { action: "reach" })!, /which one\?/);
  const [hand] = turn(at, "Ann", "reach", 11);
  assert.equal(told(boxes, hand, "Bo"), "Ann reaches for box 11."); assert.equal(at.more.lifted.length, 0);
  assert.match(record(boxes, at, "Bo", []), /- Ann: alive, hand on box 11/); assert.equal(boxes.hints!(at, "Bo")[10], "Ann reaching for it");
  assert.match(problem(boxes, at, "Ann", { action: "open", box: 1 })!, /your hand's on box 11, not that one/); assert.match(standing(boxes, at, "Ann", "Ann", 2, 30), /`open`: open box 11, which your hand's on/);
  // It can move to another one, and anything that isn't about a box takes it away.
  assert.deepEqual(turn(at, "Ann", "reach", 12).map((one) => told(boxes, one, "Bo")), ["Ann reaches for box 12."]); assert.deepEqual(at.over, { Ann: 12 });
  assert.deepEqual(turn(at, "Ann", "pass").map((one) => told(boxes, one, "Bo")), ["Ann takes their hand off box 12.", "Ann passes the turn."]); assert.deepEqual([at.reaching, at.over], [[], {}]);
  // Two of them can have a hand on the same one, and whoever's turn comes first opens it.
  turn(at, "Ann", "reach", 11); turn(at, "Bo", "reach", 11);
  assert.deepEqual(turn(at, "Ann", "open", 11).map((one) => told(boxes, one, "Cy")), ["Ann opens box 11. It's empty.", "Bo takes their hand off box 11."]); assert.deepEqual([at.reaching, at.over], [[], {}]);
  assert.match(problem(boxes, at, "Bo", { action: "reach", box: 11 })!, /still shut/);
});
test("what's in a box happens to whoever it should", () => {
  const at = scene();
  const [water, soak] = turn(at, "Bo", "open", 9);
  assert.equal(told(boxes, water, "Ann"), "Bo opens box 9. It sets the water off."); assert.match(told(boxes, soak, "Ann"), /^Water pours down on all of you/); assert.deepEqual(Object.values(at.more.life), PEOPLE.map(() => LIFE - 1));
  const [wired, jolt] = turn(at, "Cy", "open", 5);
  assert.equal(told(boxes, wired, "Cy"), "You open box 5. It's wired."); assert.equal(told(boxes, jolt, "Ann"), "Electricity goes into Cy, and it doesn't stop. Cy is dead."); assert.deepEqual(at.dead, ["Cy"]); assert.ok(!boxes.over(at));
  // Cy's key isn't any use to anyone now.
  const theirs = turn(at, "Di", "open", 3);
  assert.deepEqual(theirs.map((one) => told(boxes, one, "Ann")), ["Di opens box 3. It's got Cy's key in it."]); assert.ok(!boxes.over(at));
  assert.match(record(boxes, at, "Ann", []), /Still shut: 1, 2, 4, 6, 7, 8, 10, 11, 12\. Opened: 9 by Bo, which set the water off; 5 by Cy, which was wired and killed them; 3 by Di, which had Cy's key in it\./);
  // It lets out whoever it's for, not whoever opened it.
  const [key, taken] = turn(at, "Di", "open", 1);
  assert.equal(told(boxes, key, "Bo"), "Di opens box 1. It's got Ann's key in it."); assert.equal(told(boxes, key, "Ann"), "Di opens box 1. It's got your key in it.");
  assert.equal(told(boxes, taken, "Di"), "Water comes down on everyone but Ann, and this time it doesn't stop. You and Bo are dead."); assert.deepEqual([...at.dead].sort(), ["Bo", "Cy", "Di"]); assert.ok(boxes.over(at));
});
test("what they're told says what there is, what it costs, and nothing that isn't here", () => {
  const at = scene(), woke = waking(boxes, at, "Ann", () => "who has a hat"), note = noteSays(boxes, at), tool = JSON.stringify(actTool(boxes)), stands = standing(boxes, at, "Ann", "Ann", 1, 30);
  assert.match(woke, /twelve small metal boxes/); assert.match(woke, /`look_in`: light your match/); assert.match(woke, /`reach`: put your hand on one of the shut boxes/); assert.match(stands, /The boxes are in the middle of the table\. Still shut: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12\./);
  assert.match(note, /The first one that comes out lets that one person go, and everyone else dies\./); assert.match(note, /they walk out while the water kills you and all the others\./); assert.match(note, /One more box has a key in it that opens every chain in here\./); assert.match(note, /and two are empty\./); assert.equal(IN.filter((what) => what === "empty").length, 3); assert.doesNotMatch(note, /~|\.\.\.|smudged|turns?\b/);
  assert.match(tool, /"box":\{"type":"integer","description":"The number of the one you mean\. Only with `look_in` or `reach`\./); assert.doesNotMatch(tool, /undefined|"code"|pick it up, on/);
  assert.match(brief({ ...people[0], name: "Ann" }, boxes), /opening it once your hand's on it\./);
  assert.equal(boxes.was!(at), "Ann's key was in box 1, Bo's in 2, Cy's in 3 and Di's in 4. 5, 6 and 7 were wired, and 9 and 10 set the water off. There was never a key for everyone.");
  assert.doesNotMatch([woke, note, stands, record(boxes, at, "Ann", []), boxes.was!(at)].join(), /undefined|\{\w+\}|boxes's/);
});
test("in the room, nobody's sent what somebody else saw", async () => {
  let now = 0;
  const sent = new Map<string | null, any[]>(), room = new Room(boxes, people, (viewer, message) => { sent.set(viewer, [...(sent.get(viewer) ?? []), message]); }, () => now), on = async (ms: number) => { now += ms; await new Promise((done) => setTimeout(done, 130)); }, can = () => sent.get("Ann")!.at(-1).can.filter((one: any) => one.on === "box");
  try {
    Object.assign(room.table.more, { boxes: [...IN], keys: { ...KEYS }, notes: { ...NOTES } });
    await room.act("Ann", { ready: true }); await on(1);
    assert.deepEqual([can().length, can().filter((one: any) => one.box === 4).map((one: any) => one.text)], [24, ["look inside", "reach for it"]]);
    await room.act("Ann", { action: "rip" }); room.table.acted = false; await room.act("Ann", { action: "read_sealed" }); room.table.acted = false;
    assert.deepEqual(sent.get("Ann")!.at(-1).page, ["This one's wired", "box 5"]);
    await room.act("Ann", { action: "look_in", box: "box 1" }); room.table.acted = false;
    assert.deepEqual(sent.get("Ann")!.at(-1).seen.slice(0, 3), ["1", "key", "Ann"]);
    assert.doesNotMatch(JSON.stringify(sent.get("Bo")), /key in it|is wired|"secret"/); assert.match(JSON.stringify(sent.get(null)), /looks into box 1\. It's got Ann's key in it/);
    await room.act("Ann", { action: "open", box: 1 }); assert.equal(room.table.more.lifted.length, 0);
    await room.act("Ann", { action: "reach", box: 1 }); room.table.acted = false;
    assert.deepEqual([sent.get("Bo")!.at(-1).over, room.view("Ann").can.filter((one: any) => one.box === 1).map((one: any) => one.text)], [{ Ann: 1 }, ["open it"]]);
    await room.act("Ann", { action: "open" });
    assert.equal(room.phase, "after");
    await on(60_000);
    assert.equal(room.reveal().survivor, "Ann"); assert.match(room.reveal().was!, /^Ann's key was in box 1,/);
    const all = history({ people, scenario: "boxes", dead: room.table.dead, all: room.history as any[] }).moments.map((one) => one.text).join("\n");
    assert.match(all, /Ann reads their sealed note\. Box 5 is wired\./); assert.match(all, /Ann reaches for box 1\./); assert.match(all, /Ann opens box 1\. It's got Ann's key in it\./);
  } finally { room.stop(); }
});
