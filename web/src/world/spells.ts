import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BLACK, INK, inkMaterial, lineMaterial, outline, PLAIN, type Ink } from "./ink";
import { canvasTexture } from "./props";
import { group, piece, put, turned } from "./wear";

/* What's in the spellbook scenario, and what comes out of the wand. It's all drawn in the same pen as the room. */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), { damp, lerp, smoothstep } = THREE.MathUtils;
const thin = () => lineMaterial({ width: 1.8, wobble: .25 }), bold = () => lineMaterial({ width: 2.4, wobble: .3 });
const LEATHER: Ink = { color: "#4a4740", shade: "#24221f", hatch: .5, paper: true }, still = (all: THREE.Object3D) => all.traverse((node) => { node.raycast = () => {}; });
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* The book. Shut, it's a thick old thing with half its pages working loose. Open, there's a page either side, and one that
   turns over when somebody goes looking. It lies on its back with its spine to the left. */
export class Book extends THREE.Group {
  static readonly WIDE = 1.12;
  static readonly LONG = 1.52;
  private left = new THREE.Group();
  private body = new THREE.Group();
  private sheet: THREE.Group;
  private pages: THREE.Object3D[] = [];
  private at = 0;
  private turning: { from: number; left: number; long: number } | null = null;
  /* Whether it's open. */
  want = 0;
  constructor() {
    super();
    const w = Book.WIDE, l = Book.LONG, high = .19, dice = random(41), half = (side: 1 | -1) => {
      const one = new THREE.Group(), board = put(piece(new RoundedBoxGeometry(w + .05, .05, l + .10, 3, .02), LEATHER, bold()), side * (w / 2 + .01), .025, 0);
      one.add(board);
      // A few thick wads of paper, none of them quite straight.
      for (let i = 0; i < 4; i++) one.add(put(piece(new THREE.BoxGeometry(w - .05 - dice() * .05, .034, l - .03 - dice() * .05), i % 2 ? PLAIN : { ...PLAIN, color: "#ece8dd" }, thin()), side * (w / 2 - .02 + dice() * .035), .070 + i * .036, (dice() - .5) * .05, 0, (dice() - .5) * .05, 0));
      // And some that are coming out.
      for (let i = 0; i < 2; i++) one.add(put(piece(new THREE.BoxGeometry(w * .8, .008, l * .7), PLAIN, thin()), side * (w / 2 + .10 + dice() * .05), .088 + i * .07, (dice() - .5) * .5, 0, (dice() - .5) * .30, 0));
      return one;
    };
    const right = half(1);
    this.left.add(...half(-1).children);
    this.left.children.forEach((one) => { one.position.y -= high; });
    this.left.position.y = high;
    for (const side of [1, -1] as const) {
      const page = leaf(side > 0 ? 5 : 9);
      put(page, side * (w / 2 - .02), high + .012, 0);
      if (side > 0) right.add(page); else { page.position.y -= high; this.left.add(page); }
      this.pages.push(page);
    }
    // What's stamped on the front, which is the underside of the left half once it's open.
    const stamp = new THREE.Mesh(new THREE.PlaneGeometry(w * .86, l * .86), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTexture(360, 488, cover) }));
    stamp.rotation.set(Math.PI / 2, 0, 0); stamp.position.set(-w / 2, -high - .004, 0);
    this.left.add(stamp);
    const spine = put(piece(new THREE.CylinderGeometry(high + .02, high + .02, l + .10, 20, 1, false, Math.PI, Math.PI).rotateX(Math.PI / 2), LEATHER, bold()), .02, high, 0, 0, 0, 0);
    this.spine = spine;
    this.sheet = new THREE.Group();
    const turningPage = leaf(13);
    turningPage.position.x = w / 2;
    this.sheet.add(turningPage);
    this.sheet.position.y = high + .03;
    this.sheet.visible = false;
    this.body.add(right, this.left, this.sheet, spine);
    this.add(this.body);
    still(this);
    this.turn(0);
  }
  private spine: THREE.Object3D;
  private turn(to: number) {
    this.at = to;
    this.left.rotation.z = -Math.PI * (1 - to);
    this.body.position.x = -Book.WIDE / 2 * (1 - to);
    this.spine.visible = to < .5;
    for (const page of this.pages) page.visible = to > .02;
  }
  /* A page goes over, or a lot of them do. */
  flip(times = 1) { this.turning = { from: 0, left: times, long: times > 1 ? .12 : .42 }; }
  /* Where a hand goes on either side of it. */
  edge(side: 1 | -1) { return this.localToWorld(V(side * Book.WIDE * lerp(.5, .96, this.at), .22, .34)); }
  update(dt: number) {
    if (Math.abs(this.want - this.at) > 1e-4) this.turn(damp(this.at, this.want, 9, dt));
    const { turning } = this;
    this.sheet.visible = !!turning && this.at > .6;
    if (!turning) return;
    turning.from += dt / turning.long;
    if (turning.from >= 1) { turning.from = 0; if (--turning.left <= 0) { this.turning = null; return; } turning.long = turning.left < 3 ? .24 : .12; }
    this.sheet.rotation.z = smoothstep(turning.from, 0, 1) * Math.PI;
  }
}
/* One page, from both sides: lines of writing with holes and black bars in them, and a corner gone. */
function leaf(seed: number) {
  const w = Book.WIDE - .10, l = Book.LONG - .12, side = (written: boolean) => {
    const dice = random(seed * (written ? 1 : 7)), mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), inkMaterial({ ...PLAIN, color: "#ffffff", map: canvasTexture(320, 448, (p) => {
      p.fillStyle = "#ffffff"; p.strokeStyle = p.lineJoin = "round"; p.beginPath(); p.moveTo(5, 5); p.lineTo(250 + dice() * 40, 5);
      p.lineTo(270, 40); p.lineTo(292, 34); p.lineTo(298, 66); p.lineTo(315, 74); p.lineTo(315, 443); p.lineTo(150, 443); p.lineTo(132, 424); p.lineTo(104, 440); p.lineTo(5, 443); p.closePath(); p.fill(); p.strokeStyle = INK; p.lineWidth = 7; p.stroke();
      p.lineWidth = 4.5; p.lineCap = "round";
      for (let line = 0; line < 9; line++) {
        const y = 66 + line * 39, end = 210 + dice() * 60;
        for (let x = 36; x < end;) {
          const long = 24 + dice() * 60;
          if (dice() < .3) { p.fillStyle = INK; p.fillRect(x, y - 13, long, 23); } else { p.beginPath(); for (let k = 0; k <= long; k += 6) p.lineTo(x + k, y + Math.sin(k * .9 + x) * 6 * (dice() * .7 + .3)); p.stroke(); }
          x += long + 14;
        }
      }
    }) }));
    (mesh.material as THREE.Material).alphaTest = .5; mesh.receiveShadow = true;
    return mesh;
  };
  const up = side(true), down = side(false);
  up.rotation.x = -Math.PI / 2; down.rotation.x = Math.PI / 2; up.position.y = .003; down.position.y = -.003;
  return group(up, down);
}
/* An eye with rays coming off it, scratched into the cover, and four worn corners. */
function cover(p: CanvasRenderingContext2D) {
  p.translate(180, 244); p.strokeStyle = "#f4f3ef"; p.fillStyle = "#f4f3ef"; p.lineWidth = 7; p.lineCap = p.lineJoin = "round";
  p.beginPath(); p.moveTo(-92, 0); p.quadraticCurveTo(0, -84, 92, 0); p.quadraticCurveTo(0, 84, -92, 0); p.closePath(); p.stroke();
  p.beginPath(); p.arc(0, 0, 30, 0, 7); p.stroke(); p.beginPath(); p.ellipse(0, 0, 6, 21, 0, 0, 7); p.fill();
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + .11, from = 104 + Math.abs(Math.sin(a)) * -18, to = i % 2 ? 128 : 152; p.beginPath(); p.moveTo(Math.cos(a) * from, Math.sin(a) * from); p.lineTo(Math.cos(a) * to, Math.sin(a) * to); p.stroke(); }
  p.lineWidth = 5; p.strokeRect(-166, -230, 332, 460);
  for (const x of [-1, 1]) for (const y of [-1, 1]) { p.beginPath(); p.moveTo(x * 166, y * 176); p.lineTo(x * 112, y * 230); p.stroke(); }
}

