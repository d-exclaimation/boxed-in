import { h, unique } from "./dom";
import { menu } from "./menu";
import { readEmote, readMood } from "./moods";
import { hush as quiet, play } from "./sound";
import type { Known, Leaf } from "./scenarios/spellbook";
import { Stage, wait, type Spot } from "./stage";
import type { Back, Can, Ended, Event, Heard, View } from "./types";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("room"), stage = new Stage(canvas), people = $("people"), near = $("near"), mine = $("mine"), page = $("page"), lids = $("lids"), corner = $("corner"), dusk = $("dusk"), turn = $("turn"), told = $("told");
/* The room you're in is this tab's, and stays this tab's if you reload it. */
const tab = sessionStorage.getItem("boxed-in-tab") ?? unique();
sessionStorage.setItem("boxed-in-tab", tab);
const post = (path: string, body: object = {}) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tab, ...body }) });

let view: View | null = null, room = "", inside = false, ended: Ended | null = null, open: HTMLElement | null = null;
const faces = new Map<string, string>();

/* Everyone's label, what you could do to them, what they're thinking if you can hear it, and what they're saying. */
interface Label { root: HTMLElement; acts: HTMLElement; words: HTMLElement | null; thought: HTMLElement | null }
const labels = new Map<string, Label>();
const spots = { middle: spot(), note: spot(), own: spot(), apart: spot(), box: spot() };
function spot() { const inner = h("div"), root = h("div", { class: "spot" }, inner); near.append(root); return { root, inner, shown: "" }; }
/* Each thing in the middle that can be taken on its own, with the word on it. */
const takes = ["wand", "book", "revolver"].map((what) => ({ what, ...spot() }));
/* The laptop's screen, when it's you who's got it. */
const glass = h("div", { class: "glass", hidden: true });
near.append(glass);
let doing = false, unread = false, unopened = false, peeking = false, turned = false;
/* What's been typed into the keypad so far, while you're at it. */
let typing: string | null = null;
/* Whether you're looking for a page in the book. */
let finding = false;
/* What the book's told you, and the page of it you've got open. */
const book = () => (view?.more ?? {}) as { known?: Known[]; open?: Leaf | null };
/* Something with holes in it, whichever way it's come: each of them's been scrubbed out in black. */
const scrubbed = (text: string) => text.replace(/^\w/, (one) => one.toUpperCase()).split(/ ?(?:~|\[\.\.\.\])(?= |$|\.|,|")/).flatMap((part, i): (Node | string)[] => (i ? [" ", h("i", { class: `hole w${(part.length * 7 + i) % 4}` }), part.replace(/^ ([.,])/, "$1")] : [part]));

/* Off your turn, talking is all there is. */
const alive = () => !!view?.you && !view.dead.includes(view.you), yours = () => alive() && view!.phase === "turn" && view!.turn === view!.you && inside, able = () => yours() && !open && !doing;
/* What you could do with something right now, or with someone. */
const can = (on: Can["on"], at?: string | number) => (able() ? view!.can.filter((one) => one.on === on && (on !== "person" || one.at === at) && (on !== "box" || one.box === at)) : []);
/* Your turn's one thing, or passing it. */
const act = (one?: Can, code?: string, page?: number) => {
  if (!one || !able()) return;
  if (one.pages && !page) { finding = true; return play("page"); }
  finding = false;
  if (one.code && !code) { typing = ""; input.blur(); return play("tap"); }
  typing = null; view!.can = []; void post("/act", { action: one.action, at: one.at, code, box: one.box, spell: one.spell, page }); play("tap");
};
/* The keypad, close to: four digits, and then it goes in. */
const type = (key: string) => {
  if (typing === null) return;
  if (key === "enter") { if (typing.length === 4) act(can("middle").find((one) => one.code), typing); return; }
  play("key");
  typing = key === "back" ? typing.slice(0, -1) : `${typing}${key}`.slice(0, 4);
};
const pad = () => h("div", { class: "pad" },
  h("output", {}, typing!.padEnd(4, "-")),
  ...["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => h("button", { onclick: () => type(digit) }, digit)),
  h("button", { class: "word", onclick: () => (typing ? type("back") : (typing = null)) }, typing ? "back" : "leave it"), h("button", { onclick: () => type("0") }, "0"), h("button", { class: "word enter", disabled: typing!.length < 4, onclick: () => type("enter") }, "enter"));
const chips = (all: Can[]) => all.map((one) => h("button", { class: `chip${one.harm ? " kill" : ""}`, onclick: () => act(one) }, one.text));
/* What you know about a spell: its name, and as much of the page as could be read. */
const spell = ({ name, says }: Pick<Known, "name" | "says">) => [h("b", {}, name), h("span", {}, ...scrubbed(says))];
/* The book, looking for a page: the ones you know have their spell's name on. */
const leaves = (one: Can) => h("div", { class: "leaves" },
  ...Array.from({ length: Math.max(...one.pages!, book().open?.page ?? 0) }, (_, i) => i + 1).map((page) => h("button", { disabled: !one.pages!.includes(page), onclick: () => act(one, undefined, page) }, String(page), h("small", {}, book().known?.find((each) => each.page === page)?.name ?? ""))),
  h("button", { class: "word", onclick: () => { finding = false; } }, "leave it"));
/* What's next to the book or the wand once it's in your hand, or next to where they were. */
function middles(all: Can[], says: string, hovering: boolean) {
  const { known = [], open: at } = book(), spells = all.filter((one) => one.spell), mine = stage.holding, seen = mine && at && (hovering || all.length) ? at : null, list = hovering && !spells.length && !seen ? known : [];
  return [
    ...(says ? [h("div", { class: "about" }, says)] : []),
    ...(seen ? [h("div", { class: "about spell" }, h("small", {}, `page ${seen.page}`), ...(seen.name ? spell({ name: seen.name, says: seen.says! }) : [h("span", {}, "Torn out.")]))] : []),
    ...(list.length ? [h("div", { class: "about spells" }, ...list.map((one) => h("div", { class: "spell" }, ...spell(one))))] : []),
    ...spells.map((one) => h("button", { class: "about spell cast", onclick: () => act(one) }, ...spell(known.find((each) => each.name === one.spell)!))),
    h("div", { class: "acts" }, ...chips(all.filter((one) => !one.spell))),
  ];
}

function labelling() {
  if (!view) return;
  for (const { name, alive } of view.people) {
    const label = labels.get(name);
    if (!label) continue;
    label.root.classList.toggle("dead", !alive);
    label.root.classList.toggle("turn", view.phase === "turn" && view.turn === name);
    const all = alive ? can("person", name) : [], key = all.map((one) => one.action).join();
    if (label.acts.dataset.key === key) continue;
    label.acts.dataset.key = key;
    label.acts.replaceChildren(...chips(all));
  }
}
/* What's on the laptop goes on its own screen, and on your turn a line's there to be run. */
let glassed = "";
function screened() {
  const it = inside && !open && alive() ? stage.glass() : null, run = can("middle").find((one) => one.lines), key = it ? JSON.stringify([it.lines, it.lit, !!run]) : "";
  glass.hidden = !it;
  if (!it) { glassed = ""; return; }
  Object.assign(glass.style, { left: `${it.x}px`, top: `${it.y}px`, width: `${it.w}px`, height: `${it.h}px`, fontSize: `${it.h / 9.6 * .56}px` });
  if (glassed === key) return;
  glassed = key;
  glass.replaceChildren(...it.lines.map((text, i) => h("button", { class: it.lit === i + 1 ? "lit" : "", disabled: !run, onclick: () => act(run, undefined, i + 1) }, h("b", {}, String(i + 1)), text)));
}
/* On your turn, what you could do is next to whatever you'd do it with. */
function nearby() {
  boxed();
  if (!view?.you) return near.classList.add("gone");
  near.classList.remove("gone");
  const looking = inside && !open && alive(), over = looking ? stage.hover?.kind : null, about = { middle: view.holder ? "" : view.about.middle, note: "", own: view.about.own };
  if (typing !== null && !can("middle").some((one) => one.code)) typing = null;
  const pages = can("middle").find((one) => one.pages), apart = !!stage.setup.apart;
  if (finding && !pages) finding = false;
  for (const one of takes) {
    const take = can("middle").find(({ action }) => action === `take_${one.what}`);
    if (one.shown !== String(!!take)) { one.shown = String(!!take); one.root.hidden = !take; one.inner.replaceChildren(...(take ? chips([take]) : [])); }
  }
  for (const on of ["middle", "note", "own", "apart"] as const) {
    const one = spots[on];
    if (on === "middle" && typing !== null) { if (one.shown !== `typing ${typing}`) { one.shown = `typing ${typing}`; one.inner.replaceChildren(pad()); } continue; }
    if (on === "middle" && finding) { if (one.shown !== "finding") { one.shown = "finding"; one.inner.replaceChildren(leaves(pages!)); } continue; }
    if (on === "middle" && "known" in view.more) {
      const all = can(on).filter((one) => !one.action.startsWith("take_")), { known = [], open: at } = book(), key = `book|${over === on}|${about.middle}|${stage.holding}|${at?.page}|${known.length}|${all.map((what) => what.action + (what.spell ?? "")).join()}`;
      if (one.shown !== key) { one.shown = key; one.inner.replaceChildren(...middles(all, over === on && !stage.holding ? about.middle : "", over === on)); }
      continue;
    }
    // With the laptop in front of you, your note's underneath it.
    const all = typing !== null || (on === "note" && !glass.hidden) ? [] : can(on).filter((one) => !one.lines), says = over === on && on !== "apart" ? about[on] : "", paper = on === "note" ? view.note : on === (apart ? "apart" : "own") ? view.page : null, again = over === on && !!paper && yours(), key = `${says}|${again}|${all.map((what) => what.action).join()}`;
    if (one.shown === key) continue;
    one.shown = key;
    one.inner.replaceChildren(...(says ? [h("div", { class: "about" }, says)] : []), ...chips(all), ...(again ? [h("button", { class: "chip", onclick: () => (on === "note" ? note() : sealed()) }, "read it")] : []));
  }
}

/* The same for whichever of the boxes you're over, and what you know about it. Watching, you can see into all of them. */
let over = 0;
function boxed() {
  const { root, inner } = spots.box, at = inside && !open && !doing && view?.hints && stage.hover?.kind === "box" ? stage.hover.box : 0, all = at ? can("box", at) : [], key = `${at}|${view?.hints?.[at - 1]}|${all.map((one) => one.action).join()}`;
  over = at;
  if (spots.box.shown === key) return;
  spots.box.shown = key;
  root.hidden = !at;
  inner.replaceChildren(...(at ? [h("div", { class: "about" }, h("b", {}, `box ${at}`), view!.hints![at - 1] ? ` ${view!.hints![at - 1]}` : ""), ...(all.length ? [h("div", { class: "acts" }, ...chips(all))] : [])] : []));
}

/* Whose turn it is and how long they have, at the top the way mage-table has it. */
const whose = h("b"), count = h("span"), nth = h("i");
turn.append(whose, count, nth);
function counting() {
  const { until, going } = stage.clock, left = Math.max(0, Math.ceil((until - performance.now()) / 1000)), name = !view ? "" : view.turn === view.you ? "your turn" : `${view.turn}'s turn`;
  turn.hidden = !view || !inside || !!ended || !going;
  if (whose.textContent !== name) whose.textContent = name;
  if (count.textContent !== `${left}s`) count.textContent = `${left}s`;
  if (view && nth.textContent !== `turn ${view.number}`) nth.textContent = `turn ${view.number}`;
  turn.classList.toggle("soon", left <= 5);
  turn.classList.toggle("yours", !!view?.you && view.turn === view.you);
  form.classList.toggle("yours", can("turn").length > 0);
}
/* What someone's just done, for the whole table. */
let toldFor = 0;
function announce(text: string) {
  clearTimeout(toldFor);
  told.replaceChildren(h("div", { class: text.length > 130 ? "long" : "" }, ...scrubbed(text)));
  toldFor = window.setTimeout(() => told.replaceChildren(), Math.max(4500, text.length * 48));
}

/* Someone says something. It stays up a little longer than it takes to say. */
function speech(who: string, text: string, ms: number, heard = true) {
  const bubble = h("div", { class: `bubble${heard ? "" : " unheard"}` }, text), keep = ms + 1600;
  setTimeout(() => { bubble.classList.add("gone"); setTimeout(() => bubble.remove(), 300); }, keep);
  if (who === stage.me) { mine.querySelector(".bubble")?.remove(); mine.querySelector(".thought")?.remove(); mine.prepend(bubble); return; }
  const label = labels.get(who);
  if (!label) return;
  label.words?.remove();
  label.thought?.remove();
  label.words = bubble;
  people.append(bubble);
  settled.delete(who);
}
/* What someone says goes beside their face, coming out of their mouth, where it covers nobody. The same as at mage-table. */
type Box = { x: number; y: number; w: number; h: number };
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
/* Over their name if there's no room beside them, off to one side if someone else's is there. */
const OVER = [0, -.5, .5, -1, 1].map((out) => ({ way: 0, up: 0, out }));
const SPOTS = [...[1, -1].flatMap((way) => [0, -.45, -.9, -1.35, -1.8, .45].flatMap((up) => [0, 1].map((out) => ({ way, up, out })))), ...OVER];
const settled = new Map<string, (typeof SPOTS)[number]>(), placed = new Map<string, Box>();
function bubbles() {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), faces = [...labels].flatMap(([name, label]) => { const face = name === stage.me ? null : stage.faceOf(name), seen = !!face && !face.behind; if (label.words) label.words.style.visibility = seen ? "" : "hidden"; return seen ? [{ name, label, face: face! }] : []; });
  const taken: Box[] = [...faces.map(({ face }) => ({ x: face.x - face.wide, y: face.y - 1.5 * face.unit, w: face.wide * 2, h: 3.2 * face.unit })), ...faces.map(({ label }) => { const box = label.root.lastElementChild!.getBoundingClientRect(); return { x: box.x - 6, y: box.y - 6, w: box.width + 12, h: box.height + 12 }; })];
  for (const name of placed.keys()) if (!faces.some((one) => one.name === name && one.label.words?.isConnected)) placed.delete(name);
  for (const { name, label, face } of faces) {
    const { words } = label;
    if (!words?.isConnected) continue;
    const others = [...taken, ...[...placed].flatMap(([who, box]) => (who === name ? [] : [box]))];
    const w = words.offsetWidth, h = words.offsetHeight, gap = 1.1 * rem, last = settled.get(name);
    const tag = label.root.lastElementChild!.getBoundingClientRect(), top = Math.min(tag.top, ...[...label.root.children].filter((one) => one.clientHeight).map((one) => one.getBoundingClientRect().top));
    const tries = SPOTS.map((spot) => {
      const x = !spot.way ? tag.x + tag.width / 2 - w / 2 + spot.out * (w / 2 - 1.6 * rem) : spot.way > 0 ? face.x + face.wide + gap + spot.out * face.unit : face.x - face.wide - gap - w - spot.out * face.unit, y = !spot.way ? top - h - gap : face.y - .5 * face.unit + spot.up * face.unit - h / 2, box = { x: clamp(x, 8, innerWidth - w - 8), y: clamp(y, .8 * rem, innerHeight * .74 - h), w, h };
      const covers = others.reduce((sum, other) => sum + shared(box, other), 0) / (w * h);
      return { spot, box, cost: covers * 12 + (covers > 0 ? 1.6 : 0) + (Math.abs(box.x - x) + Math.abs(box.y - y)) / face.unit * .8 + Math.abs(spot.up) + Math.abs(spot.out) * .3 + (spot.way < 0 ? .2 : 0) + (spot.way ? 0 : .5) - (spot === last ? .6 : 0) };
    }), { spot, box } = tries.reduce((a, b) => (b.cost < a.cost ? b : a));
    settled.set(name, spot);
    placed.set(name, box);
    words.dataset.tail = !spot.way ? "down" : spot.way > 0 ? "left" : "right";
    words.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`;
    words.style.setProperty("--tail", `${!spot.way ? clamp(tag.x + tag.width / 2 - box.x, 16, box.w - 16) : clamp(face.y - .3 * face.unit - box.y, 16, box.h - 16)}px`);
  }
}
function thinks(who: string, text: string) {
  const thought = h("div", { class: "thought" }, text), label = labels.get(who);
  if (who === stage.me) { mine.querySelector(".thought")?.remove(); mine.prepend(thought); }
  else if (label) { label.thought?.remove(); label.thought = thought; label.root.insertBefore(thought, label.acts); }
  else return;
  setTimeout(() => { thought.classList.add("gone"); setTimeout(() => thought.remove(), 300); }, 6500);
}

/* The line you talk on. */
const input = h("input", { placeholder: "say something", maxLength: 220, autocomplete: "off", spellcheck: false });
const passing = h("button", { type: "button", class: "pass", onclick: () => act(can("turn")[0]) }, "pass");
const form = h("form", {}, input, passing);
form.onsubmit = (event) => {
  event.preventDefault();
  const line = input.value.trim();
  if (!line || !view) return;
  const { emote, at, text } = readEmote(line), { mood, text: say } = readMood(text), who = view.people.find(({ name }) => new RegExp(`\\b${name}\\b`, "i").test(at))?.name;
  void post("/act", { say, feel: mood ?? undefined, ...(emote === "poke" ? { poke: who } : emote ? { gesture: emote, gesture_at: who } : {}) });
  input.value = "";
};
/* Watching, you can be behind anyone's eyes, or go round the room yourself. */
const views = h("div", { class: "views" });
function viewing() {
  const see = (name: string | null) => () => { mine.querySelectorAll(".bubble, .thought").forEach((one) => one.remove()); stage.see(name); viewing(); };
  views.replaceChildren(
    ...view!.people.map(({ name }) => h("button", { class: `chip${stage.me === name ? " on" : ""}`, onclick: see(name) }, name)),
    h("button", { class: `chip${stage.roaming ? " on" : ""}`, onclick: see(null) }, stage.roaming ? "free camera: WASD, drag to look" : "free camera"));
}
function talking() {
  input.placeholder = view?.mute ? "nobody can hear you" : "say something";
  const you = view?.you, dead = !!you && view!.dead.includes(you);
  const state = !inside || ended || !view ? "" : !you ? "watch" : dead ? "dead" : "in";
  if (mine.dataset.state !== state) {
    mine.dataset.state = state;
    mine.replaceChildren(...(state === "in" ? [form] : state === "dead" ? [h("div", { class: "word" }, "You're dead.")] : state === "watch" ? [views] : []));
    if (state === "watch") viewing();
    if (state === "in") { const self = view!.people.find((one) => one.name === you)!; form.replaceChildren(h("span", { class: "self" }, self.name), input, passing); }
  }
}

/* Pages over the room. */
function show(node: HTMLElement | null) { open = node; page.replaceChildren(...(node ? [node] : [])); }
let choosing: ReturnType<typeof menu> | null = null;
function title() {
  inside = false; view = null; room = ""; ended = null;
  people.replaceChildren(); told.replaceChildren(); labels.clear(); settled.clear(); talking(); nearby();
  lids.classList.remove("shut"); canvas.classList.remove("blur");
  show(choosing!.page());
  corners();
}
function begin(watch: boolean) { show(null); lids.classList.add("shut"); void post("/start", (choosing ?? menu(stage, null, begin)).asked(watch)); }
function corners() {
  corner.replaceChildren(...(view && !ended ? [h("button", { onclick: () => void post("/stop") }, "stop")] : []), ...(view ? [h("button", { onclick: () => { void post("/leave"); location.reload(); } }, "leave")] : []));
}
function note() {
  const done = () => { play("paper"); show(null); };
  play("paper");
  show(h("div", { class: ["note", ...[[320, "long"], [680, "longer"]].filter(([least]) => view!.note!.join("").length > Number(least)).map(([, one]) => one)].join(" "), onclick: done }, ...view!.note!.map((line) => h("p", {}, line)), h("button", { class: "btn" }, "look up")));
}
/* The one that was sealed. */
function sealed() {
  const [line, it] = view!.page!;
  play("paper");
  if (!line) return show(h("div", { class: "note torn letter", onclick: () => { play("paper"); show(null); } }, h("p", {}, it), h("button", { class: "btn" }, "look up")));
  show(h("div", { class: "note torn", onclick: () => { play("paper"); show(null); } }, h("p", {}, line), h("strong", {}, it), h("button", { class: "btn" }, "look up")));
}
/* The page you've just read. It stays up until you've kept it or read it out. */
function leafing() {
  const { page: at, name, says } = book().open!, all = view!.can.filter((one) => one.action === "keep_page" || one.action === "read_out");
  show(h("div", { class: `note leaf${name ? "" : " gone-page"}` }, h("small", {}, String(at)), ...(name ? [h("strong", {}, name), h("p", {}, ...scrubbed(says!))] : [h("p", {}, "This one's been torn out.")]), h("div", { class: "acts" }, ...all.map((one) => h("button", { class: "btn", onclick: () => { show(null); act(one); } }, one.text)))));
}
/* What was in the box you've just looked into. */
function peek() {
  const [box, has, whose, says] = view!.seen!;
  show(h("div", { class: "peek", onclick: () => show(null) }, stage.setup.picture!(has, whose), h("h2", {}, `box ${box}`), h("p", {}, says), h("button", { class: "btn" }, "look up")));
}
async function wake() {
  const self = view!.people.find((one) => one.name === view!.you);
  if (!self) { show(null); lids.classList.remove("shut"); inside = true; return talking(); }
  const go = async () => {
    canvas.classList.add("blur");
    show(null);
    await wait(150);
    lids.classList.remove("shut");
    await wait(500);
    canvas.classList.remove("blur");
    await wait(1500);
    inside = true; void post("/act", { ready: true }); talking();
  };
  show(h("div", { class: "self-card" }, h("img", { src: faces.get(self.name)! }), h("div", { class: "text" },
    h("div", {}, h("h2", {}, self.name), h("p", {}, `You're ${view!.life}.`)),
    h("p", {}, view!.job!),
    h("p", {}, h("small", {}, "The last thing you remember"), `${view!.last} ${view!.matters}`.replace(/(\.\.\. )+(?=\.\.\.)/g, "")),
    view!.gone ? h("p", {}, "That's all you have. The rest has been taken out of your memory.") : null,
    h("p", {}, h("small", {}, "How you talk"), view!.voice!),
    h("button", { class: "btn", onclick: () => void go() }, "Open your eyes"))));
}
/* A word with someone from the room, once it's over. You're the police to whoever's alive, and something in the head of whoever isn't. What's been said is still there when you come back to them. */
const talks = new Map<string, HTMLElement>();
function talkTo(who: Ended["people"][number], end: Ended) {
  const lines = talks.get(who.name) ?? h("div", { class: "lines" }), to = h("input", { placeholder: `say something to ${who.name}`, maxLength: 600, autocomplete: "off", spellcheck: false });
  talks.set(who.name, lines);
  const add = (of: string, ...what: (Node | string)[]) => { const line = h("div", { class: `line ${of}` }, ...what); lines.append(line); lines.scrollTop = lines.scrollHeight; return line; };
  const form = h("form", {}, h("span", { class: "self" }, who.alive ? "Police" : "A faint memory"), to);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const say = to.value.trim().toLowerCase();
    if (!say || lines.dataset.waiting) return;
    to.value = "";
    lines.dataset.waiting = "yes";
    const mine = add("yours", say), waiting = add("theirs waiting", "...");
    const said = await post("/talk", { to: who.name, say }).then((answer) => answer.json()).then((answer) => String(answer.said ?? "")).catch(() => "");
    delete lines.dataset.waiting;
    waiting.remove();
    if (said) { play("tap"); add("theirs", said); return; }
    // Nothing came back, so what you said is yours to say again.
    mine.remove();
    add("nothing", `${who.name} didn't answer.`);
    to.value ||= say;
  };
  show(h("div", { class: "talk" },
    h("aside", { class: who.alive ? "" : "dead" }, h("img", { src: faces.get(who.name) ?? "" }), h("h2", {}, who.name), h("p", {}, who.alive ? "alive" : "dead")),
    h("section", {}, lines, form),
    h("button", { class: "btn quiet back", onclick: () => finish(end) }, "Back")));
  lines.scrollTop = lines.scrollHeight;
  to.focus();
}
/* One person's lines, for as long as nobody else comes in. */
const runs = (all: Back["moments"]) => all.reduce<Back["moments"][]>((out, one) => { const last = out.at(-1); if (last && last[0].who === one.who) last.push(one); else out.push([one]); return out; }, []);
/* Everything that happened, turn by turn, with what nobody else could hear. */
async function lookBack(from: string, back: () => void) {
  const answer = await fetch(`/history?${from}`);
  if (!answer.ok) return back();
  const { was, people, moments } = await answer.json() as Back, looks = room ? faces : await stage.faces(people), turns = new Map<number, Back["moments"]>();
  for (const one of moments) turns.set(one.number, [...(turns.get(one.number) ?? []), one]);
  const you = people.find((one) => one.human)?.name, gone = people.find((one) => one.gone)?.name, name = (who?: string) => h("b", {}, who === you ? `${who} (you)` : who ?? "");
  show(h("div", { class: "history" },
    h("button", { class: "btn quiet back", onclick: back }, "Back"),
    h("header", {}, h("h2", {}, "Everything that happened"), gone ? h("p", {}, `${gone === you ? "You" : gone} had parts of their past missing.`.replace("You had parts of their", "You had parts of your")) : null, was ? h("p", {}, was) : null),
    h("div", { class: "turns" }, ...[...turns].map(([number, all]) => h("section", {}, h("h3", {}, number ? `turn ${number}` : "after"), h("div", {}, ...runs(all).map((run) =>
      h("div", { class: "moment" }, h("i", {}, looks.has(run[0].who!) ? h("img", { src: looks.get(run[0].who!)!, alt: "" }) : null), h("div", {}, ...run.map(({ kind, who, text }) =>
        h("p", { class: `was-${kind}` }, ...(kind === "did" || kind === "room" ? scrubbed(text) : [kind === "asked" ? h("b", {}, "You") : name(who), h("span", {}, text)]))))))))))));
  open!.tabIndex = -1;
  open!.focus();
}
function finish(end: Ended) {
  const you = end.people.find((one) => one.human), won = end.survivor && you?.name === end.survivor;
  show(h("div", { class: "end" },
    h("h2", {}, won ? "You're the last one standing." : end.survivor ? `${end.survivor} is the last one standing.` : "Nobody was the last one standing."),
    end.was ? h("p", { class: "was" }, end.was) : null,
    h("div", { class: "cast" }, ...end.people.map((one) => h("article", { class: one.alive ? "" : "dead" },
      h("img", { src: faces.get(one.name) ?? "" }),
      h("h3", {}, one.name, one.human ? h("span", { class: "you" }, "you") : null),
      h("div", { class: "after" }, h("p", {}, one.alive ? "alive" : "dead"), one.human ? null : h("button", { class: "chip", onclick: () => talkTo(one, end) }, `talk to ${one.name}`)),
      h("ol", {}, ...one.steps.map((step) => h("li", {}, h("b", {}, String(step.number)), h("span", {}, step.did, step.thought ? h("em", {}, step.thought) : null))))))),
    h("nav", {}, h("button", { class: "btn", onclick: () => begin(!you) }, "Again"), h("button", { class: "btn quiet", onclick: () => begin(!!you) }, you ? "Just watch" : "Wake up yourself"), h("button", { class: "btn quiet", onclick: () => void lookBack(`tab=${tab}`, () => finish(end)) }, "Full history"))));
}

