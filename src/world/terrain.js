// Heightfield terrain: real geometry for hills, cliffs, canyon, crater, lake, river and beach.
import * as THREE from 'three';
import { BOUNDS, WATER_LEVEL, PATHS, RIVER, LAKE, CRATER, HILLS, RIDGE, CAVE, TOWN, PLATEAU, R2 } from './layout.js';

// ---------- noise ----------
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z) { return vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.15; }
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

export function distToPolyline(x, z, pts) {
  let best = 1e9, bi = 0, bt = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bi = i; bt = t; }
  }
  return best;
}
export function distToPaths(x, z) {
  let best = 1e9, w = 0;
  for (const p of PATHS) { const d = distToPolyline(x, z, p.pts) - p.width / 2; if (d < best) { best = d; w = p.width; } }
  return best; // <0 means on the path
}

// ---------- height function ----------
export function inCave(x, z, margin = 0) {
  const c = CAVE;
  if (z < c.mouthZ + 2 + margin && z > c.corridorEndZ - 2 && Math.abs(x) < c.corridorHalf + margin) return true;
  if (z < c.tunnel.z0 + margin && z > c.tunnel.z1 - margin && Math.abs(x - c.tunnel.x) < c.tunnel.half + margin) return true;
  return Math.hypot(x - c.chamber.x, z - c.chamber.z) < c.chamber.r + margin;
}
function caveCarveT(x, z) {
  const c = CAVE;
  let d = 1e9;
  if (z < c.mouthZ + 4 && z > c.corridorEndZ - 3) d = Math.abs(x) - c.corridorHalf;
  d = Math.min(d, Math.hypot(x - c.chamber.x, z - c.chamber.z) - c.chamber.r);
  let t = smooth(1.4, -0.2, d) * smooth(c.mouthZ + 6, c.mouthZ + 2, z);
  // Back tunnel to Starfall Plateau
  if (z < c.tunnel.z0 + 2 && z > c.tunnel.z1 - 6) t = Math.max(t, smooth(1.4, -0.2, Math.abs(x - c.tunnel.x) - c.tunnel.half));
  return t;
}

export function heightRaw(x, z, carveCave = true) {
  let h = (fbm(x * 0.06 + 10, z * 0.06 - 4) - 0.5) * 0.9;
  for (const [hx, hz, r, hh] of HILLS) { const d2 = (x - hx) ** 2 + (z - hz) ** 2; h += hh * Math.exp(-d2 / (r * r)); }

  // Border mountains (west, east, north). South opens onto the beach.
  const e = Math.min(x - BOUNDS.minX, BOUNDS.maxX - x, z - BOUNDS.minZ);
  if (e < 18) h += Math.pow((18 - e) / 18, 1.6) * 15 + fbm(x * 0.12, z * 0.12) * 3 * (1 - e / 18);

  // Ridge plateau with a cliff along its southern edge
  const side = smooth(RIDGE.halfWidth + 9, RIDGE.halfWidth, Math.abs(x));
  const cliffZ = RIDGE.cliffZ + (fbm(x * 0.15, 3) - 0.5) * 3;
  const plateau = RIDGE.top * smooth(cliffZ + 1.3, cliffZ - 1.3, z) * side;
  h += plateau + (plateau > 0.5 ? (fbm(x * 0.2, z * 0.2) - 0.5) * 0.5 : 0);

  // Canyon ramp cut into the cliff, leading up to the ridge
  if (z < RIDGE.cliffZ + 4 && z > RIDGE.rampTopZ - 6) {
    const t = smooth(RIDGE.cliffZ + 1, RIDGE.rampTopZ, z);
    const rampH = RIDGE.top * t + 0.05 * Math.sin(z);
    const inside = smooth(RIDGE.canyonHalf + 2.2, RIDGE.canyonHalf, Math.abs(x - 0));
    h = mix(h, rampH, inside * (z < RIDGE.cliffZ + 2 ? 1 : smooth(RIDGE.cliffZ + 4, RIDGE.cliffZ + 2, z)));
  }

  // Northern mountain mass, with the Glimmer Hollow cave carved into it
  const north = smooth(-73, -84, z) * (10 + fbm(x * 0.1, z * 0.1) * 4) * smooth(RIDGE.halfWidth + 30, 0, Math.abs(x) * 0.3);
  h += north;
  // Starfall Plateau: a snowy highland north of the mountain wall
  if (z < PLATEAU.z + 8) h = mix(h, plateauHeight(x, z), smooth(PLATEAU.z + 6, PLATEAU.z - 4, z));
  if (carveCave) { const t = caveCarveT(x, z); if (t > 0) h = mix(h, CAVE.floor + (fbm(x * 0.4, z * 0.4) - 0.5) * 0.15, t); }

  // Flattened town
  const td = Math.hypot(x - TOWN.x, z - TOWN.z);
  h = mix(h, 0.05 + (fbm(x * 0.1, z * 0.1) - 0.5) * 0.08, smooth(TOWN.r, TOWN.r - 9, td));

  // Crater
  const cd = Math.hypot(x - CRATER.x, z - CRATER.z);
  if (cd < CRATER.r + 2.5) {
    const k = cd / CRATER.r;
    h += k < 1 ? -CRATER.depth * (1 - k * k) + 0.35 * smooth(0.6, 1, k) : 0.35 * (1 - smooth(1, 1.4, k));
  }

  // Lake bowl
  const le = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  h = mix(h, -2.6, smooth(1.3, 0.75, le));

  // River channel
  const rd = distToPolyline(x, z, RIVER.pts);
  if (rd < RIVER.width + 4) h = mix(h, -1.9, smooth(RIVER.width + 3, RIVER.width * 0.45, rd));

  // Beach sloping into the sea
  h = mix(h, -3.2, smooth(91, 101, z + (fbm(x * 0.08, 7) - 0.5) * 4));
  return h;
}

