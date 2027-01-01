import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BLACK, GREY, INK, inkMaterial, lineMaterial, PLAIN, type Ink } from "./ink";
import { cut, dome, group, piece, put, turned } from "./wear";

/* Everything on the table. */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const GUNMETAL: Ink = { ...GREY, hatch: .6 }, DARK: Ink = { color: "#b9b5aa", shade: "#858177", hatch: .6, paper: true }, WALNUT: Ink = BLACK, PAPER_INK = PLAIN, HOLE: Ink = { color: INK, shade: INK, hatch: 0, paper: true };

export function canvasTexture(w: number, h: number, draw: (p: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const p = canvas.getContext("2d")!;
  draw(p);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/* The revolver. Its barrel runs along x and its sights are up y. */
export class Revolver extends THREE.Group {
  private drum = new THREE.Group();
  private hammer: THREE.Object3D;
  private turned = 0;
  readonly muzzle = V(1.12, .20, 0);
  /* Where a hand goes round it. */
  readonly handle = V(-.58, -.36, 0);
  constructor() {
    super();
    const barrel = piece(new THREE.CylinderGeometry(.088, .094, .80, 28).rotateZ(Math.PI / 2), GUNMETAL), bore = put(piece(new THREE.CylinderGeometry(.048, .048, .02, 20).rotateZ(Math.PI / 2), HOLE), 1.085, .20, 0);
    const under = cut((p) => { p.moveTo(.28, .02); p.lineTo(.92, .06); p.lineTo(.96, .14); p.lineTo(.28, .14); p.closePath(); }, .07, .015).translate(0, 0, -.035);
    const rib = cut((p) => { p.moveTo(-.16, .27); p.lineTo(1.02, .275); p.lineTo(1.02, .30); p.lineTo(-.16, .315); p.closePath(); }, .05, .008).translate(0, 0, -.025);
    const sight = cut((p) => { p.moveTo(.86, .30); p.lineTo(1.0, .30); p.lineTo(.98, .37); p.quadraticCurveTo(.92, .36, .86, .30); }, .025, .006).translate(0, 0, -.0125);
    // Round the drum: a strap over the top, one under it, and the back that the grip hangs from.
    const frame = cut((p) => {
      p.moveTo(.30, .30); p.lineTo(-.20, .31); p.quadraticCurveTo(-.32, .28, -.36, .16); p.quadraticCurveTo(-.40, .06, -.50, .02); p.lineTo(-.40, -.12); p.lineTo(-.02, -.10); p.lineTo(.30, -.05); p.closePath();
      const hole = new THREE.Path();
      hole.moveTo(.27, .27); hole.lineTo(-.12, .27); hole.lineTo(-.12, -.03); hole.lineTo(.27, -.03); hole.closePath();
      p.holes.push(hole);
    }, .10, .018).translate(0, 0, -.05);
    const grip = cut((p) => { p.moveTo(-.34, .0); p.quadraticCurveTo(-.50, .06, -.55, -.02); p.bezierCurveTo(-.64, -.18, -.74, -.40, -.82, -.60); p.quadraticCurveTo(-.84, -.72, -.72, -.74); p.lineTo(-.54, -.72); p.quadraticCurveTo(-.46, -.70, -.46, -.60); p.bezierCurveTo(-.42, -.40, -.30, -.26, -.26, -.12); p.closePath(); }, .12, .035).translate(0, 0, -.06);
    const guard = piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.10, -.08, 0), V(.10, -.22, 0), V(-.02, -.31, 0), V(-.17, -.28, 0), V(-.25, -.14, 0)]), 24, .022, 8), DARK);
    const trigger = piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.08, -.08, 0), V(-.05, -.16, 0), V(-.09, -.22, 0)]), 10, .02, 8), DARK);
    this.hammer = put(piece(cut((p) => { p.moveTo(-.02, -.02); p.lineTo(.05, .0); p.lineTo(.02, .12); p.quadraticCurveTo(-.06, .17, -.13, .15); p.quadraticCurveTo(-.05, .10, -.05, .02); p.closePath(); }, .05, .01).translate(0, 0, -.025), DARK), -.30, .20, 0);
    this.drum.position.set(.075, .115, 0);
    this.drum.add(piece(new THREE.CylinderGeometry(.185, .185, .34, 36).rotateZ(Math.PI / 2), GUNMETAL));
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + Math.PI / 6;
      this.drum.add(put(piece(new THREE.CapsuleGeometry(.042, .17, 6, 12).rotateZ(Math.PI / 2), DARK, lineMaterial({ width: 1.2 })), .06, Math.cos(a) * .18, Math.sin(a) * .18));
      const b = i / 6 * Math.PI * 2;
      this.drum.add(put(piece(new THREE.CylinderGeometry(.045, .045, .01, 14).rotateZ(Math.PI / 2), HOLE, lineMaterial({ width: .01 })), .173, Math.cos(b) * .115, Math.sin(b) * .115));
    }
    this.add(put(barrel, .68, .20, 0), bore, piece(under, DARK), piece(rib, DARK), piece(sight, DARK), piece(frame, DARK), piece(grip, WALNUT), guard, trigger, this.hammer, this.drum);
    this.traverse((node) => { node.raycast = () => {}; });
  }
  /* Its next chamber comes round as the hammer goes back. */
  update(pulls: number, cocked: boolean, dt: number) {
    this.turned = THREE.MathUtils.damp(this.turned, -pulls * Math.PI / 3 - (cocked ? Math.PI / 3 : 0), 14, dt);
    this.drum.rotation.x = this.turned;
    this.hammer.rotation.z = THREE.MathUtils.damp(this.hammer.rotation.z, cocked ? .75 : 0, cocked ? 14 : 60, dt);
  }
}

