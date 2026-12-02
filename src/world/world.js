// Builds the overworld: terrain, water, buildings, props, vegetation, collisions, interactables and occlusion fading.
import * as THREE from 'three';
import { Terrain, fbm, distToPaths, inCave, distToPolyline } from './terrain.js';
import { BOUNDS, WATER_LEVEL, BUILDINGS, TILE, GRASS_PATCHES, TOWN, CAVE, RIVER, LAKE, PATHS, PLATEAU } from './layout.js';
import { toon, makeFadeable } from '../materials.js';
import { prepareEnv, instantiate, ENV, foodEnvId } from '../assets.js';
import { FOODS, FORAGE } from '../data/food.js';
import { buildRegion2, scatterRegion2 } from './region2.js';
import { Vfx } from '../vfx.js';
import { loadLayerArray, applyTerrainTextures, terrainTexture } from '../terrainTextures.js';
import { onMissingReport } from '../assets.js';
import { SIGNS, CHESTS, HIDDEN, NPCS, TRAINERS } from '../data/story.js';
// Size of interactable items (chests, signposts, food to pick up, hidden-item sparkles).
export const ITEM_SCALE = 1.35;

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const COS = Math.cos(Math.PI / 3), SIN = Math.sin(Math.PI / 3); // 60 degree view pitch

// ---------------- Collision ----------------
class Colliders {
  constructor() { this.cell = 8; this.grid = new Map(); }
  key(i, j) { return i * 10007 + j; }
  insert(c, x0, z0, x1, z1) {
    for (let i = Math.floor(x0 / this.cell); i <= Math.floor(x1 / this.cell); i++)
      for (let j = Math.floor(z0 / this.cell); j <= Math.floor(z1 / this.cell); j++) {
        const k = this.key(i, j); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(c);
      }
  }
  addCircle(x, z, r, tag) { const c = { type: 'c', x, z, r, tag }; this.insert(c, x - r, z - r, x + r, z + r); return c; }
  addBox(cx, cz, hw, hd, tag) { const c = { type: 'b', cx, cz, hw, hd, tag }; this.insert(c, cx - hw, cz - hd, cx + hw, cz + hd); return c; }
  remove(c) { c.dead = true; }
  hit(x, z, r, ignore) {
    const k = this.key(Math.floor(x / this.cell), Math.floor(z / this.cell));
    const list = this.grid.get(k); if (!list) return null;
    for (const c of list) {
      if (c.dead || c === ignore || c.disabled) continue;
      if (c.type === 'c') { if ((x - c.x) ** 2 + (z - c.z) ** 2 < (r + c.r) ** 2) return c; }
      else if (Math.abs(x - c.cx) < c.hw + r && Math.abs(z - c.cz) < c.hd + r) return c;
    }
    return null;
  }
}

