import { h, unique } from "./dom";
import type { Stage } from "./stage";
import type { Menu } from "./types";
import type { Body } from "./world/cast";

/* The menu: which scenario, and who's at the table. What's been picked is this tab's, and so is anyone made up here, until it's shut. */
interface On { mind: string; model: string }
interface Made { name: string; does: string; story: string; voice: string }
/* Someone's key is their name if they're one of ours, and starts with a colon if they were made up. */
interface Chosen { scenario: string; watch: boolean; seats: (string | null)[]; on: Record<string, On>; made: Record<string, Made> }
const KEPT = "boxed-in-menu", SEATS = 4;
const kept = (): Chosen => ({ scenario: "", watch: false, seats: Array(SEATS).fill(null), on: {}, made: {}, ...JSON.parse(sessionStorage.getItem(KEPT) ?? "{}") });

/* Pictures only get taken once. They're taken one at a time, and turn up wherever they're wanted when they're done. */
const pictures = new Map<string, string>(), wanted = new Map<string, () => Promise<string>>();
let taking = false;
async function take() {
  if (taking) return;
  taking = true;
  for (const [key, how] of wanted) {
    // Taking one of the table clears it, so none of those once a round's begun.
    try { const taken = await how(); if (taken) pictures.set(key, taken); } catch (error) { console.error(error); }
    wanted.delete(key);
    document.querySelectorAll<HTMLImageElement>("img[data-picture]").forEach((one) => { if (one.dataset.picture === key && pictures.has(key)) one.src = pictures.get(key)!; });
  }
  taking = false;
}
function picture(key: string, how: () => Promise<string>, soon = false) {
  const img = h("img", { alt: "", draggable: false });
  img.dataset.picture = key;
  if (pictures.has(key)) img.src = pictures.get(key)!;
  else {
    // Whoever's being looked at doesn't wait for everyone else.
    const others = soon ? [...wanted] : [];
    if (soon) wanted.clear();
    if (soon || !wanted.has(key)) wanted.set(key, how);
    others.forEach(([other, way]) => { if (other !== key) wanted.set(other, way); });
    void take();
  }
  return img;
}

