// Doopie Dex: a Pokédex-style device styled after the supplied Doopie Dex Species Guide v1.0.
import * as THREE from 'three';
import { SPECIES, SPECIES_BY_ID, AFFINITIES, AFF_ORDER, MOVES, learnset } from './data/gamedata.js';
import { DEX } from './data/dexEntries.js';
import { ENCOUNTERS } from './world/layout.js';
import { TRAINERS, STARTERS } from './data/story.js';
import { FOODS, FLAVORS, REACTIONS, tasteProfile } from './data/food.js';
import { loadDoopie, doopieTargetHeight, assetUrl, ensureSheets } from './assets.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HABITAT_NAMES = { meadow: 'Route 1 · Petalpath Meadow', forest: 'Mistlewood Forest', lake: 'Lake Lumi', rocky: 'Lilac Ridge Trail', cave: 'Glimmer Hollow', snow: 'Frostglow Fields', crater: 'Meteor Crater' };
const affBadge = a => `<span class="aff" style="background:${AFFINITIES[a].color}">${AFFINITIES[a].icon} ${AFFINITIES[a].name}</span>`;

export class Dex {
  constructor(game) { this.g = game; this.filter = 'all'; this.query = ''; }
  rec(id) { return this.g.state.dex[id] || { seen: {}, caught: {} }; }
  seen(id) { return Object.keys(this.rec(id).seen).length > 0; }
  caught(id) { return Object.keys(this.rec(id).caught).length > 0; }
  owned(id) { return new Set([...this.g.state.party, ...this.g.state.storage].filter(c => c.species === id).map(c => c.key)); }
  counts() {
    let seen = 0, caught = 0, forms = 0;
    for (const s of SPECIES) { if (this.seen(s.id)) seen++; if (this.caught(s.id)) caught++; forms += Object.keys(this.rec(s.id).caught).length; }
    return { seen, caught, forms };
  }
  habitats(id) {
    const out = [];
    for (const [t, list] of Object.entries(ENCOUNTERS)) { const e = list.find(x => x[0] === id); if (e) out.push(`${HABITAT_NAMES[t]} (Lv ${e[1]}–${e[2]})`); }
    if (STARTERS.includes(id)) out.push('Maple Research Lab (starter partner)');
    if (!out.length) for (const t of Object.values(TRAINERS)) { try { if (t.team(this.g.state).some(([s]) => s === id)) out.push(`Seen with ${t.name}`); } catch {} }
    return out.length ? out : ['Unknown'];
  }

