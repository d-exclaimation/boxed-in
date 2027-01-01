import * as THREE from "three";
import type { EmoteWord, Mood } from "./moods";
import { MOODS } from "./moods";
import { boxes } from "./scenarios/boxes";
import { keypad } from "./scenarios/keypad";
import { levers } from "./scenarios/levers";
import { revolver } from "./scenarios/revolver";
import { spellbook } from "./scenarios/spellbook";
import { terminal } from "./scenarios/terminal";
import type { Happening, Person, View } from "./types";
import { chatter, level, loop, pans, play } from "./sound";
import { CHARACTERS } from "./world/cast";
import type { Look } from "./world/face";
import { makeHand } from "./world/hands";
import { drawing, redraw } from "./world/ink";
import { Chain, makeNote } from "./world/props";
import { FLOOR, Room, TABLE, WALL } from "./world/room";
import { Sitter } from "./world/sitter";
import { dress } from "./world/wear";

/* Everything in the room you can see, and how it moves. What's happened comes from the server. */
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/* Everyone has a side of the desk to themselves, the same as at mage-table. Your eyes are a little above everyone else's,
   back from your own edge, and level. All of this is as if you were on the near side: `Seat.from` puts it where you are. */
export const EYE = V(0, 5.3, 10.8), LOOK_DOWN = -.27, FOV = 56, PERSON = 1.35, BEHIND = 1.7, MIDDLE = V(0, .33, 0), THINGS = 1.4;
/* Which side each of them has, going round to your left. */
export const SIDES = [V(0, 0, 1), V(-1, 0, 0), V(0, 0, -1), V(1, 0, 0)];
const turned = (n: number) => Math.atan2(Math.sin(n), Math.cos(n));
export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/* What a scenario puts on the desk, how it looks and how what it does plays out. Everything else about the room is the same for all of them. */
/* `hurt` cuts someone off, and whitens what they see if it's one of those. */
export interface Hooks { said: () => void; hurt: (who: string, flash?: "shot" | "zap") => void }
export interface Setup {
  /* What's in the middle, and where someone's hand goes on it. It might be fixed there, or there might be nothing. */
  middle: THREE.Object3D;
  fixed?: boolean;
  bare?: boolean;
  grip: () => THREE.Vector3;
  /* What only whoever sits there can use: where it is and how big. The note's a bit to one side of it. */
  own?: { size: THREE.Vector3; at: (seat: Seat) => THREE.Vector3 };
  /* Something else that turns up beside that, once it has. */
  apart?: { size: THREE.Vector3; at: (seat: Seat) => THREE.Vector3; here: (seat: Seat) => boolean };
  noteX?: number;
  noteZ?: number;
  /* When there's more than one thing in the middle to take: how much room they take up, where whatever someone's taken is, and where their hand is on it. */
  wide?: THREE.Vector3;
  carried?: (who: string) => THREE.Vector3 | null;
  grips?: (seat: Seat) => THREE.Vector3 | null;
  /* Over each of those while it's lying there, and how far off to the side what's on yours goes while you've got something in the way of it. */
  above?: (what: string) => THREE.Vector3 | null;
  shifted?: () => number;
  /* Several things in the middle that are each picked on their own, numbered from 1. */
  parts?: { size: THREE.Vector3; at: THREE.Vector3[] };
  /* What someone finds when they look into something. */
  picture?: (what: any, whose?: string) => HTMLCanvasElement;
  /* A screen in your own hands: its top left and bottom right corners, what's on it, and which line of that's just been run. */
  glass?: () => { corners: [THREE.Vector3, THREE.Vector3]; lines: string[]; lit: number } | null;
  /* Where someone's hand rests on what's in the middle before they use it, if it stays where it is. */
  touch?: (seat: Seat, box?: number) => THREE.Vector3;
  sit?: (seats: Seat[]) => void;
  /* Where their right hand stays, and their left, while they've got hold of something of their own. */
  rests?: (seat: Seat) => THREE.Vector3 | null;
  holds?: (seat: Seat) => THREE.Vector3 | null;
  clear: () => void;
  sync: (view: View) => void;
  show: (one: Happening, hooks: Hooks) => Promise<void>;
  /* Put back, or let go of. */
  left: () => void;
  /* What it does to how someone looks. */
  /* How high the water is, if there's any. */
  deep?: number;
  cue: (seat: Seat) => { gaze?: THREE.Vector3; mood?: Look; aim?: THREE.Vector3 | null; self?: boolean };
  update: (dt: number) => void;
}
const SETUPS: Record<string, (stage: Stage) => Setup> = { revolver, keypad, levers, boxes, spellbook, terminal };

