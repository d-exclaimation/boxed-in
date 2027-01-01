import * as THREE from "three";
import { play } from "../sound";
import { UP, V, wait, type Hooks, type Seat } from "../stage";
import type { Happening, View } from "../types";
import { makeSealed } from "../world/props";
import { TABLE } from "../world/room";
import { Flood } from "./flood";

/* The sealed note beside everyone's other one, which gets ripped open and read. */
type Shown = { ripped?: string[]; opened?: string[]; paging?: string[] };
const NOTE = 1.4;
export abstract class Sealed extends Flood {
  /* `loose` is one that's still on its way down. */
  protected sealed = new Map<string, ReturnType<typeof makeSealed> & { reading: boolean; loose?: boolean }>();
  protected held: Shown = {};
  /* How far along their side it is, and how far in from the edge. */
  protected readonly sealedAt: [number, number] = [.82, 1.7];
  protected lies = { size: V(1.3, .4, 1.4), at: (seat: Seat) => V(this.sealedAt[0], .02, TABLE - this.sealedAt[1]).applyMatrix4(seat.from) };
  readonly own = this.lies;
  clear() { super.clear(); this.sealed.forEach(({ root }) => this.stage.scene.remove(root)); }
  sit(seats: Seat[]) {
    for (const seat of seats) {
      const one = { ...makeSealed(), reading: false };
      one.root.position.copy(this.lies.at(seat));
      one.root.quaternion.setFromAxisAngle(UP, seat.round);
      one.root.scale.setScalar(NOTE);
      this.sealed.set(seat.person.name, one);
      this.stage.scene.add(one.root);
    }
  }
  sync(view: View) {
    super.sync(view);
    this.held = view.more as Shown;
    for (const [name, one] of this.sealed) { const ripped = !!this.held.ripped?.includes(name); one.shut.visible = !ripped; one.open.visible = ripped; }
  }
  /* A hand stays on it while it's being held. */
  rests(seat: Seat): THREE.Vector3 | null { return this.held.paging?.includes(seat.person.name) ? this.sealed.get(seat.person.name)!.root.position : null; }

  async show(one: Happening, hooks: Hooks) {
    const { stage } = this, seat = one.who ? stage.seats.get(one.who)! : undefined, sealed = one.who ? this.sealed.get(one.who) : undefined, mine = one.who === stage.me;
    switch (one.kind) {
      case "rip": {
        hooks.said();
        seat!.reach = sealed!.root.position; stage.lookAt(seat!, null, 3);
        await wait(450);
        play("rip", { who: one.who });
        for (let i = 0; i < 6; i++) { sealed!.root.rotateY(i % 2 ? .11 : -.11); await wait(60); }
        sealed!.shut.visible = false; sealed!.open.visible = true;
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 2.5);
        await wait(550);
        seat!.reach = null;
        return;
      }
      case "sealed": {
        hooks.said();
        play("paper", { who: one.who });
        seat!.reach = sealed!.root.position; stage.lookAt(seat!, null, 3);
        await wait(300);
        this.held = { ...this.held, paging: [...this.held.paging ?? [], one.who!], opened: [...this.held.opened ?? [], one.who!] };
        if (mine) return wait(400);
        sealed!.reading = true;
        await wait(1400);
        sealed!.reading = false;
        return;
      }
      case "sealed_down":
        hooks.said();
        this.held = { ...this.held, paging: this.held.paging?.filter((name) => name !== one.who) };
        await wait(260);
        play("paper", { who: one.who, loud: .7 });
        await wait(260);
        seat!.reach = null;
        return;
      default: return super.show(one, hooks);
    }
  }
  update(dt: number) {
    super.update(dt);
    for (const [name, { root, reading, loose }] of this.sealed) {
      const seat = this.stage.seats.get(name);
      if (!seat || loose) continue;
      const at = this.lies.at(seat), q = new THREE.Quaternion().setFromAxisAngle(UP, seat.round), k = 1 - Math.exp(-9 * dt), held = this.held.paging?.includes(name) && !seat.dead;
      if (reading) { seat.sitter.faceSpot(at); q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 1.3)); }
      else if (held) { at.addScaledVector(seat.out, .75).setY(.62); q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), .62)); }
      // Open and not read yet, it's lying on its face like the other one was.
      else if (this.held.ripped?.includes(name) && !this.held.opened?.includes(name)) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI));
      root.position.lerp(at, k);
      root.quaternion.slerp(q, k);
    }
  }
}
