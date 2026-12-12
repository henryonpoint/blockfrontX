// ---------------------------------------------------------------- BX: The Far East (terrain, plants and set pieces)
// Local frame (u away from the Heartlands, v across). The Jade River runs along v at u ~ 46 and splits the area:
// west of it (toward the Heartlands) steep green mountains with a long rampart on their ridge, watchtowers and a
// great gate on the pass road, the old town of Kiyoshan in a valley (curved tile roofs, a five tier pagoda, a
// castle keep on a stone base, a temple behind a line of lacquered gates, a garden pond with lanterns), rice
// terraces on the southern hills, junks at a timber harbor and a long stone bridge to the far bank. East of it the
// modern city of Lumen Bay on a flat plate to the sea: glass towers to the height limit, the Sky Lantern tower,
// an elevated expressway and a rail viaduct, a scramble crossing, a neon alley quarter, a ferry harbor, and a
// runway on reclaimed land along the south shore. Neon signs are models drawn on the main thread (48f_fareast.js)
// from fxSigns(). All names are invented. Everything is a pure function of (seed, position).
const FX = {
  CITY_H: SEA + 4, TOWN_H: SEA + 8,
  TOWN: [-300, -64, -262, 176],                 // the old town plate (u0, u1, v0, v1)
  CASTLE: { u: -244, v: -206, r: 30, top: SEA + 22 },
  PAGODA: { u: -176, v: 112 },
  TEMPLE: { u0: -214, u1: -140, v0: 84, v1: 150 },
  GARDEN: { u: -112, v: 34, r: 15 },
  BRIDGE: { v: 206, half: 5 },
  GATE: { v: -40 },                             // the great gate on the pass road
  RUNWAY: { u0: 110, u1: 530, v: -470, half: 15 },
  TOWER: { u: 334, v: 232 },                     // the Sky Lantern tower
  CROSS: { u: 292, v: 0 },                       // the scramble crossing
  HWY: { u: 228, half: 6, y: SEA + 18 },         // elevated expressway along v
  RAIL: { v: 128, half: 4, y: SEA + 27, u0: -34 }, // rail viaduct along u
  ALLEY: [430, 560, -300, -120],                 // the neon alley quarter (u0, u1, v0, v1)
  PIERS: [-200, -104, 0, 96],
  GRID: 64, ROAD: 7,
};
// the river and the shore
function fxRiverU(v) { return 46 + Math.sin(v / 170) * 26 + Math.sin(v / 61 + 1) * 6; }
function fxCoastU(v) { return 574 + Math.sin(v / 130) * 14; }
// the rampart's line along the ridge and the ridge crest height under it
function fxWallU(v) { return -400 + Math.sin(v / 150) * 55 + Math.sin(v / 47 + 2) * 12; }
function fxCrest(v) {
  const pass = Math.exp(-(((v - FX.GATE.v) / 70) ** 2));
  return SEA + 64 + Math.sin(v / 90) * 14 + Math.sin(v / 33 + 1) * 5 - pass * 36;
}
AREA_SPAWN.fareast = [-92, -36];
AREA_LOOK.fareast = [334, 232];

Object.assign(WorldGen.prototype, {
  // ------------------------------------------------------------ climate and landform
  fxPre(P, u, v, w) {
    const coast = fxCoastU(v), land = sstep(coast + 60, coast - 20, u) * 0.18 + sstep(coast - 20, coast + 60, u) * -0.42;
    P.cont = lerp(P.cont, land, w); P.temp = lerp(P.temp, 0.16, w); P.hum = lerp(P.hum, 0.34, w);
  },
  fxShape(x, z, o, u, v, w, h) {
    const ru = fxRiverU(v), du = u - ru, coast = fxCoastU(v);
    let urban = 0, village = 0, river = 0, wl = 0;
    const R = FX.RUNWAY;
    // the city plate between the river and the sea, the runway on reclaimed land along its south shore
    const city = sstep(ru + 34, ru + 40, u) * sstep(coast + 2, coast - 4, u) * sstep(712, 680, Math.hypot(u, v));
    const rwy = sstep(40, 0, rectDist(u, v, R.u0 - 30, R.u1 + 40, R.v - 40, R.v + 40));
    if (city > 0 || rwy > 0) { const k = Math.max(city, rwy * sstep(ru + 30, ru + 40, u)); h = lerp(h, FX.CITY_H, k * w); urban = Math.max(urban, k); village = k > 0.3 ? 1 : 0; }
    // the sea: a dredged harbor along the city's front, deeper water beyond
    if (u > coast - 4) h = lerp(h, Math.max(SEA - 24, SEA - 9 - (u - coast) * 0.08), sstep(coast - 4, coast + 2, u) * w);
    // the ancient side: valley floor by the river, mountains behind, the ridge carrying the rampart
    if (u < ru + 34) {
      const bank = SEA + 3 + Math.max(0, -du - 34) * 0.06 + this.sD.n2(x / 37, z / 37) * 0.8;
      h = lerp(h, Math.min(h, bank + Math.max(0, -du - 90) * 0.35), w * sstep(-260, -120, du));
      // the ridge: a crest under the rampart that the natural mountains rise into
      const d = u - fxWallU(v), crest = fxCrest(v);
      const ridge = crest - Math.max(0, Math.abs(d) - 4) * (Math.abs(d) < 40 ? 0.55 : 0.9) + this.sD.fbm2(x / 29, z / 29, 3) * 3 * sstep(5, 20, Math.abs(d));
      if (Math.abs(d) < 140) {
        if (Math.abs(d) < 6) h = lerp(h, crest, w);
        else h = lerp(h, Math.max(h, ridge), w * sstep(140, 60, Math.abs(d)));
      }
      // the pass road through the gate: a cut down to the gate's floor
      const pv = Math.abs(v - FX.GATE.v);
      if (pv < 52 && u < ru - 30) { const road = fxCrest(FX.GATE.v) - Math.abs(u - fxWallU(FX.GATE.v)) * 0.08; h = lerp(h, Math.min(h, Math.max(road, FX.TOWN_H) + Math.max(0, pv - 14) * 0.6), w * sstep(52, 30, pv)); }
      // the old town plate and the castle hill
      const tp = sstep(40, 0, rectDist(u, v, FX.TOWN[0], FX.TOWN[1], FX.TOWN[2], FX.TOWN[3]));
      if (tp > 0) { h = lerp(h, FX.TOWN_H + this.sD.n2(x / 41, z / 41) * 0.3 * (1 - tp), tp * w); if (tp > 0.6) { urban = Math.max(urban, 0.6); village = 1; } }
      const C = FX.CASTLE, cd = Math.hypot(u - C.u, v - C.v);
      if (cd < C.r + 40) { const hill = cd < C.r ? C.top : C.top - (cd - C.r) * 0.38; h = lerp(h, Math.max(h * (cd < C.r ? 0 : 1), hill), w * sstep(C.r + 40, C.r + 6, cd)); if (cd < C.r) { urban = 1; village = 1; } }
      // the garden pond
      const gd = Math.hypot(u - FX.GARDEN.u, v - FX.GARDEN.v) + this.sD.n2(x / 9, z / 9) * 2;
      if (gd < FX.GARDEN.r) { h = FX.TOWN_H - 2 - (1 - gd / FX.GARDEN.r) * 1.2; wl = FX.TOWN_H - 1; }
      // rice terraces on the southern hills, stepped two metres at a time, each paddy holding water
      const pz = Math.max(sstep(-270, -310, v) * sstep(-430, -405, v), sstep(-520, -545, v) * sstep(-690, -660, v)) * sstep(-380, -340, u) * sstep(-20, -50, du);
      if (pz > 0.5 && h > SEA + 5 && h < SEA + 44) {
        // the paddies follow the natural hillside: each two metre band is a level field, its downhill lip a bund
        const L = Math.floor(h / 2) * 2, f = h - L;
        if (f < 0.45) h = L + 0.2; else { h = L - 0.6; wl = L; }
        o.paddy = 1;
      }
    }
    // the river: a broad navigable channel
    const ch = sstep(36, 28, Math.abs(du)) * w * sstep(coast + 10, coast - 30, u);
    if (ch > 0) { h = lerp(h, SEA - 6, ch); river = ch; }
    // the runway's west approach stays below the glide slope across the river and the foothills
    if (u < R.u0 - 30 && Math.abs(v - R.v) < 60) { const d = R.u0 - u, glide = FX.CITY_H - 1 + d * 0.06; if (h > glide) h = lerp(h, glide, sstep(60, 30, Math.abs(v - R.v)) * sstep(340, 260, d) * w); }
    o.urban = urban; o.village = Math.max(o.village, village); o.river = river; o.lake = 0; o.swamp = 0; o.wl = wl;
    o.fxCity = city > 0.5 ? 1 : 0;
    return h;
  },
  fxSurface(x, y, z, c, slope, talus, n1, n2) {
    if (c.paddy && c.wl) return [B.mud, B.clay, 2];
    if (c.paddy) return [B.grass, B.dirt, 2];
    if (c.wl && y < c.wl) return [B.gravel, B.clay, 2];
    if (y < SEA - 1) return c.river > 0.3 ? (n1 > 0.2 ? [B.gravel, B.clay, 2] : [B.clay, B.clay, 2]) : [B.sand, B.sand, 3];
    if (c.urban > 0.5 && c.fxCity) return [B.concrete, B.concrete, 2];
    if (c.urban > 0.5) return n2 > 0.2 ? [B.gravel, B.dirt, 2] : [B.grass, B.dirt, 2];
    if (slope >= 1.6) return n2 > 0.45 && slope < 2.4 ? [B.moss_block, B.stone, 1] : [this.strata(x, y, z, c), 0, 0];
    if (y <= SEA + 1) return [B.sand, B.sand, 3];
    return null;
  },
  // ------------------------------------------------------------ plants
  fxTree(c, r, r2, clearing) {
    if (c.urban > 0.3 || c.paddy || c.wl || c.river > 0.2) return null;
    if (c.au > fxRiverU(c.av) + 30) return null;
    if (this.fxNoTree(c.au, c.av)) return null;
    // groves by kind: cherries on the lower slopes, maples and bamboo in the valleys, pines on the heights
    const zone = this.sF.n2(c.au / 90 + 7, c.av / 90 - 3);
    if (c.h > SEA + 52) return r < 0.32 ? 'pine' : null;
    if (r >= (clearing < -0.3 ? 0.06 : 0.5)) return null;
    if (zone > 0.45) return r2 < 0.45 ? 'bamboo' : r2 < 0.75 ? 'maple' : 'oak';
    if (zone > 0.05) return r2 < 0.55 ? 'blossom' : 'maple';
    if (zone > -0.3) return r2 < 0.5 ? 'maple' : r2 < 0.8 ? 'oak' : 'pine';
    return r2 < 0.7 ? 'pine' : 'birch';
  },
  fxNoTree(u, v) {
    if (Math.abs(u - fxWallU(v)) < 9) return true;
    const C = FX.CASTLE; if (Math.hypot(u - C.u, v - C.v) < C.r + 4) return true;
    if (Math.abs(v - FX.GATE.v) < 16 && u < fxRiverU(v) - 30) return true;
    if (Math.abs(v - FX.RUNWAY.v) < 40 && u < FX.RUNWAY.u0) return true;
    return false;
  },
  // a maple: a short trunk with spreading limbs and red crowns (the blossom kind is ASHLAR's own cherry)
  fxGrow(t, r, put, blob, trunk) {
    if (t.kind !== 'maple') return false;
    const { x, y, z } = t;
    const H = 4 + Math.floor(r() * 3);
    trunk(H, B.oak_log);
    const nb = 3 + Math.floor(r() * 2);
    for (let b = 0; b < nb; b++) {
      const a = (b / nb) * 6.283 + r() * 0.9, len = 2 + Math.floor(r() * 2);
      let px = x, py = y + H - 1, pz = z;
      for (let s = 1; s <= len; s++) {
        const bx = Math.round(x + Math.cos(a) * s), bz = Math.round(z + Math.sin(a) * s), by = py + 1;
        const p = (clamp(px - bx, -1, 1) + 1) + 3 * (clamp(pz - bz, -1, 1) + 1) + 9 * (py < by ? 1 : 0);
        put(bx, by, bz, B.oak_log | ((clamp(2 - s, 0, 3) | 8 | ((p & 15) << 4) | (((p >> 4) & 1) << 2)) << 8));
        px = bx; py = by; pz = bz;
      }
      blob(px, py + 0.6, pz, 2.4 + r() * 0.6, 1.5, B.maple_leaves, 0.15);
    }
    blob(x, y + H + 1.4, z, 2.8, 1.8, B.maple_leaves, 0.14);
    return true;
  },
  decor_fareast(c, ground, r, r2, patch) {
    if (c.urban > 0.3) return null;
    if (ground === B.grass || ground === B.forest_floor || ground === B.moss_block) {
      if (r < (patch > 0.2 ? 0.26 : 0.1)) return [B.fern];
      if (r < 0.36) return [B.tall_grass];
      if (r < 0.4) return [B.bush];
      if (r < 0.43) return [r2 < 0.5 ? B.flower_white : r2 < 0.8 ? B.flower_red : B.flower_blue];
      return null;
    }
    return undefined;
  },
  // ------------------------------------------------------------ helpers
  fxG(u, v) { const [x, z] = areaToWorld(AREA.fareast, u, v); return Math.floor(this.col(Math.round(x), Math.round(z)).h); },
  // a hipped roof with a concave sweep and upturned corners: (du, dv) from the centre, (HU, HV) the eave half sizes
  fxRoof(du, dv, HU, HV, y0, set, mat, rise, ridgeMat) {
    const au = Math.abs(du), av = Math.abs(dv);
    if (au > HU || av > HV) return false;
    const K = Math.min(HU, HV), k = Math.min(HU - au, HV - av);
    const yk = (q) => y0 + Math.round(rise * Math.pow(q / K, 1.5) * K * 0.62);
    let y = yk(k);
    const corner = au > HU - 2 && av > HV - 2;
    if (k === 0 && corner) y += 1;
    const below = k > 0 ? yk(k - 1) + 1 : y;
    for (let yy = Math.min(below, y); yy <= y; yy++) set(yy, mat);
    if (k === K && ridgeMat) set(y + 1, ridgeMat);
    return true;
  },
  // an original gate of two lacquered posts and two cross beams, the top beam upswept at its ends; along v
  fxGateCol(du, dv, g, set) {
    if (Math.abs(du) > 1) return false;
    if (Math.abs(dv) === 4 && du === 0) { for (let y = g + 1; y <= g + 7; y++) set(y, B.lacquer_wood); set(g, B.stone_bricks); return true; }
    if (Math.abs(dv) <= 4 && du === 0) set(g + 6, B.lacquer_wood);
    if (Math.abs(dv) <= 6 && du === 0) { set(g + 8, B.lacquer_wood); set(g + 9, B.glazed_tile); if (Math.abs(dv) === 6) set(g + 10, B.glazed_tile); return true; }
    return Math.abs(dv) <= 4;
  },
});

