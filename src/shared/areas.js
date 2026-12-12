// ---------------------------------------------------------------- BX: the region layer (areas of the continent, plus the Moon)
// Every Earth area sits at a seeded spot around the Heartlands (which is ASHLAR's world, left as it was).
// Areas bend ASHLAR's climate fields (continent, temperature, humidity, mountains) toward their own look, so the
// borders read as natural transitions: a coast, a pass, a river plain. Set pieces are stamped per chunk elsewhere.
// Everything here is a pure function of the seed: every client builds the same continent.
const AREA_DEFS = [
  { id: 'heartlands', name: 'The Heartlands', era: 'Frontier', radius: 700, trans: 0, angle: 0, dist: 0,
    weather: 'clear', fog: { density: 1, color: [0.7, 0.8, 0.95] }, grade: { tint: [1, 1, 1], sat: 1, contrast: 1 }, mood: 'calm' },
  { id: 'harbor', name: 'Harbor City', era: 'Modern', radius: 740, trans: 280, angle: 0.15, dist: 2050,
    weather: 'cloudy', fog: { density: 1.25, color: [0.66, 0.72, 0.8] }, grade: { tint: [0.98, 1.0, 1.04], sat: 0.94, contrast: 1.03 }, mood: 'urban' },
  { id: 'ironcoast', name: 'Iron Coast, 1944', era: '1944', radius: 740, trans: 280, angle: 1.45, dist: 2100,
    weather: 'cloudy', fog: { density: 1.6, color: [0.68, 0.7, 0.72] }, grade: { tint: [1.02, 1.0, 0.95], sat: 0.8, contrast: 1.06 }, mood: 'war' },
  { id: 'atoll', name: 'The Atoll', era: '1943', radius: 640, trans: 300, angle: 2.55, dist: 2150,
    weather: 'clear', fog: { density: 0.8, color: [0.62, 0.78, 0.92] }, grade: { tint: [1.0, 1.01, 0.99], sat: 1.08, contrast: 1.02 }, mood: 'tropic' },
  { id: 'dynasty', name: 'The Sun Dynasty', era: 'Ancient', radius: 500, trans: 280, angle: 3.75, dist: 1750,
    weather: 'clear', fog: { density: 0.7, color: [0.86, 0.76, 0.6] }, grade: { tint: [1.05, 1.0, 0.9], sat: 1.04, contrast: 1.04 }, mood: 'ancient' },
  { id: 'frostspire', name: 'Frostspire', era: 'Cold War', radius: 480, trans: 300, angle: 5.0, dist: 1700,
    weather: 'snow', fog: { density: 1.4, color: [0.78, 0.84, 0.92] }, grade: { tint: [0.97, 1.0, 1.05], sat: 0.88, contrast: 1.02 }, mood: 'cold' },
  { id: 'fareast', name: 'The Far East', era: 'Ancient and Modern', radius: 740, trans: 260, angle: 5.58, dist: 3250,
    weather: 'clear', fog: { density: 1.15, color: [0.74, 0.79, 0.85] }, grade: { tint: [1.0, 1.0, 1.02], sat: 1.04, contrast: 1.03 }, mood: 'urban' },
  { id: 'moon', name: 'Selene Base, the Moon', era: 'Future', radius: 900, trans: 0, angle: 0, dist: 0, world: 'moon',
    weather: 'none', fog: { density: 0, color: [0, 0, 0] }, grade: { tint: [1, 1, 1.02], sat: 0.9, contrast: 1.1 }, mood: 'space', gravity: 0.17 },
];
// the live table: centres follow the seed of the last world built on this thread
const AREAS = AREA_DEFS.map((d) => Object.assign({ x: 0, z: 0, dirX: 1, dirZ: 0 }, d));
const AREA = {};
for (const a of AREAS) AREA[a.id] = a;
let AREA_SEED = null;

function buildAreas(seed) {
  seed = seed >>> 0;
  if (AREA_SEED === seed) return AREAS;
  AREA_SEED = seed;
  for (const a of AREAS) {
    if (a.id === 'heartlands' || a.world) { a.x = 0; a.z = 0; continue; }
    const k = AREA_DEFS.indexOf(AREA_DEFS.find((d) => d.id === a.id));
    const ang = a.angle + (rand01(k, 1, 7, seed) - 0.5) * 0.36;
    const dist = a.dist * (0.94 + rand01(k, 2, 7, seed) * 0.12);
    a.x = Math.round(Math.cos(ang) * dist); a.z = Math.round(Math.sin(ang) * dist);
    // the local frame snaps to the nearest compass axis so streets, quays and walls stay on the voxel grid
    const cx = Math.cos(ang), sz = Math.sin(ang);
    if (Math.abs(cx) >= Math.abs(sz)) { a.dirX = Math.sign(cx); a.dirZ = 0; } else { a.dirX = 0; a.dirZ = Math.sign(sz); }
  }
  return AREAS;
}

// local frame of an area: u points away from the Heartlands (toward the coast or the far side), v across
function areaLocal(a, x, z, out) {
  const dx = x - a.x, dz = z - a.z;
  out.u = dx * a.dirX + dz * a.dirZ; out.v = -dx * a.dirZ + dz * a.dirX;
  return out;
}
function areaToWorld(a, u, v) { return [a.x + u * a.dirX - v * a.dirZ, a.z + u * a.dirZ + v * a.dirX]; }

