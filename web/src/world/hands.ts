import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CHARACTERS, type Body } from "./cast";
import { inkMaterial, lineMaterial, outline } from "./ink";

/* Your own hands: short, smooth, and no fingers. One lies along z with the end it holds things with at the middle. */
const ROUND = .20, BACK = .155, LONG = .24;
function paw() {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; points.push(new THREE.Vector2(Math.sin(a) * ROUND, -Math.cos(a) * ROUND)); }
  for (let i = 1; i < 14; i++) { const t = i / 14; points.push(new THREE.Vector2(THREE.MathUtils.lerp(ROUND, BACK, t * t * (3 - 2 * t)), t * LONG)); }
  for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; points.push(new THREE.Vector2(Math.cos(a) * BACK, LONG + Math.sin(a) * BACK)); }
  const lathe = new THREE.LatheGeometry(points, 40);
  lathe.deleteAttribute("uv");
  lathe.deleteAttribute("normal");
  const geometry = mergeVertices(lathe.rotateX(Math.PI / 2), 1e-4);
  geometry.computeVertexNormals();
  return geometry;
}
let shape: THREE.BufferGeometry | null = null;
function skin(geometry: THREE.BufferGeometry, body: Body) {
  const mesh = new THREE.Mesh(geometry, inkMaterial(CHARACTERS[body].body));
  // It casts a shadow but takes none, or your cards would keep it dark all game.
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  outline(mesh, lineMaterial(CHARACTERS[body].line));
  return mesh;
}
/* A smooth tube with round ends, from one point to another. */
function tube(from: THREE.Vector3, to: THREE.Vector3, wide: number, body: Body) {
  const mesh = skin(new THREE.CapsuleGeometry(wide, from.distanceTo(to), 14, 28), body);
  mesh.position.lerpVectors(from, to, .5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  return mesh;
}
const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function makeHand(body: Body) {
  shape ??= paw();
  const root = new THREE.Group();
  root.add(skin(shape, body), tube(at(-.12, .02, .12), at(-.19, .03, -.10), .072, body));
  return root;
}
