import * as THREE from "three";
import { play } from "../sound";
import { MIDDLE, UP, V, wait, type Hooks, type Seat, type Setup, type Stage } from "../stage";
import type { Happening, View } from "../types";
import type { Look } from "../world/face";
import { Laptop } from "../world/laptop";
import { TABLE } from "../world/room";
import { Flood } from "./flood";

/* How the terminal looks: an old laptop in the middle. Whoever's got it has it in front of them, with its screen to them. */
const SIZE = 1.14, HELD = 1.3, AWAY = 4.35, LOW = -1.0;
const LOOKS: Look = { eyes: "narrow", mouth: "none", brow: "worried" };
export const terminal = (stage: Stage): Setup => new TerminalSetup(stage);
class TerminalSetup extends Flood {
  readonly middle = new Laptop();
  readonly wide = V(2.7, 1.9, 2.2);
  private lines: string[] | null = null;
  private lit = 0;
  private off = false;
  private dark = 0;
  private from = MIDDLE.clone().setY(0);
  constructor(stage: Stage) {
    super(stage);
    this.middle.position.copy(this.from); this.middle.scale.setScalar(SIZE); this.middle.rotation.y = -.42;
  }
  clear() { super.clear(); this.stage.room.dim = 0; }
  /* Yours is on the edge of its lid, since that's as much of it as you can see. */
  grip() { return this.middle.localToWorld((this.stage.holder === this.stage.me ? this.middle.edge : this.middle.side).clone()); }
  touch(seat: Seat) { return seat.out.clone().multiplyScalar(.85).setY(.42); }
  /* What else you could do with it goes beside its screen. */
  carried(who: string) { return who === this.stage.holder && who === this.stage.me ? this.middle.localToWorld(this.middle.beside.clone()) : null; }
  cue(seat: Seat): ReturnType<Setup["cue"]> { return this.stage.holder === seat.person.name ? { mood: LOOKS, gaze: this.middle.position } : {}; }
  sync(view: View) {
    const more = view.more as { screen?: string[] | null; dark?: boolean };
    super.sync(view);
    this.lines = more.screen ?? null;
    this.lampOut(!!more.dark);
  }
  /* The screen in your own hands, for the page to put its lines on. */
  glass() {
    const { holder, me } = this.stage;
    return me && holder === me && this.lines ? { corners: this.middle.corners(), lines: this.lines, lit: this.lit } : null;
  }

  async show(one: Happening, hooks: Hooks) {
    const { stage } = this, seat = one.who ? stage.seats.get(one.who)! : undefined;
    switch (one.kind) {
      case "run": {
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 3);
        for (let i = 0; i < 7; i++) {
          seat!.reach = this.middle.localToWorld(this.middle.keys.clone().add(V((i * 5 % 7 - 3) * .11, 0, (i % 3 - 1) * .1)));
          play("key", { who: one.who, rate: .9 + i * 3 % 5 * .05 });
          await wait(110 + i * 7 % 4 * 26);
        }
        this.lit = one.line as number;
        play("tap", { who: one.who, loud: 1.4 });
        hooks.said();
        await wait(850);
        this.lit = 0; seat!.reach = null;
        stage.hold(null);
        await wait(420);
        play("drop");
        return wait(200);
      }
      case "dud": hooks.said(); return wait(1300);
      case "stuck":
        play("flicker", { loud: .5 });
        for (let i = 0; i < 6; i++) { this.off = !this.off; await wait(70 + i * 17); }
        this.off = false;
        hooks.said();
        return wait(1300);
      case "clears":
        play("dark", { loud: .5 });
        this.off = true;
        await wait(1100);
        play("right");
        this.off = false;
        hooks.said();
        for (const other of this.others()) stage.lookAt(other, null, 2.5);
        return wait(1700);
      case "dark": return this.goesDark(hooks);
      case "light": return this.comesBack(hooks);
      case "rise": return this.surges(one, hooks);
      default: return super.show(one, hooks);
    }
  }
  update(dt: number) {
    super.update(dt);
    const { stage, middle } = this, by = stage.holder, at = this.from.clone(), way = new THREE.Quaternion().setFromAxisAngle(UP, -.42), mine = !!by && by === stage.me;
    let size = SIZE;
    if (mine) {
      // Straight at you, whichever way you're looking.
      size = HELD;
      way.copy(stage.camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Laptop.LEAN));
      at.copy(stage.camera.localToWorld(V(0, LOW, -AWAY))).sub(Laptop.EYE.clone().multiplyScalar(size).applyQuaternion(way));
    } else if (by) {
      const { from, round } = stage.seats.get(by)!;
      at.copy(V(0, .05, TABLE - 1.95).applyMatrix4(from)); way.setFromAxisAngle(UP, round);
    }
    if (!by && stage.clock.yours && stage.hover?.kind === "middle") size *= 1.05;
    const fast = 1 - Math.exp(-(by ? 13 : 9) * dt);
    middle.position.lerp(at, fast); middle.quaternion.slerp(way, fast);
    middle.scale.setScalar(THREE.MathUtils.damp(middle.scale.x, size, 13, dt));
    this.dark = THREE.MathUtils.damp(this.dark, stage.room.dim, 7, dt);
    middle.dim(this.dark);
    middle.show(this.lines, this.lit, this.off);
  }
}