/* The wand. It points along x: a crooked bit of stick that's been carved at the end somebody holds it by, and never quite straightened. */
export class Wand extends THREE.Group {
  readonly tip = V(1.72, .07, 0);
  readonly handle = V(-.30, 0, 0);
  constructor() {
    super();
    const pale: Ink = { color: "#efece2", shade: "#b9b4a6", hatch: .5, paper: true }, bark: Ink = { color: "#6b665b", shade: "#2e2c27", hatch: .55, paper: true };
    // The stick: thinner all the way along, with a bend in it and a few knots.
    const line = new THREE.CatmullRomCurve3([V(-.02, 0, 0), V(.32, .015, .02), V(.62, -.03, -.015), V(.98, .035, .02), V(1.32, .02, -.02), V(1.70, .07, 0)]), stick = new THREE.TubeGeometry(line, 70, 1, 12), at = stick.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i <= 70; i++) {
      const s = i / 70, mid = line.getPointAt(s), wide = lerp(.056, .022, s) * (1 + .5 * [.17, .41, .66, .86].reduce((sum, knot) => sum + Math.exp(-(((s - knot) / .018) ** 2)), 0));
      for (let k = 0; k <= 12; k++) { const n = i * 13 + k, to = V(at.getX(n), at.getY(n), at.getZ(n)).sub(mid).multiplyScalar(wide).add(mid); at.setXYZ(n, to.x, to.y, to.z); }
    }
    stick.computeVertexNormals();
    this.add(piece(stick, bark, thin()), put(piece(new THREE.SphereGeometry(.034, 14, 10), PLAIN, thin()), 1.71, .07, 0));
    // The end you hold: beads cut into it, and a knob.
    const beads: [number, number][] = [[-.60, .088], [-.47, .062], [-.38, .056], [-.29, .056], [-.20, .058], [-.10, .070]];
    beads.forEach(([x, r], i) => this.add(put(piece(new THREE.SphereGeometry(r, 20, 14).scale(i ? .95 : 1, 1, 1), i % 2 ? bark : pale, thin()), x, 0, 0)));
    this.add(put(piece(new THREE.TorusGeometry(.066, .014, 8, 22).rotateY(Math.PI / 2), BLACK, lineMaterial({ width: 1.1, wobble: .2 })), -.03, 0, 0), put(piece(new THREE.TorusGeometry(.066, .012, 8, 22).rotateY(Math.PI / 2), BLACK, lineMaterial({ width: 1.1, wobble: .2 })), -.54, 0, 0));
    still(this);
  }
}