// ---------------------------------------------------------------- the column writer
Object.assign(WorldGen.prototype, {
  fxColumn(a, u, v, x, z, set, get, c) {
    if (u * u + v * v > 720 * 720) return;
    const ru = fxRiverU(v), g = Math.floor(c.h);
    if (Math.abs(v - FX.BRIDGE.v) <= FX.BRIDGE.half + 1 && Math.abs(u - ru) < 52 && this.fxBridge(u, v, ru, set, g)) return;
    if (Math.abs(v - FX.RAIL.v) <= FX.RAIL.half + 1 && u >= FX.RAIL.u0 - 1 && u < fxCoastU(v) - 6 && this.fxRail(u, v, set, g)) return;
    if (u > ru + 30) { this.fxCityColumn(u, v, x, z, set, get, c, g, ru); return; }
    this.fxOldColumn(u, v, x, z, set, get, c, g, ru);
  },
  // ------------------------------------------------------------ the old side
  fxOldColumn(u, v, x, z, set, get, c, g, ru) {
    if (this.fxWall(u, v, set, c, g)) return;
    const T = FX.TOWN;
    if (u > T[0] - 50 && u < T[1] + 8 && v > T[2] - 50 && v < T[3] + 8) {
      if (this.fxCastle(u, v, set, g)) return;
      if (this.fxTemple(u, v, set, g)) return;
      if (this.fxGarden(u, v, set, c, g)) return;
      if (u > T[0] && u < T[1] && v > T[2] && v < T[3] && this.fxTown(u, v, set, g)) return;
    }
    if (u > ru - 46 && this.fxRiverside(u, v, ru, set, g)) return;
  },
  // the rampart: a stone body on the ridge, a cobbled walk between parapets, watchtowers, the great gate
  fxWall(u, v, set, c, g) {
    const d = u - fxWallU(v);
    if (Math.abs(d) > 11) return false;
    const crest = Math.floor(fxCrest(v)), T = crest + 7;
    const gv = v - FX.GATE.v;
    // the great gate: a stone gatehouse over an arched passage, a two tier hall on top
    if (Math.abs(gv) <= 11 && Math.abs(d) <= 9) {
      const G0 = Math.floor(fxCrest(FX.GATE.v)), GT = G0 + 10;
      for (let y = Math.min(g, G0) - 2; y <= GT; y++) set(y, y === GT ? B.cobble : B.stone_bricks);
      if (Math.abs(gv) <= 3) { for (let y = G0 + 1; y <= G0 + 6 + (Math.abs(gv) <= 2 ? 1 : 0); y++) set(y, 0); set(G0, B.cobble); if (Math.abs(gv) === 3 && Math.abs(d) === 9) set(G0 + 5, B.lamp); }
      if (Math.abs(d) === 9 && (gv & 1) === 0 && Math.abs(gv) > 3) set(GT + 1, B.stone_bricks);
      // the hall on the gate
      if (Math.abs(d) <= 6 && Math.abs(gv) <= 8) {
        const e = Math.abs(d) === 5 || Math.abs(gv) === 7;
        if (Math.abs(d) <= 5 && Math.abs(gv) <= 7) for (let y = GT + 1; y <= GT + 5; y++) set(y, e ? ((Math.abs(d) === 5 && Math.abs(gv) === 7) || (Math.abs(gv) % 3 === 1) ? B.lacquer_wood : (y >= GT + 3 ? B.shoji : B.plaster)) : 0);
        for (let y = GT + 6; y <= GT + 7; y++) if (Math.abs(d) <= 5 && Math.abs(gv) <= 7) set(y, 0);
      }
      if (this.fxRoof(d, gv, 8, 10, GT + 6, set, B.jade_tile, 0.9, B.gold_leaf)) return true;
      return true;
    }
    // watchtowers every hundred metres
    const k = Math.round((v - 30) / 100), tv = v - (k * 100 + 30);
    if (Math.abs(tv) <= 5 && Math.abs(d) <= 5) {
      const tc = Math.floor(fxCrest(k * 100 + 30)), TT = tc + 15, e = Math.abs(tv) === 5 || Math.abs(d) === 5;
      for (let y = Math.min(g, tc) - 2; y <= tc + 7; y++) set(y, B.stone_bricks);
      for (let y = tc + 8; y <= TT; y++) {
        let id = e ? B.stone_bricks : 0;
        if (e && y >= tc + 8 && y <= tc + 10 && ((Math.abs(d) <= 1 && Math.abs(tv) === 5) )) id = 0; // the walk passes through
        if (e && y >= tc + 11 && y <= tc + 12 && ((Math.abs(tv) === 5 && Math.abs(d) === 3) || (Math.abs(d) === 5 && Math.abs(tv) === 3))) id = 0; // arrow windows
        set(y, id);
      }
      set(tc + 7, B.cobble); set(TT, B.stone_bricks);
      if (e && ((tv + d) & 1) === 0) set(TT + 1, B.stone_bricks);
      if (!e && tv === 0 && d === 0) set(tc + 10, B.lamp);
      if (k % 2 === 0) { if (this.fxRoof(d, tv, 3, 3, TT + 3, set, B.glazed_tile, 0.8, B.lacquer_wood) && Math.abs(d) <= 2 && Math.abs(tv) <= 2 && (Math.abs(d) === 2 && Math.abs(tv) === 2)) { set(TT + 1, B.lacquer_wood); set(TT + 2, B.lacquer_wood); } }
      return true;
    }
    if (Math.abs(d) > 3) return false;
    for (let y = Math.min(g, crest) - 2; y < T; y++) set(y, B.stone_bricks);
    set(T, Math.abs(d) <= 2 ? B.cobble : B.stone_bricks);
    for (let y = T + 1; y <= T + 4; y++) set(y, 0);
    if (Math.abs(d) === 3) { set(T + 1, B.stone_bricks); if (d < 0 && (v & 1) === 0) set(T + 2, B.stone_bricks); }
    return true;
  },
  // the old town: lanes of houses with curved tiled roofs, plastered walls between lacquered posts, paper windows
  fxTown(u, v, set, g) {
    const H = FX.TOWN_H;
    // the main street from the gate road to the river harbor, and the station street to the rail
    if (Math.abs(v - FX.GATE.v) <= 4 || Math.abs(u - (-150)) <= 3) { set(H, ((u + v) & 3) === 0 ? B.gravel : B.cobble); for (let y = H + 1; y <= H + 6; y++) set(y, 0); if (Math.abs(v - FX.GATE.v) === 4 && ((u % 12) + 12) % 12 === 0) { set(H + 1, B.stone_bricks); set(H + 2, B.lamp); } return true; }
    const cu = Math.floor((u - FX.TOWN[0]) / 22), cv = Math.floor((v - FX.TOWN[2]) / 18);
    const pu = u - FX.TOWN[0] - cu * 22, pv = v - FX.TOWN[2] - cv * 18;
    if (pu < 3 || pv < 3) { set(H, B.gravel); return true; }
    const r = mulberry32(ihash(cu, cv, 0xfe, this.seed));
    if (r() < 0.2) { if (((pu * 7 + pv * 3) % 11) === 0) set(H + 1, B.bush); else if (((pu * 5 + pv) % 17) === 0) { set(H + 1, B.stone_bricks); set(H + 2, B.lamp); } return true; }
    const hu = 3 + Math.floor(r() * 2), hv = 3 + Math.floor(r() * 2), HU = 22 - hu - 2, HV = 18 - hv - 1;
    const two = r() < 0.35, jade = r() < 0.18, rise = 0.55 + r() * 0.35;
    const u0 = 3 + hu - 1, u1 = 3 + HU, v0 = 3 + hv - 1, v1 = 3 + HV - 1;
    const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2, du = pu - mu, dv = pv - mv;
    const ex = (u1 - u0) / 2, ev = (v1 - v0) / 2;
    if (Math.abs(du) > ex + 2.5 || Math.abs(dv) > ev + 2.5) return true;
    const inW = Math.abs(du) <= ex && Math.abs(dv) <= ev, edge = inW && (Math.abs(du) > ex - 1 || Math.abs(dv) > ev - 1);
    const corner = Math.abs(du) > ex - 1 && Math.abs(dv) > ev - 1;
    const wallTop = H + (two ? 8 : 4);
    if (inW) {
      set(H, B.oak_planks);
      for (let y = H + 1; y <= wallTop; y++) {
        let id = 0;
        if (edge) {
          const post = corner || (Math.round(Math.abs(du) + Math.abs(dv)) % 4 === 0);
          id = post ? B.lacquer_wood : (y === H + 1 ? B.stone_bricks : (y - H) % 4 === 2 || (y - H) % 4 === 3 ? B.shoji : B.plaster);
          if (!post && y <= H + 3 && Math.abs(dv) > ev - 1 && Math.abs(du) < 1 && dv < 0) id = 0; // the door on the lane
        } else if (two && y === H + 4) id = B.oak_planks;
        set(y, id);
      }
      if (!edge && Math.abs(du) < 1 && Math.abs(dv) < 1) set(H + 3, B.lamp);
    }
    // a skirt roof between storeys, then the main roof
    if (two && !inW && Math.abs(du) <= ex + 1.5 && Math.abs(dv) <= ev + 1.5) set(H + 5, B.glazed_tile);
    this.fxRoof(Math.round(du), Math.round(dv), Math.floor(ex + 2), Math.floor(ev + 2), wallTop + 1, set, jade ? B.jade_tile : B.glazed_tile, rise, jade ? B.gold_leaf : null);
    return true;
  },
  // the castle: a battered stone base, a keep of three diminishing storeys under sweeping roofs, a low outer wall
  fxCastle(u, v, set, g) {
    const C = FX.CASTLE, du = u - C.u, dv = v - C.v, r = Math.hypot(du, dv);
    if (r > C.r + 1) return false;
    const H = C.top;
    set(H, B.gravel);
    if (r > C.r - 2.5) { for (let y = H - 3; y <= H + 3; y++) set(y, B.stone_bricks); if ((Math.round(Math.atan2(dv, du) * 30) & 1) === 0) set(H + 4, B.stone_bricks); if (Math.abs(dv) <= 2 && du > 0) for (let y = H + 1; y <= H + 3; y++) set(y, 0); return true; }
    const au = Math.abs(du), av = Math.abs(dv);
    // stone base: 13 by 11 at its foot, leaning in one block every three
    const base = 10;
    for (let y = H + 1; y <= H + base; y++) { const ins = Math.floor((y - H - 1) / 3); if (au <= 13 - ins && av <= 11 - ins) set(y, B.stone_bricks); }
    const B0 = H + base;
    const tiers = [[10, 8, 6], [7, 6, 5], [5, 4, 4]];
    let y0 = B0;
    for (let t = 0; t < tiers.length; t++) {
      const [tu, tv, th] = tiers[t];
      if (au <= tu && av <= tv) {
        const e = au === tu || av === tv;
        for (let y = y0 + 1; y <= y0 + th; y++) set(y, e ? ((au === tu && av === tv) || ((au + av) % 4 === 0) ? B.lacquer_wood : (y === y0 + th - 1 ? B.shoji : B.plaster)) : (y === y0 + 1 ? B.oak_planks : 0));
        if (!e && au <= 1 && av <= 1 && t === 0) set(y0 + 2, B.lamp);
      }
      const last = t === tiers.length - 1;
      if (last) this.fxRoof(du, dv, tu + 2, tv + 2, y0 + th + 1, set, B.glazed_tile, 0.85, B.gold_leaf);
      else if ((au <= tu + 2 && av <= tv + 2) && !(au <= tiers[t + 1][0] && av <= tiers[t + 1][1])) { const k = Math.min(tu + 2 - au, tv + 2 - av); set(y0 + th + 1 + Math.min(2, Math.floor(k * 0.6)) + (k === 0 && au > tu && av > tv ? 1 : 0), B.glazed_tile); }
      y0 += th + 2;
    }
    // stair up the base on the gate side
    if (dv === 0 && du >= 11 && du <= 24) { const y = H + Math.max(0, Math.min(base, 24 - du)); set(y, B.stone_bricks); }
    return true;
  },
  // the temple: a plastered precinct, a hall under a jade roof, the five tier pagoda, gates down the approach
  fxTemple(u, v, set, g) {
    const T = FX.TEMPLE, P = FX.PAGODA, H = FX.TOWN_H;
    // the approach: lacquered gates along the path from the river road to the precinct gate
    if (u > T.u1 && u < T.u1 + 46 && Math.abs(v - P.v) <= 6) {
      if (Math.abs(v - P.v) <= 2) set(H, B.stone_bricks);
      const k = Math.round((u - T.u1 - 6) / 9);
      if (k >= 0 && k < 5 && this.fxGateCol(u - (T.u1 + 6 + k * 9), v - P.v, H, set)) return true;
      if (Math.abs(v - P.v) === 4 && (u & 3) === 0) { set(H + 1, B.stone_bricks); set(H + 2, B.lamp); }
      return Math.abs(v - P.v) <= 2;
    }
    if (u < T.u0 || u > T.u1 || v < T.v0 || v > T.v1) return false;
    set(H, (((u >> 1) + (v >> 1)) & 1) ? B.gravel : B.pale_sandstone);
    for (let y = H + 1; y <= H + 40; y++) set(y, 0);
    const e = u === T.u0 || u === T.u1 || v === T.v0 || v === T.v1;
    if (e) { const gate = u === T.u1 && Math.abs(v - P.v) <= 2; for (let y = H + 1; y <= H + 4; y++) set(y, gate ? 0 : B.plaster); if (!gate) set(H + 5, B.glazed_tile); return true; }
    // the pagoda: five storeys, each smaller, each under its own upswept eaves, a gilded spire on top
    const du = u - P.u, dv = v - P.v, au = Math.abs(du), av = Math.abs(dv);
    if (au <= 9 && av <= 9) {
      set(H, B.stone_bricks); set(H + 1, au <= 7 && av <= 7 ? B.stone_bricks : 0);
      let y0 = H + 1;
      for (let t = 0; t < 5; t++) {
        const s = 5 - Math.floor(t * 0.75), th = t === 0 ? 5 : 4;
        if (au <= s && av <= s) { const ed = au === s || av === s; for (let y = y0 + 1; y <= y0 + th; y++) set(y, ed ? ((au === s && av === s) || au === 0 || av === 0 ? B.lacquer_wood : B.shoji) : 0); }
        const E = s + 3;
        if (au <= E && av <= E && !(au <= s && av <= s && t < 4)) { const k = Math.min(E - au, E - av); set(y0 + th + 1 + (k >= 2 ? 1 : 0) + (k === 0 && au > E - 2 && av > E - 2 ? 1 : 0), B.glazed_tile); if (k >= 2) set(y0 + th + 1, B.lacquer_wood); }
        if (t === 4 && au <= s && av <= s) set(y0 + th + 1, B.glazed_tile);
        y0 += th + 2;
      }
      if (au === 0 && av === 0) { for (let y = y0; y <= y0 + 7; y++) set(y, y % 2 ? B.gold_leaf : B.iron_block); set(y0 + 8, B.gold_leaf); }
      return true;
    }
    // the main hall on a stone platform at the back of the precinct
    const hu = u - (-200), hv = v - 117;
    if (Math.abs(hu) <= 12 && Math.abs(hv) <= 17) {
      set(H + 1, B.stone_bricks);
      if (Math.abs(hu) <= 8 && Math.abs(hv) <= 13) {
        const ed = Math.abs(hu) === 8 || Math.abs(hv) === 13;
        for (let y = H + 2; y <= H + 9; y++) set(y, ed ? ((Math.abs(hv) % 4 === 1) || Math.abs(hu) === 8 && Math.abs(hv) === 13 ? B.lacquer_wood : (hu === 8 && Math.abs(hv) <= 3 && y <= H + 6 ? 0 : y >= H + 7 ? B.shoji : B.plaster)) : 0);
        if (!ed && Math.abs(hu) <= 1 && Math.abs(hv) <= 1) { set(H + 2, B.gold_leaf); set(H + 3, B.gold_leaf); }
        if (!ed && Math.abs(hu) === 5 && (hv & 3) === 0) set(H + 2, B.lamp);
      }
      this.fxRoof(hu, hv, 12, 17, H + 10, set, B.jade_tile, 0.8, B.gold_leaf);
      return true;
    }
    if (((u & 7) === 2) && ((v & 7) === 5)) { set(H + 1, B.stone_bricks); set(H + 2, B.lamp); }
    return true;
  },
  // the garden: a pond (shaped in the terrain), stone lanterns round it, an arched lacquered bridge over it
  fxGarden(u, v, set, c, g) {
    const G = FX.GARDEN, du = u - G.u, dv = v - G.v, r = Math.hypot(du, dv);
    if (r > G.r + 6) return false;
    for (let k = 0; k < 7; k++) {
      const a = k * 0.8976 + 0.3, lu = Math.round(G.u + Math.cos(a) * (G.r + 3)), lv = Math.round(G.v + Math.sin(a) * (G.r + 3));
      if (u === lu && v === lv) { set(g + 1, B.stone_bricks); set(g + 2, B.cobble); set(g + 3, B.lamp); set(g + 4, B.stone_slab); return true; }
    }
    if (Math.abs(dv) <= 1 && Math.abs(du) <= G.r + 2) {
      const y = FX.TOWN_H + Math.round(2.6 * Math.cos((du / (G.r + 2)) * 1.4));
      set(y, B.lacquer_wood); if (Math.abs(dv) === 1) set(y + 1, B.lacquer_wood);
      return true;
    }
    return false;
  },
  // the riverside: a timber harbor below the town with junks at its jetties
  fxRiverside(u, v, ru, set, g) {
    const du = u - ru;
    if (v > -160 && v < 20) {
      if (du >= -40 && du <= -33) { for (let y = SEA - 3; y <= SEA + 2; y++) set(y, du === -33 ? B.oak_log : B.oak_planks); for (let y = SEA + 3; y <= SEA + 6; y++) set(y, 0); if (du === -33 && ((v % 8) + 8) % 8 === 0) set(SEA + 3, B.oak_log); return true; }
      for (const jv of [-140, -96, -52, -8]) {
        if (Math.abs(v - jv) <= 1 && du > -33 && du <= -16) { set(SEA + 2, B.oak_planks); if (Math.abs(v - jv) === 1 && ((u % 4) + 4) % 4 === 0) for (let y = SEA - 5; y <= SEA + 1; y++) set(y, B.oak_log); return true; }
        if (this.fxJunk(u - (ru - 22), v - (jv + 13), set)) return true;
      }
    }
    return false;
  },
  // a junk: a broad hull with a high stern, three masts with battened sails set across the hull
  fxJunk(a, b, set) {
    if (Math.abs(a) > 6 || Math.abs(b) > 13) return false;
    const L = 12, prof = 3.4 * Math.sqrt(Math.max(0, 1 - (b / (L + 0.6)) ** 2)) + (b < -6 ? 0.6 : 0);
    let hit = false;
    if (Math.abs(a) <= prof + 0.3 && Math.abs(b) <= L) {
      const rim = Math.abs(a) > prof - 0.8, deck = SEA + 1 + (b < -7 ? 2 : b > 9 ? 1 : 0);
      for (let y = SEA - 2; y < deck; y++) set(y, B.oak_planks);
      set(deck, rim ? B.lacquer_wood : B.oak_planks); if (rim) set(deck + 1, B.lacquer_wood);
      if (b <= -10 && Math.abs(a) <= 2) { set(deck + 1, B.lacquer_wood); set(deck + 2, B.glazed_tile); }
      hit = true;
    }
    for (const [mb, mh, sw] of [[-4, 13, 4], [3, 15, 5], [9, 10, 3]]) {
      if (a === 0 && b === mb) { for (let y = SEA + 2; y <= SEA + mh; y++) set(y, B.oak_log); hit = true; }
      if (b === mb + 1 && Math.abs(a) <= sw) { for (let y = SEA + 5; y <= SEA + mh - 1; y++) set(y, (y - SEA) % 2 === 0 ? B.oak_planks : B.terracotta); hit = true; }
    }
    return hit;
  },
  // the long stone bridge from the old town to the city: arches on piers, a balustrade, lanterns
  fxBridge(u, v, ru, set, g) {
    const dv = v - FX.BRIDGE.v, du = u - ru, D = SEA + 8;
    const yDeck = Math.max(FX.CITY_H, Math.round(D - Math.max(0, du - 34) * 0.25));
    const ad = Math.abs(dv);
    const span = ((du + 64) % 16 + 16) % 16, pier = span < 3;
    const arch = Math.round(SEA + 1 + 4.5 * Math.sin(Math.min(1, (span - 3) / 13) * Math.PI));
    if (Math.abs(du) <= 36) {
      if (pier) for (let y = SEA - 6; y < yDeck; y++) set(y, B.stone_bricks);
      else { for (let y = Math.max(arch, SEA - 6); y < yDeck; y++) set(y, B.stone_bricks); }
    } else for (let y = Math.max(g, SEA - 2); y < yDeck; y++) set(y, B.stone_bricks);
    set(yDeck, ad < FX.BRIDGE.half ? B.cobble : B.stone_bricks);
    for (let y = yDeck + 1; y <= yDeck + 4; y++) set(y, 0);
    if (ad >= FX.BRIDGE.half) { set(yDeck + 1, B.stone_bricks); if (pier && span === 1) { set(yDeck + 2, B.stone_bricks); set(yDeck + 3, B.lamp); } }
    return true;
  },
});

