import * as THREE from "three";
import type { Mark } from "./acting";

/* The little drawings that jump out of someone's head. */
const SIZE = 256, INK = "#141414";
const made = new Map<Mark, THREE.CanvasTexture>();
export function markTexture(mark: Mark) {
  const known = made.get(mark);
  if (known) return known;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const p = canvas.getContext("2d")!;
  p.translate(SIZE / 2, SIZE / 2);
  p.lineCap = p.lineJoin = "round";
  const stroke = (path: () => void, fill: string, width = 13) => {
    p.beginPath(); path(); p.strokeStyle = "#fff"; p.lineWidth = width + 16; p.stroke();
    p.beginPath(); path(); p.strokeStyle = INK; p.lineWidth = width; p.stroke();
    if (fill) { p.beginPath(); path(); p.fillStyle = fill; p.fill(); }
  };
  const word = (text: string, size: number, tilt = 0) => {
    p.rotate(tilt);
    p.font = `700 ${size}px "Geist Mono", ui-monospace, monospace`;
    p.textAlign = "center"; p.textBaseline = "middle";
    p.strokeStyle = "#fff"; p.lineWidth = 26; p.strokeText(text, 0, 0);
    p.fillStyle = INK; p.fillText(text, 0, 0);
  };
  if (mark === "!") { stroke(() => { p.moveTo(-26, -96); p.quadraticCurveTo(4, -110, 30, -92); p.lineTo(12, 26); p.lineTo(-10, 28); p.closePath(); }, "#e8770c", 11); stroke(() => p.arc(0, 78, 19, 0, 7), "#e8770c", 11); }
  else if (mark === "?") word("?", 210, .1);
  else if (mark === "...") for (const x of [-68, 0, 68]) stroke(() => p.arc(x, 0, 17, 0, 7), INK, 4);
  else if (mark === "anger") for (let i = 0; i < 4; i++) { p.rotate(Math.PI / 2); stroke(() => { p.moveTo(18, 78); p.quadraticCurveTo(22, 22, 78, 18); }, "", 19); p.strokeStyle = "#d92d20"; p.lineWidth = 11; p.beginPath(); p.moveTo(18, 78); p.quadraticCurveTo(22, 22, 78, 18); p.stroke(); }
  else { for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .2, r = i % 2 ? 106 : 78; stroke(() => { p.moveTo(Math.cos(a) * 44, Math.sin(a) * 44); p.lineTo(Math.cos(a) * r, Math.sin(a) * r); }, "", i % 2 ? 9 : 13); } }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  made.set(mark, texture);
  return texture;
}