/* A jewel on a cord. It hangs from its cord when it's held, lies on its side when it isn't, and after it's broken it's only bits. */
const cut = (geometry: THREE.BufferGeometry) => { const flat = geometry.toNonIndexed(); flat.computeVertexNormals(); return flat; };
export class Jewel extends THREE.Group {
  private stone = new THREE.Group();
  private hung: THREE.Object3D;
  private laid: THREE.Object3D;
  private bits: { mesh: THREE.Object3D; at: THREE.Vector3; way: THREE.Vector3; spin: THREE.Vector3 }[] = [];
  private flown = 0;
  broken = false;
  constructor() {
    super();
    const clear: Ink = { color: "#ffffff", shade: "#d9d5c9", hatch: .34, shine: 1, turn: .62, paper: true }, dice = random(77);
    // Cut to a point underneath and flat on top, and turned on its edge so the flat shows.
    this.stone.add(
      put(piece(cut(new THREE.CylinderGeometry(.17, .30, .13, 8, 1)), clear, thin()), 0, .065, 0), put(piece(cut(new THREE.CylinderGeometry(.30, .012, .34, 8, 1)), clear, thin()), 0, -.17, 0),
      put(piece(new THREE.TorusGeometry(.305, .026, 8, 8), BLACK, lineMaterial({ width: 1.2 })), 0, 0, 0, Math.PI / 2, 0, Math.PI / 8));
    const cord = (points: number[][], shut = false) => { const mesh = piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => V(x, y, z)), shut), 40, .017, 6, shut), BLACK, lineMaterial({ width: 1, wobble: .2 })); mesh.castShadow = false; return mesh; };
    this.laid = cord([[-.10, .02, -.26], [-.52, .02, -.52], [-.30, .02, -.92], [.28, .02, -.98], [.56, .02, -.60], [.12, .02, -.26]]);
    this.hung = cord([[-.03, .28, 0], [-.11, .58, .02], [-.06, .86, .03], [.06, .86, .03], [.11, .58, .02], [.03, .28, 0]]);
    this.add(this.stone, this.laid, this.hung);
    for (let i = 0; i < 9; i++) {
      const mesh = piece(cut(new THREE.TetrahedronGeometry(.075 + dice() * .085)), clear, lineMaterial({ width: 1.5, wobble: .2 })), a = i / 9 * Math.PI * 2 + dice(), far = .12 + dice() * .5;
      mesh.visible = false;
      this.bits.push({ mesh, at: V(Math.cos(a) * far, .05, Math.sin(a) * far), way: V(Math.cos(a), 1.1 + dice() * 1.4, Math.sin(a)), spin: V(dice() * 9, dice() * 9, dice() * 9) });
      this.add(mesh);
    }
    still(this);
  }
  /* Where a hand has hold of the cord. */
  top() { return this.localToWorld(V(0, .84, .03)); }
  /* It goes everywhere, from wherever it is. */
  shatter(now = false) { this.broken = true; this.flown = now ? 9 : 0; }
  /* `up` is off the table, in someone's hand. */
  update(dt: number, up: boolean) {
    this.hung.visible = up && !this.broken; this.laid.visible = !up || this.broken; this.stone.visible = !this.broken;
    // Hanging, its flat's to the front. Lying down, it's tipped over on one side.
    const to = up ? V(Math.PI / 2, 0, 0) : V(.95, .3, 0);
    this.stone.rotation.x = damp(this.stone.rotation.x, to.x, 10, dt); this.stone.rotation.y = damp(this.stone.rotation.y, to.y, 10, dt);
    this.stone.position.y = damp(this.stone.position.y, up ? 0 : .24, 12, dt);
    if (!this.broken) return;
    this.flown += dt;
    const floor = -this.position.y / this.scale.y, t = this.flown;
    for (const { mesh, at, way, spin } of this.bits) {
      mesh.visible = true;
      const s = Math.min(1, t / .75), y = way.y * t * 2.2 - 6.5 * t * t;
      mesh.position.set(at.x * (.3 + s * 1.0) + way.x * s * .25, Math.max(floor + .05, y), at.z * (.3 + s * 1.0) + way.z * s * .25);
      if (t < .8) mesh.rotation.set(spin.x * t, spin.y * t, spin.z * t);
    }
  }
}

