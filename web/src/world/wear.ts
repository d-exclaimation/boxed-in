import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Body } from "./cast";
import { inkMaterial, lineMaterial, outline, type Ink } from "./ink";

/* What people had on when they were taken. Everything's shaped to whichever body is wearing it, so anyone can turn up on
   either. */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { PI, cos, sin, sqrt, max, min, abs } = Math;

/* Where things go on each body: its middle, half its size, its eyes, and where a neck would be if it had one. */
interface Shape { y: number; w: number; h: number; d: number; round: number; eye: { x: number; y: number }; neck: number; hat: number; skin: THREE.Mesh }
const SHAPES: Record<Body, Omit<Shape, "skin">> = {
  claude: { y: 1.86, w: 1.14, h: 1.44, d: .84, round: .40, eye: { x: .60, y: 2.24 }, neck: 1.52, hat: 1 },
  dots: { y: 1.05, w: 1.47, h: 1.05, d: 1.15, round: .72, eye: { x: .525, y: 1.05 }, neck: .46, hat: 1.05 },
};
const ray = new THREE.Raycaster();
/* Their skin as it is at rest, without arms and legs, to measure against. */
const skins = new Map<Body, THREE.Mesh>();
function skinOf(body: Body, root: THREE.Object3D, meshes: THREE.Mesh[]) {
  const had = skins.get(body);
  if (had) return had;
  const at: number[] = [], back = root.matrixWorld.clone().invert(), p = V(0, 0, 0);
  for (const mesh of meshes) {
    const bones = (mesh as THREE.SkinnedMesh).skeleton?.bones, { index, attributes: { position, skinIndex, skinWeight } } = mesh.geometry;
    const limb = (i: number) => { if (!bones || !skinIndex) return false; let most = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, most)) most = k; return /^(arm|fore|hand|leg|foot|f\d|t[ab])/.test(bones[skinIndex.getComponent(i, most)].name); };
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      const three = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      if (three.some(limb)) continue;
      for (const v of three) { mesh.getVertexPosition(v, p); p.applyMatrix4(mesh.matrixWorld).applyMatrix4(back); at.push(p.x, p.y, p.z); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  const skin = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  skins.set(body, skin);
  return skin;
}
/* How far out the skin is, looking in from outside. */
function meet(s: Shape, from: THREE.Vector3, way: THREE.Vector3) { ray.set(from, way); return ray.intersectObject(s.skin, false)[0]?.point ?? null; }
/* The front of them, at a point across and up. */
const front = (s: Shape, x: number, y: number) => meet(s, V(x, y, 6), V(0, 0, -1))?.z ?? s.d * .6;
/* All the way round them at one height, `off` away from the skin. `dip` lets the front hang lower, like a necklace. */
function round(s: Shape, y: number, off = 0, dip = 0) {
  const n = 56, far = Array.from({ length: n }, (_, i) => {
    const a = i / n * PI * 2, way = V(cos(a), 0, sin(a)), high = y - dip * max(0, sin(a)) ** 2;
    const at = meet(s, way.clone().multiplyScalar(6).setY(high), way.clone().negate());
    return { way, high, r: at ? Math.hypot(at.x, at.z) : 0 };
  });
  // Where an arm comes out there's nothing to meet, so it carries on from what's on either side.
  const known = far.map((one, i) => one.r || [1, 2, 3, 4, 5, 6, 7, 8].flatMap((k) => [far[(i + k) % n].r, far[(i - k + n) % n].r]).find(Boolean) || s.w);
  return new THREE.CatmullRomCurve3(far.map(({ way, high }, i) => way.multiplyScalar(max(known[i], (known[(i + 1) % n] + known[(i - 1 + n) % n]) / 2) + off).setY(high)), true);
}

const BLACK: Ink = { color: "#2b2b30", shade: "#131316", hatch: .4 }, STEEL: Ink = { color: "#dfe3e6", shade: "#7f868c", hatch: .4 }, CREAM: Ink = { color: "#f6efdf", shade: "#a99f8a", hatch: .35 };
type Piece = THREE.Object3D;
export const pen = () => lineMaterial({ width: 2.1, wobble: .2 });
export function piece(geometry: THREE.BufferGeometry, ink: Ink, line = pen()) {
  const mesh = new THREE.Mesh(geometry, inkMaterial(ink));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  outline(mesh, line);
  return mesh;
}
export const put = (mesh: THREE.Object3D, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); return mesh; };
export const group = (...parts: Piece[]) => { const all = new THREE.Group(); all.add(...parts); return all; };
/* A turned shape: points are how far out and how far up. */
export function turned(points: [number, number][], around = 40) {
  const lathe = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), around);
  lathe.deleteAttribute("uv"); lathe.deleteAttribute("normal");
  const geometry = mergeVertices(lathe, 1e-4);
  geometry.computeVertexNormals();
  return geometry;
}
export const dome = (r: number, tall: number, from = 0, n = 10): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * PI / 2; return [max(1e-4, cos(a) * r), from + sin(a) * tall]; });
/* A flat shape with some thickness, facing out. */
export function cut(draw: (shape: THREE.Shape) => void, deep: number, soft = .02) {
  const shape = new THREE.Shape();
  draw(shape);
  return new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 3, curveSegments: 20 });
}
/* On top of the head, a little to one side, the way a hat sits when nobody's checked a mirror. */
const onTop = (s: Shape, hat: Piece, tilt = -.09, sink = .09, x = 0) => { hat.scale.setScalar(s.hat); return put(hat, x, s.y + s.h - sink, 0, -.05, 0, tilt); };
/* Hung on the front at a point, and leaning back with the body where it curves. */
function pinned(s: Shape, item: Piece, x: number, y: number, off = .02) {
  const slope = (front(s, x, y - .05) - front(s, x, y + .05)) / .1;
  return put(item, x, y, front(s, x, y) + off, -Math.atan(slope) * .9, abs(x) > .3 ? Math.atan((front(s, x - .05, y) - front(s, x + .05, y)) / .1) * .9 : 0, 0);
}
const brim = (r: number, y = 0, thick = .035): [number, number][] => [[r * .55, y - thick], [r * .97, y - thick], [r, y], [r * .97, y + thick], [r * .55, y + thick]];
/* A cap's peak: half a disc, bent down a little. */
function peak(wide: number, long: number, bend = .16) {
  const geometry = cut((p) => { p.moveTo(-wide, 0); p.bezierCurveTo(-wide, long * 1.15, wide, long * 1.15, wide, 0); p.quadraticCurveTo(0, -long * .5, -wide, 0); }, .035, .016);
  geometry.rotateX(PI / 2);
  const at = geometry.getAttribute("position");
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) - (at.getX(i) / wide) ** 2 * bend - at.getZ(i) * .10);
  geometry.computeVertexNormals();
  return geometry;
}
const tieShape = (long: number) => cut((p) => { p.moveTo(-.07, 0); p.lineTo(.07, 0); p.lineTo(.15, -long + .13); p.lineTo(0, -long); p.lineTo(-.15, -long + .13); p.closePath(); }, .03);
const knot = () => cut((p) => { p.moveTo(-.13, .09); p.lineTo(.13, .09); p.lineTo(.075, -.09); p.lineTo(-.075, -.09); p.closePath(); }, .07);