export interface Seat {
  /* Which way round their side is, and where a spot on the near side is on theirs. */
  person: Person; round: number; from: THREE.Matrix4; angle: number; at: THREE.Vector3; out: THREE.Vector3;
  sitter: Sitter; chain: Chain; note: THREE.Group;
  noteAt: THREE.Vector3; reading: boolean; reach: THREE.Vector3 | null; hurt: boolean; dead: boolean; pokes: number;
  gaze: { at: string | null; until: number };
}
/* How far up what they've got on their head goes, for whatever goes above it. */
const TALL: Record<string, number> = { cap: .84, beanie: .84, flatcap: .84, paperhat: .84, bowler: .84, peaked: .84, headphones: .32, earmuffs: .32, souwester: .84, chefhat: 1.32, beret: .60, partyhat: 1.36, wig: .34, strawhat: .74, visor: .22, antenna: 1.24, crown: 1.10, helmet: .74, nightcap: 1.20 };
const hatOf = ({ wearing }: Pick<Person, "wearing">) => Math.max(.14, ...wearing.map((one) => TALL[one] ?? 0));
export type Spot = { kind: "middle" } | { kind: "note" } | { kind: "own" } | { kind: "apart" } | { kind: "person"; name: string } | { kind: "box"; box: number } | { kind: "thing"; what: string };
type Where = "middle" | { by: string };

