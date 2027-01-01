import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cast, make, type Life } from "../server/casting.ts";
import { muddle } from "../server/muddle.ts";
import { brief, installed, type Mind } from "../server/seats.ts";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../config/${name}.json`, import.meta.url), "utf8")), lives = read("lives") as Life[], minds = read("minds") as Record<string, Mind>;
const nobody = { name: "", does: "", story: "", voice: "" }, sonnet = { mind: "claude", model: "claude-sonnet-5-6" }, luna = { mind: "codex", model: "gpt-6-luna" };
const over = (times: number, run: (i: number) => void) => { for (let i = 0; i < times; i++) run(i); };

test("nobody picked is four at random, one of them you", () => over(60, () => {
  const { people, you, minds: on } = cast([], lives, minds, false);
  assert.equal(new Set(people.map(({ name }) => name)).size, 4);
  assert.deepEqual(people.filter(({ human }) => human).map(({ name }) => name), [you]);
  for (const { name, body, harness } of people) {
    const only = lives.find((one) => one.name === name)!.mind;
    assert.deepEqual([body, harness], [on.get(name)!.body, on.get(name)!.harness]);
    if (only) assert.equal(on.get(name), minds[only]);
  }
  assert.equal(cast([null, null, null, null], lives, minds, true).you, null);
}));
test("whoever's picked is there as they are, and you're one of the others", () => over(60, () => {
  const { people, you, minds: on } = cast([{ name: "Marta", ...luna }, null, { name: "Fitch", ...sonnet, model: "claude-opus-5-6" }, null], lives, minds, false);
  assert.equal(new Set(people.map(({ name }) => name)).size, 4);
  assert.deepEqual([on.get("Marta")!.model, on.get("Fitch")!.model, people.find(({ name }) => name === "Fitch")!.body], ["gpt-6.2-sol", "claude-sonnet-5-6", "claude"]);
  assert.ok(you && you !== "Marta" && you !== "Fitch");
}));
test("someone who's usually one kind still is, unless they're given the other", () => {
  const on = (mind: string) => cast([{ name: "Fitch", mind, model: "" }], lives, minds, true).minds.get("Fitch");
  assert.deepEqual([on("claude")!.body, on("codex")!.body, on("nonsense")!.body], ["claude", "dots", "dots"]);
});
test("with all four picked, you're one of them", () => {
  const four = ["Marta", "Fitch", "Gus", "Nell"], { people, you } = cast(four.map((name) => ({ name, ...sonnet })), lives, minds, false);
  assert.deepEqual(people.map(({ name }) => name).sort(), [...four].sort());
  assert.ok(four.includes(you!));
});
test("someone made up looks like what they run on, and gets whatever they were left without", () => {
  const { people, minds: on } = cast([{ made: nobody, ...sonnet }, { made: nobody, ...luna }, { made: { ...nobody, name: "Luna" }, ...luna }, { made: { name: "../Kit!", does: "An agent that feeds the cats.", story: "They were out of food\nand so was the shop", voice: "in rhymes" }, ...luna, model: "nonsense" }], lives, minds, true), by = (name: string) => people.find((one) => one.name === name)!;
  assert.deepEqual(people.map(({ name }) => name).sort(), ["Kit", "Luna", "Luna 2", "Sonnet"]);
  assert.deepEqual([by("Sonnet").body, by("Luna").body, by("Kit").wearing], ["claude", "dots", []]);
  assert.equal(by("Kit").life, "an agent that feeds the cats");
  assert.equal(by("Kit").job, "They were out of food and so was the shop.");
  assert.equal(on.get("Kit")!.model, "gpt-6.2-sol");
  const said = brief(by("Kit"));
  assert.match(said, /This is how: in rhymes\./);
  assert.doesNotMatch(said, /undefined|\{\w+\}/);
  assert.ok(brief(muddle(by("Kit"))).includes("..."));
});
test("a made-up name that's one of ours keeps ours out of the open seats", () => over(40, () => {
  const { people } = cast([{ made: { ...nobody, name: "marta" }, ...sonnet }], lives, minds, true);
  assert.equal(people.filter(({ name }) => name.toLowerCase() === "marta").length, 1);
  assert.deepEqual(cast([{ made: { ...nobody, name: "Marta" }, ...sonnet }, { name: "Marta", ...luna }], lives, minds, true).people.map(({ name }) => name).filter((name) => /marta/i.test(name)).sort(), ["Marta", "Marta 2"]);
}));
test("anything that isn't a real pick is an open seat", () => {
  const { people } = cast([{ name: "Nobody", ...sonnet }, { name: "Marta", mind: "constructor", model: "" }, { name: "Gus", ...sonnet }, { name: "Gus", ...luna }] as any, lives, minds, true);
  assert.equal(new Set(people.map(({ name }) => name)).size, 4);
  assert.equal(make({} as any, minds.claude).name, "Sonnet");
});
test("with only one of them installed, everyone runs on that, even someone who's usually the other", () => over(40, () => {
  for (const id of ["claude", "codex"]) {
    const here = installed(minds, (runs) => runs === id), { minds: on } = cast([{ name: "Fitch", mind: "", model: "" }, { name: "Nell", mind: "", model: "" }], lives, here, true);
    assert.deepEqual(Object.keys(here), [id]);
    assert.equal(on.size, 4);
    assert.ok([...on.values()].every(({ runs }) => runs === id));
  }
}));