/* The note on each side. It's blank on the back, and only scribble on the front: the page shows what it says. */
export function makeNote() {
  const size = new THREE.PlaneGeometry(.74, .96), front = new THREE.Mesh(size, inkMaterial({ ...PAPER_INK, color: "#ffffff", map: canvasTexture(296, 384, (p) => {
    p.fillStyle = "#ffffff"; p.fillRect(0, 0, 296, 384); p.strokeStyle = INK; p.lineWidth = 5; p.lineCap = "round";
    for (let line = 0; line < 7; line++) { const long = line === 6 ? 120 : 216 - (line * 37) % 50; p.beginPath(); for (let x = 0; x <= long; x += 7) p.lineTo(38 + x, 52 + line * 46 + Math.sin(x * .9 + line * 2) * 7 * ((x * 13 + line * 7) % 5 > 1 ? 1 : .2)); p.stroke(); }
  }) })), back = new THREE.Mesh(size, inkMaterial({ ...PAPER_INK, color: "#ffffff" }));
  for (const side of [front, back]) { const edge = new THREE.LineSegments(new THREE.EdgesGeometry(size), new THREE.LineBasicMaterial({ color: INK })); edge.position.z = .012; side.add(edge); }
  front.rotation.x = -Math.PI / 2; back.rotation.x = Math.PI / 2;
  front.position.y = .006; back.position.y = -.006;
  front.castShadow = front.receiveShadow = back.receiveShadow = true;
  return group(front, back);
}

