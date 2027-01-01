import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BLACK, drawing, INK, inkMaterial, lineMaterial, outline, PLAIN } from "./ink";
import { canvasTexture } from "./props";
import { piece, put, turned } from "./wear";

/* The room: a desk and a bad lamp over it, in a dark that's mostly ink. */
export const TABLE = 5.2, FLOOR = -5.2, WALL = 14, LAMP = { y: 6.6, z: 0 };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/* How dark it is from each moment on, in seconds, while the light's failing. */
const FAILING = [[0, .55], [.22, 0], [.6, .75], [.95, .15], [1.3, .9], [2.6, .8], [2.9, .93], [4.1, .35], [4.4, .85], [4.75, 0]];
/* A bare wall: nothing on it but its own edges. */
function bare(w: number, h: number) {
  const T = 64;
  return canvasTexture(w * T, h * T, (p) => { p.fillStyle = "#ffffff"; p.fillRect(0, 0, w * T, h * T); p.strokeStyle = INK; p.lineWidth = 7; p.strokeRect(1, 1, w * T - 2, h * T - 2); });
}

export class Room extends THREE.Group {
  readonly lamp = new THREE.Group();
  readonly light = new THREE.SpotLight("#ffffff", 1, 0, 1.12, .05, 0);
  private bulb: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private inside: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private swing = 0;
  private push = 0;
  private flick = { until: 0, next: 3 };
  private fails: number | null = null;
  private bad = 0;
  /* How dark it is for as long as something keeps it that way. */
  dim = 0;
  private dimmed = 0;

  constructor() {
    super();
    const wall = (w: number, h: number) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inkMaterial({ ...PLAIN, strokes: 9, map: bare(w, h), chalk: 1 })); mesh.receiveShadow = true; this.add(mesh); return mesh; };
    const high = 20, mid = FLOOR + high / 2;
    for (const way of [1, -1]) {
      put(wall(WALL * 2, high), 0, mid, -WALL * way, 0, way > 0 ? 0 : Math.PI);
      put(wall(WALL * 2, high), -WALL * way, mid, 0, 0, Math.PI / 2 * way);
      put(wall(WALL * 2, WALL * 2), 0, mid - high / 2 * way, 0, -Math.PI / 2 * way);
    }

    // The desk: mage-table's, cut down to four.
    const wood = inkMaterial({ ...PLAIN, strokes: 15 }), pen = lineMaterial({ width: 3, wobble: .3 }), thick = .5, leg = .85;
    const part = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => { const mesh = new THREE.Mesh(geometry, wood); mesh.position.set(x, y, z); mesh.receiveShadow = mesh.castShadow = true; outline(mesh, pen); this.add(mesh); };
    part(new RoundedBoxGeometry(TABLE * 2, thick, TABLE * 2, 4, .07), 0, -thick / 2, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) part(new RoundedBoxGeometry(leg, -FLOOR - thick, leg, 3, .04), x * (TABLE - .8), (FLOOR - thick) / 2, z * (TABLE - .8));

    // One tin shade on a long wire.
    const shade = turned([[.12, .62], [.14, .44], [.29, .34], [1.02, -.10]], 60), plain = (color: string, side: THREE.Side) => new THREE.Mesh(shade, new THREE.MeshBasicMaterial({ color, side, toneMapped: false }));
    const outside = plain("#141414", THREE.FrontSide);
    this.inside = plain("#ffffff", THREE.BackSide);
    outline(outside as unknown as THREE.Mesh, lineMaterial({ width: 2.6, color: "#8d8a83" }));
    this.bulb = new THREE.Mesh(new THREE.SphereGeometry(.21, 22, 16), new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }));
    this.bulb.position.y = -.05;
    const wire = piece(new THREE.CylinderGeometry(.03, .03, 8, 8), BLACK);
    wire.castShadow = false;
    this.lamp.scale.setScalar(1.35);
    this.lamp.add(outside, this.inside, this.bulb, put(wire, 0, 4.6, 0));
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(4096, 4096);
    this.light.shadow.bias = -.0009;
    this.light.shadow.normalBias = .035;
    this.light.shadow.camera.near = 1;
    this.light.shadow.camera.far = 26;
    this.add(this.lamp, this.light, this.light.target);
  }

  /* The light goes: a few bad dips, almost nothing for a while, and then it catches again. */
  fail() { this.fails = 0; }
  /* It stutters, for this many seconds. */
  stutter(seconds: number) { this.bad = seconds; }
  /* Something hit the lamp, or the air in the room moved. */
  shove(by: number) { this.push += by; }

  /* Gives how bright the lamp is, for the noise it makes. */
  update(now: number, dt: number) {
    this.push = THREE.MathUtils.damp(this.push, 0, .55, dt);
    this.swing = Math.sin(now * 2.05) * (.03 + this.push);
    const sway = Math.sin(now * 1.37 + 1) * (.02 + this.push * .4);
    this.lamp.rotation.set(sway * .5, 0, this.swing * .5);
    this.lamp.position.set(this.swing * 1.6, LAMP.y, LAMP.z + sway * 1.2);
    // It shines from a little higher than it hangs, or hats would be in the dark.
    this.light.position.set(this.swing * 1.6, LAMP.y + 2.6, LAMP.z + sway * 1.2);
    this.light.target.position.set(this.swing * -.8, 0, LAMP.z + sway * -.6);
    // A steady hum, a dip now and then, and every so often a bad moment.
    if (now > this.flick.next) { this.flick.until = now + .12 + Math.random() * .5; this.flick.next = now + 3 + Math.random() * 9; }
    let dark = 0;
    if (this.fails !== null) { this.fails += dt; dark = FAILING.findLast(([at]) => this.fails! >= at)![1]; if (this.fails > FAILING.at(-1)![0]) this.fails = null; }
    this.dimmed = THREE.MathUtils.damp(this.dimmed, this.dim, 7, dt);
    dark = Math.max(dark, this.dimmed);
    this.bad = Math.max(0, this.bad - dt);
    const bad = (dark > .3 && this.dimmed < .3) || (this.bad > 0 && Math.sin(now * 97) + Math.sin(now * 61) > -.3) || (now < this.flick.until && Math.sin(now * 71) + Math.sin(now * 43) > .1), power = (bad ? .35 : 1) * (.98 + Math.sin(now * 13) * .012) * (1 - dark);
    drawing.power.value = power;
    drawing.out.value = dark;
    this.light.intensity = 1;
    this.inside.material.color.set(bad ? "#8d8a83" : "#e4e1d9").multiplyScalar(1 - dark * .8);
    this.bulb.material.color.set(bad ? "#a9a69e" : "#ffffff").multiplyScalar(1 - dark * .6);
    return power;
  }
}
