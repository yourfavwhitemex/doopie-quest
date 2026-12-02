// Core rules data: affinities, moves, items, learnsets, stat math and creature factory.
import { SPECIES, SPECIES_BY_ID, STAGE_BY_KEY } from './species.js';
import { FOODS } from './food.js';

// ---- Affinity wheel: each affinity is strong against the next one clockwise. ----
export const AFFINITIES = {
  bloom:  { name: 'Bloom',  color: '#7fdca0', icon: '✿', beats: 'splash', desc: 'Leafy growers. Soak up Splash.' },
  splash: { name: 'Splash', color: '#7fd4ee', icon: '◍', beats: 'spark',  desc: 'Bubbly swimmers. Fizzle out Spark.' },
  spark:  { name: 'Spark',  color: '#ffd86b', icon: '✦', beats: 'breeze', desc: 'Zippy glowers. Zap Breeze flyers.' },
  breeze: { name: 'Breeze', color: '#f6a6d0', icon: '❋', beats: 'pebble', desc: 'Airy floaters. Wear down Pebble.' },
  pebble: { name: 'Pebble', color: '#b8a6ec', icon: '◆', beats: 'bloom',  desc: 'Sturdy stones. Squash Bloom.' },
  plain:  { name: 'Plain',  color: '#e9e2f2', icon: '●', beats: null,     desc: 'Neutral moves.' },
};
export const AFF_ORDER = ['bloom', 'splash', 'spark', 'breeze', 'pebble'];
export function effectiveness(moveAff, targetAff) {
  if (moveAff === 'plain') return 1;
  if (AFFINITIES[moveAff].beats === targetAff) return 1.5;
  if (AFFINITIES[targetAff]?.beats === moveAff) return 0.67;
  return 1;
}

// ---- Status conditions ----
export const STATUS = {
  drowsy:  { name: 'Drowsy',   short: 'ZZZ', color: '#9fb4ff', capture: 2.0, desc: 'Cannot act until it wakes (1–3 turns).' },
  prickled:{ name: 'Prickled', short: 'PRK', color: '#ff9fc8', capture: 1.5, desc: 'Loses 1/10 of max HP each turn.' },
  dizzy:   { name: 'Dizzy',    short: 'DZY', color: '#ffd36b', capture: 1.5, desc: '1 in 3 chance to stumble and lose the turn (3 turns).' },
};

