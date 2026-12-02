// NPCs, trainers, signs, treasure, hidden items and quests for the first region.
// Positions are world coordinates (x east, z south). "face" is the direction an NPC looks (radians, 0 = north).

export const STARTERS = ['frae', 'ellie', 'pyon'];
export const RIVAL_PICK = { frae: 'pyon', ellie: 'pyon', pyon: 'frae' };

export const NPCS = [
  { id: 'mom', look: 'mom', x: -15.5, z: 74.5, face: Math.PI, area: 'home',
    talk: s => s.flags.gotStarter
      ? ['Welcome home, sweetie! Let me fix your team a snack…', '@heal', 'All rested! Your Doopies look so happy.']
      : ['Good morning! Professor Maple was looking for you.', 'The lab is the big building north-east of the plaza.'] },
  { id: 'prof', look: 'prof', x: 14, z: 59.3, face: Math.PI, area: 'lab', talk: s => s.flags.gotStarter
      ? ['How is your partner doing? Remember: weaken a wild Doopie before throwing a capsule.', 'Doopies grow and evolve as they gain levels. You can always postpone an evolution.']
      : ['@starter'] },
  { id: 'nurse', look: 'nurse', x: -13, z: 59.3, face: Math.PI, area: 'heal',
    talk: () => ['Welcome to the Healing Center! Let me take care of your Doopies.', '@heal', 'Your team is fully healed. Come back anytime!'] },
  { id: 'clerk', look: 'clerk', x: 14, z: 74.2, face: Math.PI, area: 'shop', talk: () => ['Welcome to the Petal Shop!', '@shop'] },
  { id: 'chef', look: 'chef', x: 8, z: 86.8, face: Math.PI,
    talk: () => ['Fresh snacks for your Doopies! Every Doopie has its own tastes.', 'Each one loves the flavor that matches its affinity, has one favorite food, and one flavor it can\'t stand.', '@food'] },
  { id: 'gatekid', look: 'villager', x: 3, z: 51, face: Math.PI, talk: s => s.flags.gotStarter
      ? ['Tall grass hides wild Doopies. Walking through it might start an encounter!', 'You can also bump into the Doopies you see wandering around.']
      : ['Wait! It\'s not safe to go into the tall grass without a Doopie of your own.', 'Professor Maple\'s lab is just over there.'] },
  { id: 'gardener', look: 'villager2', x: -21, z: 84, face: 0,
    talk: () => ['Each Doopie has an affinity. Bloom beats Splash, Splash beats Spark…', '…Spark beats Breeze, Breeze beats Pebble, and Pebble beats Bloom. It goes round and round!'] },
  { id: 'fisher', look: 'villager', x: 8, z: 92, face: Math.PI,
    talk: () => ['The river east of town flows all the way from Lake Lumi.', 'Cross the Sunbridge on the way east and you\'ll find all sorts of watery Doopies.'] },
  // ---- Starfall Plateau ----
  { id: 'medic', look: 'nurse', x: -17, z: -148, face: Math.PI, area: 'station',
    talk: () => ['Brr! Welcome to Starfall Research Station. Let me warm up your team.', '@heal', 'All patched up. Mind the frost out there!'] },
  { id: 'lumen', look: 'prof', x: -10.5, z: -152, face: Math.PI, area: 'station',
    talk: s => s.trainers.nova ? ['You beat Commander Nova! The plateau\'s Doopies seem calmer already.', 'That\'s all of the plateau mapped for now. More of Pastelle is still being charted.']
      : ['I\'m Dr. Lumen. We study the meteor that crashed here years ago.', 'Its crystals made the local Doopies tough. Pebble and Splash types thrive in this cold.', 'Commander Nova runs the launch site to the south-east. Beat the plateau trainers first!'] },
  { id: 'quarter', look: 'hiker', x: 18, z: -150.5, face: Math.PI,
    talk: () => ['Quartermaster Bram here. Supplies are pricey up here, but they\'re fresh!', '@shop', 'Need snacks too? I stock a few.', '@food'] },
  { id: 'zib', model: 'sk_alien', x: -33, z: -190.5, face: Math.PI,
    talk: () => ['Zib zib! Ship go boom. Zib stay. Doopies very cute.', 'Zib see shiny crystal Doopies in crater. They like hearty food, zib.'] },
  { id: 'skater', look: 'villager2', x: 46, z: -158, face: Math.PI, anim: 'Cheering',
    talk: () => ['Wheee! The Frostglass Pond is frozen solid all year.', 'Splash Doopies love sliding on it.'] },
  { id: 'guard', look: 'guard', x: 2.2, z: -74, face: Math.PI, talk: s => (s.trainers.juniper && s.trainers.basil)
      ? ['The Warden is waiting deep inside Glimmer Hollow. Good luck, challenger!']
      : ['Glimmer Hollow is home to the regional challenge.', 'Prove yourself first: beat your rival on Route 1 and Hiker Basil on this trail.'] },
];

