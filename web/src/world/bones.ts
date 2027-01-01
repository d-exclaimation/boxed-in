import * as THREE from "three";
import type { Model } from "./cast";

/* Moving models by hand. Each bone points along its own y, with its back facing its own z, and curls about its x. */
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), basis = new THREE.Matrix4(), turn = new THREE.Quaternion(), parent = new THREE.Quaternion(), euler = new THREE.Euler();

export function facing(way: THREE.Vector3, back: THREE.Vector3, out = new THREE.Quaternion()) {
  Y.copy(way).normalize();
  X.crossVectors(Y, back).normalize();
  Z.crossVectors(X, Y);
  return out.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
}
/* Points a bone along `way` in the world, with its back towards `back`. */
export function aim(bone: THREE.Object3D, way: THREE.Vector3, back: THREE.Vector3) {
  turnTo(bone, facing(way, back, turn));
}
export function turnTo(bone: THREE.Object3D, world: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(parent);
  bone.quaternion.copy(parent.invert()).multiply(world);
}
const DEG = Math.PI / 180;
/* Turns a bone from how it rests, in degrees. */
export function curl(model: Model, name: string, x: number, y = 0, z = 0) {
  const bone = model.bones[name], rest = model.rest.get(name);
  if (bone && rest) bone.quaternion.copy(rest).multiply(turn.setFromEuler(euler.set(x * DEG, y * DEG, z * DEG)));
}

const S = new THREE.Vector3(), E = new THREE.Vector3(), W = new THREE.Vector3(), D = new THREE.Vector3(), H = new THREE.Vector3();
export interface Limb { upper: THREE.Bone; lower: THREE.Bone; end: THREE.Bone; a: number; b: number }
/* Reaches the wrist to a point, bending at the elbow towards `hint`. Past its length it stretches, like rubber. */
export function reach(limb: Limb, to: THREE.Vector3, hint: THREE.Vector3, back: THREE.Vector3, scale: number, most = 1.9) {
  limb.upper.parent!.updateWorldMatrix(true, false);
  limb.upper.getWorldPosition(S);
  D.subVectors(to, S);
  const full = (limb.a + limb.b) * scale, far = D.length();
  const stretch = Math.min(most, Math.max(1, far / (full * .985)));
  const a = limb.a * scale * stretch, b = limb.b * scale * stretch, d = Math.min(far, (a + b) * .999);
  D.normalize();
  const along = Math.max(-a, Math.min(a, (a * a - b * b + d * d) / (2 * Math.max(d, 1e-4))));
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  H.copy(hint).addScaledVector(D, -hint.dot(D)).normalize();
  E.copy(S).addScaledVector(D, along).addScaledVector(H, out);
  W.copy(S).addScaledVector(D, d);
  limb.lower.position.y = limb.a * stretch;
  limb.end.position.y = limb.b * stretch;
  aim(limb.upper, E.clone().sub(S), back);
  limb.upper.updateWorldMatrix(false, false);
  aim(limb.lower, W.clone().sub(E), back);
  limb.lower.updateWorldMatrix(false, false);
}

/* A value on a spring: it overshoots a little and settles. */
export class Spring {
  v = 0;
  constructor(public x = 0, public stiff = 120, public drag = 14) {}
  to(goal: number, dt: number) {
    // Small steps keep a slow frame from throwing it across the room.
    const steps = Math.ceil(dt / .012);
    for (let i = 0; i < steps; i++) { this.v += ((goal - this.x) * this.stiff - this.v * this.drag) * dt / steps; this.x += this.v * dt / steps; }
    return this.x;
  }
}
export class Spring3 {
  readonly at = new THREE.Vector3();
  private v = new THREE.Vector3();
  private set_ = false;
  constructor(public stiff = 90, public drag = 15) {}
  to(goal: THREE.Vector3, dt: number) {
    if (!this.set_) { this.at.copy(goal); this.set_ = true; }
    const steps = Math.ceil(dt / .012), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.v.x += ((goal.x - this.at.x) * this.stiff - this.v.x * this.drag) * h;
      this.v.y += ((goal.y - this.at.y) * this.stiff - this.v.y * this.drag) * h;
      this.v.z += ((goal.z - this.at.z) * this.stiff - this.v.z * this.drag) * h;
      this.at.addScaledVector(this.v, h);
    }
    return this.at;
  }
}
