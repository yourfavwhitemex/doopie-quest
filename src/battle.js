// Turn-based battles: a small 3D arena per habitat plus the rules engine.
import * as THREE from 'three';
import { toon, contactShadow } from './materials.js';
import { Vfx } from './vfx.js';
import { terrainTexture } from './terrainTextures.js';
import { loadDoopie, doopieTargetHeight, prepareEnv, instantiate, loadExplorer, setCaseContents } from './assets.js';
import { MOVES, AFFINITIES, STATUS, ITEMS, effectiveness, calcStats, speciesOf, stageOf, displayName,
  xpForLevel, xpYield, movesAtLevel, canEvolve, makeCreature } from './data/gamedata.js';

const HABITATS = {
  meadow: { tex: 'grass', sky: ['#cfefff', '#fdf3ff'], ground: '#a8ebbd', ring: '#f7dcc3', props: ['mtree', 'ttreehigh', 'mtreehigh', 'kbush1_A', 'kbush2_B', 'autumn', 'kbush4_C'] },
  forest: { tex: 'forest', sky: ['#bfe9d6', '#f2fff6'], ground: '#86d4a0', ring: '#d9f0c8', props: ['ktree1_A', 'ktree2_B', 'ktree3_A', 'ktree4_B', 'ktree2_D', 'kbush1_C', 'kbush3_A'] },
  lake:   { tex: 'sand', sky: ['#bdf0ff', '#fff6fb'], ground: '#ffd6b3', ring: '#ffe9d4', water: true, props: ['ktree3_B', 'mtree', 'krock1_B', 'kbush2_A', 'ttree'] },
  rocky:  { tex: 'ridge', sky: ['#e6dcff', '#fff4f8'], ground: '#c9bdf0', ring: '#e4dcfa', props: ['pine', 'rockstall', 'krock1_D', 'pinecrooked', 'kbare1_A', 'trock'] },
  cave:   { tex: 'cave', sky: ['#5c4c8f', '#9a88cf'], ground: '#9d8bd0', ring: '#b7a8e6', props: ['rockstall', 'grocks', 'krock2_C', 'rockstall', 'lightpost'] },
  snow:   { tex: 'snow', sky: ['#cfe3ff', '#fbf8ff'], ground: '#eceaff', ring: '#ffffff', props: ['ntree_pineTallB_detailed', 'ntree_pineRoundD', 'td_snow-detail-rocks-large', 'td_detail-crystal', 'ntree_pineDefaultA'] },
  crater: { tex: 'crater', sky: ['#b9a8e6', '#f6eaff'], ground: '#cbbde9', ring: '#e4dcfa', props: ['sk_rock_crystalsLargeA', 'td_detail-crystal-large', 'sk_rock_crystals', 'sb_rock_A', 'sk_meteor_detailed'] },
  launch: { tex: 'fire', sky: ['#3d3a78', '#c9b6ff'], ground: '#d9d4f2', ring: '#ffffff', props: ['sb_windturbine_tall', 'sb_solarpanel', 'sk_satelliteDish_large', 'sb_containers_A', 'sb_lander_A'] },
  evolve: { sky: ['#ffe3f4', '#e3f4ff'], ground: '#ffffff', ring: '#ffe9f5', props: [] },
};

function gradientTex(top, bottom) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export function buildCapsule() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon({ color: '#9be8c0' }));
  const bot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon({ color: '#ffb6d9' }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 24), toon({ color: '#c9b6ff' })); band.rotation.x = Math.PI / 2;
  const btn = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), toon({ color: '#ffffff' })); btn.position.set(0, 0, -0.21); btn.scale.z = 0.5;
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), toon({ color: '#ff8fb8' })); heart.position.set(0, 0, -0.235);
  const outline = new THREE.Mesh(new THREE.SphereGeometry(0.235, 16, 12), new THREE.MeshBasicMaterial({ color: 0x241a33, side: THREE.BackSide }));
  g.add(top, bot, band, btn, heart, outline);
  g.traverse(o => { if (o.isMesh && o !== outline) o.castShadow = true; });
  return g;
}

