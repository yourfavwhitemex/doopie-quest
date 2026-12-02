// Original chibi characters for the player and NPCs (built from primitives in the pastel style).
import * as THREE from 'three';
import { toon, addOutline, contactShadow } from './materials.js';
import { prepareEnv, instantiate, loadExplorer, loadGLTFFull } from './assets.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

const geo = {
  head: new THREE.SphereGeometry(0.34, 20, 16),
  body: new THREE.CapsuleGeometry(0.24, 0.26, 6, 14),
  leg: new THREE.CapsuleGeometry(0.085, 0.2, 4, 8),
  arm: new THREE.CapsuleGeometry(0.07, 0.2, 4, 8),
  eye: new THREE.SphereGeometry(0.045, 8, 6),
  capTop: new THREE.SphereGeometry(0.36, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
  brim: new THREE.CylinderGeometry(0.3, 0.3, 0.04, 18, 1, false, -Math.PI / 2, Math.PI),
  bun: new THREE.SphereGeometry(0.16, 12, 10),
  pack: new THREE.BoxGeometry(0.34, 0.36, 0.18),
  coat: new THREE.CylinderGeometry(0.22, 0.36, 0.5, 16),
};
for (const g of Object.values(geo)) g.computeBoundingSphere();
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x241a33 });

export const LOOKS = {
  player:   { skin: '#ffe1cc', shirt: '#7fd4ee', pants: '#8b7bd8', hat: '#ff9fc8', brim: '#ffffff', pack: '#ffd86b' },
  rival:    { skin: '#ffd9c2', shirt: '#b8a6ec', pants: '#5d5480', hair: '#ff9b7a', bun: true },
  prof:     { skin: '#ffe1cc', shirt: '#ffffff', pants: '#8fb7d9', hair: '#c9c9d9', coat: '#ffffff' },
  mom:      { skin: '#ffd9c2', shirt: '#ffb3c9', pants: '#f2e0ff', hair: '#8a5a44', bun: true },
  nurse:    { skin: '#ffe1cc', shirt: '#ffc2dc', pants: '#ffffff', hair: '#ff8fb8', hat: '#ffffff', brim: '#ffc2dc' },
  clerk:    { skin: '#f0c8a8', shirt: '#7fdca0', pants: '#6b8f7a', hat: '#7fdca0', brim: '#ffffff' },
  villager: { skin: '#ffd9c2', shirt: '#ffd86b', pants: '#7a6fb0', hair: '#5a4060' },
  chef:     { skin: '#ffe1cc', shirt: '#ffffff', pants: '#ff9fc8', hat: '#ffffff', brim: '#ffffff' },
  villager2:{ skin: '#e8b896', shirt: '#9be3b4', pants: '#5d5480', hair: '#2d2238', bun: true },
  hiker:    { skin: '#f0c8a8', shirt: '#f6a66b', pants: '#6b5a4a', hat: '#b38a5a', brim: '#b38a5a' },
  angler:   { skin: '#ffd9c2', shirt: '#7fd4ee', pants: '#3f5d8a', hat: '#fff3b0', brim: '#fff3b0' },
  guard:    { skin: '#ffd9c2', shirt: '#b8a6ec', pants: '#3a3150', hat: '#6b5aa8', brim: '#3a3150' },
};

// Size of people (player, townsfolk, trainers) relative to the world. Doopies are not affected.
export const CHAR_SCALE = 1.3;

