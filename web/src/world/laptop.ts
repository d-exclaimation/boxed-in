import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BLACK, GREY, INK, lineMaterial, PLAIN } from "./ink";
import { canvasTexture } from "./props";
import { piece, put } from "./wear";

/* A thick old laptop, open. It's as wide as x, and its screen looks along z at whoever it's in front of. */
const WIDE = 1.92, DEEP = 1.38, THICK = .27, TALL = 1.36, BACK = .26;
const GLASS = { w: 1.56, h: 1.04, up: .73 }, PX = 1024, PY = Math.round(PX * GLASS.h / GLASS.w);
export class Laptop extends THREE.Group {
  /* How far back its lid leans. */
  static readonly LEAN = BACK;
  /* Where a hand holds it, and where it types. */
  readonly side = new THREE.Vector3(WIDE / 2 - .04, THICK * .6, .30);
  readonly keys = new THREE.Vector3(.18, THICK + .1, .12);
  readonly edge = new THREE.Vector3(WIDE / 2 + .12, THICK * .5, -.42);
  readonly beside = new THREE.Vector3(WIDE / 2 + .52, THICK + .62, -.78);
  private canvas = document.createElement("canvas");
  private texture: THREE.CanvasTexture;
  private glass: THREE.Mesh;
  private drawn = "";
  private board: THREE.MeshBasicMaterial;
  constructor() {
    super();
    const bold = lineMaterial({ width: 2.3, wobble: .3 }), thin = lineMaterial({ width: 1.5, wobble: .2 });
    this.add(put(piece(new RoundedBoxGeometry(WIDE, THICK, DEEP, 3, .045), GREY, bold), 0, THICK / 2, 0));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(WIDE - .24, .74), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTexture(1024, 452, (p) => {
      p.strokeStyle = INK; p.lineWidth = 5; p.fillStyle = "#f4f3ef";
      const rows = [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.7], [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.2], [1.8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.9], [2.3, 1, 1, 1, 1, 1, 1, 1, 1, 2.4], [1.2, 1.2, 1.2, 5.5, 1.2, 1.2, 1.2]];
      rows.forEach((row, y) => { const all = row.reduce((a, b) => a + b, 0), gap = 9; let x = 8; for (const w of row) { const wide = w / all * (1008 - gap * (row.length - 1)); p.fillRect(x, 8 + y * 88, wide, 76); p.strokeRect(x, 8 + y * 88, wide, 76); x += wide + gap; } });
    }) }));
    board.rotation.x = -Math.PI / 2; board.position.set(0, THICK + .004, -.16);
    this.board = board.material;
    this.add(board, put(piece(new RoundedBoxGeometry(.46, .025, .26, 2, .01), PLAIN, thin), 0, THICK, .46));
    // The lid turns on its back edge.
    const lid = new THREE.Group();
    lid.position.set(0, THICK - .02, -DEEP / 2 + .05); lid.rotation.x = -BACK;
    lid.add(put(piece(new RoundedBoxGeometry(WIDE, TALL, .13, 3, .045), GREY, bold), 0, TALL / 2 + .02, -.05), put(piece(new RoundedBoxGeometry(GLASS.w + .1, GLASS.h + .1, .03, 2, .012), BLACK, thin), 0, GLASS.up, .01));
    for (const x of [-1, 1]) this.add(put(piece(new THREE.CylinderGeometry(.06, .06, .3, 14).rotateZ(Math.PI / 2), BLACK, thin), x * .62, THICK, -DEEP / 2 + .05));
    this.canvas.width = PX; this.canvas.height = PY;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8;
    this.glass = put(new THREE.Mesh(new THREE.PlaneGeometry(GLASS.w, GLASS.h), new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false })), 0, GLASS.up, .03) as THREE.Mesh;
    lid.add(this.glass);
    this.add(lid);
    this.traverse((node) => { node.raycast = () => {}; });
    this.show(null);
  }
  /* What's on it, with one of the lines lit up, or only that there's something, for anyone who can't read it from where they are. */
  show(lines: string[] | null, lit = 0, off = false) {
    const key = JSON.stringify([lines, lit, off]);
    if (key === this.drawn) return;
    this.drawn = key;
    const p = this.canvas.getContext("2d")!, row = PY / 9.6, top = row * .3;
    p.fillStyle = "#0c0c0c"; p.fillRect(0, 0, PX, PY);
    if (!off) for (let i = 0; i < (lines?.length ?? 8); i++) {
      const y = top + i * row;
      if (lit === i + 1) { p.fillStyle = "#f4f3ef"; p.fillRect(0, y, PX, row); }
      p.fillStyle = lit === i + 1 ? "#0c0c0c" : "#f4f3ef";
      if (lines) { p.font = `600 ${row * .56}px "Geist Mono", Menlo, monospace`; p.textBaseline = "middle"; p.fillText(String(i + 1), 34, y + row * .54); p.fillText(lines[i], 104, y + row * .54, PX - 130); continue; }
      let x = 34;
      for (let n = 0; n < 9 + i * 5 % 7; n++) { const w = 14 + (n * 37 + i * 53) % 46; p.fillRect(x, y + row * .32, w, row * .38); x += w + 13; if (x > PX - 90) break; }
    }
    this.texture.needsUpdate = true;
  }
  /* Its keys are only as bright as the room is. */
  dim(dark: number) { this.board.color.setScalar(1 - dark * .92); }
  /* The corners of its screen, top left and bottom right, wherever it is. */
  corners() { this.updateWorldMatrix(true, true); return [[-1, 1], [1, -1]].map(([x, y]) => this.glass.localToWorld(new THREE.Vector3(x * GLASS.w / 2, y * GLASS.h / 2, 0))) as [THREE.Vector3, THREE.Vector3]; }
  /* The middle of its screen, from where it stands. */
  static readonly EYE = new THREE.Vector3(0, THICK - .02 + GLASS.up * Math.cos(BACK), -DEEP / 2 + .05 - GLASS.up * Math.sin(BACK));
}