/* The other note: folded in three and stuck down, until someone rips it open. Then there's a torn edge along the top, and a few big numbers on it. */
export function makeSealed() {
  const w = .78, h = .52, shut = group(piece(new RoundedBoxGeometry(w, .035, h, 3, .012), { ...PLAIN, color: "#ffffff" }, lineMaterial({ width: 1.8, wobble: .2 }))), line = new THREE.LineBasicMaterial({ color: INK });
  // Where the flap comes down, and what's holding it.
  const flap = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(-w / 2, .022, -h / 2), V(0, .022, h * .12), V(w / 2, .022, -h / 2)]), line), seal = put(piece(new THREE.CylinderGeometry(.085, .085, .03, 24), BLACK, lineMaterial({ width: 1.6 })), 0, .03, h * .06);
  const rim = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([V(-w / 2, .02, -h / 2), V(w / 2, .02, -h / 2), V(w / 2, .02, h / 2), V(-w / 2, .02, h / 2)]), line);
  shut.add(rim, flap, seal);
  shut.position.y = .02;
  const wide = 296, tall = 300, torn = Array.from({ length: 23 }, (_, i): [number, number] => [i / 22 * wide, 10 + ((i * 37) % 17) + (i % 2 ? 9 : 0)]);
  const edge = (p: CanvasRenderingContext2D) => { p.beginPath(); p.moveTo(6, tall - 6); torn.forEach(([x, y]) => p.lineTo(Math.min(wide - 6, Math.max(6, x)), y)); p.lineTo(wide - 6, tall - 6); p.closePath(); };
  const sheet = (written: boolean) => canvasTexture(wide, tall, (p) => {
    p.lineJoin = "round"; p.lineCap = "round"; p.strokeStyle = INK; edge(p); p.fillStyle = "#ffffff"; p.fill(); p.lineWidth = 10; p.stroke();
    if (!written) return;
    p.lineWidth = 5; p.beginPath(); for (let x = 0; x <= 150; x += 7) p.lineTo(44 + x, 84 + Math.sin(x * .9) * 7); p.stroke();
    // Four of something, too rough to read from across the table.
    p.lineWidth = 9; for (let i = 0; i < 4; i++) { const x = 54 + i * 54; p.beginPath(); for (let k = 0; k <= 9; k++) p.lineTo(x + Math.sin(k * 1.9 + i * 2.3) * 14, 140 + k * 9 + Math.cos(k * 2.7 + i) * 8); p.stroke(); }
  });
  const size = new THREE.PlaneGeometry(w, w * tall / wide), page = (written: boolean) => { const mesh = new THREE.Mesh(size, inkMaterial({ ...PAPER_INK, color: "#ffffff", map: sheet(written) })); (mesh.material as THREE.Material).alphaTest = .5; mesh.castShadow = mesh.receiveShadow = true; return mesh; };
  const front = page(true), back = page(false), open = group(front, back);
  front.rotation.x = -Math.PI / 2; back.rotation.x = Math.PI / 2; back.rotation.y = 0; front.position.y = .006; back.position.y = -.006;
  open.visible = false;
  return { root: group(shut, open), shut, open };
}