// Trainers fight on approach (radius) or when spoken to.
export const TRAINERS = {
  juniper: { name: 'Rival Juniper', look: 'rival', x: 2, z: 13, face: Math.PI, radius: 0, money: 300, habitat: 'meadow',
    team: s => [[s.rivalStarter, 5], ['qb', 3]],
    before: ['Hey! I picked my partner too. Let\'s see whose Doopie is cuter… I mean stronger!'],
    after: ['Wow, you\'re good. I\'m heading up Lilac Ridge to train. See you around!'] },
  fern: { name: 'Scout Fern', model: 'archer', x: -42, z: -7, face: -Math.PI / 2, radius: 4.5, money: 280, habitat: 'forest',
    team: () => [['kirk', 6], ['chia', 7]],
    before: ['Shh! You\'ll scare the forest Doopies. Battle me quietly!'], after: ['The forest has hidden sparkles. Keep your eyes open.'] },
  coral: { name: 'Angler Coral', look: 'angler', x: 56, z: -3.5, face: 0, radius: 4.5, money: 320, habitat: 'lake',
    team: () => [['cory', 7], ['beak', 8]],
    before: ['Nothing\'s biting today… except maybe you! Let\'s battle!'], after: ['Splash Doopies love Lake Lumi. Bloom ones give them trouble, though.'] },
  basil: { name: 'Hiker Basil', look: 'hiker', x: 5, z: -50, face: Math.PI, radius: 4.5, money: 360, habitat: 'rocky',
    team: () => [['gio', 8], ['keith', 9]],
    before: ['Huff… this ridge is a workout! A battle will warm me up.'], after: ['Pebble Doopies are tough. Breeze moves wear them down.'] },
  pell: { name: 'Researcher Pell', look: 'prof', x: -6, z: -177, face: Math.PI, radius: 4.5, money: 480, habitat: 'snow',
    team: () => [['warren', 14], ['yooni', 15]], before: ['My sensors say you\'re strong. Let\'s collect some data!'], after: ['Fascinating readings. Commander Nova will want to meet you.'] },
  tundra: { name: 'Ranger Tundra', look: 'hiker', x: -25, z: -186, face: Math.PI / 2, radius: 4.5, money: 520, habitat: 'crater',
    team: () => [['tev', 15], ['hanky', 16]], before: ['The crater is my patrol. Show me you can handle it!'], after: ['Crater Doopies hit hard. Keep healing up at the station.'] },
  vega: { name: 'Pilot Vega', look: 'angler', x: 23, z: -199, face: Math.PI, radius: 4.5, money: 560, habitat: 'launch',
    team: () => [['wheelie', 16], ['nibb', 17]], before: ['Pre-flight check: one battle with you!'], after: ['Cleared for the launch pad. The Commander is waiting.'] },
  nova: { name: 'Commander Nova', look: 'guard', x: 38, z: -224, face: Math.PI, radius: 0, money: 2500, habitat: 'launch', challenge: true,
    team: () => [['donny', 17], ['ong', 18], ['beth', 19]],
    before: ['So you made it through Glimmer Hollow. I\'m Commander Nova.', 'This is the Starfall Challenge. Launch sequence: begin!'],
    after: ['Mission accomplished, explorer. You earned this.', 'The Comet Badge is yours.'] },
  sable: { name: 'Warden Sable', model: 'keeper', x: 0, z: -101, face: Math.PI, radius: 0, money: 1500, habitat: 'cave', challenge: true,
    team: () => [['liddle', 10], ['sally', 11], ['krystal', 12]],
    before: ['Welcome to Glimmer Hollow, challenger.', 'I am Warden Sable. Show me the bond you share with your Doopies!'],
    after: ['Your Doopies shine brighter than any crystal here.', 'Take the Glimmer Badge. You have cleared the first regional challenge!', 'Listen… the old blast door behind me has opened. The tunnel leads to Starfall Plateau.'] },
};

