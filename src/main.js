// Doopie Quest — main game controller.
import * as THREE from 'three';
import { World, sparkleTexture } from './world/world.js';
import { areaAt, GRASS_PATCHES, ENCOUNTERS, ROAM_ZONES, BUILDINGS, CAVE, BOUNDS } from './world/layout.js';
import { CameraRig } from './camera.js';
import { PixelRenderer } from './pixel.js';
import { PixelWipe } from './transition.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { Dex } from './dex.js';
import { buildCharacter, buildKitCharacter, buildPlayer, buildMannequin, animateCharacter } from './characters.js';
import { loadDoopie, doopieTargetHeight, missingAssets, onMissing, setCaseContents, loadPack } from './assets.js';
import { contactShadow } from './materials.js';
import { BattleScene, Battle, missingMarker } from './battle.js';
import { NPCS, TRAINERS, STARTERS, RIVAL_PICK, QUESTS } from './data/story.js';
import { makeCreature, calcStats, speciesOf, displayName, ITEMS, MOVES, canEvolve, evolve, learnset, xpForLevel, movesAtLevel, SPECIES_BY_ID } from './data/gamedata.js';
import { FOODS, reaction, REACTIONS, tasteProfile, BOOST_CAP, HABITAT_FOODS, FOOD_STALL, FORAGE } from './data/food.js';
import { hasSave, loadGame, saveGame, deleteSave, loadSettings, saveSettings, storageAvailable } from './save.js';

const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const ZONE_HABITAT = { meadow: 'meadow', forest: 'forest', lake: 'lake', rocky: 'rocky', cave: 'cave', snow: 'snow', crater: 'crater' };
const PLATEAU_AREAS = new Set(['outpost', 'fields', 'crater', 'launch']);
const WANDERERS = [
  { look: 'villager', path: [[-6, 67], [6, 67], [7, 79], [-7, 79]], lines: ['Lovely day in Cloverdew!', 'Have you tried feeding your Doopie its favorite food? It goes wild for it.'] },
  { look: 'clerk', path: [[-3, 46], [4, 36], [2, 24], [4, 36]], lines: ['I walk Route 1 every day. The tall grass is full of Doopies.'] },
  { look: 'hiker', path: [[2, -142], [16, -144], [14, -160], [2, -158]], lines: ['Out here the cold makes Splash Doopies extra bouncy.', 'Commander Nova only battles those who beat the plateau trainers.'] },
];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function newState() {
  return {
    player: { x: -14, z: 77.2, face: Math.PI }, party: [], storage: [], bag: {}, money: 500,
    flags: {}, trainers: {}, picked: {}, dex: {}, stats: { caught: 0, battles: 0 }, rivalStarter: 'pyon',
    respawn: [-14, 80.5], playTime: 0, tutorials: {}, tastes: {}, lastCaught: null,
  };
}

