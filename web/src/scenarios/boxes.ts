import * as THREE from "three";
import { play } from "../sound";
import { UP, V, wait, type Hooks, type Seat, type Setup, type Stage } from "../stage";
import type { Happening, View } from "../types";
import { Box, Match, type What } from "../world/props";
import { TABLE } from "../world/room";
import { Sealed } from "./sealed";

/* How the boxes scenario looks: twelve of them in the middle, and a match beside everyone's two notes. */
type Shown = { lifted?: { box: number; has: What; owner?: string }[]; looked?: Record<string, number> };
const APART = 1.44, THING = 1.4, NEAR = 1.4, CRACK = .17, QUARTER = Math.PI / 2;
/* Four by four without the corners, so it's the same from every side. */
const CELLS = Array.from({ length: 16 }, (_, i) => ({ col: i % 4, row: Math.floor(i / 4) })).filter(({ col, row }) => !([0, 3].includes(col) && [0, 3].includes(row)));
export const boxes = (stage: Stage): Setup => new BoxesSetup(stage);
class BoxesSetup extends Sealed {
  readonly middle = new THREE.Group();
  readonly bare = true;
  readonly noteX = -1.05;
  readonly noteZ = NEAR;
  protected readonly sealedAt: [number, number] = [.40, NEAR];
  private all = CELLS.map(({ col, row }, i) => { const box = new Box(i + 1); box.position.set((col - 1.5) * APART, 0, (row - 1.5) * APART); return box; });
  private matches = new Map<string, { match: Match; seat: Seat; at: THREE.Vector3 | null; used: boolean }>();
  /* The ones somebody's got a hand on, and how far that's pulled them. */
  private pulled = new Map<number, THREE.Vector3>();
  /* Which box someone's got their eyes on. */
  private eyeing = new Map<string, number>();
  /* Where the lids have come down, so no two end up in the same gap. */
  private flaps = new Set<string>();
  constructor(stage: Stage) { super(stage); this.middle.add(...this.all); }
  readonly parts = { size: V(1.1, .7, 1.1), at: this.all.map((box) => box.position.clone().setY(.3)) };
  clear() { super.clear(); this.matches.forEach(({ match }) => this.stage.scene.remove(match)); }
  grip() { return this.middle.position; }
  /* On the near side of the lid, so its number still shows. */
  touch(seat: Seat, box = 1) { return this.all[box - 1].position.clone().setY(.56).addScaledVector(seat.out, .34); }
  private rest(seat: Seat) { return V(1.42, .07, TABLE - NEAR).applyMatrix4(seat.from); }
  sit(seats: Seat[]) {
    super.sit(seats);
    for (const seat of seats) {
      const match = new Match();
      match.scale.setScalar(THING);
      match.position.copy(this.rest(seat));
      match.quaternion.setFromAxisAngle(UP, seat.round);
      this.matches.set(seat.person.name, { match, seat, at: null, used: false });
      this.stage.scene.add(match);
    }
  }
  sync(view: View) {
    super.sync(view);
    const { lifted = [], looked = {} } = view.more as Shown;
    this.pulled.clear();
    for (const [name, box] of Object.entries(view.over)) { const seat = this.stage.seats.get(name); if (seat) this.pulled.set(box, (this.pulled.get(box) ?? V(0, .10, 0)).addScaledVector(seat.out, .24)); }
    for (const { box, has, owner } of lifted) { const one = this.all[box - 1]; if (one.want === 1) continue; one.holds(has, owner); this.aside(box, 0); one.want = 1; one.settle(); }
    for (const [name, one] of this.matches) if (looked[name] && !one.at) { one.used = true; one.match.visible = false; }
  }
  cue(seat: Seat) { const box = this.eyeing.get(seat.person.name); return box ? { gaze: this.all[box - 1].position.clone().setY(.35) } : {}; }
  /* The lid goes over the far side from whoever's opening it, unless there's another one lying there. */
  private aside(box: number, round: number) {
    const { col, row } = CELLS[box - 1];
    for (const extra of [0, 1, -1, 2]) {
      const way = round + extra * QUARTER, x = Math.round(-Math.sin(way)), z = Math.round(-Math.cos(way)), gap = `${col * 2 + x},${row * 2 + z}`;
      if (this.flaps.has(gap)) continue;
      this.flaps.add(gap);
      return this.all[box - 1].opensFor(way);
    }
  }