export class BattleScene {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
    this.hemi = new THREE.HemisphereLight('#fff6ff', '#c7e8d8', 1.3);
    this.sun = new THREE.DirectionalLight('#fffaf0', 1.9); this.sun.position.set(4, 9, 6); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024); Object.assign(this.sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
    this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.hemi, this.sun);
    this.arena = new THREE.Group(); this.scene.add(this.arena);
    this.tweens = []; this.time = 0; this.fx = []; this.vfx = new Vfx(this.scene, 0.03); this.statusFxs = {};
    this.slots = { player: { pos: new THREE.Vector3(-2.0, 0, 1.7) }, enemy: { pos: new THREE.Vector3(2.1, 0, -1.5) } };
    this.camBase = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.resetCam();
  }
  resetCam() {
    // Portrait screens are narrow, so the camera pulls back to keep both creatures in frame.
    if (this.portrait) { this.camBase.set(0.05, 6.2, 15.5); this.camLook.set(0.05, 0.5, 0.1); }
    else { this.camBase.set(0.4, 3.3, 8.4); this.camLook.set(0.1, 0.8, -0.2); }
  }
  resize(w, h) {
    this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 50 : 34;
    this.portrait = w / h < 1; this.resetCam();
    // The lower part of the screen holds the battle UI, so shift the view to frame the creatures above it.
    const shift = w / h < 1 ? 0.22 : h < 560 ? 0.08 : 0.12;
    this.camera.setViewOffset(w, h, 0, h * shift, w, h);
    this.camera.updateProjectionMatrix();
  }
  async setup(habitat) {
    this.arena.clear(); this.fx = []; this.vfx.clear(); this.statusFxs = {}; this.extraAnims = [];
    const H = HABITATS[habitat] || HABITATS.meadow;
    this.scene.background = gradientTex(H.sky[0], H.sky[1]);
    this.scene.fog = new THREE.Fog(H.sky[1], 18, 42);
    const gc = new THREE.Color(H.ground).lerp(new THREE.Color('#ffffff'), 0.55);
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 0.4, 48), toon(H.tex ? { color: gc, map: terrainTexture(H.tex, 7) } : { color: H.ground }));
    ground.position.y = -0.2; ground.receiveShadow = true; this.arena.add(ground);
    for (const s of Object.values(this.slots)) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.08, 36), toon({ color: H.ring }));
      pad.position.copy(s.pos).setY(0.02); pad.receiveShadow = true; this.arena.add(pad);
    }
    if (H.water) { const w = new THREE.Mesh(new THREE.PlaneGeometry(60, 14), toon({ color: '#d6f6ff', map: terrainTexture('water', 4) })); w.rotation.x = -Math.PI / 2; w.position.set(0, 0.03, -10); this.arena.add(w); }
    this.hemi.intensity = habitat === 'cave' ? 0.8 : 1.3;
    if (habitat !== 'evolve') {
      try {
        this.explorer = await loadExplorer(2.0);
        const ep = this.explorerPos = new THREE.Vector3(this.portrait ? -3.0 : -3.5, 0, -1.4);
        this.explorer.position.copy(ep);
        const tgt = this.slots.enemy.pos; this.explorer.rotation.y = Math.atan2(-(tgt.x - ep.x), -(tgt.z - ep.z));
        const sh = contactShadow(0.65, 0.35); sh.position.copy(ep).setY(0.05);
        this.arena.add(this.explorer, sh);
      } catch { this.explorer = null; }
    } else this.explorer = null;
    let i = 0;
    for (const id of H.props) for (let k = 0; k < 3; k++) {
      try {
        const prep = await prepareEnv(id); const o = instantiate(prep);
        const a = -Math.PI * 0.95 + (i++ / (H.props.length * 3)) * Math.PI * 0.9 + Math.sin(i * 7.3) * 0.08;
        const r = 9 + Math.abs(Math.sin(i * 3.1)) * 5;
        o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r - 1); o.rotation.y = i * 1.7; o.scale.setScalar(0.9 + (i % 3) * 0.15);
        this.arena.add(o);
      } catch { /* missing assets are reported by the loader */ }
    }
  }
  async placeCreature(side, creature, appear = true) {
    const slot = this.slots[side];
    if (slot.obj) { this.arena.remove(slot.obj); slot.obj = null; }
    if (!creature) return;
    const h = doopieTargetHeight(creature.key, 1.45);
    const holder = new THREE.Group();
    try { const m = await loadDoopie(creature.key, h); holder.add(m); if (m.userData.animated) Object.defineProperty(holder.userData, 'anim', { value: m, enumerable: false }); }
    catch { holder.add(missingMarker(creature.key)); }
    const sh = contactShadow(0.85, 0.32); sh.position.y = 0.07; holder.add(sh);
    holder.position.copy(slot.pos);
    const other = this.slots[side === 'player' ? 'enemy' : 'player'].pos;
    holder.rotation.y = Math.atan2(-(other.x - slot.pos.x), -(other.z - slot.pos.z));
    this.arena.add(holder); slot.obj = holder; slot.baseRot = holder.rotation.y;
    if (appear) { holder.scale.setScalar(0.01); await this.anim(0.35, t => holder.scale.setScalar(Math.max(0.01, ease(t)))); this.burst(slot.pos.clone().setY(0.6), '#ffffff', 14); }
  }
  // ---- tween helpers ----
  anim(dur, fn) { return new Promise(res => this.tweens.push({ t: 0, dur, fn, res })); }
  wait(s) { return this.anim(s, () => {}); }
  update(dt) {
    this.time += dt;
    for (const tw of [...this.tweens]) {
      tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(k);
      if (k >= 1) { this.tweens.splice(this.tweens.indexOf(tw), 1); tw.res(); }
    }
    // Restrained idle bob
    for (const [side, s] of Object.entries(this.slots)) if (s.obj) {
      const A = s.obj.userData.anim;
      if (A) { A.userData.play(s.busy ? 'Move' : 'Idle', 0.15, s.busy ? 1.4 : 1); A.userData.mixer.update(dt); }
      else if (!s.busy) s.obj.position.y = Math.abs(Math.sin(this.time * 2.2 + (side === 'enemy' ? 1 : 0))) * 0.05;
    }
    for (const m of this.extraAnims || []) m.userData.mixer.update(dt);
    for (const p of [...this.fx]) {
      p.life -= dt; p.obj.position.addScaledVector(p.v, dt); p.v.y -= 4 * dt;
      p.obj.material.opacity = Math.max(0, p.life / p.max);
      if (p.life <= 0) { this.arena.remove(p.obj); this.fx.splice(this.fx.indexOf(p), 1); }
    }
    this.vfx.update(dt);
    if (this.explorer?.userData.mixer) this.explorer.userData.mixer.update(dt);
    const sway = Math.sin(this.time * 0.4) * 0.15;
    this.camera.position.copy(this.camBase).add(new THREE.Vector3(sway, 0, 0));
    this.camera.lookAt(this.camLook);
  }
  // Pixel VFX at a creature slot
  vfxAt(side, key, opts = {}) {
    const s = this.slots[side]; const p = s.pos.clone().setY(opts.y ?? 0.75);
    return this.vfx.play(key, p, { scale: opts.scale || 1.15, duration: opts.duration });
  }
  setStatus(side, status) {
    const cur = this.statusFxs[side];
    if (cur && cur.status === status) return;
    if (cur) this.vfx.stop(cur.fx);
    this.statusFxs[side] = null;
    const s = this.slots[side];
    if (status && s.obj) this.statusFxs[side] = { status, fx: this.vfx.play(status, s.obj.position.clone().setY(1.9), { persistent: true, follow: s.obj, offset: new THREE.Vector3(0, 1.85, 0), scale: 0.9 }) };
  }
  burst(pos, color, n = 16, speed = 3) {
    const tex = dotTex();
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false }));
      sp.position.copy(pos); sp.scale.setScalar(0.18 + Math.random() * 0.2);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random()));
      this.arena.add(sp); this.fx.push({ obj: sp, v, life: 0.6 + Math.random() * 0.3, max: 0.9 });
    }
  }
  async lunge(side) {
    const s = this.slots[side]; if (!s.obj) return; s.busy = true;
    const o = this.slots[side === 'player' ? 'enemy' : 'player'].pos;
    const dir = o.clone().sub(s.pos).setY(0).normalize();
    await this.anim(0.18, t => { s.obj.position.copy(s.pos).addScaledVector(dir, ease(t) * 1.4); s.obj.position.y = Math.sin(t * Math.PI) * 0.35; });
    await this.anim(0.22, t => { s.obj.position.copy(s.pos).addScaledVector(dir, (1 - ease(t)) * 1.4); });
    s.busy = false;
  }
  async projectile(from, to, color) {
    const a = this.slots[from].pos.clone().setY(0.8), b = this.slots[to].pos.clone().setY(0.7);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color, transparent: true, depthWrite: false })); sp.scale.setScalar(0.55);
    this.arena.add(sp);
    this.hop(from);
    await this.anim(0.38, t => { sp.position.lerpVectors(a, b, t); sp.position.y += Math.sin(t * Math.PI) * 0.8; sp.scale.setScalar(0.45 + Math.sin(t * 20) * 0.08); });
    this.arena.remove(sp);
  }
  async hop(side) {
    const s = this.slots[side]; if (!s.obj) return; s.busy = true;
    await this.anim(0.3, t => { s.obj.position.y = Math.sin(t * Math.PI) * 0.4; }); s.busy = false;
  }
  async recoil(side, strong) {
    const s = this.slots[side]; if (!s.obj) return; s.busy = true;
    const o = this.slots[side === 'player' ? 'enemy' : 'player'].pos;
    const dir = s.pos.clone().sub(o).setY(0).normalize();
    const amp = strong ? 0.6 : 0.35;
    await this.anim(0.32, t => {
      s.obj.position.copy(s.pos).addScaledVector(dir, Math.sin(t * Math.PI) * amp);
      s.obj.rotation.y = s.baseRot + Math.sin(t * Math.PI * 4) * 0.2 * (1 - t);
      s.obj.visible = !(t < 0.6 && Math.floor(t * 14) % 2 === 1);
    });
    s.obj.visible = true; s.obj.rotation.y = s.baseRot; s.busy = false;
  }
  async faint(side) {
    const s = this.slots[side]; if (!s.obj) return; s.busy = true;
    this.setStatus(side, null); this.vfxAt(side, 'faint', { y: 0.1, scale: 1.4 });
    await this.anim(0.5, t => { s.obj.position.y = -ease(t) * 1.5; s.obj.scale.setScalar(1 - t * 0.3); });
    this.arena.remove(s.obj); s.obj = null; s.busy = false;
  }
  async withdraw(side) {
    const s = this.slots[side]; if (!s.obj) return;
    this.burst(s.pos.clone().setY(0.5), '#ffffff', 10, 2);
    await this.anim(0.25, t => s.obj.scale.setScalar(Math.max(0.01, 1 - t)));
    this.arena.remove(s.obj); s.obj = null;
  }
  async statusFx(side, color) { const s = this.slots[side]; this.burst(s.pos.clone().setY(1.2), color, 12, 1.4); await this.wait(0.4); }
  // Capture: the explorer's backpack catcher pulls the Doopie in through the wand into the glass case.
  async capture(wobbles, success, key, fainted) {
    const s = this.slots.enemy, ex = this.explorer;
    s.busy = true;
    if (fainted && !s.obj) { await this.placeCreature('enemy', { key }, false); s.obj.rotation.z = 1.2; s.obj.position.y = 0.1; s.busy = true; }
    const tipW = new THREE.Vector3(), caseW = new THREE.Vector3();
    const tip = () => ex ? ex.userData.wandTip.getWorldPosition(tipW) : this.slots.player.pos.clone().setY(1.2);
    this.audio?.sfxPlay('throw');
    if (ex?.userData.rigged) ex.userData.play('Interact', 0.2, true, 0.8);
    else if (ex) await this.anim(0.25, t => { ex.position.y = Math.sin(t * Math.PI) * 0.15; });
    // Suction stream: sparkles flow from the Doopie into the wand
    const from = s.pos.clone().setY(0.7);
    let streaming = true;
    (async () => { while (streaming) { this.stream(from, tip(), Math.random() < 0.5 ? '#c9b6ff' : '#9fe8ff'); await this.wait(0.04); } })();
    await this.wait(0.5);
    if (s.obj) {
      const start = s.obj.position.clone(), sc = s.obj.scale.x;
      await this.anim(0.7, t => {
        const k = ease(t); const p = start.clone().lerp(tip(), k); p.y += Math.sin(k * Math.PI) * 0.6;
        s.obj.position.copy(p); s.obj.scale.setScalar(Math.max(0.01, sc * (1 - k * 0.97))); s.obj.rotation.y += 0.25;
      });
      s.obj.visible = false;
    }
    streaming = false;
    this.burst(tip().clone(), '#ffffff', 10, 1.5);
    this.vfx.play('catcher', tip().clone(), { scale: 0.9 });
    if (ex) await setCaseContents(ex, key);
    // Checks: the case wobbles and the gauge needle swings
    for (let i = 0; i < wobbles; i++) {
      await this.wait(0.35); this.audio?.sfxPlay('wobble');
      await this.anim(0.45, t => {
        if (!ex) return; ex.userData.inner.rotation.z = Math.sin(t * Math.PI * 2) * 0.08;
        if (ex.userData.needle) ex.userData.needle.rotation.z = Math.sin(t * Math.PI * 3) * 1.2;
      });
    }
    await this.wait(0.3);
    const caseP = ex ? ex.userData.caseCenter.getWorldPosition(caseW).clone() : tip();
    if (success) {
      this.burst(caseP, '#ffe08a', 26, 2.2); this.burst(caseP, '#ff9fc8', 16, 2);
      this.vfx.play('capture', caseP.clone().add(new THREE.Vector3(0, 0.3, 0)), { scale: 1.6 });
      this.audio?.sfxPlay('capture'); if (ex?.userData.rigged) ex.userData.play('Cheering', 0.25, true);
      await this.wait(1.0); if (ex?.userData.rigged) setTimeout(() => ex.userData.play('Idle_A', 0.4), 1200);
      if (s.obj) { this.arena.remove(s.obj); s.obj = null; }
    } else {
      this.audio?.sfxPlay('breakout'); this.burst(tip().clone(), '#ffffff', 20, 3);
      if (ex?.userData.rigged) { ex.userData.play('Hit_A', 0.15, true); setTimeout(() => ex.userData.play('Idle_A', 0.4), 900); }
      if (ex) await setCaseContents(ex, null);
      if (s.obj) {
        s.obj.visible = true; const a = tip().clone();
        await this.anim(0.4, t => { const k = ease(t); s.obj.position.lerpVectors(a, fainted ? s.pos.clone().setY(0.1) : s.pos, k); s.obj.position.y += Math.sin(k * Math.PI) * 0.8; s.obj.scale.setScalar(Math.max(0.01, k)); });
      }
    }
    s.busy = false;
  }
  stream(a, b, color) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color, transparent: true, depthWrite: false }));
    const jitter = new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8);
    sp.position.copy(a).add(jitter); sp.scale.setScalar(0.12 + Math.random() * 0.12);
    this.arena.add(sp);
    const start = sp.position.clone();
    this.anim(0.35, t => { sp.position.lerpVectors(start, b, t * t); sp.material.opacity = 1 - t * 0.5; }).then(() => this.arena.remove(sp));
  }
  // Evolution: shimmer between the two forms. cancelRef.cancel stops it.
  async evolution(oldKey, newKey, cancelRef) {
    await this.setup('evolve');
    if (this.portrait) { this.camBase.set(0, 3.2, 10); this.camLook.set(0, 1.0, 0); } else { this.camBase.set(0, 2.2, 6.5); this.camLook.set(0, 1.0, 0); }
    const center = new THREE.Vector3(0, 0, 0);
    const mk = async key => { const g = new THREE.Group(); try { const m = await loadDoopie(key, doopieTargetHeight(key, 1.8)); g.add(m); if (m.userData.animated) this.extraAnims.push(m); } catch { g.add(missingMarker(key)); } g.rotation.y = Math.PI - 0.5; return g; };
    const a = await mk(oldKey), b = await mk(newKey);
    // Bright silhouette copies for the shimmer
    const glowA = a.clone(true), glowB = b.clone(true);
    const glowMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const gg of [glowA, glowB]) gg.traverse(o => { if (o.isMesh) o.material = o.userData.isOutline ? o.material : glowMat; });
    for (const o of [a, b, glowA, glowB]) { o.position.copy(center); this.arena.add(o); o.visible = false; }
    a.visible = true;
    const sh = contactShadow(1, 0.3); sh.position.y = 0.03; this.arena.add(sh);
    this.audio?.sfxPlay('evolve');
    let t = 0; const dur = 4.2;
    while (t < dur && !cancelRef.cancel) {
      const f = 1.5 + t * 3;
      const showNew = Math.sin(t * f * Math.PI) > 0.2 && t > 0.8;
      a.visible = false; glowA.visible = !showNew; glowB.visible = showNew;
      if (Math.random() < 0.3) this.burst(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5)), Math.random() < 0.5 ? '#ffd6ef' : '#d6f4ff', 2, 1);
      await this.wait(0.05); t += 0.05;
    }
    glowA.visible = glowB.visible = false;
    if (cancelRef.cancel) { a.visible = true; await this.wait(0.6); }
    else { b.visible = true; this.vfx.play('evolve', new THREE.Vector3(0, 0.05, 0), { scale: 2.2 }); this.burst(new THREE.Vector3(0, 1, 0), '#ffe08a', 40, 3.5); this.burst(new THREE.Vector3(0, 1, 0), '#ff9fc8', 30, 3); this.audio?.sfxPlay('evolved'); await this.anim(0.4, k => b.scale.setScalar(0.8 + 0.2 * ease(k))); await this.wait(1.2); }
    this.resetCam();
    return !cancelRef.cancel;
  }
}
let dTex = null;
function dotTex() {
  if (dTex) return dTex;
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32); dTex = new THREE.CanvasTexture(c); return dTex;
}
export function missingMarker(key) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#ff5c8a'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.fillText('MISSING MODEL', 16, 40); g.font = '24px monospace'; g.fillText(key + '.glb', 16, 78);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) })); sp.scale.set(2.4, 0.45, 1); sp.position.y = 0.8;
  return sp;
}