// ---------------- Instancing (chunked so frustum culling works) ----------------
class Instancer {
  constructor(scene) { this.scene = scene; this.byAsset = new Map(); this.chunk = 32; this.meshes = []; }
  add(id, x, y, z, rot, scale = 1) {
    if (!this.byAsset.has(id)) this.byAsset.set(id, []);
    const rec = { id, x, y, z, rot, scale, fade: 1, target: 1, refs: [] };
    this.byAsset.get(id).push(rec); return rec;
  }
  async build() {
    const M = new THREE.Matrix4(), P = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3();
    for (const [id, recs] of this.byAsset) {
      let prep; try { prep = await prepareEnv(id); } catch { continue; }
      const chunks = new Map();
      for (const r of recs) { const k = Math.floor(r.x / this.chunk) + ':' + Math.floor(r.z / this.chunk); if (!chunks.has(k)) chunks.set(k, []); chunks.get(k).push(r); }
      const fade = !!prep.def.fade;
      for (const list of chunks.values()) {
        for (const part of prep.parts) {
          let geom = part.geometry, mat = part.material;
          if (fade) {
            geom = new THREE.BufferGeometry(); geom.index = part.geometry.index;
            for (const [n, a] of Object.entries(part.geometry.attributes)) geom.setAttribute(n, a);
            geom.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(list.length).fill(1), 1));
            mat = fadeMat(mat);
          }
          const im = new THREE.InstancedMesh(geom, mat, list.length);
          list.forEach((r, i) => {
            Q.setFromAxisAngle(V.set(0, 1, 0), r.rot); Sv.setScalar(r.scale);
            P.compose(V.set(r.x, r.y, r.z), Q, Sv);
            im.setMatrixAt(i, M.multiplyMatrices(P, part.matrix));
            if (fade) r.refs.push([im, i]);
          });
          im.castShadow = !!prep.def.shadow; im.receiveShadow = true;
          im.computeBoundingSphere();
          this.scene.add(im); this.meshes.push(im);
        }
      }
      for (const r of recs) { r.height = prep.size.y * r.scale; r.radius = (prep.radius || 0.5) * r.scale; }
    }
  }
}
const fadeMatCache = new Map();
function fadeMat(m) { if (!fadeMatCache.has(m)) fadeMatCache.set(m, makeFadeable(m, 'instanced')); return fadeMatCache.get(m); }
function setInstFade(rec, v) {
  rec.fade = v;
  for (const [im, i] of rec.refs) { const a = im.geometry.attributes.aFade; a.setX(i, v); a.needsUpdate = true; }
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group(); scene.add(this.root);
    this.colliders = new Colliders();
    this.inst = new Instancer(this.root);
    this.fadeables = [];      // instanced trees etc.
    this.buildings = [];
    this.interactables = [];
    this.sparkles = []; this.foodBobs = []; this.vfx = new Vfx(scene, 0.035);
    this.resGrid = new Map(); // spots vegetation must keep clear (spatial grid)
    this.time = 0;
  }

  async build(progress = () => {}) {
    progress(0.05, 'Shaping terrain…');
    this.terrain = new Terrain();
    await tick();
    const terrainMat = toon({ vertexColors: true });
    progress(0.1, 'Painting the ground…');
    this.layers = await loadLayerArray(onMissingReport);
    applyTerrainTextures(terrainMat, this.layers);
    this.terrainMesh = this.terrain.buildMesh(terrainMat); this.root.add(this.terrainMesh);
    const roofMat = makeFadeable(toon({ vertexColors: true }), 'uniform');
    this.caveRoof = this.terrain.buildCaveRoof(roofMat); this.root.add(this.caveRoof);
    this.buildWater();
    progress(0.2, 'Raising buildings…'); await tick();
    for (const b of BUILDINGS) await this.buildBuilding(b);
    progress(0.35, 'Placing landmarks…'); await tick();
    await this.buildLandmarks();
    progress(0.4, 'Building Starfall Outpost…'); await tick();
    await buildRegion2(this);
    this.reserveStoryspots();
    progress(0.45, 'Planting the region…'); await tick();
    this.scatterVegetation();
    progress(0.6, 'Growing trees…'); await tick();
    await this.inst.build();
    for (const recs of this.inst.byAsset.values()) for (const r of recs) if (r.refs.length) this.fadeables.push(r);
    for (const [x, z] of [[18.5, 89.5], [-55, 16], [4, -147]]) this.vfx.play('campfire', new THREE.Vector3(x, this.terrain.groundHeight(x, z) + 0.15, z), { persistent: true, scale: 1.3 });
    progress(0.8, 'Hiding treasure…'); await tick();
    await this.buildSignsChests();
    progress(0.9, 'Almost there…');
  }

  // ---------- water ----------
  buildWater() {
    const w = BOUNDS.maxX - BOUNDS.minX + 80, d = BOUNDS.maxZ - BOUNDS.minZ + 80;
    const g = new THREE.PlaneGeometry(w, d, 150, 150); g.rotateX(-Math.PI / 2);
    this.waterTex = terrainTexture('water', 1).clone(); this.waterTex.needsUpdate = true; this.waterTex.repeat.set(w / 9, d / 9);
    const mat = toon({ color: '#d6f6ff', map: this.waterTex, transparent: true, opacity: 0.88 });
    this.waterUniforms = { uTime: { value: 0 } };
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = this.waterUniforms.uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.y += sin(position.x*0.35+uTime*1.1)*0.05 + cos(position.z*0.3+uTime*0.9)*0.05;');
    };
    const m = new THREE.Mesh(g, mat); m.position.set((BOUNDS.minX + BOUNDS.maxX) / 2, WATER_LEVEL, (BOUNDS.minZ + BOUNDS.maxZ) / 2);
    m.receiveShadow = true; m.name = 'water'; m.renderOrder = 2;
    this.root.add(m); this.water = m;
  }

  // ---------- modular buildings from the Kenney town kit ----------
  async buildBuilding(b) {
    const g = new THREE.Group(); g.position.set(b.x, this.terrain.groundHeight(b.x, b.z), b.z); g.scale.setScalar(TILE);
    this.root.add(g);
    const groups = { roof: [], south: [], walls: [], floor: [] };
    const put = async (name, cx, cz, rot, y, group) => {
      const prep = await prepareEnv(this.ensureTownDef(name));
      const o = instantiate(prep); o.position.set(cx, y, cz); o.rotation.y = rot; g.add(o); groups[group].push(o);
    };
    const doorI = Math.floor(b.w / 2);
    for (let i = 0; i < b.w; i++) for (let j = 0; j < b.d; j++) {
      const cx = i - (b.w - 1) / 2, cz = j - (b.d - 1) / 2;
      await put('planks', cx, cz, 0, 0.0, 'floor');
      if (j === b.d - 1) await put(i === doorI ? b.door : b.window, cx, cz, -Math.PI / 2, 0, 'south');
      if (j === 0) await put(i % 2 ? b.window : b.wall, cx, cz, Math.PI / 2, 0, 'walls');
      if (i === 0) await put(b.wall, cx, cz, Math.PI, 0, 'walls');
      if (i === b.w - 1) await put(b.wall, cx, cz, 0, 0, 'walls');
      const south = j === b.d - 1;
      let piece = 'roof';
      if (i === 0) piece = south ? 'roof-left' : 'roof-right';
      if (i === b.w - 1) piece = south ? 'roof-right' : 'roof-left';
      await put(piece, cx, cz, south ? Math.PI / 2 : -Math.PI / 2, 1, 'roof');
    }
    if (b.chimney) await put('chimney', (b.w - 1) / 2 - 0.6, -0.1, 0, 1.0, 'roof');
    // Fadeable materials per group (screen-door dithering)
    const fades = {};
    for (const [k, list] of Object.entries(groups)) {
      if (k === 'floor') continue;
      const u = { value: 1 }; fades[k] = u;
      const cache = new Map();
      for (const o of list) o.traverse(m => {
        if (!m.isMesh) return;
        if (!cache.has(m.material)) { const fm = makeFadeable(m.material, 'uniform'); fm.userData.fade = u; cache.set(m.material, fm); }
        m.material = cache.get(m.material);
      });
    }
    const hw = b.w * TILE / 2, hd = b.d * TILE / 2;
    // Wall colliders with a doorway gap on the south side
    const t = 0.35, doorX = b.x + (doorI - (b.w - 1) / 2) * TILE;
    this.colliders.addBox(b.x, b.z - hd, hw, t, 'wall');
    this.colliders.addBox(b.x - hw, b.z, t, hd, 'wall');
    this.colliders.addBox(b.x + hw, b.z, t, hd, 'wall');
    const leftW = (doorX - 0.85) - (b.x - hw), rightW = (b.x + hw) - (doorX + 0.85);
    this.colliders.addBox(b.x - hw + leftW / 2, b.z + hd, leftW / 2, t, 'wall');
    this.colliders.addBox(b.x + hw - rightW / 2, b.z + hd, rightW / 2, t, 'wall');
    const rec = { ...b, group: g, groups, fades, hw, hd, doorX, doorZ: b.z + hd, inside: false };
    this.buildings.push(rec);
    this.reserve([b.x, b.z, Math.max(hw, hd) + 3]);
    this.reserve([doorX, b.z + hd + 2, 3]);
    await this.furnish(rec);
  }
  ensureTownDef(name) {
    const id = 'town:' + name;
    if (!ENV[id]) ENV[id] = { id, url: `assets/env/town/${name}.glb`, scale: 1, shadow: true };
    return id;
  }

  async placeProp(id, x, z, rot = 0, opts = {}) {
    const prep = await prepareEnv(id);
    const o = instantiate(prep);
    const y = opts.y != null ? opts.y : this.terrain.groundHeight(x, z) - (prep.def.sink || 0);
    o.position.set(x, y, z); o.rotation.y = rot; if (opts.scale) o.scale.setScalar(opts.scale);
    (opts.parent || this.root).add(o);
    if (opts.collide !== false && prep.def.radius) this.colliders.addCircle(x, z, opts.r || prep.def.radius * (opts.scale || 1), id);
    this.reserve([x, z, (opts.r || prep.def.radius || 0.5) + 1]);
    return o;
  }

  setDoorOpen(open) {
    const d = this.blastDoor; if (!d) return;
    d.closed.visible = !open; d.open.visible = open; d.col.disabled = open;
  }

  async furnish(b) {
    const P = (id, dx, dz, rot = 0, o = {}) => this.placeProp(id, b.x + dx, b.z + dz, rot, { y: this.terrain.groundHeight(b.x, b.z) + 0.14, ...o });
    if (b.id === 'home') {
      await P('f_bedSingle', -2.7, -0.9, 0, { r: 0.75 }); await P('f_rug', 0.4, 0.4, 0, { collide: false });
      await P('f_tableRound', 1.2, -0.6, 0, { r: 0.6 }); await P('f_chair', 2.0, -0.6, -Math.PI / 2, { r: 0.3 });
      await P('f_kitchenStove', 2.5, -2.0, 0, { r: 0.5 }); await P('f_kitchenFridgeSmall', 3.3, -1.9, 0, { r: 0.45 });
      await P('f_plant', -3.3, 1.7, 0); await P('f_televisionModern', -0.4, -2.2, 0, { r: 0.4 });
    } else if (b.id === 'lab') {
      await P('st_computer-wide', -3.6, -1.9, 0, { r: 0.8 }); await P('st_computer-system', 3.8, -1.8, 0, { r: 0.7 });
      await P('f_bookcaseClosed', -4.5, 0.6, Math.PI / 2, { r: 0.6 }); await P('f_plant', 4.4, 1.7, 0);
      await P('st_table-display-planet', 2.6, 0.9, 0, { r: 0.8 });
      await P('bench', 0, -0.9, 0, { r: 0.0, collide: false });
      this.colliders.addBox(b.x, b.z - 0.9, 1.2, 0.35, 'table');
    } else if (b.id === 'heal') {
      await P('bench', 0, -0.6, 0, { collide: false }); this.colliders.addBox(b.x, b.z - 0.6, 1.2, 0.35, 'counter');
      await P('st_computer-system', 2.9, -1.6, 0, { r: 0.7 }); await P('f_bedSingle', -2.9, -0.7, 0, { r: 0.75 });
      await P('f_plant', 3.2, 1.6, 0); await P('f_rug2', 0, 1.2, 0, { collide: false });
      this.interactables.push({ x: b.x + 2.9, z: b.z - 0.6, r: 1.6, label: 'Storage', kind: 'storage' });
    } else if (b.id === 'shop') {
      await P('stallgreen', 0, -1.2, Math.PI, { collide: false }); this.colliders.addBox(b.x, b.z - 1.2, 1.2, 0.5, 'counter');
      await P('f_bookcaseOpen', -2.9, -1.9, 0, { r: 0.6 }); await P('f_bookcaseOpen', 2.9, -1.9, 0, { r: 0.6 });
      await P('f_cardboardBoxClosed', 2.9, 1.2, 0.3, { r: 0.4 }); await P('f_plant', -3.2, 1.6, 0);
    }
  }

  // ---------- landmarks: town decor, bridge, dock, cave, beach ----------
  async buildLandmarks() {
    const T = this.terrain;
    await this.placeProp('fountain', 0, 70, 0, { r: 2.4 });
    for (const [x, z] of [[-6, 64], [6, 64], [-6, 78], [6, 78], [-3, 52], [3.5, 48], [-20, 66], [20, 70]]) await this.placeProp('lantern', x, z);
    await this.placeProp('stallred', 6.5, 84.5, Math.PI); await this.placeProp('stallgreen', 9.5, 84.5, Math.PI);
    await this.placeProp('cart', 12.5, 85.5, 0.4);
    await this.placeProp('bench', -5, 72, Math.PI / 2); await this.placeProp('bench', 5, 72, -Math.PI / 2);
    await this.placeProp('windmill', -27, 69, Math.PI / 2, { r: 1.6 });
    for (const [x, z] of [[-24, 86], [-26.5, 87.5], [-23, 89]]) await this.placeProp('haybale', x, z, Math.random());
    for (const [x, z] of [[-20, 88], [-19, 90], [-21.5, 91], [-18, 87]]) await this.placeProp('pumpkin', x, z, Math.random() * 6);
    await this.placeProp('bannerred', -1.25, 49.8, 0, { collide: false }); await this.placeProp('bannergreen', 3.75, 49.8, 0, { collide: false });
    // Town hedges with a gap for the north exit
    for (let x = -24; x <= 24; x += TILE) {
      if (Math.abs(x - 1.25) < 4) continue;
      const z = 49.2 + Math.abs(x) * 0.08;
      await this.placeProp('hedge', x, z, Math.PI / 2, { collide: false });
      this.colliders.addBox(x, z, TILE / 2, 0.45, 'hedge');
    }
    // Beach camp
    await this.placeProp('mtent', 22, 90, -0.6); await this.placeProp('campfire', 18.5, 89.5);
    await this.placeProp('logsmall', 18.5, 87.5, 0.2);
    // Sunbridge over the river (rope-plank segments)
    const bz = 8.5, bx0 = 23.5, seg = 1.04 * 3.0;
    for (let i = 0; i < 4; i++) await this.placeProp('mbridge', bx0 + seg * (i + 0.5), bz, 0, { y: -0.05, collide: false });
    const bx1 = bx0 + seg * 4;
    this.terrain.overlays.push({ x0: bx0 - 0.2, x1: bx1 + 0.2, z0: bz - 1.0, z1: bz + 1.0, height: () => 0.22, walkable: (x, z) => Math.abs(z - bz) < 0.95 });
    this.reserve([(bx0 + bx1) / 2, bz, 7]);
    // Lake dock (planks) leading to Angler Coral
    for (let i = 0; i < 4; i++) await this.placeProp(this.ensureTownDef('planks'), 56, 1.25 - i * TILE, 0, { y: -0.12, scale: TILE, collide: false });
    for (const [x, z] of [[54.9, -6.3], [57.1, -6.3], [54.9, -1.3], [57.1, -1.3]]) await this.placeProp(this.ensureTownDef('pillar-wood'), x, z, 0, { y: -1.4, scale: 1.6, collide: false });
    this.terrain.overlays.push({ x0: 54.75, x1: 57.25, z0: -7.5, z1: 2.6, height: () => 0.04, walkable: () => true });
    // Glimmer Hollow interior
    for (const [x, z] of [[-4.5, -96], [4.5, -96], [-3, -102.5], [3, -102.5], [-1.7, -84], [1.7, -88]]) await this.placeProp('lightpost', x, z, 0, { r: 0.3 });
    await this.placeProp('altar', 0, -104, 0, { r: 1.2 });
    await this.placeProp('candles', -2, -103.5, 0, { collide: false }); await this.placeProp('candles', 2, -103.5, 0, { collide: false });
    for (const [x, z, id] of [[-6.5, -99, 'rockstall'], [6.6, -98, 'rockstall'], [-6, -93, 'grocks'], [-6.4, -101, 'grocks'], [-2.3, -81, 'krock1_C']]) await this.placeProp(id, x, z, Math.random() * 6);
    this.caveLights = [];
    for (const [x, z, c] of [[-4, -97, 0xb8a6ff], [4, -99, 0xff9fd6], [0, -86, 0x9fe8ff]]) {
      const l = new THREE.PointLight(c, 0, 12, 1.5); l.position.set(x, CAVE.floor + 2.2, z); this.root.add(l); this.caveLights.push(l);
    }
    // Rocky landmarks along the canyon and ridge
    for (const [x, z, id] of [[-6, -24, 'mrockshigh'], [6.5, -30, 'mrockshigh'], [-12, -48, 'rockstall'], [14, -46, 'trock'], [-6, -68, 'trockwide'], [12, -72, 'rockstall'], [24, -55, 'trock']])
      await this.placeProp(id, x, z, Math.random() * 6);
    await this.placeProp('ncanoe', 58.6, 0.5, 0.2, { y: WATER_LEVEL - 0.05, collide: false });
    await this.placeProp('nstatue', -12, 40, 0.3); await this.placeProp('nstump', -36, 6, 0); await this.placeProp('nlog', -48, -10, 1.2);
    for (const [x, z, id] of [[-26, 57, 'mb_house_a'], [27, 57, 'mb_house_b'], [26, 82, 'mb_house_c']]) {
      await this.placeProp(id, x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, { collide: false });
      this.colliders.addBox(x, z, 3.7, 2.1, 'house'); this.reserve([x, z, 6]);
    }
    // Forest camp and flags
    await this.placeProp('mtent', -58, 13, 0.8); await this.placeProp('mflag', -38, -1, 0);
    await this.placeProp('campfire', -55, 16);
  }

  reserveStoryspots() {
    for (const n of NPCS) this.reserve([n.x, n.z, 2.2]);
    for (const t of Object.values(TRAINERS)) this.reserve([t.x, t.z, 3]);
    for (const s of SIGNS) this.reserve([s.x, s.z, 1.8]);
    for (const c of CHESTS) this.reserve([c.x, c.z, 2.2]);
    for (const h of HIDDEN) this.reserve([h.x, h.z, 2.2]);
    for (const f of FORAGE) this.reserve([f.x, f.z, 2]);
  }

  reserve(arr) {
    const [x, z, r] = arr; const rr = Math.min(r, 8);
    const k = Math.floor(x / 8) * 10007 + Math.floor(z / 8);
    if (!this.resGrid.has(k)) this.resGrid.set(k, []); this.resGrid.get(k).push([x, z, rr]);
  }
  // ---------- procedural, clustered vegetation ----------
  canPlant(x, z, clearPath, opts = {}) {
    if (x < BOUNDS.minX + 1 || x > BOUNDS.maxX - 1 || z < BOUNDS.minZ + 1 || z > BOUNDS.maxZ - 1) return false;
    const T = this.terrain, h = T.groundHeight(x, z);
    if (h < WATER_LEVEL + (opts.shore ? 0.05 : 0.3)) return false;
    if (T.slopeAt(x, z) > (opts.maxSlope || 0.5)) return false;
    if (distToPaths(x, z) < clearPath) return false;
    if (inCave(x, z, 3)) return false;
    if (T.overlayAt(x, z)) return false;
    if (!opts.inGrass) for (const [x0, z0, x1, z1] of GRASS_PATCHES) if (x > x0 - 0.5 && x < x1 + 0.5 && z > z0 - 0.5 && z < z1 + 0.5) return false;
    const ci = Math.floor(x / 8), cj = Math.floor(z / 8);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const l = this.resGrid.get(i * 10007 + j); if (!l) continue;
      for (const [rx, rz, rr] of l) if ((x - rx) ** 2 + (z - rz) ** 2 < rr * rr) return false;
    }
    if (!opts.town && Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r - 3 && z < 92) return false;
    return true;
  }
  plant(id, x, z, r, opts = {}) {
    const d = ENV[id];
    // Ground the base on the lowest nearby point so nothing floats; sink slightly on slopes.
    const T = this.terrain; const rr = (d.radius || 0.4) * 0.6;
    let y = Math.min(T.groundHeight(x, z), T.groundHeight(x + rr, z), T.groundHeight(x - rr, z), T.groundHeight(x, z + rr), T.groundHeight(x, z - rr));
    y -= (d.sink || 0.02);
    const s = opts.scale || (0.85 + r() * 0.35);
    this.inst.add(id, x, y, z, r() * Math.PI * 2, s);
    if (d.radius && !opts.noCollide) this.colliders.addCircle(x, z, d.radius * s * (opts.colScale || 1), id);
    this.reserve([x, z, (d.radius || 0.3) * s + (opts.gap || 0.4)]);
  }
  scatterVegetation() {
    const r = rng(1337);
    const pick = arr => arr[Math.floor(r() * arr.length)];
    const forestTrees = ['ktree1_A', 'ktree1_B', 'ktree1_C', 'ktree2_A', 'ktree2_B', 'ktree2_C', 'ktree2_D', 'ktree2_E', 'ktree3_A', 'ktree3_B', 'ktree3_C', 'ktree4_A', 'ktree4_B', 'ktree4_C', 'mtreehigh'];
    const meadowTrees = ['mtree', 'mtreehigh', 'ttree', 'ttreehigh', 'ttreecrooked', 'autumn', 'stalltree', 'ktree3_A', 'ktree3_B'];
    const ridgeTrees = ['pine', 'pinecrooked', 'kbare1_A', 'kbare1_B', 'kbare2_A', 'kbare2_B', 'kbare2_C'];
    const bushes = Object.keys(ENV).filter(k => k.startsWith('kbush'));
    const rocks = Object.keys(ENV).filter(k => k.startsWith('krock'));
    const grassIds = Object.keys(ENV).filter(k => k.startsWith('kgrass'));
    const sample = (x0, z0, x1, z1, step, fn) => {
      for (let z = z0; z < z1; z += step) for (let x = x0; x < x1; x += step) fn(x + (r() - 0.5) * step * 0.9, z + (r() - 0.5) * step * 0.9);
    };
    // Forest: dense clusters with clearings
    sample(-90, -50, -21, 30, 3.1, (x, z) => {
      const n = fbm(x * 0.07 + 3, z * 0.07);
      if (n < 0.4 || r() > 0.85) return;
      if (this.canPlant(x, z, 2.6)) this.plant(pick(forestTrees), x, z, r);
    });
    // Meadow and around town: sparse clusters
    sample(-34, -16, 30, 100, 4.2, (x, z) => {
      if (x < -21 && z < 30) return;
      const n = fbm(x * 0.09 - 5, z * 0.09 + 2);
      if (n < 0.6 || r() > 0.8) return;
      if (this.canPlant(x, z, 2.4)) this.plant(pick(meadowTrees), x, z, r);
    });
    // Lake surroundings
    sample(21, -40, 90, 40, 4, (x, z) => {
      const n = fbm(x * 0.08, z * 0.08 + 9);
      if (n < 0.5 || r() > 0.85) return;
      if (this.canPlant(x, z, 2.4)) this.plant(pick(r() < 0.6 ? forestTrees : meadowTrees), x, z, r);
    });
    // Ridge plateau and the mountain border
    sample(-90, -122, 90, -16, 4.2, (x, z) => {
      const h = this.terrain.groundHeight(x, z);
      const n = fbm(x * 0.1 + 7, z * 0.1);
      if (n < 0.45 || r() > 0.75) return;
      if (this.canPlant(x, z, 2.4, { maxSlope: h > 8 ? 0.95 : 0.5 })) this.plant(pick(ridgeTrees), x, z, r);
    });
    sample(-92, -112, 92, 104, 5, (x, z) => {   // border mountains everywhere
      const h = this.terrain.groundHeight(x, z);
      const edge = Math.min(x - BOUNDS.minX, BOUNDS.maxX - x, z - BOUNDS.minZ);
      if (h < 4 || r() > 0.55 || (z < -124 && edge > 16)) return;
      if (this.canPlant(x, z, 2, { maxSlope: 1.1 })) this.plant(r() < 0.7 ? pick(['pine', 'pinecrooked']) : pick(rocks), x, z, r, { scale: 1 + r() * 0.5 });
    });
    // Bushes
    sample(-90, -60, 90, 96, 3.4, (x, z) => {
      const n = fbm(x * 0.12 + 11, z * 0.12 - 3);
      if (n < 0.58 || r() > 0.8) return;
      if (this.canPlant(x, z, 1.4, { town: true })) this.plant(pick(bushes), x, z, r, { scale: 0.8 + r() * 0.6, colScale: 0.6, gap: 0.1 });
    });
    // Rocks
    sample(-90, -100, 90, 96, 6, (x, z) => {
      const ridge = z < -18;
      if (r() > (ridge ? 0.35 : 0.12)) return;
      if (this.canPlant(x, z, 1.6, { shore: true })) this.plant(pick(rocks), x, z, r, { scale: 0.7 + r() * 0.9, colScale: 0.7 });
    });
    // Tall encounter grass (dense, walk-through)
    for (const [x0, z0, x1, z1, zone] of GRASS_PATCHES) {
      for (let z = z0 + 0.3; z < z1; z += 0.75) for (let x = x0 + 0.3; x < x1; x += 0.75) {
        const px = x + (r() - 0.5) * 0.5, pz = z + (r() - 0.5) * 0.5;
        if (this.terrain.groundHeight(px, pz) < WATER_LEVEL + 0.2) continue;
        this.inst.add(zone === 'rocky' ? pick(['kgrass2_A', 'kgrass2_B', 'kgrass1_C']) : pick(grassIds), px, this.terrain.groundHeight(px, pz) - 0.03, pz, r() * 6.28, 0.8 + r() * 0.45);
      }
    }
    // Small ground details (short grass tufts)
    sample(-80, -70, 80, 92, 2.6, (x, z) => {
      if (r() > 0.35) return;
      if (this.canPlant(x, z, 0.6, { town: true })) this.inst.add(r() < 0.5 ? 'sgrass' : 'mplant', x, this.terrain.groundHeight(x, z) - 0.02, z, r() * 6.28, 0.7 + r() * 0.6);
    });
    this.buildFlowers(r);
    scatterRegion2(this, r);
    // Nature Kit details: lily pads, mushrooms, crops
    for (let i = 0; i < 40; i++) {
      const a = r() * 6.28, k = Math.sqrt(r()) * 0.8, x = LAKE.x + Math.cos(a) * LAKE.rx * k, z = LAKE.z + Math.sin(a) * LAKE.rz * k;
      if (Math.abs(x - 56) < 2.5 && z > -8) continue;
      this.inst.add(r() < 0.6 ? 'nlily' : 'nlily_s', x, WATER_LEVEL + 0.04, z, r() * 6.28, 0.8 + r() * 0.6);
    }
    sample(-88, -46, -24, 26, 5, (x, z) => { if (r() < 0.25 && this.canPlant(x, z, 1.2)) this.plant(r() < 0.6 ? 'nmush' : 'nmush2', x, z, r, { noCollide: true, gap: 0.1 }); });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) { const x = -31 + i * 1.5, z = 79 + j * 1.3; this.inst.add(i === 1 ? 'nwheat' : 'ncorn', x, this.terrain.groundHeight(x, z) - 0.02, z, r() * 6.28, 0.9 + r() * 0.2); }
    this.colliders.addBox(-29.5, 84.2, 2.4, 6.2, 'crops');
  }

  // Flowers from the Nature Kit, planted in clusters.
  buildFlowers(r) {
    const ids = Object.keys(ENV).filter(k => k.startsWith('nflower_'));
    const zones = [[-30, -16, 30, 48, 70], [-26, 54, 26, 92, 30], [30, -30, 80, 30, 30], [-75, -40, -25, 26, 25], [-30, -75, 30, -22, 18]];
    for (const [x0, z0, x1, z1, n] of zones) for (let k = 0; k < n; k++) {
      const cx = x0 + r() * (x1 - x0), cz = z0 + r() * (z1 - z0), kind = ids[Math.floor(r() * ids.length)];
      const cnt = 5 + Math.floor(r() * 9);
      for (let i = 0; i < cnt; i++) {
        const x = cx + (r() - 0.5) * 3.2, z = cz + (r() - 0.5) * 3.2;
        if (this.canPlant(x, z, 0.5, { town: true, inGrass: true })) this.inst.add(r() < 0.75 ? kind : ids[Math.floor(r() * ids.length)], x, this.terrain.groundHeight(x, z) - 0.03, z, r() * 6.28, 0.8 + r() * 0.5);
      }
    }
  }

  // ---------- signs, chests, hidden sparkles ----------
  async buildSignsChests() {
    for (const s of SIGNS) {
      await this.placeProp('signpost', s.x, s.z, 0, { r: 0.45, scale: ITEM_SCALE });
      this.interactables.push({ x: s.x, z: s.z, r: 1.7, label: 'Read', kind: 'sign', text: s.text });
    }
    for (const c of CHESTS) {
      const o = await this.placeProp('chest', c.x, c.z, 0, { r: 0.7, scale: ITEM_SCALE });
      this.interactables.push({ x: c.x, z: c.z, r: 1.7, label: 'Open', kind: 'chest', data: c, obj: o });
    }
    // Forage: real food models lying in the world
    for (const f of FORAGE) {
      const o = await this.placeProp(foodEnvId(FOODS[f.food].model), f.x, f.z, Math.random() * 6, { collide: false, scale: ITEM_SCALE });
      o.userData.bobBase = o.position.y; this.foodBobs.push(o);
      this.interactables.push({ x: f.x, z: f.z, r: 1.6, label: 'Pick up', kind: 'food', data: f, obj: o });
    }
    // Chef Mallow's snack stall: crates of food
    const crate = await prepareEnv('box');
    for (const [x, z, foods] of [[4.4, 86.6, ['strawberry', 'apple']], [11.2, 87.6, ['fish', 'loaf']], [2.6, 85.2, ['cupcake', 'donut-sprinkles']]]) {
      await this.placeProp('box', x, z, 0.1);
      foods.forEach((m, i) => this.placeProp(foodEnvId(m), x + (i ? 0.35 : -0.35), z, i * 2, { y: this.terrain.groundHeight(x, z) + crate.size.y, collide: false, scale: 0.75 * ITEM_SCALE }));
    }
    const tex = sparkleTexture();
    for (const h of HIDDEN) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xfff6c8, transparent: true, depthWrite: false, opacity: 0.85 }));
      m.position.set(h.x, this.terrain.groundHeight(h.x, h.z) + 0.35, h.z); m.scale.setScalar(0.7 * ITEM_SCALE);
      this.root.add(m); this.sparkles.push(m);
      this.interactables.push({ x: h.x, z: h.z, r: 1.5, label: 'Search', kind: 'hidden', data: h, obj: m });
    }
  }

  // ---------- movement / collision query ----------
  canStand(x, z, r = 0.35, ignore) {
    const T = this.terrain;
    if (!T.isWalkable(x, z)) return false;
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (!T.isWalkable(x + dx, z + dz)) return false;
    return !this.colliders.hit(x, z, r, ignore);
  }

  buildingAt(x, z) { return this.buildings.find(b => Math.abs(x - b.x) < b.hw - 0.1 && Math.abs(z - b.z) < b.hd - 0.1); }

  // ---------- occlusion fading ----------
  updateFades(px, py, pz, dt) {
    const sP = (py + 0.8) * COS - pz * SIN, dP = (py + 0.8) * SIN + pz * COS;
    const k = Math.min(1, dt * 7);
    for (const f of this.fadeables) {
      const dx = f.x - px, dz = f.z - pz;
      let target = 1;
      if (dz > -0.6 && dz < 14 && Math.abs(dx) < f.radius + 1.1) {
        const top = (f.y + f.height) * COS - (f.z - f.radius) * SIN, bot = f.y * COS - (f.z + f.radius) * SIN;
        const depth = (f.y + f.height * 0.5) * SIN + (f.z + f.radius * 0.5) * COS;
        if (sP < top + 0.3 && sP > bot - 0.3 && depth > dP - 0.2) target = 0.28;
      }
      if (Math.abs(f.fade - target) > 0.01) setInstFade(f, f.fade + (target - f.fade) * k);
    }
    // Buildings: hide the roof and dim the front wall when inside; fade when standing behind.
    for (const b of this.buildings) {
      const inside = Math.abs(px - b.x) < b.hw + 0.2 && Math.abs(pz - b.z) < b.hd + 0.2;
      let roof = 1, south = 1, walls = 1;
      if (inside) { roof = 0; south = 0.22; walls = 1; }
      else if (pz < b.z + b.hd && pz > b.z - b.hd - 7 && Math.abs(px - b.x) < b.hw + 0.8) {
        const top = (b.group.position.y + 4.2) * COS - (b.z - b.hd) * SIN;
        if (sP < top + 0.4) { roof = 0.3; south = 0.3; walls = 0.3; }
      }
      for (const [key, tv] of [['roof', roof], ['south', south], ['walls', walls]]) {
        const u = b.fades[key]; u.value += (tv - u.value) * k; if (Math.abs(u.value - tv) < 0.01) u.value = tv;
      }
      const castRoof = b.fades.roof.value > 0.5;
      if (b._castRoof !== castRoof) { b._castRoof = castRoof; for (const o of b.groups.roof) o.traverse(m => { if (m.isMesh) m.castShadow = castRoof; }); }
      b.inside = inside;
    }
    // Cave roof
    this.playerInCave = inCave(px, pz, 1.2);
    const u = this.caveRoof.material.userData.fade, tv = this.playerInCave ? 0 : 1;
    u.value += (tv - u.value) * k; if (Math.abs(u.value - tv) < 0.01) u.value = tv;
    this.caveRoof.castShadow = u.value > 0.5;
    this.caveRoof.visible = u.value > 0.02;
    for (const l of this.caveLights) l.intensity += ((this.playerInCave ? 6 : 0) - l.intensity) * k;
  }

  update(dt) {
    this.time += dt; this.vfx.update(dt);
    if (this.waterUniforms) this.waterUniforms.uTime.value = this.time;
    if (this.waterTex) this.waterTex.offset.set(this.time * 0.006, this.time * 0.004);
    for (const o of this.foodBobs) if (o.visible) { o.position.y = o.userData.bobBase + 0.12 + Math.sin(this.time * 2.5 + o.position.x) * 0.08; o.rotation.y += 0.01; }
    for (const s of this.sparkles) if (s.visible) { const p = 0.55 + Math.sin(this.time * 4 + s.position.x) * 0.25; s.material.opacity = p; s.scale.setScalar((0.5 + p * 0.4) * ITEM_SCALE); }
  }
}

function tick() { return new Promise(r => setTimeout(r, 0)); }
let spTex = null;
export function sparkleTexture() {
  if (spTex) return spTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,240,180,0.8)'); gr.addColorStop(1, 'rgba(255,200,240,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 4); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(60, 32); g.stroke();
  spTex = new THREE.CanvasTexture(c); return spTex;
}