/* The keypad, bolted down in the middle: ten buttons on top, and a screen down each side so everyone sees what's typed. */
export class Keypad extends THREE.Group {
  private buttons: { mesh: THREE.Object3D; down: number }[] = [];
  private canvas = document.createElement("canvas");
  private screen: THREE.CanvasTexture;
  static readonly HIGH = .44;
  constructor() {
    super();
    const low = 1.12, high = .72, tall = Keypad.HIGH, body = new THREE.CylinderGeometry(high * Math.SQRT2, low * Math.SQRT2, tall, 4, 1).rotateY(Math.PI / 4).toNonIndexed();
    body.computeVertexNormals();
    this.add(put(piece(body, GREY, lineMaterial({ width: 2.4, wobble: .3 })), 0, tall / 2, 0), put(piece(new RoundedBoxGeometry(low * 2 + .22, .07, low * 2 + .22, 3, .025), DARK), 0, .035, 0));
    for (const x of [-1, 1]) for (const z of [-1, 1]) this.add(put(piece(new THREE.CylinderGeometry(.05, .05, .05, 14), BLACK), x * (low + .04), .09, z * (low + .04)));
    this.canvas.width = 512; this.canvas.height = 128;
    this.screen = new THREE.CanvasTexture(this.canvas);
    this.screen.colorSpace = THREE.SRGBColorSpace; this.screen.anisotropy = 8;
    const slope = Math.atan((low - high) / tall), glass = new THREE.MeshBasicMaterial({ map: this.screen, toneMapped: false }), edge = new THREE.LineBasicMaterial({ color: INK });
    for (let side = 0; side < 4; side++) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.18, .32), glass), holder = new THREE.Group();
      face.position.set(0, tall * .52, (low + high) / 2 + .015);
      face.rotation.x = -slope;
      face.add(new THREE.LineSegments(new THREE.EdgesGeometry(face.geometry), edge));
      holder.rotation.y = side * Math.PI / 2;
      holder.add(face);
      this.add(holder);
    }
    // Three across and four down, with the nought at the bottom.
    for (let digit = 0; digit < 10; digit++) {
      const [col, row] = digit ? [(digit - 1) % 3, Math.floor((digit - 1) / 3)] : [1, 3], key = piece(new RoundedBoxGeometry(.36, .10, .27, 3, .03), PLAIN, lineMaterial({ width: 1.8, wobble: .2 }));
      const top = new THREE.Mesh(new THREE.PlaneGeometry(.24, .24), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTexture(96, 96, (p) => { p.fillStyle = INK; p.font = "800 84px Geist, sans-serif"; p.textAlign = "center"; p.textBaseline = "middle"; p.fillText(String(digit), 48, 53); }) }));
      top.rotation.x = -Math.PI / 2; top.position.y = .052;
      key.add(top);
      put(key, (col - 1) * .42, tall + .035, (row - 1.5) * .325);
      this.buttons[digit] = { mesh: key, down: 0 };
      this.add(key);
    }
    this.traverse((node) => { node.raycast = () => {}; });
    this.show("");
  }
  /* Up to four digits, with dashes for the ones that aren't there yet, or a word. `lit` turns it inside out. */
  show(text: string, lit = false) {
    const p = this.canvas.getContext("2d")!, word = /[a-z]/i.test(text), all = word ? text : text.padEnd(4, "-");
    p.fillStyle = lit ? "#f4f3ef" : "#0c0c0c"; p.fillRect(0, 0, 512, 128);
    p.fillStyle = lit ? "#0c0c0c" : "#f4f3ef"; p.font = `700 ${word ? 92 : 104}px "Geist Mono", Menlo, monospace`; p.textAlign = "center"; p.textBaseline = "middle";
    if (word) p.fillText(all, 256, 68); else [...all].forEach((one, i) => { p.globalAlpha = one === "-" ? .4 : 1; p.fillText(one, 94 + i * 108, 68); });
    p.globalAlpha = 1;
    this.screen.needsUpdate = true;
  }
  press(digit: number) { this.buttons[digit].down = 1; }
  keyAt(digit: number) { return this.localToWorld(this.buttons[digit].mesh.position.clone().setY(Keypad.HIGH + .1)); }
  update(dt: number) { for (const one of this.buttons) { one.down = Math.max(0, one.down - dt * 4.5); one.mesh.position.y = Keypad.HIGH + .035 - Math.min(1, one.down * 1.6) * .06; } }
}

/* A lever on someone's own side. Up, it leans away from them. Down, it's pulled right over towards them. */
export class Lever extends THREE.Group {
  private arm = new THREE.Group();
  private at = 0;
  down = false;
  constructor() {
    super();
    const slot = put(piece(new THREE.BoxGeometry(.17, .02, .98), HOLE, lineMaterial({ width: 1.2 })), 0, .20, .03), cheek = (x: number) => put(piece(new THREE.CylinderGeometry(.25, .25, .10, 30, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), DARK), x, .18, 0);
    this.add(put(piece(new RoundedBoxGeometry(.66, .20, 1.24, 3, .04), GREY, lineMaterial({ width: 2.4, wobble: .3 })), 0, .10, 0), slot, cheek(-.17), cheek(.17));
    this.arm.position.y = .22;
    this.arm.add(put(piece(new THREE.CylinderGeometry(.045, .06, 1.02, 18), GUNMETAL), 0, .51, 0), put(piece(new THREE.SphereGeometry(.16, 26, 18), BLACK), 0, 1.08, 0));
    this.add(this.arm);
    this.turn(0);
    this.traverse((node) => { node.raycast = () => {}; });
  }
  private turn(to: number) { this.at = to; this.arm.rotation.x = THREE.MathUtils.lerp(-.38, 1.22, to); }
  /* Where a hand goes on it. */
  knob() { return this.arm.localToWorld(V(0, 1.08, 0)); }
  update(dt: number) { this.turn(THREE.MathUtils.damp(this.at, this.down ? 1 : 0, this.down ? 11 : 8, dt)); }
}