// ======================= Rules engine =======================
const stageMult = s => s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Battle {
  constructor(game, opts) {
    this.g = game; this.ui = game.ui; this.audio = game.audio; this.view = game.battleScene;
    this.opts = opts; // { wild: creature } or { trainer: {id, name, team:[creatures], money} }, habitat
    this.isTrainer = !!opts.trainer;
    this.enemyTeam = this.isTrainer ? opts.trainer.team : [opts.wild];
    this.enemyIdx = 0;
    this.stages = { player: { atk: 0, def: 0, spd: 0 }, enemy: { atk: 0, def: 0, spd: 0 } };
    this.participants = new Set();
    this.runTries = 0;
  }
  get enemy() { return this.enemyTeam[this.enemyIdx]; }
  get player() { return this.g.state.party[this.activeIdx]; }
  msg(t, ms) { return this.ui.battleMessage(t, ms); }
  refresh(anim = true) {
    this.ui.battleCards(this.player, this.enemy, anim, this.isTrainer ? this.enemyTeam : null);
    this.view.setStatus('player', this.player?.status); this.view.setStatus('enemy', this.enemy?.status);
  }

  async run() {
    const S = this.g.state;
    this.activeIdx = S.party.findIndex(c => c.hp > 0);
    this.view.audio = this.audio;
    await this.view.setup(this.opts.habitat);
    this.ui.battleOpen();
    this.markSeen(this.enemy);
    await this.view.placeCreature('enemy', this.enemy, true);
    this.refresh(false);
    if (this.isTrainer) await this.msg(`${this.opts.trainer.name} wants to battle!`);
    else await this.msg(`A wild ${speciesOf(this.enemy).name} appeared!`);
    if (this.isTrainer && this.enemyTeam.length > 0) await this.msg(`${this.opts.trainer.name} sent out ${displayName(this.enemy)}!`, 700);
    await this.view.placeCreature('player', this.player, true);
    this.participants.add(this.player.uid);
    this.refresh(false);
    await this.msg(`Go, ${displayName(this.player)}!`, 700);
    this.g.tutorial('battle');

    while (true) {
      const action = await this.ui.battleChoose(this);
      const result = await this.turn(action);
      if (result) { await this.end(result); return result; }
    }
  }

  markSeen(c) { const d = this.g.state.dex; (d[c.species] ||= { seen: {}, caught: {} }).seen[c.key] = true; }

  enemyAction() {
    const e = this.enemy, p = this.player, sp = speciesOf(e);
    const scored = e.moves.map(id => {
      const m = MOVES[id]; let s = 1;
      if (m.kind === 'hit') s = m.power * effectiveness(m.aff, speciesOf(p).affinity) * (m.aff === sp.affinity ? 1.25 : 1) * m.acc / 100;
      else if (m.kind === 'status') s = p.status ? 0 : 38;
      else if (m.kind === 'buff') s = this.stages.enemy[m.stat] >= 2 ? 0 : 26;
      else if (m.kind === 'debuff') s = this.stages.player[m.stat] <= -2 ? 0 : 24;
      else if (m.kind === 'heal') s = e.hp / calcStats(e).hp < 0.45 ? 90 : 0;
      return { id, s: s * (this.isTrainer ? 1 : 0.6) + Math.random() * (this.isTrainer ? 25 : 60) };
    }).sort((a, b) => b.s - a.s);
    return { type: 'move', move: scored[0].id };
  }

  async turn(action) {
    if (action.type === 'run') {
      if (this.isTrainer) { await this.msg('You can\'t run from a trainer battle!'); return null; }
      this.runTries++;
      const ps = calcStats(this.player).spd * stageMult(this.stages.player.spd), es = calcStats(this.enemy).spd * stageMult(this.stages.enemy.spd);
      if (ps >= es || Math.random() < 0.45 + this.runTries * 0.2) { this.audio.sfxPlay('run'); await this.msg('You got away safely!'); return 'escape'; }
      await this.msg('Couldn\'t get away!');
      return await this.enemyOnly();
    }
    if (action.type === 'party') {
      await this.switchTo(action.index, true);
      return await this.enemyOnly();
    }
    if (action.type === 'item') {
      const done = await this.useItem(action.item, action.target);
      if (!done) return null;
      return await this.enemyOnly();
    }
    if (action.type === 'capture') {
      const r = await this.throwCapsule(action.item);
      if (r) return r;
      return await this.enemyOnly();
    }
    // Moves: speed decides order; ties always go to the player (consistent ordering).
    const ea = this.enemyAction();
    const ps = calcStats(this.player).spd * stageMult(this.stages.player.spd) * (this.player.status === 'dizzy' ? 0.75 : 1);
    const es = calcStats(this.enemy).spd * stageMult(this.stages.enemy.spd) * (this.enemy.status === 'dizzy' ? 0.75 : 1);
    const order = ps >= es ? ['player', 'enemy'] : ['enemy', 'player'];
    for (const side of order) {
      const moveId = side === 'player' ? action.move : ea.move;
      const r = await this.doMove(side, moveId);
      if (r) return r;
    }
    return await this.endOfTurn();
  }
  async enemyOnly() {
    const r = await this.doMove('enemy', this.enemyAction().move);
    if (r) return r;
    return await this.endOfTurn();
  }
  who(side) { return side === 'player' ? this.player : this.enemy; }
  label(side) { const c = this.who(side); return side === 'player' ? displayName(c) : (this.isTrainer ? 'The opposing ' + displayName(c) : 'The wild ' + displayName(c)); }

  async doMove(side, moveId) {
    const me = this.who(side), foeSide = side === 'player' ? 'enemy' : 'player', foe = this.who(foeSide);
    if (me.hp <= 0) return null;
    const m = MOVES[moveId];
    // Status checks before acting
    if (me.status === 'drowsy') {
      if (me.statusTurns > 0) { me.statusTurns--; await this.view.statusFx(side, STATUS.drowsy.color); await this.msg(`${this.label(side)} is drowsy… zzz`); return null; }
      me.status = null; this.refresh(); await this.msg(`${this.label(side)} woke up!`);
    }
    if (me.status === 'dizzy') {
      me.statusTurns--;
      if (me.statusTurns <= 0) { me.status = null; this.refresh(); await this.msg(`${this.label(side)} is no longer dizzy.`); }
      else if (Math.random() < 1 / 3) { await this.view.statusFx(side, STATUS.dizzy.color); await this.msg(`${this.label(side)} stumbled around dizzily!`); return null; }
    }
    await this.msg(`${this.label(side)} used ${m.name}!`, 500);
    const affColor = AFFINITIES[m.aff].color;
    if (Math.random() * 100 >= m.acc) {
      if (m.kind === 'hit') await this.view.lunge(side);
      this.audio.sfxPlay('miss'); await this.msg('But it missed!'); return null;
    }
    if (m.kind === 'hit') {
      if (m.aff === 'plain' || m.power <= 50) await this.view.lunge(side); else await this.view.projectile(side, foeSide, affColor);
      const A = calcStats(me).atk * stageMult(this.stages[side].atk), D = calcStats(foe).def * stageMult(this.stages[foeSide].def);
      const eff = effectiveness(m.aff, speciesOf(foe).affinity);
      const stab = m.aff === speciesOf(me).affinity ? 1.25 : 1;
      const crit = Math.random() < 0.06 ? 1.5 : 1;
      const dmg = Math.max(1, Math.floor((((2 * me.level / 5 + 2) * m.power * A / D) / 50 + 2) * stab * eff * crit * (0.85 + Math.random() * 0.15)));
      foe.hp = Math.max(0, foe.hp - dmg);
      this.audio.sfxPlay(eff > 1 ? 'super' : eff < 1 ? 'weak' : 'hit');
      this.view.burst(this.view.slots[foeSide].pos.clone().setY(0.8), affColor, eff > 1 ? 26 : 14, eff > 1 ? 4 : 3);
      this.view.vfxAt(foeSide, m.aff === 'plain' ? (m.power >= 55 ? 'punch' : 'hit') : m.aff + (m.power >= 70 ? '2' : ''), { scale: eff > 1 ? 1.4 : 1.15, y: m.aff === 'spark' && m.power >= 70 ? 0 : 0.75 });
      if (crit > 1) this.view.vfxAt(foeSide, 'crit', { y: 1.1 });
      await Promise.all([this.view.recoil(foeSide, eff > 1), this.ui.battleCardsAnim(this.player, this.enemy)]);
      if (crit > 1) await this.msg('A lucky hit!', 650);
      if (eff > 1) await this.msg('It\'s super effective!', 750);
      if (eff < 1) await this.msg('It\'s not very effective…', 750);
      if (m.recoil && me.hp > 0) {
        const rc = Math.max(1, Math.floor(dmg * m.recoil)); me.hp = Math.max(0, me.hp - rc);
        await Promise.all([this.view.recoil(side, false), this.ui.battleCardsAnim(this.player, this.enemy)]);
        await this.msg(`${this.label(side)} is hit with recoil!`, 650);
      }
    } else if (m.kind === 'status') {
      await this.view.projectile(side, foeSide, affColor);
      if (foe.status) { await this.msg('But it had no effect!'); }
      else {
        foe.status = m.status; foe.statusTurns = m.status === 'drowsy' ? 1 + Math.floor(Math.random() * 3) : m.status === 'dizzy' ? 4 : 0;
        this.audio.sfxPlay('status'); this.view.vfxAt(foeSide, m.status, { y: 1.2, duration: 1.0 }); await this.view.statusFx(foeSide, STATUS[m.status].color); this.refresh();
        await this.msg(`${this.label(foeSide)} became ${STATUS[m.status].name.toLowerCase()}!`);
      }
    } else if (m.kind === 'buff' || m.kind === 'debuff') {
      const tgtSide = m.kind === 'buff' ? side : foeSide;
      const st = this.stages[tgtSide];
      const before = st[m.stat];
      st[m.stat] = Math.max(-3, Math.min(3, st[m.stat] + m.amount));
      const names = { atk: 'Attack', def: 'Defense', spd: 'Speed' };
      if (st[m.stat] === before) await this.msg(`${this.label(tgtSide)}'s ${names[m.stat]} won't go any ${m.amount > 0 ? 'higher' : 'lower'}!`);
      else { this.audio.sfxPlay(m.amount > 0 ? 'buff' : 'debuff'); this.view.vfxAt(tgtSide, m.amount > 0 ? 'buff' : 'debuff', { y: 0.1, duration: 1.0, scale: m.amount > 0 ? 1.6 : 1.0 }); await this.view.statusFx(tgtSide, m.amount > 0 ? '#9be8c0' : '#c9b6ff'); await this.msg(`${this.label(tgtSide)}'s ${names[m.stat]} ${m.amount > 0 ? 'rose' : 'fell'}${Math.abs(m.amount) > 1 ? ' sharply' : ''}!`); }
    } else if (m.kind === 'heal') {
      const mx = calcStats(me).hp; me.hp = Math.min(mx, me.hp + Math.ceil(mx * m.amount));
      this.audio.sfxPlay('heal'); this.view.vfxAt(side, 'heal', { y: 0.05, scale: 1.3 }); await this.view.statusFx(side, '#9fe8ff'); await this.ui.battleCardsAnim(this.player, this.enemy);
      await this.msg(`${this.label(side)} feels refreshed!`);
    }
    return await this.checkFaints();
  }

  async endOfTurn() {
    for (const side of ['player', 'enemy']) {
      const c = this.who(side);
      if (c.hp > 0 && c.status === 'prickled') {
        c.hp = Math.max(0, c.hp - Math.max(1, Math.floor(calcStats(c).hp / 10)));
        await this.view.statusFx(side, STATUS.prickled.color);
        await this.ui.battleCardsAnim(this.player, this.enemy);
        await this.msg(`${this.label(side)} is hurt by prickles!`, 700);
        const r = await this.checkFaints(); if (r) return r;
      }
    }
    return null;
  }

  async checkFaints() {
    if (this.enemy.hp <= 0) {
      this.audio.sfxPlay('faint'); await this.view.faint('enemy');
      await this.msg(`${this.label('enemy')} fainted!`);
      await this.giveXP(this.enemy);
      if (!this.isTrainer) {
        // After the battle: one last chance to catch the worn-out Doopie with the backpack catcher.
        const S = this.g.state, pods = ['capsule', 'capsule_plus'].filter(id => (S.bag[id] || 0) > 0);
        if (pods.length) {
          const opts = pods.map(id => `${ITEMS[id].name} (~${Math.round(this.captureChance(id, true) * 100)}%)`).concat(['Leave it']);
          const i = await this.ui.choice(`The wild ${speciesOf(this.enemy).name} is worn out. Try to catch it with your backpack catcher?`, opts, 'Catcher');
          if (i < pods.length) { const r = await this.throwCapsule(pods[i], true); if (r) return r; }
        }
      }
      if (this.isTrainer && this.enemyIdx < this.enemyTeam.length - 1) {
        this.enemyIdx++; this.stages.enemy = { atk: 0, def: 0, spd: 0 };
        this.markSeen(this.enemy);
        await this.msg(`${this.opts.trainer.name} sent out ${displayName(this.enemy)}!`, 700);
        await this.view.placeCreature('enemy', this.enemy, true); this.refresh(false);
        this.participants = new Set([this.player.uid]);
        return null;
      }
      this.audio.stop(); this.audio.sfxPlay('victory'); this.view.vfxAt('player', 'confetti', { y: 2.2, scale: 1.3 });
      return 'victory';
    }
    if (this.player.hp <= 0) {
      this.audio.sfxPlay('faint'); await this.view.faint('player');
      await this.msg(`${displayName(this.player)} fainted!`);
      this.participants.delete(this.player.uid);
      if (!this.g.state.party.some(c => c.hp > 0)) return 'defeat';
      const idx = await this.ui.partyPick('Choose a Doopie to send out', c => c.hp > 0, false);
      await this.switchTo(idx, false);
      return null;
    }
    return null;
  }

  async switchTo(idx, voluntary) {
    if (voluntary) { await this.msg(`Come back, ${displayName(this.player)}!`, 500); await this.view.withdraw('player'); }
    this.activeIdx = idx; this.stages.player = { atk: 0, def: 0, spd: 0 };
    this.participants.add(this.player.uid);
    await this.view.placeCreature('player', this.player, true);
    this.refresh(false);
    await this.msg(`Go, ${displayName(this.player)}!`, 600);
  }

  async giveXP(defeated) {
    const base = xpYield(defeated, this.isTrainer);
    const party = this.g.state.party;
    for (const c of party) {
      if (c.hp <= 0 || !this.participants.has(c.uid)) continue;
      const amt = c.uid === this.player.uid ? base : Math.floor(base / 2);
      c.xp += amt;
      await this.msg(`${displayName(c)} gained ${amt} XP!`, 650);
      await this.levelUps(c, true);
    }
    this.refresh();
  }
  async levelUps(c, inBattle) {
    while (c.level < 50 && c.xp >= xpForLevel(c.level + 1)) {
      const before = calcStats(c).hp; c.level++;
      c.hp += calcStats(c).hp - before;
      this.audio.sfxPlay('levelup');
      if (inBattle && c === this.player) this.view.vfxAt('player', 'levelup', { y: 0.05, scale: 1.4 });
      if (inBattle) this.ui.battleCards(this.player, this.enemy, true, this.isTrainer ? this.enemyTeam : null);
      await this.msg(`${displayName(c)} grew to level ${c.level}!`);
      for (const mv of movesAtLevel(c, c.level)) await this.g.learnMove(c, mv, t => this.msg(t));
      if (canEvolve(c)) c.readyToEvolve = true;
    }
  }

  async useItem(itemId, targetIdx) {
    const it = ITEMS[itemId], c = this.g.state.party[targetIdx];
    const res = this.g.applyItem(itemId, c);
    if (!res.ok) { await this.msg(res.msg); return false; }
    this.audio.sfxPlay(it.kind === 'level' ? 'levelup' : 'heal');
    if (c === this.player) { this.view.vfxAt('player', 'heal', { y: 0.05, scale: 1.3 }); await this.view.statusFx('player', '#9fe8ff'); }
    this.refresh();
    await this.msg(res.msg);
    if (it.kind === 'level') await this.levelUps(c, true);
    return true;
  }

  captureChance(itemId, fainted = false) {
    const e = this.enemy, mx = calcStats(e).hp, st = stageOf(e).stage;
    if (fainted) return Math.max(0.05, Math.min(0.95, 0.72 * [0.8, 0.55, 0.38, 0.28][st - 1] * ITEMS[itemId].power * 1.15));
    const rate = [0.8, 0.55, 0.38, 0.28][st - 1];
    const status = e.status ? STATUS[e.status].capture : 1;
    const hpF = 1 - (2 / 3) * (e.hp / mx);
    return Math.max(0.03, Math.min(0.97, hpF * rate * ITEMS[itemId].power * status * 1.15));
  }

  async throwCapsule(itemId, fainted = false) {
    const S = this.g.state;
    if ((S.bag[itemId] || 0) <= 0) { await this.msg('You don\'t have any of those!'); return null; }
    S.bag[itemId]--;
    const p = this.captureChance(itemId, fainted);
    const success = Math.random() < p;
    const wobbles = success ? 3 : Math.min(2, Math.floor(Math.random() * 3 * p + Math.random() * 1.2));
    await this.msg(`You loaded a ${ITEMS[itemId].name} and switched on the backpack catcher!`, 300);
    await this.view.capture(wobbles, success, this.enemy.key, fainted);
    if (!success) {
      await this.msg(['Oh no! It popped right back out!', 'Aww! It almost stayed in the case!', 'Argh! So close!'][Math.min(2, wobbles)]);
      return null;
    }
    const e = this.enemy;
    if (fainted) e.hp = Math.ceil(calcStats(e).hp * 0.25);
    await this.msg(`Gotcha! ${speciesOf(e).name} is safe in your backpack case!`);
    if (!fainted) await this.giveXP(e);
    this.g.onCaught(e);
    const nick = await this.ui.askNickname(e);
    if (nick) e.nickname = nick;
    const where = this.g.addCreature(e);
    if (where === 'storage') await this.msg(`Your party is full, so ${displayName(e)} was sent to Storage.`);
    return 'capture';
  }

  async end(result) {
    const S = this.g.state;
    if (result === 'victory' && this.isTrainer) {
      const t = this.opts.trainer;
      await this.msg(`You defeated ${t.name}!`);
      S.money += t.money; await this.msg(`You received ₽${t.money} for winning.`);
    }
    if (result === 'defeat') {
      const lost = Math.min(S.money, 100 + S.party.reduce((a, c) => a + c.level * 6, 0));
      S.money -= lost;
      await this.msg('Your team has no energy left…');
      await this.msg(`You hurried back to safety and dropped ₽${lost}.`);
    }
    for (const c of S.party) if (c.status === 'dizzy') { c.status = null; c.statusTurns = 0; }
    this.ui.battleClose();
  }
}
