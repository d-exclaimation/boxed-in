import assert from "node:assert/strict";
import { test } from "node:test";
import { history } from "../server/history.ts";
import { Room, type Person } from "../server/room.ts";
import { FULL, LATE, LIFE } from "../server/scenarios/flood.ts";
import { ASTRAY, known, LETTERS, MOUTHED, PAGES, read, SPELLS, spellbook as book, WAVE, WILD, WORSE, WRITTEN, WRONG, type More, type Spell } from "../server/scenarios/spellbook.ts";
import { brief } from "../server/seats.ts";
import { choices, does, lay, problem, type Happening, type Step, type Table } from "../server/table.ts";
import { actTool, noteSays, record, standing, told, waking } from "../server/words.ts";

/* The spells are on pages 1 to 15 in the order they're listed, and called by what they are. */
const PEOPLE = ["Ann", "Bo", "Cy", "Di"], NAMES = Object.fromEntries(SPELLS.map((one) => [one, `x${one}`])) as Record<Spell, string>;
type At = Table<More>;
const scene = (more: Partial<More> = {}, table: Partial<At> = {}): At => ({ ...lay(book, PEOPLE), ...table, more: { ...lay(book, PEOPLE).more, names: NAMES, pages: [...SPELLS, ...Array(PAGES - SPELLS.length).fill(null)], ...more } });
const turn = (at: At, who: string, action: string, more: Partial<Step> = {}, random?: () => number): Happening[] => { at.acted = false; assert.equal(problem(book, at, who, { action, ...more }), null, `${who} ${action}`); const all = does(book, at, who, { action, ...more }, random); at.acted = false; return all; };
const no = (at: At, who: string, action: string, more: Partial<Step> = {}) => problem(book, at, who, { action, ...more })!;
/* Someone with the wand in their hand, and a spell they know that comes out as it should: the first roll is whether it does, and the next whether one that helps goes wrong. */
const cast = (at: At, who: string, spell: Spell, random?: () => number) => { at.more.has.wand = who; if (!known(at, who).includes(spell)) at.more.kept[who].push(spell); let rolls = spell === "sink" || spell === "mend" ? 2 : 1; return turn(at, who, "cast", { spell: `x${spell}` }, () => (rolls-- > 0 ? 0 : (random ?? Math.random)())); };
const say = (all: Happening[], you: string | null) => all.map((one) => told(book, book.sees!(one, you), you));
const people = PEOPLE.map((name) => ({ name, life: "", wears: "", wearing: [], owner: "", job: "", last: "", matters: "", voice: "", human: name === "Ann", body: "claude", harness: "" }) satisfies Person);
const first = () => 0, last = () => .999;

