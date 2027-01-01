import * as THREE from "three";
import { hush as quiet, play } from "../sound";
import { pose, UP, V, wait, type Hooks, type Seat, type Setup, type Stage } from "../stage";
import type { Happening, View } from "../types";
import { Burst } from "../world/burst";
import { CHARACTERS } from "../world/cast";
import type { Look } from "../world/face";
import { TABLE } from "../world/room";
import { Band, Book, Fire, Jewel, Moths, Rings, Wand } from "../world/spells";
import { Gun } from "./gun";
import { DARK } from "./flood";
import { Sealed } from "./sealed";

/* How the spellbook looks: the book and the wand in the middle, and a jewel each. Everything that comes out of the wand starts at the end of it. */
type Thing = "wand" | "book" | "revolver";
interface Shown { water: number; has: Partial<Record<Thing, string | null>>; leaf: number | null; jewels: Record<string, "down" | "held" | "broken">; hushed: string[]; dark: boolean; sent: string[]; aim: string | null; pulls: number }
export type Known = { name: string; says: string; page: number; kept: boolean };
export type Leaf = { page: number; name: string | null; says: string | null };

const spot = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const BOOK = 1.16, WAND = 1.22, JEWEL = 1.12, BOOK_AT = spot(-1.0, 0, -.35), WAND_AT = spot(1.14, .10, .25), WAND_WAY = spot(-.10, 0, -1).normalize(), GUN_AT = spot(.12, .33, 1.35);
const JEWEL_AT = [-1.55, 2.2] as const, HELD: Look = { eyes: "narrow", mouth: "none", brow: "worried" };
/* Where somebody's jewel hangs from while it's in their hand, with arms and without. */
const HANGS = spot(-1.5, 2.25, 1.35), BARE_HANGS = spot(-1.62, 1.35, 1.3);

export const spellbook = (stage: Stage): Setup => new SpellbookSetup(stage);
class SpellbookSetup extends Sealed {
  readonly middle = new THREE.Group();
  readonly fixed = true;
  readonly wide = V(3.9, .9, 3.0);
  readonly noteX = .12;
  readonly noteZ = 2.1;
  protected readonly sealedAt: [number, number] = [1.68, 2.15];
  readonly own = { size: V(1.2, .8, 1.5), at: (seat: Seat) => V(JEWEL_AT[0], .02, TABLE - JEWEL_AT[1]).applyMatrix4(seat.from) };
  readonly apart = { size: this.lies.size, at: this.lies.at, here: (seat: Seat) => this.now.sent.includes(seat.person.name) };
  private now: Shown = { water: 0, has: { wand: null, book: null }, leaf: null, jewels: {}, hushed: [], dark: false, sent: [], aim: null, pulls: 0 };
  private book = new Book();
  private wand = new Wand();
  private gun = new Gun(this.stage, () => this.now.has.revolver ?? null, (who) => { this.now.has.revolver = who; }, GUN_AT);
  private jewels = new Map<string, { jewel: Jewel; at: THREE.Vector3 }>();
  private bands = new Map<string, Band>();
  private fire = new Fire();
  private rings = new Rings();
  private moths = new Moths();
  private burst = new Burst();
  /* Where a hand is on the book, for as long as somebody's got it. */
  private edge = V(0, 0, 0);
  /* How far through a wave of the wand it is, and what it's pointed at. */
  private waving = 0;
  private points: THREE.Vector3 | null = null;
  /* What's pulling itself out of somebody's hand. */
  private tugs: Thing | null = null;
  private lurch = 0;
  private from: THREE.Vector3 | null = null;
  constructor(stage: Stage) {
    super(stage);
    this.book.position.copy(BOOK_AT); this.book.scale.setScalar(BOOK); this.book.rotation.y = .16;
    this.wand.position.copy(WAND_AT); this.wand.scale.setScalar(WAND); this.wand.quaternion.copy(pose(WAND_WAY, UP));
    this.gun.model.visible = false;
    this.middle.add(this.book, this.wand, this.gun.model);
    stage.scene.add(this.fire, this.rings, this.moths, this.burst);
  }
  clear() {
    super.clear();
    this.gun.clear();
    this.stage.room.dim = 0;
    this.stage.scene.remove(this.fire, this.rings, this.moths, this.burst, ...[...this.jewels.values()].map((one) => one.jewel), ...this.bands.values());
  }
  sit(seats: Seat[]) {
    super.sit(seats);
    for (const seat of seats) {
      const jewel = new Jewel(), at = this.own.at(seat), band = new Band();
      jewel.scale.setScalar(JEWEL); jewel.position.copy(at); jewel.quaternion.setFromAxisAngle(UP, seat.round);
      this.jewels.set(seat.person.name, { jewel, at }); this.bands.set(seat.person.name, band);
      this.stage.scene.add(jewel, band);
    }
  }
  sync(view: View) {
    super.sync(view);
    this.now = structuredClone(view.more) as Shown;
    this.gun.aim = this.now.aim; this.gun.pulls = this.now.pulls;
    this.stage.room.dim = this.now.dark ? DARK : 0;
    for (const [name, { jewel }] of this.jewels) if (this.now.jewels[name] === "broken" && !jewel.broken) jewel.shatter(true);
    for (const [name, one] of this.sealed) one.root.visible = this.now.sent.includes(name);
  }

