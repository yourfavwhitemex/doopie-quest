// Asset loading with caching, on-demand Doopie models, OBJ+MTL fallback and clear missing-file reporting.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonCloneFn } from 'three/addons/utils/SkeletonUtils.js';
import { toToon } from './materials.js';
import { STAGE_BY_KEY } from './data/species.js';

// Optional asset pack: many small files bundled into assets/pack.bin (+ pack.json index).
// When present, requests for packed paths are served from memory; otherwise files load directly.
const packMap = new Map();
const normPath = u => { try { const url = new URL(u, location.href); if (url.origin !== location.origin) return u; const base = location.pathname.replace(/[^/]*$/, ''); return decodeURIComponent(url.pathname.startsWith(base) ? url.pathname.slice(base.length) : url.pathname.replace(/^\//, '')); } catch { return u; } };
export function assetUrl(path) { return packMap.get(normPath(path)) || path; }
THREE.DefaultLoadingManager.setURLModifier(u => (u.startsWith('blob:') || u.startsWith('data:')) ? u : (packMap.get(normPath(u)) || u));
export async function loadPack(url = 'assets/pack.json') {
  try {
    const r = await fetch(url); if (!r.ok) return false;
    const pack = await r.json();
    let buf;
    if (pack.data) { const bin = atob(pack.data); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); buf = u8.buffer; }
    else buf = await (await fetch(pack.file || 'assets/pack.bin')).arrayBuffer();
    for (const [path, [off, len, type]] of Object.entries(pack.files)) packMap.set(path, URL.createObjectURL(new Blob([buf.slice(off, off + len)], { type })));
    for (const more of pack.more || []) await loadPack(more);   // packs can be split into several parts
    return true;
  } catch (e) { console.warn('Asset pack not used:', e); return false; }
}
// Character reference sheets: loaded lazily (bundled as assets/sheets.json on web hosts).
let sheetsTried = null;
export async function ensureSheets() {
  if (!sheetsTried) sheetsTried = (async () => {
    try {
      const r = await fetch('assets/sheets.json'); if (!r.ok) return;
      const b = await r.json();
      for (const [path, data] of Object.entries(b)) { const bin = atob(data); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); packMap.set(path, URL.createObjectURL(new Blob([u8], { type: 'image/webp' }))); }
    } catch {}
  })();
  return sheetsTried;
}
const gltfLoader = new GLTFLoader();
export const missingAssets = new Set();
const listeners = [];
export function onMissing(fn) { listeners.push(fn); }
export function onMissingReport(path) { reportMissing(path, 'not found'); }
function reportMissing(path, err) {
  if (missingAssets.has(path)) return;
  missingAssets.add(path);
  console.error('[Doopie Quest] Missing or unreadable asset:', path, err?.message || err || '');
  listeners.forEach(f => f(path));
}

const gltfCache = new Map();
const gltfFullCache = new Map();
// Full glTF (scene + animations), cached.
export function loadGLTFFull(url) {
  if (!gltfFullCache.has(url)) gltfFullCache.set(url, new Promise((res, rej) => gltfLoader.load(url, g => res(g), undefined, e => { reportMissing(url, e); rej(e); })));
  return gltfFullCache.get(url);
}
export function loadGLTF(url) {
  if (!gltfCache.has(url)) {
    gltfCache.set(url, new Promise((res, rej) => gltfLoader.load(url, g => res(g.scene), undefined, e => { reportMissing(url, e); rej(e); })));
  }
  return gltfCache.get(url);
}

// ---------------- Environment assets ----------------
// Each entry: path + target height (uniform scale keeps the model's own proportions).
export const ENV = {};
const K = n => `assets/env/kaykit/${n}.gltf`;
const T = n => `assets/env/town/${n}.glb`;
const M = n => `assets/env/miniforest/${n}.glb`;
const S = n => `assets/env/survival/${n}.glb`;
const G = n => `assets/env/graveyard/${n}.glb`;
function def(id, url, opt) { ENV[id] = { id, url, ...opt }; }
// KayKit trees / bushes / rocks / grass
for (const v of ['1_A', '1_B', '1_C', '2_A', '2_B', '2_C', '2_D', '2_E', '3_A', '3_B', '3_C', '4_A', '4_B', '4_C'])
  def('ktree' + v, K('Tree_' + v + '_Color1'), { height: 5.2, radius: 0.55, fade: true, shadow: true });
for (const v of ['1_A', '1_B', '2_A', '2_B', '2_C'])
  def('kbare' + v, K('Tree_Bare_' + v + '_Color1'), { height: 4.2, radius: 0.4, fade: true, shadow: true });
for (const v of ['1_A', '1_B', '1_C', '1_D', '1_E', '1_F', '1_G', '2_A', '2_B', '2_C', '2_D', '2_E', '2_F', '3_A', '3_B', '3_C', '4_A', '4_B', '4_C', '4_D', '4_E', '4_F'])
  def('kbush' + v, K('Bush_' + v + '_Color1'), { height: 1.0, radius: 0.5, shadow: true });
for (const v of ['1_A', '1_B', '1_C', '1_D', '1_E', '1_F', '1_G', '1_H', '1_I', '1_J', '1_K', '2_A', '2_B', '2_C', '2_D', '2_E', '2_F', '2_G', '2_H', '3_A', '3_B', '3_C', '3_D', '3_E', '3_F', '3_G'])
  def('krock' + v, K('Rock_' + v + '_Color1'), { height: 1.1, radius: 0.6, shadow: true, sink: 0.1 });
for (const v of ['1_A', '1_B', '1_C', '1_D', '2_A', '2_B', '2_C', '2_D'])
  def('kgrass' + v, K('Grass_' + v + '_Color1'), { height: 0.95, shadow: false });
// Kenney mini forest / town / survival / graveyard
def('mtree', M('tree'), { height: 3.6, radius: 0.45, fade: true, shadow: true });
def('mtreehigh', M('tree-high'), { height: 4.6, radius: 0.45, fade: true, shadow: true });
def('mbridge', M('bridge'), { scale: 3.0, shadow: true });
def('mrockshigh', M('rocks-high'), { height: 1.8, radius: 0.9, shadow: true });
def('mtent', M('tent'), { height: 2.0, radius: 1.2, shadow: true });
def('mflag', M('flag'), { height: 2.2, radius: 0.2, shadow: true });
def('mplant', M('plant'), { height: 0.6 });
def('archer', M('character-archer'), { height: 1.55, shadow: true });
def('ttree', T('tree'), { height: 4.2, radius: 0.5, fade: true, shadow: true });
def('ttreehigh', T('tree-high-round'), { height: 5.0, radius: 0.5, fade: true, shadow: true });
def('ttreecrooked', T('tree-crooked'), { height: 4.0, radius: 0.5, fade: true, shadow: true });
def('fountain', T('fountain-round-detail'), { scale: 2.6, radius: 2.6, shadow: true });
def('lantern', T('lantern'), { scale: 2.2, radius: 0.25, shadow: true });
def('stallred', T('stall-red'), { scale: 2.2, radius: 1.1, shadow: true });
def('stallgreen', T('stall-green'), { scale: 2.2, radius: 1.1, shadow: true });
def('bench', T('stall-bench'), { scale: 2.2, radius: 0.6, shadow: true });
def('cart', T('cart'), { scale: 2.2, radius: 0.9, shadow: true });
def('fence', T('fence'), { scale: 2.5, shadow: true });
def('hedge', T('hedge-large'), { scale: 2.5, shadow: true });
def('bannerred', T('banner-red'), { scale: 2.5, shadow: true });
def('bannergreen', T('banner-green'), { scale: 2.5, shadow: true });
def('windmill', T('windmill'), { scale: 3.0, shadow: true });
def('trock', T('rock-large'), { scale: 2.2, radius: 1.6, shadow: true });
def('trockwide', T('rock-wide'), { scale: 2.2, radius: 1.6, shadow: true });
def('chimney', T('chimney'), { scale: 2.5, shadow: true });
def('chest', S('chest'), { scale: 3.4, radius: 0.5, shadow: true });
def('signpost', S('signpost-single'), { scale: 3.2, radius: 0.3, shadow: true });
def('barrel', S('barrel'), { scale: 2.6, radius: 0.4, shadow: true });
def('box', S('box-large'), { scale: 2.6, radius: 0.5, shadow: true });
def('workbench', S('workbench'), { scale: 2.6, radius: 0.8, shadow: true });
def('bedroll', S('bedroll'), { scale: 2.6, shadow: true });
def('campfire', S('campfire-pit'), { scale: 2.4, radius: 0.6, shadow: true });
def('floor', S('floor'), { scale: 2.5, shadow: false });
def('sgrass', S('grass-large'), { height: 0.7 });
def('spatch', S('patch-grass-large'), { height: 0.25 });
def('autumn', S('tree-autumn'), { height: 4.2, radius: 0.45, fade: true, shadow: true });
def('stalltree', S('tree-tall'), { height: 4.8, radius: 0.45, fade: true, shadow: true });
def('logsmall', S('tree-log-small'), { scale: 2.6, radius: 0.5, shadow: true });
def('pine', G('pine'), { height: 5.0, radius: 0.5, fade: true, shadow: true });
def('pinecrooked', G('pine-crooked'), { height: 4.6, radius: 0.5, fade: true, shadow: true });
def('rockstall', G('rocks-tall'), { height: 2.6, radius: 1.2, shadow: true });
def('grocks', G('rocks'), { height: 1.2, radius: 1.0, shadow: true });
def('altar', G('altar-stone'), { scale: 2.6, radius: 0.9, shadow: true });
def('lightpost', G('lightpost-single'), { scale: 2.4, radius: 0.25, shadow: true });
def('haybale', G('hay-bale'), { scale: 2.4, radius: 0.7, shadow: true });
def('pumpkin', G('pumpkin'), { scale: 2.4, radius: 0.4, shadow: true });
def('keeper', G('character-keeper'), { height: 1.6, shadow: true });
def('candles', G('candle-multiple'), { scale: 2.4, shadow: false });
def('stonewall', G('stone-wall'), { scale: 2.5, shadow: true });
// ---- Nature, Furniture, Space Station, Space Base, Space Kit, Tower Defense, Modular Buildings ----
const NK = n => `assets/env/nature/${n}.glb`, FK = n => `assets/env/furniture/${n}.glb`, SS = n => `assets/env/station/${n}.glb`;
const SB = n => `assets/env/spacebase/${n}.gltf`, SK = n => `assets/env/spacekit/${n}.glb`, TD = n => `assets/env/td/${n}.glb`, MB = n => `assets/env/modular/${n}.glb`;
for (const c of ['yellow', 'purple', 'red']) for (const v of ['A', 'B', 'C']) def(`nflower_${c}${v}`, NK(`flower_${c}${v}`), { height: 0.5, center: true });
def('nlily', NK('lily_large'), { scale: 3.2, center: true }); def('nlily_s', NK('lily_small'), { scale: 3.2, center: true });
def('ncorn', NK('crops_cornStageC'), { height: 1.6, center: true }); def('nwheat', NK('crops_wheatStageB'), { height: 0.9, center: true });
def('nmush', NK('mushroom_redGroup'), { height: 0.45, center: true }); def('nmush2', NK('mushroom_tan'), { height: 0.35, center: true });
def('nstatue', NK('statue_ring'), { height: 2.4, radius: 0.8, shadow: true, center: true }); def('ncanoe', NK('canoe'), { scale: 3.2, center: true, shadow: true });
def('nstump', NK('stump_old'), { height: 0.6, radius: 0.45, shadow: true, center: true }); def('nlog', NK('log_large'), { height: 0.7, radius: 0.8, shadow: true, center: true });
for (const v of ['tree_pineTallB_detailed', 'tree_pineTallC_detailed', 'tree_pineRoundD', 'tree_pineDefaultA', 'tree_pineRoundF']) def('n' + v, NK(v), { height: 5.0, radius: 0.5, fade: true, shadow: true, center: true });
def('ntent', NK('tent_detailedOpen'), { height: 2.2, radius: 1.4, shadow: true, center: true });
for (const n of ['bedSingle', 'bedDouble', 'loungeSofa', 'tableRound', 'chair', 'kitchenStove', 'kitchenFridgeSmall', 'bookcaseOpen', 'bookcaseClosed', 'desk', 'chairDesk', 'sideTable', 'televisionModern', 'lampRoundFloor', 'cardboardBoxClosed', 'kitchenCabinet', 'tableCoffee', 'loungeChair', 'coatRackStanding'])
  def('f_' + n, FK(n), { scale: 2.4, radius: 0.55, shadow: true, center: true });
def('f_rug', FK('rugRound'), { scale: 2.4, center: true }); def('f_rug2', FK('rugRectangle'), { scale: 2.4, center: true });
def('f_plant', FK('pottedPlant'), { scale: 2.4, radius: 0.3, shadow: true, center: true }); def('f_computer', FK('computerScreen'), { scale: 2.4, center: true });
for (const n of ['wall', 'wall-door', 'wall-window', 'wall-corner', 'floor', 'door-double-closed', 'door-double']) def('st_' + n, SS(n), { scale: 3, shadow: true });
for (const n of ['computer-wide', 'computer-system', 'bed-single', 'table-display-planet', 'container', 'container-tall', 'display-wall-wide', 'chair', 'table'])
  def('st_' + n, SS(n), { scale: 3, radius: 0.6, shadow: true, center: true });
for (const n of ['basemodule_A', 'basemodule_B', 'basemodule_C', 'basemodule_D', 'basemodule_E', 'basemodule_garage', 'structure_tall'])
  def('sb_' + n, SB(n), { scale: 3, radius: 3.2, shadow: true, center: true });
for (const n of ['landingpad_large', 'landingpad_small']) def('sb_' + n, SB(n), { scale: 3, shadow: true, center: true });
for (const n of ['lander_A', 'lander_B', 'solarpanel', 'windturbine_tall', 'drill_structure', 'cargo_A_stacked', 'containers_A', 'containers_B', 'spacetruck', 'rock_A', 'rock_B', 'cargodepot_A'])
  def('sb_' + n, SB(n), { scale: 3, radius: 1.3, shadow: true, center: true });
for (const n of ['rocket_baseA', 'rocket_sidesA', 'rocket_fuelA', 'rocket_topA', 'satelliteDish_large', 'meteor_detailed', 'rock_crystalsLargeA', 'rock_crystalsLargeB', 'rock_crystals', 'hangar_largeB', 'alien', 'machine_generatorLarge', 'rock_largeB'])
  def('sk_' + n, SK(n), { scale: 3, radius: 1.2, shadow: true, center: true });
for (const n of ['detail-crystal-large', 'detail-crystal', 'enemy-ufo-a', 'enemy-ufo-b', 'snow-detail-rocks-large', 'snow-detail-crystal-large'])
  def('td_' + n, TD(n), { scale: 3, radius: 1.0, shadow: true, center: true });
def('td_snowtree', TD('snow-detail-tree-large'), { height: 4.6, radius: 0.5, fade: true, shadow: true, center: true });
def('td_snowtree_s', TD('snow-detail-tree'), { height: 3.2, radius: 0.4, fade: true, shadow: true, center: true });
for (const v of ['a', 'b', 'c']) def('mb_house_' + v, MB('building-sample-house-' + v), { scale: 3.6, radius: 0, shadow: true, center: true, fade: false });
// Food kit models (registered on demand by model name)
export function foodEnvId(model) {
  const id = 'food:' + model;
  if (!ENV[id]) ENV[id] = { id, url: `assets/env/food/${model}.glb`, scale: 2.6, shadow: true };
  return id;
}

// Prepared asset: list of {geometry, material, matrix} parts with scale baked into matrix.
const prepCache = new Map();
export async function prepareEnv(id) {
  if (prepCache.has(id)) return prepCache.get(id);
  const p = (async () => {
    const d = ENV[id]; if (!d) throw new Error('Unknown env asset ' + id);
    const root = await loadGLTF(d.url);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const s = d.scale || (d.height ? d.height / Math.max(0.01, size.y) : 1);
    const S = new THREE.Matrix4().makeScale(s, s, s);
    // Some kits place the origin at a corner: re-center on X/Z and rest the base on the ground.
    if (d.center) S.multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));
    const parts = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      parts.push({ geometry: o.geometry, material: toToon(mats[0]), matrix: S.clone().multiply(o.matrixWorld), name: o.name });
    });
    return { def: d, parts, scale: s, size: size.clone().multiplyScalar(s), minY: box.min.y * s,
      radius: d.radius != null ? d.radius * (d.height ? 1 : 1) : Math.max(size.x, size.z) * s * 0.4 };
  })();
  prepCache.set(id, p);
  p.catch(() => {});
  return p;
}
// Builds a regular (non-instanced) Object3D from a prepared asset.
export function instantiate(prep) {
  const g = new THREE.Group();
  for (const part of prep.parts) {
    const m = new THREE.Mesh(part.geometry, part.material);
    m.matrixAutoUpdate = false; m.matrix.copy(part.matrix);
    m.castShadow = !!prep.def.shadow; m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

// ---------------- Doopie models (loaded on demand) ----------------
const doopieCache = new Map();
const doopieClips = new WeakMap();
export function doopiePaths(key) {
  const st = STAGE_BY_KEY[key].stage;
  const base = 'assets/doopies/' + st.dir.replace(/^models\//, '') + '/' + key;
  return { glb: base + '.glb', obj: base + '.obj', mtl: base + '.mtl' };
}
// Published builds may ship each species' models as one base64 JSON bundle (assets/doopies/<id>.json).
const speciesBundles = new Map();
let useBundles = null;
async function ensureSpeciesBundle(speciesDir) {
  if (useBundles === false) return;
  if (!speciesBundles.has(speciesDir)) speciesBundles.set(speciesDir, (async () => {
    try {
      const r = await fetch(`assets/doopies/${speciesDir}.json`); if (!r.ok) { useBundles = false; return; }
      const b = await r.json(); useBundles = true;
      for (const [path, data] of Object.entries(b)) {
        const bin = atob(data); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        packMap.set(path, URL.createObjectURL(new Blob([u8], { type: 'model/gltf-binary' })));
      }
    } catch { useBundles = false; }
  })());
  await speciesBundles.get(speciesDir);
}
async function loadDoopieRaw(key) {
  const p = doopiePaths(key);
  if (useBundles !== false && !packMap.has(p.glb)) await ensureSpeciesBundle(p.glb.split('/')[2]);
  try {
    const gl = await loadGLTFFull(p.glb);
    const root = gl.scene; doopieClips.set(root, gl.animations || []);
    root.traverse(o => {
      if (!o.isMesh) return;
      // Outline shells ship with inward-facing normals: they must stay front-face culled.
      if (/Outline/i.test(o.name) || /Outline/i.test(o.material.name)) {
        o.material.side = THREE.FrontSide; o.castShadow = false; o.userData.isOutline = true;
      } else { o.castShadow = true; }
    });
    return root;
  } catch (e) {
    // Fallback: OBJ + MTL with the same base name.
    try { return await loadObjMtl(p.obj, p.mtl); }
    catch (e2) { reportMissing(p.obj, e2); throw new Error('Doopie model unavailable: ' + p.glb); }
  }
}
// Returns a fresh clone normalized so the creature's height ~= targetHeight, grounded at y=0, facing -Z.
export async function loadDoopie(key, targetHeight = 1) {
  if (!doopieCache.has(key)) { const pr = loadDoopieRaw(key); doopieCache.set(key, pr); pr.catch(() => doopieCache.delete(key)); }
  const src = await doopieCache.get(key);
  const obj = src.clone(true);
  const clips = doopieClips.get(src) || [];
  const box = new THREE.Box3().setFromObject(src);
  const size = box.getSize(new THREE.Vector3());
  const s = targetHeight / Math.max(0.2, Math.max(size.y, size.x * 0.75, size.z * 0.75));
  const holder = new THREE.Group();
  obj.scale.setScalar(s);
  obj.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
  // The game's convention is "front = -Z". The animated pack is authored facing +Z, so detect
  // which side the eyes are on and turn the model around when needed.
  const pivot = new THREE.Group(); pivot.add(obj);
  if (doopieFacesPlusZ(src, box)) pivot.rotation.y = Math.PI;
  holder.userData.flipped = pivot.rotation.y !== 0;
  holder.add(pivot);
  holder.userData.size = size.clone().multiplyScalar(s);
  holder.userData.key = key;
  // Authored Idle / Move clips from the animated Doopie pack (rigid-part transform tracks).
  if (clips.length) {
    const mixer = new THREE.AnimationMixer(obj), acts = {};
    for (const c of clips) acts[c.name] = mixer.clipAction(c);
    let cur = null;
    holder.userData.animated = true;
    // Non-enumerable so Object3D.clone() (which JSON-copies userData) skips them.
    Object.defineProperty(holder.userData, 'mixer', { value: mixer, enumerable: false });
    Object.defineProperty(holder.userData, 'play', { enumerable: false, value: (name, fade = 0.2, timeScale = 1) => {
      const a = acts[name]; if (!a) return;
      a.timeScale = timeScale;
      if (cur === a) return;
      a.reset().fadeIn(fade).play(); if (cur) cur.fadeOut(fade); cur = a;
    } });
    holder.userData.play('Idle', 0);
    mixer.update(Math.random() * 2);
  }
  return holder;
}
const facingCache = new WeakMap();
function doopieFacesPlusZ(src, box) {
  if (facingCache.has(src)) return facingCache.get(src);
  // Face parts sit on the front (strongest cue first: pupils, then eyes/mouth, then belly);
  // backs, wings and tails sit behind. Matched on whole words so "faceted" isn't a face.
  const TIERS = [/\bpupil/, /\b(eye|eyeball|mouth|nose|beak|face|cheek|smile)\b/, /\bbelly\b/];
  const BACK = /\b(back|wing|tail)\b/, SKIP = /\b(brow|outline|stalk|hair|lash)\b/;
  const boxes = TIERS.map(() => new THREE.Box3()), bb = new THREE.Box3(), tmp = new THREE.Box3();
  src.updateMatrixWorld(true);
  src.traverse(o => {
    if (!(o.isMesh || o.isGroup) || !o.name) return;
    const n = o.name.toLowerCase().replace(/[_.]/g, ' ').replace(/\d+/g, ' ');
    if (SKIP.test(n)) return;
    const t = TIERS.findIndex(re => re.test(n));
    if (t >= 0) boxes[t].union(tmp.setFromObject(o));
    else if (BACK.test(n)) bb.union(tmp.setFromObject(o));
  });
  const cz = (box.min.z + box.max.z) / 2, depth = Math.max(0.01, box.max.z - box.min.z);
  const off = b3 => ((b3.min.z + b3.max.z) / 2 - cz) / depth;
  let plus = null;
  for (const fb of boxes) if (plus === null && !fb.isEmpty() && Math.abs(off(fb)) > 0.02) plus = off(fb) > 0;
  if (plus === null) plus = !bb.isEmpty() && off(bb) < -0.02;
  facingCache.set(src, plus);
  return plus;
}
export function doopieTargetHeight(key, base = 1.0) {
  const st = STAGE_BY_KEY[key].stage.stage;
  return base * [0.9, 1.1, 1.28, 1.42][st - 1];
}

// ---------------- The player: Doodle Dude explorer ----------------
// Explorer.glb faces +Z with its origin at the feet. We wrap it so it faces -Z like everything else,
// convert the matte pastel materials to cel shading, set up the glass case per the asset README,
// and add the optional inverted-hull outline (front-face culled).
let explorerSrc = null;
async function explorerBase() {
  if (!explorerSrc) explorerSrc = (async () => {
    const root = await loadGLTF('assets/player/Explorer.glb');
    let outline = null;
    try {
      outline = await loadObjMtl('assets/player/Explorer_Optional_Outline.obj', 'assets/player/Explorer_Optional_Outline.mtl');
      outline.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: 0x1a1426, side: THREE.FrontSide }); o.castShadow = false; } });
    } catch { /* outline is optional; loader already reported the missing path */ }
    const model = root.clone(true);
    model.traverse(o => {
      if (!o.isMesh) return;
      if (o.material.name === 'Glass_case') {
        o.material = o.material.clone();
        Object.assign(o.material, { transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide });
        o.renderOrder = 10; o.castShadow = false; o.userData.glass = true;
      } else { o.material = toToon(o.material); o.castShadow = true; o.receiveShadow = true; }
    });
    // Auto-rig to the KayKit skeleton so the Character Animations clips can drive him.
    let rigged = null;
    try {
      const { rigExplorer, skinOutline } = await import('./explorerRig.js');
      const mann = await loadGLTFFull('assets/npc/Mannequin_Medium.glb');
      const clipFiles = [];
      for (const f of ['General', 'MovementBasic', 'Simulation', 'CombatRanged']) { try { clipFiles.push(await loadGLTFFull(`assets/npc/Rig_Medium_${f}.glb`)); } catch {} }
      rigged = await rigExplorer(model, mann, clipFiles);
      if (outline) skinOutline(outline, rigged);
    } catch (e) { console.warn('Explorer auto-rig unavailable, using static model', e); rigged = null; }
    return { model, outline, rigged };
  })();
  return explorerSrc;
}
export async function loadExplorer(height = 1.72) {
  const { model, outline, rigged } = await explorerBase();
  const inner = new THREE.Group();
  const holder = new THREE.Group(); holder.add(inner);
  const s = height / 1.95; inner.scale.setScalar(s); inner.rotation.y = Math.PI;
  let wandParent = inner, caseParent = inner, mixer = null, clips = null, needle = null;
  if (rigged) {
    const r = skeletonCloneFn(rigged.root);
    r.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });
    inner.add(r);
    wandParent = r.getObjectByName('handl'); caseParent = r.getObjectByName('chest');
    mixer = new THREE.AnimationMixer(r); clips = rigged.clips;
  } else {
    inner.add(model.clone(true)); if (outline) inner.add(outline.clone(true));
    needle = inner.getObjectByName('Gauge_needle');
  }
  // Anchors are created in model space, then re-parented to their bones keeping the bind-pose placement.
  inner.updateMatrixWorld(true);
  const anchor = (x, y, z, parent) => { const a = new THREE.Object3D(); a.position.set(x, y, z); inner.add(a); a.updateMatrixWorld(true); parent.attach(a); return a; };
  const actions = {};
  const play = (name, fade = 0.25, once = false, timeScale = 1) => {
    if (!mixer || !clips[name]) return null;
    const a = actions[name] ||= mixer.clipAction(clips[name]);
    a.timeScale = timeScale;
    if (holder.userData.current === a && !once) return a;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.fadeIn(fade).play();
    if (holder.userData.current && holder.userData.current !== a) holder.userData.current.fadeOut(fade);
    holder.userData.current = a; return a;
  };
  holder.userData = {
    height, inner, rigged: !!rigged, mixer, play,
    wandTip: anchor(0.51, 1.6, 0.22, wandParent), caseCenter: anchor(0, 1.25, -0.27, caseParent),
    needle, caseScale: s,
  };
  if (rigged) play('Idle_A', 0);
  return holder;
}
// Puts a small copy of a Doopie inside the explorer's glass case (or empties it with key = null).
export async function setCaseContents(explorer, key) {
  const u = explorer.userData;
  if (u.caseDoopie) { u.caseDoopie.parent?.remove(u.caseDoopie); u.caseDoopie = null; }
  u.caseKey = key;
  if (!key) return;
  try {
    const m = await loadDoopie(key, 0.5);
    if (u.caseKey !== key) return;
    // Child of the case anchor so it rides along with the (animated) backpack.
    const wp = new THREE.Vector3(); u.caseCenter.getWorldPosition(wp);
    u.caseCenter.add(m); m.position.set(0, -0.36, 0); m.rotation.y = Math.PI;
    m.traverse(o => { o.castShadow = false; });
    u.caseDoopie = m;
  } catch {}
}

