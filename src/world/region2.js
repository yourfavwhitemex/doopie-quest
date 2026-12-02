// Starfall Plateau: the snowy sci-fi region behind Glimmer Hollow (Space Base, Space Station, Space Kit and Tower Defense kits).
import * as THREE from 'three';
import { R2, CAVE, PLATEAU, GRASS_PATCHES, WATER_LEVEL } from './layout.js';
import { prepareEnv, instantiate, ENV } from '../assets.js';
import { makeFadeable } from '../materials.js';
import { fbm, inPond } from './terrain.js';

export async function buildRegion2(W) {
  const P = (id, x, z, rot = 0, o = {}) => W.placeProp(id, x, z, rot, o);
  const T = W.terrain;

  // ---- Blast door sealing the tunnel until the Glimmer Badge ----
  const D = CAVE.door;
  const closed = await P('st_door-double-closed', D.x, D.z, 0, { collide: false, y: T.groundHeight(D.x, D.z) });
  const open = await P('st_door-double', D.x, D.z, 0, { collide: false, y: T.groundHeight(D.x, D.z) });
  for (const dx of [-3, 3]) await P('st_wall', D.x + dx, D.z, 0, { collide: false, y: T.groundHeight(D.x + dx, D.z) });
  W.blastDoor = { closed, open, col: W.colliders.addBox(D.x, D.z, 2.8, 0.45, 'door') };
  W.interactables.push({ x: D.x, z: D.z + 1.4, r: 2.2, label: 'Examine', kind: 'door' });
  W.setDoorOpen(false);

  // ---- Starfall Outpost ----
  const O = R2.outpost;
  // Landing pads are sunk so their deck sits just above the snow (walkable, nothing hidden inside).
  const padPrep = await prepareEnv('sb_landingpad_large');
  const pad = async (x, z, sc = 1) => { await P('sb_landingpad_large', x, z, 0, { collide: false, scale: sc, y: T.groundHeight(x, z) - padPrep.size.y * sc + 0.14 }); W.reserve([x, z, 4.5 * sc]); };
  await pad(O.x + 7, O.z - 3);
  await P('sb_lander_A', O.x + 7, O.z - 3, 0.4, { y: T.groundHeight(O.x + 7, O.z - 3) + 0.14, r: 1.6 });
  for (const [x, z, id, rot] of [[23, -145, 'sb_basemodule_A', -Math.PI / 2], [24, -162, 'sb_basemodule_C', -Math.PI / 2], [-2, -164, 'sb_basemodule_garage', Math.PI]]) {
    await P(id, x, z, rot, { collide: false }); W.colliders.addBox(x, z, 3.2, 3.2, 'module'); W.reserve([x, z, 6]);
  }
  for (let i = 0; i < 4; i++) await P('sb_solarpanel', 15 + i * 3, -137.5, 0, { r: 1.2 });
  for (const [x, z] of [[-4, -137], [30, -172], [-26, -140]]) await P('sb_windturbine_tall', x, z, 0.5, { r: 1.2 });
  await P('sb_cargo_A_stacked', 3, -141, 0.3); await P('sb_containers_A', 30, -152, 1.2); await P('sb_spacetruck', 16, -168, 0.8);
  await P('sb_drill_structure', -30, -170, 0, { r: 2.2 });
  await P('campfire', 4, -147, 0, { r: 0.6 });

  // ---- Research station (enterable, built from the Space Station kit) ----
  await buildStation(W, R2.station);

  // ---- Meteor Crater ----
  const C = R2.crater, cy = (x, z) => T.groundHeight(x, z);
  await P('sk_meteor_detailed', C.x, C.z, 0.6, { scale: 1.7, r: 3.2 });
  await P('td_enemy-ufo-b', C.x + 9, C.z + 6, 0, { r: 1.8 }).then(o => { o.rotation.z = 0.35; o.position.y -= 0.6; });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + 0.3, r = 5 + (i % 3) * 3;
    const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
    if (Math.hypot(x - (C.x + 9), z - (C.z + 6)) < 4) continue;
    await P(['sk_rock_crystalsLargeA', 'sk_rock_crystalsLargeB', 'td_detail-crystal-large', 'sk_rock_crystals'][i % 4], x, z, a, { r: 1.0 });
  }
  // ---- Frostglass Pond (frozen, walkable) ----
  const PD = R2.pond;
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; await P('td_snow-detail-rocks-large', PD.x + Math.cos(a) * (PD.rx + 2.5), PD.z + Math.sin(a) * (PD.rz + 2.2), a, { r: 1.0 }); }
  // ---- Skyward Launch Site ----
  const L = R2.launch;
  await pad(L.x, L.z - 2, 1.3); W.reserve([L.x, L.z, 11]);
  let ry = T.groundHeight(L.x + 11, L.z - 6);
  for (const part of ['sk_rocket_baseA', 'sk_rocket_fuelA', 'sk_rocket_sidesA', 'sk_rocket_topA']) {
    const prep = await prepareEnv(part);
    await P(part, L.x + 11, L.z - 6, 0, { y: ry, collide: false }); ry += prep.size.y * 0.92;
  }
  W.colliders.addCircle(L.x + 11, L.z - 6, 2.4, 'rocket');
  await P('sk_satelliteDish_large', L.x - 12, L.z - 8, 0.8, { r: 2.2 });
  await P('sk_hangar_largeB', L.x + 14, L.z + 10, -Math.PI / 2, { r: 0, collide: false }); W.colliders.addBox(L.x + 14, L.z + 10, 3.4, 3.2, 'hangar');
  await P('sk_machine_generatorLarge', L.x - 9, L.z + 6, 0, { r: 1.4 });
  await P('td_enemy-ufo-a', L.x - 16, L.z + 12, 0.6, { y: T.groundHeight(L.x - 16, L.z + 12) + 3.5, collide: false });
}

