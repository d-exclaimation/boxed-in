import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Emote, EmoteName } from "./acting";
import { Face, type FaceStyle } from "./face";
import { INK, inkMaterial, lineMaterial, outline, type Ink } from "./ink";

/* What each character is made of. Their shapes come from Blender (see `models/`), and their colours from their avatars. */
export interface Character {
  body: Ink;
  face: FaceStyle;
  /* Extra pieces by the name of their material. */
  parts?: Record<string, Ink>;
  arms: boolean;
  /* The line round them, if it isn't plain ink. */
  line?: { width: number; color: string; wobble: number };
  /* How they do things differently from everyone else. */
  acts?: Partial<Record<EmoteName, Partial<Emote>>>;
  /* Hangs in the air instead of sitting. */
  floats?: boolean;
  /* How far up the head is, and how far they are across from the middle, for what goes around them. */
  tall: number;
  wide: number;
  /* How much of them is below the table. */
  seat: number;
  scale: number;
}
/* Faces are measured off the avatars, one of their pixels at a time: eyes are the same blocks in the same place. */
const BLOCK: FaceStyle = { eye: { apart: .60, y: 0, w: .29, h: .32 }, aspect: 2 };
const PUFF: FaceStyle = { eye: { apart: .35, y: 0, w: .14, h: .28 }, mouth: { y: .27, size: .19 }, aspect: 1.4 };
/* Claude's family don't react with their faces. Whatever happens, it's their arms or their whole body. */
const DEADPAN: Character["acts"] = {
  cast: { hand: "show", squash: 0, lean: 0 }, respond: { hand: "show", mark: undefined, hop: .05, squash: 0, lean: .16 }, bigCast: { hand: "show", hop: 0, lean: 0, ms: 2600 }, smug: { hand: "rest", lean: 0, tip: 0, ms: 1200 },
  countered: { hand: "rest", mark: undefined, shake: 0, lean: .12, squash: 0 }, attack: { hand: "point", lean: .06, squash: 0 },
  targeted: { hand: "block", mark: undefined, lean: 0, squash: .05 }, hit: { hand: "block", mark: undefined, shake: 0, lean: 0, squash: .30 }, bigHit: { hand: "block", mark: undefined, shake: 0, lean: 0, tip: 0, squash: .55, ms: 2200 },
  lost: { mark: undefined, lean: .08, squash: 0 }, mourning: { hand: "rest", lean: .14, tip: 0, squash: 0 }, gotIt: { hand: "rest", hop: .05 }, myTurn: { hop: .06, squash: 0, mark: undefined },
  laugh: { hand: "rest", shake: 0, hop: .05 }, angry: { mark: undefined, shake: 0, lean: .14, pound: .08 }, sad: { lean: .34, sink: .34 }, worried: { hand: "block", sway: .05 }, shocked: { mark: undefined, hop: .16 }, happy: { hand: "rest", sway: .08 }, bored: { hand: "rest" }, sorry: { hand: "rest", tip: 0 }, proud: { hand: "rest", lean: -.05 },
  ask: { hand: "gesture", tip: .06 }, talk: { hand: "gesture" }, cheer: { hand: "cheer", hop: .08 }, winner: { hand: "cheer", hop: .1 }, hello: { hand: "wave", tip: 0 },
};
/* Which body someone has says what they run on: orange for Claude Code, blue for Codex. */
export type Body = "claude" | "dots";
export const CHARACTERS: Record<Body, Character> = {
  claude: {
    body: { color: "#fa7a2a", shade: "#c9480f", cel: "#ff9c55" }, line: { width: 2.3, color: "#2a0d04", wobble: .1 }, arms: true, tall: 3.3, wide: 1.0, seat: 1.0, scale: 1,
    face: BLOCK, acts: DEADPAN,
  },
  dots: {
    body: { color: "#2f80ff", shade: "#1f57ad", hatch: .35 }, arms: false, tall: 2.1, wide: 1.25, seat: -.36, scale: 1.12,
    face: PUFF,
  },
};

const loader = new GLTFLoader();
export const loadModel = (name: string) => loader.loadAsync(`/models/${name}.glb`).then((gltf) => gltf.scene);

export type Bones = Record<string, THREE.Bone>;
export interface Model { root: THREE.Group; bones: Bones; rest: Map<string, THREE.Quaternion>; meshes: THREE.Mesh[] }

/* Swaps a model's plain materials for ink, and gives everything its line. */
export function inkModel(root: THREE.Group, inks: Record<string, Ink>, pen: { width?: number; color?: string; wobble?: number } = {}): Model & { sheet?: THREE.Mesh } {
  const bones: Bones = {}, meshes: THREE.Mesh[] = [];
  let sheet: THREE.Mesh | undefined;
  root.traverse((node) => {
    // A bone that shares its name with a mesh comes back with a number after it.
    if ((node as THREE.Bone).isBone) bones[node.name.replace(/_\d+$/, "")] = node as THREE.Bone;
    if ((node as THREE.Mesh).isMesh) meshes.push(node as THREE.Mesh);
  });
  const line = lineMaterial(pen);
  meshes.forEach((mesh) => {
    const name = (mesh.material as THREE.Material).name;
    mesh.frustumCulled = false;
    if (name === "ink") { mesh.material = new THREE.MeshBasicMaterial({ color: INK, toneMapped: false }); return; }
    if (name === "face") { sheet = mesh; return; }
    mesh.material = inkMaterial(inks[name]);
    mesh.castShadow = mesh.receiveShadow = true;
    outline(mesh, line);
  });
  const rest = new Map(Object.entries(bones).map(([name, bone]) => [name, bone.quaternion.clone()]));
  return { root, bones, rest, meshes, sheet };
}

export async function loadCharacter(name: Body) {
  const who = CHARACTERS[name];
  const root = await loadModel(name);
  // Dots' own beret stays home: everyone wears what's theirs.
  root.traverse((node) => { if (((node as THREE.Mesh).material as THREE.Material | undefined)?.name === "beret") node.visible = false; });
  const model = inkModel(root, { body: who.body, ...who.parts }, who.line);
  const face = new Face(who.face);
  if (model.sheet) {
    const material = inkMaterial({ map: face.texture, transparent: true, hatch: 0, chalk: 1 });
    Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
    model.sheet.material = material;
    model.sheet.receiveShadow = true;
  }
  face.draw({ eyes: "open", mouth: "none" });
  return { ...model, face, who };
}
