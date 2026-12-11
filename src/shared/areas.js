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
  { id: 'ironcoast', name: 'Iron Coast, 1944', era: '1944', radius: 470, trans: 260, angle: 1.45, dist: 1700,
    weather: 'cloudy', fog: { density: 1.6, color: [0.68, 0.7, 0.72] }, grade: { tint: [1.02, 1.0, 0.95], sat: 0.8, contrast: 1.06 }, mood: 'war' },
  { id: 'atoll', name: 'The Atoll', era: '1943', radius: 520, trans: 300, angle: 2.55, dist: 2150,
    weather: 'clear', fog: { density: 0.8, color: [0.62, 0.78, 0.92] }, grade: { tint: [1.0, 1.01, 0.99], sat: 1.08, contrast: 1.02 }, mood: 'tropic' },
  { id: 'dynasty', name: 'The Sun Dynasty', era: 'Ancient', radius: 500, trans: 280, angle: 3.75, dist: 1750,
    weather: 'clear', fog: { density: 0.7, color: [0.86, 0.76, 0.6] }, grade: { tint: [1.05, 1.0, 0.9], sat: 1.04, contrast: 1.04 }, mood: 'ancient' },
  { id: 'frostspire', name: 'Frostspire', era: 'Cold War', radius: 480, trans: 300, angle: 5.0, dist: 1700,
    weather: 'snow', fog: { density: 1.4, color: [0.78, 0.84, 0.92] }, grade: { tint: [0.97, 1.0, 1.05], sat: 0.88, contrast: 1.02 }, mood: 'cold' },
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
const AREA_LOOK = { harbor: [-198, -280], ironcoast: [230, 0], atoll: [-284, 40], dynasty: [-170, -65], frostspire: [-256, 0] };
