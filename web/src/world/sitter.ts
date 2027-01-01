import * as THREE from "three";
import { EMOTES, PERFORMED, THINKING, type Emote, type EmoteName, type Hand, type Mark } from "./acting";
import { curl, facing, reach, Spring, Spring3, turnTo, type Limb } from "./bones";
import { play as sound } from "../sound";
import { loadCharacter, type Body } from "./cast";
import { beatsOf, PLAYS, type Act, type PlayName, type Reach } from "./emotes";
import type { Look } from "./face";
import { markTexture } from "./marks";

type Loaded = Awaited<ReturnType<typeof loadCharacter>>;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const noise = (t: number, seed: number) => Math.sin(t * 1.07 + seed) * .5 + Math.sin(t * .61 + seed * 2.3) * .5;

/* What someone at the table knows from one frame to the next. */
export interface Cue {
  /* What they're looking at, in the world. */
  gaze: THREE.Vector3;
  thinking: boolean;
  mood: Look;
  /* They've got the revolver: where its handle is, and what it's pointing at if it's pointing at anyone. */
  grip: THREE.Vector3 | null;
  aim: THREE.Vector3 | null;
  /* It's their own head it's at. */
  self: boolean;
  /* Something they're reaching out for, or holding up in front of them. */
  reach: THREE.Vector3 | null;
  /* Something their other hand's holding on to. */
  left: THREE.Vector3 | null;
}

/* Where a hand goes for each gesture: from their own middle, which way the fingers point, which way the back faces. */
const REACHES: Record<Exclude<Hand, "point">, Reach> = {
  rest: { at: V(1.86, 1.62, .62), way: V(.62, -.42, .66), back: V(.3, .9, .2), curl: 30 },
  chin: { at: V(.80, 1.50, 1.62), way: V(-.62, .78, .1), back: V(.2, .1, 1), curl: 74, index: 66 },
  gesture: { at: V(1.80, 1.80, 1.45), way: V(.55, .45, .75), back: V(.2, -1, .1), curl: 16, thumb: -10 },
  cheer: { at: V(1.75, 3.05, .75), way: V(.15, 1, .1), back: V(0, 0, -1), curl: 8, thumb: -14 },
  show: { at: V(2.05, 1.62, 1.35), way: V(-.08, 1, .10), back: V(0, .1, -1), curl: 24 },
  fist: { at: V(1.55, 1.78, 1.40), way: V(-.15, .95, .3), back: V(.3, 0, -1), curl: 88, thumb: 45 },
  face: { at: V(.60, 2.00, 1.72), way: V(-.55, .85, -.05), back: V(.1, .1, 1), curl: 22 },
  shrug: { at: V(2.0, 1.72, 1.2), way: V(.75, .25, .6), back: V(0, -1, .1), curl: 10, thumb: -12 },
  wave: { at: V(1.85, 2.62, 1.0), way: V(.1, 1, .1), back: V(0, 0, -1), curl: 6, thumb: -12 },
  block: { at: V(1.02, 3.42, .80), way: V(-.25, 1, .1), back: V(0, 0, -1), curl: 20 },
  slump: { at: V(1.15, 1.40, 1.9), way: V(-.2, -.02, 1), back: V(0, 1, 0), curl: 6 },
};
// With nothing to hold, the left arm hangs like the right.
const EMPTY: Reach = { ...REACHES.rest, at: V(-1.86, 1.62, .62), way: V(-.62, -.42, .66), back: V(-.3, .9, .2) };
// A stub without fingers lies forward, the way an arm rests on the edge of a desk, clear of what's on it.
const STUB_REST = V(1.42, 1.42, .98);
// The revolver turned round on themselves, out in front where it shows from every side of the table: where the hand is, and which way it points.
const TURNED = { hand: V(1.44, 1.61, 2.12), way: V(-.65, .12, -.75) }, BARE_TURNED = { hand: V(1.51, .55, 2.30), way: V(-.65, .12, -.75) };
// The revolver when it's only being held: in front of them with the barrel tipped up, at nobody.
const READY = { hand: V(1.62, 1.50, 1.30), way: V(-.10, .74, .66) }, BARE_READY = { hand: V(1.62, .55, 1.25), way: V(-.10, .74, .66) };
// With no arm to hold it out on, it's held out from here when it's at someone.
const BARE_AIM = V(1.42, .72, 1.25);