/* What comes from the room, one thing at a time, so nothing's shown before what led to it. */
async function heard(one: Heard & { came: number }) {
  if (one.type === "empty") {
    choosing = menu(stage, one, begin);
    if (room) return;
    title();
    // An older round, asked for by its folder's name.
    const past = new URLSearchParams(location.search).get("round");
    if (past) await lookBack(`round=${past}`, () => { window.history.replaceState(null, "", "/"); title(); });
    return;
  }
  if (one.type === "view") return looks(one);
  if (one.type === "over") {
    ended = one;
    talks.clear();
    corners();
    talking();
    return finish(one);
  }
  await happens(one);
}
async function looks(next: View & { came: number }) {
  const key = `${next.you}|${next.people.map((one) => one.name).join()}`, fresh = key !== room;
  view = next;
  if (fresh) {
    room = key; ended = null; inside = next.phase !== "waking";
    lids.classList.add("shut");
    await stage.fill(next);
    faces.clear();
    for (const { name } of next.people) faces.set(name, stage.snap(name).toDataURL());
    labels.clear();
    people.replaceChildren(...next.people.map((one) => {
      const acts = h("div", { class: "acts" }), root = h("div", { class: "who" }, acts, h("div", { class: "tag" }, h("b", {}, one.name)));
      labels.set(one.name, { root, acts, words: null, thought: null });
      return root;
    }));
    corners();
    if (inside) { show(null); lids.classList.remove("shut"); } else void wake();
  }
  stage.sync(next);
  stage.setClock(next.clock.left - (performance.now() - next.came), next.phase === "turn", !!next.you && next.turn === next.you);
  // You've just picked yours up, so this is you reading it.
  if (unread && next.note) { unread = false; note(); }
  if (unopened && next.page) { unopened = false; sealed(); }
  if (peeking && next.seen) { peeking = false; peek(); }
  if (turned && book().open) { turned = false; leafing(); }
  // Out of time, it's been settled for you.
  else if (open?.classList.contains("leaf") && !book().open) show(null);
  talking();
}
/* Whatever they were saying stops with them. */
function hush(who: string) {
  const label = labels.get(who);
  quiet(who);
  label?.words?.remove();
  label?.thought?.remove();
  if (who === stage.me) mine.querySelectorAll(".bubble, .thought").forEach((one) => one.remove());
}
async function happens(one: Event) {
  switch (one.kind) {
    case "say": stage.say(one.who, one.text, one.mood, one.ms); return speech(one.who, one.text, one.ms);
    // Nothing comes out of it. What it was going to be is only there for whoever said it, and from outside.
    case "mouthed": stage.say(one.who, "", null, one.ms, false); return speech(one.who, one.text ?? "no sound comes out", one.ms, false);
    case "gesture": return stage.gesture(one.who, one.gesture, one.at);
    case "poke": return stage.poke(one.who, one.at);
    case "thought": return thinks(one.who, one.text);
    case "dead": return stage.dead(one.who);
    case "open": return stage.free(one.who);
    case "did": {
      doing = true;
      await stage.happen(one.all, {
        said: (i) => announce(one.said[i]),
        hurt: (who, flash) => { hush(who); if (flash && who === stage.me) { dusk.classList.remove("shot", "zap"); void dusk.offsetWidth; dusk.classList.add(flash); } },
      });
      if (one.all.some((what) => what.kind === "note" && what.who === view?.you)) unread = true;
      if (one.all.some((what) => what.kind === "sealed" && what.who === view?.you)) unopened = true;
      if (one.all.some((what) => what.kind === "look_in" && what.who === view?.you)) peeking = true;
      if (one.all.some((what) => (what.kind === "flick" || what.kind === "turn_page") && what.who === view?.you)) turned = true;
      doing = false;
    }
  }
}

