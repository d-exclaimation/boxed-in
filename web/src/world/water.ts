import * as THREE from "three";
import { drawing, NOISE } from "./ink";
import { FLOOR, TABLE, WALL } from "./room";

/* Water, drawn: black with white pen on it. What's standing in the room, what comes down on someone, and what runs through it. */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), CEILING = 14.6, SEATS = 4;
/* How high it stands for how full the room is. It's slow round the table, and quick once it's over it. */
const HIGH: [number, number][] = [[0, FLOOR - .05], [4, -4.5], [15, -3.4], [40, -1.75], [70, -.62], [78, .25], [90, 1], [100, 1.7]];
/* Over everybody's head, and yours. */
export const OVER = 6.6;
function height(full: number) {
  const i = Math.max(1, HIGH.findIndex(([at]) => at >= full)), [a, low] = HIGH[i - 1], [b, high] = HIGH[i];
  return low + (high - low) * THREE.MathUtils.clamp((full - a) / (b - a), 0, 1);
}
/* A few drawings a second, like everything else that moves by hand. */
const DRAWN = 12;

export class Water extends THREE.Group {
  private top: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private to = HIGH[0][1];
  /* It can come down on all of them at once, so there's one of these each. */
  private falls: { stream: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>; spill: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>; pouring: { at: THREE.Vector3; from: number; long: number; head: number; next: number; mine: boolean } | null }[];
  private drops: THREE.InstancedMesh;
  private lines: THREE.InstancedMesh;
  private flying = Array.from({ length: 120 }, () => ({ at: V(0, -99, 0), way: V(0, 0, 0), big: 1 }));
  private bolts = new Bolts();
  private time = performance.now() / 1000;

