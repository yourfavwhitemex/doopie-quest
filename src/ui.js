// HTML/CSS interface over the Three.js canvas: HUD, dialogs, menus and battle panels.
import { SPECIES, SPECIES_BY_ID, STAGE_BY_KEY, AFFINITIES, AFF_ORDER, MOVES, ITEMS, STATUS, SHOP_STOCK,
  calcStats, speciesOf, stageOf, displayName, xpForLevel, learnset, canEvolve } from './data/gamedata.js';
import { QUESTS, STARTERS } from './data/story.js';
import { storageAvailable } from './save.js';
import { assetUrl, ensureSheets } from './assets.js';
import { FOODS, FLAVORS, REACTIONS, tasteProfile } from './data/food.js';
const foodIcon = id => FOODS[id] ? `<img class="ficon" src="${assetUrl(`assets/food-icons/${FOODS[id].model}.png`)}" alt="">` : '';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const thumb = key => assetUrl(STAGE_BY_KEY[key]?.stage.thumb || '');
const affBadge = a => `<span class="aff" style="background:${AFFINITIES[a].color}">${AFFINITIES[a].icon} ${AFFINITIES[a].name}</span>`;
const hpBar = (hp, max) => { const p = Math.max(0, hp / max * 100); return `<div class="hp"><i class="${p < 25 ? 'low' : p < 50 ? 'mid' : ''}" style="width:${p}%"></i></div>`; };
const statusTag = c => c.status ? `<span class="status" style="background:${STATUS[c.status].color};color:#3b2f52">${STATUS[c.status].short}</span>` : '';