// ---------------------------------------------------------------- Lumen Bay, the modern city
Object.assign(WorldGen.prototype, {
  // a city lot between the streets: none, a park, the tower plaza, the alley quarter, or one or two buildings
  fxLot(i, j) {
    const key = 'fx' + i + ',' + j;
    let L = this.structCache.get(key);
    if (L) return L;
    const u0 = 100 + 64 * i + 8, u1 = 100 + 64 * (i + 1) - 8, v0 = 64 * j + 8, v1 = 64 * (j + 1) - 8;
    L = { i, j, u0, u1, v0, v1, kind: 'none', b: [], trees: [] };
    const A = FX.ALLEY, T = FX.TOWER;
    const ok = u0 > Math.max(fxRiverU(v0), fxRiverU(v1), fxRiverU((v0 + v1) / 2)) + 42 && u1 < Math.min(fxCoastU(v0), fxCoastU(v1)) - 14 && Math.hypot(Math.max(Math.abs(u0), Math.abs(u1)), Math.max(Math.abs(v0), Math.abs(v1))) < 700 && Math.abs((v0 + v1) / 2 - FX.RUNWAY.v) > 70;
    if (!ok) { this.structCache.set(key, L); return L; }
    const r = mulberry32(ihash(i, j, 0xfa, this.seed));
    if (T.u > u0 && T.u < u1 && T.v > v0 && T.v < v1) L.kind = 'tower';
    else if (u1 > A[0] && u0 < A[1] && v1 > A[2] && v0 < A[3]) L.kind = 'alley';
    else if (r() < 0.07) { L.kind = 'park'; for (let k = 0; k < 9; k++) L.trees.push([u0 + 4 + Math.floor(r() * (u1 - u0 - 8)), v0 + 4 + Math.floor(r() * (v1 - v0 - 8)), r() < 0.6 ? 'blossom' : 'maple']); }
    else {
      L.kind = 'bld';
      const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, core = sstep(430, 70, Math.hypot(uc - 330, vc - 110));
      const mk = (bu0, bu1, bv0, bv1) => {
        const q = r();
        let floors = Math.round(lerp(4, 12, r()) + core * lerp(8, 38, Math.pow(q, 0.6)));
        floors = Math.min(floors, Math.floor((246 - FX.CITY_H) / 4));
        const top = FX.CITY_H + floors * 4, w = Math.min(bu1 - bu0, bv1 - bv0);
        const tiers = [{ k: 0, top }];
        if (floors > 16 && w > 24 && r() < 0.7) { tiers[0].top = FX.CITY_H + Math.round(floors * (0.5 + r() * 0.2)) * 4; tiers.push({ k: 3 + Math.floor(r() * 3), top }); if (floors > 30 && w > 30 && r() < 0.6) { tiers[1].top = tiers[0].top + Math.round((top - tiers[0].top) * 0.55 / 4) * 4; tiers.push({ k: tiers[1].k + 3, top }); } }
        const sr = r(), style = core > 0.45 ? (sr < 0.55 ? 'glass' : sr < 0.8 ? 'band' : 'grid') : (sr < 0.25 ? 'glass' : sr < 0.6 ? 'band' : 'grid');
        const cr = r(), crown = floors > 24 ? (cr < 0.28 ? 'spire' : cr < 0.5 ? 'heli' : cr < 0.72 ? 'jade' : 'box') : (cr < 0.4 ? 'box' : cr < 0.55 ? 'jade' : 'flat');
        const b = { u0: bu0, u1: bu1, v0: bv0, v1: bv1, tiers, style, crown, top, lit: ihash(i, j, 0xfb, this.seed) };
        L.b.push(b);
      };
      const inset = 2 + Math.floor(r() * 4);
      if (core < 0.5 && r() < 0.5) { const mid = Math.round((u0 + u1) / 2); mk(u0 + inset, mid - 2, v0 + inset, v1 - inset); mk(mid + 2, u1 - inset, v0 + inset, v1 - inset); }
      else mk(u0 + inset, u1 - inset, v0 + inset, v1 - inset);
    }
    this.structCache.set(key, L);
    return L;
  },
  fxCityColumn(u, v, x, z, set, get, c, g, ru) {
    const H = FX.CITY_H, coast = fxCoastU(v);
    if (u > coast - 9) { this.fxHarbor(u, v, coast, set, g); return; }
    if (u < ru + 42) { if (u >= ru + 34) { for (let y = SEA - 6; y <= H; y++) set(y, B.concrete); for (let y = H + 1; y <= H + 4; y++) set(y, 0); if (u <= ru + 35 && (v & 1) === 0) set(H + 1, B.iron_block); if (u >= ru + 40 && ((v % 24) + 24) % 24 === 0) { for (let y = H + 1; y <= H + 5; y++) set(y, B.steel_beam); set(H + 6, B.lamp); } } return; }
    const R = FX.RUNWAY;
    if (Math.abs(v - R.v) <= 44) { this.fxRunway(u, v, set, g); return; }
    if (Math.abs(u - FX.HWY.u) <= FX.HWY.half && v > R.v + 44) this.fxHighway(u, v, set);
    if (Math.hypot(u, v) > 686) { set(H, B.grass); return; }
    // streets every 64 m both ways, the main ones wider
    const ku = Math.round((u - 100) / 64), ou = u - (100 + 64 * ku), kv = Math.round(v / 64), ov = v - 64 * kv;
    const rdU = Math.abs(ou) <= 7, rdV = Math.abs(ov) <= 7;
    if (rdU || rdV) { this.fxStreet(u, v, ou, ov, rdU, rdV, ku, kv, set); return; }
    const L = this.fxLot(Math.floor((u - 100) / 64), Math.floor(v / 64));
    set(H, B.concrete);
    if (L.kind === 'tower') { this.fxSkyTower(u, v, set); return; }
    if (L.kind === 'alley') { this.fxAlley(u, v, set); return; }
    if (L.kind === 'park') { set(H, ((u + v) % 7) === 0 ? B.gravel : B.grass); return; }
    for (const b of L.b) if (u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1) { this.fxBuilding(b, u, v, set); return; }
  },
  fxStreet(u, v, ou, ov, rdU, rdV, ku, kv, set) {
    const H = FX.CITY_H, C = FX.CROSS;
    const junction = rdU && rdV;
    let id = B.asphalt;
    const o = rdU && !rdV ? ou : ov, along = rdU && !rdV ? v : u;
    if (!junction && Math.abs(o) >= 6) id = B.concrete;                                   // sidewalks
    else if (!junction && Math.abs(o) < 0.6 && ((along >> 2) & 1) === 0) id = B.paint;     // centre line
    if (!junction) { const other = rdU ? ov : ou; if (Math.abs(other) >= 8 && Math.abs(other) <= 11 && Math.abs(o) < 6 && (o & 1) === 0) id = B.paint; }
    if (junction) {
      // the scramble crossing: zebra on all four sides and both diagonals
      const scramble = 100 + 64 * ku === C.u && 64 * kv === C.v;
      if (scramble && (Math.abs(Math.abs(ou) - Math.abs(ov)) <= 0) && ((ou + 7) & 1) === 0) id = B.paint;
    }
    set(H, id);
    for (let y = H + 1; y <= H + 6; y++) set(y, 0);
    // street lamps along the kerbs
    if (!junction && Math.abs(o) === 7 && ((along % 24) + 24) % 24 === 12) { for (let y = H + 1; y <= H + 6; y++) set(y, B.steel_beam); set(H + 7, B.lamp); }
  },
  // a tower: tiers of facade with hollow floors behind, a glazed lobby, a crown
  fxBuilding(b, u, v, set) {
    const H = FX.CITY_H;
    let prev = H;
    for (let t = 0; t < b.tiers.length; t++) {
      const T = b.tiers[t], u0 = b.u0 + T.k, u1 = b.u1 - T.k, v0 = b.v0 + T.k, v1 = b.v1 - T.k;
      if (u < u0 || u > u1 || v < v0 || v > v1) break;
      const eu = u === u0 || u === u1, ev = v === v0 || v === v1, edge = eu || ev, corner = eu && ev;
      const p = eu ? v - v0 : u - u0;
      for (let y = prev + 1; y < T.top; y++) {
        if (!edge) { set(y, 0); continue; }
        const fy = y - H;
        let id;
        if (t === 0 && fy <= 4) id = corner ? B.steel_beam : (fy <= 3 && Math.abs(p - (eu ? (v1 - v0) / 2 : (u1 - u0) / 2)) <= 1.5 ? 0 : B.glass_curtain);
        else if (corner) id = b.style === 'glass' ? B.steel_beam : B.concrete;
        else {
          const lit = rand01(Math.floor(fy / 4), b.lit & 1023, 77, this.seed) < 0.55;
          if (b.style === 'glass') id = fy % 8 === 0 ? B.steel_beam : (lit && fy % 4 === 2 && (p & 3) !== 0 ? B.lit_window : B.glass_curtain);
          else if (b.style === 'band') id = fy % 4 === 0 ? B.concrete : (lit ? B.lit_window : B.glass_curtain);
          else id = (p % 3 === 0 || fy % 4 === 0) ? B.concrete : (lit ? B.lit_window : B.glass_curtain);
        }
        set(y, id);
      }
      set(T.top, B.concrete);
      if (edge && t === b.tiers.length - 1) set(T.top + 1, B.concrete);
      prev = T.top;
      if (t === b.tiers.length - 1) this.fxCrown(b, u, v, u0, u1, v0, v1, set);
    }
    set(H, B.concrete);
  },
  fxCrown(b, u, v, u0, u1, v0, v1, set) {
    const top = b.top, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, du = u - cu, dv = v - cv;
    if (b.crown === 'spire') { if (Math.abs(du) < 1 && Math.abs(dv) < 1) { const hgt = Math.min(20, 252 - top); for (let y = top + 1; y < top + hgt; y++) set(y, B.steel_beam); set(top + hgt, B.lamp); } else if (Math.abs(du) <= 3 && Math.abs(dv) <= 3 && top + 4 < 250) for (let y = top + 1; y <= top + 4; y++) set(y, Math.abs(du) === 3 || Math.abs(dv) === 3 ? B.glass_curtain : 0); }
    else if (b.crown === 'heli') { const r = Math.hypot(du, dv); if (Math.abs(r - 6) < 0.6 || (Math.abs(du) <= 2 && (Math.abs(dv) === 0 || (Math.abs(du) === 2 && Math.abs(dv) <= 3)))) set(top, B.paint); if (Math.abs(r - 8) < 0.5 && ((Math.round(Math.atan2(dv, du) * 4) & 1) === 0)) set(top + 1, B.lamp); }
    else if (b.crown === 'jade') { const HU = Math.floor((u1 - u0) / 2) + 1, HV = Math.floor((v1 - v0) / 2) + 1; if (top + Math.min(HU, HV) * 0.5 < 250) this.fxRoof(Math.round(du), Math.round(dv), HU, HV, top + 1, set, B.jade_tile, 0.55, B.gold_leaf); }
    else if (b.crown === 'box') { if (u >= u1 - 9 && u <= u1 - 2 && v >= v1 - 8 && v <= v1 - 2 && top + 3 < 250) for (let y = top + 1; y <= top + 3; y++) set(y, B.concrete); if (u >= u0 + 3 && u <= u0 + 5 && v >= v0 + 3 && v <= v0 + 5 && top + 4 < 250) for (let y = top + 1; y <= top + 4; y++) set(y, B.iron_block); }
  },
  // the Sky Lantern: a tapering lattice tower with two glazed observation decks and a mast to the sky
  fxSkyTower(u, v, set) {
    const T = FX.TOWER, du = u - T.u, dv = v - T.v, H = FX.CITY_H, TOP = 244;
    const m = Math.max(Math.abs(du), Math.abs(dv));
    if (m > 16) return;
    set(H, ((du + dv) & 3) === 0 ? B.pale_sandstone : B.stone_bricks);
    if (m > 12) return;
    for (let y = H + 1; y <= TOP; y++) {
      const t = (y - H) / (TOP - H), hs = 11 - 8.5 * Math.pow(t, 0.75);
      let id = 0;
      const deck1 = y >= H + 98 && y <= H + 105, deck2 = y >= H + 146 && y <= H + 151;
      if (deck1 || deck2) { const R = hs + 2.5; if (m <= R) id = (y === H + 98 || y === H + 146) ? B.hull_panel : m > R - 1 ? (y === H + 105 || y === H + 151 ? B.hull_panel : B.glass_curtain) : 0; }
      else if (Math.abs(m - hs) < 0.55) {
        const corner = Math.abs(Math.abs(du) - Math.abs(dv)) < 1.1;
        id = corner || ((y + Math.round(Math.abs(du) + Math.abs(dv))) % 6 === 0) || (y - H) % 12 === 0 ? B.steel_beam : 0;
      }
      if (m <= 1) id = (deck1 || deck2) ? B.hull_panel : B.hull_panel;
      if (id) set(y, id);
    }
    if (du === 0 && dv === 0) { for (let y = TOP + 1; y <= 253; y++) set(y, B.steel_beam); set(254, B.lamp); }
  },
  // the neon alley quarter: small buildings on 16 m plots with narrow lanes, shopfronts under awnings
  fxAlley(u, v, set) {
    const A = FX.ALLEY, H = FX.CITY_H, cu = Math.floor((u - A[0]) / 16), cv = Math.floor((v - A[2]) / 14), pu = u - A[0] - cu * 16, pv = v - A[2] - cv * 14;
    if (pu < 4 || pv < 3) { set(H, ((u ^ v) & 3) === 0 ? B.cobble : B.asphalt); for (let y = H + 1; y <= H + 5; y++) set(y, 0); return; }
    const r = mulberry32(ihash(cu, cv, 0xfc, this.seed));
    const floors = 2 + Math.floor(r() * 5), top = H + floors * 4, mat = [B.plaster, B.brick, B.concrete, B.clay_bricks][Math.floor(r() * 4)], aw = r() < 0.5 ? B.lacquer_wood : B.container_red;
    const e = pu === 4 || pu === 15 || pv === 3 || pv === 13, front = pu === 4;
    for (let y = H + 1; y < top; y++) {
      let id = e ? mat : 0;
      if (e && (y - H) % 4 === 2 && ((pu + pv) % 3) === 1) id = rand01(cu * 7 + y, cv, 79, this.seed) < 0.6 ? B.lit_window : B.shoji;
      if (front && y <= H + 3) id = (y === H + 3 ? B.lit_window : 0);
      if (!e && y === H + 4) id = B.oak_planks;
      set(y, id);
    }
    set(top, mat);
    if (front) set(H + 4, aw);
    if (pu === 6 && pv === 5 && floors > 2) { set(top + 1, B.iron_block); set(top + 2, B.iron_block); }
  },
  fxHighway(u, v, set) {
    const Y = FX.HWY.y, du = u - FX.HWY.u;
    if (((v % 32) + 32) % 32 < 2 && Math.abs(du) <= 1) for (let y = FX.CITY_H + 1; y < Y - 1; y++) set(y, B.concrete);
    set(Y - 1, B.concrete);
    set(Y, Math.abs(du) === 6 ? B.concrete : Math.abs(du) < 0.6 && ((v >> 2) & 1) === 0 ? B.paint : (Math.abs(du) === 3 && ((v >> 3) & 1) ? B.paint : B.asphalt));
    if (Math.abs(du) === 6) { set(Y + 1, B.concrete); if (((v % 40) + 40) % 40 === 0) { for (let y = Y + 2; y <= Y + 6; y++) set(y, B.steel_beam); set(Y + 7, B.lamp); } }
    for (let y = Y + 2; y <= Y + 4; y++) if (Math.abs(du) < 6) set(y, 0);
  },
  // the rail viaduct from the old town's station over the river into the city, a train standing on it
  fxRail(u, v, set, g) {
    const R = FX.RAIL, dv = v - R.v, Y = R.y;
    if (((u % 32) + 32) % 32 < 2 && Math.abs(dv) <= 2 && Math.abs(u - FX.HWY.u) > 8) for (let y = Math.max(g - 1, SEA - 8); y < Y; y++) set(y, B.concrete);
    set(Y, B.concrete);
    if (Math.abs(dv) === 4 || Math.abs(dv) === 5) { set(Y, B.concrete); set(Y + 1, B.concrete); if (Math.abs(dv) === 5) return true; }
    if (Math.abs(dv) === 2 || Math.abs(dv) === 1) set(Y + 1, (dv === -2 || dv === 1) ? B.iron_block : 0);
    for (let y = Y + 2; y <= Y + 6; y++) set(y, 0);
    // the station at the old town end: a platform roof on lacquered posts, a buffer, a ladder down
    if (u <= R.u0 + 30) {
      if (u <= R.u0 + 1) { set(Y + 1, B.concrete); set(Y + 2, B.concrete); }
      if ((Math.abs(dv) === 4) && ((u - R.u0) % 8 === 0)) for (let y = Y + 1; y <= Y + 5; y++) set(y, B.lacquer_wood);
      set(Y + 6, Math.abs(dv) <= 3 ? B.glazed_tile : B.glazed_tile);
    }
    // a high speed train: white cars with a window band and a blue stripe, a long rounded nose
    const tu = u - 400, ta = Math.abs(dv + 2);
    if (tu >= 0 && tu <= 74 && ta <= 1.5) {
      const nose = tu > 66 ? (tu - 66) / 8 : 0, gap = (tu % 25) === 0 && tu > 0 && tu < 74;
      if (!gap) for (let y = Y + 2; y <= Y + 4; y++) { if (y === Y + 4 && nose > 0.4) continue; if (ta > 1 - nose && nose > 0.6) continue; set(y, y === Y + 3 ? (nose > 0 ? B.glass_curtain : B.glass) : y === Y + 2 ? B.container_blue : B.hull_panel); }
    }
    return true;
  },
  fxRunway(u, v, set, g) {
    const R = FX.RUNWAY, H = FX.CITY_H, dv = v - R.v;
    for (let y = H + 1; y <= H + 10; y++) set(y, 0);
    if (u >= R.u0 && u <= R.u1 && Math.abs(dv) <= R.half) {
      const rw = dv + R.half;
      let id = B.concrete;
      if (Math.abs(dv) < 0.6 && ((u >> 2) & 1) === 0 && u > R.u0 + 14 && u < R.u1 - 14) id = B.paint;
      if ((u < R.u0 + 9 || u > R.u1 - 9) && rw % 3 === 1 && rw > 1 && rw < 29) id = B.paint;
      if ((rw === 1 || rw === 29) && u > R.u0 + 9 && u < R.u1 - 9) id = B.paint;
      set(H, id); set(H - 1, B.concrete);
      if (Math.abs(dv) === R.half && ((u % 16) + 16) % 16 === 0) set(H + 1, B.lamp);
      return;
    }
    // taxiway and apron on the city side
    if (dv >= 22 && dv <= 28 && u >= R.u0 && u <= R.u1) { set(H, Math.abs(dv - 25) < 0.6 && (u & 3) < 2 ? B.paint : B.asphalt); return; }
    if (dv > 28 && dv <= 44 && u >= R.u0 && u <= R.u0 + 90) {
      set(H, B.concrete);
      // a hangar and the control tower
      const hu = u - (R.u0 + 30);
      if (Math.abs(hu) <= 11 && dv >= 31) for (let y = H + 1; y <= H + 10; y++) { const dd = Math.hypot(hu, (y - H) * 1.1); if ((dd >= 9.6 && dd < 10.8) || (dv === 44 && dd < 10.8)) set(y, B.corrugated); }
      if (u >= R.u0 + 70 && u <= R.u0 + 74 && dv >= 36 && dv <= 40) { const e = u === R.u0 + 70 || u === R.u0 + 74 || dv === 36 || dv === 40; for (let y = H + 1; y <= H + 16; y++) set(y, y >= H + 13 ? (e ? B.glass_curtain : 0) : e ? B.concrete : 0); set(H + 17, B.concrete); set(H + 18, e ? 0 : B.lamp); }
      return;
    }
    set(H, Math.abs(dv) < 22 ? B.grass : B.concrete);
  },
  // the harbor front: a promenade, piers, a ferry terminal under a green copper wave, ferries moored
  fxHarbor(u, v, coast, set, g) {
    const H = FX.CITY_H;
    if (u <= coast - 1) {
      for (let y = SEA - 9; y <= H; y++) set(y, B.concrete);
      for (let y = H + 1; y <= H + 10; y++) set(y, 0);
      if (u > coast - 2 && (v & 1) === 0) set(H + 1, B.iron_block);
      if (u < coast - 7 && ((v % 20) + 20) % 20 === 0) { for (let y = H + 1; y <= H + 5; y++) set(y, B.steel_beam); set(H + 6, B.lamp); }
      return;
    }
    for (const pv of FX.PIERS) {
      const dv = v - pv;
      if (Math.abs(dv) <= 5 && u < coast + 70) {
        set(H - 1, B.concrete);
        if (Math.abs(dv) === 5 && ((u % 8) + 8) % 8 === 0) for (let y = SEA - 10; y < H - 1; y++) set(y, B.concrete);
        if (Math.abs(dv) === 5) set(H, B.iron_block);
        for (let y = H; y <= H + 6; y++) if (Math.abs(dv) < 5) set(y, 0);
        if (Math.abs(dv) === 5 && Math.round(u - coast) === 69) { for (let y = H; y <= H + 4; y++) set(y, B.steel_beam); set(H + 5, B.lamp); }
        return;
      }
      if (pv !== 0 && this.fxFerry(u - (coast + 32), v - (pv + 13), set)) return;
    }
  },
  fxFerry(a, b, set) {
    if (Math.abs(a) > 22 || Math.abs(b) > 6) return false;
    let hw = 5; if (a > 12) hw = 5 * Math.sqrt(Math.max(0, 1 - ((a - 12) / 10) ** 2));
    if (Math.abs(b) > hw + 0.3) return false;
    const e = Math.abs(b) > hw - 1;
    for (let y = SEA - 3; y <= SEA + 2; y++) set(y, y <= SEA ? B.iron_block : B.hull_panel);
    if (a >= -18 && a <= 12 && Math.abs(b) <= 4) for (let y = SEA + 3; y <= SEA + 6; y++) set(y, (Math.abs(b) === 4 || a === -18 || a === 12) ? (y === SEA + 4 || y === SEA + 5 ? B.glass_curtain : B.hull_panel) : (y === SEA + 6 ? B.hull_panel : 0));
    else if (e) set(SEA + 3, B.hull_panel);
    if (a >= -12 && a <= 6 && Math.abs(b) <= 3) for (let y = SEA + 7; y <= SEA + 9; y++) set(y, (Math.abs(b) === 3 || a === -12 || a === 6) ? (y === SEA + 8 ? B.glass_curtain : B.hull_panel) : (y === SEA + 9 ? B.hull_panel : 0));
    if (a >= -10 && a <= -7 && Math.abs(b) <= 1) for (let y = SEA + 10; y <= SEA + 13; y++) set(y, y === SEA + 13 ? B.iron_block : B.container_red);
    return true;
  },
  // ------------------------------------------------------------ stamping, skylines
  stamp_fareast(a, blocks, x0, z0, cols) {
    this._stampColumns(a, blocks, x0, z0, cols, (u, v, x, z, set, get, c) => this.fxColumn(a, u, v, x, z, set, get, c));
    // park trees and the garden's maples and cherries
    const L = { u: 0, v: 0 };
    areaLocal(a, x0 + 8, z0 + 8, L);
    if (L.u > 100) {
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const lot = this.fxLot(Math.floor((L.u - 100) / 64) + di, Math.floor(L.v / 64) + dj);
        for (const [tu, tv, kind] of lot.trees) { const [x, z] = areaToWorld(a, tu, tv); this._growAt(blocks, x0, z0, x, FX.CITY_H, z, kind, ihash(tu, tv, 3, this.seed)); }
      }
    } else if (Math.hypot(L.u - FX.GARDEN.u, L.v - FX.GARDEN.v) < 60) {
      for (let k = 0; k < 8; k++) {
        const an = k * 0.785 + 0.2, tu = Math.round(FX.GARDEN.u + Math.cos(an) * (FX.GARDEN.r + 9)), tv = Math.round(FX.GARDEN.v + Math.sin(an) * (FX.GARDEN.r + 9));
        const [x, z] = areaToWorld(a, tu, tv); this._growAt(blocks, x0, z0, x, FX.TOWN_H, z, k % 2 ? 'maple' : 'blossom', ihash(tu, tv, 4, this.seed));
      }
    }
  },
  top_fareast(a, u, v) {
    if (u * u + v * v > 720 * 720) return null;
    const ru = fxRiverU(v);
    if (u > ru + 42 && u < fxCoastU(v) - 9 && Math.abs(v - FX.RUNWAY.v) > 44) {
      const T = FX.TOWER;
      if (Math.abs(u - T.u) <= 10 && Math.abs(v - T.v) <= 10) return { h: Math.abs(u - T.u) <= 3 && Math.abs(v - T.v) <= 3 ? 250 : FX.CITY_H + 100, layer: LAYER.steel_beam };
      const ku = Math.round((u - 100) / 64), kv = Math.round(v / 64);
      if (Math.abs(u - (100 + 64 * ku)) <= 7 || Math.abs(v - 64 * kv) <= 7) return null;
      const L = this.fxLot(Math.floor((u - 100) / 64), Math.floor(v / 64));
      for (const b of L.b) if (u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1) {
        let top = b.tiers[0].top;
        for (const t of b.tiers) if (u >= b.u0 + t.k && u <= b.u1 - t.k && v >= b.v0 + t.k && v <= b.v1 - t.k) top = t.top;
        return { h: top + 1, layer: b.style === 'glass' ? LAYER.glass_curtain : LAYER.lit_window, facade: true };
      }
      if (L.kind === 'alley') return { h: FX.CITY_H + 12, layer: LAYER.plaster };
      return null;
    }
    const P = FX.PAGODA;
    if (Math.abs(u - P.u) <= 8 && Math.abs(v - P.v) <= 8) return { h: FX.TOWN_H + 36, layer: LAYER.glazed_tile };
    const C = FX.CASTLE;
    if (Math.abs(u - C.u) <= 12 && Math.abs(v - C.v) <= 10) return { h: C.top + 28, layer: LAYER.plaster };
    const d = u - fxWallU(v);
    if (Math.abs(d) <= 3) return { h: Math.floor(fxCrest(v)) + 8, layer: LAYER.stone_bricks };
    return null;
  },
});
// the Far East's maples grow through the shared tree hook
{
  const grow0 = WorldGen.prototype.growAreaTree;
  WorldGen.prototype.growAreaTree = function (t, r, put, blob, trunk) { if (this.fxGrow(t, r, put, blob, trunk)) return true; return grow0.call(this, t, r, put, blob, trunk); };
}