function tie(s: Shape, ink: Ink, loose: boolean) {
  const y = s.neck + (loose ? .02 : .10), low = y - (loose ? .10 : .03), x = loose ? .05 : 0, z = front(s, x, low) + .03;
  return group(piece(new THREE.TubeGeometry(round(s, y, .02, loose ? .10 : .03), 90, .045, 8, true), ink), put(piece(knot(), ink), x, low, z), put(piece(tieShape(.80), ink), x, low - .08, z + .015, .04, 0, loose ? .05 : 0));
}

const MAKE: Record<string, (s: Shape, body: Body) => Piece> = {
  glasses: (s) => {
    const rim: Ink = { color: "#8a2f3a", shade: "#4d1820", hatch: .2 }, y = s.eye.y, r = .30, z = front(s, s.eye.x, y) + .06, parts: Piece[] = [];
    for (const side of [-1, 1]) {
      parts.push(put(piece(new THREE.TorusGeometry(r, .036, 10, 40), rim), side * s.eye.x, y, z));
      const back = [V(side * (s.eye.x + r), y + .06, z), V(side * (s.w + .05), y + .09, s.d * .45), V(side * (s.w + .05), y + .07, -.1)];
      parts.push(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(back), 16, .028, 8), rim));
    }
    parts.push(piece(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(-s.eye.x + r, y + .05, z), V(0, y + .15, z + .04), V(s.eye.x - r, y + .05, z)), 12, .032, 8), rim));
    return group(...parts);
  },
  badge: (s) => pinned(s, group(piece(cut((p) => { p.moveTo(-.21, -.10); p.lineTo(.21, -.10); p.lineTo(.21, .10); p.lineTo(-.21, .10); p.closePath(); }, .03), CREAM), put(piece(new THREE.BoxGeometry(.27, .035, .02), { color: "#16803c", shade: "#0b4420", hatch: 0 }), -.02, .03, .055), put(piece(new THREE.BoxGeometry(.18, .025, .02), BLACK), -.065, -.045, .055)), s.w * .52, s.neck, .01),
  cap: (s) => {
    const red: Ink = { color: "#c5392c", shade: "#6e1a12", hatch: .3 };
    return onTop(s, group(piece(turned([[.72, 0], ...dome(.72, .50, .03)]), red), put(piece(peak(.60, .62), red), 0, .05, .50), put(piece(new THREE.SphereGeometry(.06, 14, 10), red), 0, .54, 0), put(piece(cut((p) => { p.moveTo(-.2, -.11); p.lineTo(.2, -.11); p.lineTo(.17, .13); p.lineTo(-.17, .13); p.closePath(); }, .02), CREAM), 0, .22, .67, -.34)));
  },
  sash: (s) => {
    // One strip over the shoulder, front and back, the way a hi-vis belt goes.
    const hi: Ink = { color: "#d8f03a", shade: "#7d8d12", hatch: .2 }, low = s.y - s.h * .80, high = s.y + s.h * (s.round > .6 ? .12 : .02), points: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20, x = THREE.MathUtils.lerp(-s.w * .97, s.w * .97, t), y = THREE.MathUtils.lerp(high, low, t); points.push(V(x, y, front(s, x, y) + .02)); }
    return group(piece(ribbon(points, .13), hi), piece(ribbon(points.map((p) => p.clone().add(V(0, 0, .012))), .035), STEEL));
  },
  tie: (s) => tie(s, { color: "#c5392c", shade: "#6e1a12", hatch: .3 }, true),
  blacktie: (s) => tie(s, BLACK, false),
  moustache: (s, body) => {
    const y = body === "claude" ? s.eye.y - .40 : s.eye.y - .38, brown: Ink = { color: "#5a3a22", shade: "#2c1b0f", hatch: .5 };
    const half = (side: number) => cut((p) => { p.moveTo(0, .05); p.bezierCurveTo(side * .12, .15, side * .30, .12, side * .40, .02); p.bezierCurveTo(side * .46, -.02, side * .52, .02, side * .54, .10); p.bezierCurveTo(side * .56, -.10, side * .40, -.17, side * .26, -.13); p.bezierCurveTo(side * .14, -.11, side * .06, -.08, 0, -.04); p.closePath(); }, .07, .025);
    return pinned(s, group(piece(half(-1), brown), piece(half(1), brown)), 0, y, .01);
  },
  beanie: (s) => {
    const wool: Ink = { color: "#7d5fb3", shade: "#3e2c61", hatch: .45 }, band = new THREE.TorusGeometry(.80, .13, 14, 60).rotateX(PI / 2);
    // Ribs, all the way round.
    const at = band.getAttribute("position");
    for (let i = 0; i < at.count; i++) { const a = Math.atan2(at.getZ(i), at.getX(i)), k = 1 + .02 * sin(a * 34); at.setXYZ(i, at.getX(i) * k, at.getY(i), at.getZ(i) * k); }
    band.computeVertexNormals();
    const bobble = new THREE.IcosahedronGeometry(.19, 3), b = bobble.getAttribute("position");
    for (let i = 0; i < b.count; i++) { const p = V(b.getX(i), b.getY(i), b.getZ(i)), k = 1 + .12 * sin(p.x * 40) * sin(p.y * 37) * sin(p.z * 43); b.setXYZ(i, p.x * k, p.y * k, p.z * k); }
    const merged = mergeVertices(bobble.deleteAttribute("uv").deleteAttribute("normal"), 1e-4);
    merged.computeVertexNormals();
    return onTop(s, group(piece(turned(dome(.80, .66, .04)), wool), put(piece(band, CREAM), 0, .06, 0), put(piece(merged, CREAM), 0, .82, 0)), -.10, .10);
  },
  band: (s, body) => {
    // Round the end of an arm if they've got arms, or pinned on like a tag if they haven't.
    const tag: Ink = { color: "#eaf4f8", shade: "#8199a3", hatch: .2 };
    const strip = group(piece(cut((p) => { p.moveTo(-.26, -.075); p.lineTo(.26, -.075); p.lineTo(.26, .075); p.lineTo(-.26, .075); p.closePath(); }, .025), tag), put(piece(new THREE.BoxGeometry(.20, .02, .015), BLACK), -.05, .02, .05), put(piece(new THREE.BoxGeometry(.14, .02, .015), BLACK), -.08, -.025, .05));
    if (body !== "claude") return pinned(s, strip, -s.w * .5, s.neck, .01);
    const wrist = piece(new THREE.CylinderGeometry(.285, .285, .13, 30, 1, false), tag);
    wrist.userData.bone = "foreL";
    return put(wrist, 0, .42, 0);
  },
  flatcap: (s) => {
    const tweed: Ink = { color: "#8b8473", shade: "#45402f", hatch: .6, strokes: 40 }, top = turned([[.86, 0], [.90, .08], ...dome(.86, .26, .12)]).scale(1, 1, 1.08);
    const at = top.getAttribute("position");
    // Low at the front and higher at the back.
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * (1 - at.getZ(i) * .34));
    top.computeVertexNormals();
    return onTop(s, group(piece(top, tweed), put(piece(peak(.62, .46, .14), tweed), 0, .03, .66)), -.07, .10);
  },
  plaster: (s) => {
    const skin: Ink = { color: "#f0c9a0", shade: "#96724e", hatch: .2 }, strip = () => cut((p) => { p.moveTo(-.22, -.07); p.lineTo(.22, -.07); p.absarc(.22, 0, .07, -PI / 2, PI / 2); p.lineTo(-.22, .07); p.absarc(-.22, 0, .07, PI / 2, PI * 1.5); }, .02, .012);
    const x = s.eye.x * .72, y = s.eye.y + (s.round > .6 ? .42 : .48);
    return pinned(s, group(put(piece(strip(), skin), 0, 0, 0, 0, 0, .7), put(piece(strip(), skin), 0, 0, .012, 0, 0, -.7)), x, y, .005);
  },
  paperhat: (s) => {
    // A sheet of newspaper folded into a boat.
    const paper: Ink = { color: "#f4efe2", shade: "#9b937e", hatch: .35 }, wide = 1.02, side = (z: number, lean: number) => put(piece(cut((p) => { p.moveTo(-wide, 0); p.lineTo(-wide * .72, .34); p.lineTo(-.10, .74); p.lineTo(.10, .74); p.lineTo(wide * .72, .34); p.lineTo(wide, 0); p.closePath(); }, .02, .01), paper), 0, 0, z, lean);
    const fold = (z: number, lean: number) => put(piece(cut((p) => { p.moveTo(-wide * 1.03, 0); p.lineTo(-wide * .80, .30); p.lineTo(wide * .80, .30); p.lineTo(wide * 1.03, 0); p.closePath(); }, .02, .01), paper), 0, -.01, z, lean);
    const splash = (x: number, y: number, r: number, color: string) => put(piece(new THREE.CircleGeometry(r, 20).scale(1, .8, 1), { color, shade: color, hatch: 0 }, lineMaterial({ width: .01 })), x, y, .036);
    const top = side(.42, -.50), band = fold(.45, -.48);
    band.add(splash(-.48, .17, .11, "#2fa39a"), splash(-.24, .10, .05, "#2fa39a"), splash(.38, .15, .085, "#f0b429"));
    top.add(splash(.10, .50, .075, "#d9558b"), splash(-.12, .43, .04, "#d9558b"));
    return onTop(s, group(top, side(-.44, .50), band), -.08, .04);
  },
  pearls: (s) => {
    const line = round(s, s.neck + .06, .05, .16), parts: Piece[] = [], ink: Ink = { color: "#fffaf0", shade: "#aca28e", hatch: 0, shine: 1 }, shape = new THREE.SphereGeometry(.082, 16, 12), pearl = pen();
    for (let i = 0; i < 48; i++) { const p = line.getPointAt(i / 48); if (p.z > -.1) { const one = piece(shape, ink, pearl); one.position.copy(p); parts.push(one); } }
    return group(...parts);
  },
  earrings: (s) => {
    const ink: Ink = { color: "#fffaf0", shade: "#aca28e", hatch: 0, shine: 1 }, gold: Ink = { color: "#e7b93c", shade: "#80601a", hatch: 0, shine: .6 };
    return group(...[-1, 1].flatMap((side) => [put(piece(new THREE.TorusGeometry(.06, .018, 8, 20), gold), side * (s.w + .02), s.eye.y - .20, .28, 0, PI / 2), put(piece(new THREE.SphereGeometry(.105, 18, 14), ink), side * (s.w + .05), s.eye.y - .36, .28)]));
  },
  bowler: (s) => onTop(s, group(piece(turned([[.60, .02], [.60, .24], ...dome(.60, .40, .26)]), BLACK), piece(turned([[.56, .0], [.88, .0], [.99, .07], [1.02, .12], [.99, .13], [.87, .06], [.58, .06]]), BLACK), put(piece(new THREE.CylinderGeometry(.612, .612, .13, 40, 1, true), { color: "#6b6b73", shade: "#33333a", hatch: .3 }), 0, .15, 0)), -.13, .04),
  peaked: (s) => {
    const navy: Ink = { color: "#33466e", shade: "#131d33", hatch: .4 }, crown = turned([[.70, .0], [.71, .20], [.96, .40], [.97, .46], [.88, .50], [.3, .56], [1e-4, .57]]), at = crown.getAttribute("position");
    // The crown stands up at the front.
    for (let i = 0; i < at.count; i++) if (at.getY(i) > .22) at.setY(i, at.getY(i) + at.getZ(i) * .16);
    crown.computeVertexNormals();
    const shield = cut((p) => { p.moveTo(0, .16); p.lineTo(.13, .10); p.quadraticCurveTo(.13, -.08, 0, -.17); p.quadraticCurveTo(-.13, -.08, -.13, .10); p.closePath(); }, .03);
    return onTop(s, group(piece(crown, navy), put(piece(new THREE.CylinderGeometry(.72, .72, .13, 40, 1, true), BLACK), 0, .10, 0), put(piece(peak(.58, .46, .16), { ...BLACK, shine: .7 }), 0, .05, .54), put(piece(shield, { color: "#e7b93c", shade: "#80601a", hatch: 0, shine: .5 }), 0, .31, .80, .30)), -.06, .04);
  },
  sweatband: (s) => piece(ribbonRound(s, s.eye.y + (s.round > .6 ? .44 : .50), .11), { color: "#f4f4f4", shade: "#8f959b", hatch: .4 }),
  headphones: (s) => {
    const y = s.eye.y + .02, top = s.y + s.h + .13, w = s.w + .12, points = Array.from({ length: 25 }, (_, i) => { const a = PI * i / 24; return V(cos(a) * w, y + sin(a) ** .55 * (top - y), .02); }), red: Ink = { color: "#e2483b", shade: "#7a1d15", hatch: .2 };
    return group(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, .062, 10), BLACK), ...[-1, 1].flatMap((side) => [put(piece(new THREE.CylinderGeometry(.33, .33, .17, 32), BLACK), side * (s.w + .06), y, .02, 0, 0, PI / 2), put(piece(new THREE.CylinderGeometry(.22, .25, .10, 32), red), side * (s.w + .18), y, .02, 0, 0, -side * PI / 2)]));
  },
  scarf: (s) => {
    const wool: Ink = { color: "#b8324a", shade: "#5c1322", hatch: .45 }, y = s.neck + .10, long = Math.max(.42, Math.min(.95, y - (s.y - s.h) - .05));
    const end = (x: number, l: number, lean: number) => pinned(s, put(group(piece(cut((p) => { p.moveTo(-.15, .06); p.lineTo(.15, .06); p.lineTo(.17, -l); p.lineTo(-.17, -l); p.closePath(); }, .07, .03), wool), ...[-.12, -.04, .04, .12].map((at) => put(piece(new THREE.CylinderGeometry(.018, .018, .12, 8), wool), at, -l - .08, .03))), 0, 0, 0, 0, 0, lean), x, y - .08, .07);
    return group(piece(new THREE.TubeGeometry(round(s, y, .05, .07), 90, .135, 12, true), wool), piece(new THREE.TubeGeometry(round(s, y + .13, .02, .02), 90, .10, 12, true), wool), end(.34, long, .06), end(.60, long * .62, -.10));
  },
  pen: (s) => {
    const x = s.w * .96, y = s.y + s.h * (s.round > .6 ? .55 : .72), blue: Ink = { color: "#2b4bb8", shade: "#132457", hatch: .2, shine: .6 };
    const nib = group(piece(new THREE.CylinderGeometry(.05, .05, .72, 16), blue), put(piece(new THREE.CylinderGeometry(.053, .053, .10, 16), { color: "#e7b93c", shade: "#80601a", hatch: 0 }), 0, .08, 0), put(piece(new THREE.ConeGeometry(.05, .15, 16), STEEL), 0, .43, 0));
    return put(nib, x, y, .34, .95, .0, -.35);
  },
  goggles: (s) => {
    const y = s.y + s.h - .22, z = front(s, .34, y), teal: Ink = { color: "#1fa6c9", shade: "#0c5467", hatch: 0, shine: 1 }, eye = () => new THREE.CapsuleGeometry(.17, .20, 8, 20).rotateZ(PI / 2).scale(1, 1, .5);
    const tilt = -Math.atan((front(s, .3, y - .05) - front(s, .3, y + .05)) / .1) * .8;
    return group(piece(ribbonRound(s, y, .06), BLACK), ...[-1, 1].flatMap((side) => [put(piece(eye().scale(1.16, 1.2, .9), BLACK), side * .33, y, z + .03, tilt), put(piece(eye(), teal), side * .33, y, z + .09, tilt)]), put(piece(new THREE.CapsuleGeometry(.03, .12, 6, 12).rotateZ(PI / 2), BLACK), 0, y, z + .10));
  },
  whistle: (s) => {
    const cord = round(s, s.neck + .10, .02, .24), y = s.neck - .20, red: Ink = { color: "#e2483b", shade: "#7a1d15", hatch: .1, shine: .6 };
    const body = group(put(piece(new THREE.CylinderGeometry(.12, .12, .13, 28), red), 0, 0, 0, PI / 2), put(piece(new THREE.BoxGeometry(.24, .085, .13), red), .15, .078, 0), put(piece(new THREE.TorusGeometry(.045, .014, 8, 18), STEEL), -.09, .13, 0));
    return group(piece(new THREE.TubeGeometry(cord, 90, .024, 8, true), { color: "#f0b429", shade: "#7d5a0c", hatch: .1 }), pinned(s, body, 0, max(y, s.y - s.h + .24), .08));
  },
  souwester: (s) => {
    const oil: Ink = { color: "#f4c531", shade: "#927010", hatch: .3, shine: .8 }, rim = turned([[.66, .10], [1.02, -.02], [1.20, -.12], [1.22, -.08], [1.04, .05], [.70, .18]]), at = rim.getAttribute("position");
    // Turned up at the front, and long and low at the back so the rain runs off.
    for (let i = 0; i < at.count; i++) { const z = at.getZ(i); if (z > 0) at.setY(i, at.getY(i) + z ** 2 * .22); else at.setXYZ(i, at.getX(i), at.getY(i) + z * .16, z * 1.22); }
    rim.computeVertexNormals();
    const seams = [0, PI / 3, -PI / 3].map((a) => put(piece(new THREE.TorusGeometry(.715, .022, 8, 40, PI).scale(1, .80, 1), oil), 0, .12, 0, 0, a, 0));
    return onTop(s, group(piece(turned(dome(.70, .56, .10)), oil), piece(rim, oil), ...seams), -.07, .10);
  },
  chefhat: (s) => {
    const white: Ink = { color: "#fbfaf4", shade: "#a8a498", hatch: .4 }, puff = turned([[.66, .34], [.90, .48], [1.02, .72], [1.0, .96], [.80, 1.14], [.42, 1.20], [1e-4, 1.18]], 96), at = puff.getAttribute("position");
    for (let i = 0; i < at.count; i++) { const a = Math.atan2(at.getZ(i), at.getX(i)), k = 1 + .045 * sin(a * 13) + .03 * sin(a * 5 + 1); at.setXYZ(i, at.getX(i) * k, at.getY(i) + .03 * sin(a * 3), at.getZ(i) * k); }
    puff.computeVertexNormals();
    return onTop(s, group(piece(puff, white), piece(turned([[.66, 0], [.70, 0], [.70, .42], [.66, .42]]), white)), -.12, .06);
  },
  beret: (s) => {
    const felt: Ink = { color: "#c22f3c", shade: "#641019", hatch: .35 }, top = turned([[.60, .0], [.66, .07], [1.0, .12], [1.16, .22], [1.08, .33], [.70, .41], [.2, .44], [1e-4, .44]]), at = top.getAttribute("position");
    // Pulled down over one side.
    for (let i = 0; i < at.count; i++) if (at.getY(i) > .1) at.setXYZ(i, at.getX(i) + .16, at.getY(i) - max(0, at.getX(i)) * .20, at.getZ(i));
    top.computeVertexNormals();
    return onTop(s, group(piece(top, felt), put(piece(new THREE.CylinderGeometry(.035, .045, .13, 12), felt), .14, .47, 0, 0, 0, -.2), put(piece(new THREE.CylinderGeometry(.635, .635, .09, 40, 1, true), { color: "#2b2b30", shade: "#131316", hatch: .3 }), 0, .035, 0)), -.10, .05);
  },
  earmuffs: (s) => {
    const y = s.eye.y + .02, top = s.y + s.h + .10, w = s.w + .10, points = Array.from({ length: 25 }, (_, i) => { const a = PI * i / 24; return V(cos(a) * w, y + sin(a) ** .55 * (top - y), .02); }), fur: Ink = { color: "#f3ead6", shade: "#a4947a", hatch: .5 };
    const cup = () => { const ball = new THREE.IcosahedronGeometry(.43, 5), b = ball.getAttribute("position"); for (let i = 0; i < b.count; i++) { const p = V(b.getX(i), b.getY(i), b.getZ(i)), k = 1 + .07 * sin(p.x * 31 + p.y * 17) * sin(p.y * 29 + 1) + .05 * sin(p.z * 37 + p.x * 11); b.setXYZ(i, p.x * k * .62, p.y * k, p.z * k); } const one = mergeVertices(ball.deleteAttribute("uv").deleteAttribute("normal"), 1e-4); one.computeVertexNormals(); return one; };
    return group(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, .05, 10), { color: "#3f6fa8", shade: "#1b3557", hatch: .2 }), ...[-1, 1].map((side) => put(piece(cup(), fur), side * (s.w + .10), y, .02)));
  },
  partyhat: (s) => {
    const card: Ink = { color: "#27a79c", shade: "#0f5852", hatch: .25 }, tall = 1.12, r = .50, colours = ["#f4c531", "#ef6f9d", "#f6efdf"], spots: Piece[] = [];
    for (let i = 0; i < 16; i++) { const up = .12 + (i % 4) * .235, a = i * 2.4, out = r * (1 - up) + .012, color = colours[i % 3]; const one = piece(new THREE.CircleGeometry(.082 - up * .03, 18), { color, shade: color, hatch: 0 }, lineMaterial({ width: .01 })); one.position.set(sin(a) * out, up * tall, cos(a) * out); one.rotation.set(-Math.atan(r / tall), a, 0, "YXZ"); spots.push(one); }
    const fluff = new THREE.IcosahedronGeometry(.15, 3), b = fluff.getAttribute("position");
    for (let i = 0; i < b.count; i++) { const p = V(b.getX(i), b.getY(i), b.getZ(i)), k = 1 + .18 * sin(p.x * 50) * sin(p.y * 47) * sin(p.z * 43); b.setXYZ(i, p.x * k, p.y * k, p.z * k); }
    return onTop(s, group(piece(new THREE.ConeGeometry(r, tall, 48, 1, true).translate(0, tall / 2, 0), card), ...spots, put(piece(fluff, { color: "#ef6f9d", shade: "#8c2f52", hatch: 0 }), 0, tall + .04, 0)), -.16, .05, .10);
  },
  wig: (s) => {
    const hair: Ink = { color: "#f1ead8", shade: "#a1967c", hatch: .5 }, top = s.y + s.h, roll = (long: number, r: number) => piece(new THREE.CapsuleGeometry(r, long, 8, 18), hair), parts: Piece[] = [];
    parts.push(put(piece(new THREE.SphereGeometry(1, 40, 20, 0, PI * 2, 0, PI / 2).scale(s.w * .98, .26, s.d * 1.0), hair), 0, top - .10, -.02));
    // Curls along the front, and rows of them down each side.
    for (let i = -2; i <= 2; i++) parts.push(put(roll(.10, .13), i * s.w * .36, top - .05 - abs(i) * .035, front(s, i * s.w * .30, top - .22) * .92, 0, 0, PI / 2));
    for (const side of [-1, 1]) for (let row = 0; row < 4; row++) for (const z of [-.42, .12]) parts.push(put(roll(.26, .125), side * (s.w + .015), top - .24 - row * .245, z * s.d / .84, PI / 2, 0, 0));
    return group(...parts);
  },
  bowtie: (s) => {
    const silk: Ink = { color: "#1f8f63", shade: "#0b4830", hatch: .25 }, y = s.neck + .06, wing = (side: number) => cut((p) => { p.moveTo(side * .05, .07); p.quadraticCurveTo(side * .24, .16, side * .42, .23); p.quadraticCurveTo(side * .47, 0, side * .42, -.23); p.quadraticCurveTo(side * .24, -.16, side * .05, -.07); p.closePath(); }, .07, .025);
    const spot = (x: number, up: number) => put(piece(new THREE.CircleGeometry(.032, 14), { color: "#f6efdf", shade: "#f6efdf", hatch: 0 }, lineMaterial({ width: .01 })), x, up, .101), spots = [-1, 1].flatMap((side) => [[.18, .04], [.29, -.07], [.33, .10], [.21, -.09]].map(([x, up]) => spot(side * x, up)));
    return group(piece(new THREE.TubeGeometry(round(s, y, .01, .02), 90, .042, 8, true), silk), pinned(s, group(piece(wing(-1), silk), piece(wing(1), silk), put(piece(new RoundedBoxGeometry(.15, .18, .15, 3, .04), silk), 0, 0, .05), ...spots), 0, y - .01, .03));
  },
  strawhat: (s) => {
    const straw: Ink = { color: "#ecca7c", shade: "#93712c", hatch: .6, strokes: 34 }, rim = turned([[.58, .02], [1.05, .03], [1.36, -.03], [1.38, .01], [1.06, .08], [.60, .08]], 72), at = rim.getAttribute("position");
    for (let i = 0; i < at.count; i++) { const a = Math.atan2(at.getZ(i), at.getX(i)), far = Math.hypot(at.getX(i), at.getZ(i)); at.setY(i, at.getY(i) + max(0, far - .62) * (.10 * sin(a * 2 + .6) + .05 * sin(a * 5))); }
    rim.computeVertexNormals();
    return onTop(s, group(piece(rim, straw), piece(turned([[.62, .04], [.60, .32], ...dome(.60, .18, .33)]), straw), put(piece(new THREE.CylinderGeometry(.618, .632, .15, 48, 1, true), { color: "#3c7a4b", shade: "#193d22", hatch: .3 }), 0, .15, 0)), -.10, .06);
  },
  visor: (s) => {
    const y = s.y + s.h - (s.round > .6 ? .30 : .24), green: Ink = { color: "#22a45a", shade: "#0c5029", hatch: .1, shine: .9 };
    return group(piece(ribbonRound(s, y, .10), { color: "#17613a", shade: "#08301a", hatch: .3 }), put(piece(peak(s.w * .80, .92, .20), green), 0, y - .02, front(s, s.w * .5, y) - .06, .10));
  },
  antenna: (s) => {
    const y = s.eye.y + .10, top = s.y + s.h + .08, w = s.w + .06, points = Array.from({ length: 25 }, (_, i) => { const a = PI * i / 24; return V(cos(a) * w, y + sin(a) ** .5 * (top - y), .02); });
    const spring = Array.from({ length: 61 }, (_, i) => V(cos(i / 60 * PI * 8) * .075, i / 60 * .26, sin(i / 60 * PI * 8) * .075)), mast = group(piece(new THREE.CylinderGeometry(.11, .15, .10, 24), BLACK), put(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spring), 120, .022, 8), STEEL), 0, .05, 0), put(piece(new THREE.CylinderGeometry(.022, .03, .62, 12), STEEL), 0, .60, 0), put(piece(new THREE.SphereGeometry(.12, 24, 18), { color: "#e2483b", shade: "#7a1d15", hatch: 0, shine: .9 }), 0, .96, 0));
    return group(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, .055, 10), STEEL), ...[-1, 1].map((side) => put(piece(new RoundedBoxGeometry(.10, .30, .24, 3, .04), BLACK), side * (s.w + .05), y - .04, .02)), put(mast, s.w * .34, top, .02, 0, 0, -.14));
  },
  crown: (s) => {
    const gold: Ink = { color: "#f0bf3a", shade: "#8a6212", hatch: .15, shine: .9 }, velvet: Ink = { color: "#8c1f3f", shade: "#420a1c", hatch: .35 }, fur: Ink = { color: "#fbf7ec", shade: "#aca28e", hatch: .3 }, points = 8, r = .74, parts: Piece[] = [];
    const wall = turned([[r, .10], [r, .30], [r + .07, .50], [r + .03, .50], [r - .05, .30], [r - .05, .10]], points * 12), at = wall.getAttribute("position");
    // The top edge goes up to a point eight times round, and leans out as it does.
    for (let i = 0; i < at.count; i++) if (at.getY(i) > .4) { const a = Math.atan2(at.getX(i), at.getZ(i)), up = abs(((a / (PI * 2) * points) % 1 + 1) % 1 - .5) * 2, k = 1 + up * .05; at.setXYZ(i, at.getX(i) * k, .38 + up ** 1.3 * .36, at.getZ(i) * k); }
    wall.computeVertexNormals();
    parts.push(piece(turned(dome(r - .07, .50, .18)), velvet), piece(wall, gold), put(piece(new THREE.TorusGeometry(r + .02, .105, 14, 64).rotateX(PI / 2), fur), 0, .07, 0));
    for (let i = 0; i < points; i++) {
      const a = i / points * PI * 2, b = a + PI / points, gem = ["#2f7fd6", "#27a06a"][i % 2];
      parts.push(put(piece(new THREE.SphereGeometry(.068, 16, 12), fur), sin(a) * (r + .11), .78, cos(a) * (r + .11)), put(piece(new THREE.OctahedronGeometry(.085, 1).scale(1, 1, .5), { color: gem, shade: "#12324f", hatch: 0, shine: 1 }), sin(b) * (r + .015), .30, cos(b) * (r + .015), 0, b));
      // Ermine's got little black tails in it.
      for (const [turn, y] of [[.12, .10], [.52, .04]]) { const c = a + turn; parts.push(put(piece(new THREE.CapsuleGeometry(.017, .05, 4, 8), BLACK, lineMaterial({ width: .01 })), sin(c) * (r + .122), y, cos(c) * (r + .122))); }
    }
    return onTop(s, group(...parts), -.13, .06);
  },
  monocle: (s) => {
    const gold: Ink = { color: "#f0bf3a", shade: "#8a6212", hatch: .1, shine: .8 }, x = s.eye.x, y = s.eye.y, z = front(s, x, y) + .06, r = .31, low = s.neck - .02, side = s.w * .90;
    const chain = new THREE.CatmullRomCurve3([V(x + r * .8, y - r * .6, z), V(x + r + .06, y - .46, z - .02), V(side - .02, (y + low) / 2 - .12, front(s, side, (y + low) / 2) + .06), V(side - .10, low - .16, front(s, side - .10, low - .16) + .03), V(side - .26, low, front(s, side - .26, low) + .03)]);
    return group(put(piece(new THREE.TorusGeometry(r, .042, 12, 44), gold), x, y, z), piece(new THREE.TubeGeometry(chain, 60, .020, 8), gold), put(piece(new THREE.SphereGeometry(.05, 14, 10), gold), side - .26, low, front(s, side - .26, low) + .03));
  },
  helmet: (s) => {
    const steel: Ink = { color: "#6f7a45", shade: "#333a1b", hatch: .45 }, web: Ink = { color: "#b9ab7c", shade: "#695f3d", hatch: .3 }, yellow: Ink = { color: "#f7cf1d", shade: "#8f740a", hatch: 0 }, r = 1.10;
    const pot = turned([[r * 1.13, -.10], [r * 1.16, -.07], [r * 1.05, .02], ...dome(r, .70, .06, 14)], 64), at = pot.getAttribute("position"), k = max(.86, s.d / s.w * 1.1);
    // It comes down a bit further at the back than over the eyes, and goes out to the corners of a square head.
    for (let i = 0; i < at.count; i++) { const x = at.getX(i), z = at.getZ(i), low = max(0, .3 - at.getY(i)), out = s.round > .6 ? 1 : 1 + .13 * sin(Math.atan2(z, x) * 2) ** 2; at.setXYZ(i, x * out, at.getY(i) + low * min(0, z) * .24, z * k * out); }
    pot.computeVertexNormals();
    // The sign: a yellow disc with a dot and three blades.
    const blade = (turn: number) => put(piece(cut((p) => { const a = PI / 6; p.moveTo(sin(-a) * .075, cos(a) * .075); p.lineTo(sin(-a) * .205, cos(a) * .205); p.absarc(0, 0, .205, PI / 2 + a, PI / 2 - a, true); p.lineTo(sin(a) * .075, cos(a) * .075); p.absarc(0, 0, .075, PI / 2 - a, PI / 2 + a, false); }, .006, .002), BLACK, lineMaterial({ width: .01 })), 0, 0, .03, 0, 0, turn);
    const sign = group(piece(new THREE.CylinderGeometry(.255, .255, .04, 40).rotateX(PI / 2), yellow), put(piece(new THREE.CylinderGeometry(.042, .042, .02, 20).rotateX(PI / 2), BLACK, lineMaterial({ width: .01 })), 0, 0, .03), blade(PI), blade(PI / 3), blade(-PI / 3));
    // Nobody'd done the strap up.
    const strap = (side: number) => { const x = side * (s.w + .035), top = s.y + s.h - .10, points = [V(x * .94, top, .10), V(x, top - .30, .12), V(x, top - .62, .16), V(x + side * .02, top - .86, .10)]; return piece(ribbon(new THREE.CatmullRomCurve3(points).getPoints(16), .05), web); };
    return group(onTop(s, group(piece(pot, steel), put(sign, 0, .34, r * k * .93, -.50)), -.07, .13), strap(-1), strap(1));
  },
  nightcap: (s) => {
    const cream: Ink = { color: "#f8f1e0", shade: "#a99f8a", hatch: .3 }, berry: Ink = { color: "#c2476a", shade: "#5f1830", hatch: .3 }, bands = 9, slices = 8, around = 40, parts: Piece[] = [];
    // Up off the head, over, and down one side.
    const line = new THREE.CatmullRomCurve3([V(0, .02, 0), V(.04, .40, 0), V(.26, .80, .06), V(.72, .98, .18), V(1.14, .74, .32), V(1.34, .30, .42), V(1.38, -.10, .46)]);
    const ring = (t: number) => { const c = line.getPointAt(min(1, t)), way = line.getTangentAt(min(1, t)), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), way), r = .80 * (1 - t) ** 1.25 + .06; return { c, q, r }; };
    for (let b = 0; b < bands; b++) {
      const at: number[] = [], index: number[] = [];
      for (let i = 0; i <= slices; i++) { const { c, q, r } = ring((b + i / slices) / bands); for (let k = 0; k < around; k++) { const a = k / around * PI * 2, p = V(cos(a) * r, 0, sin(a) * r).applyQuaternion(q).add(c); at.push(p.x, p.y, p.z); } }
      for (let i = 0; i < slices; i++) for (let k = 0; k < around; k++) { const a = i * around + k, n = i * around + (k + 1) % around; index.push(a, a + around, n, n, a + around, n + around); }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
      parts.push(piece(geometry, b % 2 ? cream : berry));
    }
    const fluff = new THREE.IcosahedronGeometry(.25, 3), f = fluff.getAttribute("position");
    for (let i = 0; i < f.count; i++) { const p = V(f.getX(i), f.getY(i), f.getZ(i)), k = 1 + .13 * sin(p.x * 40) * sin(p.y * 37) * sin(p.z * 43); f.setXYZ(i, p.x * k, p.y * k, p.z * k); }
    const bobble = mergeVertices(fluff.deleteAttribute("uv").deleteAttribute("normal"), 1e-4);
    bobble.computeVertexNormals();
    return onTop(s, group(...parts, put(piece(new THREE.TorusGeometry(.80, .12, 14, 60).rotateX(PI / 2), cream), 0, .04, 0), put(piece(bobble, cream), 1.39, -.30, .47)), -.06, .12);
  },
};