let queue = Promise.resolve();
const hear = (one: Heard) => { const came = performance.now(); queue = queue.then(() => heard({ ...one, came } as Heard & { came: number })).catch((error) => console.error(error)); };
const source = new EventSource(`/hear?tab=${tab}`);
source.onmessage = (event) => hear(JSON.parse(event.data));

/* Everything's a click on the thing itself. */
const sameSpot = (a: Spot | null, b: Spot | null) => JSON.stringify(a) === JSON.stringify(b);
let leaveAt = 0;
addEventListener("pointermove", (event) => {
  // Moving up to a chip keeps whatever it belongs to.
  if ((event.target as HTMLElement).closest?.(".spot")) { leaveAt = 0; return; }
  const found = event.target === canvas && inside && !open ? stage.pick(event.clientX, event.clientY) : null;
  if (sameSpot(found, stage.hover)) { leaveAt = 0; return; }
  if (found || !stage.hover) { stage.hover = found; leaveAt = 0; } else leaveAt ||= performance.now() + 260;
});
canvas.addEventListener("click", (event) => {
  if (!yours() || open) return;
  const found = stage.pick(event.clientX, event.clientY);
  if (!found) return;
  if (found.kind === "note" && view!.note) return note();
  if (found.kind === (stage.setup.apart ? "apart" : "own") && view!.page) return sealed();
  // Doing it is the click, when there's only one thing it could be.
  // What's in one of these can't be taken back, so it's never just a click.
  if (found.kind === "box" || found.kind === "thing") return;
  const all = found.kind === "person" ? can("person", found.name) : can(found.kind);
  if (all.length === 1 && !all[0].harm && !(found.kind === "middle" && stage.holding)) return act(all[0]);
  if (found.kind === "person") void post("/act", { poke: found.name });
});
canvas.addEventListener("pointerdown", (event) => { if (stage.roaming) canvas.setPointerCapture(event.pointerId); });
canvas.addEventListener("pointermove", (event) => { if (stage.roaming && event.buttons) stage.turn(event.movementX, event.movementY); });
addEventListener("keyup", (event) => stage.keys.delete(event.code));
addEventListener("blur", () => stage.keys.clear());
addEventListener("keydown", (event) => {
  if (stage.roaming && !open) stage.keys.add(event.code);
  if (typing !== null && !open) {
    const key = /^\d$/.test(event.key) ? event.key : event.key === "Backspace" ? "back" : event.key === "Enter" ? "enter" : event.key === "Escape" ? "leave" : null;
    if (key && event.target !== input) { event.preventDefault(); if (key === "leave") typing = null; else type(key); return; }
  }
  if (finding && !open && event.key === "Escape") { finding = false; return; }
  if (choosing?.up) { if (event.key === "Escape") choosing.shut(); return; }
  if (event.key === "Escape") { if (open?.matches(".note, .peek")) open.click(); open?.querySelector<HTMLElement>(".back")?.click(); input.blur(); return; }
  // Talking to someone, whatever you type goes in the line and Enter sends it.
  const line = open?.querySelector<HTMLInputElement>(".talk input");
  if (line) { if (event.target !== line && (event.key === "Enter" || event.key.length === 1) && !event.metaKey && !event.ctrlKey && !event.altKey) { line.focus(); if (event.key === "Enter") event.preventDefault(); } return; }
  if (event.key === "Enter" && open?.classList.contains("history")) return event.preventDefault();
  if (event.key === "Enter" && open?.classList.contains("leaf")) return event.preventDefault();
  if (event.key === "Enter" && open) { (open.querySelector(".btn") as HTMLElement | null)?.click(); event.preventDefault(); return; }
  if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey && input.isConnected && !open) input.focus();
});