// influence of an area at a point (0 outside, 1 in its core); the border wobbles so it never reads as a circle
function areaWeight(a, x, z, wob) {
  const d = Math.hypot(x - a.x, z - a.z);
  if (d > a.radius + a.trans + 60) return 0;
  return sstep(a.radius + a.trans, a.radius - a.trans * 0.15, d + (wob || 0));
}

// which area a point belongs to: the strongest Earth area, or the Heartlands. Usable on both threads.
const _aa = { id: 'heartlands', area: null, w: 0, edge: 1, name: '' };
function areaAt(x, z, seed) {
  if (seed !== undefined) buildAreas(seed);
  else if (AREA_SEED === null) buildAreas(4242);
  let best = AREA.heartlands, bw = 0;
  for (let i = 1; i < AREAS.length; i++) {
    const a = AREAS[i];
    if (a.world) continue;
    const w = areaWeight(a, x, z, 0);
    if (w > bw) { bw = w; best = a; }
  }
  const res = { id: best.id, area: best, w: bw, name: best.name, edge: 1 };
  if (bw <= 0.5) { res.id = 'heartlands'; res.area = AREA.heartlands; res.name = AREA.heartlands.name; res.edge = Math.abs(bw - 0.5); }
  else res.edge = Math.abs(bw - 0.5);
  return res;
}
// a safe, open spawn point for an area (world coordinates); the generator refines the height
function areaSpawn(id, seed) {
  buildAreas(seed);
  const a = AREA[id];
  if (!a || id === 'heartlands') return null;
  const s = AREA_SPAWN[id] || [0, 0];
  return areaToWorld(a, s[0], s[1]);
}
// spawn spots in area-local (u, v) coordinates, chosen beside each area's landmarks
const AREA_SPAWN = { harbor: [-150, -20], ironcoast: [-60, 40], atoll: [-120, 60], dynasty: [-30, 10], frostspire: [-330, 4], moon: [0, -30] };
// where a new arrival looks first (area-local u, v): the beach, the city core, the runway, the pyramid, the dam
// battle sites for Conquest and Team Deathmatch in the big cities (area-local u, v; y is a height above the
// city's street level when a point stands on a deck, a courtyard or a roof, otherwise the ground is searched).
// Each site is compact (bases within about 72 m of its centre) so it streams in around a player who starts at
// the centre, even on the Low preset.
// pts: [name, u, v, dy]; bases: [[u, v, dy], [u, v, dy]]
const AREA_BATTLE = {
  harbor: [
    { name: 'Central Park', c: [-410, 56], bases: [[-365, 0], [-440, 120]], pts: [['A', -418, 10], ['B', -410, 56], ['C', -440, 100]] },
    { name: 'Meridian Plaza', c: [-198, -212], bases: [[-140, -224], [-256, -224]], pts: [['A', -160, -224], ['B', -198, -214], ['C', -236, -224]] },
    { name: 'Ferry Terminal', c: [190, 8], bases: [[180, -66], [180, 78]], pts: [['A', 200, -36], ['B', 236, 4, 0], ['C', 200, 48]] },
    { name: 'Stadium', c: [-250, 575], bases: [[-322, 560], [-178, 560]], pts: [['A', -282, 575], ['B', -250, 575], ['C', -218, 575]] },
    { name: 'South Bridge', c: [96, -420], bases: [[96, -350], [96, -490]], pts: [['A', 96, -380, 9], ['B', 96, -420, 9], ['C', 96, -460, 9]] },
  ],
  ironcoast: [
    { name: 'Market Square', c: [-130, 64], bases: [[-64, 64], [-198, 64]], pts: [['A', -96, 32], ['B', -130, 65], ['C', -160, 96]] },
    { name: 'Cathedral', c: [-288, -40], bases: [[-286, -108], [-286, 28]], pts: [['A', -286, -84], ['B', -288, -40], ['C', -286, 4]] },
    { name: 'Castle Hill', c: [-560, 400], bases: [[-600, 388, 31], [-490, 412]], pts: [['A', -585, 400, 31], ['B', -566, 412, 31], ['C', -525, 412]] },
    { name: 'Station', c: [-120, -430], bases: [[-120, -370], [-120, -498]], pts: [['A', -120, -395], ['B', -105, -440], ['C', -150, -486]] },
    { name: 'Flak Tower', c: [-540, -360], bases: [[-470, -360], [-610, -360]], pts: [['A', -505, -330], ['B', -540, -420, 40], ['C', -575, -330]] },
    { name: 'Beachhead', c: [130, 30], bases: [[198, 30], [60, 30]], pts: [['A', 182, 10], ['B', 160, 30], ['C', 100, 40]] },
  ],
};
const AREA_STREET_Y = { harbor: SEA + 5, ironcoast: SEA + 22 };
const AREA_LOOK = { harbor: [-198, -280], ironcoast: [-262, -26], atoll: [-284, 40], dynasty: [-170, -65], frostspire: [-256, 0] };