export function menu(stage: Stage, all: Menu | null, begin: (watch: boolean) => void) {
  const chosen = kept(), { seats, on, made } = chosen, keep = () => sessionStorage.setItem(KEPT, JSON.stringify(chosen));
  // It's four at the table, so there's one less to pick when you're one of them. Whoever that leaves out is still there for when you only watch.
  const picked = () => seats.slice(0, chosen.watch ? SEATS : SEATS - 1);
  const watching = (watch: boolean) => {
    chosen.watch = watch;
    const free = picked().indexOf(null);
    if (!watch && seats[SEATS - 1] && free >= 0) { seats[free] = seats[SEATS - 1]; seats[SEATS - 1] = null; }
    keep();
  };
  const minds = all?.minds ?? [], lives = new Map(all?.lives.map((one) => [one.name, one])), mindOf = (key: string) => minds.find(({ id }) => id === on[key].mind)!;
  if (all) {
    if (!all.scenarios.some(({ id }) => id === chosen.scenario)) chosen.scenario = all.scenarios[0].id;
    // Whoever isn't only ever one kind gets one drawn for them, the way they would in the room.
    const draw = () => { let ticket = Math.random() * minds.reduce((sum, { share }) => sum + share, 0); return minds.find(({ share }) => (ticket -= share) < 0) ?? minds[0]; };
    for (const { name, mind } of all.lives) { const one = minds.find(({ id }) => id === (on[name]?.mind ?? mind)) ?? draw(); on[name] = { mind: one.id, model: one.model }; }
    seats.forEach((key, i) => { if (key && !lives.has(key) && !made[key]) seats[i] = null; });
    keep();
  }
  const bare = (key: string) => made[key].name.trim() || mindOf(key).models.find(({ id }) => id === on[key].model)!.name.split(" ")[0];
  /* What someone's called. If there's already one of those at the table, they're the second. */
  const called = (key: string): string => {
    if (!made[key]) return key;
    const name = bare(key), here = picked(), before = here.slice(0, Math.max(0, here.indexOf(key))).filter((one) => one && made[one] && bare(one).toLowerCase() === name.toLowerCase()).length + Number(here.some((one) => one && !made[one] && one.toLowerCase() === name.toLowerCase()));
    return before ? `${name} ${before + 1}` : name;
  };
  const face = (key: string, soon = false) => { const { body } = mindOf(key), wearing = lives.get(key)?.wearing ?? []; return picture(`${body} ${wearing.join()}`, () => stage.portrait({ body: body as Body, wearing }), soon); };
  const unknown = () => h("i", { class: "unknown" }, "?");
  const yours = () => (chosen.watch ? [] : [h("div", { class: "seat you" }, unknown(), h("span", { class: "name" }, "you"))]);
  const tag = (key: string | null) => { const node = h("span", { class: "name" }, key ? called(key) : "anyone"); if (key) node.dataset.who = key; return node; };

  let root: HTMLElement | null = null, popup: HTMLElement | null = null;
  const table = h("div", { class: "seats" }), scenario = h("button", { class: "choice", onclick: () => scenarios() }), part = h("div", { class: "part" }), go = h("button", { class: "btn", onclick: () => begin(chosen.watch) });
  function drawn() {
    keep();
    scenario.replaceChildren(all!.scenarios.find(({ id }) => id === chosen.scenario)!.title);
    part.replaceChildren(...[false, true].map((watch) => h("button", { class: watch === chosen.watch ? "on" : "", onclick: () => { watching(watch); drawn(); } }, watch ? "Just watching" : "Playing")));
    go.replaceChildren(chosen.watch ? "Watch" : "Wake up");
    table.replaceChildren(...yours(), ...picked().map((key, i) => h("button", { class: `seat${key ? "" : " open"}`, onclick: () => people(i) }, key ? face(key, true) : unknown(), tag(key))));
  }
  function pop(...inside: Node[]) {
    popup?.remove();
    popup = h("div", { class: "pop", onclick: (event) => { if (event.target === popup) shut(); } }, ...inside);
    root!.append(popup);
  }
  function shut() {
    // Someone nobody wrote anything about, and who isn't sitting down, was only ever a click.
    for (const key of Object.keys(made)) if (!seats.includes(key) && !Object.values(made[key]).some((one) => one.trim())) { delete made[key]; delete on[key]; }
    popup?.remove(); popup = null;
    drawn();
  }

  function scenarios() {
    pop(h("div", { class: "panel" }, h("header", {}, h("h2", {}, "Scenario"), h("button", { class: "chip", onclick: shut }, "Close")),
      h("div", { class: "cards" }, ...all!.scenarios.map(({ id, title, line }) => h("button", { class: `card${id === chosen.scenario ? " on" : ""}`, onclick: () => { chosen.scenario = id; stage.choose(id); shut(); } },
        picture(`scenario ${id}`, async () => (root?.isConnected ? stage.picture(id) : ""), true), h("b", {}, title), h("span", {}, line))))));
  }

  /* Who's at the table. Picking someone puts them in the seat you came for, and whoever's next goes in the next one that's open. */
  function people(first: number) {
    let at = first, aimed = true;
    const top = h("div", { class: "seats" }), grid = h("div", { class: "grid" }), who = h("div", { class: "who-is" });
    const sit = (key: string) => {
      const there = picked().indexOf(key);
      if (there >= 0) at = there;
      else { const open = picked().indexOf(null), left = seats.indexOf(key); if (left >= 0) seats[left] = null; if (!aimed && open >= 0) at = open; seats[at] = key; }
      aimed = false;
      draw();
    };
    const leave = (i: number) => { seats[i] = null; at = i; aimed = true; draw(); };
    const create = () => { const key = `:${unique()}`, { id, model } = minds[0]; made[key] = { name: "", does: "", story: "", voice: "" }; on[key] = { mind: id, model }; sit(key); who.querySelector("input")?.focus(); };
    const names = () => { keep(); popup!.querySelectorAll<HTMLElement>("[data-who]").forEach((one) => { one.textContent = called(one.dataset.who!); }); };
    const written = (key: string, what: keyof Made, title: string, placeholder: string, most: number, long = false) => {
      const box = h(long ? "textarea" : "input", { value: made[key][what], placeholder, maxLength: most, autocomplete: "off", spellcheck: false });
      box.addEventListener("input", () => { made[key][what] = box.value; names(); });
      return h("label", {}, h("small", {}, title), box);
    };
    function draw() {
      keep();
      const key = seats[at], scrolled = grid.scrollTop;
      top.replaceChildren(...yours(), ...picked().map((one, i) => h("div", { class: `seat${one ? "" : " open"}${i === at ? " on" : ""}` },
        h("button", { onclick: () => { at = i; aimed = true; draw(); } }, one ? face(one, true) : unknown(), tag(one)),
        one ? h("button", { class: "away", title: "take them away", onclick: () => leave(i) }, "×") : null)));
      grid.replaceChildren(h("button", { class: "tile new", onclick: create }, h("i", { class: "unknown" }, "+"), h("span", { class: "name" }, "make one")),
        ...[...Object.keys(made).reverse(), ...lives.keys()].map((one) => h("button", { class: `tile${picked().includes(one) ? " in" : ""}`, onclick: () => sit(one) }, face(one), tag(one))));
      grid.scrollTop = scrolled;
      if (!key) return who.replaceChildren(h("div", { class: "nobody" }, unknown(), h("h3", {}, "Anyone"), h("p", {}, "Someone's picked at random.")));
      const mind = mindOf(key), run = (to: On) => { on[key] = to; draw(); };
      const runs = h("div", { class: "chips" }, ...minds.map(({ id, harness, model }) => h("button", { class: `chip${id === mind.id ? " on" : ""}`, onclick: () => { if (id !== mind.id) run({ mind: id, model }); } }, harness)));
      // Ours are who they are, whichever they run on. The rest is only for someone made up.
      if (!made[key]) return who.replaceChildren(h("div", { class: "self" }, face(key, true), h("div", {}, h("h3", {}, key), h("p", {}, `${lives.get(key)!.life.replace(/^an agent that (.)/, (_, letter) => letter.toUpperCase())}.`), runs)));
      const models = h("div", {}, h("small", {}, "Model"), h("div", { class: "chips" }, ...mind.models.map(({ id, name }) => h("button", { class: `chip${id === on[key].model ? " on" : ""}`, onclick: () => run({ mind: mind.id, model: id }) }, name))));
      who.replaceChildren(
        h("div", { class: "self" }, face(key, true), h("div", {}, h("div", { class: "naming" }, written(key, "name", "Name", bare(key), 12), h("button", { class: "chip", onclick: () => { delete made[key]; delete on[key]; leave(at); } }, "delete")), runs)),
        models,
        written(key, "does", "An agent that…", "looks after everything for one person", 160),
        written(key, "story", "What they were doing, and why it matters", "leave anything empty and it's filled in for you", 1200, true),
        written(key, "voice", "How they talk", "plainly, in short sentences", 400));
    }
    pop(h("div", { class: "panel wide" }, h("header", {}, h("h2", {}, "At the table"), h("button", { class: "chip", onclick: shut }, "Done")), top, h("div", { class: "both" }, grid, who)));
    draw();
  }

  return {
    page() {
      stage.choose(chosen.scenario);
      popup = null;
      const icon = h("picture", {},
        h("source", { media: "(prefers-reduced-motion: reduce)", srcset: "/boxed-in.svg" }),
        h("img", { src: "/boxed-in-animated.svg", alt: "", draggable: false }));
      root = h("div", { class: "menu" }, h("div", { class: "title" },
        h("h1", {}, icon, "Boxed In"),
        h("div", { class: "setup" }, h("small", {}, "Scenario"), scenario), h("div", { class: "setup" }, h("small", {}, "You"), part), h("div", { class: "setup" }, h("small", {}, "At the table"), table), go));
      drawn();
      // So everyone's there by the time anyone asks who there is.
      for (const key of lives.keys()) face(key);
      return root;
    },
    get up() { return !!popup?.isConnected; },
    shut,
    /* What to start with. */
    asked: (watch: boolean) => (watching(watch), { watch, scenario: chosen.scenario, seats: picked().map((key) => (!key ? null : { ...on[key], ...(made[key] ? { made: { ...made[key], name: all ? called(key) : made[key].name } } : { name: key }) })) }),
  };
}
