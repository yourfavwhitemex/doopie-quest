// Pixel VFX spritesheets (PVFX Foundry, CC0) played as camera-facing sprites.
import * as THREE from 'three';
import { VFX } from './data/vfx.js';
import { assetUrl } from './assets.js';

const texCache = new Map();
const loader = new THREE.TextureLoader();
function sheet(key) {
  if (!texCache.has(key)) {
    const t = loader.load(assetUrl(VFX[key].sheet));
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    texCache.set(key, t);
  }
  return texCache.get(key);
}
export function preloadVfx() { for (const k of Object.keys(VFX)) sheet(k); }

export class Vfx {
  constructor(parent, pixel = 0.035) { this.parent = parent; this.pixel = pixel; this.live = []; }
  // Plays an effect anchored (by its pivot) at pos. opts: scale, duration (seconds, for loops), follow (Object3D), offset
  play(key, pos, opts = {}) {
    const d = VFX[key]; if (!d) return null;
    const base = sheet(key);
    const t = base.clone(); t.needsUpdate = true;
    const [w, h] = d.size, cols = 8, rows = Math.ceil(d.frames / cols);
    t.repeat.set(1 / cols, 1 / rows);
    const mat = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: opts.depthTest ?? true });
    const sp = new THREE.Sprite(mat);
    const s = (opts.scale || 1) * this.pixel;
    sp.scale.set(w * s, h * s, 1);
    sp.center.set(d.pivot[0] / w, 1 - d.pivot[1] / h);
    sp.position.copy(pos); sp.renderOrder = 20;
    this.parent.add(sp);
    const fx = { sp, t, d, rows, frame: -1, time: 0, life: opts.duration ?? (d.loop ? 1.5 : Infinity), follow: opts.follow, offset: opts.offset || new THREE.Vector3(), persistent: !!opts.persistent };
    this.setFrame(fx, 0); this.live.push(fx);
    return fx;
  }
  setFrame(fx, f) {
    if (f === fx.frame) return; fx.frame = f;
    const col = f % 8, row = Math.floor(f / 8);
    fx.t.offset.set(col / 8, 1 - (row + 1) / fx.rows);
  }
  stop(fx) { if (!fx) return; fx.life = 0; }
  update(dt) {
    for (const fx of [...this.live]) {
      fx.time += dt;
      const f = Math.floor(fx.time * 1000 / fx.d.ms);
      const done = fx.d.loop ? (!fx.persistent && fx.time > fx.life) || fx.life <= 0 : f >= fx.d.frames || fx.life <= 0;
      if (done) { this.parent.remove(fx.sp); fx.sp.material.dispose(); fx.t.dispose(); this.live.splice(this.live.indexOf(fx), 1); continue; }
      this.setFrame(fx, fx.d.loop ? f % fx.d.frames : Math.min(f, fx.d.frames - 1));
      if (fx.follow) fx.sp.position.copy(fx.follow.position).add(fx.offset);
    }
  }
  clear() { for (const fx of this.live) { this.parent.remove(fx.sp); } this.live = []; }
}