// ---------------- Minimal OBJ + MTL loader (fallback path) ----------------
async function fetchText(url) { const r = await fetch(assetUrl(url)); if (!r.ok) throw new Error(r.status + ' ' + url); return r.text(); }
async function loadObjMtl(objUrl, mtlUrl) {
  const [objTxt, mtlTxt] = await Promise.all([fetchText(objUrl), fetchText(mtlUrl).catch(e => { reportMissing(mtlUrl, e); return ''; })]);
  const mats = {}; let cur = null;
  for (const line of mtlTxt.split('\n')) {
    const t = line.trim().split(/\s+/);
    if (t[0] === 'newmtl') { cur = t[1]; mats[cur] = new THREE.MeshBasicMaterial({ color: 0xffffff }); }
    else if (t[0] === 'Kd' && cur) mats[cur].color.setRGB(+t[1], +t[2], +t[3], THREE.SRGBColorSpace);
  }
  const v = [], groups = {}; let mat = 'default';
  for (const line of objTxt.split('\n')) {
    const t = line.trim().split(/\s+/);
    if (t[0] === 'v') v.push([+t[1], +t[2], +t[3]]);
    else if (t[0] === 'usemtl') mat = t[1];
    else if (t[0] === 'f') {
      const ids = t.slice(1).map(s => { const i = parseInt(s.split('/')[0], 10); return i < 0 ? v.length + i : i - 1; });
      (groups[mat] ||= []);
      for (let i = 1; i < ids.length - 1; i++) groups[mat].push(...v[ids[0]], ...v[ids[i]], ...v[ids[i + 1]]);
    }
  }
  const root = new THREE.Group();
  for (const [name, arr] of Object.entries(groups)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mats[name] || new THREE.MeshBasicMaterial({ color: 0xffffff }));
    m.castShadow = true; root.add(m);
  }
  return root;
}