export function buildCharacter(lookId) {
  const L = LOOKS[lookId] || LOOKS.villager;
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const M = c => toon({ color: c });
  const mk = (g, mat, x, y, z, outline = 0.035) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; if (outline) addOutline(m, outline); return m; };
  const legL = mk(geo.leg, M(L.pants), -0.11, 0.18, 0), legR = mk(geo.leg, M(L.pants), 0.11, 0.18, 0);
  rig.add(legL, legR);
  const body = mk(L.coat ? geo.coat : geo.body, M(L.coat || L.shirt), 0, 0.62, 0); rig.add(body);
  if (L.coat) rig.add(mk(geo.body, M(L.shirt), 0, 0.66, 0.02, 0));
  const armL = mk(geo.arm, M(L.shirt), -0.3, 0.62, 0), armR = mk(geo.arm, M(L.shirt), 0.3, 0.62, 0);
  armL.rotation.z = 0.25; armR.rotation.z = -0.25; rig.add(armL, armR);
  const head = mk(geo.head, M(L.skin), 0, 1.12, 0); rig.add(head);
  const eL = new THREE.Mesh(geo.eye, eyeMat); eL.position.set(-0.11, 1.12, -0.31);
  const eR = new THREE.Mesh(geo.eye, eyeMat); eR.position.set(0.11, 1.12, -0.31); rig.add(eL, eR);
  if (L.hat) {
    const cap = mk(geo.capTop, M(L.hat), 0, 1.2, 0.02, 0.03); rig.add(cap);
    const brim = mk(geo.brim, M(L.brim || L.hat), 0, 1.22, -0.18, 0); brim.scale.set(1, 1, 1.2); rig.add(brim);
  } else if (L.hair) {
    const hair = mk(geo.capTop, M(L.hair), 0, 1.16, 0.04, 0.03); hair.scale.set(1.02, 1.0, 1.02); rig.add(hair);
    if (L.bun) rig.add(mk(geo.bun, M(L.hair), 0, 1.5, 0.12, 0.03));
  }
  if (L.pack) rig.add(mk(geo.pack, M(L.pack), 0, 0.7, 0.26, 0.03));
  const sh = contactShadow(0.42, 0.3); sh.position.y = 0.03; root.add(sh);
  root.userData.anim = { legL, legR, armL, armR, rig, t: 0 };
  root.userData.height = 1.5 * CHAR_SCALE; root.scale.setScalar(CHAR_SCALE);
  return root;
}

// ---- Animated townsfolk: KayKit mannequin (rigged) tinted in pastel, driven by the Character Animations clips ----
let mannequinSrc = null;
async function mannequinAssets() {
  if (!mannequinSrc) mannequinSrc = (async () => {
    const base = await loadGLTFFull('assets/npc/Mannequin_Medium.glb');
    const clips = {};
    for (const f of ['General', 'MovementBasic', 'Tools', 'Simulation']) {
      try { const g = await loadGLTFFull(`assets/npc/Rig_Medium_${f}.glb`); for (const c of g.animations) { c.tracks = c.tracks.filter(t => !t.name.startsWith('handslot')); clips[c.name] = c; } } catch {}
    }
    return { scene: base.scene, clips };
  })();
  return mannequinSrc;
}
export async function buildMannequin(lookId, startAnim = 'Idle_A') {
  const L = LOOKS[lookId] || LOOKS.villager;
  const { scene, clips } = await mannequinAssets();
  const model = skeletonClone(scene);
  const tint = c => toon({ color: c });
  const mats = { skin: tint(L.skin), shirt: tint(L.coat || L.shirt), pants: tint(L.pants) };
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    o.material = /Head/.test(o.name) ? mats.skin : /Leg/.test(o.name) ? mats.pants : mats.shirt;
  });
  const head = model.getObjectByName('head');
  if (head && (L.hat || L.hair)) {
    const cap = new THREE.Mesh(geo.capTop, toon({ color: L.hat || L.hair }));
    cap.scale.setScalar(1.25); cap.position.set(0, 0.42, 0.02); head.add(cap); addOutline(cap, 0.03);
    if (L.bun) { const b = new THREE.Mesh(geo.bun, toon({ color: L.hair })); b.position.set(0, 0.9, -0.15); head.add(b); }
  }
  const root = new THREE.Group(); const rig = new THREE.Group(); root.add(rig);
  model.scale.setScalar(1.55 / 2.2); model.rotation.y = Math.PI; rig.add(model);
  const sh = contactShadow(0.42, 0.3); sh.position.y = 0.03; root.add(sh);
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  const play = (name, fade = 0.25, once = false) => {
    const clip = clips[name]; if (!clip) return;
    const a = actions[name] ||= mixer.clipAction(clip);
    if (root.userData.current === a && !once) return;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.fadeIn(fade).play();
    if (root.userData.current && root.userData.current !== a) root.userData.current.fadeOut(fade);
    root.userData.current = a;
  };
  root.userData = { anim: { rig, t: 0, mixer, mannequin: true }, height: 1.55 * CHAR_SCALE, play, base: startAnim, current: null };
  root.scale.setScalar(CHAR_SCALE);
  root.userData.play = play;
  play(startAnim, 0);
  mixer.update(Math.random() * 2);
  return root;
}

