// ---------------------------------------------------------------- BX: The Atoll, 1943 (terrain, plants and set pieces)
// Local frame (u away from the Heartlands, v across). A big jungle island faces the Heartlands: a long fortified
// airfield down its middle, white landing beaches on three sides, a volcano at its north-east corner with a crater
// lake and a waterfall gorge on its flank, a harbor with piers on the lagoon shore. East of it a reef ring closes a
// turquoise lagoon with palm motus, a village island and a radio islet. Warships lie off shore: an anchored
// battleship and carrier, a landing ship beached on Green Beach, a destroyer wrecked on the reef. West of the
// island a deep water lane and an anchorage are kept clear for drivable ships (atollFleetAnchors).
// Everything is a pure function of (seed, position).
const AT_H = SEA + 3;                                         // airfield level
const AT_RW = { u0: -265, u1: -235, v0: -270, v1: 150 };      // 30 by 420 m runway along v
const AT_PLATE = [-285, -180, -282, 162];                     // the levelled airfield (u0, u1, v0, v1)
const AT_MAIN = { u: -185, v: 5, hu: 160, hv: 330 };          // main island (a rounded rectangle)
const AT_VOLC = { u: -85, v: 215, r: 150, top: SEA + 82 };    // volcano: crater rim radius 22
const AT_LAG = { u: 235, v: 0, r: 215 };                      // reef ring around the lagoon
const AT_CORAL = { u: 305, v: -200, r: 58 };                  // the village island
const AT_NMOTU = { u: 262, v: 214, r: 40 };                   // the radio islet
const AT_FALLS = { u: -160, v: 262, du: -0.741, dv: 0.671, H: SEA + 24 }; // waterfall lip, gorge heading, pool level
const AT_HARB = { u0: -90, u1: -28, v0: -200, v1: -60, piers: [-170, -130, -90] };
const AT_LANE = { u0: -560, u1: -385, v0: -520, v1: 520 };    // deep water kept clear for drivable ships
// static warships: centre, axis of the keel, which way the bow points
const AT_SHIPS = [
  { kind: 'bb', u: -80, v: -470, axis: 'u', dir: 1, half: 92 },
  { kind: 'cv', u: 120, v: 455, axis: 'u', dir: -1, half: 112 },
  { kind: 'dd', u: 411, v: 123, axis: 'v', dir: 1, half: 58 },
  { kind: 'lst', u: -175, v: 0, axis: 'v', dir: 1, half: 62 }, // v is found on the beach at run time
];
// anchorage for the vehicles agent's drivable ships (area-local; heading is the bow direction)
const AT_FLEET = [
  { kind: 'battleship', u: -462, v: -170, hu: 0, hv: 1 },
  { kind: 'carrier', u: -472, v: 205, hu: 0, hv: 1 },
  { kind: 'destroyer', u: -432, v: -405, hu: 0, hv: 1 },
  { kind: 'destroyer', u: -440, v: 430, hu: 0, hv: -1 },
  { kind: 'transport', u: -422, v: -45, hu: 1, hv: 0 },
  { kind: 'landingcraft', u: -398, v: -115, hu: 1, hv: 0 },
  { kind: 'landingcraft', u: -398, v: 35, hu: 1, hv: 0 },
  { kind: 'destroyer', u: -330, v: -505, hu: 1, hv: 0 },
  { kind: 'boat', u: 140, v: -35, hu: 1, hv: 0 },
  { kind: 'boat', u: 30, v: -150, hu: 1, hv: 0 },
];
AREA_SPAWN.atoll = [-188, 12];
AREA_BATTLES.atoll = [
  { name: 'The Airfield', bases: [[-314, -40], [-160, -36]], points: [[-292, -44], [-252, -82], [-250, -6], [-208, -36], [-182, 8]] },
  { name: 'The Harbor', bases: [[-82, -216], [-86, -46]], points: [[-96, -186], [-56, -150], [-96, -112], [-52, -96], [-110, -70]] },
  { name: 'Green Beach', bases: [[-232, -300], [-168, -196]], points: [[-142, -306], [-200, -290], [-120, -250], [-186, -258], [-150, -222]] },
];
AREA_LOOK.atoll = [-170, 215];

// world anchor points for ships: [{ kind, x, z, y, yaw, dir: [x, z], depth }] (yaw 0 faces -z, as the camera)
function atollFleetAnchors(seed) {
  buildAreas(seed);
  const a = AREA.atoll;
  return AT_FLEET.map((f) => {
    const [x, z] = areaToWorld(a, f.u, f.v);
    const hx = f.hu * a.dirX - f.hv * a.dirZ, hz = f.hu * a.dirZ + f.hv * a.dirX;
    return { kind: f.kind, x, z, y: SEA, yaw: Math.atan2(-hx, -hz), dir: [hx, hz], depth: f.kind === 'boat' || f.kind === 'landingcraft' ? 4 : 12 };
  });
}
// the clear deep water lane west of the island, as four world corners
function atollSeaLane(seed) {
  buildAreas(seed);
  const a = AREA.atoll, L = AT_LANE;
  return [[L.u0, L.v0], [L.u1, L.v0], [L.u1, L.v1], [L.u0, L.v1]].map(([u, v]) => areaToWorld(a, u, v));
}

// rotate a local offset so f points along dir (0 +u, 1 +v, 2 -u, 3 -v); s is the sideways offset
function atRot(du, dv, dir) { return dir === 0 ? [du, dv] : dir === 1 ? [dv, -du] : dir === 2 ? [-du, -dv] : [-dv, du]; }
// meta for a log lying along v (world z when the area faces east or west, x otherwise)
function atLogV() { return AREA.atoll.dirX !== 0 ? 2 : 1; }
// a thin limb voxel growing straight up from the one below (see growTree's limb meta)
function atPole(id, girth) { return id | ((girth | 8 | (13 << 4)) << 8); }