// ---------------------------------------------------------------- neon: sign placements for the main thread (48f_fareast.js)
// Each sign: { p: [x, y, z] centre on the facade, n: [x, z] outward normal, t: [x, z] along the facade, w, h, kind, col, seed }
// kind 'v' vertical banner, 'board' a rooftop board, 'screen' a giant facade screen, 'small' a shop sign.
Object.assign(WorldGen.prototype, {
  fxSignsLot(i, j) {
    const L = this.fxLot(i, j), a = AREA.fareast, out = [];
    if (!a || L.kind === 'none' || L.kind === 'park' || L.kind === 'tower') return out;
    const r = mulberry32(ihash(i, j, 0xfd, this.seed)), H = FX.CITY_H;
    const W = (u, v) => areaToWorld(a, u, v), D = (nu, nv) => [nu * a.dirX - nv * a.dirZ, nu * a.dirZ + nv * a.dirX];
    const faces = (b) => [[b.u1 + 0.5, (b.v0 + b.v1) / 2, 1, 0, b.v1 - b.v0], [b.u0 - 0.5, (b.v0 + b.v1) / 2, -1, 0, b.v1 - b.v0], [(b.u0 + b.u1) / 2, b.v1 + 0.5, 0, 1, b.u1 - b.u0], [(b.u0 + b.u1) / 2, b.v0 - 0.5, 0, -1, b.u1 - b.u0]];
    const push = (u, y, v, nu, nv, w, h, kind) => { const [x, z] = W(u, v), n = D(nu, nv), t = D(-nv, nu); out.push({ p: [x, y, z], n, t, w, h, kind, col: Math.floor(r() * 8), seed: Math.floor(r() * 1e9) }); };
    const C = FX.CROSS;
    if (L.kind === 'alley') {
      const A = FX.ALLEY;
      for (let cu = 0; cu < 9; cu++) for (let cv = 0; cv < 13; cv++) {
        const u0 = A[0] + cu * 16 + 4, v0 = A[2] + cv * 14 + 3;
        if (u0 < L.u0 - 8 || u0 >= L.u1 + 8 || v0 < L.v0 - 8 || v0 >= L.v1 + 8 || u0 > A[1] - 4 || v0 > A[3] - 3) continue;
        const fl = 2 + Math.floor(mulberry32(ihash(cu, cv, 0xfc, this.seed))() * 5);
        push(u0 - 0.6, H + 5.2, v0 + 5 + r() * 2, -1, 0, 3 + r() * 2, 1.2, 'small');
        if (fl >= 3 && r() < 0.8) push(u0 - 1.1, H + 7 + fl * 1.2, v0 + 2 + r() * 6, -1, 0, 1.4, 4 + fl * 1.6, 'v');
      }
      return out;
    }
    for (const b of L.b) {
      const fs = faces(b);
      // giant screens on the faces looking onto the scramble crossing
      for (const [fu, fv, nu, nv, len] of fs) {
        const nearX = Math.hypot(fu + nu * 12 - C.u, fv + nv * 12 - C.v) < 60;
        if (nearX && len > 16) { push(fu + nu * 0.6, H + 14 + r() * 6, fv + nv * 0.6, nu, nv, Math.min(len - 6, 24), 13, 'screen'); if (b.top > H + 60) push(fu + nu * 0.6, H + 34 + r() * 10, fv + nv * 0.6, nu, nv, Math.min(len - 10, 16), 9, 'screen'); }
      }
      // vertical banners down the corners of the street faces
      const nb = b.top > H + 40 ? 3 + Math.floor(r() * 3) : 2 + Math.floor(r() * 2);
      for (let k = 0; k < nb; k++) {
        const [fu, fv, nu, nv, len] = fs[Math.floor(r() * 4)], off = (r() - 0.5) * (len - 6);
        push(fu + (nv ? off : 0) + nu * 0.8, H + 8 + r() * 10, fv + (nu ? off : 0) + nv * 0.8, nu, nv, 2.2, 10 + r() * 14, 'v');
      }
      // a rooftop board on mid-rise buildings
      if (b.top < H + 140 && r() < 0.8) { const [fu, fv, nu, nv, len] = fs[Math.floor(r() * 4)]; push(fu - nu * 3, b.top + 4.5, fv - nv * 3, nu, nv, Math.min(len - 6, 18), 6, 'board'); }
      // shop signs along the ground floor
      for (const [fu, fv, nu, nv, len] of fs) for (let q = 0; q < 2; q++) if (r() < 0.75) push(fu + (nv ? (r() - 0.5) * (len - 8) : 0) + nu * 0.3, H + 5.5, fv + (nu ? (r() - 0.5) * (len - 8) : 0) + nv * 0.3, nu, nv, 4 + r() * 4, 1.4, 'small');
    }
    return out;
  },
  // the lots (i, j) whose centres lie within R of a world point, with their signs
  fxSignLots(x, z, R) {
    const a = AREA.fareast; if (!a) return [];
    buildAreas(this.seed);
    const L = { u: 0, v: 0 }; areaLocal(a, x, z, L);
    const out = [], n = Math.ceil(R / 64) + 1, i0 = Math.floor((L.u - 100) / 64), j0 = Math.floor(L.v / 64);
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      const i = i0 + di, j = j0 + dj, cu = 100 + 64 * i + 32, cv = 64 * j + 32;
      if (Math.hypot(cu - L.u, cv - L.v) > R || i < 0 || i > 8) continue;
      out.push({ key: i + ',' + j, i, j });
    }
    return out;
  },
  // which half of the Far East a point is in: 'Ancient' west of the river, 'Modern' east of it
  fxHalf(x, z) { const a = AREA.fareast; if (!a) return 'Modern'; buildAreas(this.seed); const L = { u: 0, v: 0 }; areaLocal(a, x, z, L); return L.u < fxRiverU(L.v) ? 'Ancient' : 'Modern'; },
});