/* A chain from the underside of the desk to someone's ankle. */
export class Chain extends THREE.Group {
  private links: { mesh: THREE.Object3D; at: THREE.Vector3; fall: number }[] = [];
  private loose = -1;
  constructor(out: THREE.Vector3, edge: number, ankle: number) {
    super();
    const line = lineMaterial({ width: 1.8, wobble: .2 }), shape = new THREE.TorusGeometry(.085, .030, 8, 16).scale(1, 1.55, 1), iron: Ink = GREY;
    const on = (far: number, y: number) => out.clone().multiplyScalar(far).setY(y), path = new THREE.CatmullRomCurve3([on(edge - .7, -.5), on(edge - .3, -1.4), on(edge + ankle * .4, -1.7), on(edge + ankle * .8, -1.1), on(edge + ankle, -.35)]);
    const n = Math.round(path.getLength() / .175);
    for (let i = 0; i <= n; i++) {
      const at = path.getPointAt(i / n), way = path.getTangentAt(i / n), mesh = piece(shape, iron, line);
      mesh.position.copy(at);
      mesh.quaternion.setFromUnitVectors(V(0, 1, 0), way).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i % 2 ? Math.PI / 2.4 : -Math.PI / 8));
      this.links.push({ mesh, at: at.clone(), fall: Math.random() });
      this.add(mesh);
    }
  }
  get isOpen() { return this.loose >= 0; }
  open(now: number) { if (this.loose < 0) this.loose = now; }
  rattle = 0;
  update(now: number, dt: number) {
    this.rattle = Math.max(0, this.rattle - dt * 1.8);
    const since = this.loose < 0 ? 0 : now - this.loose;
    this.links.forEach(({ mesh, at, fall }, i) => {
      mesh.position.copy(at);
      if (this.rattle) { mesh.position.x += Math.sin(now * 60 + i * 2.1) * .03 * this.rattle; mesh.position.y += Math.abs(Math.sin(now * 47 + i * 1.7)) * .05 * this.rattle; }
      // Undone, it drops off their ankle.
      if (since > 0) { const t = Math.max(0, since - fall * .12 - (this.links.length - i) * .02); mesh.position.y = at.y - t * t * 9; }
      mesh.visible = mesh.position.y > -4;
    });
  }
}

/* One of the shut boxes. They're all the same until they're open, and then what was in it sticks up over the edge for
   everyone to see. Its lid goes right over and lies on the desk behind it. */