async function buildStation(W, S) {
  const T = W.terrain, tile = 3;
  const g = new THREE.Group(); g.position.set(S.x, T.groundHeight(S.x, S.z), S.z); g.scale.setScalar(tile); W.root.add(g);
  const groups = { roof: [], south: [], walls: [], floor: [] };
  const unit = id => { const k = 'st1_' + id.slice(3); if (!ENV[k]) ENV[k] = { ...ENV[id], id: k, scale: 1 }; return k; };
  const put = async (id, cx, cz, rot, y, group) => { const prep = await prepareEnv(unit(id)); const o = instantiate(prep); o.position.set(cx, y, cz); o.rotation.y = rot; g.add(o); groups[group].push(o); };
  const doorI = Math.floor(S.w / 2);
  for (let i = 0; i < S.w; i++) for (let j = 0; j < S.d; j++) {
    const cx = i - (S.w - 1) / 2, cz = j - (S.d - 1) / 2;
    await put('st_floor', cx, cz, 0, -0.29, 'floor');
    await put('st_floor', cx, cz, 0, 1.0, 'roof');
    if (j === S.d - 1) await put(i === doorI ? 'st_wall-door' : 'st_wall-window', cx, cz + 0.5, 0, 0, 'south');
    if (j === 0) await put(i % 2 ? 'st_wall-window' : 'st_wall', cx, cz - 0.5, 0, 0, 'walls');
    if (i === 0) await put('st_wall', cx - 0.5, cz, Math.PI / 2, 0, 'walls');
    if (i === S.w - 1) await put('st_wall', cx + 0.5, cz, Math.PI / 2, 0, 'walls');
  }
  const fades = {};
  for (const [k, list] of Object.entries(groups)) {
    if (k === 'floor') continue;
    const u = { value: 1 }; fades[k] = u; const cache = new Map();
    for (const o of list) o.traverse(m => { if (!m.isMesh) return; if (!cache.has(m.material)) { const fm = makeFadeable(m.material, 'uniform'); fm.userData.fade = u; cache.set(m.material, fm); } m.material = cache.get(m.material); });
  }
  const hw = S.w * tile / 2, hd = S.d * tile / 2, t = 0.4, doorX = S.x + (doorI - (S.w - 1) / 2) * tile;
  W.colliders.addBox(S.x, S.z - hd, hw, t, 'wall'); W.colliders.addBox(S.x - hw, S.z, t, hd, 'wall'); W.colliders.addBox(S.x + hw, S.z, t, hd, 'wall');
  const lw = (doorX - 1.0) - (S.x - hw), rw = (S.x + hw) - (doorX + 1.0);
  W.colliders.addBox(S.x - hw + lw / 2, S.z + hd, lw / 2, t, 'wall'); W.colliders.addBox(S.x + hw - rw / 2, S.z + hd, rw / 2, t, 'wall');
  W.buildings.push({ ...S, group: g, groups, fades, hw, hd, doorX, doorZ: S.z + hd, inside: false });
  W.reserve([S.x, S.z, 8]); W.reserve([doorX, S.z + hd + 2, 3]);
  const y = T.groundHeight(S.x, S.z) + 0.04;
  const F = (id, dx, dz, rot = 0, o = {}) => W.placeProp(id, S.x + dx, S.z + dz, rot, { y, ...o });
  await F('st_computer-wide', -3.5, -3.4); await F('st_computer-wide', 0, -3.4); await F('st_display-wall-wide', 3.6, -3.7, 0, { collide: false });
  await F('st_bed-single', -4.8, 0.4, 0, { r: 0.9 }); await F('st_table-display-planet', -2.5, -0.6, 0, { r: 1.0 });
  await F('st_computer-system', 5.0, -0.6, -Math.PI / 2, { r: 0.7 }); await F('st_container-tall', 5.0, 3.0, 0, { r: 0.6 });
  W.interactables.push({ x: S.x + 4.2, z: S.z - 0.6, r: 1.7, label: 'Storage', kind: 'storage' });
}