const SCARED: Look = { eyes: "open", mouth: "none", brow: "worried" }, COLD: Look = { eyes: "narrow", mouth: "none", brow: "angry" }, FADING: Look = { eyes: "sad", mouth: "wavy", brow: "worried" }, SHAKING: Look = { eyes: "wide", mouth: "wavy", brow: "worried" };
export const pose = (forward: THREE.Vector3, up: THREE.Vector3) => { const z = V(0, 0, 0).crossVectors(forward, up).normalize(), y = V(0, 0, 0).crossVectors(z, forward); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(forward, y, z)); };

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, .1, 60);
  readonly room = new Room();
  /* The one that's on. The title has whatever comes first. */
  setup: Setup;
  readonly seats = new Map<string, Seat>();
  /* Whose eyes you're seeing through. Watching, that can be anyone, or nobody while you go round the room yourself. */
  me: string | null = null;
  readonly keys = new Set<string>();
  private roam: { at: THREE.Vector3; yaw: number; pitch: number } | null = null;
  hover: Spot | null = null;
  clock = { until: 1, going: false, yours: false };
  speaking: string | null = null;
  private where: Where = "middle";
  private paws: { L: THREE.Group; R: THREE.Group } | null = null;
  private lunge: { at: THREE.Vector3; from: number } | null = null;
  kick = 0;
  private fallen = 0;
  falling = false;
  private yaw = 0;
  private ghosts: { mesh: THREE.Mesh; spot: Spot }[] = [];
  private ray = new THREE.Raycaster();
  time = 0;
  private last = performance.now();
  private lastTick = -1;
  onFrame: () => void = () => {};

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene.background = new THREE.Color("#0a0a0a");
    this.setup = Object.values(SETUPS)[0](this);
    this.scene.add(this.room, this.setup.middle);
    this.room.update(0, 0);
    addEventListener("resize", () => this.fit());
    this.fit();
    loop("buzz"); loop("drone");
    requestAnimationFrame(this.frame);
  }
  private fit() {
    const ratio = Math.min(2, devicePixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    // Wide enough for whoever's at each end, whatever shape the window is.
    this.camera.fov = Math.max(FOV, THREE.MathUtils.radToDeg(2 * Math.atan(.90 / this.camera.aspect)));
    this.camera.updateProjectionMatrix();
    drawing.resolution.value.set(innerWidth * ratio, innerHeight * ratio);
    drawing.line.value = ratio * Math.max(.7, innerHeight / 950);
  }

  /* What's on the desk on the title, for whichever scenario's picked. */
  private id = "revolver";
  choose(scenario: string) {
    this.empty();
    this.id = scenario;
    this.setup = SETUPS[scenario](this);
    this.scene.add(this.setup.middle);
  }
  /* Sits everyone down for a new room. You're at the front, and so is your own body, which only a camera ever sees. */
  async fill(view: View) {
    this.choose(view.scenario);
    // Round from you to your left. If you're only watching, whoever's first has the near side.
    const you = Math.max(0, view.people.findIndex((one) => one.name === view.you)), round = [...view.people.slice(you), ...view.people.slice(0, you)];
    const made = await Promise.all(round.map(async (person, i) => {
      const sitter = await Sitter.of(person.body, person.name);
      dress(sitter.anchor, person.body, person.wearing);
      sitter.shaky = !!person.shaky;
      return { person, out: SIDES[i], sitter };
    }));
    for (const { person, out, sitter } of made) {
      const angle = Math.atan2(out.x, -out.z), round = Math.atan2(out.x, out.z), from = new THREE.Matrix4().makeRotationY(round);
      const at = out.clone().multiplyScalar(TABLE + BEHIND);
      sitter.group.position.copy(at);
      sitter.group.scale.setScalar(CHARACTERS[person.body].scale * PERSON);
      const noteAt = V(this.setup.noteX ?? 0, .02, TABLE - (this.setup.noteZ ?? 1.7)).applyMatrix4(from);
      const chain = new Chain(out, TABLE, BEHIND), note = makeNote();
      note.position.copy(noteAt);
      note.scale.setScalar(THINGS);
      this.scene.add(sitter.group, chain, note);
      const seat: Seat = { person, round, from, angle, at, out, sitter, chain, note, noteAt, reading: false, reach: null, hurt: false, dead: false, pokes: 0, gaze: { at: null, until: 0 } };
      this.seats.set(person.name, seat);
      if (person.name === view.you) { this.ghost(V(1.2, .4, 1.5), noteAt.clone(), { kind: "note" }); if (this.setup.own) this.ghost(this.setup.own.size, this.setup.own.at(seat), { kind: "own" }); if (this.setup.apart) this.ghost(this.setup.apart.size, this.setup.apart.at(seat), { kind: "apart" }); }
      else this.ghost(V(3.8, 4.4, 3.0), at.clone().setY(1.9), { kind: "person", name: person.name });
    }
    this.setup.sit?.([...this.seats.values()]);
    this.middleGhost = this.setup.bare ? null : this.ghost(this.setup.wide ?? V(2.9, .9, 2.3), MIDDLE, { kind: "middle" });
    this.setup.parts?.at.forEach((at, i) => this.ghost(this.setup.parts!.size, at.clone(), { kind: "box", box: i + 1 }));
    this.see(round[0].name);
    this.sync(view);
    // Someone who comes in halfway finds it as it is.
    for (const seat of this.seats.values()) { if (!seat.person.alive) { seat.dead = true; seat.sitter.die(); } }
  }
  /* Sits you behind someone's eyes, or lets you go round the room if it's nobody's. */
  see(name: string | null) {
    const seat = name ? this.seats.get(name) : undefined;
    if (!seat) { const { x, y } = new THREE.Euler().setFromQuaternion(this.camera.quaternion, "YXZ"); this.roam = { at: this.camera.position.clone().setY(8), yaw: y, pitch: x - .22 }; } else this.roam = null;
    this.me = seat?.person.name ?? null;
    if (this.paws) this.scene.remove(this.paws.L, this.paws.R);
    this.paws = seat ? { L: makeHand(seat.person.body), R: makeHand(seat.person.body) } : null;
    if (seat && this.paws) for (const paw of [this.paws.L, this.paws.R]) { paw.position.copy(V(0, .4, 7.5).applyMatrix4(seat.from)); this.scene.add(paw); }
    Object.assign(this, { yaw: 0, falling: !!seat && (seat.dead || seat.hurt), fallen: seat?.dead ? 1 : 0, hover: null, lunge: null });
    this.keys.clear();
    for (const one of this.seats.values()) {
      one.sitter.group.visible = one.chain.visible = one !== seat;
      one.sitter.group.rotation.y = this.facing(one);
      pans.set(one.person.name, !seat || one === seat ? 0 : one.at.clone().applyAxisAngle(UP, -seat.round).x / 10);
    }
  }
  /* Everyone sits square to the desk, turned a little to whoever's eyes these are, so you see faces and not ears. */
  private facing(seat: Seat) {
    const inward = seat.round + Math.PI, me = this.me ? this.seats.get(this.me) : undefined;
    if (!me || me === seat) return inward;
    const eye = EYE.clone().applyMatrix4(me.from).sub(seat.at);
    return inward + THREE.MathUtils.clamp(turned(Math.atan2(eye.x, eye.z) - inward), -.79, .79);
  }
  get under() { return this.setup.deep !== undefined && this.camera.position.y < this.setup.deep; }
  /* Going round the room yourself. */
  get roaming() { return !!this.roam; }
  turn(x: number, y: number) { if (this.roam) { this.roam.yaw += x * .0032; this.roam.pitch = THREE.MathUtils.clamp(this.roam.pitch + y * .0032, -1.4, 1.4); } }
  private middleGhost: THREE.Mesh | null = null;
  private ghost(size: THREE.Vector3, at: THREE.Vector3, spot: Spot) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z));
    mesh.position.copy(at);
    mesh.lookAt(0, at.y, 0);
    mesh.updateMatrixWorld();
    this.ghosts.push({ mesh, spot });
    return mesh;
  }
  private empty() {
    for (const { sitter, chain, note } of this.seats.values()) this.scene.remove(sitter.group, chain, note);
    if (this.paws) this.scene.remove(this.paws.L, this.paws.R);
    this.scene.remove(this.setup.middle);
    this.setup.clear();
    this.seats.clear();
    Object.assign(this, { paws: null, me: null, roam: null, ghosts: [], where: "middle", fallen: 0, falling: false, hover: null, speaking: null, lunge: null });
  }

  /* Takes the room as the server has it, once whatever led up to it has been shown. */
  sync(view: View) {
    this.where = view.holder ? { by: view.holder } : "middle";
    for (const person of view.people) Object.assign(this.seats.get(person.name)?.person ?? {}, person);
    this.setup.sync(view);
    // A hand that's gone for it stays on it.
    for (const [name, seat] of this.seats) seat.reach = view.reaching.includes(name) ? this.setup.touch?.(seat, view.over[name]) ?? this.setup.middle.position : this.resting(seat);
    if (view.phase === "after" || view.phase === "over") this.free(view.people.find((one) => one.alive)?.name);
  }
  /* Where someone's hand stays when it isn't doing anything: on their note, while they've got it. Without hands it's just in front of them. */
  resting(seat: Seat) { return seat.dead || seat.person.body === "dots" ? null : seat.person.noting ? seat.note.position : this.setup.rests?.(seat) ?? null; }
  setClock(left: number, going: boolean, yours: boolean) { this.clock = { until: performance.now() + left, going, yours: going && yours }; }

  /* Sits people down only to have their pictures taken. */
  async faces(people: Pick<Person, "name" | "body" | "wearing">[]) {
    const { id } = this;
    await this.fill({ type: "view", scenario: "revolver", phase: "waking", number: 1, turn: people[0].name, you: null, acted: false, people: people.map((one) => ({ ...one, alive: true, read: false, noting: false })), note: null, page: null, seen: null, hints: null, can: [], holder: null, reaching: [], over: {}, dead: [], about: { middle: "", own: "" }, more: {}, clock: { left: 0, whole: 0 } });
    const all = new Map(people.map(({ name }) => [name, this.snap(name).toDataURL()]));
    this.choose(id);
    return all;
  }
  /* A picture of someone who isn't here, without anyone sitting down. */
  async portrait(person: Pick<Person, "body" | "wearing">, size = 256) {
    const sitter = await Sitter.of(person.body, ""), at = SIDES[2].clone().multiplyScalar(TABLE + BEHIND);
    dress(sitter.anchor, person.body, person.wearing);
    sitter.group.position.copy(at);
    sitter.group.scale.setScalar(CHARACTERS[person.body].scale * PERSON);
    this.scene.add(sitter.group);
    const picture = this.shoot({ sitter, at, person }, size).toDataURL();
    this.scene.remove(sitter.group);
    sitter.group.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
    return picture;
  }
  /* The table the way a scenario starts it off, from close to. */
  picture(scenario: string, wide = 640, high = 360) {
    const { id } = this, camera = new THREE.PerspectiveCamera(34, wide / high, .1, 60), was = { line: drawing.line.value, resolution: drawing.resolution.value.clone() };
    this.choose(scenario);
    this.setup.update(0);
    camera.position.set(0, 9.2, 11.4); camera.lookAt(0, 0, .5);
    drawing.line.value = wide / 640; drawing.resolution.value.set(wide, high);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(wide, high, false);
    this.renderer.render(this.scene, camera);
    const picture = document.createElement("canvas");
    picture.width = wide; picture.height = high;
    picture.getContext("2d")!.drawImage(this.renderer.domElement, 0, 0);
    this.choose(id);
    this.fit();
    drawing.line.value = was.line; drawing.resolution.value.copy(was.resolution);
    this.renderer.render(this.scene, this.camera);
    return picture.toDataURL();
  }
  /* A picture of one of them, from across the table: just their face. */
  snap(name: string, size = 384) { return this.shoot(this.seats.get(name)!, size); }
  private shoot(seat: Pick<Seat, "sitter" | "at"> & { person: Pick<Person, "body" | "wearing"> }, size: number) {
    const { sitter, at } = seat, hidden: THREE.Object3D[] = [], hide = (node: THREE.Object3D | null) => { if (node?.visible) { node.visible = false; hidden.push(node); } };
    for (const one of this.seats.values()) { if (one.sitter !== sitter) hide(one.sitter.group); hide(one.chain); hide(one.note); }
    if (this.paws) { hide(this.paws.L); hide(this.paws.R); }
    // Just them: nothing else that's in there, the water included.
    this.scene.children.forEach((one) => { if (one !== this.room && one !== sitter.group) hide(one); });
    this.room.children.forEach((one) => { if (one !== this.room.light) hide(one); });
    const was = sitter.group.visible, dots = seat.person.body === "dots", eye = (dots ? 1.55 : 1.42) * PERSON, facing = V(Math.sin(sitter.group.rotation.y), 0, Math.cos(sitter.group.rotation.y)), out_ = drawing.out.value, power = drawing.power.value, lit = this.room.light.intensity, old = drawing.resolution.value.clone(), line = drawing.line.value;
    sitter.group.visible = true;
    drawing.out.value = 0; drawing.power.value = 1; this.room.light.intensity = 1;
    const camera = new THREE.PerspectiveCamera(28, 1, .1, 60);
    // A tall hat needs a little more room.
    const over = Math.max(0, hatOf(seat.person) - .5) * PERSON;
    camera.position.copy(at).addScaledVector(facing, 13 + over * 1.7).setY(eye + 1.8 + over * .4);
    camera.lookAt(at.clone().setY(eye + .35 + over * .4));
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    drawing.resolution.value.set(size, size); drawing.line.value = size / 520;
    this.scene.updateMatrixWorld(true);
    this.renderer.render(this.scene, camera);
    const picture = document.createElement("canvas");
    picture.width = picture.height = size;
    picture.getContext("2d")!.drawImage(this.renderer.domElement, 0, 0);
    hidden.forEach((node) => { node.visible = true; });
    sitter.group.visible = was;
    drawing.out.value = out_; drawing.power.value = power; this.room.light.intensity = lit;
    this.fit();
    drawing.resolution.value.copy(old); drawing.line.value = line;
    this.renderer.render(this.scene, this.camera);
    return picture;
  }

  /* A picture of one thing on its own, on black. */
  still(thing: THREE.Object3D, from: THREE.Vector3, at: THREE.Vector3, size = 640) {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 30), light = new THREE.DirectionalLight("#ffffff", 1), was = { out: drawing.out.value, power: drawing.power.value, line: drawing.line.value, resolution: drawing.resolution.value.clone() };
    scene.background = new THREE.Color("#0a0a0a");
    light.position.set(-1.2, 3, 1.4);
    scene.add(thing, light);
    camera.position.copy(from); camera.lookAt(at);
    drawing.out.value = 0; drawing.power.value = 1; drawing.line.value = size / 420; drawing.resolution.value.set(size, size);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    this.renderer.render(scene, camera);
    const picture = document.createElement("canvas");
    picture.width = picture.height = size;
    picture.getContext("2d")!.drawImage(this.renderer.domElement, 0, 0);
    this.fit();
    drawing.out.value = was.out; drawing.power.value = was.power; drawing.line.value = was.line; drawing.resolution.value.copy(was.resolution);
    this.renderer.render(this.scene, this.camera);
    return picture;
  }

  /* Where people's words and labels go, on the page. */
  glass() { const it = this.setup.glass?.(); if (!it) return null; const [a, b] = it.corners.map((at) => this.project(at)); return { ...it, x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }; }
  private project(at: THREE.Vector3) { const p = at.project(this.camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, behind: p.z > 1 }; }
  /* Over someone's hat, beside their mouth, and how much of the screen they take up. */
  headOf(name: string) {
    const seat = this.seats.get(name);
    if (!seat) return null;
    const { body } = seat.person, scale = CHARACTERS[body].scale * PERSON, hat = hatOf(seat.person);
    return this.project(seat.at.clone().setY(((body === "dots" ? 2.62 : 2.34) + hat) * scale));
  }
  faceOf(name: string) {
    const seat = this.seats.get(name);
    if (!seat) return null;
    const scale = CHARACTERS[seat.person.body].scale * PERSON, at = seat.at.clone().setY((seat.person.body === "dots" ? 1.45 : 1.15) * scale), away = -at.clone().applyMatrix4(this.camera.matrixWorldInverse).z;
    const unit = innerHeight / 2 / (away * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
    return { ...this.project(at), unit, wide: CHARACTERS[seat.person.body].wide * scale * unit * 1.15 };
  }
  spotOf(spot: Spot) {
    const mine = this.me ? this.seats.get(this.me) : undefined;
    const carried = spot.kind === "middle" && this.me && this.setup.carried?.(this.me);
    if (carried) return this.project(carried.clone());
    if (spot.kind === "middle") return this.project(this.setup.middle.position.clone().add(this.holding ? V(0, .55, 0) : V(0, 0, this.setup.fixed ? 1.75 : .8).applyAxisAngle(UP, mine?.round ?? 0)));
    if (spot.kind === "person") return this.headOf(spot.name);
    if (spot.kind === "thing") { const at = this.setup.above?.(spot.what); return at ? this.project(at) : null; }
    // Under its near edge, from wherever you are.
    if (spot.kind === "box") { const at = this.setup.parts?.at[spot.box - 1], away = this.camera.position.clone().setY(0).normalize(); return at ? this.project(at.clone().setY(.30).addScaledVector(away, .40)) : null; }
    if (!mine) return null;
    if (spot.kind === "own") return this.setup.own ? this.project(this.setup.own.at(mine).setY(.02).add(V(this.setup.shifted?.() ?? 0, 0, .75).applyAxisAngle(UP, mine.round))) : null;
    if (spot.kind === "apart") return this.setup.apart ? this.project(this.setup.apart.at(mine).setY(.02).add(V(0, 0, .75).applyAxisAngle(UP, mine.round))) : null;
    return this.project(mine.noteAt.clone().add(V(0, 0, .75).applyAxisAngle(UP, mine.round)));
  }
  pick(x: number, y: number): Spot | null {
    this.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.camera);
    if (this.middleGhost) { this.middleGhost.position.copy((this.me && this.setup.carried?.(this.me)) || this.setup.middle.position); this.middleGhost.updateMatrixWorld(); }
    const seen = this.ghosts.filter(({ spot }) => !(spot.kind === "person" && (spot.name === this.me || this.seats.get(spot.name)?.dead)) && !(spot.kind === "apart" && !this.setup.apart!.here(this.seats.get(this.me!)!)));
    const hit = this.ray.intersectObjects(seen.map((one) => one.mesh), false)[0];
    return hit ? seen.find((one) => one.mesh === hit.object)!.spot : null;
  }
  get holding() { return (typeof this.where === "object" && this.where.by === this.me) || !!(this.me && this.setup.carried?.(this.me)); }
  /* Who has what's in the middle. */
  get holder() { return typeof this.where === "object" ? this.where.by : null; }
  private gripped(seat: Seat) { return this.setup.grips ? this.setup.grips(seat) : this.holder === seat.person.name ? this.setup.grip() : null; }
  hold(who: string | null) { this.where = who ? { by: who } : "middle"; }

  /* Someone's face, or yours. */
  eyesOf(name: string) { const seat = this.seats.get(name); return !seat ? V(0, 1, 0) : name === this.me ? this.camera.position.clone() : seat.sitter.mouthSpot(); }
  lookAt(seat: Seat, at: string | null, seconds: number) { seat.gaze = { at, until: this.time + seconds }; }
  /* `heard` is whether anything comes out. */
  say(who: string, text: string, mood: Mood | null, ms: number, heard = true) {
    const seat = this.seats.get(who);
    if (!seat) return;
    this.speaking = who;
    setTimeout(() => { if (this.speaking === who) this.speaking = null; }, ms);
    const named = [...this.seats.keys()].find((name) => name !== who && new RegExp(`\\b${name}\\b`, "i").test(text));
    if (named) this.lookAt(seat, named, ms / 1000);
    seat.sitter.say(ms);
    if (mood && !seat.hurt) seat.sitter.act(MOODS[mood], { mark: undefined });
    if (heard) chatter(who, text, ms);
  }
  gesture(who: string, gesture: EmoteWord, at?: string) {
    const seat = this.seats.get(who);
    if (!seat || seat.dead) return;
    if (at) this.lookAt(seat, at, 3);
    seat.sitter.perform(gesture, at ? this.eyesOf(at) : null);
  }
  poke(who: string, at: string) {
    const from = this.seats.get(who), to = this.seats.get(at);
    if (!from || !to) return;
    if (who === this.me) this.lunge = { at: this.eyesOf(at).lerp(V(0, 1.2, 0), .18), from: this.time };
    else { this.lookAt(from, at, 2); from.sitter.perform("poke", this.eyesOf(at)); }
    setTimeout(() => {
      play("poke", { who: at });
      if (at === this.me) { this.kick = Math.max(this.kick, .35); return; }
      this.lookAt(to, who, 3);
      to.sitter.poke(++to.pokes, Math.sign(from.at.x - to.at.x) || 1);
    }, 420);
  }

  /* What someone did, a thing at a time. `said` puts each one into words as it happens. */
  async happen(all: Happening[], hooks: { said: (i: number) => void } & Omit<Hooks, "said">) {
    for (const [i, one] of all.entries()) await this.show(one, { ...hooks, said: () => hooks.said(i) });
  }
  private async show(one: Happening, hooks: Hooks) {
    const seat = one.who ? this.seats.get(one.who) : undefined;
    if (one.kind === "pass") return;
    // Somebody did something, and it's too dark to see what.
    if (one.kind === "unseen") { hooks.said(); play("reach", { who: one.who, loud: 1.6 }); return wait(900); }
    if (["reach", "let_go", "pick_up", "put_back", "note", "note_down"].includes(one.kind)) hooks.said();
    switch (one.kind) {
      case "reach": play("reach", { who: one.who }); seat!.reach = this.setup.touch?.(seat!, one.box as number | undefined) ?? this.setup.middle.position;
        if (this.setup.touch) for (const other of this.seats.values()) if (other !== seat && !other.dead && other.person.name !== this.me) this.lookAt(other, one.who!, 2.5);
        return wait(800);
      case "let_go": seat!.reach = null; return wait(250);
      case "pick_up":
        play("grab", { who: one.who });
        this.hold(one.who!);
        for (const other of this.seats.values()) if (other !== seat) other.reach = this.resting(other);
        await wait(500);
        seat!.reach = null;
        return wait(600);
      case "put_back":
        this.hold(null); this.setup.left();
        await wait(420);
        play("drop");
        return wait(500);
      case "note": {
        play("paper", { who: one.who });
        seat!.reach = seat!.noteAt; this.lookAt(seat!, null, 3);
        await wait(300);
        seat!.reading = seat!.person.read = seat!.person.noting = true;
        seat!.reach = seat!.note.position;
        if (one.who === this.me) { seat!.reading = false; return wait(400); }
        await wait(1300);
        seat!.reading = false; seat!.reach = this.resting(seat!);
        return;
      }
      case "note_down":
        seat!.person.noting = false;
        await wait(260);
        play("paper", { who: one.who, loud: .7 });
        await wait(260);
        seat!.reach = null;
        return;
      default: return this.setup.show(one, hooks);
    }
  }
  /* That was it for them. */
  dead(who: string) { const seat = this.seats.get(who); if (!seat || seat.dead) return; seat.dead = true; seat.person.noting = false; seat.reach = null; seat.hurt = false; seat.sitter.die(); play("fall", { who }); }
  /* The last one's chain falls open. */
  free(who?: string) {
    const seat = who ? this.seats.get(who) : undefined;
    if (!seat || seat.chain.isOpen) return;
    seat.chain.open(this.time);
    play("unlock");
  }

  private frame = () => {
    requestAnimationFrame(this.frame);
    const now = performance.now(), dt = Math.min(.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.update(dt, now);
    this.renderer.render(this.scene, this.camera);
    this.onFrame();
  };
  private update(dt: number, now: number) {
    const t = this.time, { camera } = this, damp = THREE.MathUtils.damp;
    redraw(t, false);
    level("buzz", this.room.update(t, dt));

    // The last few seconds of your turn.
    if (this.clock.yours) { const left = Math.ceil((this.clock.until - now) / 1000); if (left !== this.lastTick && left > 0 && left <= 5) play("tick"); this.lastTick = left; }

    // Your head: a little towards whoever's talking, and always level. It only sinks if you've been shot, and then it's still.
    const speaker = this.speaking && this.speaking !== this.me ? this.seats.get(this.speaking) : undefined;
    const mine = this.me ? this.seats.get(this.me) : undefined, round = mine?.round ?? 0;
    if (!mine?.dead) this.yaw = damp(this.yaw, speaker ? -speaker.at.clone().applyAxisAngle(UP, -round).x * .003 : 0, 2.2, dt);
    this.kick = damp(this.kick, 0, 6, dt);
    this.fallen = damp(this.fallen, this.falling ? 1 : 0, this.falling ? 3 : 1.2, dt);
    const shake = this.kick * .10;
    if (this.roam) {
      const { at, yaw, pitch } = this.roam, on = (key: string) => (this.keys.has(key) ? 1 : 0), way = V(on("KeyD") - on("KeyA"), 0, on("KeyS") - on("KeyW"));
      camera.rotation.set(pitch, yaw, 0, "YXZ");
      at.addScaledVector(way.normalize().applyQuaternion(camera.quaternion), dt * 8);
      at.set(THREE.MathUtils.clamp(at.x, 1 - WALL, WALL - 1), THREE.MathUtils.clamp(at.y, FLOOR + .8, 13), THREE.MathUtils.clamp(at.z, 1 - WALL, WALL - 1));
      camera.position.copy(at);
    } else {
      camera.position.set(EYE.x + Math.sin(t * 61) * shake, EYE.y - this.fallen * .9 + Math.sin(t * 53) * shake, EYE.z);
      if (mine) camera.position.applyMatrix4(mine.from);
      camera.rotation.set(LOOK_DOWN, round + this.yaw, 0, "YXZ");
    }
    camera.updateMatrixWorld();

    for (const seat of this.seats.values()) this.seat(seat, dt);
    this.setup.update(dt);
    this.hands(dt);
  }

  private seat(seat: Seat, dt: number) {
    const { sitter, person, gaze } = seat, armed = this.holder === person.name;
    if (this.time > gaze.until) {
      // Whoever's talking, or anyone at all.
      const others = [...this.seats.values()].filter((one) => one !== seat && !one.dead), someone = others[Math.floor(Math.random() * others.length)]?.person.name ?? null;
      this.lookAt(seat, this.speaking && this.speaking !== person.name ? this.speaking : someone, this.speaking ? 1.2 : 2 + Math.random() * 4);
    }
    const cue = this.setup.cue(seat);
    sitter.update(dt, {
      gaze: cue.gaze ?? (gaze.at && gaze.at !== person.name ? this.eyesOf(gaze.at) : V(0, .3, 0)), thinking: false, mood: seat.hurt ? FADING : cue.mood ?? (armed ? COLD : person.shaky ? SHAKING : SCARED),
      grip: this.gripped(seat), aim: cue.aim ?? null, self: !!cue.self, reach: seat.reach, left: this.setup.holds?.(seat) ?? null,
    });
    sitter.group.rotation.y += turned(this.facing(seat) - sitter.group.rotation.y) * (1 - Math.exp(-5 * dt));
    this.paper(seat, dt);
    seat.chain.update(this.time, dt);
  }
  /* Someone's note: face down until they pick it up, in front of their face while they read it, in their hand until they put it down, and face up from then on. */
  private paper(seat: Seat, dt: number) {
    const { note, noteAt, reading } = seat, at = noteAt.clone(), q = new THREE.Quaternion().setFromAxisAngle(UP, seat.round), k = 1 - Math.exp(-9 * dt);
    if (reading) { seat.sitter.faceSpot(at); q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 1.3)); }
    else if (seat.person.noting) { at.addScaledVector(seat.out, .75).setY(.62); q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), .62)); }
    else if (!seat.person.read) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI));
    note.position.lerp(at, k);
    note.quaternion.slerp(q, k);
  }
  private hands(dt: number) {
    const { paws, me } = this;
    if (!paws || !me) return;
    const seat = this.seats.get(me)!, k = 1 - Math.exp(-9 * dt), near = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(seat.from), by = (x: number, y: number, z: number) => V(x, y, z).applyAxisAngle(UP, seat.round), rest = { L: near(-3.1, .36, TABLE - .9), R: near(3.2, .36, TABLE - .9) };
    let left = rest.L, right = rest.R, quick = k;
    const held = this.setup.holds?.(seat);
    if (held) left = held.add(by(-.02, .1, .1));
    if (seat.reach) { right = seat.reach.clone().add(by(.1, .22, .2)); quick = 1 - Math.exp(-16 * dt); }
    const grip = this.gripped(seat);
    if (grip) { right = grip.add(by(.02, .02, .16)); quick = 1; }
    if (this.lunge) { const s = (this.time - this.lunge.from) / .8; if (s > 1) this.lunge = null; else { left = rest.L.clone().lerp(this.lunge.at, Math.sin(Math.min(1, s) * Math.PI) ** 1.4); quick = 1 - Math.exp(-30 * dt); } }
    paws.L.visible = paws.R.visible = !seat.dead;
    paws.L.position.lerp(left, this.lunge ? quick : k);
    paws.R.position.lerp(right, quick);
    for (const side of ["L", "R"] as const) {
      const paw = paws[side], shoulder = near(side === "L" ? -2.9 : 3.0, .9, TABLE + 3.9);
      paw.lookAt(shoulder);
      paw.scale.setScalar(1.75);
    }
  }
}
