import * as THREE from "three";
import { play } from "../sound";
import { SIDES, V, wait, type Hooks, type Seat, type Setup, type Stage } from "../stage";
import type { Happening, View } from "../types";
import type { Look } from "../world/face";
import { Lever } from "../world/props";
import { TABLE } from "../world/room";
import { Flood } from "./flood";

/* How the levers scenario looks: a lever on every side, and nothing in the middle. */
const SIZE = 1.35, LEFT = -1.42, HOLDING: Look = { eyes: "narrow", mouth: "none", brow: "worried" };
export const levers = (stage: Stage): Setup => new LeversSetup(stage);
class LeversSetup extends Flood {
  readonly middle = new THREE.Group();
  readonly bare = true;
  readonly noteX = .62;
  private all = SIDES.map((out) => {
    const lever = new Lever(), round = Math.atan2(out.x, out.z);
    lever.position.copy(V(LEFT, 0, TABLE - 1.75).applyAxisAngle(V(0, 1, 0), round));
    lever.rotation.y = round;
    lever.scale.setScalar(SIZE);
    return lever;
  });
  private of = new Map<string, Lever>();
  constructor(stage: Stage) { super(stage); stage.scene.add(...this.all); }
  clear() { super.clear(); this.stage.scene.remove(...this.all); }
  grip() { return this.middle.position; }
  sit(seats: Seat[]) { seats.forEach((seat, i) => this.of.set(seat.person.name, this.all[i])); }
  readonly own = { size: V(1.3, 1.9, 2.2), at: (seat: Seat) => V(LEFT, .5, TABLE - 1.75).applyMatrix4(seat.from) };
  sync(view: View) { super.sync(view); const { down } = view.more as { down?: string[] }; for (const [name, lever] of this.of) lever.down = !!down?.includes(name); }
  /* A hand stays on it for as long as it's down. */
  holds(seat: Seat) { const lever = this.of.get(seat.person.name); return !seat.dead && (lever?.down || this.going === seat.person.name) ? lever!.knob() : null; }
  private going: string | null = null;
  cue(seat: Seat) { return this.of.get(seat.person.name)?.down ? { mood: HOLDING } : {}; }

  async show(one: Happening, hooks: Hooks) {
    const { stage } = this, seat = one.who ? stage.seats.get(one.who) : undefined, lever = one.who ? this.of.get(one.who)! : undefined;
    switch (one.kind) {
      case "pull":
        hooks.said();
        this.going = one.who!;
        stage.lookAt(seat!, null, 2);
        play("reach", { who: one.who });
        await wait(520);
        lever!.down = true;
        play("lever", { who: one.who });
        this.going = null;
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 3);
        return wait(850);
      case "release":
        hooks.said();
        lever!.down = false;
        play("lever", { who: one.who, loud: .7, rate: 1.18 });
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 3);
        return wait(1000);
      case "slump":
        hooks.said();
        await wait(250);
        lever!.down = true;
        play("lever", { who: one.who });
        for (const other of this.others(seat)) { stage.lookAt(other, one.who!, 3); other.sitter.act("shocked", { mark: "!" }); }
        return wait(1200);
      // Three of them are down. It's the fourth one's.
      case "freed":
        play("right");
        await wait(350);
        hooks.said();
        stage.free(one.for as string);
        for (const other of this.others()) { if (other.person.name !== one.for) stage.lookAt(other, one.for as string, 3); }
        return wait(1900);
      default: return super.show(one, hooks);
    }
  }
  update(dt: number) { super.update(dt); this.all.forEach((lever) => lever.update(dt)); }
}