// Snowy vegetation, crystals and frost grass for the plateau.
export function scatterRegion2(W, r) {
  const pick = a => a[Math.floor(r() * a.length)];
  const T = W.terrain;
  for (let z = -250; z < -130; z += 4.2) for (let x = -90; x < 90; x += 4.2) {
    const px = x + (r() - 0.5) * 3.6, pz = z + (r() - 0.5) * 3.6;
    const n = fbm(px * 0.09 + 13, pz * 0.09 - 2);
    if (inPond(px, pz) || Math.hypot(px - R2.crater.x, pz - R2.crater.z) < R2.crater.r + 1) {
      if (r() < 0.08 && !inPond(px, pz) && W.canPlant(px, pz, 1.5, { maxSlope: 0.9 })) W.plant(pick(['td_detail-crystal', 'sk_rock_crystals']), px, pz, r, { scale: 0.8 + r() * 0.5 });
      continue;
    }
    const edge = Math.min(px + 92, 92 - px, pz + 252);
    if ((n > 0.52 && r() < 0.7) || (edge < 16 && r() < 0.6)) {
      if (W.canPlant(px, pz, 2.6, { maxSlope: edge < 16 ? 1.1 : 0.55 })) W.plant(r() < 0.15 ? 'td_snowtree' : pick(['ntree_pineTallB_detailed', 'ntree_pineTallC_detailed', 'ntree_pineRoundD', 'ntree_pineDefaultA', 'ntree_pineRoundF', 'pine']), px, pz, r);
    } else if (r() < 0.025) {
      if (W.canPlant(px, pz, 1.8)) W.plant(pick(['td_snow-detail-rocks-large', 'td_detail-crystal', 'sb_rock_A', 'sb_rock_B']), px, pz, r, { scale: 0.4 + r() * 0.3 });
    }
  }
}