// ---- Moves ----
// kind: 'hit' | 'status' | 'buff' | 'debuff' | 'heal'
export const MOVES = {
  bonk:        { name: 'Bonk',         aff: 'plain', kind: 'hit', power: 40, acc: 100 },
  hop_smash:   { name: 'Hop Smash',    aff: 'plain', kind: 'hit', power: 55, acc: 95 },
  snuggle_slam:{ name: 'Snuggle Slam', aff: 'plain', kind: 'hit', power: 80, acc: 90, recoil: 0.25 },
  puff_up:     { name: 'Puff Up',      aff: 'plain', kind: 'buff', stat: 'def', amount: 1, acc: 100 },
  pout:        { name: 'Pout',         aff: 'plain', kind: 'debuff', stat: 'atk', amount: -1, acc: 100 },
  quick_zip:   { name: 'Quick Zip',    aff: 'plain', kind: 'buff', stat: 'spd', amount: 1, acc: 100 },
  lullaby:     { name: 'Lullaby',      aff: 'plain', kind: 'status', status: 'drowsy', acc: 65 },
  // Bloom
  leaf_flick:  { name: 'Leaf Flick',   aff: 'bloom', kind: 'hit', power: 35, acc: 100 },
  petal_pop:   { name: 'Petal Pop',    aff: 'bloom', kind: 'hit', power: 50, acc: 100 },
  vine_whirl:  { name: 'Vine Whirl',   aff: 'bloom', kind: 'hit', power: 70, acc: 95 },
  blossom_burst:{name: 'Blossom Burst',aff: 'bloom', kind: 'hit', power: 90, acc: 90 },
  thorn_seeds: { name: 'Thorn Seeds',  aff: 'bloom', kind: 'status', status: 'prickled', acc: 85 },
  // Splash
  bubble:      { name: 'Bubble',       aff: 'splash', kind: 'hit', power: 35, acc: 100 },
  drizzle_dash:{ name: 'Drizzle Dash', aff: 'splash', kind: 'hit', power: 50, acc: 100 },
  wave_wobble: { name: 'Wave Wobble',  aff: 'splash', kind: 'hit', power: 70, acc: 95 },
  tidal_tumble:{ name: 'Tidal Tumble', aff: 'splash', kind: 'hit', power: 90, acc: 90 },
  soothing_mist:{name: 'Soothing Mist',aff: 'splash', kind: 'heal', amount: 0.35, acc: 100 },
  // Spark
  static_pat:  { name: 'Static Pat',   aff: 'spark', kind: 'hit', power: 35, acc: 100 },
  zap_hop:     { name: 'Zap Hop',      aff: 'spark', kind: 'hit', power: 50, acc: 100 },
  glow_beam:   { name: 'Glow Beam',    aff: 'spark', kind: 'hit', power: 70, acc: 95 },
  starburst:   { name: 'Starburst',    aff: 'spark', kind: 'hit', power: 90, acc: 90 },
  fizz_shock:  { name: 'Fizz Shock',   aff: 'spark', kind: 'status', status: 'dizzy', acc: 80 },
  // Breeze
  gust_pat:    { name: 'Gust Pat',     aff: 'breeze', kind: 'hit', power: 35, acc: 100 },
  feather_flurry:{name:'Feather Flurry',aff:'breeze', kind: 'hit', power: 50, acc: 100 },
  whirl_wind:  { name: 'Whirl Wind',   aff: 'breeze', kind: 'hit', power: 70, acc: 95 },
  sky_swoop:   { name: 'Sky Swoop',    aff: 'breeze', kind: 'hit', power: 90, acc: 90 },
  dreamy_drift:{ name: 'Dreamy Drift', aff: 'breeze', kind: 'status', status: 'drowsy', acc: 75 },
  // Pebble
  pebble_toss: { name: 'Pebble Toss',  aff: 'pebble', kind: 'hit', power: 35, acc: 100 },
  rock_roll:   { name: 'Rock Roll',    aff: 'pebble', kind: 'hit', power: 50, acc: 100 },
  boulder_bump:{ name: 'Boulder Bump', aff: 'pebble', kind: 'hit', power: 70, acc: 95 },
  crystal_crash:{name: 'Crystal Crash',aff: 'pebble', kind: 'hit', power: 90, acc: 90 },
  stone_skin:  { name: 'Stone Skin',   aff: 'pebble', kind: 'buff', stat: 'def', amount: 2, acc: 100 },
};
for (const [id, m] of Object.entries(MOVES)) m.id = id;

const AFF_MOVES = {
  bloom:  ['leaf_flick', 'petal_pop', 'vine_whirl', 'blossom_burst', 'thorn_seeds'],
  splash: ['bubble', 'drizzle_dash', 'wave_wobble', 'tidal_tumble', 'soothing_mist'],
  spark:  ['static_pat', 'zap_hop', 'glow_beam', 'starburst', 'fizz_shock'],
  breeze: ['gust_pat', 'feather_flurry', 'whirl_wind', 'sky_swoop', 'dreamy_drift'],
  pebble: ['pebble_toss', 'rock_roll', 'boulder_bump', 'crystal_crash', 'stone_skin'],
};

// Learnset: gradual move unlocks per species, derived from affinity + species seed.
export function learnset(sp) {
  const a = AFF_MOVES[sp.affinity];
  const s = sp.seed;
  const coverAff = AFF_ORDER[(AFF_ORDER.indexOf(sp.affinity) + 1 + (s % 3)) % 5];
  return [
    [1, 'bonk'], [1, a[0]],
    [4, s % 2 ? 'pout' : 'puff_up'],
    [7, a[4]],
    [9, a[1]],
    [13, 'hop_smash'],
    [16, s % 3 === 0 ? 'lullaby' : 'quick_zip'],
    [19, a[2]],
    [23, AFF_MOVES[coverAff][1]],
    [26, 'snuggle_slam'],
    [31, a[3]],
  ];
}

