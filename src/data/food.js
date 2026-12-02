// Food: every food has a base effect, and every Doopie species reacts to each food differently.
//
// Taste rules (deterministic, data-driven):
//  - Each affinity has a LOVED FLAVOR: Bloom→fresh, Splash→seafood, Spark→sweet, Breeze→fluffy, Pebble→hearty.
//  - Each species has one FAVORITE FOOD and one DISLIKED FLAVOR, picked from its seed.
//  - Favorite food: "Loves it!" — effect ×2 plus a bonus (XP, or a stat boost for healing foods).
//  - Loved flavor: "Likes it" — effect ×1.5.
//  - Disliked flavor: "Not a fan…" — effect ×0.5 and no stat boost.
//  - Anything else: "Okay" — normal effect.
import { SPECIES, SPECIES_BY_ID } from './species.js';

export const FLAVORS = {
  fresh: { name: 'Fresh', icon: '🥕' }, sweet: { name: 'Sweet', icon: '🍬' }, sour: { name: 'Sour', icon: '🍋' },
  fluffy: { name: 'Fluffy', icon: '🥐' }, seafood: { name: 'Seafood', icon: '🐟' }, hearty: { name: 'Hearty', icon: '🍲' },
};
export const AFFINITY_FLAVOR = { bloom: 'fresh', splash: 'seafood', spark: 'sweet', breeze: 'fluffy', pebble: 'hearty' };

// effect: heal (HP), cure (status), xp, boost {stat, amount} (permanent, capped), full (full heal)
export const FOODS = {
  f_apple:      { model: 'apple', name: 'Apple', flavor: 'fresh', price: 60, heal: 20 },
  f_carrot:     { model: 'carrot', name: 'Carrot', flavor: 'fresh', price: 120, boost: ['def', 1] },
  f_broccoli:   { model: 'broccoli', name: 'Broccoli', flavor: 'fresh', price: 120, boost: ['hp', 2] },
  f_corn:       { model: 'corn', name: 'Corn Cob', flavor: 'fresh', price: 150, xp: 40 },
  f_watermelon: { model: 'watermelon', name: 'Watermelon', flavor: 'fresh', price: 220, heal: 50 },
  f_strawberry: { model: 'strawberry', name: 'Strawberry', flavor: 'sweet', price: 90, heal: 15, cure: true },
  f_cherries:   { model: 'cherries', name: 'Cherries', flavor: 'sweet', price: 120, boost: ['spd', 1] },
  f_cookie:     { model: 'cookie-chocolate', name: 'Choco Cookie', flavor: 'sweet', price: 160, xp: 60 },
  f_cupcake:    { model: 'cupcake', name: 'Cupcake', flavor: 'sweet', price: 240, xp: 90 },
  f_donut:      { model: 'donut-sprinkles', name: 'Sprinkle Donut', flavor: 'sweet', price: 140, boost: ['atk', 1] },
  f_icecream:   { model: 'ice-cream', name: 'Ice Cream', flavor: 'sweet', price: 180, heal: 40 },
  f_lemon:      { model: 'lemon', name: 'Lemon', flavor: 'sour', price: 110, boost: ['spd', 1] },
  f_grapes:     { model: 'grapes', name: 'Grapes', flavor: 'sour', price: 100, heal: 10, cure: true },
  f_pancakes:   { model: 'pancakes', name: 'Pancakes', flavor: 'fluffy', price: 140, boost: ['def', 1] },
  f_croissant:  { model: 'croissant', name: 'Croissant', flavor: 'fluffy', price: 150, xp: 50 },
  f_bread:      { model: 'loaf', name: 'Bread Loaf', flavor: 'fluffy', price: 80, heal: 25 },
  f_muffin:     { model: 'muffin', name: 'Muffin', flavor: 'fluffy', price: 130, boost: ['hp', 2] },
  f_fish:       { model: 'fish', name: 'Fresh Fish', flavor: 'seafood', price: 140, heal: 35 },
  f_sushi:      { model: 'sushi-salmon', name: 'Salmon Sushi', flavor: 'seafood', price: 160, boost: ['atk', 1] },
  f_maki:       { model: 'maki-vegetable', name: 'Veggie Maki', flavor: 'seafood', price: 150, xp: 50 },
  f_mushroom:   { model: 'mushroom', name: 'Mushroom', flavor: 'hearty', price: 110, boost: ['def', 1] },
  f_riceball:   { model: 'rice-ball', name: 'Rice Ball', flavor: 'hearty', price: 120, boost: ['hp', 2] },
  f_soup:       { model: 'bowl-soup', name: 'Veggie Soup', flavor: 'hearty', price: 200, heal: 45, cure: true },
  f_pie:        { model: 'pie', name: 'Berry Pie', flavor: 'hearty', price: 230, xp: 80 },
  f_pizza:      { model: 'pizza', name: 'Pizza', flavor: 'hearty', price: 400, full: true },
};
for (const [id, f] of Object.entries(FOODS)) {
  f.id = id; f.kind = 'food';
  f.desc = describe(f);
}
function describe(f) {
  const parts = [];
  if (f.full) parts.push('fully restores HP');
  if (f.heal) parts.push(`restores ${f.heal} HP`);
  if (f.cure) parts.push('cures status');
  if (f.xp) parts.push(`gives ${f.xp} XP`);
  if (f.boost) parts.push(`raises ${{ hp: 'max HP', atk: 'Attack', def: 'Defense', spd: 'Speed' }[f.boost[0]]} permanently`);
  return `${FLAVORS[f.flavor].name} food: ${parts.join(', ')}. Each Doopie reacts differently.`;
}
export const FOOD_IDS = Object.keys(FOODS);
export const BOOST_CAP = 12;