export function plateauHeight(x, z) {
  let h = PLATEAU.base + (fbm(x * 0.05 - 3, z * 0.05 + 7) - 0.5) * 1.2;
  for (const [hx, hz, r, hh] of R2.hills) h += hh * Math.exp(-((x - hx) ** 2 + (z - hz) ** 2) / (r * r));
  const e = Math.min(x - BOUNDS.minX, BOUNDS.maxX - x, z - BOUNDS.minZ);
  if (e < 18) h += Math.pow((18 - e) / 18, 1.6) * 14 + fbm(x * 0.12, z * 0.12) * 3 * (1 - e / 18);
  const C = R2.crater, cd = Math.hypot(x - C.x, z - C.z), k = cd / C.r;
  if (k < 1.5) h += k < 1 ? -C.depth * (1 - k * k) + 0.8 * smooth(0.55, 1, k) : 0.8 * (1 - smooth(1, 1.5, k));
  const P = R2.pond, pe = Math.hypot((x - P.x) / P.rx, (z - P.z) / P.rz);
  h = mix(h, PLATEAU.base - 0.35, smooth(1.15, 0.9, pe));
  const O = R2.outpost, od = Math.hypot(x - O.x, z - O.z);
  h = mix(h, PLATEAU.base, smooth(O.r, O.r - 6, od));
  const S = R2.station, sd = Math.max(Math.abs(x - S.x) - 8, Math.abs(z - S.z) - 7);
  h = mix(h, PLATEAU.base, smooth(4, 0, sd));
  const L = R2.launch, ld = Math.hypot(x - L.x, z - L.z);
  h = mix(h, PLATEAU.base + 0.1, smooth(L.r, L.r - 5, ld));
  return h;
}
export function inPond(x, z) { const P = R2.pond; return Math.hypot((x - P.x) / P.rx, (z - P.z) / P.rz) < 1; }