  constructor() {
    super();
    this.top = new THREE.Mesh(new THREE.PlaneGeometry(WALL * 2, WALL * 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { time: { value: 0 }, boil: drawing.boil, line: drawing.line, out_: drawing.out, seats: { value: Array.from({ length: SEATS }, () => new THREE.Vector2(99, 99)) }, drops: { value: Array.from({ length: SEATS }, () => new THREE.Vector3(0, 0, -1)) }, y: { value: 0 } },
      vertexShader: `varying vec3 at; void main() { at = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }`,
      fragmentShader: `
varying vec3 at; uniform float time, boil, line, out_, y; uniform vec2 seats[${SEATS}]; uniform vec3 drops[${SEATS}];
${NOISE}
float pen(float n, float wide) { float w = fwidth(n); return 1. - smoothstep(w * wide * .5 * line, w * (wide * .5 * line + 1.), abs(fract(n) - .5)); }
/* Rings going out from something standing in it. */
float rings(float away, float reach, float push) { return smoothstep(0., .06, away) * step(away, reach) * pen(away * 1.5 - time * push + inkNoise(vec3(at.xz * 1.4, boil)) * .35, 1.5) * clamp(1. - away / reach, 0., 1.); }
void main() {
  vec2 p = at.xz;
  float n = inkNoise(vec3(p * vec2(.34, .62), time * .22)) + .3 * inkNoise(vec3(p * vec2(.8, 1.4) + 9., time * .35));
  // Long broken strokes, never a whole line.
  float broken = smoothstep(.52, .64, inkNoise(vec3(p.x * .7 + 3., p.y * 2.3, time * .3)));
  float ink = pen(n * 3.1, 1.3) * broken;
  for (int i = 0; i < ${SEATS}; i++) ink = max(ink, rings(length(p - seats[i]) - 1.35, 1.5, .5));
  // Up against the walls, the legs, and the edge of the table while it's level with it.
  vec2 leg = abs(abs(p) - ${(TABLE - .8).toFixed(2)}); float legs = max(leg.x, leg.y) - .45, wall = ${WALL.toFixed(1)} - max(abs(p.x), abs(p.y)), side = max(abs(p.x), abs(p.y)) - ${TABLE.toFixed(2)};
  if (y < -.5) ink = max(ink, rings(legs, .9, .4)); else if (y < .02) ink = max(ink, rings(side, 1., .4));
  ink = max(ink, rings(wall, 1.3, .3) * .8);
  for (int i = 0; i < ${SEATS}; i++) { vec3 drop = drops[i]; if (drop.z < 0.) continue; float r = length(p - drop.xy), front = drop.z * 5.; ink = max(ink, pen(r * 1.3 - drop.z * 6.5, 2.2) * smoothstep(front, front - 1.2, r) * smoothstep(3.2, 1.4, drop.z)); }
  float far = smoothstep(6., 15., length(p));
  vec3 color = mix(vec3(.012), vec3(mix(.92, .34, far)) * (1. - out_ * .7), ink);
  gl_FragColor = vec4(color, max(.80, ink));
  #include <colorspace_fragment>
}`,
    }));
    this.top.rotation.x = -Math.PI / 2;
    this.top.renderOrder = 2;
    const falling = (thin: number, fast: number) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { time: { value: 0 }, thin: { value: thin }, fast: { value: fast }, share: { value: 0 }, high: { value: 1 } },
      vertexShader: `varying vec2 at; uniform float high; void main() { at = vec2(uv.x, uv.y * high); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
varying vec2 at; uniform float time, thin, fast, share;
${NOISE}
void main() {
  // Strokes that run down it, each at its own speed.
  float s = at.x * thin, lane = floor(s), own = inkHash(vec3(lane, 3., 1.));
  float run = inkNoise(vec3(lane * 7.3, at.y * (.16 + own * .16) + time * fast * (.75 + own * .5), 2.));
  float wide = (run - (1. - share * .72)) * 1.9, away = abs(fract(s) - .5);
  if (wide < away - .10 || share <= 0.) discard;
  gl_FragColor = vec4(vec3(wide > away ? .95 : .01), 1.);
  #include <colorspace_fragment>
}`,
    });
    this.falls = Array.from({ length: SEATS }, () => ({ stream: new THREE.Mesh(new THREE.CylinderGeometry(.92, 1.12, 1, 40, 1, true), falling(26, 3.4)), spill: new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.75, 1, 40, 1, true), falling(34, 1.7)), pouring: null }));
    const falls = this.falls.flatMap(({ stream, spill }) => [stream, spill]);
    const ball = new THREE.SphereGeometry(.1, 8, 6);
    this.drops = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), this.flying.length);
    this.lines = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: "#0a0a0a", side: THREE.BackSide, toneMapped: false }), this.flying.length);
    for (const one of [...falls, this.drops, this.lines]) { one.frustumCulled = false; one.visible = false; one.renderOrder = 3; }
    this.add(this.top, ...falls, this.drops, this.lines, this.bolts);
    this.reset();
  }
  reset() { this.fill(0, true); this.bolts.stop(); this.falls.forEach((one) => { one.pouring = null; one.stream.visible = one.spill.visible = false; }); this.drops.visible = this.lines.visible = false; this.sit([]); this.flying.forEach((one) => one.at.set(0, -99, 0)); }
  /* Whoever's sat in it. */
  sit(all: THREE.Vector3[]) { const { seats } = this.top.material.uniforms; for (let i = 0; i < SEATS; i++) seats.value[i].set(all[i]?.x ?? 99, all[i]?.z ?? 99); }
  /* How full the room is, from nothing to a hundred. */
  fill(full: number, now = false) { this.to = height(full); if (now) this.top.position.y = this.to; }
  drown() { this.to = OVER; }
  /* How fast it gets there. It's slow unless something's making it. */
  haste = .75;
  get y() { return this.top.position.y; }

  /* It comes down on someone's head for a while. On your own, it's all round you. */
  pour(at: THREE.Vector3, head: number, seconds: number, mine: boolean) {
    const i = Math.max(0, this.falls.findIndex((one) => !one.pouring));
    this.falls[i].pouring = { at: at.clone(), from: this.time, long: seconds, head, next: 0, mine };
    this.top.material.uniforms.drops.value[i].set(at.x, at.z, 0);
  }
  shock(paths: () => [THREE.Vector3, THREE.Vector3][], seconds: number) { this.bolts.start(paths, seconds); }

  update(dt: number, camera: THREE.Camera) {
    // By the clock, so it lasts as long as it's meant to however fast it's being drawn.
    this.time = performance.now() / 1000;
    const { top } = this, drawn = Math.floor(this.time * DRAWN) / DRAWN, { uniforms } = top.material;
    // It keeps coming up for a while after it's stopped coming in.
    top.position.y += (this.to - top.position.y) * (1 - Math.exp(-this.haste * dt));
    top.visible = top.position.y > FLOOR - .02;
    uniforms.time.value = drawn; uniforms.y.value = top.position.y;
    this.falls.forEach((fall, i) => this.fall(fall, uniforms.drops.value[i], drawn, dt, camera));
    this.drip(dt);
    this.bolts.update(this.time, camera);
  }
  private fall(fall: Water["falls"][number], drop: THREE.Vector3, drawn: number, dt: number, camera: THREE.Camera) {
    const { stream, spill, pouring } = fall;
    if (drop.z >= 0) { drop.z += dt; if (drop.z > 3.3 && !pouring) drop.z = -1; else if (drop.z > 1.6 && pouring) drop.z = 0; }
    if (!pouring) return;
    const s = this.time - pouring.from, end = pouring.long, share = Math.min(1, s / .22) * THREE.MathUtils.clamp((end - s) / .9, 0, 1), { mine, head, at } = pouring, floor = Math.max(FLOOR, this.y);
    const reach = mine ? floor : head, from = Math.max(reach, CEILING - s * 46), tail = s > end - .5 ? CEILING - (s - end + .5) * 26 : CEILING, high = Math.max(.01, tail - from), wide = mine ? 2.1 : 1;
    stream.material.uniforms.thin.value = mine ? 110 : 26;
    stream.visible = s < end; stream.position.set(at.x, from + high / 2, at.z); stream.scale.set(wide, high, wide);
    spill.visible = s > .26 && s < end && !mine; spill.position.set(at.x, (head + floor) / 2, at.z); spill.scale.set(1, Math.max(.01, head - floor), 1);
    for (const one of [stream, spill]) Object.assign(one.material.uniforms.time, { value: drawn }), Object.assign(one.material.uniforms.share, { value: share * (one === spill ? .62 : mine ? .66 : 1) }), Object.assign(one.material.uniforms.high, { value: one.scale.y });
    if (s > .26 && s < end - .3 && this.time > pouring.next) { pouring.next = this.time + .035; for (let i = 0; i < 2; i++) this.fling(mine ? camera.localToWorld(V((Math.random() - .5) * 5, -1.6, -4.2)) : V(at.x, head, at.z), mine ? .4 : 1); }
    if (s >= end) fall.pouring = null;
  }
  private fling(at: THREE.Vector3, size: number) {
    const one = this.flying.find((drop) => drop.at.y < -90);
    if (!one) return;
    const a = Math.random() * Math.PI * 2, out = 1.6 + Math.random() * 3.2;
    one.at.copy(at).add(V(Math.cos(a) * .7, 0, Math.sin(a) * .7));
    one.way.set(Math.cos(a) * out, 2.2 + Math.random() * 3.6, Math.sin(a) * out);
    one.big = (.5 + Math.random() * 1.1) * size;
  }
  private drip(dt: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), floor = Math.max(FLOOR, this.y);
    let any = false;
    this.flying.forEach((one, i) => {
      if (one.at.y > -90) {
        any = true;
        one.way.y -= 15 * dt; one.at.addScaledVector(one.way, dt);
        const over = Math.abs(one.at.x) < TABLE && Math.abs(one.at.z) < TABLE && this.y < 0;
        if (one.at.y < (over ? .05 : floor)) one.at.y = -99;
      }
      // Longer the faster it's going.
      const long = 1 + one.way.length() * .10, big = one.at.y < -90 ? 0 : one.big;
      q.setFromUnitVectors(V(0, 1, 0), one.way.clone().normalize());
      this.drops.setMatrixAt(i, m.compose(one.at, q, V(big, big * long, big)));
      this.lines.setMatrixAt(i, m.compose(one.at, q, V(big * 1.5, big * (long + .4), big * 1.5)));
    });
    this.drops.visible = this.lines.visible = any;
    this.drops.instanceMatrix.needsUpdate = this.lines.instanceMatrix.needsUpdate = true;
  }
}