  /* Who's got each thing, and where that is. */
  private taken(who: string): Thing | null { return (["wand", "book", "revolver"] as const).find((one) => this.now.has[one] === who) ?? null; }
  carried(who: string) {
    const what = this.taken(who);
    // What you can cast goes where the wand was, so it's never over anybody's face.
    if (what === "wand") return V(0, .3, .7).applyMatrix4(this.stage.seats.get(who)!.from);
    return !what ? null : what === "book" ? this.book.position.clone().add(V(0, 1.0, 0)) : this.gun.model.position.clone().add(V(0, .55, 0));
  }
  above(what: string) {
    if (what === "revolver") return this.gun.model.position.clone().setY(.1).add(V(0, 0, .55).applyAxisAngle(UP, this.stage.seats.get(this.stage.me ?? "")?.round ?? 0));
    return (what === "book" ? this.book : this.wand).position.clone().setY(what === "book" ? .75 : .55);
  }
  /* The book hides your own jewel while you're reading. */
  shifted() { return this.now.has.book === this.stage.me ? -1.15 : 0; }
  grip() { return this.middle.position; }
  grips(seat: Seat) { const what = this.taken(seat.person.name); return seat.dead ? null : what === "wand" ? this.wand.localToWorld(this.wand.handle.clone()) : what === "revolver" ? this.gun.grip() : null; }
  rests(seat: Seat) { return this.taken(seat.person.name) === "book" ? this.edge : super.rests(seat); }
  holds(seat: Seat) { const one = this.jewels.get(seat.person.name); return one && this.now.jewels[seat.person.name] === "held" && !seat.dead ? one.jewel.top() : null; }
  /* The same spot whichever thing they're after. */
  touch(seat: Seat) { return seat.out.clone().multiplyScalar(.75).setY(1.05); }
  cue(seat: Seat): ReturnType<Setup["cue"]> {
    const { name } = seat.person, gun = this.gun.cue(seat);
    if (gun.aim || gun.gaze || gun.mood) return gun;
    const what = this.taken(name);
    if (what === "wand" && this.points) return { mood: HELD, gaze: this.points, aim: this.points };
    return what === "book" ? { mood: HELD, gaze: this.book.position } : what ? { mood: HELD } : {};
  }
  protected source() { return this.from ?? super.source(); }
  private tip() { return this.wand.localToWorld(this.wand.tip.clone()); }
  private puff(size = 1, bright = 2.4) { this.burst.at(this.tip(), size, bright); }
  /* Somewhere in the middle of someone, whoever's looking. */
  private chest(seat: Seat) { return seat.person.name === this.stage.me ? this.stage.camera.localToWorld(V(0, -.9, -1.6)) : seat.sitter.mouthSpot().add(V(0, -.35, 0)); }
  private breaks(name: string) {
    const { jewel } = this.jewels.get(name)!;
    if (jewel.broken) return;
    this.rings.start(jewel.position, .2, 2.4, .5, .9);
    this.burst.at(jewel.position, 1.1, 2.6);
    // What's left of it ends up on the table, wherever it was held.
    jewel.shatter();
    this.now.jewels[name] = "broken";
    play("glass", { who: name });
  }