export type What = "key" | "wired" | "water" | "empty";
export class Box extends THREE.Group {
  static readonly WIDE = .80;
  static readonly HIGH = .47;
  private hinge = new THREE.Group();
  private lid = new THREE.Group();
  private face: THREE.Mesh;
  private had: THREE.Group | null = null;
  private at = 0;
  /* How far open it is: a crack, or all the way. */
  want = 0;
  constructor(number: number) {
    super();
    const w = Box.WIDE / 2, tall = Box.HIGH, wall = .07, square = (p: THREE.Shape | THREE.Path, r: number) => { p.moveTo(-r, -r); p.lineTo(r, -r); p.lineTo(r, r); p.lineTo(-r, r); p.closePath(); };
    const sides = cut((p) => { square(p, w); const hole = new THREE.Path(); square(hole, w - wall); p.holes.push(hole); }, tall - .02, .01).rotateX(-Math.PI / 2);
    this.add(put(piece(sides, GREY, lineMaterial({ width: 2.4, wobble: .3 })), 0, .01, 0), put(piece(new THREE.BoxGeometry(w * 2 - .1, .02, w * 2 - .1), HOLE, lineMaterial({ width: .01 })), 0, .05, 0));
    this.lid.add(piece(new RoundedBoxGeometry(w * 2 + .06, .075, w * 2 + .06, 3, .022), PLAIN, lineMaterial({ width: 2.4, wobble: .3 })));
    // Drawn tall, the way they paint letters on a road, because you see it from low down.
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(.80, .80), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTexture(192, 192, (p) => { p.fillStyle = INK; p.translate(96, 104); p.scale(number > 9 ? .86 : 1, 1.42); p.font = "800 128px Geist, sans-serif"; p.textAlign = "center"; p.textBaseline = "middle"; p.fillText(String(number), 0, 0); }) }));
    this.face.rotation.order = "YXZ"; this.face.rotation.x = -Math.PI / 2; this.face.position.y = .040;
    this.lid.add(this.face);
    this.hinge.position.y = tall + .035;
    this.add(this.hinge);
    this.hinge.add(this.lid);
    this.turn(0);
    this.traverse((node) => { node.raycast = () => {}; });
  }
  /* Which way it opens, and which way round its number is for whoever's looking. */
  private way = 0;
  private reads = 0;
  opensFor(round: number) { this.way = round; this.turn(this.at); }
  readFrom(round: number) { this.reads = round; this.face.rotation.y = round - this.way; }
  holds(what: What, whose = "", size = what === "key" ? 1.5 : 1.15) {
    if (this.had) return;
    this.had = inside(what, whose);
    this.had.traverse((node) => { node.raycast = () => {}; });
    this.had.visible = false;
    this.had.scale.setScalar(size);
    this.add(this.had);
  }
  private turn(to: number) {
    const w = Box.WIDE / 2 + .03;
    this.at = to;
    this.hinge.rotation.y = this.way;
    // It turns on its back edge.
    const a = to * 3.84;
    this.lid.rotation.x = -a;
    this.lid.position.set(0, Math.sin(a) * w, -w + Math.cos(a) * w);
    this.face.rotation.y = this.reads - this.way;
    if (this.had) { this.had.visible = to > .12; this.had.rotation.y = this.way; this.had.position.y = -.30 * (1 - THREE.MathUtils.smoothstep(to, .3, 1)); }
  }
  /* With the lid off, to look down into. */
  bare() { this.lid.visible = false; }
  /* As it is in a room that's already going. */
  settle() { this.turn(this.want); }
  update(dt: number) { if (Math.abs(this.want - this.at) > 1e-4) this.turn(THREE.MathUtils.damp(this.at, this.want, this.want > .5 ? 9 : 12, dt)); }
}
/* What's in it, and whose name's on it if it's a key. All of it stands up out of the box once the lid's off. */
function inside(what: What, whose: string) {
  const thin = () => lineMaterial({ width: 1.7, wobble: .2 }), wire = (points: number[][], ink: Ink) => piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => V(x, y, z))), 28, .026, 8), ink, thin());
  if (what === "key") {
    const key = group(put(piece(new THREE.TorusGeometry(.135, .042, 12, 30), PLAIN, thin()), 0, .30, 0), put(piece(new THREE.CylinderGeometry(.042, .042, .50, 14), PLAIN, thin()), 0, -.09, 0), put(piece(new THREE.BoxGeometry(.15, .065, .06), PLAIN, thin()), .09, -.29, 0), put(piece(new THREE.BoxGeometry(.11, .065, .06), PLAIN, thin()), .075, -.17, 0));
    // A paper tag on the ring.
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(.52, .21), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, map: canvasTexture(312, 126, (p) => {
      p.beginPath(); p.moveTo(6, 63); p.lineTo(40, 8); p.lineTo(306, 8); p.lineTo(306, 118); p.lineTo(40, 118); p.closePath(); p.fillStyle = "#ffffff"; p.fill(); p.lineWidth = 9; p.lineJoin = "round"; p.strokeStyle = INK; p.stroke();
      p.fillStyle = INK; p.font = `800 ${whose.length > 5 ? 60 : 72}px Geist, sans-serif`; p.textAlign = "center"; p.textBaseline = "middle"; p.fillText(whose, 176, 68);
    }) }));
    return group(put(key, 0, .56, 0, 0, .35, .18), put(tag, .34, .80, .06, 0, 0, -.10));
  }
  if (what === "wired") return group(
    put(piece(new RoundedBoxGeometry(.46, .24, .30, 3, .03), BLACK, thin()), 0, .30, .02), ...[-.12, .12].map((x) => put(piece(new THREE.CylinderGeometry(.045, .045, .09, 14), PLAIN, thin()), x, .46, .02)),
    wire([[-.12, .50, .02], [-.20, .74, .06], [-.36, .66, -.02], [-.38, .40, -.14]], BLACK), wire([[.12, .50, .02], [.10, .80, -.04], [.32, .76, .02], [.37, .42, -.10]], PLAIN), wire([[-.12, .50, .02], [.0, .70, .16], [.18, .62, .22], [.30, .38, .28]], GREY));
  if (what === "water") {
    const wheel = group(piece(new THREE.TorusGeometry(.20, .034, 12, 34), BLACK, thin()), piece(new THREE.SphereGeometry(.06, 16, 12), BLACK, thin()), ...[0, 1, 2].map((i) => put(piece(new THREE.CylinderGeometry(.022, .022, .40, 10), BLACK, thin()), 0, 0, 0, 0, 0, i / 3 * Math.PI)));
    return group(put(piece(new THREE.CylinderGeometry(.075, .075, .50, 18), GREY, thin()), 0, .34, 0), put(piece(new THREE.CylinderGeometry(.115, .115, .09, 18), GREY, thin()), 0, .44, 0), put(wheel, 0, .62, 0, -1.05));
  }
  return new THREE.Group();
}

