import * as THREE from "three";
import { canvasTexture } from "./props";

/* What comes out of the end of something as it goes off, drawn: a star and its light, there and gone. */
export class Burst extends THREE.Group {
  private light = new THREE.PointLight("#ffe9b0", 0, 0, 0);
  private star = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: star(), transparent: true, depthWrite: false, toneMapped: false }));
  constructor() { super(); this.star.visible = false; this.star.raycast = () => {}; this.add(this.light, this.star); }
  at(at: THREE.Vector3, size = 1, bright = 3) {
    this.light.position.copy(at); this.star.position.copy(at);
    this.light.intensity = bright;
    this.star.rotation.z = Math.random() * 6;
    this.star.scale.setScalar(size);
    this.star.visible = true;
  }
  update(dt: number, camera: THREE.Camera) {
    this.light.intensity = THREE.MathUtils.damp(this.light.intensity, 0, 22, dt);
    if (this.star.visible) { this.star.quaternion.copy(camera.quaternion); this.star.scale.multiplyScalar(1 + dt * 4); if (this.light.intensity < .55) this.star.visible = false; }
  }
}
function star() {
  return canvasTexture(256, 256, (p) => {
    p.translate(128, 128);
    const star = (r: number, color: string) => { p.fillStyle = color; p.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, l = i % 2 ? r * .45 : r * (.75 + (i * 37 % 10) / 40); p.lineTo(Math.cos(a) * l, Math.sin(a) * l); } p.closePath(); p.fill(); };
    star(126, "#141414"); star(112, "#ffffff");
  });
}
