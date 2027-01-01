import * as THREE from "three";
import { play } from "../sound";
import { MIDDLE, pose, UP, V, wait, type Hooks, type Seat, type Stage } from "../stage";
import type { Happening } from "../types";
import { Burst } from "../world/burst";
import type { Look } from "../world/face";
import { Revolver } from "../world/props";

/* The revolver: where it is, who it's pointed at, and what happens when somebody pulls the trigger. */
const CAUGHT: Look = { eyes: "wide", mouth: "small", brow: "worried" }, DONE: Look = { eyes: "shut", mouth: "wavy", brow: "worried" };
const SIZE = 1.3;
export class Gun {
  readonly model = new Revolver();
  aim: string | null = null;
  pulls = 0;
  sinking = false;
  private cocked = false;
  private sunk = 0;
  private burst = new Burst();
  private stage: Stage;
  /* Who's got it, and what to do when that changes. */
  private by: () => string | null;
  private hold: (who: string | null) => void;
  readonly home: THREE.Vector3;
  constructor(stage: Stage, by: Gun["by"], hold: Gun["hold"], home = MIDDLE) {
    this.stage = stage; this.by = by; this.hold = hold; this.home = home.clone();
    this.model.position.copy(home);
    this.model.quaternion.copy(pose(V(.94, 0, -.34), V(.34, 0, .94)));
    this.model.scale.setScalar(SIZE);
    stage.scene.add(this.burst);
  }
  clear() { this.stage.scene.remove(this.burst); }
  grip() { return this.model.localToWorld(this.model.handle.clone()); }
  cue(seat: Seat) {
    const { stage, aim } = this, { name } = seat.person, holder = this.by();
    if (holder === name && aim === name) return { mood: DONE, gaze: this.model.position, aim: stage.eyesOf(name), self: true };
    if (holder === name && aim) return { gaze: stage.eyesOf(aim), aim: stage.eyesOf(aim) };
    return aim === name ? { mood: CAUGHT, ...(holder && holder !== name ? { gaze: this.model.position } : {}) } : {};
  }
  aims(one: Happening, hooks: Hooks) {
    const { stage } = this, seat = stage.seats.get(one.who!)!, at = stage.seats.get(one.at!)!;
    hooks.said();
    if (at !== seat) stage.lookAt(seat, one.at!, 4);
    this.aim = one.at!;
    play("aim", { who: one.who });
    if (at === seat) { for (const other of stage.seats.values()) if (other !== seat && !other.dead && other.person.name !== stage.me) { stage.lookAt(other, one.who!, 4); other.sitter.act("shocked", { mark: "!" }); } }
    else if (one.at !== stage.me) at.sitter.act("shocked", { mark: "!" });
    return wait(800);
  }
  async fire({ who, at, live }: { who: string; at: string; live: boolean }, hooks: Hooks) {
    const { stage } = this;
    const target = stage.seats.get(at)!;
    this.hold(who); this.aim = at;
    if (who !== stage.me && who !== at) stage.lookAt(stage.seats.get(who)!, at, 4);
    await wait(250);
    this.cocked = true;
    play("cock", { who });
    await wait(650);
    this.cocked = false;
    this.pulls++;
    if (live) {
      play("shot", { who });
      this.burst.at(this.model.localToWorld(this.model.muzzle.clone()));
      stage.kick = 1;
      stage.room.shove(.26);
      play("hit", { who: at });
      target.hurt = true;
      if (at === stage.me) stage.falling = true;
      target.sitter.act("bigHit", { ms: 20_000, weight: 20, mark: undefined });
      hooks.hurt(at, "shot");
      for (const seat of stage.seats.values()) if (seat.person.name !== at && seat.person.name !== who && seat.person.name !== stage.me && !seat.dead) seat.sitter.act("shocked", { mark: undefined });
    } else {
      play("click", { who });
      if (at !== stage.me) { if (at !== who) target.sitter.act("shocked"); }
      else stage.kick = .25;
    }
    hooks.said();
    await wait(1100);
    this.hold(null); this.aim = null;
    await wait(420);
    play("drop");
    await wait(500);
  }
  update(dt: number) {
    const { stage, model: gun } = this, by = this.by(), at = this.home.clone(), way = V(.94, 0, -.34);
    let up = V(.34, 0, .94), fast = 9;
    if (by && by === stage.me) {
      at.copy(stage.camera.localToWorld(V(1.5, -1.25, -4.4)));
      // Your own head: it's turned round and looking at you.
      if (this.aim === by) at.copy(stage.camera.localToWorld(V(.62, -.42, -3.1)));
      way.copy(this.aim === by ? stage.camera.localToWorld(V(.1, -.05, 0)).sub(at).normalize() : this.aim ? stage.eyesOf(this.aim).sub(at).normalize() : stage.camera.localToWorld(V(1.0, 1.1, -6.4)).sub(at).normalize());
      up = UP.clone(); fast = 13;
    } else if (by) { stage.seats.get(by)!.sitter.gunSpot(this.aim ? stage.eyesOf(this.aim) : null, at, way, this.aim === by); up = UP.clone(); fast = 13; at.sub(gun.handle.clone().multiplyScalar(SIZE).applyQuaternion(pose(way, up))); }
    this.sunk = THREE.MathUtils.damp(this.sunk, this.sinking ? 1 : 0, 6, dt);
    at.y -= this.sunk * 1.1;
    if (stage.kick > .5 && by) at.addScaledVector(way, -.25 * stage.kick);
    gun.position.lerp(at, 1 - Math.exp(-fast * dt));
    gun.quaternion.slerp(pose(way, up), 1 - Math.exp(-fast * dt));
    gun.scale.setScalar(THREE.MathUtils.damp(gun.scale.x, SIZE * (stage.clock.yours && stage.hover?.kind === "middle" && !by ? 1.08 : 1), 14, dt));
    gun.update(this.pulls, this.cocked, dt);
    this.burst.update(dt, stage.camera);
  }
}
