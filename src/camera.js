// Overhead follow camera: orthographic, pitched ~60 degrees down, north always up.
import * as THREE from 'three';

export class CameraRig {
  constructor() {
    this.pitch = THREE.MathUtils.degToRad(60);
    this.viewH = 15;            // world units visible vertically (keeps character scale consistent)
    this.mode = 'ortho';
    this.ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.5, 260);
    this.persp = new THREE.PerspectiveCamera(24, 1, 0.5, 400);
    this.camera = this.ortho;
    this.target = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.aspect = 1;
  }
  setMode(mode) { this.mode = mode; this.camera = mode === 'persp' ? this.persp : this.ortho; this.resize(this.w, this.h); }
  resize(w, h) {
    this.w = w; this.h = h; this.aspect = w / h;
    // Portrait screens keep at least ~12 world units of width visible.
    const vh = Math.max(this.viewH, 12 / this.aspect);
    this.curViewH = vh;
    const o = this.ortho; o.top = vh / 2; o.bottom = -vh / 2; o.left = -vh / 2 * this.aspect; o.right = vh / 2 * this.aspect; o.updateProjectionMatrix();
    this.persp.aspect = this.aspect;
    this.persp.updateProjectionMatrix();
  }
  snap(p) { this.target.copy(p); this.goal.copy(p); this.apply(); }
  follow(p, dt) {
    this.goal.copy(p);
    const k = 1 - Math.exp(-dt * 6);
    this.target.lerp(this.goal, k);
    this.apply();
  }
  apply() {
    const dist = this.mode === 'persp' ? (this.curViewH / 2) / Math.tan(THREE.MathUtils.degToRad(12)) : 80;
    const off = new THREE.Vector3(0, Math.sin(this.pitch), Math.cos(this.pitch)).multiplyScalar(dist);
    const look = this.target.clone().add(new THREE.Vector3(0, 0.7, 0));
    // Pixel snap: move the orthographic camera only in whole game pixels so the world never shimmers.
    if (this.mode !== 'persp' && this.texelRows) {
      const tx = this.curViewH / this.texelRows;
      const up = new THREE.Vector3(0, Math.cos(this.pitch), -Math.sin(this.pitch));
      const u = look.dot(up), x = look.x;
      look.x += Math.round(x / tx) * tx - x;
      look.addScaledVector(up, Math.round(u / tx) * tx - u);
    }
    this.camera.position.copy(look).add(off);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(look);
  }
}
