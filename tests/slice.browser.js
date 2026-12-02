// Runs inside the page (injected by tests/playtest.js). Plays the 10-step slice through the game API on window.__dq.
window.runSlice = async function () {
  const G = window.__dq, M = window.__dqmods, log = [];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = s => document.querySelector(s);
  const vis = s => { const e = $(s); return !!e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none'; };
  const waitFor = async (fn, ms = 20000, what = '') => { const t = performance.now(); while (performance.now() - t < ms * 3) { try { if (fn()) return true; } catch {} await sleep(50); } throw new Error('timeout: ' + what); };
  const ok = (cond, msg) => { log.push((cond ? 'PASS ' : 'FAIL ') + msg); };
  // auto-advance plain dialog lines and battle messages
  let auto = true;
  (async () => { while (auto) { if (vis('#dialog') && !$('#dialog .choices').children.length) $('#dialog').click(); if (vis('#battle') && G.ui._msgSkip) G.ui._msgSkip(); if (vis('#overlay')) { const t = $('#overlay h2')?.textContent || ''; if (t.startsWith('Choose a Doopie to send')) { const b = [...document.querySelectorAll('#overlay .slot')].find(x => !x.disabled); b && b.click(); } if (t.includes('wants to learn')) $('#overlay [data-a=skip]')?.click(); } if (vis('#dialog') && $('#dialog .text').textContent.includes('worn out')) { const bs = $('#dialog .choices').querySelectorAll('button'); bs[bs.length - 1]?.click(); } await sleep(60); } })();
  const tp = (x, z, face = 0) => { G.player.position.set(x, G.world.terrain.heightAt(x, z), z); G.player.rotation.y = face; G.rig.snap(G.player.position); };
  const press = async (k, ms) => { G.input.keys.add(k); await sleep(ms); G.input.keys.delete(k); await sleep(80); };
  const walkUntil = async (k, cond, ms = 90000) => { G.input.keys.add(k); const t = performance.now(); while (!cond() && performance.now() - t < ms) await sleep(50); G.input.keys.delete(k); await sleep(80); return cond(); };
  const interact = async () => { await sleep(150); G.updateInteract(); G.input.pressed.add('e'); await sleep(200); };
  const idle = () => G.lock === 0 && !G.ui.open && !G.inBattle;
  const fightUntil = async (pred, preferWeak) => {
    for (let i = 0; i < 60; i++) {
      await waitFor(() => !G.inBattle || (!$('#battle-actions').classList.contains('locked') && $('#battle-actions').querySelector('[data-a=fight]')), 90000, 'battle input');
      if (!G.inBattle || pred()) return;
      $('#battle-actions [data-a=fight]').click(); await sleep(80);
      const mv = [...$('#battle-actions').querySelectorAll('[data-m]')];
      (preferWeak ? mv.find(b => b.dataset.m === 'bonk' || b.dataset.m === 'leaf_flick' || b.dataset.m === 'bubble' || b.dataset.m === 'static_pat') || mv[0] : mv[0]).click();
      await sleep(300);
    }
  };
  try {
    // --- 0. new game
    G.applySettings({ shadows: 'off' });
    await waitFor(() => vis('#title'), 30000, 'title'); $('#t-new').click();
    await waitFor(() => G.mode === 'play' && idle(), 20000, 'play');
    ok(G.ui.areaName !== null, 'start in ' + G.areaName);
    // movement & collision: walk north inside the house into the wall
    await waitFor(idle, 20000, 'intro'); const z0 = G.player.position.z; await walkUntil('w', () => false, 6000);
    ok(G.player.position.z < z0 && G.player.position.z > 73.5, `walk north blocked by wall (z ${z0.toFixed(2)} -> ${G.player.position.z.toFixed(2)})`);
    // gate before starter
    tp(1, 50.2, 0); await walkUntil('w', () => !idle(), 8000); await waitFor(idle, 15000, 'gate dialog');
    ok(G.player.position.z > 49.5, 'blocked from leaving town without a starter (z=' + G.player.position.z.toFixed(2) + ')');
    // --- 1. choose starter
    tp(14, 61.2, 0); await interact();
    await waitFor(() => vis('#overlay') && $('.starter'), 15000, 'starter overlay');
    $('.starter[data-id=frae]').click(); await sleep(100); $('#overlay [data-a=ok]').click();
    await waitFor(() => vis('#overlay') && $('#overlay input'), 5000, 'nickname'); $('#overlay input').value = 'Sprig'; $('#overlay [data-a=ok]').click();
    await waitFor(idle, 30000, 'after starter');
    ok(G.state.party.length === 1 && G.state.party[0].nickname === 'Sprig' && G.state.bag.capsule === 5, 'starter chosen: ' + G.state.party[0].key + ' Lv' + G.state.party[0].level);
    // --- 2. leave town (walk through the gate)
    tp(1.2, 51.5, 0); await walkUntil('w', () => G.player.position.z < 47);
    ok(G.player.position.z < 49, 'left town through north gate (z=' + G.player.position.z.toFixed(2) + ') area=' + G.areaName);
    // --- 3/4. explore route & encounter: walk inside a grass patch until an encounter, else force
    tp(-8, 30, 0); G.graceUntil = 0;
    for (let i = 0; i < 6 && !G.inBattle; i++) { await walkUntil(i % 2 ? 's' : 'w', () => G.inBattle || (i % 2 ? G.player.position.z > 35 : G.player.position.z < 27), 15000); }
    if (!G.inBattle) { log.push('INFO grass encounter not rolled in 12 walks; forcing wild battle'); G.lock++; G.battle({ wild: M.makeCreature('pam', 4), habitat: 'meadow' }).finally(() => G.lock--); }
    await waitFor(() => G.inBattle, 10000, 'battle start');
    ok(true, 'wild battle started');
    const wildName = () => G.battleScene && document.querySelector('#card-enemy .nm span')?.textContent;
    // fight until enemy below 45% HP, then capture
    let b;
    await fightUntil(() => { const e = [...document.querySelectorAll('#card-enemy .hp i')][0]; return e && parseFloat(e.style.width) < 45; }, true);
    let caught = false;
    for (let t = 0; t < 8 && G.inBattle && !caught; t++) {
      G.state.bag.capsule = Math.max(G.state.bag.capsule, 3);
      await waitFor(() => !G.inBattle || (!$('#battle-actions').classList.contains('locked') && $('#battle-actions [data-a=capture]')), 30000, 'capture btn');
      if (!G.inBattle) break;
      $('#battle-actions [data-a=capture]').click(); await sleep(80);
      const chance = $('#battle-actions [data-c] small')?.textContent; log.push('INFO capture ' + chance);
      $('#battle-actions [data-c]').click();
      await waitFor(() => (vis('#overlay') && $('#overlay input')) || !G.inBattle || !$('#battle-actions').classList.contains('locked'), 90000, 'capture result');
      if (vis('#overlay') && $('#overlay input')) { caught = true; $('#overlay [data-a=skip]').click(); }
    }
    await waitFor(() => !G.inBattle && idle(), 30000, 'battle end');
    ok(G.state.stats.caught >= 1 && G.state.party.length === 2, 'captured a Doopie: party=' + G.state.party.map(c => c.key).join(','));
    // --- 6. inspect & reorder party
    G.ui.openMenu('party'); await sleep(200);
    document.querySelectorAll('.slot')[1].click(); await sleep(150);
    ok(!!$('.inspect .stats'), 'inspect panel shows stats for ' + $('.inspect h3').textContent);
    $('.inspect [data-a=up]').click(); await sleep(150);
    ok(G.state.party[0].nickname !== 'Sprig', 'reordered party: lead is now ' + G.state.party[0].key);
    $('.inspect [data-a=down]').click(); await sleep(150);
    ok(G.state.party[0].nickname === 'Sprig', 'reordered back: lead is Sprig');
    G.ui.closeMenu(); await sleep(150);
    // --- 7. return to heal
    G.state.party[0].hp = 3;
    tp(-13, 61.0, 0); await interact(); await waitFor(idle, 20000, 'heal');
    ok(G.state.party.every(c => c.hp === M.calcStats(c).hp) && G.state.flags.healedOnce, 'healed at Healing Center');
    // --- 8. trainer battle (rival triggers on approach)
    tp(2, 22, 0); await walkUntil('w', () => G.inBattle || !idle(), 120000);
    await waitFor(() => G.inBattle, 60000, 'rival battle');
    ok(true, 'rival trainer approached and started a battle');
    ok($('#battle-actions [data-a=run]')?.disabled !== false, 'run disabled in trainer battle');
    await fightUntil(() => false, false);
    await waitFor(() => !G.inBattle && idle(), 300000, 'rival end');
    if (!G.state.trainers.juniper) { log.push('INFO lost to rival; healing and retrying'); for (const c of G.state.party) c.hp = M.calcStats(c).hp; G.state.party[0].xp = 0; tp(2, 22, 0); await walkUntil('w', () => G.inBattle || !idle(), 120000); await waitFor(() => G.inBattle, 60000, 'rival2'); await fightUntil(() => false, false); await waitFor(() => !G.inBattle && idle(), 120000, 'rival2 end'); }
    ok(!!G.state.trainers.juniper, 'defeated rival Juniper (money ₽' + G.state.money + ')');
    // --- 9. reach an evolution requirement: feed Sprout Snacks to the lead (Frae evolves at Lv10)
    const lead = G.state.party[0]; const before = lead.key;
    G.state.bag.snack = 10;
    while (lead.level < 9) { G.applyItem('snack', lead); await G.afterLevelItem(lead); await waitFor(idle, 5000, 'lvl'); }
    G.applyItem('snack', lead); const p = G.afterLevelItem(lead);
    await waitFor(() => vis('#dialog') && $('#dialog .choices').children.length, 10000, 'evolve prompt');
    $('#dialog .choices button').click(); // Evolve!
    await p; await waitFor(idle, 30000, 'evolve end');
    ok(lead.key !== before && lead.nickname === 'Sprig', `evolved ${before} -> ${lead.key}, nickname kept, Lv ${lead.level}, moves ${lead.moves.join('/')}`);
    // --- 10. save, reload, continue
    tp(-30, -5, 1); G.save(); await sleep(300);
    const snap = JSON.stringify({ party: G.state.party.map(c => [c.key, c.level, c.nickname]), x: G.player.position.x.toFixed(1), z: G.player.position.z.toFixed(1) });
    sessionStorage.setItem('dq_snap', snap);
    ok(true, 'saved: ' + snap);
  } catch (e) { log.push('ERROR ' + e.message + ' ' + (e.stack || '').split('\n')[1]); }
  auto = false;
  return log.join('\n');
};
window.runContinue = async function () {
  const G = window.__dq; const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = s => document.querySelector(s);
  while (!$('#title') || $('#title').classList.contains('hidden')) await sleep(100);
  $('#t-continue').click(); await sleep(1500);
  const now = JSON.stringify({ party: G.state.party.map(c => [c.key, c.level, c.nickname]), x: G.player.position.x.toFixed(1), z: G.player.position.z.toFixed(1) });
  const was = sessionStorage.getItem('dq_snap');
  return (now === was ? 'PASS ' : 'FAIL ') + 'restored after reload: ' + now + (now === was ? '' : ' expected ' + was) + ' quests chip: ' + $('#hud-quest').textContent.slice(0, 60);
};