/* Electricity: jagged white with a black edge, drawn again from nothing every time. */
const STEPS = 9, MOST = 48;
class Bolts extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  private paths: (() => [THREE.Vector3, THREE.Vector3][]) | null = null;
  private until = 0;
  private wants = 0;
  private drawn = -1;
  constructor() {
    super(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthTest: true, toneMapped: false }));
    const many = MOST * STEPS * 6 * 2;
    this.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(many * 3), 3));
    this.geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(many * 3), 3));
    this.frustumCulled = false; this.visible = false; this.renderOrder = 4;
  }
  start(paths: () => [THREE.Vector3, THREE.Vector3][], seconds: number) { this.paths = paths; this.wants = seconds; this.until = 0; }
  stop() { this.paths = null; this.visible = false; }
  update(time: number, camera: THREE.Camera) {
    if (!this.paths) return;
    this.until ||= time + this.wants;
    if (time > this.until) return this.stop();
    const frame = Math.floor(time * 16);
    if (frame === this.drawn) return;
    this.drawn = frame;
    // On and off, and never the same twice.
    this.visible = Math.random() > .16;
    const at = this.geometry.getAttribute("position") as THREE.BufferAttribute, color = this.geometry.getAttribute("color") as THREE.BufferAttribute;
    let n = 0;
    const flat = (a: THREE.Vector3, b: THREE.Vector3, wa: THREE.Vector3, wb: THREE.Vector3, tone: number) => { for (const p of [a.clone().add(wa), a.clone().sub(wa), b.clone().add(wb), b.clone().add(wb), a.clone().sub(wa), b.clone().sub(wb)]) { at.setXYZ(n, p.x, p.y, p.z); color.setXYZ(n++, tone, tone, tone); } };
    for (const [from, to] of this.paths().slice(0, MOST)) {
      const long = from.distanceTo(to), points = Array.from({ length: STEPS + 1 }, (_, i) => from.clone().lerp(to, i / STEPS).add(i && i < STEPS ? V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(long * .24) : V(0, 0, 0)));
      const wide = points.map((p, i) => { const see = camera.position.clone().sub(p), way = points[Math.min(STEPS, i + 1)].clone().sub(points[Math.max(0, i - 1)]); return way.cross(see).normalize().multiplyScalar(see.length() * .0042 * (1.25 - i / STEPS * .8)); });
      for (let i = 0; i < STEPS; i++) {
        const back = (p: THREE.Vector3) => p.clone().addScaledVector(p.clone().sub(camera.position).normalize(), .05);
        flat(back(points[i]), back(points[i + 1]), wide[i].clone().multiplyScalar(2.3), wide[i + 1].clone().multiplyScalar(2.3), .005);
        flat(points[i], points[i + 1], wide[i], wide[i + 1], 1);
      }
    }
    this.geometry.setDrawRange(0, n);
    at.needsUpdate = color.needsUpdate = true;
  }
}
