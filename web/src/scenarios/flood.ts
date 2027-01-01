import * as THREE from "three";
import { level, loop, play } from "../sound";
import { V, wait, type Hooks, type Seat, type Setup, type Stage } from "../stage";
import type { Happening, View } from "../types";
import { Water } from "../world/water";

/* The water in the room, and what it does to people. It's the same whatever else is on the table. */
/* What each thing that goes on outside sounds like, in the order the server has them. */
const OUTSIDE = ["door", "steps", "drag", "bangs", "stops"] as const;
/* How long it comes down on them for when it isn't going to stop in time. */
const TAKEN = 6.4;
/* How dark it is once the lamp's out: enough to find your own hands. */
export const DARK = .9;
/* How high the water comes on its way to being a bit higher than it was. */
const SURGE = 83;

export abstract class Flood implements Setup {
  abstract readonly middle: THREE.Object3D;
  protected water = new Water();
  private full = 0;
  private began = false;
  protected stage: Stage;
  constructor(stage: Stage) {
    this.stage = stage;
    stage.scene.add(this.water);
    loop("water");
  }
  abstract grip(): THREE.Vector3;
  left() {}
  clear() { this.stage.scene.remove(this.water); level("water", 0); }
  get deep() { return this.water.y; }
  sync(view: View) {
    this.water.sit([...this.stage.seats.values()].map((one) => one.at));
    // Someone who comes in halfway finds it already there.
    this.rise((view.more as { water?: number }).water ?? 0, !this.began);
    this.began = true;
  }
  protected rise(full: number, now = false) { this.full = full; if (full < 100) this.water.fill(full, now); }
  cue(_: Seat): ReturnType<Setup["cue"]> { return {}; }
  /* Everyone still alive that you can see. */
  protected others(but?: Seat) { return [...this.stage.seats.values()].filter((one) => one !== but && !one.dead && one.person.name !== this.stage.me); }
  private onto(seat: Seat, seconds: number) {
    const { stage } = this, mine = seat.person.name === stage.me;
    this.water.pour(mine ? stage.camera.position.clone().addScaledVector(V(Math.sin(seat.round), 0, Math.cos(seat.round)), -2.4) : seat.at, seat.sitter.headSpot().y + .55, seconds, mine);
    seat.hurt = true;
    if (mine) stage.kick = .8; else seat.sitter.act("bigHit", { ms: seconds * 1000 - 400, weight: 19, mark: undefined });
  }