/* A match, and the flame on it once it's lit. */
export class Match extends THREE.Group {
  private flame: THREE.Mesh;
  lit = false;
  private burn = 0;
  constructor() {
    super();
    this.flame = piece(turned([[.001, 0], [.055, .05], [.075, .12], [.05, .22], [.02, .31], [.001, .38]], 20), { color: "#ffffff", shade: "#ffffff", hatch: 0 }, lineMaterial({ width: 2, wobble: .5 })) as THREE.Mesh;
    this.flame.castShadow = false;
    this.flame.position.set(0, .03, -.30);
    this.add(piece(new THREE.BoxGeometry(.06, .06, .62), { ...DARK, color: "#d5d0c4" }, lineMaterial({ width: 2.2, wobble: .2 })), put(piece(new THREE.SphereGeometry(.07, 16, 12).scale(1, 1, 1.35), BLACK, lineMaterial({ width: 1.6 })), 0, .005, -.32), this.flame);
    this.flame.visible = false;
    this.traverse((node) => { node.raycast = () => {}; });
  }
  update(now: number, dt: number) {
    this.burn = THREE.MathUtils.damp(this.burn, this.lit ? 1 : 0, this.lit ? 10 : 18, dt);
    this.flame.visible = this.burn > .03;
    if (!this.flame.visible) return;
    this.flame.scale.set(this.burn * (1 + Math.sin(now * 23) * .07), this.burn * (1 + Math.sin(now * 17) * .10 + Math.sin(now * 41) * .06), this.burn);
    this.flame.rotation.z = Math.sin(now * 9) * .10;
  }
}