export function tasteProfile(speciesId) {
  const sp = SPECIES_BY_ID[speciesId];
  const loved = AFFINITY_FLAVOR[sp.affinity];
  const flavors = Object.keys(FLAVORS).filter(f => f !== loved);
  const disliked = flavors[(sp.seed * 7 + sp.dex) % flavors.length];
  const candidates = FOOD_IDS.filter(id => FOODS[id].flavor !== disliked);
  const favorite = candidates[(sp.seed * 13 + sp.dex * 5) % candidates.length];
  return { loved, disliked, favorite };
}
export const REACTIONS = {
  love:    { label: 'Loves it!', icon: '💖', mult: 2.0 },
  like:    { label: 'Likes it', icon: '😊', mult: 1.5 },
  neutral: { label: 'Okay', icon: '🙂', mult: 1.0 },
  dislike: { label: 'Not a fan…', icon: '😖', mult: 0.5 },
};
export function reaction(speciesId, foodId) {
  const t = tasteProfile(speciesId), f = FOODS[foodId];
  if (foodId === t.favorite) return 'love';
  if (f.flavor === t.disliked) return 'dislike';
  if (f.flavor === t.loved) return 'like';
  return 'neutral';
}

// Where foods turn up in the wild, by habitat (used for forage spots and battle drops).
export const HABITAT_FOODS = {
  meadow: ['f_apple', 'f_strawberry', 'f_carrot', 'f_corn', 'f_cherries'],
  forest: ['f_mushroom', 'f_grapes', 'f_muffin', 'f_apple', 'f_broccoli'],
  lake: ['f_fish', 'f_sushi', 'f_maki', 'f_lemon', 'f_watermelon'],
  rocky: ['f_riceball', 'f_soup', 'f_pie', 'f_bread'],
  cave: ['f_mushroom', 'f_riceball', 'f_pie'],
  snow: ['f_soup', 'f_icecream', 'f_cupcake', 'f_fish'],
  crater: ['f_pie', 'f_riceball', 'f_mushroom', 'f_soup'],
  launch: ['f_cupcake', 'f_donut', 'f_pizza'],
};
export const FOOD_STALL = ['f_apple', 'f_strawberry', 'f_bread', 'f_carrot', 'f_cherries', 'f_donut', 'f_cookie', 'f_pancakes', 'f_fish', 'f_mushroom', 'f_lemon', 'f_icecream', 'f_cupcake', 'f_soup', 'f_pizza'];

// Forage spots: 3D food lying in the world (picked up once).
export const FORAGE = [
  { id: 'fo1', x: -10, z: 44, food: 'f_apple' }, { id: 'fo2', x: 13, z: 34, food: 'f_strawberry' }, { id: 'fo3', x: -14, z: 17, food: 'f_corn' },
  { id: 'fo4', x: -46, z: -22, food: 'f_mushroom' }, { id: 'fo5', x: -58, z: 4, food: 'f_grapes' }, { id: 'fo6', x: -30, z: 14, food: 'f_muffin' },
  { id: 'fo7', x: 48, z: 12, food: 'f_watermelon' }, { id: 'fo8', x: 62, z: 1.5, food: 'f_fish' }, { id: 'fo9', x: 38, z: 20, food: 'f_lemon' },
  { id: 'fo10', x: -8, z: -58, food: 'f_riceball' }, { id: 'fo11', x: 16, z: -66, food: 'f_pie' }, { id: 'fo12', x: 3, z: -94, food: 'f_soup' },
  { id: 'fo13', x: 20, z: 88, food: 'f_icecream' }, { id: 'fo14', x: -26, z: 80, food: 'f_carrot' },
];