export const SIGNS = [
  { x: 4.2, z: 52.5, text: ['↑ Route 1 · Petalpath Meadow', '↓ Cloverdew Town'] },
  { x: 5.5, z: 10.5, text: ['← Mistlewood Forest', '↑ Lilac Ridge Trail · Glimmer Hollow', '→ Lake Lumi · Sunbridge'] },
  { x: 18.5, z: 64.8, text: ['Maple Research Lab', 'Doopie studies and starter adoption.'] },
  { x: -8.6, z: 65, text: ['Healing Center', 'Free healing and Doopie Storage.'] },
  { x: 18.6, z: 79.6, text: ['Petal Shop', 'Catcher pods, tonics and more.'] },
  { x: -9.5, z: 80, text: ['Your Home'] },
  { x: 3.6, z: -14, text: ['Lilac Ridge Trail', 'The canyon climbs to the ridge. Glimmer Hollow lies at the top.'] },
  { x: 22, z: 11.5, text: ['Sunbridge', '→ Lake Lumi'] },
  { x: -5, z: 32, text: ['Tip: The Affinity Wheel', 'Bloom › Splash › Spark › Breeze › Pebble › Bloom', 'Each affinity is strong against the next one.'] },
  { x: 5, z: 89.5, text: ['Cloverdew Beach', 'Please keep the sand pastel.'] },
  { x: 9.5, z: -133, text: ['Starfall Plateau', '↓ Starfall Outpost'] },
  { x: 10, z: -168, text: ['← Meteor Crater', '↘ Skyward Launch Site', '→ Frostglass Pond'] },
  { x: -9.2, z: -144, text: ['Starfall Research Station', 'Healing and Doopie Storage inside.'] },
];

export const CHESTS = [
  { id: 'c_forest', x: -63.5, z: -45, item: 'capsule_plus', qty: 2 },
  { id: 'c_grove', x: -64, z: 22.5, item: 'tonic_super', qty: 2 },
  { id: 'c_ridge', x: -20, z: -66, item: 'perk_puff', qty: 1 },
  { id: 'c_beach', x: 17, z: 93, item: 'capsule', qty: 3 },
  { id: 'c_lake', x: 66, z: 6, item: 'mint', qty: 2 },
  { id: 'c_frost', x: -58, z: -150, item: 'capsule_plus', qty: 3 },
  { id: 'c_crater', x: -45, z: -203, item: 'snack', qty: 2 },
  { id: 'c_launch', x: 58, z: -236, item: 'perk_puff', qty: 2 },
];

// Hidden sparkles. "forest" ones count toward the Mistlewood Secrets quest.
export const HIDDEN = [
  { id: 'h_f1', x: -52.5, z: -31, item: 'snack', qty: 1, forest: true },
  { id: 'h_f2', x: -47, z: 9.5, item: 'capsule', qty: 2, forest: true },
  { id: 'h_f3', x: -36, z: -33, item: 'snack', qty: 1, forest: true },
  { id: 'h_crater', x: -17, z: 24, item: 'tonic_super', qty: 1 },
  { id: 'h_ridge', x: 18, z: -58, item: 'capsule_plus', qty: 1 },
];