/* Fire, drawn: white tongues with an ink edge and another inside each, always turned to whoever's looking. */
const TONGUES = ["M64 188C18 188 4 150 16 116C23 96 38 90 32 60C52 72 56 92 53 106C68 84 80 48 60 6C102 34 112 78 99 106C107 101 111 92 110 80C130 110 128 188 64 188Z", "M62 188C20 188 8 156 14 128C18 108 30 104 27 82C40 90 44 102 43 112C52 92 46 62 70 20C74 48 92 62 90 92C96 88 100 80 100 70C118 96 122 188 62 188Z", "M66 188C22 188 10 148 24 112C30 122 36 122 40 116C36 82 58 58 54 14C88 44 82 74 88 96C96 92 98 84 97 72C122 104 126 188 66 188Z"];
const INNER = "M64 182C40 182 34 156 47 134C52 146 59 144 60 132C61 118 71 112 70 96C94 120 96 182 64 182Z";
const tongues = () => TONGUES.map((path) => canvasTexture(256, 384, (p) => { p.scale(2, 2); p.lineJoin = "round"; const out = new Path2D(path), inside = new Path2D(INNER); p.fillStyle = "#ffffff"; p.fill(out); p.strokeStyle = INK; p.lineWidth = 7; p.stroke(out); p.fillStyle = "#d9d4c6"; p.fill(inside); p.lineWidth = 4; p.stroke(inside); }));
export class Fire extends THREE.Group {
  private ball = new THREE.Group();
  private tongues: { mesh: THREE.Mesh; seed: number }[] = [];
  private smoke: { mesh: THREE.Object3D; seed: number }[] = [];
  private flight: { from: THREE.Vector3; to: THREE.Vector3; at: number; long: number } | null = null;
  private burning: { at: THREE.Vector3; wide: number; high: number; from: number; long: number; mine: THREE.Camera | null } | null = null;
  private time = 0;
  constructor() {
    super();
    const inks = tongues().map((map) => new THREE.MeshBasicMaterial({ map, alphaTest: .5, side: THREE.DoubleSide, toneMapped: false })), shape = new THREE.PlaneGeometry(1, 1.5).translate(0, .72, 0), flame = (i: number) => new THREE.Mesh(shape, inks[i % 3]);
    // Going across the room, they all stream out behind it.
    for (let i = 0; i < 7; i++) this.ball.add(flame(i));
    const heart = piece(new THREE.SphereGeometry(.42, 24, 18), { color: "#ffffff", shade: "#ffffff", hatch: 0 }, lineMaterial({ width: 3.4, wobble: .5 })); heart.castShadow = false; this.ball.add(heart);
    this.add(this.ball);
    for (let i = 0; i < 26; i++) { const mesh = flame(i); this.tongues.push({ mesh, seed: i * 2.399 }); this.add(mesh); }
    for (let i = 0; i < 8; i++) { const mesh = piece(new THREE.SphereGeometry(.3, 14, 10), { color: "#8d8a83", shade: "#3a3833", hatch: .6 }, lineMaterial({ width: 2, wobble: .6 })); mesh.castShadow = false; this.smoke.push({ mesh, seed: i * 1.7 }); this.add(mesh); }
    still(this);
    this.visible = false;
  }
  /* It goes from the wand to someone, in this many seconds. */
  fly(from: THREE.Vector3, to: THREE.Vector3, long: number) { this.flight = { from: from.clone(), to: to.clone(), at: this.time, long }; this.visible = true; }
  /* It catches. On your own, it's what you see over the edge of yourself. */
  burn(at: THREE.Vector3, wide: number, high: number, long: number, mine: THREE.Camera | null = null) { this.burning = { at: at.clone(), wide, high, from: this.time, long, mine }; this.flight = null; this.visible = true; }
  update(dt: number, camera: THREE.Camera) {
    if (!this.visible) return;
    this.time += dt;
    const t = this.time, { flight, burning, ball } = this, roll = (z: number) => camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), z));
    ball.visible = !!flight;
    if (flight) {
      const s = Math.min(1, (t - flight.at) / flight.long), at = (n: number) => { const to = flight.from.clone().lerp(flight.to, n * n * .5 + n * .5); to.y += Math.sin(n * Math.PI) * .7; return to; };
      ball.position.copy(at(s));
      // Which way it's come from, on the screen.
      const a = ball.position.clone().project(camera), b = at(Math.max(0, s - .08)).project(camera), tail = Math.atan2((b.y - a.y), (b.x - a.x) * 1.6) - Math.PI / 2, big = Math.min(1, .45 + s * 2.4);
      ball.scale.setScalar(big * (1 + Math.sin(t * 41) * .07));
      ball.children.forEach((one, i) => { if (i > 6) return; one.quaternion.copy(roll(tail + (i - 3) * .21 + Math.sin(t * 23 + i * 2) * .1)); one.scale.set(1.05, (1.5 + Math.sin(t * 31 + i * 2.6) * .35) * (1 - Math.abs(i - 3) * .13), 1); });
      if (s >= 1) this.flight = null;
    }
    const s = burning ? (t - burning.from) / burning.long : 2, up = burning ? Math.min(1, .35 + s * 9) * smoothstep(1 - s, 0, .32) : 0;
    this.tongues.forEach(({ mesh, seed }, i) => {
      mesh.visible = up > .03;
      if (!mesh.visible || !burning) return;
      const { mine, wide, high } = burning, n = this.tongues.length, a = i * 2.399, life = (t * (1.25 + (i % 5) * .2) + seed) % 1, size = up * (1.1 - life * .75) * (.85 + (i * 7 % 5) * .13);
      if (mine) mesh.position.copy(mine.localToWorld(V((i / (n - 1) - .5) * 7.2, -3.1 + Math.abs(i / (n - 1) - .5) * 1.5 + life * .8, -4.4 - (i % 3) * .1)));
      else mesh.position.set(burning.at.x + Math.cos(a) * wide * (1 - life * .3), burning.at.y + (i % 5) / 4 * high * .62 + life * 1.1, burning.at.z + Math.sin(a) * wide * (1 - life * .3)).addScaledVector(camera.position.clone().sub(burning.at).setY(0).normalize(), .55);
      mesh.scale.set(size * (mine ? 1.35 : 1.75) * (i % 2 ? 1 : -1) * (1 + Math.sin(t * 27 + seed) * .1), size * (mine ? 1.5 : 2.0) * (1 + Math.sin(t * 19 + seed) * .2), 1);
      mesh.quaternion.copy(roll(Math.sin(t * 9 + seed) * .16));
    });
    this.smoke.forEach(({ mesh, seed }, i) => {
      const life = burning ? s * 1.5 - i * .09 - .12 : -1;
      mesh.visible = life > 0 && life < 1 && !burning!.mine;
      if (!mesh.visible || !burning) return;
      mesh.position.set(burning.at.x + Math.sin(seed * 5) * .7 + Math.sin(t + seed) * .2, burning.at.y + burning.high + life * 2.6, burning.at.z + Math.cos(seed * 3) * .7);
      mesh.scale.setScalar(Math.sin(life * Math.PI) * (1.1 + (i % 3) * .35));
    });
    if (burning && s > 1.35) this.burning = null;
    if (!this.burning && !this.flight) this.visible = false;
  }
}