  async show(one: Happening, hooks: Hooks) {
    const { stage, now } = this, seat = one.who ? stage.seats.get(one.who) : undefined, mine = !!one.who && one.who === stage.me, what = one.what as Thing;
    switch (one.kind) {
      case "take":
        hooks.said();
        play(what === "book" ? "book" : what === "wand" ? "wood" : "grab", { who: one.who });
        now.has[what] = one.who!;
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 2.5);
        await wait(700);
        seat!.reach = stage.resting(seat!);
        return wait(300);
      case "back":
        hooks.said();
        now.has[what] = null; seat!.reach = null; if (what === "revolver") this.gun.aim = null; if (what === "book") now.leaf = null;
        await wait(480);
        play(what === "book" ? "book" : what === "wand" ? "wood" : "drop");
        return wait(500);
      // It's had enough of them.
      case "slips":
        hooks.said();
        this.tugs = what;
        play(what === "book" ? "riffle" : "reach", { who: one.who });
        for (const other of this.others()) stage.lookAt(other, one.who!, 2.5);
        await wait(620);
        this.tugs = null;
        now.has[what] = null; seat!.reach = null; if (what === "revolver") this.gun.aim = null; if (what === "book") now.leaf = null;
        await wait(380);
        play(what === "book" ? "book" : what === "wand" ? "wood" : "drop", { loud: 1.2 });
        return wait(450);
      case "hold":
        hooks.said();
        play("jewel", { who: one.who });
        now.jewels[one.who!] = "held";
        stage.lookAt(seat!, null, 1.4);
        return wait(900);
      case "unhold":
        hooks.said();
        play("jewel", { who: one.who, loud: .7 });
        now.jewels[one.who!] = "down";
        return wait(700);
      case "flick":
      case "turn_page": {
        const through = one.kind === "flick";
        hooks.said();
        this.book.flip(through ? 13 : now.leaf ? 5 : 3);
        play(through ? "riffle" : "page", { who: one.who });
        now.leaf = one.page as number;
        stage.lookAt(seat!, null, 3);
        await wait(through ? 1500 : 900);
        play("page", { who: one.who, loud: .8 });
        return wait(300);
      }
      case "keep_page":
        hooks.said();
        play("page", { who: one.who, loud: .6 });
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 3);
        return wait(1200);
      case "read_out":
        hooks.said();
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 5);
        if (!mine) { seat!.sitter.say(3600); play("say", { who: one.who }); }
        return wait(4700);
      case "cast":
        hooks.said();
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 3);
        this.waving = 1.15;
        play("wand", { who: one.who });
        await wait(1000);
        this.puff(.8);
        return wait(150);
      case "nothing": hooks.said(); return wait(600);
      case "fire":
      case "jewel":
        return one.kind === "fire" || one.from === "fire" ? this.burn(one, seat!, hooks) : one.from === "backfire" || one.from === "mend" ? this.back(one, seat!, hooks) : this.choke(one, seat!, hooks);
      case "backfire": return this.back(one, seat!, hooks);
      // Out of the wand, when somebody cast it. Any other time it's the room.
      case "shock":
        if (one.by) { this.from = this.tip(); this.puff(1.8, 3); }
        await super.show(one, hooks);
        this.from = null;
        return;
      case "hush": return this.choke(one, seat!, hooks);
      case "heard": hooks.said(); now.hushed = now.hushed.filter((name) => name !== one.who); play("hush", { who: one.who, loud: .35, rate: 1.7 }); return wait(700);
      case "dark": now.dark = true; return this.goesDark(hooks);
      case "light": now.dark = false; return this.comesBack(hooks);
      case "rise": return this.surges(one, hooks);
      case "sink":
        hooks.said();
        play("drain");
        this.water.haste = 1.6;
        this.rise(one.water as number);
        await wait(400);
        for (const other of this.others()) stage.lookAt(other, null, 2.4);
        await wait(2400);
        this.water.haste = .75;
        return;
      case "leap": return this.leap(hooks);
      case "gun": {
        hooks.said();
        const { model } = this.gun;
        if (one.again) { play("spin"); for (let i = 0; i < 6; i++) { this.gun.pulls++; await wait(90); } this.gun.pulls = 0; return wait(1200); }
        play("conjure");
        now.has.revolver = null; this.gun.pulls = 0;
        model.position.copy(GUN_AT).setY(3.1); model.rotation.set(1.2, 2.4, .8);
        await wait(280);
        this.burst.at(model.position, 1.5, 3);
        model.visible = true;
        await wait(330);
        play("drop", { loud: 1.3 });
        stage.room.shove(.05);
        this.startle();
        return wait(1500);
      }
      case "gone": hooks.said(); play("conjure", { rate: 1.35, loud: .8 }); this.burst.at(this.gun.model.position, 1.3, 2.6); delete now.has.revolver; return wait(1000);
      case "letter": return this.drops(seat!, hooks);
      case "loosen": {
        hooks.said();
        const all = one.all as string[];
        play("hush", { rate: 1.25, loud: .7 });
        for (const other of this.others()) other.sitter.act("shocked", { mark: "!" });
        await wait(250);
        for (const name of all) { now.jewels[name] = "down"; setTimeout(() => play("jewel", { who: name }), 200 + Math.random() * 180); }
        return wait(1700);
      }
      case "tell":
        play("voice");
        stage.room.dim = .55;
        await wait(900);
        hooks.said();
        if (one.who) for (const other of this.others(seat)) stage.lookAt(other, one.who, 4);
        await wait(3300);
        stage.room.dim = now.dark ? DARK : 0;
        return wait(600);
      // Only the one who did it is shown any of this.
      case "puppet": hooks.said(); if (!mine) this.rings.start(this.chest(seat!).add(V(0, .3, 0)), 1.8, .5, 0, .8); return wait(700);
      case "mend": {
        hooks.said();
        play("mend", { who: one.who });
        const at = mine ? V(0, .1, TABLE - .6).applyMatrix4(seat!.from) : seat!.at.clone().setY(-.4);
        this.rings.start(at, mine ? 1.8 : this.round(seat!), mine ? 2.6 : this.round(seat!) * 1.15, mine ? 1.6 : 3.4, 2.1);
        if (!mine) seat!.sitter.act("happy", { mark: undefined });
        for (const other of this.others(seat)) stage.lookAt(other, one.who!, 3);
        return wait(2100);
      }
      case "moths":
        hooks.said();
        play("moths");
        this.moths.start(this.tip(), 13);
        for (const other of this.others()) other.sitter.act("shocked", { mark: "!" });
        return wait(2900);
      case "end": return this.end(one, seat!, hooks);
      case "aim": return this.gun.aims(one, hooks);
      case "shot": return this.gun.fire(one as unknown as { who: string; at: string; live: boolean }, hooks);
      default: return super.show(one, hooks);
    }
  }
  /* How far it is round the outside of someone. */
  private round(seat: Seat) { const { wide, scale } = CHARACTERS[seat.person.body]; return wide * scale * 1.35 * 1.32; }

  /* A ball of fire, at someone. If they've got their jewel, that's what it hits. */
  private async burn(one: Happening, seat: Seat, hooks: Hooks) {
    const { stage } = this, name = one.who!, mine = name === stage.me, stopped = one.kind === "jewel", { jewel } = this.jewels.get(name)!, to = stopped ? jewel.position : this.chest(seat);
    this.points = mine ? stage.camera.position.clone() : to.clone();
    await wait(160);
    play("fire", { who: name });
    this.puff(1.5, 3);
    stage.kick = Math.max(stage.kick, .3);
    this.fire.fly(this.tip(), to, .5);
    await wait(480);
    this.points = null;
    stage.room.shove(.18);
    if (stopped) {
      this.breaks(name);
      hooks.said();
      if (mine) stage.kick = 1; else seat.sitter.act("shocked", { mark: "!" });
      this.startle(seat, name);
      return wait(2100);
    }
    hooks.hurt(name, "shot");
    hooks.said();
    seat.hurt = true;
    if (mine) { stage.kick = 1.5; this.fire.burn(V(0, 0, 0), 0, 0, 2.3, stage.camera); }
    else { seat.sitter.act("bigHit", { ms: 2300, weight: 19, mark: undefined }); this.fire.burn(seat.at.clone().setY(-.5), this.round(seat) * .95, 3.6, 2.3); }
    this.startle(seat, name);
    await wait(1900);
    return this.after(one, seat, 900);
  }
  /* It goes off in their own hand. */
  private async back(one: Happening, seat: Seat, hooks: Hooks) {
    const { stage } = this, name = one.who!, mine = name === stage.me;
    this.from = this.tip();
    if (one.kind === "backfire") {
      this.puff(1.8, 3);
      await super.show({ ...one, kind: "shock" }, hooks);
      this.from = null;
      return;
    }
    play("shock", { who: name });
    this.puff(1.8, 3);
    this.water.shock(() => { const to = this.jewels.get(name)!.jewel.position; return Array.from({ length: 3 }, (): [THREE.Vector3, THREE.Vector3] => [this.tip(), to.clone().add(V(Math.random() - .5, Math.random() - .5, 0).multiplyScalar(.5))]); }, .6);
    if (mine) stage.kick = 1;
    await wait(560);
    this.breaks(name);
    hooks.said();
    this.from = null;
    if (!mine) seat.sitter.act("shocked", { mark: "!" });
    this.startle(seat, name);
    return wait(1700);
  }
  /* Something shuts round their throat. */
  private async choke(one: Happening, seat: Seat, hooks: Hooks) {
    const { stage } = this, name = one.who!, mine = name === stage.me, stopped = one.kind === "jewel";
    this.points = this.chest(seat);
    play("hush", { who: name });
    if (!mine) this.rings.start(this.neck(seat), 3.2, stopped ? 1.9 : this.round(seat), 0, 1.0);
    else this.rings.start(stage.camera.localToWorld(V(0, -1.0, -2.6)), 3, 1.0, 0, 1.0);
    await wait(760);
    this.points = null;
    if (stopped) this.breaks(name);
    else { this.now.hushed = [...this.now.hushed, name]; quiet(name); hooks.hurt(name); if (mine) stage.kick = .5; else seat.sitter.act("shocked", { mark: undefined }); }
    hooks.said();
    for (const other of this.others(seat)) stage.lookAt(other, name, 3);
    return wait(1700);
  }
  private neck(seat: Seat) { return seat.sitter.mouthSpot().add(V(0, -.62, 0)); }
  /* Every turn up to the next time the water comes goes by in a couple of seconds. */
  private async leap(hooks: Hooks) {
    const { stage } = this, all = this.others();
    play("leap");
    this.lurch = 1;
    stage.room.shove(.35);
    stage.room.stutter(2.1);
    const names = [...stage.seats.keys()], hurry = setInterval(() => { for (const one of all) stage.lookAt(one, names[Math.floor(Math.random() * names.length)], .2); stage.kick = Math.max(stage.kick, .5); }, 110);
    for (const one of all) one.sitter.act("shocked", { ms: 1900, mark: undefined });
    await wait(2000);
    clearInterval(hurry);
    this.lurch = 0;
    stage.kick = 1.2;
    hooks.said();
    return wait(1200);
  }
  /* A sealed note out of nowhere, all the way down to in front of someone. */
  private async drops(seat: Seat, hooks: Hooks) {
    const { stage } = this, { name } = seat.person, one = this.sealed.get(name)!, to = this.apart.at(seat), q = new THREE.Quaternion().setFromAxisAngle(UP, seat.round), long = 1500, began = performance.now();
    play("conjure", { who: name });
    one.loose = true; one.shut.visible = true; one.open.visible = false; one.root.visible = true;
    this.held = { ...this.held, ripped: this.held.ripped?.filter((who) => who !== name), opened: this.held.opened?.filter((who) => who !== name), paging: this.held.paging?.filter((who) => who !== name) };
    this.burst.at(to.clone().setY(5.2), 1.2, 2.4);
    for (const other of this.others()) stage.lookAt(other, name, 3);
    await new Promise<void>((done) => {
      const fall = () => {
        const s = Math.min(1, (performance.now() - began) / long), loose = (1 - s) ** .7, a = s * 11;
        one.root.position.copy(to).add(V(Math.sin(a) * .7 * loose, (1 - s) * 5.2, Math.cos(a * .8) * .5 * loose));
        one.root.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a * 1.1) * .8 * loose, Math.sin(a * .6) * 1.4 * loose, Math.cos(a) * .7 * loose)));
        if (s < 1) requestAnimationFrame(fall); else done();
      };
      fall();
    });
    one.loose = false;
    this.now.sent = [...new Set([...this.now.sent, name])];
    play("paper", { who: name });
    hooks.said();
    return wait(900);
  }
  /* All the light in the room goes into the wand. Then it comes back out. */
  private async end(one: Happening, by: Seat, hooks: Hooks) {
    const { stage } = this, all = (one.all as string[]).map((name) => stage.seats.get(name)!), saved = one.saved as string[], mine = by.person.name === stage.me;
    play("end");
    this.lurch = .5;
    stage.room.dim = .97;
    for (const other of this.others()) if (other !== by) { stage.lookAt(other, by.person.name, 5); other.sitter.act("shocked", { ms: 2200, mark: undefined }); }
    const from = this.tip();
    this.rings.start(from, 5, .15, 0, 2.2);
    const glow = setInterval(() => this.puff(.35 + Math.random() * .3, 1.2), 90);
    await wait(2250);
    clearInterval(glow);
    this.lurch = 0;
    const hit = [...all, ...saved.map((name) => stage.seats.get(name)!)];
    stage.room.dim = 0; stage.room.shove(.5); stage.room.stutter(1.6);
    this.puff(4, 3.4);
    stage.kick = 2;
    this.water.shock(() => hit.flatMap((seat) => { const jewel = saved.includes(seat.person.name) ? this.jewels.get(seat.person.name)!.jewel.position : null, to = jewel ?? this.chest(seat); return Array.from({ length: 4 }, (): [THREE.Vector3, THREE.Vector3] => [this.tip(), to.clone().add(V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(jewel ? .4 : 1.6))]); }), 1.5);
    hooks.hurt(mine ? "" : stage.me ?? "", "shot");
    for (const seat of all) { hooks.hurt(seat.person.name, seat.person.name === stage.me ? "shot" : undefined); seat.hurt = true; if (seat.person.name !== stage.me) seat.sitter.act("bigHit", { ms: 6000, weight: 19, mark: undefined }); }
    await wait(500);
    for (const name of saved) { this.breaks(name); await wait(140); }
    await wait(900);
    for (const seat of all) { this.ends(seat, true); await wait(320); }
    hooks.said();
    return wait(2200);
  }

  update(dt: number) {
    super.update(dt);
    const { stage, now, book, wand } = this, { camera, me, time: t } = stage, ease = (fast: number) => 1 - Math.exp(-fast * dt), over = stage.clock.yours && stage.hover?.kind === "middle", tug = (one: Thing) => (this.tugs === one ? V(Math.sin(t * 71), Math.sin(t * 57) * .6, Math.sin(t * 63)).multiplyScalar(.09) : V(0, 0, 0));

    // The book: open in front of whoever has it, tipped up towards them.
    const reader = now.has.book ? stage.seats.get(now.has.book) : undefined;
    if (reader && !reader.dead) {
      const own = reader.person.name === me, at = V(0, own ? 1.02 : .74, TABLE - (own ? .55 : 1.0)).applyMatrix4(reader.from).add(tug("book"));
      book.want = this.tugs === "book" ? 0 : 1;
      book.position.lerp(at, ease(10));
      book.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(UP, reader.round).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), own ? .82 : .62)), ease(10));
      this.edge.copy(book.edge(1));
    } else {
      book.want = 0;
      book.position.lerp(BOOK_AT, ease(8));
      book.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(UP, .16), ease(8));
    }
    book.scale.setScalar(THREE.MathUtils.damp(book.scale.x, BOOK * (over && !reader && !this.taken(me ?? "") ? 1.05 : 1), 14, dt));
    book.update(dt);

    // The wand: up in someone's hand, going round once when they cast with it, or straight out at whoever it's gone for.
    const holder = now.has.wand ? stage.seats.get(now.has.wand) : undefined, at = WAND_AT.clone(), way = WAND_WAY.clone();
    this.waving = Math.max(0, this.waving - dt);
    if (holder && !holder.dead) {
      const swing = this.waving > 0 ? Math.sin(Math.min(1, (1.15 - this.waving) / 1.0) * Math.PI) : 0, a = (1.15 - this.waving) * 9.5;
      if (holder.person.name === me) {
        at.copy(camera.localToWorld(V(1.45 + Math.cos(a) * .45 * swing, -1.3 + (.5 + Math.sin(a) * .35) * swing, -4.3)));
        way.copy(this.points ?? camera.localToWorld(V(.8 + Math.cos(a) * 1.6 * swing, 1.0 + Math.sin(a) * 1.1 * swing, -6.6))).sub(at).normalize();
      } else {
        const hand = V(0, 0, 0);
        holder.sitter.gunSpot(this.points, hand, way);
        const side = V(1, 0, 0).applyAxisAngle(UP, holder.round);
        hand.addScaledVector(side, Math.cos(a) * .34 * swing).add(V(0, (.35 + Math.sin(a) * .3) * swing, 0));
        way.addScaledVector(side, Math.cos(a) * .75 * swing).addScaledVector(UP, Math.sin(a) * .5 * swing).normalize();
        at.copy(hand);
      }
      at.sub(wand.handle.clone().multiplyScalar(WAND).applyQuaternion(pose(way, UP))).add(tug("wand"));
    }
    const fast = ease(holder ? 15 : 8);
    wand.position.lerp(at, fast);
    wand.quaternion.slerp(pose(way, UP), fast);
    wand.scale.setScalar(THREE.MathUtils.damp(wand.scale.x, WAND * (over && !holder && !this.taken(me ?? "") ? 1.06 : 1), 14, dt));

    // The revolver, if there is one.
    if (now.has.revolver === undefined) this.gun.model.visible = false; else if (this.gun.model.position.y < 3) this.gun.model.visible = true;
    this.gun.update(dt);

    for (const [name, { jewel }] of this.jewels) {
      const seat = stage.seats.get(name);
      if (!seat) continue;
      const up = now.jewels[name] === "held" && !seat.dead, to = this.own.at(seat).setY(0);
      if (up) {
        if (name === me) to.copy(camera.localToWorld(V(-2.6, -1.3, -4.6)));
        else { to.copy(seat.person.body === "dots" ? BARE_HANGS : HANGS); seat.sitter.inside(to); }
        to.y -= .84 * JEWEL;
      }
      if (!jewel.broken || !up) jewel.position.lerp(to, ease(jewel.broken ? 0 : 9));
      jewel.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, seat.round, up ? Math.sin(t * 1.7 + seat.round) * .07 : 0, "YXZ")), ease(6));
      jewel.update(dt, up);
      const band = this.bands.get(name)!;
      band.want = now.hushed.includes(name) && !seat.dead && name !== me ? 1 : 0;
      seat.sitter.waist(band, .46);
      band.update(dt, t, this.round(seat));
    }
    if (this.lurch) camera.rotation.z = Math.sin(t * 13) * .03 * this.lurch;
    this.fire.update(dt, camera);
    this.rings.update(dt);
    this.moths.update(dt, t, stage.room.lamp.position.clone().add(V(0, -.9, 0)));
    this.burst.update(dt, camera);
  }
}