/* A flat strip that follows a line, `half` as wide on each side of it, standing up. */
function ribbon(points: THREE.Vector3[], half: number, closed = false) {
  const at: number[] = [], index: number[] = [], n = points.length, thick = .035;
  points.forEach((p, i) => {
    const a = points[closed ? (i - 1 + n) % n : max(0, i - 1)], b = points[closed ? (i + 1) % n : min(n - 1, i + 1)], along = b.clone().sub(a).normalize(), out = V(p.x, 0, p.z * 1.6).normalize(), up = V(0, 0, 0).crossVectors(out, along).normalize();
    if (up.y < 0) up.negate();
    for (const [u, o] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const q = p.clone().addScaledVector(up, u * half).addScaledVector(out, o * thick); at.push(q.x, q.y, q.z); }
  });
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4, c = ((i + 1) % n) * 4 + (k + 1) % 4, d = ((i + 1) % n) * 4 + k; index.push(a, b, c, a, c, d); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Whichever way it was wound, it should face out.
  const p = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  if (normal.getX(3) * p.getX(3) + normal.getZ(3) * p.getZ(3) < 0) { for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]]; geometry.setIndex(index); geometry.computeVertexNormals(); }
  return geometry;
}
const ribbonRound = (s: Shape, y: number, half: number) => ribbon(round(s, y, .01).getPoints(72).slice(0, 72), half, true);

/* Dresses someone. Most of it rides on the body, and a wristband goes on the arm. */
export function dress({ root, bones, meshes }: { root: THREE.Object3D; bones: Record<string, THREE.Object3D>; meshes: THREE.Mesh[] }, body: Body, wearing: string[]) {
  const base = bones.body;
  root.updateWorldMatrix(true, true);
  const s: Shape = { ...SHAPES[body], skin: skinOf(body, root, meshes.filter((mesh) => mesh.visible && !/face|ink|beret/.test((mesh.material as THREE.Material).name))) };
  for (const name of wearing) {
    const made = MAKE[name]?.(s, body);
    if (!made) continue;
    const bone = made.userData.bone ? bones[made.userData.bone] : null;
    if (bone) { bone.add(made); continue; }
    // Everything's described from their own seat, and the body bone starts partway up and turned.
    const holder = new THREE.Group();
    holder.add(made);
    holder.applyMatrix4(base.matrixWorld.clone().invert().multiply(root.matrixWorld));
    base.add(holder);
  }
}