// ---------------------------------------------------------------- battles and boats
{
  const gu = Math.round(fxWallU(FX.GATE.v)), gv = FX.GATE.v, C = FX.CASTLE, P = FX.PAGODA, X = FX.CROSS, R = FX.RUNWAY;
  const hu = Math.round(fxCoastU(-50)) - 5;
  AREA_STREET_Y.fareast = SEA; // site heights below are above sea level
  AREA_BATTLE.fareast = [
    { name: 'The Great Gate', c: [gu, gv], bases: [[gu - 72, gv], [gu + 72, gv]], pts: [['A', gu - 40, gv + 6], ['B', gu - 14, gv - 4], ['C', gu, gv], ['D', gu + 16, gv + 4], ['E', gu + 42, gv - 4]] },
    { name: 'Castle Hill', c: [C.u, C.v + 10], bases: [[C.u + 6, C.v + 92], [C.u + 70, C.v - 40]], pts: [['A', C.u + 12, C.v + 60], ['B', C.u + 30, C.v + 24], ['C', C.u, C.v], ['D', C.u + 36, C.v - 6], ['E', C.u + 56, C.v - 26]] },
    { name: 'The Pagoda Temple', c: [P.u + 20, P.v], bases: [[P.u + 84, P.v + 8], [P.u - 10, P.v - 60]], pts: [['A', P.u + 58, P.v + 10], ['B', P.u + 40, P.v], ['C', P.u + 12, P.v + 14], ['D', P.u - 4, P.v - 18], ['E', P.u + 10, P.v - 44]] },
    { name: 'The Neon Crossing', c: [X.u, X.v], bases: [[X.u - 64, X.v], [X.u + 64, X.v]], pts: [['A', X.u - 40, X.v], ['B', X.u - 14, X.v - 18], ['C', X.u, X.v], ['D', X.u + 14, X.v + 18], ['E', X.u + 40, X.v]] },
    { name: 'The Harbor Front', c: [hu - 20, -50], bases: [[hu - 6, -150], [hu - 6, 50]], pts: [['A', hu - 4, -120], ['B', hu + 40, -104, 4], ['C', hu - 30, -2], ['D', hu + 40, 0, 4], ['E', hu - 4, 30]] }, // B and D stand on pier decks
    { name: 'The Airport', c: [320, R.v], bases: [[150, R.v + 30], [490, R.v + 30]], pts: [['A', 200, R.v + 30], ['B', 260, R.v], ['C', 320, R.v + 25], ['D', 380, R.v], ['E', 440, R.v + 30]] },
  ];
}
// anchorages for drivable boats: ferries and patrol boats in the bay, boats on the river
{
  const f0 = WorldGen.prototype.areaFleetAnchors;
  WorldGen.prototype.areaFleetAnchors = function (id) {
    if (id !== 'fareast') return f0 ? f0.call(this, id) : [];
    buildAreas(this.seed);
    const a = AREA.fareast;
    const L = [['destroyer', 660, -260, 0, 1], ['transport', 640, 120, 0, -1], ['boat', fxCoastU(-150) + 30, -150, 1, 0], ['boat', fxCoastU(50) + 30, 50, 1, 0], ['boat', fxRiverU(-300), -300, 0, 1], ['boat', fxRiverU(420), 420, 0, -1], ['landingcraft', fxRiverU(-200), -200, 0, 1]];
    return L.map(([kind, u, v, hu, hv]) => { const [x, z] = areaToWorld(a, u, v), hx = hu * a.dirX - hv * a.dirZ, hz = hu * a.dirZ + hv * a.dirX; return { kind, x, z, y: SEA, yaw: Math.atan2(-hx, -hz), dir: [hx, hz], depth: kind === 'boat' || kind === 'landingcraft' ? 5 : 10 }; });
  };
}