class Game {
  constructor() {
    this.canvas = document.getElementById('view');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    this.pixel = new PixelRenderer(this.renderer, this.canvas);
    this.wipe = new PixelWipe();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.BasicShadowMap; // hard-edged pixel shadows
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#d9f2ff');
    this.hemi = new THREE.HemisphereLight('#fff4fb', '#a9dcc4', 1.05);
    this.sun = new THREE.DirectionalLight('#fff6ea', 1.75);
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    Object.assign(this.sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 120 });
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.rig = new CameraRig();
    this.input = new Input();
    this.audio = new Audio();
    this.ui = new UI(this);
    this.dex = new Dex(this);
    this.battleScene = new BattleScene();
    this.settings = { music: 0.5, sfx: 0.7, camera: 'ortho', shadows: isTouch ? 'low' : 'high', touch: 'auto', fps: false, ...loadSettings() };
    this.state = newState();
    this.mode = 'loading'; this.lock = 0; this.inBattle = false; this.paused = false;
    this.wild = []; this.npcs = []; this.clock = new THREE.Clock(); this.grassDist = 0; this.graceUntil = 0;
    onMissing(p => this.ui.toast('Missing asset: ' + p, true, 6000));
    addEventListener('resize', () => this.resize()); this.resize();
    addEventListener('pointerdown', () => this.audio.unlock(), { once: false });
    addEventListener('keydown', e => { this.audio.unlock(); if (e.key === 'Escape' && this.mode === 'play' && !this.ui.open && !this.inBattle) this.togglePause(true); });
    this.input.bindStick(document.getElementById('stick-zone'), document.getElementById('stick-knob'));
    document.getElementById('b-action').addEventListener('click', () => {
      this.audio.unlock();
      if (this.ui._advance && !this.ui.dialogEl.classList.contains('hidden')) this.ui._advance(); else this.input.pressed.add('e');
    });
    this.applySettings({}, true);
    window.__dq = this; // exposed for automated verification
    window.__dqmods = { makeCreature, calcStats, SPECIES_BY_ID, canEvolve, ITEMS, FOODS, reaction, tasteProfile };
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.pixel.resize(w, h);
    document.documentElement.style.setProperty('--px', this.pixel.scale + 'px'); // the interface uses the same pixel size
    this.rig.texelRows = this.pixel.h;
    this.rig.resize(w, h); this.battleScene.resize(w, h);
  }
  applySettings(p, initial) {
    Object.assign(this.settings, p);
    const s = this.settings;
    this.audio.setMusic(s.music); this.audio.setSfx(s.sfx);
    this.rig.setMode(s.camera);
    this.renderer.shadowMap.enabled = s.shadows !== 'off';
    const sz = s.shadows === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== sz) { this.sun.shadow.mapSize.set(sz, sz); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.sun.castShadow = s.shadows !== 'off';
    const touch = s.touch === 'on' || (s.touch === 'auto' && isTouch);
    document.body.classList.toggle('touch', touch);
    document.getElementById('touch').classList.toggle('hidden', !touch);
    if (s.fps && !this.fpsEl) { this.fpsEl = document.createElement('div'); this.fpsEl.className = 'fps'; document.body.appendChild(this.fpsEl); }
    if (!s.fps && this.fpsEl) { this.fpsEl.remove(); this.fpsEl = null; }
    if (!initial) saveSettings(s);
  }

  // ======================= boot =======================
  async boot() {
    this.ui.loading(0.02, 'Unpacking assets…'); await loadPack();
    this.world = new World(this.scene);
    await this.world.build((p, t) => this.ui.loading(p * 0.85, t));
    this.ui.loading(0.88, 'Waking the Doopies…');
    this.player = await buildPlayer(); this.scene.add(this.player);
    await this.spawnNPCs();
    this.ui.loading(0.94, 'Drawing the map…');
    this.makeMapImage();
    // Warm the starter models so the lab feels instant.
    await Promise.allSettled(STARTERS.map(id => loadDoopie(SPECIES_BY_ID[id].stages[0].key)));
    this.ui.loading(1, 'Ready!');
    if (missingAssets.size) this.ui.toast(`${missingAssets.size} asset(s) could not be loaded — see the console for paths.`, true, 8000);
    this.loop();
    window.__ready = true;
    await this.title();
  }

  async title() {
    this.mode = 'title'; this.ui.hud(false);
    this.audio.play('title');
    for (const w of this.wild) this.removeWild(w);
    const save = loadGame();
    const info = save ? `${save.party.length} Doopie(s) · ${Math.floor((save.playTime || 0) / 60)} min · ${new Date(save.savedAt).toLocaleString()}` : null;
    const choice = await this.ui.showTitle(info);
    if (choice === 'continue' && save) this.loadState(save); else { this.state = newState(); this.applyStateToWorld(); }
    this.ui.hud(true); this.mode = 'play';
    this.rig.snap(this.player.position);
    this.updateArea(true);
    this.refreshFollower();
    this.ui.questChip();
    if (!this.state.flags.introDone) {
      this.state.flags.introDone = true;
      await this.ui.dialog(['Welcome to the Pastelle region!', 'Today is the day you get your very first Doopie.'], 'Narrator');
      this.tutorial('move');
    }
  }

  loadState(save) {
    const S = newState();
    for (const k of Object.keys(S)) if (save[k] !== undefined) S[k] = save[k];
    // Validate creatures against the current species data (guards against stale saves).
    const ok = c => c && SPECIES_BY_ID[c.species] && SPECIES_BY_ID[c.species].stages.some(s => s.key === c.key);
    S.party = S.party.filter(ok); S.storage = S.storage.filter(ok);
    this.state = S;
    this.applyStateToWorld();
  }
  applyStateToWorld() {
    const S = this.state;
    const p = S.player;
    this.player.position.set(p.x, this.world.terrain.heightAt(p.x, p.z), p.z);
    this.player.rotation.y = p.face;
    for (const it of this.world.interactables) {
      if (it.kind === 'hidden' || it.kind === 'food') it.obj.visible = !S.picked[it.data.id];
      if (it.kind === 'chest') this.setChestOpen(it, !!S.picked[it.data.id]);
    }
    this.world.setDoorOpen(!!S.trainers.sable);
    this.rig.snap(this.player.position);
    if (this.player.userData.explorer) setCaseContents(this.player.userData.explorer, S.lastCaught || null);
  }
  snapshot() {
    const S = this.state;
    S.player = { x: this.player.position.x, z: this.player.position.z, face: this.player.rotation.y };
    return JSON.parse(JSON.stringify(S));
  }
  save(fromMenu) {
    if (this.inBattle) return this.ui.toast('You can\'t save during a battle.', true);
    const ok = saveGame(this.snapshot());
    this.audio.sfxPlay('save');
    this.ui.toast(ok ? 'Game saved!' : 'Browser storage is unavailable — progress is kept only until this tab closes.', !ok, 3500);
  }
  async resetProgress() {
    deleteSave();
    this.ui.closeMenu(); this.ui.toast('Saved game erased.');
    await this.ui.fadeOut(); this.state = newState(); this.applyStateToWorld(); this.refreshFollower();
    await this.ui.fadeIn(); this.title();
  }
  async togglePause(on) {
    if (this.mode !== 'play' || this.inBattle || this.paused) return;
    this.paused = true; this.audio.sfxPlay('menu');
    const a = await this.ui.pauseMenu();
    this.paused = false;
    if (a === 'menu') this.ui.openMenu('party');
    if (a === 'save') this.save();
    if (a === 'settings') this.ui.openMenu('settings');
    if (a === 'title') { if (await this.ui.confirm('Quit to the title screen? Unsaved progress will be lost.', 'Quit', 'Stay')) { this.ui.hud(false); this.title(); } }
  }

  // ======================= NPCs & trainers =======================
  async spawnNPCs() {
    const T = this.world.terrain;
    const mk = async (look, model, anim) => {
      try { return model ? await buildKitCharacter(model) : await buildMannequin(look, anim || 'Idle_A'); }
      catch (e) { console.warn('Animated NPC unavailable, using simple model', e); return buildCharacter(look); }
    };
    for (const n of NPCS) {
      const o = await mk(n.look, n.model, n.anim || (n.id === 'fisher' ? 'Fishing_Idle' : null)); o.position.set(n.x, T.heightAt(n.x, n.z) + (this.world.buildingAt(n.x, n.z) ? 0.14 : 0), n.z); o.rotation.y = n.face;
      this.scene.add(o);
      const col = this.world.colliders.addCircle(n.x, n.z, 0.55, 'npc');
      this.npcs.push({ kind: 'npc', def: n, obj: o, col, home: o.position.clone() });
    }
    for (const [id, t] of Object.entries(TRAINERS)) {
      let o;
      o = await mk(t.look, t.model, id === 'coral' ? 'Fishing_Idle' : null);
      o.position.set(t.x, T.heightAt(t.x, t.z), t.z); o.rotation.y = t.face; this.scene.add(o);
      const col = this.world.colliders.addCircle(t.x, t.z, 0.55, 'trainer');
      this.npcs.push({ kind: 'trainer', id, def: t, obj: o, col, home: o.position.clone(), homeFace: t.face });
    }
    for (const w of WANDERERS) {
      const o = await mk(w.look); const [x, z] = w.path[0];
      o.position.set(x, T.heightAt(x, z), z); this.scene.add(o);
      this.npcs.push({ kind: 'npc', def: { id: 'walker', talk: () => w.lines }, obj: o, col: { x, z }, home: o.position.clone(), wander: { path: w.path, i: 1 } });
    }
    const tex = this.bangTexture();
    this.bang = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false })); this.bang.scale.set(0.7, 0.7, 1); this.bang.visible = false; this.bang.renderOrder = 10;
    this.scene.add(this.bang);
  }
  bangTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.strokeStyle = '#3b2f52'; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#ff5c9a'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.fillText('!', 32, 46);
    return new THREE.CanvasTexture(c);
  }
  showBang(obj, on) { this.bang.visible = on; if (on) this.bang.position.copy(obj.position).add(new THREE.Vector3(0, (obj.userData.height || 1.4) + 0.6, 0)); }

  // ======================= follower =======================
  async refreshFollower() {
    const lead = this.state.party[0];
    const key = lead ? lead.key : null;
    if (this.follower && this.follower.userData.key === key) return;
    if (this.follower) { this.scene.remove(this.follower); this.follower = null; }
    if (!key) return;
    const token = (this._fTok = Symbol());
    let m; try { m = await loadDoopie(key, doopieTargetHeight(key, 0.85)); } catch { m = new THREE.Group(); m.add(missingMarker(key)); }
    if (this._fTok !== token) return;
    const g = new THREE.Group(); g.add(m); const sh = contactShadow(0.45, 0.25); sh.position.y = 0.04; g.add(sh);
    g.userData.key = key; g.userData.t = 0; Object.defineProperty(g.userData, 'doopie', { value: m.userData.animated ? m : null, enumerable: false });
    const p = this.player.position; g.position.set(p.x, p.y, p.z + 1.2);
    this.scene.add(g); this.follower = g;
  }

  // ======================= wild Doopies =======================
  pickEncounter(table) {
    const list = ENCOUNTERS[table]; const tot = list.reduce((a, e) => a + e[3], 0);
    let r = Math.random() * tot;
    for (const [id, lo, hi, w] of list) { if ((r -= w) <= 0) return makeCreature(id, lo + Math.floor(Math.random() * (hi - lo + 1))); }
    const e = list[0]; return makeCreature(e[0], e[1]);
  }
  async spawnWild(zone) {
    const [x0, z0, x1, z1, table] = zone;
    const T = this.world.terrain;
    for (let tries = 0; tries < 20; tries++) {
      const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0);
      if (!this.world.canStand(x, z, 0.5)) continue;
      if (this.player.position.distanceTo(new THREE.Vector3(x, this.player.position.y, z)) < 9) continue;
      const c = this.pickEncounter(table);
      const rec = { zone, table, c, obj: new THREE.Group(), state: 'wander', t: Math.random() * 3, target: new THREE.Vector2(x, z), speed: 0, loaded: false };
      rec.obj.position.set(x, T.heightAt(x, z), z); rec.obj.rotation.y = Math.random() * 6.28;
      this.scene.add(rec.obj); this.wild.push(rec);
      loadDoopie(c.key, doopieTargetHeight(c.key, 0.95)).then(m => { rec.obj.add(m); rec.anim = m.userData.animated ? m : null; const sh = contactShadow(0.5, 0.25); sh.position.y = 0.04; rec.obj.add(sh); rec.loaded = true; })
        .catch(() => { rec.obj.add(missingMarker(c.key)); rec.loaded = true; });
      return;
    }
  }
  // Yaw that makes an object (front = -Z) look from `from` toward `to`.
  yawTo(from, to) { return Math.atan2(-(to.x - from.x), -(to.z - from.z)); }
  turnToward(o, yaw, k) { o.rotation.y += Math.atan2(Math.sin(yaw - o.rotation.y), Math.cos(yaw - o.rotation.y)) * Math.min(1, k); }
  removeWild(w) { this.scene.remove(w.obj); this.wild.splice(this.wild.indexOf(w), 1); }
  updateWild(dt) {
    const P = this.player.position;
    for (const zone of ROAM_ZONES) {
      const near = P.x > zone[0] - 30 && P.x < zone[2] + 30 && P.z > zone[1] - 30 && P.z < zone[3] + 30;
      const count = this.wild.filter(w => w.zone === zone).length;
      if (near && count < zone[5] && Math.random() < dt * 0.8 && this.state.party.length) this.spawnWild(zone);
    }
    const now = performance.now();
    for (const w of [...this.wild]) {
      const o = w.obj, d = Math.hypot(o.position.x - P.x, o.position.z - P.z);
      if (d > 48) { this.removeWild(w); continue; }
      o.visible = d < 40;
      if (!w.loaded) continue;
      if (w.state === 'faceoff') { if (w.anim) { w.anim.userData.play('Idle', 0.15); w.anim.userData.mixer.update(dt); } continue; }
      w.t += dt;
      const canAlert = now > this.graceUntil && this.lock === 0 && !this.ui.open && this.state.party.some(c => c.hp > 0);
      if (w.state !== 'alert' && d < 5 && canAlert) { w.state = 'alert'; w.alertT = 0; this.audio.sfxPlay('bump'); }
      if (w.state === 'alert' && (d > 8 || !canAlert)) w.state = 'wander';
      let mx = 0, mz = 0, sp = 0;
      if (w.state === 'alert') {
        w.alertT += dt; mx = P.x - o.position.x; mz = P.z - o.position.z; sp = w.alertT > 0.6 ? 2.6 : 0;
        if (d < 1.15) { this.startWildBattle(w); return; }
      } else {
        if (w.t > 2.5 + Math.random() * 3) { w.t = 0; const a = Math.random() * 6.28, r = 2 + Math.random() * 4; w.target.set(o.position.x + Math.cos(a) * r, o.position.z + Math.sin(a) * r); w.idle = Math.random() < 0.35; }
        if (!w.idle) { mx = w.target.x - o.position.x; mz = w.target.y - o.position.z; if (Math.hypot(mx, mz) > 0.3) sp = 1.2; }
      }
      const l = Math.hypot(mx, mz);
      // Square up to your partner Doopie when it's close (or when this one has spotted you).
      const F = this.follower, fd = F ? Math.hypot(F.position.x - o.position.x, F.position.z - o.position.z) : 99;
      const eyeOnPartner = F && (w.state === 'alert' ? fd < 6 : (sp === 0 && fd < 4.5));
      if (eyeOnPartner) this.turnToward(o, this.yawTo(o.position, F.position), dt * 8);
      if (l > 0.01) {
        if (!eyeOnPartner) this.turnToward(o, Math.atan2(-mx / l, -mz / l), dt * 6);
        if (sp > 0) {
          const nx = o.position.x + mx / l * sp * dt, nz = o.position.z + mz / l * sp * dt;
          const [zx0, zz0, zx1, zz1] = w.zone;
          const inZone = w.state === 'alert' || (nx > zx0 && nx < zx1 && nz > zz0 && nz < zz1);
          if (inZone && this.world.canStand(nx, nz, 0.4)) { o.position.x = nx; o.position.z = nz; } else { w.t = 99; }
        }
      }
      const base = this.world.terrain.heightAt(o.position.x, o.position.z);
      if (w.anim) {
        // Authored Idle / Move clips from the animated Doopie pack
        w.anim.userData.play(sp > 0 ? 'Move' : 'Idle', 0.2, sp > 0 ? Math.max(0.8, sp / 1.6) : 1);
        if (o.visible) w.anim.userData.mixer.update(dt);
        o.position.y = base;
      } else {
        // Fallback: restrained whole-body hops while moving, gentle bob while idle
        o.position.y = base + (sp > 0 ? Math.abs(Math.sin(w.t * (w.state === 'alert' ? 11 : 8))) * 0.2 : Math.abs(Math.sin(w.t * 2)) * 0.03);
      }
    }
    const alerted = this.wild.find(w => w.state === 'alert');
    if (alerted && this.lock === 0) this.showBang(alerted.obj, true); else if (!this.trainerBang) this.showBang(this.player, false);
  }

  // ======================= main loop =======================
  loop() {
    const step = () => {
      requestAnimationFrame(step);
      const dt = Math.min(0.05, this.clock.getDelta());
      this.frame(dt);
      this.input.endFrame();
    };
    step();
  }
  frame(dt) {
    if (this.fpsEl) { this._fc = (this._fc || 0) + 1; this._ft = (this._ft || 0) + dt; if (this._ft > 0.5) { this.fpsEl.textContent = Math.round(this._fc / this._ft) + ' fps'; this._fc = 0; this._ft = 0; } }
    if (this.inBattle) {
      this.battleScene.update(dt);
      this.pixel.render(this.battleScene.scene, this.battleScene.camera);
      return;
    }
    this.world.update(dt);
    if (this.mode === 'title') {
      const t = performance.now() / 1000;
      const p = new THREE.Vector3(Math.sin(t * 0.08) * 14, 0.5, 66 + Math.cos(t * 0.06) * 10);
      this.rig.follow(p, dt); this.updateSun(p);
      this.world.updateFades(p.x, 0, p.z - 30, dt);
    } else if (this.mode === 'play') {
      this.state.playTime += dt;
      if (!this.paused) this.updatePlayer(dt);
      this.updateFollower(dt);
      this.updateWild(dt);
      this.updateNPCs(dt);
      const P = this.player.position;
      this.rig.follow(P, dt); this.updateSun(P);
      this.world.updateFades(P.x, P.y, P.z, dt);
      const dark = this.world.playerInCave ? 1 : 0;
      this.hemi.intensity += ((dark ? 0.55 : 1.05) - this.hemi.intensity) * Math.min(1, dt * 3);
      this.sun.intensity += ((dark ? 0.5 : 1.75) - this.sun.intensity) * Math.min(1, dt * 3);
    }
    this.pixel.render(this.scene, this.rig.camera);
  }
  updateSun(p) {
    this.sun.position.set(p.x + 16, p.y + 34, p.z + 20);
    this.sun.target.position.set(p.x, p.y, p.z); this.sun.target.updateMatrixWorld();
  }

  canControl() { return this.mode === 'play' && this.lock === 0 && !this.ui.open && !this.paused && !this.inBattle; }

  updatePlayer(dt) {
    const P = this.player.position;
    let speed = 0;
    if (this.canControl()) {
      const m = this.input.move();
      if (m.mag > 0.05) {
        const sp = (m.run ? 7.2 : 4.4) * Math.max(0.35, m.mag);
        const dx = m.x * sp * dt, dz = m.z * sp * dt;
        const W = this.world;
        let nx = P.x + dx, nz = P.z + dz;
        if (W.canStand(nx, nz)) { P.x = nx; P.z = nz; }
        else if (W.canStand(P.x + dx, P.z)) P.x += dx;
        else if (W.canStand(P.x, P.z + dz)) P.z += dz;
        else if (!this._bumpT || performance.now() - this._bumpT > 400) { this._bumpT = performance.now(); this.audio.sfxPlay('bump'); }
        const want = Math.atan2(-m.x, -m.z);
        this.player.rotation.y += Math.atan2(Math.sin(want - this.player.rotation.y), Math.cos(want - this.player.rotation.y)) * Math.min(1, dt * 12);
        speed = sp;
        this.stepT = (this.stepT || 0) + dt * sp; if (this.stepT > 1.6) { this.stepT = 0; this.audio.sfxPlay('step'); }
        this.checkGrass(Math.hypot(dx, dz), m.run);
        this.checkTriggers();
      }
      this.updateInteract();
      if (this.input.consume('e', ' ', 'enter')) this.interact();
      if (this.input.consume('m', 'tab')) this.ui.openMenu('party');
      if (this.input.consume('x')) this.ui.openMenu('dex');
    } else this.ui.prompt(null);
    const inside = this.world.buildingAt(P.x, P.z);
    P.y = this.world.terrain.heightAt(P.x, P.z) + (inside ? 0.14 : 0);
    animateCharacter(this.player, dt, speed);
    this.updateArea();
  }
  updateFollower(dt) {
    const f = this.follower; if (!f) return;
    const P = this.player.position;
    const dx = P.x - f.position.x, dz = P.z - f.position.z, d = Math.hypot(dx, dz);
    f.userData.t += dt;
    let moving = false;
    if (d > 1.5) {
      const sp = Math.min(9, (d - 1.2) * 4); moving = true;
      f.position.x += dx / d * sp * dt; f.position.z += dz / d * sp * dt;
      const want = Math.atan2(-dx / d, -dz / d);
      f.rotation.y += Math.atan2(Math.sin(want - f.rotation.y), Math.cos(want - f.rotation.y)) * Math.min(1, dt * 8);
    } else {
      // Standing still: face the nearest wild Doopie (an alerted one first) so they size each other up.
      let best = null, bd = 6;
      for (const w of this.wild) {
        if (!w.loaded || !w.obj.visible) continue;
        const wd = Math.hypot(w.obj.position.x - f.position.x, w.obj.position.z - f.position.z) - (w.state === 'alert' || w.state === 'faceoff' ? 3 : 0);
        if (wd < bd) { bd = wd; best = w; }
      }
      if (best) this.turnToward(f, this.yawTo(f.position, best.obj.position), dt * 8);
    }
    if (d > 10) f.position.set(P.x, P.y, P.z + 1);
    const inside = this.world.buildingAt(f.position.x, f.position.z);
    const D = f.userData.doopie;
    if (D) { D.userData.play(moving ? 'Move' : 'Idle', 0.2, moving ? 1.2 : 1); D.userData.mixer.update(dt); }
    f.position.y = this.world.terrain.heightAt(f.position.x, f.position.z) + (inside ? 0.14 : 0) + (D ? 0 : moving ? Math.abs(Math.sin(f.userData.t * 10)) * 0.16 : Math.abs(Math.sin(f.userData.t * 2.2)) * 0.03);
  }
  updateNPCs(dt) {
    const P = this.player.position;
    for (const n of this.npcs) {
      let speed = n.walking ? 3 : 0;
      const w = n.wander;
      if (w && !n.talking) {
        const near = Math.hypot(P.x - n.obj.position.x, P.z - n.obj.position.z) < 2.2;
        if (near) { n.obj.rotation.y = Math.atan2(-(P.x - n.obj.position.x), -(P.z - n.obj.position.z)); }
        else {
          const [tx, tz] = w.path[w.i], o = n.obj.position, dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
          if (d < 0.3) w.i = (w.i + 1) % w.path.length;
          else { const sp = 1.5; o.x += dx / d * sp * dt; o.z += dz / d * sp * dt; o.y = this.world.terrain.heightAt(o.x, o.z); speed = sp;
            const want = Math.atan2(-dx / d, -dz / d); n.obj.rotation.y += Math.atan2(Math.sin(want - n.obj.rotation.y), Math.cos(want - n.obj.rotation.y)) * Math.min(1, dt * 6); }
        }
      }
      if (Math.abs(n.obj.position.x - P.x) < 45 && Math.abs(n.obj.position.z - P.z) < 45) animateCharacter(n.obj, dt, speed);
    }
  }
  updateArea(force) {
    const P = this.player.position;
    const b = this.world.buildingAt(P.x, P.z);
    const a = areaAt(P.x, P.z);
    const name = b ? b.name : a.name;
    if (name !== this.areaName || force) {
      this.areaName = name; this.area = a; this.ui.area(name);
      if (PLATEAU_AREAS.has(a.id) && !this.state.flags.visitedPlateau) { this.state.flags.visitedPlateau = true; this.ui.questChip(); }
      this.audio.play(a.id === 'town' ? 'town' : (a.id === 'cave' || a.id === 'tunnel') ? 'cave' : PLATEAU_AREAS.has(a.id) ? 'snow' : 'route');
    }
  }

  // ======================= interaction =======================
  candidates() {
    const list = [];
    for (const it of this.world.interactables) {
      if ((it.kind === 'hidden' || it.kind === 'food') && this.state.picked[it.data.id]) continue;
      list.push({ x: it.x, z: it.z, r: it.r, label: it.kind === 'chest' && this.state.picked[it.data.id] ? 'Look' : it.label, it });
    }
    for (const n of this.npcs) list.push({ x: n.obj.position.x, z: n.obj.position.z, r: 2.4, label: n.kind === 'trainer' && !this.state.trainers[n.id] ? 'Battle' : 'Talk', npc: n });
    return list;
  }
  findTarget() {
    const P = this.player.position, f = this.player.rotation.y;
    const fx = -Math.sin(f), fz = -Math.cos(f);
    let best = null, bd = 1e9;
    for (const c of this.candidates()) {
      const dx = c.x - P.x, dz = c.z - P.z, d = Math.hypot(dx, dz);
      if (d > c.r) continue;
      const facing = d < 0.9 || (dx * fx + dz * fz) / d > 0.35;
      if (!facing) continue;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  updateInteract() { const t = this.findTarget(); this.ui.prompt(t ? t.label : null); this.target = t; }
  async interact() {
    const t = this.target; if (!t) return;
    this.lock++;
    try {
      if (t.npc) await this.talkTo(t.npc);
      else await this.useInteractable(t.it);
    } finally { this.lock--; this.ui.questChip(); }
  }
  faceEachOther(n) {
    const P = this.player.position, o = n.obj.position;
    n.obj.rotation.y = Math.atan2(-(P.x - o.x), -(P.z - o.z));
  }
  async talkTo(n) {
    this.faceEachOther(n);
    const u = n.obj.userData;
    if (u.play) { u.busy = true; u.play('Interact', 0.2, true); setTimeout(() => { u.busy = false; }, 1400); }
    n.talking = true; try { return await this._talk(n); } finally { n.talking = false; }
  }
  async _talk(n) {
    const S = this.state;
    if (n.kind === 'trainer') {
      const t = TRAINERS[n.id];
      if (S.trainers[n.id]) { await this.ui.dialog(t.after, t.name); return; }
      if (t.challenge && !(await this.ui.confirm('Begin the Glimmer Hollow challenge? You can\'t run from it.', 'Begin', 'Not yet'))) return;
      await this.trainerBattle(n);
      return;
    }
    const lines = n.def.talk(S);
    const buf = [];
    const name = { mom: 'Mom', prof: 'Professor Maple', nurse: 'Nurse Poppy', clerk: 'Clerk Basil', chef: 'Chef Mallow', medic: 'Medic Juno', lumen: 'Dr. Lumen', quarter: 'Quartermaster Bram', zib: 'Zib', skater: 'Skater Lou', walker: 'Townsfolk', gatekid: 'Pip', gardener: 'Gardener Rue', fisher: 'Fisher Tam', guard: 'Guard Iris' }[n.def.id] || '';
    for (const l of lines) {
      if (l[0] !== '@') { buf.push(l); continue; }
      if (buf.length) { await this.ui.dialog(buf.splice(0), name); }
      if (l === '@heal') await this.healParty(n.def.id === 'nurse' ? 'center' : n.def.id === 'medic' ? 'station' : 'home');
      if (l === '@shop') await this.ui.shop();
      if (l === '@food') await this.ui.shop(FOOD_STALL, 'Mallow\'s Snack Stall');
      if (l === '@starter') await this.starterScene();
    }
    if (buf.length) await this.ui.dialog(buf, name);
  }
  async useInteractable(it) {
    const S = this.state;
    if (it.kind === 'sign') { await this.ui.dialog(it.text, 'Sign'); return; }
    if (it.kind === 'door') {
      await this.ui.dialog(S.trainers.sable ? ['The blast door stands open. Cold air drifts in from the north.'] : ['A heavy blast door, sealed tight. A badge-shaped slot glows faintly beside it.', 'Maybe the Warden of Glimmer Hollow knows how to open it.'], 'Blast door');
      return;
    }
    if (it.kind === 'storage') { this.nearStorage = true; this.ui.openMenu('storage'); return; }
    if (it.kind === 'chest') {
      if (S.picked[it.data.id]) { await this.ui.dialog(['The chest is empty.']); return; }
      S.picked[it.data.id] = true; this.setChestOpen(it, true);
      this.give(it.data.item, it.data.qty);
      await this.ui.dialog([`You opened the chest and found ${it.data.qty} × ${ITEMS[it.data.item].name}!`]);
      return;
    }
    if (it.kind === 'food') {
      S.picked[it.data.id] = true; it.obj.visible = false;
      this.give(it.data.food, 1);
      await this.ui.dialog([`You picked up a ${FOODS[it.data.food].name}!`, 'Feed it to a Doopie from the Bag or Party menu. Every Doopie has its own tastes.']);
      return;
    }
    if (it.kind === 'hidden') {
      S.picked[it.data.id] = true; it.obj.visible = false;
      this.give(it.data.item, it.data.qty);
      await this.ui.dialog([`You found ${it.data.qty} × ${ITEMS[it.data.item].name} hidden here!`]);
    }
  }
  setChestOpen(it, open) {
    it.obj.traverse(m => { if (m.isMesh) { if (!m.userData.origMat) m.userData.origMat = m.material; m.material = open ? (m.userData.openMat ||= Object.assign(m.material.clone(), {})) : m.userData.origMat; if (open) m.material.color.setRGB(0.75, 0.7, 0.85); } });
    it.obj.rotation.z = open ? 0 : 0; it.obj.scale.y = (open ? 0.85 : 1) * it.obj.scale.x;
  }
  give(item, qty) {
    this.state.bag[item] = (this.state.bag[item] || 0) + qty; this.audio.sfxPlay('item');
    if (!this.inBattle && this.player && this.world?.vfx) this.world.vfx.play('collect', this.player.position.clone().add(new THREE.Vector3(0, 0.2, 0.3)), { scale: 1.1 });
  }

  async healParty(atCenter) {
    if (!this.state.party.length) return;
    for (const c of this.state.party) { c.hp = calcStats(c).hp; c.status = null; c.statusTurns = 0; }
    this.state.flags.healedOnce = true;
    this.state.respawn = atCenter === 'center' ? [-13, 65] : atCenter === 'station' ? [-12.5, -142.5] : [-14, 80.5];
    this.audio.sfxPlay('heal');
    await this.ui.fadeOut(); await sleep(250); await this.ui.fadeIn();
  }

  // ======================= story beats =======================
  async starterScene() {
    const S = this.state;
    await this.ui.dialog(['Ah, there you are! Welcome to my lab.', 'These three Doopies are looking for a partner. Each has a different affinity.', 'Take your time and choose the one you like best!'], 'Professor Maple');
    const id = await this.ui.starterSelect();
    const c = makeCreature(id, 5); c.caughtAt = 'Maple Lab';
    this.markDex(c, true);
    for (const s of STARTERS) this.markDex(makeCreature(s, 5), false);
    const nick = await this.ui.askNickname(c); if (nick) c.nickname = nick;
    S.party.push(c);
    S.flags.gotStarter = true; S.rivalStarter = RIVAL_PICK[id];
    this.give('capsule', 5); this.give('tonic', 3);
    this.refreshFollower();
    await this.ui.dialog([`${displayName(c)} looks delighted to meet you!`, 'Your backpack catcher is all set: here are 5 Pastel Pods to load it, and 3 Berry Tonics.',
      'Wild Doopies live in tall grass and wander around the routes. Bump into one or walk through the grass to battle.',
      'Weaken a wild Doopie, then use Capture to pull it into your backpack with the catcher wand. Lower HP means better odds — and if it faints, you get one last try after the battle!',
      'Your rival Juniper already headed north to Route 1. Off you go!'], 'Professor Maple');
    this.tutorial('menu');
  }
  tutorial(id) {
    const S = this.state; if (S.tutorials[id]) return; S.tutorials[id] = true;
    const touch = document.body.classList.contains('touch');
    const tips = {
      move: touch ? 'Drag the stick to move. Push it all the way to run. Tap the green button to talk or interact.' : 'Move with <kbd>WASD</kbd> or arrow keys. Hold <kbd>Shift</kbd> to run. Press <kbd>E</kbd> or <kbd>Space</kbd> to talk and interact.',
      menu: 'Open the menu with ☰ to see your party, bag, species guide, map and quests. The quest chip (top-left) shows your current goal.',
      grass: 'You\'re in tall grass! Wild Doopies may jump out as you walk.',
      battle: 'Battle basics: <b>Fight</b> to attack, <b>Capture</b> to use your backpack catcher (wild only), <b>Bag</b> for items, <b>Party</b> to switch, <b>Run</b> to escape. Matching affinities hit harder!',
    };
    if (tips[id]) this.ui.tutorialTip(tips[id]);
  }
  checkTriggers() {
    const P = this.player.position, S = this.state;
    if (!S.flags.gotStarter && P.z < 49.5 && P.z > 40) { this.blockedBy('gatekid', [P.x, 51.5]); return; }
    if (!(S.trainers.juniper && S.trainers.basil) && P.z < -75.5 && Math.abs(P.x) < 6) { this.blockedBy('guard', [P.x, -72.4]); return; }
    // Trainer sight
    for (const n of this.npcs) {
      if (n.kind !== 'trainer' || S.trainers[n.id] || !S.party.some(c => c.hp > 0)) continue;
      const r = n.id === 'juniper' ? (S.flags.gotStarter ? 6 : 0) : n.def.radius;
      if (r && Math.hypot(P.x - n.obj.position.x, P.z - n.obj.position.z) < r) { this.trainerApproach(n); return; }
    }
  }
  async blockedBy(npcId, back) {
    if (this.lock) return;
    this.lock++;
    const n = this.npcs.find(n => n.def.id === npcId);
    const [fx, fz] = this.nearestFree(back[0], back[1]);
    this.player.position.x = fx; this.player.position.z = fz;
    try { await this.talkTo(n); } finally { this.lock--; }
  }
  nearestFree(x, z) {
    if (this.world.canStand(x, z)) return [x, z];
    for (let r = 0.5; r < 6; r += 0.5) for (let a = 0; a < 6.28; a += 0.5) {
      const nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r; if (this.world.canStand(nx, nz)) return [nx, nz];
    }
    return [x, z];
  }
  async trainerApproach(n) {
    if (this.lock) return;
    this.lock++;
    try {
      this.trainerBang = true; this.showBang(n.obj, true); this.audio.sfxPlay('encounter'); await sleep(700); this.showBang(n.obj, false); this.trainerBang = false;
      // Walk up to the player
      const P = this.player.position, o = n.obj.position;
      n.walking = true; this.faceEachOther(n);
      while (Math.hypot(P.x - o.x, P.z - o.z) > 1.5) {
        const d = Math.hypot(P.x - o.x, P.z - o.z), s = Math.min(d - 1.45, 0.09);
        o.x += (P.x - o.x) / d * s; o.z += (P.z - o.z) / d * s; o.y = this.world.terrain.heightAt(o.x, o.z);
        await sleep(16);
      }
      n.walking = false;
      this.player.rotation.y = Math.atan2(-(o.x - P.x), -(o.z - P.z));
      await this.trainerBattle(n);
    } finally { this.lock--; }
  }
  async trainerBattle(n) {
    const S = this.state, t = TRAINERS[n.id];
    this.faceEachOther(n);
    await this.ui.dialog(t.before, t.name);
    const team = t.team(S).map(([id, lv]) => makeCreature(id, lv));
    const res = await this.battle({ trainer: { id: n.id, name: t.name, team, money: t.money }, habitat: t.habitat });
    if (res === 'victory') {
      S.trainers[n.id] = true;
      await this.ui.dialog(t.after, t.name);
      if (n.id === 'sable') {
        this.give('glimmer_badge', 1); this.give('capsule_plus', 3);
        await this.ui.dialog(['You received the Glimmer Badge and 3 Glitter Pods!', 'You cleared the first regional challenge of the Pastelle region.',
          'Behind the altar, the old blast door rumbles open. The tunnel leads north to Starfall Plateau.'], 'Narrator');
        this.world.setDoorOpen(true);
      }
      if (n.id === 'nova') {
        this.give('comet_badge', 1); this.give('capsule_plus', 5); this.give('f_pizza', 2);
        await this.ui.dialog(['You received the Comet Badge, 5 Glitter Pods and 2 Pizzas!', 'You cleared the Starfall Challenge, the second regional challenge of Pastelle.',
          'That\'s every region built so far. Keep catching, feeding and evolving — more of Pastelle is on the way.'], 'Narrator');
      }
    }
    // Trainer returns home
    n.col.x = n.home.x; n.col.z = n.home.z;
    n.obj.position.copy(n.home); n.obj.rotation.y = n.homeFace;
  }
  async startWildBattle(w) {
    if (this.lock) return;
    this.lock++;
    // Quick face-off: partner and wild Doopie turn to look at each other before the battle opens.
    w.state = 'faceoff'; const F = this.follower;
    if (F) { F.rotation.y = this.yawTo(F.position, w.obj.position); w.obj.rotation.y = this.yawTo(w.obj.position, F.position); }
    else w.obj.rotation.y = this.yawTo(w.obj.position, this.player.position);
    await new Promise(r => setTimeout(r, 450));
    this.removeWild(w); this.showBang(this.player, false);
    try { await this.battle({ wild: w.c, habitat: ZONE_HABITAT[w.table] }); }
    finally { this.lock--; this.graceUntil = performance.now() + 2500; }
  }
  checkGrass(dist, run) {
    const P = this.player.position;
    const patch = GRASS_PATCHES.find(([x0, z0, x1, z1]) => P.x > x0 && P.x < x1 && P.z > z0 && P.z < z1);
    if (!patch || !this.state.party.some(c => c.hp > 0) || performance.now() < this.graceUntil) return;
    this.tutorial('grass');
    this.grassDist += dist;
    if (this.grassDist > 1) {
      this.grassDist = 0;
      if (Math.random() < (run ? 0.085 : 0.06)) {
        const c = this.pickEncounter(patch[4]);
        this.lock++;
        this.battle({ wild: c, habitat: ZONE_HABITAT[patch[4]] }).finally(() => { this.lock--; this.graceUntil = performance.now() + 2500; });
      }
    }
  }

  // ======================= battle glue =======================
  async battle(opts) {
    const S = this.state;
    if (!S.party.some(c => c.hp > 0)) return 'none';
    this.audio.sfxPlay('encounter'); this.audio.play(opts.trainer ? 'trainer' : 'battle');
    this.ui.prompt(null);
    await this.wipe.cover(this.pixel.scale);
    this.inBattle = true; S.stats.battles++;
    for (const c of S.party) c._grew = c.level;
    const b = new Battle(this, opts);
    const run = b.run();
    await sleep(60); await this.wipe.reveal();
    let res;
    try { res = await run; } catch (e) { console.error(e); this.ui.toast('Battle error: ' + e.message, true); res = 'escape'; this.ui.battleClose(); }
    await this.ui.fadeOut();
    this.inBattle = false;
    for (const c of S.party) if (c.status === 'drowsy' || c.status === 'dizzy') { c.status = null; c.statusTurns = 0; }
    if (res === 'defeat') {
      for (const c of S.party) { c.hp = calcStats(c).hp; c.status = null; }
      const [x, z] = this.nearestFree(...S.respawn); this.player.position.set(x, this.world.terrain.heightAt(x, z), z);
      if (this.follower) this.follower.position.set(x, this.player.position.y, z + 1);
      this.rig.snap(this.player.position);
    }
    this.refreshFollower();
    this.areaName = null; this.updateArea();
    await this.ui.fadeIn();
    if ((res === 'victory' || res === 'capture') && Math.random() < (opts.trainer ? 0.6 : 0.25)) {
      const list = HABITAT_FOODS[opts.habitat] || HABITAT_FOODS.meadow; const fid = list[Math.floor(Math.random() * list.length)];
      this.give(fid, 1); this.ui.toast(`Found a ${FOODS[fid].name} after the battle!`);
    }
    if (res === 'defeat') await this.ui.dialog(['Your Doopies were patched up and are full of energy again.'], 'Nurse Poppy');
    // Evolution checks for anything that grew this battle
    for (const c of [...S.party]) { if (c.level > (c._grew || c.level) && canEvolve(c)) await this.tryEvolve(c, false); delete c._grew; }
    this.ui.questChip();
    return res;
  }
  markDex(c, caught) {
    const d = (this.state.dex[c.species] ||= { seen: {}, caught: {} });
    d.seen[c.key] = true; if (caught) d.caught[c.key] = true;
  }
  onCaught(c) {
    this.state.lastCaught = c.key;
    if (this.player.userData.explorer) setCaseContents(this.player.userData.explorer, c.key);
    this.state.stats.caught++; c.caughtAt = this.area?.name || 'Pastelle'; c.status = null; this.markDex(c, true); }
  addCreature(c) {
    if (this.state.party.length < 6) { this.state.party.push(c); return 'party'; }
    this.state.storage.push(c); return 'storage';
  }
  applyItem(id, c) {
    const it = ITEMS[id], S = this.state;
    if (!S.bag[id]) return { ok: false, msg: 'You don\'t have that item.' };
    const mx = calcStats(c).hp;
    if (it.kind === 'food') return this.feed(c, id, this.inBattle);
    if (it.kind === 'heal') {
      if (c.hp <= 0) return { ok: false, msg: `${displayName(c)} has fainted. Use a Perk Puff first.` };
      if (c.hp >= mx) return { ok: false, msg: `${displayName(c)} already has full HP.` };
      const before = c.hp; c.hp = Math.min(mx, c.hp + it.amount); S.bag[id]--;
      return { ok: true, msg: `${displayName(c)} recovered ${c.hp - before} HP!` };
    }
    if (it.kind === 'cure') { if (!c.status) return { ok: false, msg: `${displayName(c)} has no status condition.` }; c.status = null; c.statusTurns = 0; S.bag[id]--; return { ok: true, msg: `${displayName(c)} feels fine now!` }; }
    if (it.kind === 'revive') { if (c.hp > 0) return { ok: false, msg: `${displayName(c)} hasn't fainted.` }; c.hp = Math.ceil(mx / 2); S.bag[id]--; return { ok: true, msg: `${displayName(c)} perked right up!` }; }
    if (it.kind === 'level') { if (c.level >= 50) return { ok: false, msg: 'It can\'t grow any more.' }; c.xp = Math.max(c.xp, xpForLevel(c.level + 1)); S.bag[id]--; return { ok: true, msg: `${displayName(c)} munched the Sprout Snack!` }; }
    return { ok: false, msg: 'That item can\'t be used here.' };
  }
  // Feeding: the same food has a different strength and effect on each species.
  feed(c, id, inBattle = false) {
    const f = FOODS[id], S = this.state, mx = calcStats(c).hp;
    if (c.hp <= 0) return { ok: false, msg: `${displayName(c)} has fainted and can't eat. Use a Perk Puff first.` };
    if (inBattle && !(f.heal || f.cure || f.full)) return { ok: false, msg: `${f.name} can only be eaten outside battle.` };
    const r = reaction(c.species, id), R = REACTIONS[r], mult = R.mult;
    const parts = [];
    if (f.full || f.heal) { const before = c.hp; c.hp = f.full ? mx : Math.min(mx, c.hp + Math.round(f.heal * mult)); if (c.hp > before) parts.push(`+${c.hp - before} HP`); }
    if (f.cure && c.status && r !== 'dislike') { c.status = null; c.statusTurns = 0; parts.push('status cured'); }
    let xp = f.xp ? Math.round(f.xp * mult) : 0;
    if (r === 'love') xp += 30;
    if (f.boost && r !== 'dislike') {
      const [stat, amt] = f.boost; c.boost ||= {};
      const add = Math.min(BOOST_CAP - (c.boost[stat] || 0), Math.round(amt * mult));
      if (add > 0) { c.boost[stat] = (c.boost[stat] || 0) + add; if (stat === 'hp') c.hp += add; parts.push(`${{ hp: 'Max HP', atk: 'Attack', def: 'Defense', spd: 'Speed' }[stat]} +${add}`); }
      else parts.push('that stat is already maxed from food');
    }
    if (r === 'love' && f.heal && !f.boost) { const st = ['atk', 'def', 'spd'][c.level % 3]; c.boost ||= {}; if ((c.boost[st] || 0) < BOOST_CAP) { c.boost[st] = (c.boost[st] || 0) + 1; parts.push(`${{ atk: 'Attack', def: 'Defense', spd: 'Speed' }[st]} +1 bonus`); } }
    if (xp && !inBattle) { c.xp += xp; parts.push(`+${xp} XP`); }
    if (!parts.length) return { ok: false, msg: `${displayName(c)} isn't hungry for ${f.name} right now (it would have no effect).` };
    S.bag[id]--;
    (S.tastes[c.species] ||= {})[id] = r;
    this.audio.sfxPlay(r === 'dislike' ? 'debuff' : r === 'love' ? 'evolved' : 'item');
    if (c === S.party[0] && this.follower && !inBattle) this.followerReact(r);
    return { ok: true, reaction: r, msg: `${R.icon} ${displayName(c)} ate the ${f.name}. ${R.label} (${parts.join(', ')})` };
  }
  followerReact(r) {
    const f = this.follower; const t0 = performance.now();
    if (r === 'love' || r === 'like') this.world.vfx.play('love', f.position.clone().add(new THREE.Vector3(0, 1.1, 0)), { duration: 1.6, follow: f, offset: new THREE.Vector3(0, 1.1, 0) });
    if (r === 'dislike') this.world.vfx.play('dizzy', f.position.clone().add(new THREE.Vector3(0, 1.0, 0)), { duration: 1.2, follow: f, offset: new THREE.Vector3(0, 1.0, 0) });
    const hop = () => { const k = (performance.now() - t0) / 900; if (k > 1) return; f.position.y += Math.sin(k * Math.PI * (r === 'dislike' ? 2 : 4)) * (r === 'dislike' ? 0.02 : 0.08); f.rotation.y += r === 'dislike' ? Math.sin(k * 30) * 0.05 : 0.15; requestAnimationFrame(hop); };
    hop();
  }
  async afterLevelItem(c) {
    while (c.level < 50 && c.xp >= xpForLevel(c.level + 1)) {
      const b = calcStats(c).hp; c.level++; c.hp = Math.max(1, c.hp + calcStats(c).hp - b);
      this.audio.sfxPlay('levelup'); this.ui.toast(`${displayName(c)} grew to level ${c.level}!`);
      for (const mv of movesAtLevel(c, c.level)) await this.learnMove(c, mv, t => this.ui.toast(t));
    }
    if (canEvolve(c)) { this.ui.closeMenu(); await this.tryEvolve(c, false); }
  }
  async learnMove(c, moveId, say) {
    if (c.moves.includes(moveId)) return;
    if (c.moves.length < 4) { c.moves.push(moveId); await say(`${displayName(c)} learned ${MOVES[moveId].name}!`); return; }
    const i = await this.ui.learnMovePrompt(c, moveId);
    if (i < 0) await say(`${displayName(c)} did not learn ${MOVES[moveId].name}.`);
    else { const old = c.moves[i]; c.moves[i] = moveId; await say(`${displayName(c)} forgot ${MOVES[old].name} and learned ${MOVES[moveId].name}!`); }
  }
  async tryEvolve(c, fromMenu) {
    if (!canEvolve(c)) return;
    const sp = speciesOf(c);
    const go = await this.ui.choice(`${displayName(c)} is ready to evolve! Evolve now?`, ['Evolve!', 'Not now'], sp.name);
    if (go !== 0) { c.readyToEvolve = true; this.ui.toast('Evolution postponed. You can evolve anytime from the Party menu.'); return; }
    this.lock++;
    const oldKey = c.key, newKey = c.key && SPECIES_BY_ID[c.species].stages.find(s => s.key === oldKey).evolvesTo;
    const cancel = { cancel: false };
    await this.ui.fadeOut(); this.inBattle = true; this.audio.stop();
    this.ui.hud(false);
    const stop = document.createElement('button'); stop.className = 'btn'; stop.textContent = 'Stop evolution';
    Object.assign(stop.style, { position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)', zIndex: 25 });
    stop.onclick = () => { cancel.cancel = true; stop.remove(); };
    this.battleScene.audio = this.audio;
    const p = this.battleScene.evolution(oldKey, newKey, cancel);
    await sleep(100); await this.ui.fadeIn(); document.body.appendChild(stop);
    const evolved = await p; stop.remove();
    let msgs;
    if (evolved) {
      const before = speciesOf(c).name;
      evolve(c);
      this.state.flags.evolvedOnce = true; this.markDex(c, true);
      msgs = [`Congratulations! ${displayName(c)} evolved into stage ${SPECIES_BY_ID[c.species].stages.find(s => s.key === c.key).stage} of ${before}!`];
      // Evolving unlocks the next affinity move early.
      const early = learnset(speciesOf(c)).find(([l, m]) => l > c.level && l <= c.level + 8 && !c.moves.includes(m));
      await this.ui.fadeOut(); this.inBattle = false; this.ui.hud(true); this.refreshFollower(); this.areaName = null; this.updateArea(); await this.ui.fadeIn();
      await this.ui.dialog(msgs, 'Evolution');
      if (early) await this.learnMove(c, early[1], t => this.ui.dialog([t], 'Evolution'));
    } else {
      c.readyToEvolve = true;
      await this.ui.fadeOut(); this.inBattle = false; this.ui.hud(true); this.areaName = null; this.updateArea(); await this.ui.fadeIn();
      await this.ui.dialog([`${displayName(c)} stopped evolving. You can try again from the Party menu.`], 'Evolution');
    }
    this.lock--;
    this.ui.questChip();
  }

  // ======================= map =======================
  makeMapImage() {
    const W = 460, H = 540;
    const rt = new THREE.WebGLRenderTarget(W, H); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const x0 = BOUNDS.minX, x1 = BOUNDS.maxX, z0 = BOUNDS.minZ, z1 = BOUNDS.maxZ;
    const cam = new THREE.OrthographicCamera(x0, x1, -z0, -z1, 1, 400);
    cam.position.set(0, 200, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
    // With up = -Z, screen-top is north; left/right map to x, top/bottom to -z.
    cam.left = x0; cam.right = x1; cam.top = -z0; cam.bottom = -z1; cam.updateProjectionMatrix();
    
    this.world.caveRoof.visible = true;
    this.sun.position.set(30, 120, 40); this.sun.target.position.set(0, 0, 0); this.sun.target.updateMatrixWorld();
    this.renderer.setRenderTarget(rt); this.renderer.render(this.scene, cam); this.renderer.setRenderTarget(null);
    const px = new Uint8Array(W * H * 4); this.renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    g.putImageData(img, 0, 0);
    this.mapInfo = { url: c.toDataURL('image/jpeg', 0.85), x0, x1, z0, z1 };
    rt.dispose();
  }
}

const game = new Game();
game.boot().catch(e => {
  console.error(e);
  document.getElementById('load-text').textContent = 'Something went wrong while loading: ' + e.message;
});