  async show(one: Happening, hooks: Hooks) {
    const { stage } = this, seat = one.who ? stage.seats.get(one.who) : undefined, number = one.box as number;
    switch (one.kind) {
      case "look_in": {
        const box = this.all[number - 1], mine = this.matches.get(one.who!)!, near = box.position.clone().addScaledVector(seat!.out, .74);
        hooks.said();
        this.eyeing.set(one.who!, number);
        seat!.reach = mine.match.position;
        await wait(420);
        // It's struck on the way over.
        mine.at = near.clone().setY(.95);
        play("match", { who: one.who });
        await wait(260);
        mine.match.lit = true;
        for (const other of this.others(seat)) this.eyeing.set(other.person.name, number);
        await wait(520);
        box.opensFor(seat!.round);
        play("lid", { who: one.who, loud: .6 });
        box.want = CRACK;
        await wait(500);
        mine.at.setY(.80);
        await wait(1500);
        box.want = 0;
        play("tap", { who: one.who });
        mine.match.lit = false;
        await wait(380);
        mine.used = true; mine.match.visible = false; mine.at = null;
        seat!.reach = null;
        this.eyeing.clear();
        // They all look at whoever knows now.
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 3);
        return wait(300);
      }
      case "open": {
        const box = this.all[number - 1], has = one.has as What;
        for (const each of this.others()) this.eyeing.set(each.person.name, number);
        seat!.reach = this.touch(seat!, number);
        await wait(500);
        this.aside(number, seat!.round);
        box.holds(has, one.owner as string | undefined);
        box.want = 1;
        play("lid", { who: one.who });
        await wait(330);
        hooks.said();
        if (has === "key") play("right"); else if (has === "water") play("lever", { loud: .7, rate: 1.3 }); else if (has === "wired") play("click");
        await wait(500);
        seat!.reach = null;
        await wait(has === "empty" ? 700 : 850);
        this.eyeing.clear();
        return;
      }
      default: return super.show(one, hooks);
    }
  }
  update(dt: number) {
    super.update(dt);
    const { stage } = this, me = stage.me ? stage.seats.get(stage.me) : undefined, k = 1 - Math.exp(-10 * dt);
    const { hover } = stage;
    // The one you're over comes up a little, and one with a hand on it is off its spot, towards whoever that is.
    this.all.forEach((box, i) => {
      const to = this.parts.at[i].clone().setY(hover?.kind === "box" && hover.box === i + 1 && !this.eyeing.size ? .14 : 0), pull = this.pulled.get(i + 1);
      if (me) box.readFrom(me.round);
      box.position.lerp(pull ? to.add(pull) : to, 1 - Math.exp(-16 * dt));
      box.update(dt);
    });
    for (const { match, seat, at } of this.matches.values()) {
      match.position.lerp(at ?? this.rest(seat), k);
      // Lit, it's held up with its head over the box.
      const q = new THREE.Quaternion().setFromAxisAngle(UP, seat.round);
      if (at) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), .35));
      match.quaternion.slerp(q, k);
      match.update(stage.time, dt);
    }
  }
  /* What it looks like in there by the light of a match, for whoever's just looked. */
  picture(has: What, whose?: string) {
    const box = new Box(0);
    box.holds(has, whose, 1.15); box.bare(); box.want = .82; box.settle();
    const x = has === "key" ? .16 : 0;
    return this.stage.still(box, V(x, 2.75 + x, 1.7 + x), V(x, .36 + x / 2, 0));
  }
}