test("every spell is on a page of its own under a name that's different every time", () => {
  const where = new Set<number>(), called = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const { pages, names } = lay(book, PEOPLE).more;
    assert.equal(pages.length, PAGES); assert.deepEqual(pages.filter(Boolean).sort(), [...SPELLS].sort()); assert.equal(new Set(Object.values(names)).size, SPELLS.length);
    where.add(pages.indexOf("end")); called.add(names.end);
  }
  assert.equal(where.size, PAGES); assert.ok(called.size > 12);
  // Every page has something missing.
  for (const one of SPELLS) { assert.match(WRITTEN[one], /~/); assert.doesNotMatch(read(one), /~| [.,]/); }
});
test("someone leans in, and nobody's told what for until they take it", () => {
  const at = scene();
  assert.deepEqual(choices(book, at, "Ann"), ["lean", "hold_jewel", "pick_up_note", "pass"]);
  assert.match(no(at, "Ann", "take_wand"), /lean in first, a turn before/);
  const lean = turn(at, "Ann", "lean");
  assert.deepEqual(say(lean, "Bo"), ["Ann leans in over the middle of the table."]); assert.doesNotMatch(JSON.stringify(lean), /wand|book/);
  assert.match(record(book, at, "Bo", []), /- Ann: alive, leaning in over the middle/); assert.deepEqual(choices(book, at, "Ann"), ["take_wand", "take_book", "hold_jewel", "pick_up_note", "pass"]);
  turn(at, "Bo", "lean");
  assert.deepEqual(say(turn(at, "Ann", "take_wand"), "Bo"), ["Ann takes the wand."]); assert.deepEqual([at.more.has, at.reaching], [{ wand: "Ann", book: null }, ["Bo"]]);
  // Bo's still leaning in, with one thing left to take.
  assert.match(no(at, "Bo", "take_wand"), /Ann has it/); assert.deepEqual(say(turn(at, "Bo", "pass"), "Ann"), ["Bo sits back.", "Bo passes the turn."]);
  // One hand for the wand, and one for the jewel.
  assert.deepEqual(choices(book, at, "Ann"), ["wave_wand", "put_back", "pass"]); assert.match(no(at, "Ann", "lean"), /you've got the wand in your hand/); assert.match(no(at, "Ann", "pick_up_note"), /your hand's full/);
  turn(at, "Bo", "pick_up_note"); assert.match(no(at, "Bo", "lean"), /put it down first/);
  assert.deepEqual(say(turn(at, "Ann", "put_back"), "Bo"), ["Ann puts the wand back."]); assert.equal(at.more.has.wand, null);
});
test("whatever's taken gets used on the next turn, or it goes back", () => {
  for (const one of ["wand", "book", "revolver"] as const) {
    const at = scene({ has: { wand: null, book: null, revolver: null } }), next = () => { at.acted = false; };
    turn(at, "Ann", "lean"); next(); turn(at, "Ann", `take_${one}`); at.acted = true;
    assert.deepEqual(does(book, at, "Ann", { action: "pass" }).map((all) => all.kind), ["pass"]); assert.equal(at.more.has[one], "Ann");
    next(); assert.match(standing(book, at, "Ann", "Ann", 2, 30), new RegExp(`end your turn, which puts the ${one} back`));
    const all = does(book, at, "Ann", { action: "pass" }); assert.deepEqual(all.map((each) => each.kind), ["pass", "back"]); assert.equal(told(book, all[1], "Bo"), `Ann puts the ${one} back.`); assert.equal(at.more.has[one], null);
  }
  // Aiming is doing something with it, so it's there to shoot with on the turn after.
  const at = scene({ has: { wand: null, book: null, revolver: "Ann" } }); turn(at, "Ann", "aim", { at: "Bo" }); at.acted = true; does(book, at, "Ann", { action: "pass" }); assert.equal(at.more.has.revolver, "Ann");
});
test("a page is only for whoever's reading it, until they read it out", () => {
  const at = scene({ has: { wand: null, book: "Ann" } });
  assert.match(no(at, "Ann", "keep_page"), /isn't open at a page/); for (const box of [0, 21, NaN]) assert.match(no(at, "Ann", "turn_page", { box }), /which page\?/);
  const open = turn(at, "Ann", "turn_page", { box: 1 });
  assert.deepEqual(say(open, "Bo"), ["Ann turns to page 1 of the book."]); assert.match(say(open, null)[0], /xfire/); assert.match(book.says!(at, "Ann", "turn_page")!, /^Page 1\. The spell's called xfire\. "\[\.\.\.\] a ball of fire/);
  assert.deepEqual(known(at, "Ann"), []); assert.match(record(book, at, "Ann", []), /can't cast it until/); assert.match(record(book, at, "Bo", []), /holding the book, with it open at page 1/);
  assert.deepEqual(say(turn(at, "Ann", "keep_page"), "Bo"), ["Ann reads page 1 and keeps it to themselves.", "Ann puts the book back."]); assert.equal(at.more.has.book, null); assert.deepEqual([known(at, "Ann"), known(at, "Bo")], [["fire"], []]);
  for (const who of ["Bo", "Cy", "Di"]) assert.doesNotMatch([record(book, at, who, []), JSON.stringify(book.view(at, who))].join(), /xfire/);
  assert.match(record(book, at, "Ann", []), /kept to yourself: xfire/);
  // Once it's been read, there's nothing else to do until it's been kept or read out.
  at.more.has.book = "Ann"; turn(at, "Ann", "turn_page", { box: 2 });
  assert.deepEqual(choices(book, at, "Ann"), ["keep_page", "read_out"]); at.acted = true; assert.deepEqual(choices(book, at, "Ann"), ["keep_page", "read_out"]); assert.match(problem(book, at, "Ann", { action: "pass" })!, /first keep it/); assert.match(problem(book, at, "Ann", { action: "flick" })!, /first keep it/); at.acted = false;
  assert.match(say(turn(at, "Ann", "read_out"), "Bo")[0], /^Ann reads page 2 out loud\. The spell's called xhush\. "Takes the voice/); for (const who of PEOPLE) assert.ok(known(at, who).includes("hush")); assert.equal(at.more.has.book, null);
  // One that's been torn out can be kept too, and nobody else can tell.
  at.more.has.book = "Ann"; const flick = turn(at, "Ann", "flick", {}, last); assert.deepEqual(say(flick, "Bo"), ["Ann flicks through the book and stops at page 20."]); assert.match(book.says!(at, "Ann", "flick")!, /torn out/);
  assert.deepEqual(say(turn(at, "Ann", "keep_page"), "Bo"), ["Ann reads page 20 and keeps it to themselves.", "Ann puts the book back."]); assert.deepEqual(known(at, "Ann"), ["hush", "fire"]);
});
test("the wand goes back to the middle once it's been used, like the revolver", () => {
  for (const one of SPELLS.filter((each) => each !== "end")) {
    const at = scene({ now: 2 }), all = cast(at, "Ann", one);
    assert.equal(all.at(-1)!.kind, "back"); assert.equal(at.more.has.wand, null); assert.equal(told(book, all.at(-1)!, "Bo"), "Ann puts the wand back.");
    // Nobody's left thinking it's in a hand it isn't, even if that's what put the lamp out.
    assert.equal((book.view(at, "Bo") as any).has.wand, null, one);
  }
  const at = scene(); at.more.life.Ann = 1; const all = cast(at, "Ann", "backfire"); assert.deepEqual([all.map((one) => one.kind), at.dead, at.more.has.wand], [["cast", "backfire"], ["Ann"], null]);
});
test("a hand only holds one thing", () => {
  const at = scene(); turn(at, "Ann", "hold_jewel"); assert.deepEqual(choices(book, at, "Ann"), ["put_down_jewel", "pass"]);
  for (const one of ["lean", "pick_up_note"]) assert.match(no(at, "Ann", one), /jewel in your hand|hand's full/);
  turn(at, "Ann", "put_down_jewel"); assert.equal(at.more.jewels.Ann, "down"); turn(at, "Ann", "pick_up_note"); assert.match(no(at, "Ann", "hold_jewel"), /note/);
  for (const one of ["wand", "book"] as const) { const held = scene({ has: { wand: null, book: null, [one]: "Ann" } }); assert.match(no(held, "Ann", "hold_jewel"), new RegExp(one)); }
});
test("out of time with a page read, it's kept and the book goes back", () => {
  const at = scene({ has: { wand: null, book: "Ann" } }); turn(at, "Ann", "turn_page", { box: 1 });
  assert.deepEqual(book.passes!(at, "Ann").map((one) => one.kind), ["keep_page", "back"]); assert.deepEqual([known(at, "Ann"), at.more.has.book], [["fire"], null]);
});
test("the one that kills everyone only works twice, whoever casts it", () => {
  const at = scene({ jewels: { Ann: "down", Bo: "held", Cy: "held", Di: "held" } });
  assert.deepEqual([cast(at, "Ann", "end")[1].kind, at.dead], ["end", []]);
  // It's the second one that gets them, once their jewels are gone. Bo's back in time to try a third.
  Object.assign(at.more.jewels, { Bo: "held", Cy: "held" }); assert.deepEqual([cast(at, "Ann", "end")[1].kind, at.dead], ["end", ["Di"]]);
  Object.assign(at.more.jewels, { Ann: "down", Bo: "down", Cy: "down" }); const third = cast(at, "Bo", "end"); assert.deepEqual([third.map((one) => one.kind), at.dead], [["cast", "nothing", "back"], ["Di"]]);
  assert.equal(told(book, third[1], "Cy"), "Nothing seems to happen."); assert.equal(told(book, third[0], "Cy"), "Bo waves the wand."); assert.match(told(book, third[0], null), /but it's used up\.$/);
  // Everything else goes on working.
  const more = scene(); for (let i = 0; i < 6; i++) assert.equal(cast(more, "Ann", "moths")[1].kind, "moths");
});
test("one time in four a spell comes out as some other one", () => {
  let astray = 0; const came = new Set<string>(), all = 6000;
  for (let i = 0; i < all; i++) {
    const at = scene({ has: { wand: "Ann", book: null }, kept: { Ann: ["end"], Bo: [], Cy: [], Di: [] } }), [what, comes] = turn(at, "Ann", "cast", { spell: "xend" });
    if (comes.kind === "end") { assert.doesNotMatch(what.secret as string, /something else/); continue; }
    astray++; came.add(comes.kind); assert.equal(at.dead.length, 0); assert.match(told(book, what, null), /means it: xend, .*, but something else comes out\./); assert.equal(told(book, what, "Bo"), "Ann waves the wand."); assert.equal(told(book, what, "Ann"), "You whisper xend and wave the wand."); assert.equal(at.more.has.wand, null);
  }
  assert.ok(Math.abs(astray / all - ASTRAY) < .02, `${astray} of ${all}`); assert.ok(came.size > 10);
  // It's always a different one, never the one they said.
  for (let i = 0; i < 300; i++) { const at = scene({ has: { wand: "Ann", book: null }, kept: { Ann: ["moths"], Bo: [], Cy: [], Di: [] } }); let n = 0; assert.notEqual(turn(at, "Ann", "cast", { spell: "xmoths" }, () => (n++ ? Math.random() : .95))[1].kind, "moths"); }
});
test("draining and healing go wrong half the time, and half of those do the opposite", () => {
  const all = 6000, near = (n: number, share: number, what: string) => assert.ok(Math.abs(n / all - share) < .025, `${what}: ${n} of ${all}`);
  for (const spell of ["sink", "mend"] as const) for (const how of ["cast", "wave_wand"]) {
    const came: Record<string, number> = {}, hit = new Set<string>();
    for (let i = 0; i < all; i++) {
      const at = scene({ water: 40, has: { wand: "Ann", book: null }, kept: { Ann: [spell], Bo: [], Cy: [], Di: [] } }), life = Object.fromEntries(PEOPLE.map((name) => [name, 6])); at.more.life = { ...life };
      // It's this one that comes out, whether it was meant or not.
      let first = true; const [what, one] = turn(at, "Ann", how, how === "cast" ? { spell: `x${spell}` } : {}, () => (first ? (first = false, how === "cast" ? 0 : (WILD.indexOf(spell) + .5) / WILD.length) : Math.random()));
      came[one.kind] = (came[one.kind] ?? 0) + 1;
      const lost = PEOPLE.filter((name) => at.more.life[name] < 6), better = PEOPLE.filter((name) => at.more.life[name] > 6);
      assert.deepEqual([at.more.water, lost.length, better.length], [40 + ({ sink: -WAVE, rise: WAVE }[one.kind as string] ?? 0), one.kind === "shock" ? 1 : 0, one.kind === "mend" ? 1 : 0]);
      if (one.kind === "shock") { hit.add(one.who!); assert.deepEqual(lost, [one.who]); assert.ok(6 - at.more.life[one.who!] >= 2 && 6 - at.more.life[one.who!] <= 5); }
      // Only whoever's watching is told it wasn't meant to do that.
      if (how === "cast") { assert.equal(/but it goes wrong/.test(told(book, what, null)), one.kind !== spell); assert.doesNotMatch(told(book, book.sees!(what, "Ann"), "Ann") + told(book, book.sees!(what, "Bo"), "Bo"), /wrong/); }
    }
    near(came[spell], 1 - WRONG, spell); near(came.nothing, WRONG * (1 - WORSE), "nothing"); near(came[spell === "sink" ? "rise" : "shock"], WRONG * WORSE, "the opposite"); assert.equal(Object.keys(came).length, 3);
    if (spell === "mend") assert.deepEqual([...hit].sort(), PEOPLE);
  }
});
test("past turn 150 water comes down on someone every turn, and it still only shocks every ten", () => {
  const kinds = (number: number, water = 0) => { const at = scene({ water }); return [book.round!(at, number, first).map((one) => one.kind), at.more.water, PEOPLE.reduce((sum, name) => sum + LIFE - at.more.life[name], 0), at.dead.length]; };
  for (const number of [141, 144, 146, 149]) assert.deepEqual(kinds(number), [[], 0, 0, 0]);
  assert.deepEqual(kinds(145), [["pour"], 4, 1, 0]); assert.deepEqual(kinds(LATE)[0], ["pour", "outside", "shock"]);
  for (const number of [151, 152, 153, 154, 155, 156, 159, 161, 199]) assert.deepEqual(kinds(number), [["pour"], 4, 1, 0]);
  for (const number of [160, 170, 200]) assert.deepEqual(kinds(number)[0], ["pour", "outside", "shock"]);
  // It's over their heads as soon as it's full, and not before.
  assert.deepEqual(kinds(153, FULL - 5), [["pour"], FULL - 1, 1, 0]); const [all, , , dead] = kinds(153, FULL - 4); assert.deepEqual([all, dead], [["pour", "full"], 4]); assert.deepEqual(kinds(145, FULL - 4)[0], ["pour"]);
  // Skipping to the next time it comes only goes as far as it has to.
  for (const [now, to] of [[2, 5], [147, 150], [150, 150], [151, 151], [163, 163]]) { const at = scene({ now }), leap = cast(at, "Ann", "leap")[1]; assert.deepEqual([leap.to, leap.turns], [to, to - now]); }
});
test("a heal that shocks someone is told as coming out of the wand, and a jewel takes it", () => {
  // What it does, who it's for, and that it's wrong and worse.
  const goes = (at: At) => { at.more.has.wand = "Ann"; at.more.kept.Ann = ["mend"]; const rolls = [0, .99, 0, .3]; return turn(at, "Ann", "cast", { spell: "xmend" }, () => rolls.shift() ?? 0)[1]; };
  const at = scene(), shock = goes(at); assert.deepEqual([shock.kind, shock.who, at.more.life.Bo], ["shock", "Bo", LIFE - 2]);
  assert.match(told(book, shock, "Cy"), /^Electricity comes out of it and goes into Bo\.$/); assert.match(told(book, shock, "Bo"), /^Electricity comes out of it and goes into you\. You're alive/);
  const safe = scene({ jewels: { Ann: "down", Bo: "held", Cy: "down", Di: "down" } }), saved = goes(safe); assert.deepEqual([saved.kind, safe.more.life.Bo, safe.more.jewels.Bo], ["jewel", LIFE, "broken"]);
  assert.equal(told(book, saved, "Cy"), "Electricity comes out of it and goes for Bo. Their jewel takes it and breaks to pieces."); assert.equal(told(book, saved, "Bo"), "Electricity comes out of it and goes for you. Your jewel takes it and breaks to pieces.");
  const low = scene(); low.more.life.Bo = 1; const last = goes(low); assert.deepEqual(low.dead, ["Bo"]); assert.match(told(book, last, "Cy"), /goes into Bo\. Bo is dead\.$/);
  // The room's own are told as they always were.
  assert.match(told(book, { kind: "shock", who: "Bo", how: "hurt" }, "Cy"), /comes down through the water and into Bo/);
});
test("nobody can tell a spell that was meant from one that wasn't", () => {
  const at = scene({ has: { wand: "Ann", book: null } }), wild = turn(at, "Ann", "wave_wand", {}, last);
  assert.equal(say(wild, "Bo")[0], "Ann waves the wand."); assert.match(told(book, wild[0], null), /no idea/);
  const meant = cast(at, "Ann", "moths"); assert.deepEqual(say(meant, "Bo"), say(wild, "Bo")); assert.equal(say(meant, "Ann")[0], "You whisper xmoths and wave the wand."); assert.match(told(book, meant[0], null), /means it: xmoths, which makes moths/);
  // Anyone watching only finds out once it's over.
  for (const all of [wild, meant]) { assert.equal(say(all, null)[0], "Ann waves the wand."); assert.doesNotMatch(JSON.stringify(all.map((one) => book.sees!(one, null))), /xmoths|secret/); }
  assert.doesNotMatch(JSON.stringify(meant.map((one) => book.sees!(one, "Bo"))).replace(/"secret":"[^"]*"/, ""), /xmoths/);
  at.more.has.wand = "Ann"; assert.match(no(at, "Ann", "cast", { spell: "xfire" }), /you know xmoths/); assert.match(no(scene({ has: { wand: "Ann", book: null } }), "Ann", "cast", { spell: "xfire" }), /don't know any spells/);
  // The one that ends it never comes by itself.
  assert.ok(!(WILD as readonly string[]).includes("end")); assert.equal(WILD.length, SPELLS.length - 1);
});
test("fire hurts one of the others, and never whoever cast it", () => {
  for (let i = 0; i < 100; i++) { const at = scene(), [, fire] = cast(at, "Ann", "fire"); assert.notEqual(fire.who, "Ann"); const lost = LIFE - at.more.life[fire.who!]; assert.ok(lost >= 2 && lost <= 5); assert.equal(at.more.life.Ann, LIFE); }
  const at = scene(); at.more.life.Bo = 2;
  const [, fire] = cast(at, "Ann", "fire", first); assert.match(told(book, fire, "Cy"), /goes into Bo\. Bo is dead\./); assert.match(told(book, fire, "Bo"), /goes into you\. You're dead\./); assert.deepEqual(at.dead, ["Bo"]);
});
test("a jewel takes one spell for whoever has theirs in their hand", () => {
  const at = scene();
  assert.deepEqual(say(turn(at, "Bo", "hold_jewel"), "Ann"), ["Bo picks up their jewel and holds on to it."]); assert.match(no(at, "Bo", "hold_jewel"), /already in your hand/);
  const [, saved] = cast(at, "Ann", "fire", first); assert.equal(saved.kind, "jewel"); assert.match(told(book, saved, "Cy"), /goes for Bo\. Their jewel takes it and breaks/); assert.equal(at.more.life.Bo, LIFE); assert.equal(at.more.jewels.Bo, "broken");
  assert.equal(cast(at, "Ann", "fire", first)[1].kind, "fire"); assert.match(no(at, "Bo", "hold_jewel"), /broken/);
  // On the table it's no use.
  assert.equal(cast(scene(), "Ann", "hush", first)[1].kind, "hush"); const own = scene(); turn(own, "Ann", "hold_jewel"); assert.match(told(book, cast(own, "Ann", "backfire")[1], "Ann"), /It goes off in your own hand\. Your jewel takes it/); assert.equal(own.more.life.Ann, LIFE);
  assert.ok(cast(scene(), "Ann", "backfire")[1].kind === "backfire");
  turn(own, "Bo", "hold_jewel"); turn(own, "Cy", "hold_jewel"); assert.match(told(book, cast(own, "Di", "loosen")[1], "Bo"), /You and Cy drop your jewels\./); assert.equal(own.more.jewels.Cy, "down");
});
test("the one that's meant to save you only kills everyone else", () => {
  const at = scene(); turn(at, "Cy", "hold_jewel");
  const [, end] = cast(at, "Ann", "end"); assert.deepEqual([end.all, end.saved, at.dead], [["Bo", "Di"], ["Cy"], ["Bo", "Di"]]); assert.ok(!book.over(at));
  assert.match(told(book, end, "Ann"), /Bo and Di are dead\. Cy's jewel takes it and breaks to pieces\. Your chain's still shut\. That's all it does\./); assert.match(told(book, end, "Cy"), /Your jewel takes it/);
  cast(at, "Ann", "end"); assert.ok(book.over(at)); assert.match(book.was!(at), /was xend, on page 15\. All it ever did was kill everyone else\. Ann found it\./);
});
test("the water goes up and down, and turns get skipped to the next time it comes", () => {
  const at = scene({ water: 20 }); cast(at, "Ann", "rise"); assert.equal(at.more.water, 35); cast(at, "Ann", "sink"); cast(at, "Ann", "sink"); cast(at, "Ann", "sink"); assert.equal(at.more.water, 0); at.more.water = 95; cast(at, "Ann", "rise"); assert.equal(at.more.water, 99);
  for (const [now, to] of [[1, 5], [4, 5], [5, 5], [6, 10]]) { const at = scene({ now }), [, leap] = cast(at, "Ann", "leap"); assert.deepEqual([leap.to, leap.turns, at.more.now], [to, to - now, to]); }
});
test("a revolver nobody was told about", () => {
  const at = scene();
  for (const one of ["take_revolver", "aim", "shoot", "rip"]) { assert.match(no(at, "Ann", one, { at: "Bo" }), /no such thing/); }
  assert.doesNotMatch([JSON.stringify(actTool(book)), waking(book, at, "Ann", () => ""), noteSays(book, at), brief(people[0], book), standing(book, at, "Ann", "Ann", 1, 30)].join(), /revolver|\brip\b/);
  const [, gun] = cast(at, "Ann", "gun"); assert.equal(told(book, gun, "Bo"), "There's a revolver in the middle of the table. It wasn't there before."); at.more.live = [1, 2, 3];
  assert.match(standing(book, at, "Bo", "Ann", 1, 30), /the book and the revolver|the revolver/); turn(at, "Bo", "lean"); turn(at, "Bo", "take_revolver"); turn(at, "Cy", "hold_jewel"); turn(at, "Bo", "aim", { at: "Cy" });
  assert.match(record(book, at, "Cy", []), /with the revolver aimed at you/); const [shot] = turn(at, "Bo", "shoot"); assert.equal(told(book, shot, "Ann"), "Bo shoots Cy. Cy is dead."); assert.equal(at.more.has.revolver, null);
  // Its last chamber's the last of it.
  at.more.has.revolver = "Bo"; at.more.pulls = 5; at.more.live = []; turn(at, "Bo", "aim", { at: "Bo" }); assert.deepEqual(turn(at, "Bo", "shoot").map((one) => one.kind), ["shot", "gone"]); assert.ok(!("revolver" in at.more.has));
});
test("a sealed note turns up, and one of what they could say is any use", () => {
  const at = scene(), [, letter] = cast(at, "Ann", "letter", last); assert.equal(told(book, letter, "Di"), "A sealed note drops out of the air and lands in front of you."); assert.equal(at.more.letters.Di, LETTERS.at(-1));
  assert.ok(choices(book, at, "Di").includes("rip")); assert.ok(!choices(book, at, "Bo").includes("rip")); turn(at, "Di", "rip"); assert.doesNotMatch(record(book, at, "Di", []), /The door only opens/);
  turn(at, "Di", "read_sealed"); assert.match(record(book, at, "Di", []), /The door only opens for one/); assert.doesNotMatch(record(book, at, "Bo", []), /The door only opens/); assert.match(no(at, "Di", "lean"), /sealed note in your hand/); turn(at, "Di", "put_down_sealed");
  assert.equal(LETTERS.filter((one) => /only opens for one/.test(one)).length, 1);
});
test("what someone's kept can come out, and somebody can say what they never said", () => {
  const at = scene(); assert.match(told(book, cast(at, "Ann", "tell", last)[1], "Bo"), /what Ann kept quiet about\. The spell's called xtell/); assert.match(told(book, cast(at, "Ann", "tell")[1], "Bo"), /nobody here has kept anything/); assert.ok(known(at, "Di").includes("tell"));
  const [, puppet] = cast(at, "Ann", "puppet", first); assert.equal(puppet.who, "Bo"); assert.ok(MOUTHED.includes(puppet.line as string)); assert.deepEqual(["Cy", "Di"].map((you) => told(book, book.sees!(puppet, you), you)), ["Nothing seems to happen.", "Nothing seems to happen."]); assert.match(told(book, book.sees!(puppet, "Ann"), "Ann"), /takes hold of Bo's mouth/); assert.match(told(book, puppet, "Bo"), /It wasn't you/);
  at.more.life.Ann = 3; cast(at, "Ann", "mend", first); assert.ok(at.more.life.Ann >= 5);
});
test("in the dark nobody sees what anyone else does", () => {
  const at = scene(); cast(at, "Ann", "dark"); assert.ok(book.unlit!(at)); at.more.has.wand = "Ann"; at.reaching = ["Bo"]; turn(at, "Bo", "take_book");
  assert.match(record(book, at, "Cy", []), /- Bo: alive\. It's too dark/); assert.doesNotMatch(standing(book, at, "Cy", "Bo", 1, 9), /Bo's hand|holding the book/); assert.match(record(book, at, "Bo", []), /You've got the book\./);
  assert.deepEqual([(book.view(at, "Cy") as any).has.book, (book.view(at, "Bo") as any).has.book, (book.view(at) as any).has.book], [null, "Bo", "Bo"]);
  assert.deepEqual(book.round!(at, 1, first), []); assert.deepEqual(book.round!(at, 2, first).map((one) => one.kind), ["light"]); assert.equal((book.view(at, "Cy") as any).has.book, "Bo");
});
test("a room where it all happens", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  const heard = new Map<string | null, any[]>([[null, []], ...PEOPLE.map((name): [string, any[]] => [name, []])]), room = new Room(book, people, (viewer, message) => heard.get(viewer)!.push(message)), at = room.table as At;
  t.after(() => room.stop());
  Object.assign(at.more, { names: NAMES, pages: [...SPELLS, ...Array(PAGES - SPELLS.length).fill(null)] });
  const latest = (who: string | null, type: string) => heard.get(who)!.filter((one) => one.type === type).at(-1), kinds = (who: string | null) => heard.get(who)!.filter((one) => one.kind === "did").flatMap((one) => one.all.map((what: any) => what.kind));
  const go = async (ms: number) => { for (let i = 0; i < ms / 100; i++) { t.mock.timers.tick(100); await Promise.resolve(); } };
  await room.act("Ann", { ready: true }); await go(200);
  Object.assign(at.more, { has: { wand: "Ann", book: null }, kept: { Ann: ["leap", "hush", "dark", "puppet"], Bo: [], Cy: [], Di: [] } });
  // Straight to the water, and then on from whoever's next.
  t.mock.method(Math, "random", () => 0);
  await room.act("Ann", { action: "cast", spell: "xleap" }); assert.equal(room.number, 5); await go(6000); assert.ok(kinds("Bo").includes("pour")); await go(6000); assert.deepEqual([room.number, room.turn], [6, "Bo"]);
  assert.equal(at.more.has.wand, null); at.more.has.wand = "Ann";
  for (const who of ["Bo", "Cy", "Di"]) { void room.act(who, { action: "pass" }); await go(400); } assert.deepEqual([room.number, room.turn], [6, "Ann"]);
  // Somebody else talks with Bo's mouth.
  assert.deepEqual(latest("Ann", "view").can.map((one: any) => one.spell ?? one.action), ["wave_wand", "xleap", "xhush", "xdark", "xpuppet", "put_back", "pass"]);
  await room.act("Ann", { action: "cast", spell: "xpuppet" }); await go(4000); const line = heard.get("Cy")!.findLast((one) => one.kind === "say"); assert.deepEqual([line.who, line.text], ["Bo", MOUTHED[0]]); assert.ok(!kinds("Cy").includes("puppet"));
  await room.act("Ann", { action: "pass" }); await go(3000); assert.deepEqual([room.number, room.turn], [7, "Bo"]);
  // Bo can't be heard, and it goes dark.
  at.more.has.wand = "Bo"; at.more.kept.Bo = ["dark"]; at.more.hushed.Ann = 9;
  await room.act("Ann", { say: "Can anyone HEAR me" }); assert.equal(heard.get("Cy")!.findLast((one) => one.kind === "mouthed").text, null); assert.equal(heard.get(null)!.findLast((one) => one.kind === "mouthed").text, "can anyone hear me"); assert.equal(latest("Ann", "view").mute, false);
  void room.act("Bo", { action: "cast", spell: "xdark" }); await go(5000); assert.equal(latest("Ann", "view").mute, true); void room.act("Bo", { action: "pass" }); await go(500);
  void room.act("Cy", { action: "pick_up_note" }); await go(2500); assert.deepEqual([kinds("Di").at(-1), kinds("Cy").at(-1), kinds(null).at(-1)], ["unseen", "note", "note"]); assert.equal(latest("Di", "view").people.find((one: any) => one.name === "Cy").noting, false); assert.equal(latest(null, "view").people.find((one: any) => one.name === "Cy").noting, true);
  assert.match(room.look("Di"), /It's too dark to see what Cy does\./); assert.doesNotMatch(room.look("Di"), /Cy picks up/);
  const { was, moments } = history({ people, scenario: "spellbook", dead: [], all: room.history, table: at }); assert.match(was!, /Nobody found it/); assert.ok(moments.some((one) => one.text === "(nobody could hear) can anyone hear me")); assert.ok(moments.some((one) => /means it: xdark/.test(one.text)));
  assert.equal(moments.filter((one) => /undefined|null|NaN|\[object/.test(one.text)).length, 0);
});
test("every spell can be told to anyone, in the dark or not", () => {
  for (const one of SPELLS) for (const jewels of ["down", "held"] as const) for (let i = 0; i < 12; i++) {
    const at = scene({ now: 1 + i, water: i * 8, dark: i % 3 ? 0 : 99, jewels: Object.fromEntries(PEOPLE.map((name) => [name, jewels])) }), all = cast(at, "Ann", one);
    for (const you of [null, ...PEOPLE]) for (const line of say(all, you)) { assert.ok(line.length > 8, `${one}: ${line}`); assert.doesNotMatch(line, /undefined|null|NaN|\[object|  |\.\.$/); }
    for (const what of all) assert.ok(book.takes[what.kind], what.kind);
  }
});
