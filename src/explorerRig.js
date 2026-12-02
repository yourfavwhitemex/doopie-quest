// Auto-rig for the Doodle Dude explorer.
// The supplied Explorer.glb is a static mesh made of named parts. At load time we take the KayKit
// Rig_Medium skeleton (from the Character Animations pack), pose it in its idle pose, move its joints to
// the explorer's proportions, and bind each part (legs, shoes, sleeves, hands, head, backpack…) to the
// matching bones. The pack's clips (idle, walk, run, interact, cheer…) then drive the explorer directly.
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

// Joint targets in explorer model space (Y-up, facing +Z, feet at 0). ".l" bones sit on +X (the wand arm).
const J = {
  hips: [0, 0.85, 0], spine: [0, 0.95, 0], chest: [0, 1.14, 0], head: [0, 1.33, 0],
  upperlegl: [0.13, 0.84, 0], lowerlegl: [0.14, 0.55, 0.01], footl: [0.15, 0.2, 0], toesl: [0.15, 0.06, 0.18],
  upperlegr: [-0.13, 0.84, 0], lowerlegr: [-0.14, 0.55, 0.01], footr: [-0.15, 0.2, 0], toesr: [-0.15, 0.06, 0.18],
  upperarml: [0.2, 1.27, 0.02], lowerarml: [0.37, 1.1, 0.08], wristl: [0.49, 1.22, 0.14], handl: [0.5, 1.28, 0.14],
  upperarmr: [-0.2, 1.27, 0.0], lowerarmr: [-0.39, 1.04, 0.06], wristr: [-0.25, 1.02, 0.2], handr: [-0.22, 1.03, 0.22],
};
const HEAD_PARTS = /^(Head|Ear|Hair|Floating)/;
const BACK_PARTS = /^(Case|Glass|Pink_shoulder|Hose_intake|Cream_top|Gauge|High_collar)/;

function partBones(name, p) {
  // Returns [[boneName, weight], ...] for a vertex position p (model space).
  const side = p.x >= 0 ? 'l' : 'r';
  if (HEAD_PARTS.test(name)) return [['head', 1]];
  if (BACK_PARTS.test(name)) return [['chest', 1]];
  if (name === 'Sweater_body') return p.y > 1.02 ? [['chest', 1]] : [['spine', 1]];
  if (name === 'Trousers_waist') return [['hips', 1]];
  if (/^Trouser_leg/.test(name)) { const t = THREE.MathUtils.smoothstep(p.y, 0.5, 0.62); return [['upperleg' + side, t], ['lowerleg' + side, 1 - t]]; }
  if (/^White_sock/.test(name)) return [['lowerleg' + side, 1]];
  if (/^(Blue_shoe|Shoe_white)/.test(name)) return [['foot' + side, 1]];
  if (/sleeve$/.test(name)) {
    const s = name.startsWith('Right') ? 'l' : 'r';
    const sh = new THREE.Vector3(...J['upperarm' + s]), el = new THREE.Vector3(...J['lowerarm' + s]);
    const dS = p.distanceTo(sh), dE = p.distanceTo(el);
    const t = THREE.MathUtils.clamp((dE - dS) / 0.12 * 0.5 + 0.5, 0, 1);
    return [['upperarm' + s, t], ['lowerarm' + s, 1 - t]];
  }
  if (/^(Right_hand|Grip_finger|Catcher|Wand_coupling)/.test(name)) return [['handl', 1]];
  if (/^(Left_hand|Left_finger)/.test(name)) return [['handr', 1]];
  if (name === 'Connected_flexible_hose') {
    const d = p.distanceTo(new THREE.Vector3(0.51, 1.22, 0.15));
    const t = THREE.MathUtils.smoothstep(d, 0.2, 0.45); return [['handl', 1 - t], ['chest', t]];
  }
  return null; // nearest-bone fallback
}