// ---- Items ----
export const ITEMS = {
  capsule:      { name: 'Pastel Pod', kind: 'capsule', power: 1.0, price: 200, desc: 'Loads your backpack catcher for one catch attempt.' },
  capsule_plus: { name: 'Glitter Pod', kind: 'capsule', power: 1.6, price: 600, desc: 'A sparkly catcher pod. Much better odds.' },
  tonic:        { name: 'Berry Tonic', kind: 'heal', amount: 25, price: 100, desc: 'Restores 25 HP.' },
  tonic_super:  { name: 'Honey Tonic', kind: 'heal', amount: 60, price: 300, desc: 'Restores 60 HP.' },
  mint:         { name: 'Wake Mint', kind: 'cure', price: 150, desc: 'Cures any status condition.' },
  perk_puff:    { name: 'Perk Puff', kind: 'revive', price: 500, desc: 'Revives a fainted Doopie to half HP.' },
  snack:        { name: 'Sprout Snack', kind: 'level', price: 0, desc: 'A rare treat. Raises level by 1.' },
  comet_badge:  { name: 'Comet Badge', kind: 'key', price: 0, desc: 'Proof of clearing the Starfall Challenge.' },
  glimmer_badge:{ name: 'Glimmer Badge', kind: 'key', price: 0, desc: 'Proof of clearing the Glimmer Hollow challenge.' },
};
Object.assign(ITEMS, FOODS); // foods are items too (kind 'food')
export const SHOP_STOCK = ['capsule', 'capsule_plus', 'tonic', 'tonic_super', 'mint', 'perk_puff'];

// ---- Stats ----
export function stageOf(c) { return STAGE_BY_KEY[c.key].stage; }
export function speciesOf(c) { return SPECIES_BY_ID[c.species]; }
export function calcStats(c) {
  const sp = speciesOf(c), st = stageOf(c);
  const m = st.statMult, L = c.level, B = c.boost || {};
  const f = b => Math.floor((b * m * 2 * L) / 100) + 5;
  // "boost" holds permanent bonuses from food (capped per stat).
  return {
    hp: Math.floor((sp.base.hp * m * 2 * L) / 100) + L + 10 + (B.hp || 0),
    atk: f(sp.base.atk) + (B.atk || 0), def: f(sp.base.def) + (B.def || 0), spd: f(sp.base.spd) + (B.spd || 0),
  };
}
export const xpForLevel = L => Math.floor(0.8 * L * L * L);
export function xpYield(c, trainer) {
  const st = stageOf(c);
  return Math.floor((55 + st.stage * 12) * c.level / 5 * (trainer ? 1.5 : 1));
}

let uidCounter = Date.now() % 100000;
export function makeCreature(speciesId, level, opts = {}) {
  const sp = SPECIES_BY_ID[speciesId];
  if (!sp) throw new Error('Unknown species ' + speciesId);
  // Wild/trainer Doopies above an evolution threshold appear in their matching stage.
  let stIdx = 0;
  if (opts.stageIndex != null) stIdx = opts.stageIndex;
  else while (sp.stages[stIdx].evolveLevel && level >= sp.stages[stIdx].evolveLevel + 2) stIdx++;
  const c = {
    uid: 'd' + (uidCounter++) + Math.floor(Math.random() * 1000),
    species: speciesId, key: sp.stages[stIdx].key,
    nickname: null, level, xp: xpForLevel(level),
    moves: [], hp: 0, status: null, statusTurns: 0,
    readyToEvolve: false, caughtAt: opts.caughtAt || null,
  };
  const ls = learnset(sp).filter(([l]) => l <= level).map(([, m]) => m);
  c.moves = [...new Set(ls)].slice(-4);
  c.hp = calcStats(c).hp;
  return c;
}
export function displayName(c) { return c.nickname || speciesOf(c).name; }

// Returns moves newly learnable at exactly this level.
export function movesAtLevel(c, level) {
  return learnset(speciesOf(c)).filter(([l]) => l === level).map(([, m]) => m).filter(m => !c.moves.includes(m));
}
export function nextStage(c) {
  const st = stageOf(c);
  return st.evolvesTo ? STAGE_BY_KEY[st.evolvesTo].stage : null;
}
export function canEvolve(c) {
  const st = stageOf(c);
  return !!(st.evolvesTo && c.level >= st.evolveLevel);
}
export function evolve(c) {
  const st = stageOf(c);
  if (!st.evolvesTo) return false;
  const before = calcStats(c);
  c.key = st.evolvesTo;
  const after = calcStats(c);
  c.hp = Math.min(after.hp, c.hp + (after.hp - before.hp));
  c.readyToEvolve = false;
  return { before, after };
}

export { SPECIES, SPECIES_BY_ID, STAGE_BY_KEY };