  // ---------- main checklist (guide layout) ----------
  render(body) {
    const C = this.counts();
    const rows = SPECIES.filter(s => {
      if (this.filter === 'caught' && !this.caught(s.id)) return false;
      if (this.filter === 'seen' && !this.seen(s.id)) return false;
      if (AFF_ORDER.includes(this.filter) && !(this.seen(s.id) && s.affinity === this.filter)) return false;
      if (this.query && !(this.seen(s.id) && s.name.toLowerCase().includes(this.query.toLowerCase()))) return false;
      return true;
    });
    body.innerHTML = `<div class="dexdev">
      <div class="dexdev-top"><span class="led big"></span><span class="led r"></span><span class="led y"></span><span class="led g"></span>
        <img class="dexlogo" src="${assetUrl('assets/ui/doopie-dex-logo.png')}" alt="Doopie Dex"></div>
      <div class="dexstats"><b>SPECIES GUIDE</b><span>Seen ${C.seen}/39</span><span>Caught ${C.caught}/39</span><span>Forms ${C.forms}/128</span>
        <span class="dexbar"><i style="width:${C.caught / 39 * 100}%"></i></span></div>
      <div class="dexfilters">${[['all', 'All'], ['seen', 'Seen'], ['caught', 'Caught']].map(([k, n]) => `<button class="tab ${this.filter === k ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}
        ${AFF_ORDER.map(a => `<button class="tab ${this.filter === a ? 'on' : ''}" data-f="${a}" style="background:${AFFINITIES[a].color}">${AFFINITIES[a].icon}</button>`).join('')}
        <input type="text" class="dexsearch" placeholder="Search…" value="${esc(this.query)}"></div>
      <div class="dexgrid">${rows.map(s => this.rowHTML(s)).join('') || '<p class="muted">No entries match.</p>'}</div></div>`;
    body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { this.g.audio.sfxPlay('menu'); this.filter = b.dataset.f; this.render(body); });
    const q = body.querySelector('.dexsearch'); q.oninput = () => { this.query = q.value; const pos = q.selectionStart; this.render(body); const n = body.querySelector('.dexsearch'); n.focus(); n.setSelectionRange(pos, pos); };
    q.onkeydown = e => e.stopPropagation();
    body.querySelectorAll('[data-sp]').forEach(el => el.onclick = () => { this.g.audio.sfxPlay('menu'); this.openEntry(el.dataset.sp, +(el.dataset.st || 0)); });
  }
  rowHTML(s) {
    const d = DEX[s.id], r = this.rec(s.id), seen = this.seen(s.id), owned = this.owned(s.id);
    const tiles = [0, 1, 2, 3].map(i => {
      const st = s.stages[i];
      if (!st) return `<div class="dtile unknown"><span class="n">${i + 1}</span><span class="q">?</span><span class="cb"></span></div>`;
      const sn = r.seen[st.key] || r.caught[st.key] || owned.has(st.key);
      const got = r.caught[st.key] || owned.has(st.key);
      return `<div class="dtile" style="background:${d.tile}" data-sp="${s.id}" data-st="${i}"><span class="n">${i + 1}</span>
        <img src="${assetUrl(st.thumb)}" class="${sn ? '' : 'sil'}" alt="" loading="lazy"><span class="cb ${got ? 'on' : ''}">${got ? '✓' : ''}</span></div>`;
    }).join('');
    return `<div class="drow"><div class="dname" data-sp="${s.id}">${seen ? esc(s.name.toUpperCase()) : '???'} | ${d.guide}</div><div class="dtiles">${tiles}</div></div>`;
  }

  // ---------- entry page ----------
  async openEntry(id, stageIdx = 0) {
    const s = SPECIES_BY_ID[id], d = DEX[id], r = this.rec(id), seen = this.seen(id), caught = this.caught(id), owned = this.owned(id);
    const stageSeen = i => { const k = s.stages[i]?.key; return !!(k && (r.seen[k] || r.caught[k] || owned.has(k))); };
    if (seen) await ensureSheets();
    const st = s.stages[stageIdx], showSt = stageSeen(stageIdx);
    const A = AFFINITIES[s.affinity], weakTo = AFF_ORDER.find(a => AFFINITIES[a].beats === s.affinity);
    const b = st.bounds, hM = (b[1] * 0.55 * [1, 1.25, 1.5, 1.7][st.stage - 1]).toFixed(1), wKg = (b[0] * b[1] * b[2] * 9 * [1, 1.6, 2.4, 3.2][st.stage - 1] + 0.8).toFixed(1);
    const mult = st.statMult, bs = s.base, statMax = 130;
    const t = tasteProfile(id), known = this.g.state.tastes?.[id] || {};
    const idx = SPECIES.indexOf(s), prev = SPECIES[(idx + 38) % 39], next = SPECIES[(idx + 1) % 39];
    this.g.ui.showOverlay(`<div class="dexentry">
      <div class="dexdev-top"><span class="led big"></span><span class="led r"></span><span class="led y"></span><span class="led g"></span>
        <b class="dexno">No. ${String(s.dex).padStart(3, '0')}</b><button class="close" data-a="x">✕</button></div>
      <div class="dexentry-body">
        <div class="dexview" style="background:${d.tile}"><canvas class="dexcanvas"></canvas>
          ${showSt ? '' : '<div class="dexunk">?</div>'}
          <div class="dexstages">${s.stages.map((x, i) => `<button class="tab ${i === stageIdx ? 'on' : ''}" data-st="${i}">${stageSeen(i) ? 'Stage ' + (i + 1) : '?'}</button>`).join('')}</div>
          <div class="dexctl"><button class="btn small" data-a="anim">Idle / Move</button><button class="btn small" data-a="cry">♪ Cry</button></div>
          ${showSt ? `<div class="dexviews"><div class="dexviews-h">Stage ${st.stage} · Original · Front · Side · Back</div><img src="${assetUrl(`assets/sheetrows/${st.key}.webp`)}" alt="${esc(s.name)} stage ${st.stage} character sheet views"></div>` : ''}
        </div>
        <div class="dexinfo">
          <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><div class="row" style="flex-wrap:nowrap"><img class="dexportrait ${showSt ? '' : 'sil'}" src="${assetUrl(st.thumb)}" alt=""><h2 style="margin:0">${seen ? esc(s.name) : '???'}</h2></div>${seen ? affBadge(s.affinity) : ''}</div>
          <div class="muted">${seen ? `The ${esc(d.cat)} Doopie` : 'Not yet discovered'} · Guide ${d.guide}</div>
          ${seen ? `<div class="dexgrid2"><span>Height</span><b>${hM} m</b><span>Weight</span><b>${wKg} kg</b><span>Stages</span><b>${s.stages.length}</b><span>Status</span><b>${caught ? 'Caught ✓' : 'Seen'}</b></div>
          <p class="dexentrytext">${esc(d.entry)}</p>
          <div class="note">Strong vs ${affBadge(A.beats)} · Weak to ${affBadge(weakTo)}</div>
          <h4>Base stats (stage ${st.stage})</h4><div class="stats">${[['HP', bs.hp], ['Attack', bs.atk], ['Defense', bs.def], ['Speed', bs.spd]].map(([n, v]) => `<span>${n}</span><span class="sb" style="width:${Math.min(100, v * mult / statMax * 100)}%"></span><b>${Math.round(v * mult)}</b>`).join('')}</div>
          <h4>Evolution</h4><div class="evo-line">${s.stages.map((x, i) => `${i ? `<span class="muted">${s.stages[i - 1].evolveLevel ? 'Lv ' + s.stages[i - 1].evolveLevel + ' ›' : '›'}</span>` : ''}<div class="st" data-st="${i}" style="cursor:pointer"><img src="${assetUrl(x.thumb)}" class="${stageSeen(i) ? '' : 'sil'}" alt=""><div>${stageSeen(i) ? 'Stage ' + (i + 1) : '?'}</div></div>`).join('')}</div>
          <h4>Where to find</h4><div class="muted" style="font-size:13px">${this.habitats(id).map(esc).join('<br>')}</div>
          ${caught ? `<h4>Moves by level</h4><div class="muted" style="font-size:12px">${learnset(s).map(([l, m]) => `Lv ${l} ${MOVES[m].name}`).join(' · ')}</div>
          <h4>Tastes</h4><div class="muted" style="font-size:13px">${Object.keys(known).length ? Object.entries(known).map(([f, rr]) => `${REACTIONS[rr].icon} ${FOODS[f].name}`).join(' · ') : 'Feed it to learn its tastes.'}
            ${Object.values(known).includes('like') ? `<br>Likes ${FLAVORS[t.loved].name} food.` : ''}${Object.values(known).includes('dislike') ? ` Dislikes ${FLAVORS[t.disliked].name} food.` : ''}</div>` : '<p class="muted" style="font-size:13px">Catch one to record its moves and tastes.</p>'}
          <h4>Character sheet</h4><img class="sheet dexsheetfull" src="${assetUrl(`assets/sheets/${s.id}.webp`)}" alt="${esc(s.name)} character sheet" data-a="sheet">
          <div class="muted" style="font-size:11px;text-align:center">Tap to enlarge</div>` : '<p class="muted">Encounter this Doopie to register its data.</p>'}
        </div>
      </div>
      <div class="dexnav"><button class="btn small" data-a="prev">‹ ${this.seen(prev.id) ? esc(prev.name) : '???'}</button><button class="btn small" data-a="next">${this.seen(next.id) ? esc(next.name) : '???'} ›</button></div>
    </div>`, el => this.bindEntry(el, s, stageIdx, showSt, prev, next), () => this.closeEntry());
    this.g.ui.overlay.querySelector('.panel').classList.add('dexpanel');
  }
  bindEntry(el, s, stageIdx, showSt, prev, next) {
    el.querySelector('[data-a=x]').onclick = () => this.closeEntry();
    el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { this.g.audio.sfxPlay('menu'); this.openEntry(s.id, +b.dataset.st); });
    el.querySelector('[data-a=prev]').onclick = () => this.openEntry(prev.id, 0);
    el.querySelector('[data-a=next]').onclick = () => this.openEntry(next.id, 0);
    el.querySelector('[data-a=cry]').onclick = () => this.g.audio.cry(s.seed, s.stages[stageIdx].stage);
    el.querySelector('[data-a=anim]').onclick = () => { this.moving = !this.moving; };
    const sh = el.querySelector('[data-a=sheet]');
    if (sh) sh.onclick = () => sh.classList.toggle('big');
    this.startViewer(el.querySelector('.dexcanvas'), s.stages[stageIdx].key, showSt);
  }
  closeEntry() { this.stopViewer(); this.g.ui.overlay.querySelector('.panel').classList.remove('dexpanel'); this.g.ui.closeOverlay(); }

  // ---------- live 3D viewer ----------
  async startViewer(canvas, key, visible) {
    this.stopViewer();
    const token = (this.vtok = Symbol());
    if (!this.vr) {
      this.vr = new THREE.WebGLRenderer({ alpha: true, antialias: false });
      this.vr.outputColorSpace = THREE.SRGBColorSpace;
      this.vscene = new THREE.Scene();
      this.vscene.add(new THREE.HemisphereLight('#ffffff', '#d9cfee', 1.4));
      this.vcam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    }
    const W = canvas.parentElement.clientWidth || 280, H = Math.min(300, W);
    // 16-bit look: draw the model at about a third of the box size and let CSS scale it up in square pixels.
    this.vr.setPixelRatio(1 / 3); this.vr.setSize(W, H, false);
    canvas.replaceWith(this.vr.domElement); this.vr.domElement.className = 'dexcanvas';
    this.vcam.aspect = W / H; this.vcam.updateProjectionMatrix();
    if (this.vmodel) this.vscene.remove(this.vmodel);
    let m; try { m = await loadDoopie(key, doopieTargetHeight(key, 1.4)); } catch { return; }
    if (this.vtok !== token) return;
    if (!visible) m.traverse(o => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x3b2f52 }); });
    const turn = new THREE.Group(); turn.add(m); this.vscene.add(turn); this.vmodel = turn;
    const h = m.userData.size?.y || 1.4;
    this.vcam.position.set(0, h * 0.75, h * 2.6 + 1.4); this.vcam.lookAt(0, h * 0.45, 0);
    let rotY = Math.PI - 0.5, drag = null, last = performance.now();
    const el = this.vr.domElement;
    el.onpointerdown = e => { drag = e.clientX; el.setPointerCapture(e.pointerId); };
    el.onpointermove = e => { if (drag != null) { rotY += (e.clientX - drag) * 0.01; drag = e.clientX; } };
    el.onpointerup = () => { drag = null; };
    const loop = () => {
      if (this.vtok !== token) return;
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (drag == null) rotY += dt * 0.5;
      turn.rotation.y = rotY;
      if (m.userData.animated) { m.userData.play(this.moving ? 'Move' : 'Idle', 0.2); m.userData.mixer.update(dt); }
      this.vr.render(this.vscene, this.vcam);
      this.vraf = requestAnimationFrame(loop);
    };
    loop();
  }
  stopViewer() { this.vtok = null; cancelAnimationFrame(this.vraf); }
}