export const QUESTS = [
  { id: 'starter', title: 'A Doopie of Your Own', desc: 'Visit Professor Maple\'s lab, north-east of the plaza, and choose a partner.',
    done: s => s.flags.gotStarter, target: [14, 62] },
  { id: 'catch', title: 'First Friend', desc: 'Catch a wild Doopie on Route 1. Weaken it first for better odds.',
    show: s => s.flags.gotStarter, done: s => s.stats.caught > 0, target: [4, 30] },
  { id: 'rival', title: 'Rival on the Route', desc: 'Juniper is waiting at the north end of Route 1.',
    show: s => s.flags.gotStarter, done: s => !!s.trainers.juniper, target: [2, 13] },
  { id: 'heal', title: 'Feeling Better', desc: 'Rest your team at the Healing Center in Cloverdew.',
    show: s => !!s.trainers.juniper || s.stats.battles >= 2, done: s => s.flags.healedOnce, target: [-13, 62] },
  { id: 'trainers', title: 'Trainer Trail', desc: 'Battle Scout Fern (Mistlewood), Angler Coral (Lake Lumi) and Hiker Basil (Lilac Ridge).',
    show: s => !!s.trainers.juniper,
    progress: s => ['fern', 'coral', 'basil'].filter(t => s.trainers[t]).length + '/3',
    done: s => ['fern', 'coral', 'basil'].every(t => s.trainers[t]),
    target: s => !s.trainers.fern ? [-42, -7] : !s.trainers.coral ? [56, -3] : [5, -50] },
  { id: 'evolve', title: 'Something New', desc: 'Raise a Doopie to its evolution level and let it evolve.',
    show: s => s.flags.gotStarter, done: s => s.flags.evolvedOnce },
  { id: 'challenge', title: 'The Glimmer Hollow Challenge', desc: 'Defeat Warden Sable deep inside Glimmer Hollow, at the top of Lilac Ridge.',
    show: s => !!s.trainers.juniper, done: s => !!s.trainers.sable, target: [0, -97] },
  { id: 'plateau', title: 'Beyond the Hollow', desc: 'The blast door behind Warden Sable has opened. Follow the tunnel north to Starfall Plateau.',
    show: s => !!s.trainers.sable, done: s => !!s.flags.visitedPlateau, target: [6, -118] },
  { id: 'plateau_trainers', title: 'Frostbite Trail', desc: 'Battle Researcher Pell, Ranger Tundra (Meteor Crater) and Pilot Vega.',
    show: s => !!s.flags.visitedPlateau, progress: s => ['pell', 'tundra', 'vega'].filter(t => s.trainers[t]).length + '/3',
    done: s => ['pell', 'tundra', 'vega'].every(t => s.trainers[t]),
    target: s => !s.trainers.pell ? [-6, -177] : !s.trainers.tundra ? [-25, -186] : [23, -199] },
  { id: 'nova', title: 'The Starfall Challenge', desc: 'Defeat Commander Nova on the launch pad at the Skyward Launch Site.',
    show: s => !!s.flags.visitedPlateau, done: s => !!s.trainers.nova, target: [38, -224] },
  { id: 'dex', title: 'Fill the Doopie Dex', desc: 'Catch every Doopie species. Open the Dex with the ◉ button (or X).',
    show: s => s.flags.gotStarter, progress: s => Object.values(s.dex).filter(d => Object.keys(d.caught).length).length + '/39',
    done: s => Object.values(s.dex).filter(d => Object.keys(d.caught).length).length >= 39 },
  { id: 'forest', title: 'Mistlewood Secrets (optional)', desc: 'Find the three hidden sparkles in Mistlewood Forest.',
    show: s => s.flags.gotStarter, progress: s => HIDDEN.filter(h => h.forest && s.picked[h.id]).length + '/3',
    done: s => HIDDEN.filter(h => h.forest).every(h => s.picked[h.id]) },
];
