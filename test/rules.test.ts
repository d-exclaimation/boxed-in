import assert from "node:assert/strict";
import { test } from "node:test";
import { SCENARIOS } from "../server/scenarios/index.ts";
import { choices, does, lay, type Step, type Table } from "../server/table.ts";
import { actTool, noteSays, standing, waking } from "../server/words.ts";

/* The rules of the room itself, the way the revolver has them. Every scenario keeps to them, and so does any new one:
   a hand only holds one thing, whatever's taken from the middle is used on the next turn or goes back, and the note is short. */
const PEOPLE = ["Ann", "Bo", "Cy", "Di"], LONGEST_NOTE = 850;
/* The same every time, but never the same number over and over. */
const rolls = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
/* Anything in someone's hand can be put down, so what they could put down is what they're holding. Nobody can put down a page they still have to settle. */
const holding = (all: string[]) => all.filter((one) => one.startsWith("put_"));

for (const is of SCENARIOS) {
  /* Everything Ann could ever do from the start, each place she could end up only once. */
  const places = () => {
    const found: { at: Table; path: string[] }[] = [], seen = new Set<string>(), next = [{ at: lay(is, PEOPLE, rolls()), path: [] as string[] }];
    while (next.length && found.length < 1500) {
      const one = next.shift()!, { at, path } = one, key = JSON.stringify([at.acted, at.noting, at.reaching, at.over, at.holder, at.dead, choices(is, { ...at, acted: false }, "Ann")]);
      if (seen.has(key) || at.dead.length) continue;
      seen.add(key); found.push(one);
      for (const action of choices(is, at, "Ann")) {
        const deed = is.middle?.deeds[action] ?? is.own?.deeds[action], step: Step = { action, at: "Bo", code: "0000", box: deed?.picks?.(at, "Ann")[0] ?? 1, spell: deed?.spells?.(at, "Ann")[0] };
        const after = structuredClone(at); does(is, after, "Ann", step, rolls());
        if (action === "pass") after.acted = false;
        next.push({ at: after, path: [...path, action] });
      }
    }
    return found;
  };
  test(`${is.id}: a hand only holds one thing`, () => {
    const all = places(); assert.ok(all.length > 3);
    for (const { at, path } of all) { const free = { ...at, acted: false }; assert.ok(holding(choices(is, free, "Ann")).length < 2, `${holding(choices(is, free, "Ann"))} after ${path.join(", ")}`); }
  });
  test(`${is.id}: what's taken from the middle is used on the next turn, or it goes back`, () => {
    for (const { at, path } of places()) {
      if (at.acted || !choices(is, at, "Ann").includes("put_back")) continue;
      const after = structuredClone(at); does(is, after, "Ann", { action: "pass" }, rolls()); after.acted = false;
      assert.ok(!choices(is, after, "Ann").includes("put_back"), `still got it after ${path.join(", ")}, pass`);
    }
  });
  test(`${is.id}: the note's the objective, and nobody's told how to feel about any of it`, () => {
    const at = lay(is, PEOPLE, rolls()), note = is.note(4).join(" "); assert.ok(note.length < LONGEST_NOTE, `${note.length} characters`); assert.match(note, /leave|walks out|gets out|opens/i);
    const told = [JSON.stringify(actTool(is)), waking(is, at, "Ann", () => ""), standing(is, at, "Ann", "Ann", 1, 30), JSON.stringify(is.brief), noteSays(is, at)].join(" ");
    assert.doesNotMatch(told, /frighten|scary|risky|\bwild\b/i);
  });
}
test("the spellbook's note leaves the wand and the jewel out of it, and the jewel only says it protects", () => {
  const is = SCENARIOS.find((one) => one.id === "spellbook")!, at = lay(is, PEOPLE, rolls());
  assert.doesNotMatch(is.note(4).join(" "), /wand|jewel|torn|page|cast/i); assert.equal(is.own!.about!(at, "Ann"), "a jewel. it protects you, once");
});