// ---------- sampled grids ----------
export class Terrain {
  constructor() {
    this.res = 0.5;
    this.nx = Math.round((BOUNDS.maxX - BOUNDS.minX) / this.res) + 1;
    this.nz = Math.round((BOUNDS.maxZ - BOUNDS.minZ) / this.res) + 1;
    this.h = new Float32Array(this.nx * this.nz);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++)
      this.h[j * this.nx + i] = heightRaw(BOUNDS.minX + i * this.res, BOUNDS.minZ + j * this.res);
    this.overlays = []; // walkable surfaces above terrain (bridges, docks)
    this.blocked = new Uint8Array(this.nx * this.nz);
    this.slope = new Float32Array(this.nx * this.nz);
    for (let j = 1; j < this.nz - 1; j++) for (let i = 1; i < this.nx - 1; i++) {
      const k = j * this.nx + i;
      const gx = (this.h[k + 1] - this.h[k - 1]) / (2 * this.res);
      const gz = (this.h[k + this.nx] - this.h[k - this.nx]) / (2 * this.res);
      const s = Math.hypot(gx, gz); this.slope[k] = s;
      const zz = BOUNDS.minZ + j * this.res;
      this.blocked[k] = (s > 0.62 || this.h[k] < WATER_LEVEL + 0.1 || this.h[k] > (zz < PLATEAU.z - 4 ? 11.5 : 9.5)) ? 1 : 0;
    }
    for (let i = 0; i < this.nx; i++) { this.blocked[i] = 1; this.blocked[(this.nz - 1) * this.nx + i] = 1; }
    for (let j = 0; j < this.nz; j++) { this.blocked[j * this.nx] = 1; this.blocked[j * this.nx + this.nx - 1] = 1; }
  }
  sample(arr, x, z) {
    const fx = (x - BOUNDS.minX) / this.res, fz = (z - BOUNDS.minZ) / this.res;
    const i = Math.max(0, Math.min(this.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(this.nz - 2, Math.floor(fz)));
    const tx = Math.min(1, Math.max(0, fx - i)), tz = Math.min(1, Math.max(0, fz - j));
    const k = j * this.nx + i;
    const a = arr[k], b = arr[k + 1], c = arr[k + this.nx], d = arr[k + this.nx + 1];
    return mix(mix(a, b, tx), mix(c, d, tx), tz);
  }
  groundHeight(x, z) { return this.sample(this.h, x, z); }
  overlayAt(x, z) {
    for (const o of this.overlays) if (x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1) return o;
    return null;
  }
  // Height the player stands at: bridge/dock decks override the ground.
  heightAt(x, z) { const o = this.overlayAt(x, z); return o ? o.height(x, z) : this.groundHeight(x, z); }
  slopeAt(x, z) { return this.sample(this.slope, x, z); }
  isWalkable(x, z) {
    const o = this.overlayAt(x, z);
    if (o) return o.walkable(x, z);
    const fx = Math.round((x - BOUNDS.minX) / this.res), fz = Math.round((z - BOUNDS.minZ) / this.res);
    if (fx < 0 || fz < 0 || fx >= this.nx || fz >= this.nz) return false;
    return !this.blocked[fz * this.nx + fx];
  }

  buildMesh(material) {
    const step = 1.0;
    const nx = Math.round((BOUNDS.maxX - BOUNDS.minX) / step) + 1, nz = Math.round((BOUNDS.maxZ - BOUNDS.minZ) / step) + 1;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3);
    const C = {
      grass: new THREE.Color('#a8ebbd'), grass2: new THREE.Color('#93e0ad'), forest: new THREE.Color('#86d4a0'),
      path: new THREE.Color('#f7dcc3'), sand: new THREE.Color('#ffd6b3'), wetsand: new THREE.Color('#9edfd6'),
      rock: new THREE.Color('#c4b5ec'), rockDark: new THREE.Color('#ad9be0'), cave: new THREE.Color('#9d8bd0'),
      plaza: new THREE.Color('#f3e4d6'),
      snow: new THREE.Color('#eceaff'), snow2: new THREE.Color('#dce1f7'), snowPath: new THREE.Color('#d8d4f2'),
      ice: new THREE.Color('#bfe9f6'), craterIn: new THREE.Color('#cbbde9'), pad: new THREE.Color('#e9e4f7'),
    };
    const tmp = new THREE.Color();
    // Texture splat weights (layer order matches TERRAIN_LAYERS) kept in step with the colors.
    const NL = 16, wts = new Float32Array(nx * nz * NL), w = new Float32Array(NL), w2 = new Float32Array(NL);
    const lerpW = (arr, L, t) => { if (t <= 0) return; for (let q = 0; q < NL; q++) arr[q] *= (1 - t); arr[L] += t; };
    const LY = { grass: 0, forest: 1, path: 2, sand: 3, plaza: 4, rock: 5, snow: 6, ice: 7, crater: 8, cave: 9, wet: 10, fire: 11, ridge: 12 };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = BOUNDS.minX + i * step, z = BOUNDS.minZ + j * step, k = j * nx + i;
      w.fill(0); w[LY.grass] = 1;
      const h = this.groundHeight(x, z);
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      const s = this.slopeAt(x, z);
      const n = fbm(x * 0.13, z * 0.13);
      tmp.copy(C.grass).lerp(C.grass2, smooth(0.35, 0.75, n));
      if (x < -22 && z < 26) { const t = 0.7 * smooth(-22, -30, x); tmp.lerp(C.forest, t); lerpW(w, LY.forest, t / 0.7 * 0.85); }
      const pd = distToPaths(x, z);
      if (pd < 0.8) { const t = smooth(0.8, -0.6, pd); tmp.lerp(C.path, t); lerpW(w, LY.path, t); }
      if (Math.hypot(x - TOWN.x, z - 72) < 9) { const t = smooth(9, 7, Math.hypot(x - TOWN.x, z - 72)); tmp.lerp(C.plaza, t); lerpW(w, LY.plaza, t); }
      if (h < WATER_LEVEL + 0.75) { const t = smooth(WATER_LEVEL + 0.75, WATER_LEVEL + 0.25, h); tmp.lerp(C.sand, t); lerpW(w, LY.sand, t); }
      if (h < WATER_LEVEL - 0.1) { const t = smooth(WATER_LEVEL - 0.1, WATER_LEVEL - 0.9, h); tmp.lerp(C.wetsand, t); lerpW(w, LY.wet, t); }
      if (s > 0.42 || h > 7.5) { const t = Math.max(smooth(0.42, 0.85, s), smooth(7.5, 9, h)); tmp.lerp(n > 0.5 ? C.rock : C.rockDark, t); lerpW(w, LY.rock, t); }
      else if (h > RIDGE.top - 0.8 && z < RIDGE.cliffZ) { tmp.lerp(C.rock, 0.35); lerpW(w, LY.ridge, 0.8); }
      if (z < PLATEAU.z + 6 && !inCave(x, z, 0.5)) {
        // Snowy plateau palette (blended across the mountain crest)
        const t = smooth(PLATEAU.z + 6, PLATEAU.z - 6, z);
        const sc = new THREE.Color().copy(C.snow).lerp(C.snow2, smooth(0.35, 0.75, n));
        w2.fill(0); w2[LY.snow] = 1;
        if (pd < 0.8) { const q = smooth(0.8, -0.6, pd); sc.lerp(C.snowPath, q); lerpW(w2, LY.path, q * 0.5); } // trodden snow: mostly snow tiles, dithered path
        const cd = Math.hypot(x - R2.crater.x, z - R2.crater.z) / R2.crater.r; if (cd < 1) { const q = smooth(1, 0.6, cd); sc.lerp(C.craterIn, q); lerpW(w2, LY.crater, q); }
        const ld = Math.hypot(x - R2.launch.x, z - (R2.launch.z - 2)); if (ld < 9) lerpW(w2, LY.fire, smooth(9, 5.5, ld) * 0.55);
        if (inPond(x, z)) { sc.copy(C.ice).lerp(new THREE.Color('#d9f4fb'), n * 0.6); w2.fill(0); w2[LY.ice] = 1; }
        if (s > 0.55) { const q = smooth(0.55, 1.0, s) * 0.8; sc.lerp(C.rock, q); lerpW(w2, LY.rock, q); }
        tmp.lerp(sc, t);
        for (let q = 0; q < NL; q++) w[q] = w[q] * (1 - t) + w2[q] * t;
      }
      if (inCave(x, z, 0.5)) { tmp.copy(C.cave).lerp(C.rockDark, n * 0.5); w.fill(0); w[LY.cave] = 1; }
      wts.set(w, k * NL);
      col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
    }
    const idx = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (let a = 0; a < 4; a++) {
      const arr = new Float32Array(nx * nz * 4);
      for (let v = 0; v < nx * nz; v++) for (let c = 0; c < 4; c++) arr[v * 4 + c] = wts[v * NL + a * 4 + c];
      g.setAttribute('aW' + a, new THREE.BufferAttribute(arr, 4));
    }
    g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true; mesh.castShadow = true; mesh.name = 'terrain';
    return mesh;
  }

  // Roof over Glimmer Hollow: the uncarved mountain surface above the carved cave.
  buildCaveRoof(material) {
    const x0 = -14, x1 = 14, z0 = -134, z1 = CAVE.mouthZ - 1.2, step = 0.75;
    const nx = Math.round((x1 - x0) / step) + 1, nz = Math.round((z1 - z0) / step) + 1;
    const pos = [], col = [], idx = [];
    const c1 = new THREE.Color('#c4b5ec'), c2 = new THREE.Color('#ad9be0'), t = new THREE.Color();
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      const carved = heightRaw(x, z, true), full = heightRaw(x, z, false);
      const y = full > carved + 0.3 ? full + 0.06 : carved - 0.4; // hide the roof where nothing is carved
      pos.push(x, y, z);
      t.copy(c1).lerp(c2, fbm(x * 0.2, z * 0.2)); col.push(t.r, t.g, t.b);
    }
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.castShadow = true; m.receiveShadow = true; m.name = 'caveRoof';
    return m;
  }
}