  async show(one: Happening, hooks: Hooks) {
    const { stage } = this, seat = one.who ? stage.seats.get(one.who) : undefined;
    hooks.said();
    switch (one.kind) {
      case "outside": {
        const sound = OUTSIDE[one.what as number];
        this.rise(one.water as number);
        play("flicker");
        stage.room.fail();
        stage.room.shove(.1);
        await wait(1300);
        // What's outside comes once it's nearly dark, and everyone still alive looks up.
        play(sound);
        hooks.said();
        for (const other of this.others()) other.sitter.act("shocked", { mark: "!" });
        return wait(4400);
      }
      case "pour": {
        play("pour", { who: one.who });
        hooks.hurt(one.who!);
        this.onto(seat!, 3.6);
        await wait(300);
        this.rise(one.water as number);
        for (const other of this.others(seat)) { stage.lookAt(other, one.who!, 4); other.sitter.act("shocked", { mark: undefined }); }
        await wait(3100);
        return this.after(one, seat!, 1300);
      }
      // All of them at once, and some of them might not come out of it.
      case "soak": {
        const all = (one.all as string[]).map((name) => stage.seats.get(name)!), dead = one.dead as string[];
        for (const each of all) { play("pour", { who: each.person.name, loud: .7 }); hooks.hurt(each.person.name); this.onto(each, 3.6); }
        await wait(300);
        this.rise(one.water as number);
        await wait(3400);
        for (const each of all) this.ends(each, dead.includes(each.person.name));
        return wait(1500);
      }
      case "shocks": {
        const all = (one.all as string[]).map((name) => stage.seats.get(name)!), dead = one.dead as string[], seconds = 2.1, isMe = (each: Seat) => each.person.name === stage.me;
        for (const each of all) { play("shock", { who: each.person.name, loud: .7 }); hooks.hurt(each.person.name, "zap"); each.hurt = true; if (!isMe(each)) each.sitter.act("bigHit", { ms: seconds * 1000 + 300, weight: 19, mark: undefined }); }
        stage.room.stutter(seconds);
        stage.room.shove(.2);
        this.water.shock(() => all.flatMap((each) => this.arcs(each, isMe(each))), seconds);
        const shaking = setInterval(() => { if (all.some(isMe)) stage.kick = Math.max(stage.kick, 1); }, 90);
        await wait(seconds * 1000);
        clearInterval(shaking);
        for (const each of all) this.ends(each, dead.includes(each.person.name));
        return wait(1500);
      }
      // All but one of them, and it doesn't stop.
      case "taken": {
        const all = (one.all as string[]).map((name) => stage.seats.get(name)!), free = stage.seats.get(one.for as string)!;
        play("drown", { loud: .8 });
        for (const each of all) { play("pour", { who: each.person.name, loud: .7 }); hooks.hurt(each.person.name); this.onto(each, TAKEN); }
        if (free.person.name !== stage.me) free.sitter.act("shocked", { ms: 3200, mark: undefined });
        await wait(2700);
        for (const each of all) play("pour", { who: each.person.name, loud: .6 });
        await wait(2300);
        for (const each of all) { this.ends(each, true); await wait(260); }
        return wait(2000);
      }
      // The second one's when it isn't going to stop in time.
      case "shock":
      case "jolt": {
        const mine = one.who === stage.me, { sitter } = seat!, seconds = one.kind === "jolt" ? 2.9 : 1.7;
        play("shock", { who: one.who });
        if (one.kind === "jolt") setTimeout(() => play("shock", { who: one.who }), 1300);
        stage.room.stutter(seconds);
        stage.room.shove(.12);
        hooks.hurt(one.who!, "zap");
        this.water.shock(() => this.arcs(seat!, mine), seconds);
        seat!.hurt = true;
        if (mine) stage.kick = 1.6; else sitter.act("bigHit", { ms: seconds * 1000 + 300, weight: 19, mark: undefined });
        for (const other of this.others(seat)) { stage.lookAt(other, one.who!, 3); other.sitter.act("shocked", { mark: "!" }); }
        const shaking = setInterval(() => { if (mine) stage.kick = Math.max(stage.kick, 1); }, 90);
        await wait(seconds * 1000);
        clearInterval(shaking);
        return this.after(one, seat!, 1300);
      }
      case "full": {
        play("drown");
        this.water.drown();
        for (const other of stage.seats.values()) if (!other.dead) { other.hurt = true; hooks.hurt(other.person.name); if (other.person.name !== stage.me) other.sitter.act("bigHit", { ms: 6000, weight: 19, mark: undefined }); }
        await wait(4200);
        if (stage.me && (one.all as string[]).includes(stage.me)) stage.falling = true;
        (one.all as string[]).forEach((name) => stage.dead(name));
        return wait(3000);
      }
    }
  }
  /* The lamp going out and coming back, and the water coming up all at once, wherever one of those comes from. */
  protected lampOut(out: boolean) { this.stage.room.dim = out ? DARK : 0; }
  protected startle(but?: Seat, at?: string) { for (const other of this.others(but)) { if (at) this.stage.lookAt(other, at, 3); other.sitter.act("shocked", { mark: "!" }); } }
  protected goesDark(hooks: Hooks) { hooks.said(); play("dark"); this.stage.room.shove(.12); this.lampOut(true); this.startle(); return wait(1900); }
  protected async comesBack(hooks: Hooks) { play("flicker", { loud: .8 }); this.stage.room.stutter(.8); this.lampOut(false); await wait(500); hooks.said(); return wait(900); }
  protected async surges(one: Happening, hooks: Hooks) {
    hooks.said();
    play("rise");
    this.stage.room.shove(.16);
    // It comes right up round the table first, and then it settles to where it's going to be.
    this.water.haste = 3.4;
    this.water.fill(Math.min(97, Math.max(one.water as number, SURGE)));
    await wait(500);
    this.startle();
    await wait(850);
    this.water.haste = 1.7;
    this.rise(one.water as number);
    await wait(1850);
    this.water.haste = .75;
  }
  /* They come out of it, or they don't. */
  protected async after(one: Happening, seat: Seat, ms: number) {
    this.ends(seat, one.how === "dead");
    await wait(ms);
  }
  protected ends(seat: Seat, dead: boolean) { const { name } = seat.person; if (!dead) { seat.hurt = false; return; } if (name === this.stage.me) this.stage.falling = true; this.stage.dead(name); }
  /* Where it comes down from. */
  protected source() { return this.stage.room.lamp.position; }
  /* From there into them, and up them out of the water. */
  protected arcs(seat: Seat, mine: boolean): [THREE.Vector3, THREE.Vector3][] {
    const { stage } = this, any = (n: number) => (Math.random() - .5) * n;
    if (mine) return Array.from({ length: 9 }, (_, i) => { const side = i % 2 ? 1 : -1; return [stage.camera.localToWorld(V(side * (3.4 + Math.random()), any(4), -5)), stage.camera.localToWorld(V(side * (.6 + Math.random() * 1.6), any(3.4), -4.6))]; });
    const head = seat.sitter.headSpot(), low = Math.max(this.water.y, -2.4), from = this.source();
    return [
      ...Array.from({ length: 2 }, (): [THREE.Vector3, THREE.Vector3] => [from.clone().add(V(any(.6), -.1, any(.6))), head.clone().add(V(any(.8), any(.5), any(.8)))]),
      ...Array.from({ length: 8 }, (_, i): [THREE.Vector3, THREE.Vector3] => { const a = i / 8 * Math.PI * 2 + any(.8), b = a + any(1.6), up = Math.random(); return [seat.at.clone().add(V(Math.cos(a) * 1.7, low + up * 2.2, Math.sin(a) * 1.7)), seat.at.clone().add(V(Math.cos(b) * 1.45, head.y * (.35 + up * .6), Math.sin(b) * 1.45))]; }),
    ];
  }
  update(dt: number) {
    this.water.update(dt, this.stage.camera);
    level("water", Math.min(1, this.full / 60));
  }
}
