import * as THREE from "three";

/* Faces are drawn, not modelled. At rest each is exactly its avatar's: two ink blocks for eyes, and a mouth only if it
   has one. Expressions bend those blocks and add a plain line, and never anything else. */
export type Eyes = "open" | "happy" | "shut" | "wide" | "narrow" | "squeeze" | "down" | "sad" | "side";
export type Mouth = "none" | "small" | "flat" | "frown" | "wavy";
export interface Look { eyes: Eyes; mouth: Mouth; brow?: "none" | "up" | "angry" | "worried" | "one" }

export interface FaceStyle {
  /* Where the eyes sit on the sheet, from its middle, and their size. All in shares of the sheet's height. */
  eye: { apart: number; y: number; w: number; h: number };
  /* Without a mouth they're deadpan: no mouth, no brows, ever. */
  mouth?: { y: number; size: number };
  aspect: number;
  /* What only some of them have: a paler patch the face sits in, pink cheeks, and a small smile that's always there. */
  mask?: string;
  cheeks?: string;
  smile?: boolean;
}

const SIZE = 512, INK = "#141414";

const DEADPAN: Partial<Record<Eyes, Eyes>> = { shut: "shut", squeeze: "shut", happy: "shut", wide: "wide", down: "down", side: "side" };

export class Face {
  readonly texture: THREE.CanvasTexture;
  private pen: CanvasRenderingContext2D;
  private key = "";
  private w: number;
  readonly style: FaceStyle;
  constructor(style: FaceStyle) {
    this.style = style;
    const canvas = document.createElement("canvas");
    this.w = canvas.width = Math.round(SIZE * style.aspect);
    canvas.height = SIZE;
    this.pen = canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    // Models count their sheets from the top.
    this.texture.flipY = false;
  }

  /* `lids` closes the eyes from 0 to 1, `jaw` opens the mouth, and x/y is where the eyes look. */
  draw(look: Look, lids = 0, jaw = 0, x = 0, y = 0) {
    const q = (n: number, steps: number) => Math.round(n * steps) / steps;
    const now = [look.eyes, look.mouth, look.brow, q(lids, 5), q(jaw, 6), q(x, 14), q(y, 14)].join("|");
    if (now === this.key) return;
    this.key = now;
    const { pen: p, style: s, w } = this, h = SIZE;
    p.clearRect(0, 0, w, h);
    p.save();
    p.translate(w / 2, h / 2);
    p.scale(h, h);
    p.lineCap = "square";
    p.lineJoin = "round";
    if (s.mask) this.mask(s.mask);
    if (s.cheeks) this.cheeks(s.cheeks);
    for (const side of [-1, 1]) {
      p.save();
      p.translate(side * s.eye.apart, s.eye.y);
      this.eye(look, side, lids, x, y);
      p.restore();
    }
    if (s.mouth) {
    this.brows(look);
    p.save();
    p.translate(0, s.mouth.y);
    p.scale(s.mouth.size, s.mouth.size);
    this.mouth(look.mouth, jaw);
    p.restore();
    }
    p.restore();
    this.texture.needsUpdate = true;
  }

  private line(width: number, color = INK) { this.pen.lineWidth = width; this.pen.strokeStyle = color; }
  private arc(points: [number, number][]) {
    const p = this.pen;
    p.beginPath();
    p.moveTo(...points[0]);
    for (let i = 1; i < points.length - 1; i += 2) p.quadraticCurveTo(...points[i], ...points[i + 1]);
    p.stroke();
  }

