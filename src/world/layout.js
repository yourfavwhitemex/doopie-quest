// Region layout for the Pastelle region (first playable area).
// Coordinates: x = east, z = south. North is -z and always points up on screen.
// No map images were supplied, so this geography is an original layout.

export const BOUNDS = { minX: -92, maxX: 92, minZ: -252, maxZ: 104 };
export const WATER_LEVEL = -0.55;
export const TILE = 2.5; // building module size (Kenney town kit pieces scaled x2.5)

export const PATHS = [
  // Town plaza -> north exit -> meadow route -> junction
  { id: 'route1', width: 3.2, pts: [[0, 74], [0, 60], [0, 50], [2, 40], [5, 30], [3, 20], [2, 8]] },
  // Town streets to each door
  { id: 'st_home', width: 2.2, pts: [[0, 74], [-8, 76], [-14, 79]] },
  { id: 'st_shop', width: 2.2, pts: [[0, 74], [8, 76], [14, 79]] },
  { id: 'st_heal', width: 2.2, pts: [[0, 66], [-7, 65], [-13, 63.6]] },
  { id: 'st_lab',  width: 2.2, pts: [[0, 66], [8, 65], [15.25, 63.6]] },
  { id: 'st_beach', width: 2.2, pts: [[0, 74], [0, 86], [2, 92]] },
  // Forest
  { id: 'forest', width: 2.6, pts: [[2, 8], [-12, 5], [-26, 1], [-40, -5], [-50, -16], [-50, -30], [-60, -38], [-66, -44]] },
  { id: 'forest_b', width: 2.2, pts: [[-40, -5], [-45, 8], [-56, 16], [-64, 20]] },
  // Lake
  { id: 'lake', width: 2.8, pts: [[2, 8], [14, 9], [24, 8.5], [34, 8.5], [44, 7], [52, 4], [56, 2]] },
  // Lilac Ridge trail through the canyon to Glimmer Hollow
  { id: 'ridge', width: 3.0, pts: [[2, 8], [1, -4], [0, -16], [0, -30], [0, -44], [3, -54], [0, -66], [0, -80]] },
  // Starfall Plateau
  { id: 'p_main', width: 3.2, pts: [[6, -130], [7, -140], [10, -152], [6, -170], [-6, -182], [-18, -190]] },
  { id: 'p_crater', width: 2.6, pts: [[-18, -190], [-26, -196]] },
  { id: 'p_launch', width: 3.0, pts: [[6, -170], [18, -188], [28, -206], [38, -218]] },
  { id: 'p_pond', width: 2.6, pts: [[10, -152], [24, -156], [36, -160]] },
  { id: 'p_station', width: 2.6, pts: [[10, -152], [-2, -148], [-12.5, -144.6]] },
];

// River from Lake Lumi down to the sea, east of town.
export const RIVER = { width: 3.4, pts: [[47, -6], [38, 0], [30, 8.5], [31, 25], [37, 50], [43, 75], [46, 104]] };
export const LAKE = { x: 58, z: -15, rx: 15, rz: 12.5 };

// Recessed crater with a hidden item at the bottom.
export const CRATER = { x: -17, z: 24, r: 6, depth: 1.8 };

// Hills (gaussian bumps)
export const HILLS = [
  [-21, 42, 7, 2.2], [18, 44, 6, 1.6], [-27, 70, 8, 3.0], [24, 30, 6, 1.4], [-14, -8, 6, 1.6],
  [-66, 0, 9, 3.2], [-34, -30, 8, 2.4], [-70, -26, 7, 2.6], [64, 20, 7, 1.8], [72, -32, 9, 3.4],
  [26, 82, 6, 1.2], [-30, 90, 5, 1.0], [18, -10, 6, 1.6],
];

// Ridge plateau and canyon ramp
export const RIDGE = { cliffZ: -19, top: 6, halfWidth: 36, rampTopZ: -42, canyonHalf: 3.6 };
// Cave: corridor carved into the northern mountain, covered by a fading roof.
export const CAVE = { mouthZ: -78, corridorEndZ: -90, chamber: { x: 0, z: -97, r: 8.5 }, corridorHalf: 2.8, floor: 6,
  // Back tunnel from the challenge chamber north to Starfall Plateau (sealed by a blast door until the badge).
  tunnel: { x: 6, half: 2.4, z0: -103, z1: -131 }, door: { x: 6, z: -107 } };

// ---------------- Region 2: Starfall Plateau ----------------
export const PLATEAU = { z: -126, base: 6 };          // north of z=-126 the land is a snowy plateau at height ~6
export const R2 = {
  outpost: { x: 10, z: -152, r: 15 },
  station: { id: 'station', name: 'Starfall Research Station', x: -14, z: -150, w: 4, d: 3 },
  crater: { x: -42, z: -196, r: 15, depth: 4.2 },
  pond: { x: 50, z: -162, rx: 13, rz: 8 },
  launch: { x: 38, z: -222, r: 12 },
  hills: [[-70, -150, 10, 3], [70, -200, 10, 3.5], [-10, -235, 9, 2.6], [64, -140, 7, 2], [-62, -228, 9, 3]],
};

export const TOWN = { x: 0, z: 72, r: 27 };

// Buildings: w x d in tiles, door on the south face (center tile).
export const BUILDINGS = [
  { id: 'home', name: 'Your Home', x: -14, z: 76, w: 3, d: 2, wall: 'wall', door: 'wall-doorway-square', window: 'wall-window-shutters', chimney: true },
  { id: 'lab', name: 'Maple Research Lab', x: 14, z: 60.5, w: 4, d: 2, wall: 'wall', door: 'wall-doorway-square', window: 'wall-window-glass' },
  { id: 'heal', name: 'Healing Center', x: -13, z: 60.5, w: 3, d: 2, wall: 'wall-wood', door: 'wall-wood-doorway-square', window: 'wall-wood-window-round' },
  { id: 'shop', name: 'Petal Shop', x: 14, z: 76, w: 3, d: 2, wall: 'wall-wood', door: 'wall-wood-doorway-square', window: 'wall-wood-window-shutters' },
];