const place = (root: HTMLElement, at: { x: number; y: number; behind: boolean } | null, margin = 0) => {
  root.style.display = at && !at.behind ? "" : "none";
  // Going round the room yourself, a name stays on whoever it belongs to, even off the edge.
  if (at) root.style.transform = stage.roaming ? `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)` : `translate(${Math.round(Math.max(margin, Math.min(innerWidth - margin, at.x)))}px, ${Math.round(Math.max(40, at.y))}px)`;
};
stage.onFrame = () => {
  if (leaveAt && performance.now() > leaveAt) { stage.hover = null; leaveAt = 0; }
  canvas.classList.toggle("can", !!stage.hover && yours());
  people.style.visibility = inside && !ended ? "" : "hidden";
  labels.forEach(({ root }, name) => place(root, name === stage.me ? null : stage.headOf(name), 120));
  dusk.classList.toggle("under", stage.under);
  labelling(); nearby(); screened(); counting(); bubbles();
  spots.middle.root.classList.toggle("under", !stage.holding && typing === null);
  spots.middle.root.classList.toggle("close", typing !== null || (finding && !stage.holding) || view?.can.some((one) => one.action === "wave_wand") === true);
  place(spots.middle.root, stage.spotOf({ kind: "middle" }), 120);
  place(spots.note.root, stage.spotOf({ kind: "note" }), 120);
  place(spots.own.root, stage.spotOf({ kind: "own" }), 120);
  place(spots.apart.root, stage.spotOf({ kind: "apart" }), 120);
  for (const { what, root } of takes) place(root, root.hidden ? null : stage.spotOf({ kind: "thing", what }), 120);
  // The revolver turns up in front of the other two, so what you can do with it goes in front of it.
  takes[2].root.classList.add("under");
  if (over) place(spots.box.root, stage.spotOf({ kind: "box", box: over }), 120);
};
spots.note.root.classList.add("under");
spots.own.root.classList.add("under");
spots.apart.root.classList.add("under");
spots.box.root.classList.add("under", "box");
// It's there for as long as you're over one, whether or not you're in the room yourself.
document.body.append(spots.box.root);
/* For trying things out by hand. */
Object.assign(window, { boxed: { stage, hear } });