export async function rigExplorer(explorerScene, mannequinGltf, clipGltfs) {
  const rig = skeletonClone(mannequinGltf.scene);
  const remove = []; rig.traverse(o => { if (o.isMesh) remove.push(o); }); remove.forEach(o => o.parent.remove(o));
  const bones = {}; rig.traverse(o => { if (o.isBone) bones[o.name] = o; });
  // Clips: keep rotations; keep hip translation only (rescaled to the explorer's longer legs).
  const clips = {};
  for (const g of clipGltfs) for (const c of g.animations) {
    const cc = c.clone();
    cc.tracks = cc.tracks.filter(t => !t.name.startsWith('handslot') && (t.name.endsWith('.quaternion') || t.name === 'hips.position'));
    clips[cc.name] = cc;
  }
  // Pose the skeleton in Idle_A, then move joints to the explorer's proportions (parents before children).
  const mixer = new THREE.AnimationMixer(rig);
  // Sample the idle pose. (Don't stop the action: stopping restores the original T-pose rotations.)
  if (clips.Idle_A) { mixer.clipAction(clips.Idle_A).play(); mixer.update(0.001); }
  rig.updateMatrixWorld(true);
  const idleHips = bones.hips.position.clone();
  const order = []; bones.root.traverse(b => { if (b.isBone) order.push(b); });
  const inv = new THREE.Matrix4();
  for (const b of order) {
    const t = J[b.name]; if (!t) continue;
    b.parent.updateMatrixWorld(true);
    b.position.copy(new THREE.Vector3(...t).applyMatrix4(inv.copy(b.parent.matrixWorld).invert()));
    b.updateMatrixWorld(true);
  }
  // handslot bones follow their hands
  rig.updateMatrixWorld(true);
  const fittedHips = bones.hips.position.clone();
  const hipK = (J.hips[1]) / Math.max(0.1, idleHips.y);
  for (const c of Object.values(clips)) for (const tr of c.tracks) if (tr.name === 'hips.position') {
    for (let i = 0; i < tr.values.length; i += 3) {
      tr.values[i] = fittedHips.x + (tr.values[i] - idleHips.x) * hipK;
      tr.values[i + 1] = fittedHips.y + (tr.values[i + 1] - idleHips.y) * hipK;
      tr.values[i + 2] = fittedHips.z + (tr.values[i + 2] - idleHips.z) * hipK;
    }
  }
  const boneList = order;
  const boneIndex = Object.fromEntries(boneList.map((b, i) => [b.name, i]));
  const bonePos = boneList.map(b => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
  const skeleton = new THREE.Skeleton(boneList); // inverses from the fitted idle pose = bind pose

  explorerScene.updateMatrixWorld(true);
  const skinned = [], allPos = [], allSkin = [];
  const tmp = new THREE.Vector3();
  explorerScene.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    const pos = g.attributes.position, n = pos.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      tmp.fromBufferAttribute(pos, i);
      let bw = partBones(o.name, tmp);
      if (!bw) { let best = 0, bd = 1e9; bonePos.forEach((bp, k) => { const d = bp.distanceToSquared(tmp); if (d < bd) { bd = d; best = k; } }); bw = [[boneList[best].name, 1]]; }
      bw.slice(0, 4).forEach(([bn, w], k) => { si[i * 4 + k] = boneIndex[bn] ?? 0; sw[i * 4 + k] = w; });
      allPos.push(tmp.x, tmp.y, tmp.z); allSkin.push(si.slice(i * 4, i * 4 + 4), sw.slice(i * 4, i * 4 + 4));
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const sm = new THREE.SkinnedMesh(g, o.material);
    sm.name = o.name; sm.renderOrder = o.renderOrder; sm.castShadow = o.castShadow; sm.receiveShadow = o.receiveShadow; sm.frustumCulled = false;
    sm.userData = { ...o.userData };
    skinned.push(sm);
  });
  const root = new THREE.Group(); root.add(rig);
  for (const sm of skinned) { root.add(sm); sm.bind(skeleton, new THREE.Matrix4()); }
  return { root, rig, bones, skeleton, clips, mixer, skinned, allPos, allSkin };
}

// Skins a separate outline shell by copying weights from the nearest explorer vertex.
export function skinOutline(outlineObj, R) {
  const cell = 0.04, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < R.allPos.length / 3; i++) {
    const k = key(R.allPos[i * 3], R.allPos[i * 3 + 1], R.allPos[i * 3 + 2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
  }
  const out = [];
  outlineObj.updateMatrixWorld(true);
  outlineObj.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    const pos = g.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      let best = -1, bd = 1e9;
      for (let r = 1; r <= 3 && best < 0; r++)
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
          const l = grid.get(`${cx + a},${cy + b},${cz + c}`); if (!l) continue;
          for (const v of l) { const d = (R.allPos[v * 3] - x) ** 2 + (R.allPos[v * 3 + 1] - y) ** 2 + (R.allPos[v * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = v; } }
        }
      if (best < 0) { si[i * 4] = 0; sw[i * 4] = 1; continue; }
      si.set(R.allSkin[best * 2], i * 4); sw.set(R.allSkin[best * 2 + 1], i * 4);
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const sm = new THREE.SkinnedMesh(g, o.material); sm.frustumCulled = false; sm.castShadow = false;
    R.root.add(sm); sm.bind(R.skeleton, new THREE.Matrix4()); out.push(sm);
  });
  return out;
}