export const AREAS = [
  { id: 'outpost', name: 'Starfall Outpost', habitat: 'snow', test: (x, z) => z < -131 && Math.hypot(x - 2, z + 150) < 24 },
  { id: 'crater',  name: 'Meteor Crater',    habitat: 'crater', test: (x, z) => z < -131 && Math.hypot(x + 42, z + 196) < 22 },
  { id: 'launch',  name: 'Skyward Launch Site', habitat: 'crater', test: (x, z) => z < -131 && Math.hypot(x - 38, z + 220) < 18 },
  { id: 'fields',  name: 'Frostglow Fields', habitat: 'snow', test: (x, z) => z < -131 },
  { id: 'tunnel',  name: 'Starfall Tunnel',  habitat: 'cave', test: (x, z) => z < -103 && z >= -131 && Math.abs(x - 6) < 4 },
  { id: 'town',   name: 'Cloverdew Town',     habitat: 'meadow', test: (x, z) => Math.hypot(x - 0, z - 72) < 30 || z > 92 },
  { id: 'cave',   name: 'Glimmer Hollow',     habitat: 'cave',   test: (x, z) => z < -77 },
  { id: 'ridge',  name: 'Lilac Ridge Trail',  habitat: 'rocky',  test: (x, z) => z < -17 && Math.abs(x) < 38 },
  { id: 'forest', name: 'Mistlewood Forest',  habitat: 'forest', test: (x, z) => x < -20 },
  { id: 'lake',   name: 'Lake Lumi',          habitat: 'lake',   test: (x, z) => x > 22 },
  { id: 'meadow', name: 'Route 1 · Petalpath Meadow', habitat: 'meadow', test: () => true },
];
export function areaAt(x, z) { return AREAS.find(a => a.test(x, z)); }
export const inRegion2 = z => z < PLATEAU.z - 4;

// Tall encounter grass patches [x0,z0,x1,z1,zone]
export const GRASS_PATCHES = [
  [-13, 26, -4, 36, 'meadow'], [8, 20, 17, 29, 'meadow'], [-9, 12, 0, 19, 'meadow'], [9, 36, 15, 43, 'meadow'],
  [-50, -26, -40, -18, 'forest'], [-64, 10, -55, 22, 'forest'], [-34, 4, -26, 12, 'forest'],
  [44, 9, 56, 15, 'lake'], [34, 14, 42, 22, 'lake'],
  [-16, -62, -7, -52, 'rocky'], [8, -70, 16, -60, 'rocky'],
];

// Encounter tables: [speciesId, minLv, maxLv, weight]
export const ENCOUNTERS = {
  meadow: [['qb', 3, 5, 10], ['pam', 3, 5, 10], ['binky', 3, 5, 9], ['tuti', 3, 5, 8], ['peko', 3, 6, 7], ['ghiddo', 4, 6, 6], ['yuyo', 4, 6, 4], ['beth', 4, 6, 4], ['warren', 4, 6, 3]],
  forest: [['kirk', 5, 7, 9], ['chia', 5, 7, 9], ['benjamin', 5, 8, 7], ['liddle', 5, 7, 7], ['meep', 5, 7, 7], ['hanky', 5, 8, 6], ['cyto', 6, 8, 4], ['yooni', 6, 8, 4]],
  lake:   [['cory', 6, 8, 9], ['donny', 6, 8, 9], ['beak', 6, 8, 8], ['iring', 6, 8, 7], ['blub', 6, 9, 7], ['lint', 6, 9, 5], ['mcmuffin', 7, 9, 4], ['steven', 7, 9, 3]],
  rocky:  [['gio', 8, 10, 9], ['krystal', 8, 10, 8], ['keith', 8, 10, 8], ['tev', 8, 11, 7], ['louie', 8, 11, 6], ['hazel', 9, 11, 5], ['nibb', 9, 11, 4], ['sir_pawn', 9, 11, 3], ['ong', 9, 11, 3], ['wheelie', 9, 11, 3], ['sally', 9, 11, 3]],
  cave:   [['krystal', 10, 12, 8], ['louie', 10, 12, 8], ['hazel', 10, 12, 6], ['meep', 10, 12, 5]],
  snow:   [['lint', 12, 15, 9], ['iring', 12, 15, 8], ['donny', 12, 15, 7], ['cory', 12, 15, 6], ['peko', 12, 15, 7], ['yooni', 13, 16, 6], ['beth', 13, 16, 5], ['ghiddo', 13, 16, 5], ['binky', 12, 15, 5]],
  crater: [['krystal', 13, 17, 8], ['gio', 13, 17, 7], ['tev', 13, 17, 7], ['sally', 14, 17, 6], ['steven', 14, 17, 6], ['mcmuffin', 14, 17, 5], ['ong', 14, 17, 5], ['sir_pawn', 14, 18, 4], ['nibb', 14, 18, 4], ['louie', 13, 17, 5]],
};

// Roaming spawn zones [x0,z0,x1,z1,table,count]
export const ROAM_ZONES = [
  [-18, 14, 20, 46, 'meadow', 6],
  [-72, -40, -26, 22, 'forest', 7],
  [36, -2, 72, 22, 'lake', 6],
  [-24, -74, 24, -46, 'rocky', 6],
  [-66, -185, 40, -160, 'snow', 7],
  [-58, -212, -26, -180, 'crater', 5],
  [24, -232, 56, -196, 'crater', 4],
];