Object.assign(WorldGen.prototype, {
  // ships for the vehicles: anchor points and the clear lane of an area (only the Atoll has a fleet for now)
  areaFleetAnchors(id) { return id === 'atoll' ? atollFleetAnchors(this.seed) : []; },
  areaSeaLane(id) { return id === 'atoll' ? atollSeaLane(this.seed) : null; },
  // designed Conquest battle spaces of an area in world coordinates: [{ name, center, bases: [[x, z] x2], points: [[x, z] x5] }]
  areaBattles(id) {
    const a = AREA[id], L = AREA_BATTLES[id];
    if (!a || !L) return [];
    buildAreas(this.seed);
    const W = (p) => areaToWorld(a, p[0], p[1]);
    return L.map((b) => {
      let bases = b.bases, points = b.points;
      if (b.castle) {
        // the castle: a base at the outer gate, the other at the far side of the outer ward
        const P = this.fsPlan(), ca = Math.cos(P.gAng), sa = Math.sin(P.gAng), at = (r, d) => [FS_FORT.u + Math.cos(P.gAng + d) * r, FS_FORT.v + Math.sin(P.gAng + d) * r];
        bases = [at(46, 0), at(46, Math.PI)];
        points = [at(40, 0.5), at(28, -0.6), [FS_FORT.u + ca * 10, FS_FORT.v + sa * 10], at(28, 2.4), at(42, 3.6)];
      }
      const ctr = [(bases[0][0] + bases[1][0]) / 2, (bases[0][1] + bases[1][1]) / 2];
      return { name: b.name, center: W(ctr), bases: bases.map(W), points: points.map(W) };
    });
  },
  // ------------------------------------------------------------ terrain
  // signed distance to the coast of the main island and of the small islands (negative on land)
  atLandS(u, v, x, z) {
    const M = AT_MAIN, p = 2.6;
    const au = Math.abs((u - M.u) / M.hu) + 1e-6, av = Math.abs((v - M.v) / M.hv) + 1e-6;
    const q = Math.pow(Math.pow(au, p) + Math.pow(av, p), 1 / p), qp = Math.pow(q, 1 - p);
    const gu = qp * Math.pow(au, p - 1) / M.hu, gv = qp * Math.pow(av, p - 1) / M.hv;
    let s = (q - 1) / Math.hypot(gu, gv);
    s += this.sD.n2(x / 70 + 3, z / 70 - 1) * 16 + this.sD.n2(x / 23, z / 23) * 5;
    s = Math.min(s, rectDist(u, v, AT_PLATE[0], AT_PLATE[1], AT_PLATE[2], AT_PLATE[3]));
    const c1 = Math.hypot(u - AT_CORAL.u, v - AT_CORAL.v) - AT_CORAL.r + this.sD.n2(x / 31, z / 31) * 9;
    const c2 = Math.hypot(u - AT_NMOTU.u, v - AT_NMOTU.v) - AT_NMOTU.r + this.sD.n2(x / 27 + 5, z / 27) * 8;
    return [s, Math.min(c1, c2)];
  },
  // how wide the sand is on each stretch of coast: wide landing beaches, narrow rocky shores under the volcano
  atBeachW(u, v, small) {
    if (small) return 16;
    const red = sstep(-280, -310, u) * sstep(150, 110, v) * sstep(-250, -215, v);
    const green = sstep(-240, -285, v);
    const blue = sstep(-235, -270, u) * sstep(170, 210, v);
    const east = sstep(-95, -60, u) * sstep(90, 40, v) * sstep(-300, -270, v);
    return 11 + 31 * Math.max(red, green) + 22 * blue + 16 * east;
  },
  atShape(x, z, o, u, v, w, h0) {
    const [sm, ss] = this.atLandS(u, v, x, z);
    const small = ss < sm, s = small ? ss : sm;
    const bw = this.atBeachW(u, v, small);
    let prof, beach = 0, land = 0;
    if (s > 0) {
      // the shelf: a turquoise strip off every beach, then the drop to deep blue water
      if (s < 30) prof = SEA - 0.6 - s * 0.1;
      else if (s < 75) prof = SEA - 3.6 - (s - 30) * 0.25;
      else prof = Math.max(SEA - 34, SEA - 14.85 - (s - 75) * 0.18);
    } else {
      const t = -s;
      land = 1;
      if (t < bw) { prof = SEA - 0.6 + Math.pow(t / bw, 1.25) * 3.1; beach = 1; } else {
        const k = sstep(0, 45, t - bw);
        let hills = (this.sD.fbm2(x / 120, z / 120, 3) * 0.5 + 0.5) * 10 + this.sF.n2(x / 45, z / 45) * 2;
        if (small) hills *= 0.3;
        // keep the ground under the north approach low
        hills *= 1 - sstep(140, 175, v) * sstep(60, 30, Math.abs(u + 250)) * 0.75;
        // rocky shores: where the beach is narrow the land rises fast
        const rocky = bw < 16 && !small ? sstep(0.05, 0.4, this.sD.n2(x / 40 + 9, z / 40)) : 0;
        prof = SEA + 2.5 + k * (2.5 + hills) + rocky * sstep(0, 8, t - bw) * 6;
      }
    }
    // the reef ring and the lagoon: shallow sand inside, a reef crest barely awash, passes for boats
    const lr = Math.hypot(u - AT_LAG.u, v - AT_LAG.v), rl = lr - AT_LAG.r - this.sD.n2(x / 90, z / 90) * 14;
    const ang = Math.atan2(v - AT_LAG.v, u - AT_LAG.u);
    let ring;
    if (rl < -24) ring = SEA - 4.6 + this.sD.n2(x / 41, z / 41) * 1.4 - sstep(-30, -130, rl) * 2.2;
    else if (rl < 24) {
      const pass = Math.max(Math.exp(-(((ang - 0.05) / 0.07) ** 2)), Math.exp(-(((ang + 2.0) / 0.06) ** 2)), Math.exp(-(((ang - 2.15) / 0.06) ** 2)));
      ring = SEA - 1.3 + this.sD.n2(x / 17, z / 17) * 0.7 - pass * 4.5 - sstep(10, 24, Math.abs(rl)) * 2.5;
      // motus: little palm islands along the crest, away from the passes and the main island
      const motu = sstep(0.1, 0.3, this.sF.n2(ang * 3.1 + 5, 0.5)) * sstep(22, 8, Math.abs(rl + 3)) * (1 - pass) * sstep(-40, 10, u);
      if (motu > 0) ring = lerp(ring, SEA + 1.4 + this.sD.n2(x / 13, z / 13) * 0.9, motu);
    } else ring = Math.max(SEA - 34, SEA - 4 - (rl - 24) * 0.32);
    if (ring > prof) { prof = ring; if (ring > SEA - 0.4) { land = 1; beach = ring < SEA + 2.6 ? 1 : 0; } }
    // the harbor: a dredged basin off the quay, the town plate behind it
    const hb = sstep(14, 0, rectDist(u, v, AT_HARB.u1, 80, AT_HARB.v0 - 6, AT_HARB.v1 + 6));
    if (hb > 0 && u > AT_HARB.u1 - 1) prof = lerp(prof, Math.min(prof, SEA - 8), hb);
    const hp = sstep(16, 0, rectDist(u, v, AT_HARB.u0, AT_HARB.u1, AT_HARB.v0, AT_HARB.v1)) * (u <= AT_HARB.u1 ? 1 : 0);
    if (hp > 0) { prof = lerp(prof, SEA + 2, hp); if (hp > 0.5) { land = 1; beach = 0; } }
    // the volcano: a truncated cone with gullies and a crater lake, its foot running into the lagoon
    const vr = Math.hypot(u - AT_VOLC.u, v - AT_VOLC.v);
    let crater = 0;
    if (vr < AT_VOLC.r + 70) {
      const Ht = AT_VOLC.top - SEA, va = Math.atan2(v - AT_VOLC.v, u - AT_VOLC.u);
      let H;
      if (vr < 22) { H = Ht - 15 * (1 - (vr / 22) ** 2); crater = 1; }
      else if (vr < AT_VOLC.r) H = Ht * Math.pow(1 - (vr - 22) / (AT_VOLC.r - 22), 1.9);
      else H = -(vr - AT_VOLC.r) * 0.32;
      H += this.sD.n2(va * 3.2, vr / 26) * 7 * sstep(22, 40, vr) * sstep(AT_VOLC.r, AT_VOLC.r * 0.55, vr) + this.sD.n2(x / 11, z / 11) * 1.2 * sstep(22, 30, vr);
      if (SEA + H > prof) { prof = SEA + H; if (prof > SEA + 2.6) { beach = 0; land = 1; } }
    }
    // the waterfall gorge: a pool on a terrace of the flank, the lip, then a ravine cut down to sea level
    let river = 0, wl = 0;
    {
      const F = AT_FALLS, du = u - F.u, dv = v - F.v;
      const al = du * F.du + dv * F.dv, pe = -du * F.dv + dv * F.du;
      if (al > -30 && al < 240 && Math.abs(pe) < 26) {
        const wob = this.sD.n2(al / 23, 4.4) * 2.5;
        const ape = Math.abs(pe - wob);
        if (al >= 0) {
          const bed = SEA - 2.5, wall = bed + Math.max(0, ape - 4.5) * 2.4 + Math.max(0, ape - 12) * 1.2;
          const k = sstep(240, 200, al) * sstep(26, 14, ape);
          if (wall < prof) prof = lerp(prof, wall, k);
          if (ape < 5 && k > 0.5) river = 1;
        } else {
          // the pool terrace and its rim
          const pd = Math.hypot(al + 11, pe);
          const terr = sstep(22, 12, pd);
          if (terr > 0) prof = lerp(prof, Math.max(F.H + 1, Math.min(prof, F.H + 6)), terr);
          if (pd < 9) { prof = F.H - 3 + pd * 0.15; wl = F.H; }
          if (al > -4 && ape < 3.5) { prof = F.H - 1; wl = F.H; }
        }
      }
    }
    // the airfield: one level plate
    const ap = sstep(26, 0, rectDist(u, v, AT_PLATE[0], AT_PLATE[1], AT_PLATE[2], AT_PLATE[3]));
    if (ap > 0) prof = lerp(prof, AT_H, ap);
    const h = lerp(h0, prof, w);
    o.island = land ? 1 : 0; o.beach = beach && !(ap > 0.5) ? 1 : 0; o.atT = -s; o.atBW = bw; o.atSmall = small ? 1 : 0;
    o.urban = Math.max(ap, hp); o.village = Math.max(o.village, ap > 0.3 || hp > 0.3 ? 1 : 0);
    o.river = river; o.lake = 0; o.swamp = 0; o.atVR = vr;
    if (crater && h < AT_VOLC.top - 11) wl = AT_VOLC.top - 11;
    o.wl = wl;
    return h;
  },
  atSurface(x, y, z, c, slope, talus, n1, n2) {
    const vr = c.atVR === undefined ? 1e9 : c.atVR;
    if (c.wl && y < c.wl) return vr < 30 ? [B.basalt, 0, 0] : [B.gravel, B.basalt, 2];
    if (c.river > 0.5 && y < SEA + 1) return n1 > 0.2 ? [B.gravel, B.gravel, 2] : [B.sand, B.gravel, 2];
    if (y < SEA - 1) {
      if (vr < AT_VOLC.r + 30) return n2 > 0.2 ? [B.basalt, 0, 0] : [B.gravel, B.basalt, 2];
      return n1 > 0.62 ? [B.gravel, B.sand, 2] : [B.sand, B.sand, 4];
    }
    if (c.urban > 0.5) {
      const u = c.au, v = c.av;
      if (u > AT_HARB.u0 - 2 && u < AT_HARB.u1 + 2 && v > AT_HARB.v0 - 2 && v < AT_HARB.v1 + 2) return [B.concrete, B.sand, 2];
      return [B.grass, B.dirt, 3];
    }
    if (c.beach && slope < 1.6 && y <= SEA + 3) return [B.sand, B.sand, 4];
    if (vr < 24 && y > AT_VOLC.top - 20) return n2 > 0.3 ? [B.obsidian, 0, 0] : [B.basalt, 0, 0];
    if (slope >= 1.6 || (vr < AT_VOLC.r * 0.6 && slope >= 1.1)) return n2 > 0.55 && slope < 2.2 ? [B.moss_block, B.basalt, 1] : [B.basalt, 0, 0];
    if (vr < AT_VOLC.r * 0.5 && y > SEA + 38) return n1 + n2 * 0.5 > -0.15 ? [B.scree, B.basalt, 2] : n1 < -0.4 ? [B.moss_block, B.basalt, 1] : [B.grass, B.dirt, 2];
    if (talus) return [B.scree, B.basalt, 2];
    if (c.atT !== undefined && c.atT < c.atBW + 5) return n1 + n2 * 0.4 > 0.3 ? [B.sand, B.sand, 2] : [B.grass, B.sand, 2];
    return n1 + n2 * 0.35 > 0.05 ? [B.forest_floor, B.dirt, 3] : n1 < -0.5 ? [B.moss_block, B.dirt, 3] : [B.grass, B.dirt, 3];
  },
  // ------------------------------------------------------------ plants
  atNoTree(u, v) {
    // the landing ship, the village, the radio islet, the harbor, gun pits and bunkers keep their ground
    const P = this.atPlan();
    if (Math.abs(u - P.lst.u) < 12 && v > P.lst.v - 70 && v < P.lst.v + 66) return true;
    if (Math.hypot(u - AT_CORAL.u, v - AT_CORAL.v) < 37) return true;
    if (Math.hypot(u - AT_NMOTU.u, v - AT_NMOTU.v) < 16) return true;
    for (const p of P.sites) if (Math.abs(u - p[0]) < p[2] && Math.abs(v - p[1]) < p[2]) return true;
    return false;
  },
  atTree(c, r, r2, clearing) {
    if (c.h < SEA + 0.6 || c.river > 0.3 || c.wl) return null;
    if (c.urban > 0.3) return null;
    if (this.atNoTree(c.au, c.av)) return null;
    if (c.atVR < 26) return null;
    if (c.beach) return c.atT > c.atBW * 0.35 && r < 0.16 ? 'palm' : null;
    if (c.atSmall) return r < 0.42 ? 'palm' : null;
    if (c.atT < c.atBW + 8) return r < 0.3 ? (r2 < 0.75 ? 'palm' : 'jungle') : null;
    if (c.h > SEA + 52) return null;
    if (c.h > SEA + 38) return r < 0.1 ? 'jungle' : null;
    const dense = clearing < -0.3 ? 0.1 : c.h > SEA + 28 ? 0.35 : 0.62;
    if (r >= dense) return null;
    return r2 < 0.2 ? 'palm' : r2 < 0.5 ? 'jungle' : r2 < 0.74 ? 'rain' : r2 < 0.955 ? 'bigjungle' : 'bamboo';
  },
  // ground cover under the jungle: ferns, shrubs, flowers; beach grass at the back of the sand
  decor_atoll(c, ground, r, r2, patch) {
    if (c.urban > 0.3) return r < 0.03 && ground === B.grass ? [B.tall_grass] : null;
    if (ground === B.sand) return c.beach && c.atT > c.atBW * 0.6 && r < 0.05 ? [B.tall_grass] : r < 0.004 ? [B.pebbles] : null;
    if (ground === B.forest_floor || ground === B.grass || ground === B.moss_block) {
      if (r < (patch > 0.15 ? 0.32 : 0.14)) return [B.fern];
      if (r < 0.42) return [B.tall_grass];
      if (r < 0.5) return [B.bush];
      if (r < 0.53) return [r2 < 0.45 ? B.flower_red : r2 < 0.75 ? B.flower_yellow : B.flower_white];
      if (r < 0.535) return [B.mushroom];
      return null;
    }
    if (ground === B.basalt || ground === B.scree) return r < 0.06 ? [B.fern] : r < 0.08 ? [B.pebbles] : null;
    return undefined;
  },
  // the Atoll's own tree kinds: rain trees with buttress roots and umbrella crowns, bamboo groves, vines
  atGrow(t, r, put, blob, trunk) {
    const { x, y, z } = t;
    if (t.kind === 'rain') {
      const H = 7 + Math.floor(r() * 4);
      trunk(H, B.cypress_log);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (r() < 0.75) put(x + dx, y + 1, z + dz, B.cypress_log);
      const nb = 4 + Math.floor(r() * 2);
      for (let b = 0; b < nb; b++) {
        const a = (b / nb) * 6.283 + r() * 0.8, len = 3 + Math.floor(r() * 2);
        let px = x, py = y + H - 1, pz = z;
        for (let s = 1; s <= len; s++) {
          const bx = Math.round(x + Math.cos(a) * s), bz = Math.round(z + Math.sin(a) * s), by = py + (s % 2);
          const p = (clamp(px - bx, -1, 1) + 1) + 3 * (clamp(pz - bz, -1, 1) + 1) + 9 * (py < by ? 1 : 0);
          if (!(px === bx && py === by && pz === bz)) put(bx, by, bz, B.cypress_log | ((clamp(3 - s, 0, 3) | 8 | ((p & 15) << 4) | (((p >> 4) & 1) << 2)) << 8));
          px = bx; py = by; pz = bz;
        }
        blob(px, py + 1, pz, 3.0 + r() * 0.8, 1.25, r() < 0.5 ? B.oak_leaves : B.willow_leaves, 0.18);
      }
      blob(x, y + H + 1.5, z, 3.4, 1.3, B.oak_leaves, 0.16);
      return true;
    }
    if (t.kind === 'bamboo') {
      // a clump of thin canes, each with a few leafy sprigs near the top
      const n = 5 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) {
        const cx = x + Math.round((r() - 0.5) * 5), cz = z + Math.round((r() - 0.5) * 5), H = 6 + Math.floor(r() * 6);
        for (let j = 1; j <= H; j++) put(cx, y + j, cz, atPole(B.bamboo, j < H - 2 ? 1 : 0), true);
        for (let j = H - 3; j <= H + 1; j++) if (r() < 0.6) put(cx + Math.round((r() - 0.5) * 2.4), y + j, cz + Math.round((r() - 0.5) * 2.4), j > H ? B.palm_leaves : B.willow_leaves);
      }
      return true;
    }
    return false;
  },
  // vines hanging from the crowns of the big jungle trees
  atVines(t, r, put) {
    const { x, y, z } = t;
    const n = 3 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const a = r() * 6.283, d = 3 + Math.floor(r() * 2), vx = Math.round(x + Math.cos(a) * d), vz = Math.round(z + Math.sin(a) * d);
      const top = y + 10 + Math.floor(r() * 4), len = 3 + Math.floor(r() * 6);
      for (let j = 0; j < len; j++) put(vx, top - j, vz, B.willow_leaves);
    }
  },
  // ------------------------------------------------------------ plan (positions found on the generated coast)
  atG(u, v) { const [x, z] = areaToWorld(AREA.atoll, u, v); return Math.floor(this.col(Math.round(x), Math.round(z)).h); },
  atPlan() {
    let P = this.structCache.get('atplan');
    if (P) return P;
    const a = AREA.atoll;
    const landS = (u, v) => { const [x, z] = areaToWorld(a, u, v); const r = this.atLandS(u, v, x, z); return Math.min(r[0], r[1]); };
    // walk inland from the sea along a row until the sand gives way to firm ground
    const inland = (u0, v0, du, dv, back) => {
      for (let k = 0; k < 400; k++) {
        const u = u0 + du * k, v = v0 + dv * k, s = landS(u, v);
        if (s < -(this.atBeachW(u, v, false) + back)) return [Math.round(u), Math.round(v)];
      }
      return [Math.round(u0), Math.round(v0)];
    };
    const coastV = (u, v0) => { for (let v = v0; v < v0 + 300; v++) if (landS(u, v) < 0) return v; return v0 + 100; };
    const pill = [];
    for (const v of [-185, -95, -5, 85]) pill.push([...inland(-420, v, 1, 0, 4), 2]);
    pill.push([...inland(-420, 255, 1, 0, 4), 2]);
    for (const u of [-205, -140]) pill.push([...inland(u, -420, 0, 1, 4), 3]);
    pill.push([...inland(40, 30, -1, 0, 4), 0]);
    const guns = [[...inland(-420, -262, 1, 0.3, 6), 2], [...inland(-420, 300, 1, -0.2, 8), 2], [...inland(-60, -420, 0, 1, 8), 3], [...inland(380, -230, -1, 0.15, 8), 0]];
    guns.push([62, 132, 0]); // on the volcano's lagoon headland
    const lstBow = coastV(-175, -420) + 14;
    const lst = { u: -175, v: lstBow - 50 };
    const bunkers = [[-165, -30, 2], [-128, 72, 2], [-150, -195, 3], [-98, -112, 0], [-205, 205, 2], [-118, -250, 3]];
    const aa = [[-292, -215], [-292, 42], [-205, 168], [-180, -262], [-172, 30]];
    const sites = [];
    for (const p of pill) sites.push([p[0], p[1], 7]);
    for (const p of guns) sites.push([p[0], p[1], 15]);
    for (const p of bunkers) sites.push([p[0], p[1], 8]);
    for (const p of aa) sites.push([p[0], p[1], 7]);
    P = { pill, guns, lst, bunkers, aa, sites };
    this.structCache.set('atplan', P);
    return P;
  },
  // ------------------------------------------------------------ the column writer
  atColumn(a, u, v, x, z, set, get, c) {
    if (u * u + v * v > 660 * 660) return;
    const g = Math.floor(c.h);
    if (this.atShipColumn(u, v, set, get, g)) return;
    if (u >= AT_PLATE[0] - 2 && u <= AT_PLATE[1] + 2 && v >= AT_PLATE[2] - 2 && v <= AT_PLATE[3] + 2 && this.atAirfield(u, v, set, g)) return;
    if (u > AT_HARB.u0 - 4 && u < 60 && v > AT_HARB.v0 - 8 && v < AT_HARB.v1 + 8 && this.atHarbor(u, v, set, g)) return;
    if (u > 230 && v < -120 && this.atVillage(u, v, set, get, c, g)) return;
    if (Math.abs(u - AT_NMOTU.u) < 20 && Math.abs(v - AT_NMOTU.v) < 20 && this.atRadio(u, v, set, g)) return;
    if (this.atDefenses(u, v, set, c, g)) return;
    if (u > AT_FALLS.u - 8 && u < AT_FALLS.u + 8 && v > AT_FALLS.v - 8 && v < AT_FALLS.v + 8) this.atFalls(u, v, set, c, g);
    this.atBeachObstacles(u, v, set, c, g);
  },
  // the falling water: a sheet from the pool lip down into the gorge, a plunge pool of foam-white gravel below
  atFalls(u, v, set, c, g) {
    const F = AT_FALLS, du = u - F.u, dv = v - F.v;
    const al = du * F.du + dv * F.dv, pe = -du * F.dv + dv * F.du;
    if (al >= -0.5 && al < 1.8 && Math.abs(pe) <= 2.6) for (let y = Math.max(g + 1, SEA); y <= F.H; y++) set(y, B.water);
  },
  // ------------------------------------------------------------ airfield
  atAirfield(u, v, set, g) {
    const H = AT_H, R = AT_RW;
    if (u >= R.u0 && u <= R.u1 && v >= R.v0 && v <= R.v1) {
      const cu = (R.u0 + R.u1) / 2, rw = u - R.u0;
      let id = B.concrete;
      if (Math.abs(u - cu) < 0.6 && ((v >> 2) & 1) === 0 && v > R.v0 + 14 && v < R.v1 - 14) id = B.paint;
      if ((v < R.v0 + 9 || v > R.v1 - 9) && rw % 3 === 1 && rw > 1 && rw < 29) id = B.paint;
      if ((rw === 1 || rw === 29) && v > R.v0 + 9 && v < R.v1 - 9) id = B.paint;
      // touchdown zone bars
      if (((v > R.v0 + 30 && v < R.v0 + 50) || (v < R.v1 - 30 && v > R.v1 - 50)) && (rw === 8 || rw === 9 || rw === 21 || rw === 22) && (v & 3) < 3) id = B.paint;
      set(H, id); set(H - 1, B.concrete);
      for (let y = H + 1; y <= H + 8; y++) set(y, 0);
      if ((u === R.u0 || u === R.u1) && ((v % 16) + 16) % 16 === 0) set(H + 1, B.lamp);
      return true;
    }
    // taxiway, link roads and the apron
    const taxi = u >= -224 && u <= -216 && v >= R.v0 + 10 && v <= R.v1 - 6;
    const link = (Math.abs(v - (R.v0 + 14)) <= 4 || Math.abs(v - (R.v1 - 12)) <= 4 || Math.abs(v + 60) <= 4) && u > R.u1 && u < -216;
    const apron = u > -216 && u <= -183 && v >= 22 && v <= 142;
    if (taxi || link || apron) {
      set(H, (taxi && Math.abs(u + 220) < 0.6 && (v & 3) < 2) || (apron && (u + v) % 11 === 0) ? B.paint : B.concrete); set(H - 1, B.concrete);
      for (let y = H + 1; y <= H + 12; y++) set(y, 0);
      if (apron) this.atHangar(u, v, set, H);
      return true;
    }
    // control tower: a concrete shaft with a glazed cab, a mast and a lamp
    if (Math.abs(u + 195) <= 2 && Math.abs(v - 2) <= 2) {
      const e = Math.abs(u + 195) === 2 || Math.abs(v - 2) === 2, corner = Math.abs(u + 195) === 2 && Math.abs(v - 2) === 2;
      for (let y = H; y <= H + 14; y++) {
        let id = 0;
        if (y < H + 10) id = e ? (y % 4 === 2 && !corner ? B.glass : B.concrete) : (y === H || y === H + 5 ? B.concrete : 0);
        else if (y === H + 10) id = B.concrete;
        else if (y < H + 13) id = e ? (corner ? B.concrete : B.glass) : 0;
        else id = B.concrete;
        if (!e && u === -196 && v === 1 && y > H && y < H + 10) id = B.ladder | (1 << 8);
        if (e && u === -193 && v === 2 && y > H && y <= H + 2) id = 0;
        set(y, id);
      }
      if (u === -195 && v === 2) { for (let y = H + 15; y <= H + 20; y++) set(y, B.steel_beam); set(H + 21, B.lamp); }
      return true;
    }
    // quonset huts
    for (let k = 0; k < 4; k++) {
      const du = u + 196, dv = v - (-15 - k * 16);
      if (Math.abs(du) <= 6 && Math.abs(dv) <= 4) {
        set(H, B.concrete);
        for (let y = H + 1; y <= H + 5; y++) {
          const dd = Math.hypot(dv, y - H);
          set(y, dd < 3.6 ? (Math.abs(du) === 6 ? (dv === 0 && y <= H + 2 ? 0 : B.oak_planks) : 0) : dd < 4.6 ? (Math.abs(du) === 6 ? B.oak_planks : B.corrugated) : 0);
        }
        return true;
      }
    }
    // fuel tanks
    for (const [tu, tv] of [[-198, -150], [-198, -136], [-184, -150], [-184, -136]]) {
      const d = Math.hypot(u - tu, v - tv);
      if (d < 4.4) { for (let y = H + 1; y <= H + 6; y++) set(y, d > 3.5 || y === H + 6 ? B.iron_block : 0); set(H, B.concrete); return true; }
    }
    // revetments: sandbag U shapes opening onto the taxiway
    for (const rv of [-240, -212, -184, -108]) {
      const du = u + 205, dv = v - rv;
      if (du >= -10 && du <= 9 && Math.abs(dv) <= 11) {
        if ((du === 9 && Math.abs(dv) <= 11) || (Math.abs(dv) === 11 && du > -8)) { set(H + 1, B.sandbags); set(H + 2, B.sandbags); if (du === 9) set(H + 3, B.sandbags); }
        return true;
      }
    }
    // a windsock on the west shoulder
    if (u === -276 && v === -60) { for (let y = H + 1; y <= H + 6; y++) set(y, B.steel_beam); set(H + 7, B.lamp); return true; }
    if (u === -276 && v >= -59 && v <= -57) { set(H + 6, v === -58 ? B.paint : B.container_red); return true; }
    return false;
  },
  atHangar(u, v, set, H) {
    for (const hv of [42, 77, 112]) {
      const du = u + 199, dv = v - hv;
      if (Math.abs(du) <= 12 && Math.abs(dv) <= 11) {
        for (let y = H + 1; y <= H + 11; y++) {
          const dd = Math.hypot(dv, y - H);
          if (dd < 10) set(y, du === -12 ? (Math.abs(dv) <= 7 && y <= H + 8 ? 0 : B.corrugated) : du === 12 ? B.corrugated : 0);
          else if (dd < 11.2) set(y, B.corrugated);
        }
        if (dv === 0 && ((du + 12) % 6) === 3) set(H + 9, B.lamp);
        return;
      }
    }
  },
  // ------------------------------------------------------------ harbor
  atHarbor(u, v, set, g) {
    const Hh = AT_HARB, top = SEA + 2;
    // the quay wall
    if (u >= Hh.u1 - 2 && u <= Hh.u1 && v >= Hh.v0 && v <= Hh.v1) {
      for (let y = SEA - 8; y <= top; y++) set(y, B.concrete);
      for (let y = top + 1; y <= top + 4; y++) set(y, 0);
      if (u === Hh.u1 && ((v % 10) + 10) % 10 === 5) set(top + 1, B.iron_block);
      if (u === Hh.u1 && ((v % 30) + 30) % 30 === 0) { for (let y = top + 1; y <= top + 5; y++) set(y, B.steel_beam); set(top + 6, B.lamp); }
      return true;
    }
    // piers on concrete piles
    for (const pv of Hh.piers) {
      const dv = v - pv;
      if (Math.abs(dv) <= 3 && u > Hh.u1 && u <= 46) {
        set(top, B.concrete); set(top - 1, B.concrete);
        if (Math.abs(dv) === 3 && ((u % 6) + 6) % 6 === 0) for (let y = SEA - 9; y < top - 1; y++) set(y, B.concrete);
        if (Math.abs(dv) === 3 && ((u % 10) + 10) % 10 === 5) set(top + 1, B.iron_block);
        if (u === 46 && dv === 0) { for (let y = top + 1; y <= top + 4; y++) set(y, B.steel_beam); set(top + 5, B.lamp); }
        return true;
      }
    }
    if (u > Hh.u1) return false;
    if (v < Hh.v0 || v > Hh.v1 || u < Hh.u0) return false;
    // warehouses with gable roofs, doors facing the quay
    for (const [w0, w1] of [[-192, -170], [-110, -88]]) {
      if (v >= w0 && v <= w1 && u >= -72 && u <= -46) {
        const e = u === -72 || u === -46 || v === w0 || v === w1, mid = (w0 + w1) / 2, dvm = Math.abs(v - mid);
        const eave = top + 7, ridge = eave + Math.round((11 - dvm) * 0.45);
        for (let y = top + 1; y <= ridge; y++) {
          let id = 0;
          if (y <= eave) id = e ? (u === -46 && dvm <= 4 && y <= top + 5 ? 0 : B.corrugated) : 0;
          else id = y === ridge ? B.corrugated : (u === -72 || u === -46) ? B.corrugated : 0;
          set(y, id);
        }
        if (!e && dvm < 1 && ((u + 72) % 8) === 4) set(eave, B.lamp);
        return true;
      }
    }
    // the dock crane: a gantry on four legs with its boom over the water
    {
      const du = u + 38, dv = v + 130;
      if (Math.abs(du) <= 3 && Math.abs(dv) <= 3) {
        if (Math.abs(du) === 3 && Math.abs(dv) === 3) for (let y = top + 1; y <= top + 13; y++) set(y, B.steel_beam);
        if (Math.abs(du) === 3 || Math.abs(dv) === 3) set(top + 14, B.steel_beam);
        if (du === 0 && dv === 0) { set(top + 15, B.corrugated); set(top + 16, B.lamp); }
        return true;
      }
    }
    // crates and fuel drums by the quay
    if (u >= -64 && u <= -40 && v >= -156 && v <= -120) {
      const cu = Math.floor((u + 64) / 4), cv = Math.floor((v + 156) / 4), iu = ((u + 64) % 4 + 4) % 4, iv = ((v + 156) % 4 + 4) % 4;
      if (iu < 3 && iv < 3) { const n = 1 + Math.floor(rand01(cu, cv, 531, this.seed) * 3), drum = rand01(cu, cv, 532, this.seed) < 0.35; for (let k = 1; k <= (drum ? 1 : n); k++) set(top + k, drum ? B.iron_block : B.oak_planks); }
      return true;
    }
    return false;
  },
  // ------------------------------------------------------------ the village island
  atVillage(u, v, set, get, c, g) {
    const C = AT_CORAL, du = u - C.u, dv = v - C.v, r = Math.hypot(du, dv);
    if (r > 120) return false;
    // stilt huts round the village green, doors toward the longhouse
    for (let k = 0; k < 7; k++) {
      const ang = k * 0.8976 + 0.4, hu = Math.round(C.u + Math.cos(ang) * 27), hv = Math.round(C.v + Math.sin(ang) * 27);
      if (Math.abs(u - hu) <= 4 && Math.abs(v - hv) <= 4) { this.atHut(u - hu, v - hv, hu, hv, C.u - hu, C.v - hv, set, this.atG(hu, hv)); return true; }
    }
    // the longhouse: posts, a raised floor and a steep thatched gable roof, open at both ends
    if (Math.abs(du) <= 5 && Math.abs(dv) <= 10) {
      const g0 = this.atG(C.u, C.v), a = Math.abs(du);
      if (a <= 4 && Math.abs(dv) <= 9) set(g0 + 1, B.oak_planks);
      if (a === 4 && (Math.abs(dv) % 3 === 0) && Math.abs(dv) <= 9) for (let y = g0 + 2; y <= g0 + 4; y++) set(y, B.oak_log);
      set(g0 + 5 + (5 - a), B.thatch);
      if (a <= 1 && dv === 0) set(g0 + 2, B.lamp);
      return true;
    }
    if (Math.abs(du) <= 1 && Math.abs(dv - 14) <= 1) { if (du === 0 && dv === 14) set(this.atG(C.u, C.v + 14) + 1, B.campfire); return true; }
    // a garden of shrubs and berries
    if (du >= -22 && du <= -10 && dv >= 28 && dv <= 36) { if ((dv & 1) === 0) set(g + 1, (du & 1) ? B.berry_bush : B.bush); return true; }
    // a walkway out over the lagoon to three huts on stilts
    const Dx = -0.33, Dz = 0.944;
    const al = du * Dx + dv * Dz, pe = -du * Dz + dv * Dx;
    if (al > 50 && al < 86 && Math.abs(pe) <= 1.2) {
      set(SEA + 2, B.oak_planks);
      if (Math.abs(pe) > 0.6 && ((Math.round(al) % 4) === 0)) for (let y = Math.max(g, SEA - 4); y <= SEA + 1; y++) set(y, B.oak_log);
      return true;
    }
    for (const sh of [-13, 0, 13]) {
      const hu = Math.round(C.u + Dx * 88 + Dz * sh), hv = Math.round(C.v + Dz * 88 - Dx * sh);
      if (Math.abs(u - hu) <= 4 && Math.abs(v - hv) <= 4) { this.atHut(u - hu, v - hv, hu, hv, C.u - hu, C.v - hv, set, SEA - 1, true); return true; }
      // short planks from the walkway end to each hut
      const eu = Math.round(C.u + Dx * 85), ev = Math.round(C.v + Dz * 85);
      const sl = Math.hypot(hu - eu, hv - ev);
      if (sl > 1) { const t = ((u - eu) * (hu - eu) + (v - ev) * (hv - ev)) / (sl * sl), d = Math.abs((u - eu) * (hv - ev) - (v - ev) * (hu - eu)) / sl; if (t > 0 && t < 1 && d <= 0.8) { set(SEA + 2, B.oak_planks); return true; } }
    }
    // outrigger canoes drawn up on the outer beach
    for (const [cu, cv] of [[350, -238], [342, -250], [330, -258]]) {
      const a = u - cu, b = v - cv;
      if (Math.abs(a) <= 3 && Math.abs(b) <= 2) {
        const gg = this.atG(cu, cv);
        if (b === 0) set(gg + 1, Math.abs(a) === 3 ? B.birch_planks : B.oak_planks);
        if (b === 2 && Math.abs(a) <= 2) set(gg + 1, B.oak_log | (atLogV() === 2 ? 1 : 2) << 8);
        if (b === 1 && Math.abs(a) === 1) set(gg + 1, B.oak_planks);
        return true;
      }
    }
    return false;
  },
  // a hut on stilts: (du, dv) local offset from its centre, (tx, tv) toward the village centre for the door
  atHut(du, dv, hu, hv, tx, tv, set, g0, water) {
    const fl = g0 + 3, ad = Math.max(Math.abs(du), Math.abs(dv));
    const doorSide = Math.abs(tx) > Math.abs(tv) ? [Math.sign(tx), 0] : [0, Math.sign(tv)];
    if (Math.abs(du) === 3 && Math.abs(dv) === 3) for (let y = water ? SEA - 4 : g0 + 1; y < fl; y++) set(y, B.oak_log);
    if (ad <= 3) {
      set(fl, B.oak_planks);
      const edge = ad === 3, corner = Math.abs(du) === 3 && Math.abs(dv) === 3;
      const door = edge && (doorSide[0] ? du === doorSide[0] * 3 && dv === 0 : dv === doorSide[1] * 3 && du === 0);
      for (let y = fl + 1; y <= fl + 2; y++) set(y, edge ? (corner ? B.oak_log : door ? 0 : (y === fl + 2 && (du + dv) % 2 === 0 ? 0 : B.birch_planks)) : 0);
    }
    // the roof: a hollow thatch pyramid with a one block overhang
    for (let k = 0; k <= 4; k++) if (ad === 4 - k) set(fl + 3 + k, B.thatch);
    // steps up to the door
    if (!water && ad === 4 && (doorSide[0] ? du === doorSide[0] * 4 && dv === 0 : dv === doorSide[1] * 4 && du === 0)) { set(g0 + 1, B.oak_planks); set(g0 + 2, B.oak_planks); }
  },
  // the radio islet: a lattice mast, a concrete hut, a searchlight in a sandbag ring
  atRadio(u, v, set, g) {
    const du = u - AT_NMOTU.u, dv = v - AT_NMOTU.v, g0 = this.atG(AT_NMOTU.u, AT_NMOTU.v);
    if (Math.abs(du) <= 1 && Math.abs(dv) <= 1) {
      for (let y = g0 + 1; y <= g0 + 30; y++) set(y, Math.abs(du) === 1 && Math.abs(dv) === 1 ? B.steel_beam : (y % 5 === 0 ? B.steel_beam : 0));
      if (du === 0 && dv === 0) { set(g0 + 31, B.steel_beam); set(g0 + 32, B.lamp); }
      return true;
    }
    if (du >= 4 && du <= 10 && dv >= -3 && dv <= 3) {
      const e = du === 4 || du === 10 || Math.abs(dv) === 3;
      for (let y = g0 + 1; y <= g0 + 3; y++) set(y, e ? (du === 4 && dv === 0 && y < g0 + 3 ? 0 : y === g0 + 2 && du === 10 && Math.abs(dv) <= 1 ? B.glass : B.concrete) : 0);
      set(g0 + 4, B.concrete);
      return true;
    }
    const sd = Math.hypot(du + 8, dv - 6);
    if (sd < 3.5) { if (sd > 2.5) set(g0 + 1, B.sandbags); if (sd < 0.8) { set(g0 + 1, B.iron_block); set(g0 + 2, B.lamp); } return true; }
    return false;
  },
  // ------------------------------------------------------------ defenses
  atDefenses(u, v, set, c, g) {
    const P = this.atPlan();
    // pillboxes behind the beaches: concrete, a firing slit toward the sea, a door at the back
    for (const [pu, pv, dir] of P.pill) {
      const du = u - pu, dv = v - pv;
      if (Math.abs(du) > 4 || Math.abs(dv) > 4) continue;
      const [f, s] = atRot(du, dv, dir), g0 = this.atG(pu, pv);
      const e = Math.abs(f) >= 3 || Math.abs(s) >= 3;
      if (Math.abs(f) <= 3 && Math.abs(s) <= 3) {
        for (let y = g0 - 2; y <= g0; y++) set(y, B.concrete);
        for (let y = g0 + 1; y <= g0 + 3; y++) {
          let id = e ? B.concrete : 0;
          if (f === 3 && Math.abs(s) <= 2 && y === g0 + 2) id = 0;
          if (f === -3 && s === 0 && y <= g0 + 2) id = 0;
          set(y, id);
        }
        set(g0 + 4, B.concrete);
        if (!e && f === 0 && s === 0) set(g0 + 3, B.lamp);
      } else { set(g0 + 1, B.sandbags); if (f > 0) set(g0 + 2, B.sandbags); }
      return true;
    }
    // coastal guns: a round concrete pit, a heavy gun on its mount, an ammunition bunker behind
    for (const [gu, gv, dir] of P.guns) {
      const du = u - gu, dv = v - gv;
      if (Math.abs(du) > 14 || Math.abs(dv) > 14) continue;
      const [f, s] = atRot(du, dv, dir), d = Math.hypot(f, s), gy = this.atG(gu, gv);
      if (d < 7.5) {
        for (let y = gy - 2; y <= gy; y++) set(y, B.concrete);
        for (let y = gy + 1; y <= gy + 6; y++) set(y, 0);
        if (d > 6.4) { set(gy + 1, B.concrete); set(gy + 2, f > 0 ? B.sandbags : B.concrete); }
        if (Math.abs(f) <= 1 && Math.abs(s) <= 1) { set(gy + 1, B.iron_block); set(gy + 2, B.iron_block); if (f === 0 && s === 0) set(gy + 3, B.iron_block); }
        if (s === 0 && f >= 1 && f <= 7) set(gy + 3, f <= 2 ? B.iron_block : B.steel_beam);
        return true;
      }
      if (s === 0 && f > 7 && f <= 13) { set(gy + 3, B.steel_beam); return true; }
      if (f <= -8 && f >= -13 && Math.abs(s) <= 4) {
        const e = f === -13 || Math.abs(s) === 4 || f === -8;
        for (let y = gy - 1; y <= gy; y++) set(y, B.concrete);
        for (let y = gy + 1; y <= gy + 4; y++) set(y, e ? (y <= gy + 2 && s === 0 && f === -8 ? 0 : B.concrete) : 0);
        set(gy + 5, B.concrete); set(gy + 6, B.sandbags);
        return true;
      }
    }
    // anti-aircraft pits round the airfield
    for (const [pu, pv] of P.aa) {
      const du = u - pu, dv = v - pv, d = Math.hypot(du, dv);
      if (d > 5) continue;
      const g0 = this.atG(pu, pv);
      if (d > 3.6) { set(g0 + 1, B.sandbags); set(g0 + 2, B.sandbags); return true; }
      for (let y = g0 + 1; y <= g0 + 5; y++) set(y, 0);
      if (du === 0 && dv === 0) { set(g0 + 1, B.iron_block); set(g0 + 2, B.iron_block); }
      if ((du === 1 && dv === 0) || (du === 1 && dv === 1)) set(g0 + 3, B.steel_beam);
      if (du === 2 && dv === 1) set(g0 + 4, B.steel_beam);
      return true;
    }
    // coconut log bunkers in the jungle, roofed with logs and sand
    for (const [bu, bv, dir] of P.bunkers) {
      const du = u - bu, dv = v - bv;
      if (Math.abs(du) > 5 || Math.abs(dv) > 5) continue;
      const [f, s] = atRot(du, dv, dir), g0 = this.atG(bu, bv);
      if (Math.abs(f) <= 4 && Math.abs(s) <= 4) {
        const e = Math.abs(f) === 4 || Math.abs(s) === 4;
        for (let y = g0; y <= g0 + 2; y++) {
          let id = e ? B.palm_log : 0;
          if (f === 4 && Math.abs(s) <= 2 && y === g0 + 2) id = 0;
          if (f === -4 && s === 0 && y <= g0 + 1) id = 0;
          set(y, id);
        }
        set(g0 - 1, B.dirt);
        set(g0 + 3, B.palm_log); set(g0 + 4, Math.abs(f) <= 3 && Math.abs(s) <= 3 ? B.sand : 0);
        return true;
      }
      return true;
    }
    // the trench line behind Red Beach, zigzagging, with sandbag lips and crossing gaps
    if (u > -312 && u < -284 && v > -232 && v < 132) {
      const tri = Math.abs(((v / 12) % 2 + 2) % 2 - 1) * 2 - 1;
      const ut = -297 + tri * 3, d = Math.abs(u - ut);
      if (((v + 232) % 46) < 4) return false;
      if (d < 1.2) { for (let y = g - 1; y <= g + 3; y++) set(y, 0); set(g - 2, B.dirt); return true; }
      if (d < 2.4 && ((v & 7) !== 3)) { set(g + 1, B.sandbags); return true; }
    }
    // a coconut log seawall along the top of Red Beach and Green Beach, with gaps for vehicles
    if (c.island > 0.5 && !c.atSmall && c.atT > c.atBW - 2.5 && c.atT < c.atBW - 0.5) {
      const redB = u < -280 && v > -235 && v < 135, greenB = v < -268 && u > -250 && u < -110;
      if ((redB && ((v + 240) % 38) > 5) || (greenB && ((u + 400) % 34) > 5)) { set(g + 1, B.palm_log); set(g + 2, B.palm_log); return true; }
    }
    return false;
  },
  // obstacles across the landing beaches: steel hedgehogs in the surf, log stakes further out, wire on the sand
  atBeachObstacles(u, v, set, c, g) {
    const redB = u < -300 && u > -384 && v > -230 && v < 130, greenB = v < -270 && v > -380 && u > -250 && u < -110;
    if (!redB && !greenB) return;
    const t = c.atT;
    if (t > -12 && t < 5) {
      // hedgehogs on a jittered grid
      const gu = Math.floor(u / 7), gv = Math.floor(v / 7);
      const hu = gu * 7 + 2 + Math.floor(rand01(gu, gv, 541, this.seed) * 3), hv = gv * 7 + 2 + Math.floor(rand01(gu, gv, 542, this.seed) * 3);
      if (rand01(gu, gv, 543, this.seed) < 0.55) {
        const du = u - hu, dv = v - hv;
        // three crossed girders: one upright, two leaning out at the foot and the head
        if (du === 0 && dv === 0) { set(g + 1, B.steel_beam); set(g + 2, B.steel_beam); }
        else if (Math.abs(du) + Math.abs(dv) === 1) set(g + (du !== 0 ? 1 : 2), B.steel_beam);
        else if (Math.abs(du) === 1 && Math.abs(dv) === 1 && du === dv) set(g + 3, B.steel_beam);
      }
    } else if (t > -26 && t <= -12) {
      if (((u % 5) + 5) % 5 === 0 && ((v % 4) + 4) % 4 === 0 && rand01(u, v, 544, this.seed) < 0.7) for (let y = g + 1; y <= Math.max(g + 2, SEA + 1); y++) set(y, B.palm_log);
    } else if (t > 0 && c.beach && Math.abs(t - c.atBW * 0.5) < 0.6 && ((Math.round(u + v) % 3) !== 0)) set(g + 1, B.barbed_wire);
  },
  // ------------------------------------------------------------ warships
  atShipFrame(S, u, v) {
    if (S.axis === 'u') return [(u - S.u) * S.dir, (v - S.v) * S.dir];
    return [(v - S.v) * S.dir, -(u - S.u) * S.dir];
  },
  atShipColumn(u, v, set, get, g) {
    const P = this.atPlan();
    for (const S0 of AT_SHIPS) {
      const S = S0.kind === 'lst' ? P.lst : S0;
      const cu = S.u, cv = S.v;
      if (S0.axis === 'u' ? (Math.abs(u - cu) > S0.half || Math.abs(v - cv) > 24) : (Math.abs(v - cv) > S0.half || Math.abs(u - cu) > 24)) continue;
      const [a, b] = this.atShipFrame({ u: cu, v: cv, axis: S0.axis, dir: S0.dir }, u, v);
      const hit = S0.kind === 'bb' ? this.atBattleship(a, b, set, g) : S0.kind === 'cv' ? this.atCarrier(a, b, set, g) : S0.kind === 'dd' ? this.atWreck(a, b, set, g, u, v) : this.atLST(a, b, set, g);
      if (hit) return true;
    }
    return false;
  },
  // the anchored battleship: teak deck, three triple turrets, a tower bridge, funnel and tripod mast
  atBattleship(a, b, set, g) {
    const ab = Math.abs(b);
    let hw = 13;
    if (a > 28) hw = 13 * Math.max(0, 1 - Math.pow((a - 28) / 57, 2.2));
    else if (a < -55) hw = 13 * Math.sqrt(Math.max(0, 1 - ((a + 55) / 36) ** 2));
    const D = SEA + 6;
    const deck = D + (a > 35 ? Math.round(((a - 35) / 50) ** 2 * 3) : 0);
    let hit = false;
    // the anchor chain from the starboard hawse to the sea bed
    if (b === 4 && a >= 76 && a <= 94) {
      const y = deck - 1 - (a - 76) * 2;
      if (y > g) { set(y, B.iron_block); set(y - 1, B.iron_block); hit = true; }
    }
    if (ab > hw + 0.3 || a < -85 || a > 85) {
      // secondary gun barrels over the side
      for (const ac of [-16, -4, 8]) if (a === ac && ab >= 12 && ab <= 16) { set(D + 2, B.steel_beam); return true; }
      return hit;
    }
    const keel = SEA - 9 + Math.round(Math.pow(ab / Math.max(hw, 1), 3) * 6) + (a > 66 ? Math.round((a - 66) * 0.4) : 0);
    for (let y = keel; y < deck; y++) set(y, y <= SEA + 1 ? B.iron_block : B.hull_panel);
    const edge = ab > hw - 1;
    set(deck, edge ? B.hull_panel : B.oak_planks);
    for (let y = deck + 1; y <= deck + 3; y++) set(y, 0);
    if (a > 52 && edge) set(deck + 1, B.hull_panel);
    if (a === -84 && b === 0) set(deck + 1, B.lamp);
    // turrets: A forward, B superfiring behind it, X aft
    const turret = (ta, y0, fwd) => {
      const da = (a - ta) * fwd;
      if (Math.abs(da) <= 5 && ab <= 5 && Math.abs(da) + ab <= 9) {
        const h = da > 3 ? 3 : 4;
        for (let y = y0; y < y0 + h; y++) set(y, B.hull_panel);
        return true;
      }
      if (da >= 6 && da <= 21 && (b === -2 || b === 0 || b === 2)) { set(y0 + 2, B.steel_beam); return true; }
      return false;
    };
    if (Math.hypot(a - 34, b) <= 5.2) for (let y = D + 1; y <= D + 3; y++) set(y, B.hull_panel);
    if (turret(52, D + 1, 1) | turret(34, D + 4, 1) | turret(-50, D + 1, -1)) return true;
    // superstructure in tiers
    if (a >= -32 && a <= 22 && ab <= 8) {
      for (let y = D + 1; y <= D + 4; y++) set(y, ab === 8 && y === D + 3 && (a & 3) === 0 ? B.glass : B.hull_panel);
      if (a >= -24 && a <= 14 && ab <= 6) for (let y = D + 5; y <= D + 8; y++) set(y, B.hull_panel);
      // the bridge tower and its gun director
      if (a >= 5 && a <= 13 && ab <= 4) {
        for (let y = D + 9; y <= D + 16; y++) set(y, (y === D + 14 || y === D + 13) && (ab === 4 || a === 13) ? B.glass : B.hull_panel);
        if (a >= 7 && a <= 11 && ab <= 2) for (let y = D + 17; y <= D + 19; y++) set(y, B.hull_panel);
        if (a === 9 && ab <= 5) set(D + 19, B.steel_beam);
      }
      // the funnel with a sooty cap
      if (((a + 9) / 6) ** 2 + (b / 3.6) ** 2 <= 1) for (let y = D + 9; y <= D + 21; y++) set(y, y >= D + 20 ? B.iron_block : B.hull_panel);
      // tripod foremast with a yard and a masthead light
      if (a === 1 && b === 0) { for (let y = D + 9; y <= D + 34; y++) set(y, B.steel_beam); set(D + 35, B.lamp); }
      if (a === 1 && ab >= 1 && ab <= 7) set(D + 28, B.steel_beam);
      if (a === 1 && ab === 7) set(D + 27, B.lamp);
      // AA guns on the upper deck
      if ((a === -20 || a === 10) && ab === 5) { set(D + 9, B.iron_block); set(D + 10, B.steel_beam); }
      return true;
    }
    if (a === -28 && b === 0) { for (let y = D + 1; y <= D + 24; y++) set(y, B.steel_beam); set(D + 25, B.lamp); return true; }
    if (a >= -30 && a <= -26 && ab === 0) return true;
    // secondary mounts along the sides
    for (const ac of [-16, -4, 8]) if (Math.abs(a - ac) <= 1 && ab >= 9 && ab <= 11) { set(D + 1, B.hull_panel); set(D + 2, B.hull_panel); return true; }
    return true;
  },
  // the carrier: an open hangar deck under a long flight deck, the island to starboard, planes parked aft
  atCarrier(a, b, set, g) {
    const ab = Math.abs(b), HD = SEA + 9, FD = SEA + 17;
    let hw = 12;
    if (a > 55) hw = 12 * Math.max(0, 1 - ((a - 55) / 50) ** 2);
    else if (a < -95) hw = 12 - ((a + 95) / 10) ** 2 * 3;
    let fw = 17;
    if (a > 80) fw = 17 * Math.sqrt(Math.max(0, 1 - ((a - 80) / 24) ** 2));
    const inHull = ab <= hw && a >= -105 && a <= 105, inDeck = ab <= fw && a >= -100 && a <= 104;
    let hit = false;
    if (b === -4 && a >= 98 && a <= 116) { const y = FD - 6 - (a - 98) * 2; if (y > g) { set(y, B.iron_block); set(y - 1, B.iron_block); hit = true; } }
    if (inHull) {
      const keel = SEA - 8 + Math.round(Math.pow(ab / Math.max(hw, 1), 3) * 5) + (a > 80 ? Math.round((a - 80) * 0.4) : 0);
      for (let y = keel; y <= HD; y++) set(y, y <= SEA + 1 ? B.iron_block : B.hull_panel);
      if (a >= -88 && a <= 78) {
        set(HD, B.steel_mat);
        const shell = ab > hw - 1;
        for (let y = HD + 1; y < FD; y++) set(y, shell ? ((((a % 6) + 6) % 6 === 0 || y <= HD + 2) ? B.hull_panel : 0) : 0);
        if (!shell && ab <= 1 && ((a + 300) % 12) === 0) set(FD - 1, B.lamp);
      } else if (a > 78) for (let y = HD + 1; y < FD; y++) set(y, B.hull_panel);
      else set(HD, B.oak_planks);
      hit = true;
    }
    if (inDeck) {
      let id = B.asphalt;
      if (b === 0 && (((a % 8) + 8) % 8) < 4 && a > -96 && a < 96) id = B.paint;
      if (ab === Math.floor(fw) - 1 && (((a % 6) + 6) % 6) < 3) id = B.paint;
      const elev = (a0) => (a === a0 || a === a0 + 12) && ab <= 6 || (ab === 6 && a >= a0 && a <= a0 + 12);
      if (elev(30) || elev(-62)) id = B.paint;
      set(FD, id);
      if (!inHull && (((a % 10) + 10) % 10 === 0)) set(FD - 1, B.steel_beam);
      // the island
      if (b >= 13 && b <= 17 && a >= -6 && a <= 28) {
        const e = b === 13 || b === 17 || a === -6 || a === 28;
        for (let y = FD + 1; y <= FD + 11; y++) set(y, e && (y === FD + 9 || y === FD + 10) && !((b === 13 || b === 17) && (a === -6 || a === 28)) ? B.glass : B.hull_panel);
        if (a >= 0 && a <= 22 && b >= 14) for (let y = FD + 12; y <= FD + 15; y++) set(y, y === FD + 14 && (b === 14 || a === 0 || a === 22) ? B.glass : B.hull_panel);
        if (a >= -5 && a <= 5 && b >= 14 && b <= 16) for (let y = FD + 12; y <= FD + 20; y++) set(y, y >= FD + 19 ? B.iron_block : B.hull_panel);
        if (a === 14 && b === 15) { for (let y = FD + 16; y <= FD + 30; y++) set(y, B.steel_beam); set(FD + 31, B.lamp); }
        if (a >= 12 && a <= 16 && b === 15) for (let y = FD + 22; y <= FD + 24; y++) set(y, B.steel_beam);
        return true;
      }
      if (a === 14 && b >= 10 && b <= 19 && b !== 15) set(FD + 26, B.steel_beam);
      // parked planes: fuselage, low wing, tailplane and fin
      for (const pa of [-92, -76, -60]) for (const pb of [-11, 0, 11]) {
        const px = a - pa, py = b - pb;
        if (px < 0 || px > 9 || Math.abs(py) > 5) continue;
        if (py === 0 && px >= 1 && px <= 8) { set(FD + 1, B.hull_panel); set(FD + 2, px >= 5 && px <= 6 ? B.glass : B.hull_panel); }
        if (py === 0 && px === 9) set(FD + 1, B.iron_block);
        if (px >= 5 && px <= 6 && Math.abs(py) >= 1) set(FD + 1, B.hull_panel);
        if (px <= 1 && Math.abs(py) <= 2 && py !== 0) set(FD + 2, B.hull_panel);
        if (px === 0 && py === 0) { set(FD + 2, B.hull_panel); set(FD + 3, B.hull_panel); }
      }
      return true;
    }
    // gun sponsons along the sides
    if (ab >= 18 && ab <= 20 && [-70, -30, 40, 70].some((q) => Math.abs(a - q) <= 2)) { set(FD - 2, B.hull_panel); set(FD - 1, ab === 19 && [-70, -30, 40, 70].includes(a) ? B.iron_block : 0); if (ab === 20) set(FD - 1, B.hull_panel); return true; }
    return hit;
  },
  // the landing ship run up on Green Beach: bow doors open, ramp down onto the sand, an open tank deck inside
  atLST(a, b, set, g) {
    const ab = Math.abs(b);
    // the ramp
    if (a >= 51 && a <= 60 && ab <= 3) {
      const y = SEA + 1 - Math.round((a - 51) * 0.6);
      if (y > g) { set(y, B.steel_mat); return true; }
      return false;
    }
    let hw = 7.5;
    if (a > 40) hw = 7.5 * Math.sqrt(Math.max(0, 1 - ((a - 40) / 11) ** 2));
    if (ab > hw + 0.3 || a < -50 || a > 51) return false;
    const deck = SEA + 5, bottom = Math.max(g + 1, SEA - 4), floor = Math.max(SEA, bottom);
    for (let y = bottom; y <= deck; y++) set(y, y <= SEA - 1 ? B.iron_block : y <= SEA + 1 ? B.corrugated : B.hull_panel);
    for (let y = deck + 1; y <= deck + 4; y++) set(y, 0);
    // tank deck
    if (a >= -30 && a <= 46 && ab <= hw - 1.5) {
      set(floor, B.steel_mat);
      for (let y = floor + 1; y < deck; y++) set(y, 0);
      if (ab < 1 && ((a + 30) % 10) === 0) set(deck - 1, B.lamp);
    }
    // bow doors open
    if (a >= 44 && ab <= 4.5) for (let y = floor + 1; y < deck; y++) set(y, 0);
    if (a > 46 && ab <= 4.5) set(deck, 0);
    // weather deck: cargo crates lashed down
    if (a >= -22 && a <= 32 && Math.abs(ab - 3) <= 1 && ((a + 22) % 9) < 4) set(deck + 1, B.container_green);
    // superstructure aft
    if (a >= -49 && a <= -34 && ab <= 6) {
      const e = ab === 6 || a === -49 || a === -34;
      for (let y = deck + 1; y <= deck + 6; y++) set(y, e && y === deck + 5 ? B.glass : B.hull_panel);
      set(deck + 7, B.hull_panel);
      if (a === -40 && b === 0) { for (let y = deck + 8; y <= deck + 16; y++) set(y, B.steel_beam); set(deck + 17, B.lamp); }
      if (a >= -47 && a <= -44 && ab <= 1) for (let y = deck + 8; y <= deck + 9; y++) set(y, B.iron_block);
    }
    return true;
  },
  // the destroyer wrecked on the reef: broken in two, both halves listing, rusted and holed
  atWreck(a, b, set, g, u, v) {
    const ab = Math.abs(b);
    if (a >= -3 && a <= 3) { if (ab <= 4 && rand01(u, v, 551, this.seed) < 0.25) set(Math.max(g + 1, SEA - 2), B.iron_block); return ab <= 6; }
    let hw = 5.5;
    if (a > 25) hw = 5.5 * Math.max(0, 1 - Math.pow((a - 25) / 30, 1.8));
    else if (a < -45) hw = 5.5 * Math.sqrt(Math.max(0, 1 - ((a + 45) / 12) ** 2));
    // the fallen mast across the aft deck and over the side
    const fore = a > 3, roll = fore ? 0.28 : -0.2;
    const deck0 = fore ? SEA + 3 + Math.round((a - 3) * 0.03) : SEA + 1 - Math.round((-3 - a) * 0.035);
    const off = Math.round(b * roll), deck = deck0 + off, keel = deck0 - 9 + off;
    if (a === -20 && b >= -5 && b <= 10 && ab > hw) { set(Math.max(deck, SEA), B.steel_beam); return true; }
    if (ab > hw + 0.3 || a < -55 || a > 55) return false;
    const edge = ab > hw - 1, nearBreak = Math.abs(a) <= 12;
    for (let y = Math.max(keel, g - 1); y <= deck; y++) {
      const r = rand01(u * 3 + y, v, 552, this.seed);
      let id = r < 0.55 ? B.hull_panel : r < 0.8 ? B.corrugated : B.iron_block;
      if (nearBreak && !edge && y > keel + 1 && y < deck) id = y <= SEA ? B.water : 0;
      if (edge && y > SEA && y < deck && rand01(u, y, v * 7, this.seed) < 0.07) id = 0;
      set(y, id);
    }
    if (nearBreak && !edge && rand01(u, v, 553, this.seed) < 0.3) set(deck, 0);
    for (let y = deck + 1; y <= deck + 3; y++) set(y, 0);
    const up = (k) => deck + k;
    if (fore) {
      if (a >= 22 && a <= 30 && ab <= 3) { for (let k = 1; k <= 5; k++) set(up(k), k === 4 && (ab === 3 || a === 30) ? (rand01(u, v, 554, this.seed) < 0.5 ? 0 : B.glass) : B.hull_panel); }
      if (((a - 10.5) / 3) ** 2 + (b / 2) ** 2 <= 1) for (let k = 1; k <= 6; k++) set(up(k) + (k > 3 ? 1 : 0), k >= 5 ? B.iron_block : B.hull_panel);
      if (a >= 38 && a <= 41 && ab <= 1.5) { set(up(1), B.hull_panel); set(up(2), B.hull_panel); }
      if (a >= 42 && a <= 46 && b === 0) set(up(2), B.steel_beam);
    } else {
      if (a >= -38 && a <= -35 && ab <= 1.5) { set(up(1), B.hull_panel); set(up(2), B.hull_panel); }
      if (a >= -44 && a <= -39 && b === 0) set(up(2), B.steel_beam);
      if (a === -20 && b >= -5 && b <= 10) set(up(1), B.steel_beam);
    }
    return true;
  },
  stamp_atoll(a, blocks, x0, z0, cols) {
    this._stampColumns(a, blocks, x0, z0, cols, (u, v, x, z, set, get, c) => this.atColumn(a, u, v, x, z, set, get, c));
  },
  top_atoll(a, u, v) {
    if (u * u + v * v > 660 * 660) return null;
    // the warships rise from the sea at a distance
    for (const S0 of AT_SHIPS) {
      if (S0.kind === 'lst') continue;
      const [sa, sb] = this.atShipFrame(S0, u, v);
      const L = S0.half - 7, W = S0.kind === 'cv' ? 16 : S0.kind === 'bb' ? 12 : 5;
      if (Math.abs(sa) > L || Math.abs(sb) > W) continue;
      if (S0.kind === 'bb') return { h: SEA + 7 + (sa > -32 && sa < 22 && Math.abs(sb) <= 6 ? (sa > 4 && sa < 14 ? 16 : 8) : 0), layer: LAYER.hull_panel };
      if (S0.kind === 'cv') return { h: SEA + 18 + (sb >= 13 && sa > -6 && sa < 28 ? 12 : 0), layer: sb >= 13 && sa > -6 && sa < 28 ? LAYER.hull_panel : LAYER.asphalt };
      return { h: SEA + 3, layer: LAYER.hull_panel };
    }
    if (Math.abs(u + 195) <= 2 && Math.abs(v - 2) <= 2) return { h: AT_H + 15, layer: LAYER.concrete };
    if (u >= -211 && u <= -187) for (const hv of [42, 77, 112]) if (Math.abs(v - hv) <= 11) return { h: AT_H + 1 + Math.sqrt(Math.max(0, 121 - (v - hv) ** 2)), layer: LAYER.corrugated };
    if (u >= -72 && u <= -46 && ((v >= -192 && v <= -170) || (v >= -110 && v <= -88))) return { h: SEA + 10, layer: LAYER.corrugated };
    return null;
  },
});
// the Atoll's tree kinds and vines hook in front of the shared palms and jungle trees
{
  const grow0 = WorldGen.prototype.growAreaTree;
  WorldGen.prototype.growAreaTree = function (t, r, put, blob, trunk) {
    if (this.atGrow(t, r, put, blob, trunk)) return true;
    const ok = grow0.call(this, t, r, put, blob, trunk);
    if (ok && t.kind === 'bigjungle' && t.c && t.c.area === 'atoll') this.atVines(t, r, put);
    return ok;
  };
}