export class UI {
  constructor(game) {
    this.g = game; this.busy = false; this.menuTab = 'party'; this.sel = 0;
    this.dialogEl = $('#dialog'); this.modal = $('#modal'); this.overlay = $('#overlay');
    $('#b-menu').onclick = () => { this.g.audio.sfxPlay('menu'); this.openMenu('party'); };
    $('#b-pause').onclick = () => this.g.togglePause(true);
    $('#hud-quest').onclick = () => this.openMenu('quests');
    $('#b-dex').onclick = () => { this.g.audio.sfxPlay('menu'); this.openMenu('dex'); };
    this.dialogEl.addEventListener('click', () => this._advance && this._advance());
    $('#battle-msg').addEventListener('click', () => this._msgSkip && this._msgSkip());
    addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (!this.dialogEl.classList.contains('hidden') && [' ', 'e', 'enter'].includes(k)) { e.preventDefault(); e.stopPropagation(); if (this._advance && !e.repeat) this._advance(); return; }
      if (!$('#battle').classList.contains('hidden') && [' ', 'e', 'enter'].includes(k)) { e.stopPropagation(); if (this._msgSkip) this._msgSkip(); return; }
      if (!$('#battle').classList.contains('hidden') && /^[1-6]$/.test(k)) { const b = $('#battle-actions').querySelectorAll('button:not(:disabled)')[+k - 1]; if (b && !$('#battle-actions').classList.contains('locked')) b.click(); }
      if (k === 'escape') {
        if (!this.overlay.classList.contains('hidden') && this._overlayCancel) { this._overlayCancel(); e.stopPropagation(); }
        else if (!this.modal.classList.contains('hidden') && this._modalCancel) { this._modalCancel(); e.stopPropagation(); }
      }
    }, true);
  }
  get open() { return !this.dialogEl.classList.contains('hidden') || !this.modal.classList.contains('hidden') || !this.overlay.classList.contains('hidden'); }

  // ---------- small helpers ----------
  toast(text, err = false, ms = 2600) {
    const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = text;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), ms);
  }
  area(name) {
    const el = $('#hud-area'); el.textContent = name; el.classList.add('show');
    clearTimeout(this._areaT); this._areaT = setTimeout(() => el.classList.remove('show'), 2600);
  }
  prompt(label) {
    const p = $('#prompt'), a = $('#b-action');
    if (label) { p.innerHTML = `<kbd>E</kbd>${esc(label)}`; p.classList.remove('hidden'); a.textContent = label; a.classList.remove('idle'); }
    else { p.classList.add('hidden'); a.textContent = 'A'; a.classList.add('idle'); }
  }
  hud(show) { $('#hud').classList.toggle('hidden', !show); }
  questChip() {
    const S = this.g.state; const q = QUESTS.find(q => (!q.show || q.show(S)) && !q.done(S));
    const el = $('#hud-quest');
    if (!q) { el.innerHTML = '<b>Quests</b>All current quests done!'; return; }
    el.innerHTML = `<b>${esc(q.title)}${q.progress ? ' · ' + q.progress(S) : ''}</b>${esc(q.desc)}`;
  }
  async fadeOut() { $('#fade').classList.remove('hidden'); await new Promise(r => requestAnimationFrame(r)); $('#fade').classList.add('on'); await new Promise(r => setTimeout(r, 380)); }
  async fadeIn() { $('#fade').classList.remove('on'); await new Promise(r => setTimeout(r, 380)); $('#fade').classList.add('hidden'); }
  loading(p, text) { $('#load-bar').style.width = Math.round(p * 100) + '%'; if (text) $('#load-text').textContent = text; }

  // ---------- dialog ----------
  dialog(lines, speaker = '') {
    return new Promise(async res => {
      const el = this.dialogEl; el.classList.remove('hidden');
      el.querySelector('.speaker').textContent = speaker;
      el.querySelector('.choices').innerHTML = '';
      for (const line of lines) {
        await new Promise(next => {
          const tEl = el.querySelector('.text'); let i = 0; let done = false;
          tEl.textContent = '';
          const iv = setInterval(() => {
            i += 2; tEl.textContent = line.slice(0, i);
            if (i % 6 === 0) this.g.audio.sfxPlay('talk');
            if (i >= line.length) { clearInterval(iv); done = true; }
          }, 22);
          this._advance = () => { if (!done) { clearInterval(iv); tEl.textContent = line; done = true; } else { this._advance = null; next(); } };
        });
      }
      el.classList.add('hidden'); res();
    });
  }
  choice(text, options, speaker = '') {
    return new Promise(res => {
      const el = this.dialogEl; el.classList.remove('hidden');
      el.querySelector('.speaker').textContent = speaker;
      el.querySelector('.text').textContent = text;
      const box = el.querySelector('.choices'); box.innerHTML = '';
      this._advance = null;
      options.forEach((o, i) => {
        const b = document.createElement('button'); b.className = 'btn small' + (i === 0 ? ' primary' : ''); b.textContent = o;
        b.onclick = e => { e.stopPropagation(); this.g.audio.sfxPlay('menu'); box.innerHTML = ''; el.classList.add('hidden'); res(i); };
        box.appendChild(b);
      });
    });
  }
  confirm(text, yes = 'Yes', no = 'No') {
    return new Promise(res => this.showOverlay(`<div class="panel-body"><p style="font-weight:800;font-size:18px">${esc(text)}</p>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-a="no">${esc(no)}</button><button class="btn primary" data-a="yes">${esc(yes)}</button></div></div>`,
      el => { el.querySelector('[data-a=yes]').onclick = () => { this.closeOverlay(); res(true); }; el.querySelector('[data-a=no]').onclick = () => { this.closeOverlay(); res(false); }; },
      () => { this.closeOverlay(); res(false); }));
  }
  showOverlay(html, bind, cancel) {
    const p = this.overlay.querySelector('.panel'); p.innerHTML = html; this.overlay.classList.remove('hidden');
    this._overlayCancel = cancel; bind && bind(p);
  }
  closeOverlay() { this.overlay.classList.add('hidden'); this._overlayCancel = null; }
  tutorialTip(text) {
    document.querySelectorAll('.tut').forEach(t => t.remove());
    const t = document.createElement('div'); t.className = 'tut'; t.innerHTML = text + '<small>Tap to dismiss</small>';
    t.onclick = () => t.remove(); document.body.appendChild(t); setTimeout(() => t.remove(), 9000);
  }

  // ---------- title ----------
  showTitle(saveInfo) {
    return new Promise(res => {
      $('#loading').classList.add('hidden'); $('#title').classList.remove('hidden');
      $('#t-continue').disabled = !saveInfo;
      $('#t-saveinfo').textContent = saveInfo ? `Saved game: ${saveInfo}` : '';
      $('#t-storage-warn').classList.toggle('hidden', storageAvailable());
      $('#t-continue').onclick = () => { this.g.audio.unlock(); $('#title').classList.add('hidden'); res('continue'); };
      $('#t-new').onclick = async () => {
        this.g.audio.unlock();
        if (saveInfo && !(await this.confirm('Start a new game? Your saved progress will be erased when you next save.', 'Start new', 'Cancel'))) return;
        $('#title').classList.add('hidden'); res('new');
      };
      $('#t-settings').onclick = () => { this.g.audio.unlock(); this.openMenu('settings', true); };
    });
  }

  // ---------- main menu ----------
  openMenu(tab = 'party', settingsOnly = false) {
    if (this.g.inBattle && !settingsOnly) return;
    this.menuTab = tab; this.settingsOnly = settingsOnly; this.modal.classList.remove('hidden');
    this._modalCancel = () => this.closeMenu();
    this.renderMenu();
  }
  closeMenu() { this.modal.classList.add('hidden'); this._modalCancel = null; this.g.audio.sfxPlay('back'); this.questChip(); }
  renderMenu() {
    const tabs = this.settingsOnly ? [['settings', 'Settings']] :
      [['party', 'Party'], ['bag', 'Bag'], ['dex', 'Dex'], ['storage', 'Storage'], ['map', 'Map'], ['quests', 'Quests'], ['settings', 'Settings']];
    const p = this.modal.querySelector('.panel');
    p.innerHTML = `<div class="panel-head"><div class="tabs">${tabs.map(([id, n]) => `<button class="tab ${id === this.menuTab ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('')}</div>
      ${this.settingsOnly ? '' : '<button class="btn small mint" id="m-save">Save</button>'}<button class="close" id="m-close">✕</button></div><div class="panel-body"></div>`;
    p.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { this.g.audio.sfxPlay('menu'); this.menuTab = b.dataset.tab; this.sel = 0; this.renderMenu(); });
    p.querySelector('#m-close').onclick = () => this.closeMenu();
    const sv = p.querySelector('#m-save'); if (sv) sv.onclick = () => this.g.save(true);
    const body = p.querySelector('.panel-body');
    ({ party: () => this.renderParty(body), bag: () => this.renderBag(body), dex: () => this.g.dex.render(body), storage: () => this.renderStorage(body),
       map: () => this.renderMap(body), quests: () => this.renderQuests(body), settings: () => this.renderSettings(body) })[this.menuTab]();
  }

  slotHTML(c, i, sel) {
    const st = calcStats(c);
    return `<button class="slot ${sel ? 'sel' : ''} ${c.hp <= 0 ? 'fainted' : ''}" data-i="${i}"><img src="${thumb(c.key)}" alt="">
      <div class="info"><div class="nm">${esc(displayName(c))} ${statusTag(c)}${c.readyToEvolve || canEvolve(c) ? ' <span class="status" style="background:#ffe08a;color:#3b2f52">EVO</span>' : ''}</div>
      <div class="muted">Lv ${c.level} · ${c.hp}/${st.hp} HP</div>${hpBar(c.hp, st.hp)}</div></button>`;
  }
  renderParty(body) {
    const S = this.g.state; const party = S.party;
    if (!party.length) { body.innerHTML = '<p class="muted">You don\'t have any Doopies yet. Visit Professor Maple\'s lab!</p>'; return; }
    this.sel = Math.min(this.sel, party.length - 1);
    const c = party[this.sel];
    body.innerHTML = `<div class="party-wrap"><div>${party.map((p, i) => this.slotHTML(p, i, i === this.sel)).join('<div style="height:6px"></div>')}
      <p class="muted" style="margin-top:10px">The first Doopie in your party leads in battle.</p></div><div>${this.inspectHTML(c, true)}</div></div>`;
    body.querySelectorAll('.slot').forEach(b => b.onclick = () => { this.g.audio.sfxPlay('menu'); this.sel = +b.dataset.i; this.renderMenu(); });
    this.bindInspect(body, c, party, this.sel);
  }
  inspectHTML(c, actions) {
    const sp = speciesOf(c), st = stageOf(c), s = calcStats(c);
    const next = st.evolvesTo ? `Evolves at Lv ${st.evolveLevel}` : 'Final stage';
    const xpNow = c.xp - xpForLevel(c.level), xpNeed = xpForLevel(c.level + 1) - xpForLevel(c.level);
    const mx = 160;
    return `<div class="inspect"><img class="big" src="${thumb(c.key)}" alt="">
      <div class="row" style="justify-content:space-between"><h3 style="margin:4px 0">${esc(displayName(c))}</h3>${affBadge(sp.affinity)}</div>
      <div class="muted">${esc(sp.name)} · Stage ${st.stage}/${sp.stages.length} · Lv ${c.level} · ${next}</div>
      ${hpBar(c.hp, s.hp)}<div class="xp"><i style="width:${Math.min(100, xpNow / xpNeed * 100)}%"></i></div>
      <div class="muted" style="font-size:12px">XP ${xpNow}/${xpNeed} to next level${c.status ? ' · ' + STATUS[c.status].name + ': ' + STATUS[c.status].desc : ''}</div>
      <div class="stats" style="margin-top:8px">${[['HP', s.hp], ['Attack', s.atk], ['Defense', s.def], ['Speed', s.spd]].map(([n, v]) => `<span>${n}</span><span class="sb" style="width:${Math.min(100, v / mx * 100)}%"></span><b>${v}</b>`).join('')}</div>
      ${c.boost && Object.values(c.boost).some(v => v) ? `<div class="muted" style="font-size:12px;margin-top:4px">Food boosts: ${Object.entries(c.boost).filter(([, v]) => v).map(([k, v]) => ({ hp: 'HP', atk: 'Atk', def: 'Def', spd: 'Spd' }[k] + ' +' + v)).join(' · ')}</div>` : ''}
      ${this.tastesHTML(c.species)}
      <div class="moves">${c.moves.map(m => `<div class="move" style="border-color:${AFFINITIES[MOVES[m].aff].color}">${esc(MOVES[m].name)}<br><small>${AFFINITIES[MOVES[m].aff].name} · ${MOVES[m].power ? 'Pow ' + MOVES[m].power : MOVES[m].kind}</small></div>`).join('')}</div>
      ${actions ? `<div class="row" style="margin-top:10px">
        <button class="btn small" data-a="up">▲ Up</button><button class="btn small" data-a="down">▼ Down</button>
        <button class="btn small" data-a="lead">Make lead</button><button class="btn small" data-a="rename">Rename</button>
        <button class="btn small" data-a="item">Use item</button><button class="btn small mint" data-a="feed">Feed</button><button class="btn small" data-a="store">To storage</button>
        ${c.readyToEvolve || canEvolve(c) ? '<button class="btn small primary" data-a="evolve">Evolve!</button>' : ''}</div>` : ''}</div>`;
  }
  tastesHTML(speciesId) {
    const known = this.g.state.tastes[speciesId] || {};
    const ids = Object.keys(known);
    const t = tasteProfile(speciesId);
    const lovedKnown = ids.some(i => known[i] === 'like' || known[i] === 'love');
    if (!ids.length) return '<div class="muted" style="font-size:12px;margin-top:4px">Tastes: unknown — try feeding it!</div>';
    return `<div class="tastes">${ids.map(i => `<span title="${esc(FOODS[i].name)}">${foodIcon(i)}${REACTIONS[known[i]].icon}</span>`).join('')}
      ${ids.some(i => known[i] === 'like') ? `<span class="muted">Likes ${FLAVORS[t.loved].name} food</span>` : ''}${ids.some(i => known[i] === 'dislike') ? `<span class="muted">· dislikes ${FLAVORS[t.disliked].name}</span>` : ''}</div>`;
  }
  bindInspect(body, c, party, idx) {
    const A = a => body.querySelector(`[data-a=${a}]`);
    const swap = (i, j) => { [party[i], party[j]] = [party[j], party[i]]; this.sel = j; this.g.audio.sfxPlay('menu'); this.renderMenu(); this.g.refreshFollower(); };
    if (A('up')) A('up').onclick = () => idx > 0 && swap(idx, idx - 1);
    if (A('down')) A('down').onclick = () => idx < party.length - 1 && swap(idx, idx + 1);
    if (A('lead')) A('lead').onclick = () => { party.unshift(party.splice(idx, 1)[0]); this.sel = 0; this.renderMenu(); this.g.refreshFollower(); };
    if (A('rename')) A('rename').onclick = async () => { const n = await this.askNickname(c, true); if (n !== null) { c.nickname = n || null; this.renderMenu(); } };
    if (A('store')) A('store').onclick = () => {
      if (party.length <= 1) return this.toast('You need at least one Doopie in your party.', true);
      this.g.state.storage.push(party.splice(idx, 1)[0]); this.sel = 0; this.toast('Sent to Storage.'); this.renderMenu(); this.g.refreshFollower();
    };
    if (A('item')) A('item').onclick = async () => {
      const id = await this.pickItem(it => ['heal', 'cure', 'revive', 'level'].includes(it.kind), c);
      if (!id) return;
      const r = this.g.applyItem(id, c); this.toast(r.msg, !r.ok);
      if (r.ok && ITEMS[id].kind === 'level') await this.g.afterLevelItem(c);
      this.renderMenu();
    };
    if (A('feed')) A('feed').onclick = async () => {
      const id = await this.pickItem(it => it.kind === 'food', c);
      if (!id) return;
      const r = this.g.applyItem(id, c); this.toast(r.msg, !r.ok, 4500);
      if (r.ok) await this.g.afterLevelItem(c);
      this.renderMenu();
    };
    if (A('evolve')) A('evolve').onclick = async () => { this.closeMenu(); await this.g.tryEvolve(c, true); };
  }

  knownReaction(c, id) {
    const r = c && FOODS[id] && this.g.state.tastes[c.species]?.[id];
    return r ? `<span class="react">${REACTIONS[r].icon} ${REACTIONS[r].label}</span>` : (c && FOODS[id] ? '<span class="react muted">? untried</span>' : '');
  }
  pickItem(filter, c) {
    const S = this.g.state;
    const ids = Object.keys(S.bag).filter(id => S.bag[id] > 0 && ITEMS[id] && filter(ITEMS[id]));
    return new Promise(res => {
      if (!ids.length) { this.toast('No usable items.', true); return res(null); }
      this.showOverlay(`<div class="panel-head"><h2>Choose an item</h2><button class="close" data-a="x">✕</button></div><div class="panel-body">${ids.map(id =>
        `<div class="item-row">${foodIcon(id)}<div class="grow"><b>${esc(ITEMS[id].name)}</b> ${this.knownReaction(c, id)}<div class="muted">${esc(ITEMS[id].desc)}</div></div><span class="qty">×${S.bag[id]}</span><button class="btn small primary" data-id="${id}">${FOODS[id] ? 'Feed' : 'Use'}</button></div>`).join('')}</div>`,
        el => { el.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { this.closeOverlay(); res(b.dataset.id); }); el.querySelector('[data-a=x]').onclick = () => { this.closeOverlay(); res(null); }; },
        () => { this.closeOverlay(); res(null); });
    });
  }

  renderBag(body) {
    const S = this.g.state;
    const ids = Object.keys(ITEMS).filter(id => (S.bag[id] || 0) > 0);
    body.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><b>Money: ₽${S.money}</b><span class="muted">${ids.length} kinds of items</span></div>` +
      (ids.length ? [...ids].sort((a, b) => (ITEMS[a].kind === 'food') - (ITEMS[b].kind === 'food')).map(id => `<div class="item-row">${foodIcon(id)}<div class="grow"><b>${esc(ITEMS[id].name)}</b><div class="muted">${esc(ITEMS[id].desc)}</div></div><span class="qty">×${S.bag[id]}</span>
        ${['heal', 'cure', 'revive', 'level', 'food'].includes(ITEMS[id].kind) ? `<button class="btn small ${ITEMS[id].kind === 'food' ? 'mint' : ''}" data-use="${id}">${ITEMS[id].kind === 'food' ? 'Feed' : 'Use'}</button>` : ''}</div>`).join('') : '<p class="muted">Your bag is empty.</p>');
    body.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => {
      const idx = await this.partyPick('Use on which Doopie?', () => true, true);
      if (idx == null) return;
      const c = S.party[idx]; const r = this.g.applyItem(b.dataset.use, c); this.toast(r.msg, !r.ok, 4500);
      if (r.ok && ['level', 'food'].includes(ITEMS[b.dataset.use].kind)) await this.g.afterLevelItem(c);
      if (!this.modal.classList.contains('hidden')) this.renderMenu();
    });
  }

  partyPick(title, filter, cancellable = true) {
    const S = this.g.state;
    return new Promise(res => {
      this.showOverlay(`<div class="panel-head"><h2>${esc(title)}</h2>${cancellable ? '<button class="close" data-a="x">✕</button>' : ''}</div><div class="panel-body">${S.party.map((c, i) => this.slotHTML(c, i, false)).join('<div style="height:6px"></div>')}</div>`,
        el => {
          el.querySelectorAll('.slot').forEach(b => { const i = +b.dataset.i; if (!filter(S.party[i], i)) b.disabled = true; b.onclick = () => { this.g.audio.sfxPlay('menu'); this.closeOverlay(); res(i); }; });
          const x = el.querySelector('[data-a=x]'); if (x) x.onclick = () => { this.closeOverlay(); res(null); };
        }, cancellable ? () => { this.closeOverlay(); res(null); } : null);
    });
  }

  renderStorage(body) {
    const S = this.g.state;
    const atCenter = this.g.nearStorage;
    body.innerHTML = `<p class="note">${atCenter ? 'Storage terminal connected.' : 'Tip: Storage can be used anywhere in this build. The terminal is in the Healing Center.'} Party: ${S.party.length}/6 · Stored: ${S.storage.length}</p>
      <h3>Party</h3><div class="grid">${S.party.map((c, i) => `<div>${this.slotHTML(c, i, false)}<button class="btn small" style="width:100%;margin-top:4px" data-dep="${i}">Deposit</button></div>`).join('')}</div>
      <h3>Stored Doopies</h3>${S.storage.length ? `<div class="grid">${S.storage.map((c, i) => `<div>${this.slotHTML(c, i, false)}<button class="btn small mint" style="width:100%;margin-top:4px" data-wd="${i}">Withdraw</button></div>`).join('')}</div>` : '<p class="muted">Storage is empty. Doopies caught while your party is full are sent here.</p>'}`;
    body.querySelectorAll('[data-dep]').forEach(b => b.onclick = () => {
      if (S.party.length <= 1) return this.toast('Keep at least one Doopie in your party.', true);
      S.storage.push(S.party.splice(+b.dataset.dep, 1)[0]); this.g.audio.sfxPlay('menu'); this.renderMenu(); this.g.refreshFollower();
    });
    body.querySelectorAll('[data-wd]').forEach(b => b.onclick = () => {
      if (S.party.length >= 6) return this.toast('Your party is full (6). Deposit one first.', true);
      S.party.push(S.storage.splice(+b.dataset.wd, 1)[0]); this.g.audio.sfxPlay('menu'); this.renderMenu();
    });
    body.querySelectorAll('.slot').forEach(s => s.onclick = null);
  }

  renderDex(body) {
    const D = this.g.state.dex;
    const seen = SPECIES.filter(s => D[s.id] && Object.keys(D[s.id].seen).length).length;
    const caught = SPECIES.filter(s => D[s.id] && Object.keys(D[s.id].caught).length).length;
    body.innerHTML = `<div class="row" style="justify-content:space-between"><b>Species Guide</b><span class="muted">Seen ${seen}/39 · Caught ${caught}/39</span></div>
      <div class="note" style="margin:8px 0">Affinity wheel: ${AFF_ORDER.map(a => affBadge(a)).join(' › ')} › ${affBadge('bloom')} — each is strong against the next.</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(96px,1fr))">${SPECIES.map(s => {
        const d = D[s.id]; const isSeen = d && Object.keys(d.seen).length; const isCaught = d && Object.keys(d.caught).length;
        const k = isSeen ? (Object.keys(d.caught)[0] || Object.keys(d.seen)[0]) : s.stages[0].key;
        return `<div class="dex-cell ${isCaught ? 'caught' : ''}" data-id="${s.id}"><img src="${thumb(k)}" class="${isSeen ? '' : 'sil'}" alt=""><div class="n">#${String(s.dex).padStart(2, '0')} ${isSeen ? esc(s.name) : '???'}</div></div>`;
      }).join('')}</div>`;
    body.querySelectorAll('.dex-cell').forEach(el => el.onclick = () => this.dexDetail(el.dataset.id));
  }
  async dexDetail(id) { return this.g.dex.openEntry(id, 0); }
  async dexDetailOld(id) {
    const s0 = SPECIES_BY_ID[id], d0 = this.g.state.dex[id];
    if (d0 && Object.keys(d0.seen).length) await ensureSheets();
    const s = s0, d = d0 || { seen: {}, caught: {} };
    const isSeen = Object.keys(d.seen).length, isCaught = Object.keys(d.caught).length;
    const owned = new Set([...this.g.state.party, ...this.g.state.storage].filter(c => c.species === id).map(c => c.key));
    this.showOverlay(`<div class="panel-head"><h2>#${String(s.dex).padStart(2, '0')} ${isSeen ? esc(s.name) : '???'}</h2><button class="close" data-a="x">✕</button></div><div class="panel-body">
      ${isSeen ? `<div class="row" style="justify-content:space-between">${affBadge(s.affinity)}<span class="muted">${isCaught ? 'Caught' : 'Seen'}</span></div>` : '<p class="muted">Not yet discovered.</p>'}
      ${s.blurb && isSeen ? `<p>${esc(s.blurb)}</p>` : ''}
      ${isSeen ? `<a href="#" class="sheet-link" data-a="sheet"><img class="sheet" src="${assetUrl(`assets/sheets/${id}.webp`)}" alt="${esc(s.name)} reference sheet" onerror="this.parentNode.remove()"></a><div class="muted" style="font-size:11px;text-align:center">Reference sheet · tap to enlarge</div>` : ''}
      <h4>Evolution stages (${s.stages.length})</h4>
      <div class="evo-line">${s.stages.map((st, i) => {
        const shown = d.seen[st.key] || d.caught[st.key] || owned.has(st.key);
        return `${i ? '<span>›</span>' : ''}<div class="st"><img src="${assetUrl(st.thumb)}" class="${shown ? '' : 'sil'}" alt=""><div>Stage ${st.stage}${owned.has(st.key) ? ' ★' : d.caught[st.key] ? ' ✓' : ''}</div>${isCaught && st.evolveLevel ? `<div class="muted">→ Lv ${st.evolveLevel}</div>` : ''}</div>`;
      }).join('')}</div>
      <p class="muted" style="font-size:12px">★ = in your party/storage · ✓ = form captured · silhouettes are stages not yet discovered</p>
      ${isCaught ? `<h4>Tastes</h4>${this.tastesHTML(id)}` : ''}
      ${isCaught ? `<h4>Moves learned by level</h4><div class="muted" style="font-size:13px">${learnset(s).map(([l, m]) => `Lv ${l}: ${MOVES[m].name}`).join(' · ')}</div>` : ''}
      </div>`, el => {
        el.querySelector('[data-a=x]').onclick = () => this.closeOverlay();
        const sh = el.querySelector('[data-a=sheet]'); if (sh) sh.onclick = e => { e.preventDefault(); el.querySelector('.sheet').classList.toggle('big'); };
      }, () => this.closeOverlay());
  }

  renderMap(body) {
    const S = this.g.state, M = this.g.mapInfo;
    if (!M) { body.innerHTML = '<p class="muted">Map unavailable.</p>'; return; }
    const pos = (x, z) => [((x - M.x0) / (M.x1 - M.x0)) * 100, ((z - M.z0) / (M.z1 - M.z0)) * 100];
    const [px, pz] = pos(this.g.player.position.x, this.g.player.position.z);
    const q = QUESTS.find(q => (!q.show || q.show(S)) && !q.done(S) && q.target);
    let qm = '';
    if (q) { const t = typeof q.target === 'function' ? q.target(S) : q.target; const [qx, qz] = pos(t[0], t[1]); qm = `<div class="map-dot q" style="left:${qx}%;top:${qz}%" title="${esc(q.title)}"></div>`; }
    const labels = [['Cloverdew Town', 0, 80], ['Route 1', 4, 28], ['Mistlewood', -56, -8], ['Lake Lumi', 58, -15], ['Lilac Ridge', 0, -55], ['Glimmer Hollow', 0, -96], ['Beach', 0, 98], ['Starfall Outpost', 10, -146], ['Meteor Crater', -42, -196], ['Frostglass Pond', 50, -162], ['Launch Site', 38, -228]];
    body.innerHTML = `<div class="map-wrap"><img src="${M.url}" alt="Region map">${labels.map(([n, x, z]) => { const [a, b] = pos(x, z); return `<div class="map-label" style="left:${a}%;top:${b}%">${n}</div>`; }).join('')}${qm}<div class="map-dot" style="left:${px}%;top:${pz}%"></div></div>
      <p class="muted" style="text-align:center">Pink: you · Yellow: current quest target · North is up</p>`;
  }
  renderQuests(body) {
    const S = this.g.state;
    const list = QUESTS.filter(q => !q.show || q.show(S));
    body.innerHTML = list.map(q => `<div class="quest ${q.done(S) ? 'done' : ''}"><h4>${esc(q.title)}${q.progress ? ' · ' + q.progress(S) : ''}</h4><div class="muted">${esc(q.desc)}</div></div>`).join('') +
      `<div class="note">Not in this build yet: regions beyond Glimmer Hollow, trading, and rigged creature animations (Doopies use whole-body motion until rigs are supplied).</div>`;
  }
  renderSettings(body) {
    const st = this.g.settings;
    body.innerHTML = `
      <div class="setting"><span>Music volume</span><input type="range" min="0" max="1" step="0.05" value="${st.music}" id="s-music"></div>
      <div class="setting"><span>Effects volume</span><input type="range" min="0" max="1" step="0.05" value="${st.sfx}" id="s-sfx"></div>
      <div class="setting"><span>Camera</span><select id="s-cam"><option value="ortho">Orthographic (default)</option><option value="persp">Perspective (more parallax)</option></select></div>
      <div class="setting"><span>Shadows</span><select id="s-shadow"><option value="high">High</option><option value="low">Low</option><option value="off">Off</option></select></div>
      <div class="setting"><span>Touch controls</span><select id="s-touch"><option value="auto">Auto</option><option value="on">Always show</option><option value="off">Hide</option></select></div>
      <div class="setting"><span>Show FPS</span><input type="checkbox" id="s-fps" ${st.fps ? 'checked' : ''}></div>
      <div class="setting"><span>Controls</span><span class="muted"><kbd>WASD</kbd>/<kbd>Arrows</kbd> move · <kbd>Shift</kbd> run · <kbd>E</kbd>/<kbd>Space</kbd> interact · <kbd>Esc</kbd> pause · <kbd>1–6</kbd> battle buttons</span></div>
      <div class="setting"><span>Saving</span><span class="muted">${storageAvailable() ? 'Saves are stored in this browser.' : 'Browser storage unavailable — progress lasts for this session only.'}</span></div>
      <div class="setting"><span>Reset progress</span><button class="btn small danger" id="s-reset">Erase saved game…</button></div>`;
    const S = id => body.querySelector(id);
    S('#s-cam').value = st.camera; S('#s-shadow').value = st.shadows; S('#s-touch').value = st.touch;
    S('#s-music').oninput = e => this.g.applySettings({ music: +e.target.value });
    S('#s-sfx').oninput = e => { this.g.applySettings({ sfx: +e.target.value }); this.g.audio.sfxPlay('menu'); };
    S('#s-cam').onchange = e => this.g.applySettings({ camera: e.target.value });
    S('#s-shadow').onchange = e => this.g.applySettings({ shadows: e.target.value });
    S('#s-touch').onchange = e => this.g.applySettings({ touch: e.target.value });
    S('#s-fps').onchange = e => this.g.applySettings({ fps: e.target.checked });
    S('#s-reset').onclick = async () => {
      if (!(await this.confirm('Erase your saved game? This cannot be undone.', 'Erase', 'Keep'))) return;
      if (!(await this.confirm('Are you really sure? All Doopies, items and progress will be lost.', 'Yes, erase everything', 'Cancel'))) return;
      this.g.resetProgress();
    };
  }

  // ---------- special overlays ----------
  askNickname(c, rename = false) {
    return new Promise(res => this.showOverlay(`<div class="panel-body"><div class="row"><img class="thumb" src="${thumb(c.key)}"><h3>${rename ? 'Rename' : 'Give a nickname to'} ${esc(speciesOf(c).name)}?</h3></div>
      <input type="text" maxlength="12" placeholder="${esc(speciesOf(c).name)}" value="${rename && c.nickname ? esc(c.nickname) : ''}">
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-a="skip">${rename ? 'Cancel' : 'No thanks'}</button><button class="btn primary" data-a="ok">OK</button></div></div>`,
      el => {
        const inp = el.querySelector('input'); setTimeout(() => inp.focus(), 50);
        const ok = () => { const v = inp.value.trim().replace(/[<>]/g, ''); this.closeOverlay(); res(rename ? v : (v || null)); };
        el.querySelector('[data-a=ok]').onclick = ok; inp.onkeydown = e => { if (e.key === 'Enter') ok(); e.stopPropagation(); };
        el.querySelector('[data-a=skip]').onclick = () => { this.closeOverlay(); res(rename ? null : null); };
      }, () => { this.closeOverlay(); res(null); }));
  }
  starterSelect() {
    let pick = null;
    return new Promise(res => {
      const render = el => {
        el.innerHTML = `<div class="panel-head"><h2>Choose your partner</h2></div><div class="panel-body"><div class="starters">${STARTERS.map(id => {
          const s = SPECIES_BY_ID[id];
          return `<div class="starter ${pick === id ? 'sel' : ''}" data-id="${id}"><img src="${assetUrl(s.stages[0].thumb)}" alt=""><h3 style="margin:4px 0">${esc(s.name)}</h3>${affBadge(s.affinity)}
            <p class="muted" style="font-size:13px">${esc(s.blurb)}</p><div class="muted" style="font-size:12px">${s.stages.length} evolution stages</div></div>`;
        }).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" data-a="ok" ${pick ? '' : 'disabled'}>Choose ${pick ? esc(SPECIES_BY_ID[pick].name) : ''}</button></div></div>`;
        el.querySelectorAll('.starter').forEach(b => b.onclick = () => { this.g.audio.sfxPlay('menu'); pick = b.dataset.id; render(el); });
        el.querySelector('[data-a=ok]').onclick = () => { this.closeOverlay(); res(pick); };
      };
      this.showOverlay('', render, null);
      this.overlay.querySelector('.panel').style.width = 'min(820px,100%)';
    }).finally(() => { this.overlay.querySelector('.panel').style.width = ''; });
  }
  shop(stock = SHOP_STOCK, title = 'Petal Shop') {
    const S = this.g.state;
    return new Promise(res => {
      const render = el => {
        el.innerHTML = `<div class="panel-head"><h2>${esc(title)}</h2><b>₽${S.money}</b><button class="close" data-a="x">✕</button></div><div class="panel-body">${stock.map(id =>
          `<div class="item-row">${foodIcon(id)}<div class="grow"><b>${esc(ITEMS[id].name)}</b> <span class="muted">₽${ITEMS[id].price}</span><div class="muted">${esc(ITEMS[id].desc)} · You have ${S.bag[id] || 0}</div></div>
           <button class="btn small" data-b="${id}" data-q="1" ${S.money < ITEMS[id].price ? 'disabled' : ''}>Buy 1</button>
           <button class="btn small mint" data-b="${id}" data-q="5" ${S.money < ITEMS[id].price * 5 ? 'disabled' : ''}>Buy 5</button></div>`).join('')}</div>`;
        el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => {
          const id = b.dataset.b, q = +b.dataset.q, cost = ITEMS[id].price * q;
          if (S.money < cost) return;
          S.money -= cost; S.bag[id] = (S.bag[id] || 0) + q; this.g.audio.sfxPlay('item'); this.toast(`Bought ${q} × ${ITEMS[id].name}`); render(el);
        });
        el.querySelector('[data-a=x]').onclick = () => { this.closeOverlay(); res(); };
      };
      this.showOverlay('', render, () => { this.closeOverlay(); res(); });
    });
  }
  learnMovePrompt(c, moveId) {
    const m = MOVES[moveId];
    return new Promise(res => this.showOverlay(`<div class="panel-head"><h2>${esc(displayName(c))} wants to learn ${esc(m.name)}</h2></div><div class="panel-body">
      <p>A Doopie can know up to four moves. Choose a move to forget, or skip.</p>
      ${c.boost && Object.values(c.boost).some(v => v) ? `<div class="muted" style="font-size:12px;margin-top:4px">Food boosts: ${Object.entries(c.boost).filter(([, v]) => v).map(([k, v]) => ({ hp: 'HP', atk: 'Atk', def: 'Def', spd: 'Spd' }[k] + ' +' + v)).join(' · ')}</div>` : ''}
      ${this.tastesHTML(c.species)}
      <div class="moves">${c.moves.map((id, i) => `<button class="move" data-i="${i}">Forget ${esc(MOVES[id].name)}<br><small>${AFFINITIES[MOVES[id].aff].name} · ${MOVES[id].power ? 'Pow ' + MOVES[id].power : MOVES[id].kind}</small></button>`).join('')}</div>
      <p class="muted">New: <b>${esc(m.name)}</b> — ${AFFINITIES[m.aff].name} · ${m.power ? 'Power ' + m.power : m.kind} · Accuracy ${m.acc}</p>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-a="skip">Don't learn</button></div></div>`,
      el => { el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { this.closeOverlay(); res(+b.dataset.i); }); el.querySelector('[data-a=skip]').onclick = () => { this.closeOverlay(); res(-1); }; },
      () => { this.closeOverlay(); res(-1); }));
  }
  pauseMenu() {
    return new Promise(res => this.showOverlay(`<div class="panel-head"><h2>Paused</h2></div><div class="panel-body"><div class="title-buttons" style="margin:0 auto;max-width:280px">
      <button class="btn primary" data-a="resume">Resume</button><button class="btn" data-a="menu">Menu</button><button class="btn mint" data-a="save">Save game</button>
      <button class="btn" data-a="settings">Settings</button><button class="btn ghost" data-a="title">Quit to title</button></div></div>`,
      el => el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { this.closeOverlay(); res(b.dataset.a); }),
      () => { this.closeOverlay(); res('resume'); }));
  }

  // ---------- battle ----------
  battleOpen() { $('#battle').classList.remove('hidden'); this.hud(false); $('#battle-actions').innerHTML = ''; $('#battle-msg').textContent = ''; }
  battleClose() { $('#battle').classList.add('hidden'); this.hud(true); }
  cardHTML(c, isPlayer, team) {
    const s = calcStats(c);
    return `<div class="nm"><span>${esc(displayName(c))} ${statusTag(c)}</span><span>Lv ${c.level}</span></div>${affBadge(speciesOf(c).affinity)}
      ${hpBar(c.hp, s.hp)}${isPlayer ? `<div class="hpnum">${c.hp}/${s.hp}</div><div class="xp"><i style="width:${Math.min(100, (c.xp - xpForLevel(c.level)) / (xpForLevel(c.level + 1) - xpForLevel(c.level)) * 100)}%"></i></div>` : ''}
      ${team ? `<div class="team">${team.map(t => `<i class="${t.hp <= 0 ? 'out' : ''}"></i>`).join('')}</div>` : ''}`;
  }
  battleCards(p, e, anim, team) {
    $('#card-player').innerHTML = this.cardHTML(p, true); $('#card-enemy').innerHTML = this.cardHTML(e, false, team);
  }
  battleCardsAnim(p, e) {
    // Animate HP bars toward their new widths
    for (const [sel, c] of [['#card-player', p], ['#card-enemy', e]]) {
      const bar = document.querySelector(sel + ' .hp i'); if (!bar) continue;
      const mx = calcStats(c).hp, pct = Math.max(0, c.hp / mx * 100);
      bar.style.width = pct + '%'; bar.className = pct < 25 ? 'low' : pct < 50 ? 'mid' : '';
      const num = document.querySelector(sel + ' .hpnum'); if (num) num.textContent = `${c.hp}/${mx}`;
    }
    return new Promise(r => setTimeout(r, 520));
  }
  battleMessage(text, ms = 900) {
    return new Promise(res => {
      const el = $('#battle-msg'); el.textContent = text;
      let done = false; const fin = () => { if (done) return; done = true; this._msgSkip = null; clearTimeout(t); res(); };
      const t = setTimeout(fin, ms + text.length * 18);
      setTimeout(() => { if (!done) this._msgSkip = fin; }, 150);
    });
  }
  battleChoose(battle) {
    const box = $('#battle-actions'); const S = this.g.state;
    return new Promise(res => {
      let resolved = false;
      const done = a => { if (resolved) return; resolved = true; box.classList.add('locked'); this.g.audio.sfxPlay('menu'); res(a); };
      box.classList.remove('locked');
      $('#battle-msg').textContent = `What will ${displayName(battle.player)} do?`;
      const main = () => {
        box.innerHTML = `<button class="btn primary" data-a="fight">Fight</button>
          <button class="btn mint" data-a="capture" ${battle.isTrainer ? 'disabled title="You can\'t capture a trainer\'s Doopie"' : ''}>Capture</button>
          <button class="btn" data-a="bag">Bag</button><button class="btn lav" data-a="party">Party</button>
          <button class="btn wide" data-a="run" ${battle.isTrainer ? 'disabled title="You can\'t run from trainer battles"' : ''}>${battle.isTrainer ? 'Run (not allowed)' : 'Run'}</button>`;
        box.querySelector('[data-a=fight]').onclick = moves;
        box.querySelector('[data-a=capture]').onclick = capture;
        box.querySelector('[data-a=bag]').onclick = bag;
        box.querySelector('[data-a=party]').onclick = async () => {
          const idx = await this.partyPick('Switch to which Doopie?', (c, i) => c.hp > 0 && i !== battle.activeIdx, true);
          if (idx != null && !resolved) done({ type: 'party', index: idx });
        };
        box.querySelector('[data-a=run]').onclick = () => done({ type: 'run' });
      };
      const moves = () => {
        const foeAff = speciesOf(battle.enemy).affinity;
        box.innerHTML = battle.player.moves.map(id => {
          const m = MOVES[id]; let hint = '';
          if (m.kind === 'hit' && m.aff !== 'plain') hint = AFFINITIES[m.aff].beats === foeAff ? ' · strong!' : AFFINITIES[foeAff].beats === m.aff ? ' · weak' : '';
          return `<button class="btn mv" style="background:${AFFINITIES[m.aff].color}" data-m="${id}">${esc(m.name)}<small>${AFFINITIES[m.aff].name} · ${m.power ? 'Pow ' + m.power : m.kind}${hint}</small></button>`;
        }).join('') + '<button class="btn wide small" data-a="back">← Back</button>';
        box.querySelectorAll('[data-m]').forEach(b => b.onclick = () => done({ type: 'move', move: b.dataset.m }));
        box.querySelector('[data-a=back]').onclick = main;
      };
      const capture = () => {
        const caps = ['capsule', 'capsule_plus'].filter(id => (S.bag[id] || 0) > 0);
        if (!caps.length) { $('#battle-msg').textContent = 'Your catcher has no pods! Buy some at the Petal Shop.'; return; }
        box.innerHTML = caps.map(id => { const p = battle.captureChance(id);
          return `<button class="btn mv wide" data-c="${id}">${esc(ITEMS[id].name)} ×${S.bag[id]}<small>Estimated chance: ${p < 0.2 ? 'low' : p < 0.45 ? 'fair' : p < 0.7 ? 'good' : 'great'} (~${Math.round(p * 100)}%)</small><div class="chance"><i style="width:${p * 100}%"></i></div></button>`; }).join('') +
          '<button class="btn wide small" data-a="back">← Back</button>';
        $('#battle-msg').textContent = 'Lower HP and status conditions improve the odds.';
        box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => done({ type: 'capture', item: b.dataset.c }));
        box.querySelector('[data-a=back]').onclick = main;
      };
      const bag = async () => {
        const id = await this.pickItem(it => ['heal', 'cure', 'revive', 'level'].includes(it.kind) || (it.kind === 'food' && (it.heal || it.cure || it.full)), battle.player);
        if (!id || resolved) return;
        const idx = await this.partyPick('Use on which Doopie?', c => ITEMS[id].kind === 'revive' ? c.hp <= 0 : c.hp > 0, true);
        if (idx == null || resolved) return;
        done({ type: 'item', item: id, target: idx });
      };
      main();
    });
  }
}