/* Rings that open out from somewhere or close in on it. */
export class Rings extends THREE.Group {
  private all = Array.from({ length: 5 }, () => { const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, .022, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false })); outline(mesh, lineMaterial({ width: 2.2, wobble: .3 })); mesh.frustumCulled = false; this.add(mesh); return mesh; });
  private going: { at: THREE.Vector3; from: number; to: number; rise: number; long: number; t: number } | null = null;
  constructor() { super(); still(this); this.visible = false; }
  start(at: THREE.Vector3, from: number, to: number, rise: number, long: number) { this.going = { at: at.clone(), from, to, rise, long, t: 0 }; this.visible = true; }
  update(dt: number) {
    const { going } = this;
    if (!going) return;
    going.t += dt;
    if (going.t > going.long) { this.going = null; this.visible = false; return; }
    this.all.forEach((mesh, i) => {
      const s = going.t / going.long * 1.5 - i * .11;
      mesh.visible = s > 0 && s < 1;
      const wide = lerp(going.from, going.to, smoothstep(s, 0, 1)), fat = Math.sin(Math.min(1, Math.max(0, s)) * Math.PI);
      mesh.scale.set(wide, .4 + fat * 1.6, wide);
      mesh.position.copy(going.at); mesh.position.y += going.rise * s + (i - 2) * (going.rise ? 0 : .12);
    });
  }
}