export class Sitter {
  /* Stands at their place at the table, facing you. */
  readonly group = new THREE.Group();
  private inner = new THREE.Group();
  private mark: THREE.Sprite;
  private limbs: Record<string, Limb> = {};
  private lean = new Spring(0, 70, 11);
  private tip = new Spring(0, 70, 10);
  private turn = new Spring(0, 40, 11);
  private hop = new Spring(0, 90, 8);
  private away = new Spring(0, 45, 11);
  private sink = new Spring(0, 40, 11);
  private squash = new Spring(0, 190, 11);
  private spinning = 0;
  private hands = { L: new Spring3(95, 15), R: new Spring3(95, 15) };
  private ways = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
  private emote: (Emote & { name: EmoteName; from: number }) | null = null;
  private talkUntil = 0;
  private blink = { at: 2, from: -1 };
  private nextIdle = 5;
  private gazeAt = new Spring3(60, 14);
  private seed = Math.random() * 60;
  /* Can't keep still: they never stop trembling, and every so often it gets the better of them. */
  shaky = false;
  private time = 0;
  private pointed = V(0, 0, 4);
  private think = 0;

  private model: Loaded;
  private name: string;
  constructor(model: Loaded, name = "") {
    this.model = model;
    this.name = name;
    const { root, bones, who } = model;
    this.inner.add(root);
    this.group.add(this.inner);
    if (who.arms) for (const side of ["L", "R"]) {
      const [upper, lower, end] = [bones[`arm${side}`], bones[`fore${side}`], bones[`hand${side}`]];
      this.limbs[side] = { upper, lower, end, a: lower.position.y, b: end.position.y };
    }
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTexture("!"), transparent: true, depthTest: false }));
    this.mark.renderOrder = 5;
    this.mark.visible = false;
    this.inner.add(this.mark);
  }
  static async of(character: Body, name: string) { return new Sitter(await loadCharacter(character), name); }

  act(name: EmoteName, extra: Partial<Emote> = {}) { this.start(name, { ...EMOTES[name], ...this.model.who.acts?.[name], ...extra }); }
  /* A whole emote, put on for the table, and at someone if it's meant for them. */
  perform(play: PlayName, at?: THREE.Vector3 | null) {
    if (this.emote?.name === "out") this.emote = null;
    if (at) this.point(at);
    const { as, look = EMOTES[as].look, mark, ms } = PERFORMED[play], { acts, arms } = this.model.who, own: Partial<Emote> | undefined = acts?.[as];
    if (!this.start(as, { look, play, ms, weight: 7, mark: own && "mark" in own ? own.mark : mark })) return;
    beatsOf(play, ms / 1000, arms).forEach(([beat, s]) => sound(beat, { who: this.name, at: performance.now() + s * 1000, loud: .8 }));
  }
  private start(name: EmoteName, next: Emote) {
    const now = this.emote;
    if (now && now.weight > next.weight && this.time < now.from + now.ms / 1000) return false;
    this.emote = { ...next, name, from: this.time };
    if (next.squash) this.squash.v += next.squash * 22;
    if (next.hop) this.hop.v += Math.sqrt(next.hop) * 8.4;
    if (this.model.who.floats && !next.play && (name === "cheer" || name === "winner" || name === "bigCast")) this.spinning = 1;
    this.nextIdle = this.time + (7 + Math.random() * 9) * (this.shaky ? .3 : 1);
    return true;
  }
  /* A finger in the side, from the left or the right. They feel it whatever else they're in the middle of, and it gets old. */
  poke(times: number, side: number) {
    if (this.gone) return;
    this.squash.v += 2.4;
    this.tip.v += side * 1.9;
    this.act(times > 5 ? "angry" : times > 2 ? "annoyed" : "poked");
  }
  say(ms: number) {
    if (this.gone) return;
    this.talkUntil = this.time + ms / 1000;
    // Nobody talks lying face down: whoever just lost sits up to say it.
    if (this.emote?.name === "out") this.emote = null;
  }
  private gone = false;
  /* That's it for them: down on the table, and they don't get up. */
  die() {
    if (this.gone) return;
    this.gone = true;
    this.emote = null;
    this.talkUntil = this.spinning = 0;
    const { arms } = this.model.who;
    this.start("out", { ...EMOTES.out, lean: arms ? .74 : .62, tip: arms ? .16 : .34, sink: arms ? .12 : .74, ms: 1e9, weight: 1e3, mark: undefined });
    // The colour goes out of them.
    for (const mesh of this.model.meshes) { const { uniforms } = (mesh.material as THREE.Material).userData ?? {}; if (!uniforms?.inkTop || uniforms.inkChalk.value) continue; for (const color of [(mesh.material as THREE.MeshLambertMaterial).color, uniforms.inkTop.value, uniforms.inkShade.value] as THREE.Color[]) { const grey = color.r * .3 + color.g * .5 + color.b * .2; color.lerp(new THREE.Color(grey, grey, grey * 1.05), .72).multiplyScalar(.72); } }
  }
  point(at: THREE.Vector3) { this.pointed.copy(at); }

  /* Where the hand that has the revolver goes, and which way it points. */
  gunSpot(aim: THREE.Vector3 | null, hand: THREE.Vector3, way: THREE.Vector3, self = false) {
    const { arms } = this.model.who, { R } = this.limbs, round = (v: THREE.Vector3) => v.applyAxisAngle(V(0, 1, 0), this.turn.x);
    if (aim && !self) {
      // Straight out from the shoulder, at them.
      if (arms) R.upper.getWorldPosition(hand); else this.inner.localToWorld(round(hand.copy(BARE_AIM)));
      way.copy(aim).sub(hand).normalize();
      if (arms) hand.addScaledVector(way, (R.a + R.b) * this.group.getWorldScale(V(0, 0, 0)).x * .97);
    } else {
      const spot = self ? (arms ? TURNED : BARE_TURNED) : arms ? READY : BARE_READY;
      hand.copy(spot.hand); way.copy(spot.way);
      if (!self) { round(hand); round(way); }
      this.inner.localToWorld(hand);
      way.transformDirection(this.inner.matrixWorld);
    }
    hand.y += Math.sin(this.time * 2.1 + this.seed) * .025;
  }
  /* In front of their chest, facing out. */
  faceSpot(out: THREE.Vector3) { return this.inner.localToWorld(out.set(0, this.model.who.arms ? 2.0 : 1.05, 1.62)); }
  /* Round the middle of them, whichever way they're leaning. */
  waist(on: THREE.Object3D, up: number) {
    const { body } = this.model.bones;
    this.inner.worldToLocal(body.getWorldPosition(on.position));
    on.position.set(0, this.model.who.tall * up, 0).sub(V(0, on.position.y, 0)).applyQuaternion(body.quaternion).add(this.inner.worldToLocal(body.getWorldPosition(V(0, 0, 0))));
    this.inner.localToWorld(on.position);
    on.quaternion.copy(this.inner.getWorldQuaternion(new THREE.Quaternion())).multiply(body.quaternion);
  }
  /* A spot beside them that goes round with them, in the world. */
  inside(spot: THREE.Vector3) { return this.inner.localToWorld(spot.applyAxisAngle(V(0, 1, 0), this.turn.x)); }
  /* Where something they wear or a camera can find the middle of them. */
  get anchor() { return this.model; }
  headSpot(out = new THREE.Vector3()) {
    return this.inner.localToWorld(out.set(0, this.model.who.tall + .1, 0));
  }
  /* Where the words come out, how far it is from there to either side of them, and where their cards are. */
  mouthSpot(out = new THREE.Vector3()) {
    return this.inner.localToWorld(out.set(0, this.model.who.tall * .62, 0));
  }
  get wide() { return this.model.who.wide * this.model.who.scale; }
  /* Where their hands are while they're putting on an emote, so nobody's words land on them. */
  armSpots() { return this.emote?.play && this.model.who.arms ? [this.hands.L, this.hands.R].map(({ at }) => this.inner.localToWorld(at.clone())) : []; }

  update(dt: number, cue: Cue) {
    this.time += dt;
    const t = this.time, { who } = this.model;
    let emote = this.emote;
    if (emote && t > emote.from + emote.ms / 1000) emote = this.emote = null;
    if (!emote && t > this.nextIdle && !cue.thinking && t > this.talkUntil) {
      // Left alone, they only glance about.
      this.act("peek");
      emote = this.emote;
    }
    const talking = t < this.talkUntil, beaten = emote?.name === "out";
    const thinking = cue.thinking && !talking && (!emote || emote.weight < 1);
    if (thinking) this.think += dt; else this.think = 0;

    // The body: breathing, swaying, and whatever the moment asks.
    const alive = this.gone ? 0 : beaten ? .15 : 1;
    const breath = Math.sin(t * 1.9 + this.seed) * .010 * alive;
    const since = emote ? t - emote.from : 0, going = emote ? Math.min(1, since * 4) * THREE.MathUtils.clamp((emote.ms / 1000 - since) * 2, 0, 1) : 0;
    // Talking gives everyone a bounce, and more of one to those with no hands to talk with.
    const pound = Math.abs(Math.sin(since * 9.5)) * (emote?.pound ?? 0) * going + (talking ? Math.abs(Math.sin(t * 5.6)) * (who.arms ? .035 : .075) : 0), sway = Math.sin(since * 4.4) * (emote?.sway ?? 0) * going;
    const away = this.away.to((emote?.away ?? 0) * (this.group.position.x > 1 ? 1 : -1), dt), sink = this.sink.to((emote?.sink ?? 0) + (beaten && who.floats ? .5 : 0), dt);
    const shake = emote?.shake ? Math.sin(t * 46) * emote.shake * Math.max(0, 1 - (t - emote.from) / .7) : 0;
    // With no arms to do it with, reaching for something is leaning right over the desk to it.
    this.over = THREE.MathUtils.damp(this.over, cue.reach && !who.arms ? 1 : 0, 7, dt);
    const fit = this.shaky ? alive * (.55 + .45 * Math.sin(t * .9 + this.seed)) ** 2 : 0, tremble = this.shaky ? alive * .012 + fit * .026 : 0;
    const beat = talking ? Math.sin(t * 8.4) * .5 + Math.sin(t * 13.1) * .5 : 0;
    const lean = this.lean.to((emote?.lean ?? 0) + (cue.reach ? .34 : cue.left ? .16 : 0) + (cue.aim ? .10 : 0) + (thinking ? .07 : 0) + noise(t * .7, this.seed) * .018 * alive + beat * .022, dt);
    const tip = this.tip.to((emote?.tip ?? 0) + (thinking ? .035 : 0) + noise(t * .55, this.seed + 4) * .022 * alive + (talking ? Math.sin(t * 3.1) * .028 : 0), dt) + sway;
    this.gazeAt.to(cue.gaze, dt);
    const look = this.group.worldToLocal(this.gazeAt.at.clone()).sub(V(0, who.tall * .6 - who.seat, 0)).normalize();
    // Someone dead stays the way they were facing.
    const turn = this.turn.to(this.gone ? this.turn.x : THREE.MathUtils.clamp(Math.atan2(look.x, look.z) * .72, -.95, .95), dt);
    const hop = Math.max(-.05, this.hop.to(0, dt)) + (who.floats ? .16 + Math.sin(t * 1.5 + this.seed) * .075 * alive : 0);
    const squash = THREE.MathUtils.clamp(this.squash.to(0, dt) + breath, -.24, .34);
    if (this.spinning > 0) this.spinning = Math.max(0, this.spinning - dt / .85);
    const whirl = this.spinning > 0 ? (1 - Math.cos(Math.PI * (1 - this.spinning))) * Math.PI : 0;
    // A performance goes on top of all that, with an easy start and finish.
    const whole = emote ? emote.ms / 1000 : 0, on = emote?.play ? Math.min(1, since / .16) * THREE.MathUtils.clamp((whole - since) / .24, 0, 1) : 0;
    const act: Act = emote?.play ? PLAYS[emote.play](since, whole, who.arms, this.inner.worldToLocal(this.pointed.clone()).sub(V(0, 1.95, .5)).normalize()) : {}, part = (of: number | undefined) => (of ?? 0) * on;
    const flat = squash + part(act.squash), big = 1 + part(act.grow);
    this.inner.position.set(shake + Math.sin(t * 61) * tremble + part(act.x), -who.seat + hop + pound - sink + part(act.y) - this.over * .1, part(act.z) + this.over * 1.9);
    this.inner.scale.set((1 + flat * .55) * big, (1 - flat - pound * .5) * big, (1 + flat * .55) * big);
    // Going all the way round doesn't unwind at the end.
    this.model.bones.body.quaternion.setFromEuler(new THREE.Euler(lean + part(act.lean), turn * (act.lean ? 1 - on * .6 : 1) + away + whirl + part(act.turn) + (act.spin ?? 0), -tip - part(act.tip) + Math.sin(t * 53 + 1) * tremble * .55, "YXZ"));
    if (this.model.bones.hat) curl(this.model, "hat", -hop * 34 - this.hop.v * 3.2, 0, this.tip.v * 7);
    this.group.updateWorldMatrix(true, true);

    this.expression(cue, emote, talking, thinking, look, dt);
    if (who.arms) this.arms(dt, cue, emote, talking, thinking, beat, on > .05 ? act : {});
    this.drawMark(emote?.mark, emote?.from ?? 0);
  }

  private expression(cue: Cue, emote: Emote | null, talking: boolean, thinking: boolean, look: THREE.Vector3, _dt: number) {
    const t = this.time;
    if (t > this.blink.at) { this.blink.from = t; this.blink.at = t + 1.6 + Math.random() * 4.2; }
    const since = (t - this.blink.from) / .19;
    const lids = since < 1 ? Math.sin(since * Math.PI) : 0;
    const jaw = talking ? Math.max(0, Math.sin(t * 17) * .5 + Math.sin(t * 11.3 + 1) * .38 + .22) : 0;
    const feeling = emote?.look ?? (thinking ? THINKING[Math.floor(this.think / 3.4 + this.seed) % THINKING.length] : cue.mood);
    const down = thinking || this.emote?.name === "out" ? .5 : 0;
    this.model.face.draw(feeling, feeling.eyes === "wide" ? 0 : lids, jaw, look.x * 1.5, -look.y * 1.2 + down);
  }

  private arms(dt: number, cue: Cue, emote: Emote | null, talking: boolean, thinking: boolean, beat: number, act: Act) {
    const { group, inner } = this, scale = group.getWorldScale(V(0, 0, 0)).x;
    const t = this.time;
    this.quick("L", !!act.L); this.quick("R", !!act.R);
    if (cue.left) this.place("L", { at: inner.worldToLocal(cue.left.clone()).add(V(0, .06, -.1)), way: V(0, -.35, 1), back: V(0, 1, .3), curl: 72, thumb: 40 }, V(-1, .1, 0), dt, scale, 0);
    else this.place("L", act.L ?? EMPTY, V(-1, act.L && act.L.at.y > 1.9 ? -.2 : -.55, .15), dt, scale, 0, (at) => { if (!act.L && !this.gone) at.y += Math.sin(t * 1.9 + this.seed) * .012 + (emote?.hand === "cheer" ? .5 : 0); });
    const kind: Hand = emote?.hand && emote.hand !== "show" ? emote.hand : talking ? "gesture" : thinking && this.model.who.face.mouth ? "chin" : emote?.hand === "show" ? "gesture" : "rest";
    // Their hand's on its handle, wherever it is.
    if (cue.grip) {
      this.quick("R", true);
      return this.place("R", { at: inner.worldToLocal(cue.grip.clone()), way: V(0, .1, 1), back: V(0, 1, .1), curl: 80, index: 20, thumb: 40 }, V(1, -.6, 0), dt, scale, 0);
    }
    if (cue.reach) return this.place("R", { at: inner.worldToLocal(cue.reach.clone()).add(V(0, .12, -.2)), way: V(0, -.3, 1), back: V(0, 1, .3), curl: 14 }, V(1, .1, 0), dt, scale, 0, undefined, 2.8);
    if (act.R) return this.place("R", act.R, V(1, act.R.at.y > 1.9 ? -.2 : -.55, .1), dt, scale, 0);
    if (kind === "point") {
      const from = V(1.22, 1.95, .5), way = inner.worldToLocal(this.pointed.clone()).sub(from).normalize();
      const at = from.clone().addScaledVector(way, 1.45 + Math.sin(t * 9) * .06);
      this.place("R", { at, way, back: V(0, 1, .1), curl: 88, index: 2, thumb: 40 }, V(1, -.4, 0), dt, scale, 0);
      return;
    }
    const pose = REACHES[kind];
    this.place("R", pose, V(1, kind === "cheer" || kind === "wave" || kind === "block" ? .1 : -.6, .1), dt, scale, kind === "gesture" ? beat * 14 : 0, (at, way) => {
      if (kind === "gesture") { at.y += beat * .16 + Math.sin(t * 2.4) * .10; at.x += Math.sin(t * 3.3) * .12; }
      if (kind === "wave") way.x += Math.sin(t * 11) * .55;
      if (kind === "cheer") at.y += Math.abs(Math.sin(t * 8)) * .16;
      if (kind === "fist") at.y += Math.sin(t * 24) * .03;
      if (kind === "chin") at.y += Math.sin(t * 2.2) * .02;
      if (kind === "rest") at.y += Math.max(0, Math.sin(t * .8 + this.seed) - .8) * .3;
    });
    // Drumming fingers, now and then.
    if (kind === "rest" && Math.sin(t * .37 + this.seed) > .55) for (let i = 0; i < 3; i++) curl(this.model, `f${i}aR`, -12 - Math.max(0, Math.sin(t * 9 - i * .9)) * 26);
  }
  /* Hands move faster while they're performing than while they're resting. */
  private quick(side: "L" | "R", on: boolean) { const hand = this.hands[side]; hand.stiff = on ? 520 : 95; hand.drag = on ? 38 : 15; }
  private place(side: "L" | "R", pose: Reach, hint: THREE.Vector3, dt: number, scale: number, extra: number, alter?: (at: THREE.Vector3, way: THREE.Vector3) => void, most?: number) {
    const at = pose.at.clone(), way = pose.way.clone(), stub = !this.model.bones[`f0a${side}`];
    if (stub && (pose === REACHES.rest || pose === EMPTY)) at.copy(STUB_REST).setX(side === "R" ? STUB_REST.x : -STUB_REST.x);
    alter?.(at, way);
    const { inner } = this, limb = this.limbs[side], turned = inner.getWorldQuaternion(new THREE.Quaternion());
    const hand = this.hands[side].to(at, dt);
    const wrist = inner.localToWorld(hand.clone());
    reach(limb, wrist, hint.applyQuaternion(turned), V(0, 1, .3), scale, most);
    // Without a hand to turn, the end of the arm just carries on.
    if (stub) { limb.end.quaternion.copy(this.model.rest.get(`hand${side}`)!); return; }
    // The hand turns to its pose a little behind the arm, which reads as weight.
    const goal = facing(way.applyQuaternion(turned), pose.back.clone().applyQuaternion(turned));
    this.ways[side].slerp(goal, 1 - Math.exp(-13 * dt));
    turnTo(limb.end, this.ways[side]);
    for (let i = 0; i < 3; i++) {
      const bend = i === (side === "R" ? 0 : 0) && pose.index !== undefined ? pose.index : pose.curl;
      curl(this.model, `f${i}a${side}`, -bend - extra * .3); curl(this.model, `f${i}b${side}`, -bend * 1.05 - extra * .3);
    }
    curl(this.model, `ta${side}`, -(pose.thumb ?? pose.curl * .5) * .7); curl(this.model, `tb${side}`, -(pose.thumb ?? pose.curl * .5));
  }

  private showed: { mark: Mark | undefined; from: number } = { mark: undefined, from: 0 };
  private drawMark(mark: Mark | undefined, from: number) {
    if (mark !== this.showed.mark || (mark && mark !== "..." && from !== this.showed.from)) {
      this.showed = { mark, from };
      if (mark) { this.mark.material.map = markTexture(mark); this.mark.material.needsUpdate = true; }
      this.markFrom = this.time;
    }
    const age = this.time - this.markFrom;
    this.mark.visible = !!mark && age < (mark === "..." ? 1e9 : 2.2);
    if (!this.mark.visible) return;
    // It pops up too big, settles, and drifts.
    const pop = age < .28 ? 1.35 * Math.sin(age / .28 * Math.PI * .62) : 1 + Math.sin(this.time * 5) * .03;
    const { who } = this.model;
    // Off to the side, clear of their name.
    this.mark.position.set(1.62, who.tall - .5 + Math.min(1, age) * .1, .7);
    this.mark.scale.setScalar(Math.max(.01, pop) * .92);
    this.mark.material.opacity = Math.min(1, Math.max(0, (mark === "..." ? 1e9 : 2.2) - age) * 4);
    if (mark === "...") this.mark.material.opacity = .55 + Math.sin(this.time * 3) * .35;
  }
  private markFrom = 0;
  private over = 0;
}