// The player character: the supplied Doodle Dude explorer (static mesh, whole-body motion only).
export async function buildPlayer() {
  const root = new THREE.Group(); const rig = new THREE.Group(); root.add(rig);
  try { const ex = await loadExplorer(1.72); rig.add(ex); root.userData.explorer = ex; }
  catch { const fb = buildCharacter('player'); return fb; }
  const sh = contactShadow(0.5, 0.3); sh.position.y = 0.03; root.add(sh);
  root.userData.anim = { rig, t: 0, explorer: true, ex: root.userData.explorer };
  root.userData.height = 1.72 * CHAR_SCALE; root.scale.setScalar(CHAR_SCALE);
  return root;
}

// Characters supplied in the environment kits (used for two trainers).
export async function buildKitCharacter(envId) {
  const prep = await prepareEnv(envId);
  const root = new THREE.Group(); const rig = new THREE.Group(); root.add(rig);
  const m = instantiate(prep); m.rotation.y = Math.PI; rig.add(m);
  const sh = contactShadow(0.42, 0.3); sh.position.y = 0.03; root.add(sh);
  root.userData.anim = { rig, t: 0 };
  root.userData.height = prep.size.y * CHAR_SCALE; root.scale.setScalar(CHAR_SCALE);
  return root;
}

// Walk cycle / idle breathing.
export function animateCharacter(ch, dt, speed) {
  const a = ch.userData.anim; if (!a) return;
  if (a.mannequin) {
    const want = speed > 4.5 ? 'Running_A' : speed > 0.1 ? 'Walking_A' : ch.userData.base;
    if (!ch.userData.busy) ch.userData.play(want);
    a.mixer.update(dt);
    return;
  }
  a.t += dt * (speed > 0.1 ? 6 + speed * 1.3 : 2);
  const sw = speed > 0.1 ? Math.sin(a.t) * Math.min(1, speed / 4) : 0;
  if (a.legL) { a.legL.rotation.x = sw * 0.7; a.legR.rotation.x = -sw * 0.7; a.armL.rotation.x = -sw * 0.6; a.armR.rotation.x = sw * 0.6; }
  a.rig.position.y = speed > 0.1 ? Math.abs(Math.sin(a.t)) * 0.06 : Math.sin(a.t) * 0.012;
  if (a.explorer && a.ex?.userData.rigged) {
    // Skeletal animation from the Character Animations pack
    const u = a.ex.userData;
    if (!u.busy) {
      if (speed > 5.5) u.play('Running_A', 0.2, false, speed / 6.5);
      else if (speed > 0.1) u.play('Walking_A', 0.2, false, Math.max(0.6, speed / 3.2));
      else u.play('Idle_A', 0.3);
    }
    u.mixer.update(dt);
    a.rig.position.y = 0; a.rig.rotation.set(0, 0, 0);
    return;
  }
  if (a.explorer) {
    // Restrained waddle and lean while walking; the gauge needle wobbles with each step.
    a.rig.rotation.z = speed > 0.1 ? Math.sin(a.t) * 0.05 : 0;
    a.rig.rotation.x = speed > 0.1 ? -Math.min(0.12, speed * 0.015) : 0;
    const n = ch.userData.explorer?.userData.needle; if (n) n.rotation.z = Math.sin(a.t * 0.7) * (speed > 0.1 ? 0.5 : 0.1);
  }
}