/* White moths, which come out of the wand and can't leave the lamp alone. */
export class Moths extends THREE.Group {
  private all: { root: THREE.Group; wings: THREE.Object3D[]; seed: number; far: number; high: number; fast: number }[] = [];
  private from = V(0, 0, 0);
  private left = 0;
  private whole = 1;
  constructor() {
    super();
    const map = canvasTexture(128, 128, (p) => {
      p.lineJoin = "round"; p.beginPath(); p.moveTo(6, 60); p.bezierCurveTo(30, 6, 96, 0, 122, 22); p.bezierCurveTo(118, 58, 96, 66, 84, 68); p.bezierCurveTo(98, 92, 82, 120, 58, 118); p.bezierCurveTo(30, 112, 14, 84, 6, 60); p.closePath();
      p.fillStyle = "#ffffff"; p.fill(); p.strokeStyle = INK; p.lineWidth = 7; p.stroke(); p.fillStyle = INK; p.beginPath(); p.arc(88, 36, 9, 0, 7); p.fill(); p.lineWidth = 3; for (const y of [30, 50, 84]) { p.beginPath(); p.moveTo(16, 60); p.lineTo(74, y); p.stroke(); }
    });
    const wing = new THREE.PlaneGeometry(.46, .46).translate(.23, 0, 0).rotateX(-Math.PI / 2), white = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, alphaTest: .4, toneMapped: false });
    const body = new THREE.CapsuleGeometry(.03, .19, 4, 8).rotateX(Math.PI / 2), black = new THREE.MeshBasicMaterial({ color: INK });
    for (let i = 0; i < 26; i++) {
      const root = new THREE.Group(), wings = [1, -1].map((side) => { const mesh = new THREE.Mesh(wing, white); mesh.scale.x = side; root.add(mesh); return mesh; });
      root.add(new THREE.Mesh(body, black));
      this.all.push({ root, wings, seed: i * 2.399, far: .95 + (i * 37 % 10) / 10 * 1.9, high: -.9 + (i * 53 % 10) / 10 * 1.5, fast: 1.1 + (i * 29 % 10) / 10 * 1.3 });
      this.add(root);
    }
    still(this);
    this.visible = false;
  }
  start(from: THREE.Vector3, seconds: number) { this.from.copy(from); this.left = this.whole = seconds; this.visible = true; }
  update(dt: number, now: number, lamp: THREE.Vector3) {
    if (this.left <= 0) return;
    this.left -= dt;
    this.visible = this.left > 0;
    const since = this.whole - this.left;
    this.all.forEach(({ root, wings, seed, far, high, fast }, i) => {
      const there = smoothstep(since - i * .045, 0, 1.5), a = now * fast * (i % 2 ? 1 : -1) + seed, gone = smoothstep(this.left - i * .06, 0, 1.4), wide = far * (1 + (1 - gone) * 3.5);
      const at = lamp.clone().add(V(Math.cos(a) * wide, high + Math.sin(now * 3.1 + seed) * .35 + (1 - gone) * 1.5, Math.sin(a) * wide * .9));
      const before = root.position.clone();
      root.position.lerpVectors(this.from, at, there);
      root.position.y += Math.sin(there * Math.PI) * Math.sin(seed) * .9;
      if (before.distanceToSquared(root.position) > 1e-6) root.lookAt(root.position.clone().multiplyScalar(2).sub(before));
      root.scale.setScalar(Math.min(1, since * 5) * Math.max(.001, gone));
      const flap = Math.sin(now * (22 + i % 5 * 2) + seed) * .95 + .25;
      wings[0].rotation.z = flap; wings[1].rotation.z = -flap;
    });
  }
}

/* What's round somebody's throat for as long as nobody can hear them. */
export class Band extends THREE.Group {
  private rings: THREE.Object3D[] = [];
  private on = 0;
  want = 0;
  constructor() {
    super();
    for (let i = 0; i < 3; i++) { const one = piece(new THREE.TorusGeometry(1, .035, 8, 60).rotateX(Math.PI / 2), BLACK, lineMaterial({ width: 2.2, wobble: .7, color: "#f4f3ef" })); one.castShadow = false; this.rings.push(one); this.add(one); }
    still(this);
    this.visible = false;
  }
  update(dt: number, now: number, wide: number) {
    this.on = damp(this.on, this.want, this.want ? 5 : 3, dt);
    this.visible = this.on > .02;
    this.scale.setScalar(wide * (1 + (1 - this.on) * 1.3));
    this.rings.forEach((one, i) => { one.rotation.set(Math.sin(now * 1.3 + i * 2.1) * .13, now * (i % 2 ? .9 : -.7), Math.cos(now * 1.1 + i * 2.1) * .13); one.position.y = (i - 1) * .10; one.scale.setScalar(Math.max(.001, .4 + this.on * .6)); });
  }
}