  /* The avatar's patch: ten of its pixels wide, eight tall, with the corners stepped off. */
  private mask(color: string) {
    const p = this.pen, u = this.style.eye.w;
    p.beginPath();
    [[-3, -4], [3, -4], [4, -3], [5, -2], [5, 2], [4, 3], [3, 4], [-3, 4], [-4, 3], [-5, 2], [-5, -2], [-4, -3]].forEach(([x, y], i) => p[i ? "lineTo" : "moveTo"](x * u, y * u));
    p.closePath();
    p.fillStyle = p.strokeStyle = color;
    p.lineWidth = u * .5;
    p.fill();
    p.stroke();
  }
  private cheeks(color: string) {
    const p = this.pen, u = this.style.eye.w;
    p.fillStyle = color;
    for (const side of [-1, 1]) { p.beginPath(); p.roundRect(side * 4 * u - u, .06 * u, u * 2, u, u * .15); p.fill(); }
  }
  private bar(w: number, h: number) {
    const p = this.pen;
    p.beginPath();
    p.roundRect(-w / 2, -h / 2, w, h, w * .1);
  }
  private eye(look: Look, side: number, lids: number, x: number, y: number) {
    const { pen: p, style: s } = this;
    // Someone deadpan only ever widens, narrows or shuts their eyes.
    const { w, h } = s.eye, kind = s.mouth ? look.eyes : DEADPAN[look.eyes] ?? "open", thick = w * .24;
    this.line(thick);
    const arch = (lift: number) => this.arc([[-w * .62, lift * h * .16], [0, -lift * h * .30], [w * .62, lift * h * .16]]);
    if (kind === "happy") return arch(1);
    if (kind === "shut" || lids > .85) return this.arc([[-w * .5, h * .1], [0, h * .1], [w * .5, h * .1]]);
    if (kind === "squeeze") return this.arc([[-side * -w * .5, -h * .24], [side * w * -.1, -h * .02], [-side * w * .5, 0], [side * w * -.1, h * .02], [side * w * .5, h * .24]]);
    const tall = kind === "wide" ? 1.3 : kind === "narrow" ? .56 : kind === "down" ? .52 : kind === "sad" ? .92 : 1;
    const open = tall * (1 - lids), eh = h * open, ew = w * (kind === "wide" ? 1.12 : 1);
    const dx = (kind === "side" ? .22 : x * .20) * w, dy = y * .14 * h + (kind === "down" ? h * .12 : 0);
    p.save();
    p.translate(dx, dy);
    if (kind === "sad" || kind === "narrow" || kind === "down") {
      // A lid cut across the top: sloping out when sad, in when cross, level when bored.
      const slope = kind === "sad" ? .20 : kind === "narrow" ? -.13 : 0;
      p.beginPath();
      p.moveTo(-w, -eh / 2 + (side < 0 ? slope : -slope) * h * .6);
      p.lineTo(w, -eh / 2 + (side < 0 ? -slope : slope) * h * .6);
      p.lineTo(w, h); p.lineTo(-w, h);
      p.clip();
    }
    p.save();
    this.bar(ew, kind === "narrow" || kind === "down" ? h * .9 : eh);
    p.clip();
    p.fillStyle = INK;
    p.fillRect(-w, -h, w * 2, h * 2);
    p.restore();
    p.restore();
  }

  private brows(look: Look) {
    const { style: s } = this, kind = look.brow ?? "none";
    if (kind === "none") return;
    const { w, h, apart } = s.eye, y = s.eye.y - h * .84;
    this.line(w * .17);
    for (const side of [-1, 1]) {
      const cx = side * apart, tilt = kind === "angry" ? .16 : kind === "worried" ? -.16 : 0;
      const lift = kind === "up" ? -h * .12 : kind === "one" && side > 0 ? -h * .2 : kind === "angry" ? h * .14 : 0;
      this.arc([[cx - side * w * .55, y + lift + tilt * h], [cx, y + lift - h * (kind === "angry" ? .0 : .09)], [cx + side * w * .55, y + lift - tilt * h]]);
    }
  }

  /* Drawn in a unit about as wide as a wide smile. */
  private mouth(kind: Mouth, jaw: number) {
    const p = this.pen;
    this.line(.11);
    // Talking is a small block that opens and shuts.
    if (jaw > .12) { p.fillStyle = INK; p.beginPath(); p.roundRect(-.2, -.06, .4, .1 + .36 * jaw, .05); return p.fill(); }
    if (kind === "none") return this.style.smile ? this.ownSmile() : undefined;
    if (kind === "small") return this.arc([[-.14, .03], [0, .03], [.14, .03]]);
    if (kind === "flat") return this.arc([[-.32, .03], [0, .03], [.32, .03]]);
    if (kind === "frown") return this.arc([[-.34, .14], [0, -.16], [.34, .14]]);
    return this.arc([[-.48, .04], [-.32, -.18], [-.16, .02], [0, .22], [.16, .02], [.32, -.18], [.48, .04]]);
  }

  /* The avatar's own mouth, in its pixels: two across the bottom and one up at each end. */
  private ownSmile() {
    const p = this.pen, { y, size } = this.style.mouth!, u = this.style.eye.w / size, top = (this.style.eye.w - y) / size;
    p.fillStyle = INK;
    p.beginPath();
    p.rect(-2 * u, top, u, u); p.rect(u, top, u, u); p.rect(-u, top + u, 2 * u, u);
    p.fill();
  }
}
