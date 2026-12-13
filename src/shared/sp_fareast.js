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
    // the Peak: a steep green summit behind the city, a road winding up it, mansions and towers on its slopes
    if (Math.hypot(u - FXK.u, v - FXK.v) < FXK.r + 40) h = this.fxPeakShape(x, z, o, u, v, w, h);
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
      // the palace plate and its moat
      const pp = sstep(34, 0, rectDist(u, v, FXP.u0 - 8, FXP.u1 + 8, FXP.v0 - 8, FXP.v1 + 8));
      if (pp > 0) { h = lerp(h, FX.TOWN_H, pp * w); if (pp > 0.6) { urban = Math.max(urban, 0.6); village = 1; } }
      { const md = rectDist(u, v, FXP.u0 - 3, FXP.u1 + 3, FXP.v0 - 3, FXP.v1 + 3); if (md > 0 && md < 5 && !(Math.abs(v - FXP.vc) <= 4 && u > FXP.u1)) { h = FX.TOWN_H - 3; wl = FX.TOWN_H - 1; } }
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
    if (u < ru + 34) { const q = this.fxVillageShape(x, z, u, v, w, h, wl); h = q.h; wl = q.wl; }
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
    if (c.fxPeak) return slope >= 2.2 ? (n2 > 0.1 ? [B.moss_block, B.stone, 1] : [B.stone, 0, 0]) : n1 + n2 * 0.35 > 0.45 ? [B.forest_floor, B.dirt, 3] : n1 < -0.4 ? [B.moss_block, B.dirt, 2] : [B.grass, B.dirt, 3];
    if (c.paddy && c.wl) return [B.mud, B.clay, 2];
    if (c.paddy) return [B.grass, B.dirt, 2];
    if (c.wl && y < c.wl) return [B.gravel, B.clay, 2];
    if (y < SEA - 1) return c.river > 0.3 ? (n1 > 0.2 ? [B.gravel, B.clay, 2] : [B.clay, B.clay, 2]) : [B.sand, B.sand, 3];
    if (c.fxHill) return slope > 1.4 ? [B.moss_block, B.dirt, 2] : [B.grass, B.dirt, 3];
    if (c.urban > 0.5 && c.fxCity) return [B.concrete, B.concrete, 2];
    if (c.urban > 0.5) return n2 > 0.2 ? [B.gravel, B.dirt, 2] : [B.grass, B.dirt, 2];
    if (slope >= 1.6) return n2 > 0.45 && slope < 2.4 ? [B.moss_block, B.stone, 1] : [this.strata(x, y, z, c), 0, 0];
    if (y <= SEA + 1) return [B.sand, B.sand, 3];
    return null;
  },
  // ------------------------------------------------------------ plants
  fxTree(c, r, r2, clearing) {
    if (c.fxPeak) return this.fxPeakTree(c, r, r2);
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
    if (u > FXP.u0 - 8 && u < FXP.u1 + 8 && v > FXP.v0 - 8 && v < FXP.v1 + 8 && this.fxPalace(u, v, set, c, g)) return;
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
  fxCityColumn(u, v, x, z, set, get, c, g, ru) {
    const H = FX.CITY_H, coast = fxCoastU(v);
    if (u > coast - 9) { this.fxHarbor(u, v, coast, set, g); return; }
    if (u < ru + 42) { if (u >= ru + 34) { for (let y = SEA - 6; y <= H; y++) set(y, B.concrete); for (let y = H + 1; y <= H + 4; y++) set(y, 0); if (u <= ru + 35 && (v & 1) === 0) set(H + 1, B.iron_block); if (u >= ru + 40 && ((v % 24) + 24) % 24 === 0) { for (let y = H + 1; y <= H + 5; y++) set(y, B.steel_beam); set(H + 6, B.lamp); } } return; }
    if (Math.hypot(u - FXK.u, v - FXK.v) < FXK.r + 6) { this.fxPeakColumn(u, v, set, c, g); return; }
    const R = FX.RUNWAY;
    if (Math.abs(v - R.v) <= 44) { this.fxRunway(u, v, set, g); return; }
    if (Math.abs(u - FX.HWY.u) <= FX.HWY.half && v > R.v + 44) this.fxHighway(u, v, set);
    if (Math.hypot(u, v) > 686) { set(H, B.grass); return; }
    // streets every 64 m both ways, the main ones wider
    const ku = Math.round((u - 100) / 64), ou = u - (100 + 64 * ku), kv = Math.round(v / 64), ov = v - 64 * kv;
    const rdU = Math.abs(ou) <= 7, rdV = Math.abs(ov) <= 7;
    if (rdU || rdV) { this.fxStreet(u, v, ou, ov, rdU, rdV, ku, kv, set); return; }
    const L = this.fxLot(Math.floor((u - 100) / 64), Math.floor(v / 64));
    if (L.kind === 'none') { set(H, B.concrete); return; }
    if (L.hill) { const d = Math.hypot(u - FXL.hill.u, v - FXL.hill.v); if (d >= 3.2 && ((Math.round(Math.atan2(v - FXL.hill.v, u - FXL.hill.u) * 8) & 7) === 0) && d > 10 && d < 26) set(Math.floor(c.h), B.gravel); this.fxLandmark(L, u, v, set); return; }
    this.fxLotColumn(L, u, v, set);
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
        id = corner || ((y + Math.round(Math.abs(du) + Math.abs(dv))) % 6 === 0) || (y - H) % 12 === 0 ? (Math.floor((y - H) / 14) % 2 ? B.plaster : B.red_wall) : 0;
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
    // the Peak's forest: its slopes are too steep for the shared tree pass, so it is planted here
    { const Lc = { u: 0, v: 0 }; areaLocal(a, x0 + 8, z0 + 8, Lc);
      if (Math.hypot(Lc.u - FXK.u, Lc.v - FXK.v) < FXK.r * 1.25 + 24) {
        for (let gz = Math.floor((z0 - 12) / 8); gz <= Math.floor((z0 + 28) / 8); gz++) for (let gx = Math.floor((x0 - 12) / 8); gx <= Math.floor((x0 + 28) / 8); gx++) {
          const tx = gx * 8 + Math.floor(rand01(gx, 31, gz, this.seed) * 7), tz = gz * 8 + Math.floor(rand01(gx, 32, gz, this.seed) * 7), c = this.col(tx, tz);
          if (!c.fxPeak || c.fxRoad) continue;
          const kind = this.fxPeakTree(c, rand01(gx, 33, gz, this.seed), rand01(gx, 34, gz, this.seed));
          if (kind && kind !== 'bamboo' && rand01(gx, 36, gz, this.seed) < 0.7) this._growAt(blocks, x0, z0, tx, Math.floor(c.h), tz, kind, ihash(gx, 35, gz, this.seed));
        }
      }
    }
    // park trees and the garden's maples and cherries
    const L = { u: 0, v: 0 };
    areaLocal(a, x0 + 8, z0 + 8, L);
    if (L.u > 100) {
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const lot = this.fxLot(Math.floor((L.u - 100) / 64) + di, Math.floor(L.v / 64) + dj);
        for (const [tu, tv, kind] of lot.trees) { const [x, z] = areaToWorld(a, tu, tv); const y = lot.hill ? FX.CITY_H + Math.floor(FXL.hill.h * sstep(FXL.hill.r, 6, Math.hypot(tu - FXL.hill.u, tv - FXL.hill.v))) : FX.CITY_H; this._growAt(blocks, x0, z0, x, y, z, kind, ihash(tu, tv, 3, this.seed)); }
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
    // the Peak's buildings and its summit stand out of the distant rings
    if (Math.hypot(u - FXK.u, v - FXK.v) < FXK.r * 1.25) {
      const du = u - FXK.u, dv = v - FXK.v;
      if (Math.hypot(du, dv - 12) < 3) return { h: FXK.top + 88, layer: LAYER.concrete };
      if (Math.hypot(du, dv - 12) < 8) return { h: FXK.top + 54, layer: LAYER.glass_silver };
      if (Math.abs(du) <= 12 && Math.abs(dv + 4) <= 5) return { h: FXK.top + 14, layer: LAYER.hull_panel };
      for (const b of this.fxPeakPlan().b) if (Math.abs(u - b.u) <= b.hu && Math.abs(v - b.v) <= b.hv) return { h: b.base + b.floors * 4 + 1, layer: BLOCKS[b.mat].layers[2], facade: b.tower };
      return null;
    }
    // the palace halls and walls
    if (u >= FXP.u0 && u <= FXP.u1 && v >= FXP.v0 && v <= FXP.v1) { const ew = Math.min(u - FXP.u0, FXP.u1 - u, v - FXP.v0, FXP.v1 - v); if (ew <= 2) return { h: FX.TOWN_H + 10, layer: LAYER.red_wall }; if (Math.abs(u + 180) <= 18 && Math.abs(v - FXP.vc) <= 12) return { h: FX.TOWN_H + 22, layer: LAYER.imperial_tile }; return null; }
    if (u > ru + 42 && u < fxCoastU(v) - 9 && Math.abs(v - FX.RUNWAY.v) > 44) {
      const T = FX.TOWER;
      if (Math.abs(u - T.u) <= 10 && Math.abs(v - T.v) <= 10) return { h: Math.abs(u - T.u) <= 3 && Math.abs(v - T.v) <= 3 ? 250 : FX.CITY_H + 100, layer: LAYER.steel_beam };
      const ku = Math.round((u - 100) / 64), kv = Math.round(v / 64);
      if (Math.abs(u - (100 + 64 * ku)) <= 7 || Math.abs(v - 64 * kv) <= 7) return null;
      const L = this.fxLot(Math.floor((u - 100) / 64), Math.floor(v / 64));
      let best = null;
      for (const b of L.b) if (u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1 && this.fxIn(b, u - b.cu, v - b.cv, FX.CITY_H + 6) && (!best || b.top > best.top)) best = b;
      if (best) return { h: best.top + 1, layer: BLOCKS[best.main].layers[2], facade: true };
      const uc = (L.u0 + L.u1) / 2, vc = (L.v0 + L.v1) / 2, d = Math.hypot(u - uc, v - vc);
      if (L.pearl && d < 13) return { h: d < 3 ? 245 : FX.CITY_H + 82, layer: LAYER.red_wall };
      if (L.wheel && Math.abs(u - uc) <= 1 && Math.abs(v - vc) < 24) return { h: FX.CITY_H + 29 + Math.sqrt(576 - (v - vc) ** 2), layer: LAYER.steel_beam };
      if (L.hill && d < 3) return { h: FX.CITY_H + FXL.hill.h + 100, layer: LAYER.concrete };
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
    if (!a || L.kind === 'none' || L.kind === 'sky' || L.kind === 'park' || (L.kind === 'landmark' && L.lm !== 'shrine')) return out;
    const r = mulberry32(ihash(i, j, 0xfd, this.seed)), H = FX.CITY_H;
    const W = (u, v) => areaToWorld(a, u, v), D = (nu, nv) => [nu * a.dirX - nv * a.dirZ, nu * a.dirZ + nv * a.dirX];
    const faces = (b) => [[b.u1 + 0.5, (b.v0 + b.v1) / 2, 1, 0, b.v1 - b.v0], [b.u0 - 0.5, (b.v0 + b.v1) / 2, -1, 0, b.v1 - b.v0], [(b.u0 + b.u1) / 2, b.v1 + 0.5, 0, 1, b.u1 - b.u0], [(b.u0 + b.u1) / 2, b.v0 - 0.5, 0, -1, b.u1 - b.u0]];
    // BX: a sign on a building sits on its real facade at that height (round, tapered, twisted and stepped towers sit
    // well inside their bounding box), and is left out where no facade is there, so nothing hangs in the air
    const colC = new Map(), solidAt = (u, v, y) => {
      u = Math.floor(u); v = Math.floor(v); const k = u + ',' + v;
      let c = colC.get(k);
      if (!c) { c = new Set(); const Lq = this.fxLot(Math.floor((u - 100) / 64), Math.floor(v / 64)); try { this.fxLotColumn(Lq, u, v, (yy, id) => { if (id) c.add(yy); else c.delete(yy); }); } catch (e) { /* columns outside a lot */ } colC.set(k, c); }
      return c.has(Math.floor(y));
    };
    const onFace = (b, u, v, y, h, nu, nv) => {
      if (y + h / 2 > b.top + 0.5) return null;
      for (let d = 0; d < 30; d += 0.5) {
        const uu = u - nu * (d + 0.7), vv = v - nv * (d + 0.7), bu = uu - nu * 0.8, bv = vv - nv * 0.8;
        if (solidAt(bu, bv, y) && solidAt(bu, bv, y - h / 2 + 0.5) && solidAt(bu, bv, y + h / 2 - 0.5)) return [uu + nu * 0.4, vv + nv * 0.4];
      }
      return null;
    };
    const push = (u, y, v, nu, nv, w, h, kind, b) => { if (b) { const q = onFace(b, u, v, y, h, nu, nv); if (!q) { r(); r(); return; } u = q[0]; v = q[1]; } const [x, z] = W(u, v), n = D(nu, nv), t = D(-nv, nu); out.push({ p: [x, y, z], n, t, w, h, kind, col: Math.floor(r() * 8), seed: Math.floor(r() * 1e9) }); };
    const C = FX.CROSS, ANY = { top: 1e9 };
    if (L.kind === 'alley') {
      const A = FX.ALLEY;
      for (let cu = 0; cu < 9; cu++) for (let cv = 0; cv < 13; cv++) {
        const u0 = A[0] + cu * 16 + 4, v0 = A[2] + cv * 14 + 3;
        if (u0 < L.u0 - 8 || u0 >= L.u1 + 8 || v0 < L.v0 - 8 || v0 >= L.v1 + 8 || u0 > A[1] - 4 || v0 > A[3] - 3) continue;
        const fl = 2 + Math.floor(mulberry32(ihash(cu, cv, 0xfc, this.seed))() * 5);
        push(u0 - 0.6, H + 5.2, v0 + 5 + r() * 2, -1, 0, 3 + r() * 2, 1.2, 'small', ANY);
        if (fl >= 3 && r() < 0.8) push(u0 - 1.1, H + 7 + fl * 1.2, v0 + 2 + r() * 6, -1, 0, 1.4, 4 + fl * 1.6, 'v', ANY);
      }
      return out;
    }
    for (const b of L.b) {
      const fs = faces(b);
      // BX: towers carry tall vertical advert screens high on their faces and neon banners at street level
      if (L.kind === 'tower') {
        const ns = b.top > H + 80 ? 2 + Math.floor(r() * 2) : 1;
        for (let k = 0; k < ns; k++) { const [fu, fv, nu, nv, len] = fs[Math.floor(r() * 4)]; if (len < 12) continue; const off = (r() - 0.5) * (len - 12), y = H + 20 + r() * Math.max(10, b.top - H - 70); push(fu + (nv ? off : 0) + nu * 0.7, y + 18, fv + (nu ? off : 0) + nv * 0.7, nu, nv, 7 + r() * 4, 22 + r() * 18, r() < 0.5 ? 'screen' : 'v', b); }
      }
      // giant screens on the faces looking onto the scramble crossing
      for (const [fu, fv, nu, nv, len] of fs) {
        const nearX = Math.hypot(fu + nu * 12 - C.u, fv + nv * 12 - C.v) < 60;
        if (nearX && len > 16) { push(fu + nu * 0.6, H + 14 + r() * 6, fv + nv * 0.6, nu, nv, Math.min(len - 6, 24), 13, 'screen', b); if (b.top > H + 60) push(fu + nu * 0.6, H + 34 + r() * 10, fv + nv * 0.6, nu, nv, Math.min(len - 10, 16), 9, 'screen', b); }
      }
      // vertical banners down the corners of the street faces
      const nb = b.top > H + 40 ? 3 + Math.floor(r() * 3) : 2 + Math.floor(r() * 2);
      for (let k = 0; k < nb; k++) {
        const [fu, fv, nu, nv, len] = fs[Math.floor(r() * 4)], off = (r() - 0.5) * (len - 6);
        push(fu + (nv ? off : 0) + nu * 0.8, H + 8 + r() * 10, fv + (nu ? off : 0) + nv * 0.8, nu, nv, 2.2, 10 + r() * 14, 'v', b);
      }
      // a rooftop board on mid-rise buildings
      if (b.top < H + 140 && r() < 0.8) { const [fu, fv, nu, nv, len] = fs[Math.floor(r() * 4)]; push(fu - nu * 3, b.top + 4.5, fv - nv * 3, nu, nv, Math.min(len - 6, 18), 6, 'board'); }
      // shop signs along the ground floor
      for (const [fu, fv, nu, nv, len] of fs) for (let q = 0; q < 2; q++) if (r() < 0.75) push(fu + (nv ? (r() - 0.5) * (len - 8) : 0) + nu * 0.3, H + 5.5, fv + (nu ? (r() - 0.5) * (len - 8) : 0) + nv * 0.3, nu, nv, 4 + r() * 4, 1.4, 'small', b);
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
  // BX: the area's frame for main thread scenery (air traffic): world to local and back, and the frame's axis
  fxFrame() { const a = AREA.fareast; if (!a) return null; buildAreas(this.seed); return { dirX: a.dirX, dirZ: a.dirZ }; },
  fxToWorld(u, v) { buildAreas(this.seed); return areaToWorld(AREA.fareast, u, v); },
  fxToLocal(x, z) { buildAreas(this.seed); const L = { u: 0, v: 0 }; areaLocal(AREA.fareast, x, z, L); return L; },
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

// ---------------------------------------------------------------- Lumen Bay, varied: districts, tower types and landmarks
// Every lot is one of: a tower (rectangular, round, octagonal, triangular, cross shaped, twisted or tapered, with
// setbacks and a crown), residential slabs, shop houses round a market court, a temple, a park or plaza, the neon
// alleys, or a landmark. Districts: supertalls round the financial core, mid-rise neon blocks round the crossing,
// the old market quarter by the river, the harbor front skyline. Landmarks (invented names, original forms in the
// spirit of the great Asian skylines): the Opener (a supertall with a trapezoid opening in its crown), the
// Lotus Stack (eight flared segments stacked like a pagoda), the Twin Lanterns (twin towers with a sky bridge),
// the Strait Bank (a tower behind exposed diagonal bracing), the Pearl Spire (spheres on three legs), the Sky
// Lantern (a red and white lattice tower), the Hill Tower (a needle on a park hill), the Harbor Wheel, and the
// Gate of Ten Thousand Lanterns before a city temple.
const FXL = {
  opener: { u: 330, v: 96 }, stack: { u: 268, v: 160 }, twins: { u: 396, v: 160 }, bank: { u: 520, v: -40 },
  pearl: { u: 520, v: 224 }, wheel: { u: 516, v: 96 }, hill: { u: -99999, v: 0, r: 30, h: 22 }, temple: { u: 196, v: -160 },
};
// the palace of the old capital: red walls, yellow tiled roofs, halls on white terraces, gate facing the river
const FXP = { u0: -252, u1: -120, v0: 232, v1: 330, vc: 281 };
const FX_GLASS = () => [B.glass_curtain, B.glass_gold, B.glass_teal, B.glass_silver];
function fxLotIJ(u, v) { return [Math.floor((u - 100) / 64), Math.floor(v / 64)]; }
function fxDistrict(uc, vc) {
  if (vc > -330 && vc < -100 && uc < 260) return 'market';
  if (Math.hypot(uc - 330, vc - 110) < 150) return 'fin';
  if (Math.hypot(uc - FX.CROSS.u, vc - FX.CROSS.v) < 100) return 'neon';
  if (uc > fxCoastU(vc) - 110) return 'water';
  return 'res';
}

Object.assign(WorldGen.prototype, {
  fxLot(i, j) {
    const key = 'fx' + i + ',' + j;
    let L = this.structCache.get(key);
    if (L) return L;
    const u0 = 100 + 64 * i + 8, u1 = 100 + 64 * (i + 1) - 8, v0 = 64 * j + 8, v1 = 64 * (j + 1) - 8;
    L = { i, j, u0, u1, v0, v1, kind: 'none', b: [], trees: [] };
    const A = FX.ALLEY, T = FX.TOWER;
    const ok = u0 > Math.max(fxRiverU(v0), fxRiverU(v1), fxRiverU((v0 + v1) / 2)) + 42 && u1 < Math.min(fxCoastU(v0), fxCoastU(v1)) - 14 && Math.hypot(Math.max(Math.abs(u0), Math.abs(u1)), Math.max(Math.abs(v0), Math.abs(v1))) < 700 && Math.abs((v0 + v1) / 2 - FX.RUNWAY.v) > 70 && Math.hypot((u0 + u1) / 2 - FXK.u, (v0 + v1) / 2 - FXK.v) > FXK.r + 34;
    if (!ok) { this.structCache.set(key, L); return L; }
    const r = mulberry32(ihash(i, j, 0xfa, this.seed));
    const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, H = FX.CITY_H, dist = fxDistrict(uc, vc);
    L.district = dist;
    const isLot = (p) => p.u > u0 - 8 && p.u < u1 + 8 && p.v > v0 - 8 && p.v < v1 + 8;
    let lm = null;
    for (const k in FXL) if (isLot(FXL[k])) lm = k;
    if (T.u > u0 && T.u < u1 && T.v > v0 && T.v < v1) L.kind = 'sky'; // BX: the supertall's own lot (was 'tower', which also emptied every ordinary tower lot)
    else if (u1 > A[0] && u0 < A[1] && v1 > A[2] && v0 < A[3]) L.kind = 'alley';
    else if (lm) { L.kind = 'landmark'; L.lm = lm; this.fxLandmarkLot(L, lm, r); }
    else {
      // an archetype that differs from the lots to the west and south
      const arch = { fin: ['tower', 'tower', 'tower', 'tower', 'tower', 'plaza'], water: ['tower', 'tower', 'slab', 'plaza', 'tower'], neon: ['mid', 'mid', 'tower', 'mid'], market: ['shops', 'shops', 'shops', 'temple', 'park'], res: ['slab', 'cross', 'tower', 'slab', 'park', 'mid', 'cross'] }[dist];
      const pick = (a, b) => arch[ihash(a, b, 0xf9, this.seed) % arch.length];
      let kind = pick(i, j);
      const ci = Math.round((FX.CROSS.u - 100) / 64), cj = Math.round(FX.CROSS.v / 64);
      if ((i === ci || i === ci - 1) && (j === cj || j === cj - 1)) { L.kind = 'mid'; L.cross = true; this.fxFillLot(L, 'mid', 'neon', r); this.structCache.set(key, L); return L; }
      if (kind !== 'tower' && (kind === pick(i - 1, j) || kind === pick(i, j - 1))) kind = arch[(arch.indexOf(kind) + 1 + (ihash(i, j, 0xf8, this.seed) % (arch.length - 1))) % arch.length];
      L.kind = kind;
      this.fxFillLot(L, kind, dist, r);
    }
    this.structCache.set(key, L);
    return L;
  },
  // a building record: a footprint shape round (cu, cv) with half sizes, profile changes with height, a facade, a crown
  fxMk(L, o) {
    const b = Object.assign({ shape: 'rect', taper: 0, twist: 0, tiers: [], fac: 'curtain', main: B.glass_curtain, band: B.steel_beam, fins: false, crown: 'flat', w: 4 }, o);
    b.u0 = Math.floor(b.cu - b.hu - 1); b.u1 = Math.ceil(b.cu + b.hu + 1); b.v0 = Math.floor(b.cv - b.hv - 1); b.v1 = Math.ceil(b.cv + b.hv + 1);
    b.lit = ihash(L.i * 7 + L.b.length, L.j, 0xfb, this.seed);
    L.b.push(b);
    return b;
  },
  fxFillLot(L, kind, dist, r) {
    const H = FX.CITY_H, uc = (L.u0 + L.u1) / 2, vc = (L.v0 + L.v1) / 2, maxF = Math.floor((244 - H) / 4);
    const G = FX_GLASS(), pick = (a) => a[Math.floor(r() * a.length)];
    if (kind === 'park' || kind === 'plaza') {
      L.plaza = kind === 'plaza';
      const n = kind === 'park' ? 12 : 5;
      for (let k = 0; k < n; k++) { const a = r() * 6.283, d = 8 + r() * 14; L.trees.push([Math.round(uc + Math.cos(a) * d), Math.round(vc + Math.sin(a) * d), r() < 0.5 ? 'blossom' : r() < 0.6 ? 'maple' : 'oak']); }
      return;
    }
    if (kind === 'tower') {
      const tall = dist === 'fin' ? 0.75 + r() * 0.25 : dist === 'water' ? 0.4 + r() * 0.45 : 0.3 + r() * 0.4;
      const floors = Math.min(maxF, Math.round(maxF * tall));
      const shape = pick(['rect', 'rect', 'round', 'oct', 'tri', 'twist', 'taper', 'cross']);
      const hs = 13 + Math.floor(r() * 8);
      const fac = pick(['curtain', 'led', 'led', 'panel', 'granite', 'led', 'fins']); // BX: neon-noir: more towers banded in light
      const b = this.fxMk(L, { shape: shape === 'taper' ? 'rect' : shape, cu: uc, cv: vc, hu: hs, hv: shape === 'rect' ? hs - Math.floor(r() * 6) : hs, top: H + floors * 4, fac, main: fac === 'granite' ? pick([B.slate, B.basalt, B.red_granite]) : fac === 'panel' ? pick([B.plaster, B.hull_panel, B.pale_sandstone]) : pick(G), crown: pick(['spire', 'heli', 'jade', 'led', 'frame', 'pyramid', 'dome', 'masts', 'flat']) });
      if (b.fac !== 'granite' && r() < 0.6) b.main = B.glass_noir; // BX: smoked black glass on most towers
      if (b.crown === 'flat' && r() < 0.5) b.crown = 'led';
      if (shape === 'taper') b.taper = (hs - 7) / (floors * 4);
      if (shape === 'twist') b.twist = (0.5 + r() * 0.6) / (floors * 4);
      if (shape === 'cross') b.w = 5 + Math.floor(r() * 3);
      if ((shape === 'rect' || shape === 'round' || shape === 'oct') && floors > 20) { b.tiers.push({ y: H + Math.round(floors * (0.45 + r() * 0.2)) * 4, ins: 2 + Math.floor(r() * 3) }); if (r() < 0.5) b.tiers.push({ y: H + Math.round(floors * 0.82) * 4, ins: 2 + Math.floor(r() * 2) }); }
      // a podium under towers in the core
      if (dist === 'fin' || dist === 'water') this.fxMk(L, { cu: uc, cv: vc, hu: 22, hv: 22, top: H + 8 + Math.floor(r() * 2) * 4, fac: 'granite', main: pick([B.stone_bricks, B.slate, B.pale_sandstone, B.concrete]), crown: 'flat', podium: true });
      return;
    }
    if (kind === 'slab') {
      // two residential slabs with balcony bands, set at right angles or side by side
      const along = r() < 0.5, mat = pick([B.plaster, B.pale_sandstone, B.terracotta, B.hull_panel, B.clay_bricks]);
      for (const off of [-12, 12]) {
        const floors = 8 + Math.floor(r() * 20);
        this.fxMk(L, { cu: uc + (along ? off : 0), cv: vc + (along ? 0 : off), hu: along ? 6 : 20, hv: along ? 20 : 6, top: H + floors * 4, fac: 'resi', main: mat, crown: r() < 0.5 ? 'box' : 'flat' });
      }
      return;
    }
    if (kind === 'cross') {
      // a cruciform residential point tower on a podium
      const floors = 18 + Math.floor(r() * 22);
      this.fxMk(L, { shape: 'cross', cu: uc, cv: vc, hu: 15, hv: 15, w: 5, top: H + Math.min(maxF, floors) * 4, fac: 'resi', main: pick([B.plaster, B.pale_sandstone, B.hull_panel]), crown: 'box' });
      this.fxMk(L, { cu: uc, cv: vc, hu: 22, hv: 22, top: H + 8, fac: 'panel', main: B.concrete, crown: 'flat', podium: true });
      return;
    }
    if (kind === 'mid') {
      // two or three mid-rise blocks of different heights and skins
      const n = 2 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) {
        const w = (L.u1 - L.u0) / n, cu = L.u0 + w * (k + 0.5);
        const fac = L.cross ? pick(['led', 'led', 'granite', 'panel']) : pick(['led', 'panel', 'granite', 'curtain', 'resi']);
        this.fxMk(L, { cu, cv: vc + (r() - 0.5) * 6, hu: Math.floor(w / 2) - 2, hv: 14 + Math.floor(r() * 7), top: H + (5 + Math.floor(r() * 12)) * 4, fac, main: fac === 'granite' ? pick([B.slate, B.brick, B.red_granite]) : fac === 'panel' || fac === 'resi' ? pick([B.plaster, B.hull_panel, B.terracotta, B.verdigris]) : pick(G), crown: pick(['flat', 'box', 'led', 'heli']) });
      }
      return;
    }
    if (kind === 'shops') {
      // shop houses along the four street faces: narrow fronts, three to five storeys, arcades, mixed colours
      const P = [B.plaster, B.pale_sandstone, B.terracotta, B.clay_bricks, B.verdigris, B.hull_panel, B.red_wall, B.brick];
      for (const side of [0, 1, 2, 3]) {
        let at = side < 2 ? L.v0 : L.u0;
        const end = side < 2 ? L.v1 : L.u1;
        while (at < end - 5) {
          const w = Math.min(end - at, 6 + Math.floor(r() * 4)), dep = 11;
          const c0 = at + w / 2 - 0.5;
          const o = side === 0 ? { cu: L.u0 + dep / 2, cv: c0, hu: dep / 2 - 0.5, hv: w / 2 - 0.5 } : side === 1 ? { cu: L.u1 - dep / 2, cv: c0, hu: dep / 2 - 0.5, hv: w / 2 - 0.5 } : side === 2 ? { cu: c0, cv: L.v0 + dep / 2, hu: w / 2 - 0.5, hv: dep / 2 - 0.5 } : { cu: c0, cv: L.v1 - dep / 2, hu: w / 2 - 0.5, hv: dep / 2 - 0.5 };
          if (side >= 2 && (at < L.u0 + dep || at + w > L.u1 - dep)) { at += w; continue; }
          this.fxMk(L, Object.assign(o, { top: H + (3 + Math.floor(r() * 3)) * 4, fac: 'shop', main: P[Math.floor(r() * P.length)], crown: r() < 0.3 ? 'eaves' : 'flat', face: side }));
          at += w;
        }
      }
      L.market = true;
      return;
    }
    if (kind === 'temple') { L.kind = 'landmark'; L.lm = 'shrine'; this.fxLandmarkLot(L, 'shrine', r); }
  },
  fxLandmarkLot(L, lm, r) {
    const H = FX.CITY_H, uc = (L.u0 + L.u1) / 2, vc = (L.v0 + L.v1) / 2;
    if (lm === 'opener') this.fxMk(L, { cu: uc, cv: vc, hu: 20, hv: 20, taper: 11 / (246 - H), top: 246, fac: 'fins', main: B.glass_silver, crown: 'flat', opener: true });
    if (lm === 'stack') this.fxMk(L, { cu: uc, cv: vc, hu: 15, hv: 15, top: 244, fac: 'curtain', main: B.glass_teal, crown: 'spire', stack: true });
    if (lm === 'twins') { for (const s of [-14, 14]) this.fxMk(L, { shape: 'oct', cu: uc + s, cv: vc, hu: 9, hv: 9, top: 236, fac: 'fins', main: B.glass_silver, crown: 'spire', twin: true, tiers: [{ y: H + 112, ins: 1 }, { y: H + 136, ins: 1 }, { y: H + 148, ins: 1 }] }); L.bridge = true; }
    if (lm === 'bank') this.fxMk(L, { cu: uc, cv: vc, hu: 16, hv: 12, top: 222, fac: 'brace', main: B.glass_silver, crown: 'masts' });
    if (lm === 'shrine') { L.shrine = true; for (let k = 0; k < 10; k++) { const side = k % 2 ? 1 : -1; L.trees.push([Math.round(uc + side * (16 + r() * 6)), Math.round(vc - 14 + r() * 32), r() < 0.6 ? 'blossom' : 'maple']); } }
    if (lm === 'temple') L.shrine = true;
    if (lm === 'pearl') L.pearl = true;
    if (lm === 'wheel') L.wheel = true;
    if (lm === 'hill') { L.hill = true; for (let k = 0; k < 16; k++) { const a = r() * 6.283, d = 12 + r() * 14; L.trees.push([Math.round(uc + Math.cos(a) * d), Math.round(vc + Math.sin(a) * d), r() < 0.5 ? 'blossom' : 'pine']); } }
  },
  // is (du, dv) inside building b at height y
  fxPalace(u, v, set, c, g) {
    const P = FXP, H = FX.TOWN_H, dv = v - P.vc;
    const inside = u >= P.u0 && u <= P.u1 && v >= P.v0 && v <= P.v1;
    const md = rectDist(u, v, P.u0, P.u1, P.v0, P.v1);
    // the bridge over the moat to the gate
    if (Math.abs(dv) <= 4 && u > P.u1 && u <= P.u1 + 8) { set(H, B.pale_sandstone); for (let y = H - 2; y < H; y++) set(y, B.stone_bricks); if (Math.abs(dv) === 4) set(H + 1, B.plaster); return true; }
    if (!inside) return false;
    const ew = Math.min(u - P.u0, P.u1 - u, v - P.v0, P.v1 - v);
    // the wall: red, three thick, a yellow tiled coping; corner pavilions; the gate tower on the river side
    if (ew <= 2) {
      const gate = u >= P.u1 - 2 && Math.abs(dv) <= 14;
      for (let y = H; y <= H + 8; y++) set(y, gate && Math.abs(dv) <= 3 && y <= H + 6 && y > H ? 0 : (y === H ? B.stone_bricks : B.red_wall));
      if (!gate) { set(H + 9, B.imperial_tile); if (ew === 1) set(H + 10, B.imperial_tile); }
      const corner = (u - P.u0 <= 6 || P.u1 - u <= 6) && (v - P.v0 <= 6 || P.v1 - v <= 6);
      if (corner) { const cu = u - P.u0 <= 6 ? P.u0 + 3 : P.u1 - 3, cv = v - P.v0 <= 6 ? P.v0 + 3 : P.v1 - 3; this.fxRoof(u - cu, v - cv, 5, 5, H + 10, set, B.imperial_tile, 0.9, B.gold_leaf); }
      if (gate) this.fxPalaceGate(u, dv, set, H);
      return true;
    }
    if (u >= P.u1 - 6 && Math.abs(dv) <= 14) { this.fxPalaceGate(u, dv, set, H); return true; }
    // courts: pale stone paving with a straight axis of white stone
    set(H, Math.abs(dv) <= 3 ? B.plaster : ((u + v) & 7) === 0 ? B.stone_bricks : B.pale_sandstone);
    for (let y = H + 1; y <= H + 26; y++) set(y, 0);
    // the great hall on a three tier white terrace, and a second hall behind it
    for (const [hu0, HU, HV, tiers] of [[-180, 20, 14, 3], [-226, 13, 10, 2]]) {
      const du = u - hu0, au = Math.abs(du), av = Math.abs(dv);
      if (au > HU + 6 || av > HV + 6) continue;
      let top = H;
      for (let t = 0; t < tiers; t++) { const e = 6 - t * 2; if (au <= HU + e && av <= HV + e) { top = H + 1 + t * 2; set(top - 1, B.plaster); set(top, B.plaster); if ((au === HU + e || av === HV + e) && ((u + v) & 1)) set(top + 1, B.plaster); } }
      const WU = HU - 4, WV = HV - 4;
      if (au <= WU && av <= WV) {
        const e = au === WU || av === WV;
        for (let y = top + 1; y <= top + 10; y++) set(y, e ? (((au + av) % 3 === 0) || (au === WU && av === WV) ? B.lacquer_wood : (y >= top + 7 ? B.shoji : (au === WU && du > 0 && av <= 2 && y <= top + 5 ? 0 : B.red_wall))) : 0);
        if (!e && au <= 1 && av <= 2) { set(top + 1, B.gold_leaf); set(top + 2, B.gold_leaf); }
        if (!e && au === WU - 2 && (av & 3) === 0) set(top + 1, B.lamp);
      }
      // a double roof: a lower skirt of eaves, then the upper hip
      if (au <= WU + 3 && av <= WV + 3 && !(au <= WU - 1 && av <= WV - 1)) set(top + 11 + (au > WU + 1 || av > WV + 1 ? 0 : 1), B.imperial_tile);
      if (au <= WU && av <= WV && (au === WU || av === WV)) for (let y = top + 11; y <= top + 13; y++) set(y, B.red_wall);
      this.fxRoof(du, dv, WU + 1, WV + 1, top + 14, set, B.imperial_tile, 0.7, B.gold_leaf);
      return true;
    }
    // long side halls along the north and south walls
    if (Math.abs(dv) >= 34 && Math.abs(dv) <= 44 && u > P.u0 + 10 && u < P.u1 - 16) {
      const e = Math.abs(dv) === 34 || Math.abs(dv) === 44 || u === P.u0 + 11 || u === P.u1 - 17;
      for (let y = H + 1; y <= H + 6; y++) set(y, e ? ((u % 4 === 0) ? B.lacquer_wood : y >= H + 4 ? B.shoji : B.red_wall) : 0);
      this.fxRoof(u - ((P.u0 + P.u1 - 6) / 2 | 0), Math.abs(dv) - 39, ((P.u1 - P.u0 - 26) / 2 | 0) + 1, 6, H + 7, set, B.imperial_tile, 0.6, null);
      return true;
    }
    // bronze lions and lanterns along the axis
    if (Math.abs(dv) === 6 && ((u + 300) % 14) === 0) { set(H + 1, B.stone_bricks); set(H + 2, B.iron_block); set(H + 3, B.lamp); }
    return true;
  },
  fxPalaceGate(u, dv, set, H) {
    const P = FXP, du = u - (P.u1 - 2), av = Math.abs(dv);
    // the gate tower: a red mass with three arches, a double eaved hall on top
    if (Math.abs(du) <= 4 && av <= 14) {
      for (let y = H; y <= H + 10; y++) set(y, y === H ? B.stone_bricks : ((av <= 2 || (av >= 7 && av <= 9)) && y <= H + 6 && y > H ? 0 : B.red_wall));
      set(H + 11, B.plaster);
      if (Math.abs(du) <= 3 && av <= 12) for (let y = H + 12; y <= H + 17; y++) set(y, (Math.abs(du) === 3 || av === 12) ? ((av % 3 === 0) ? B.lacquer_wood : y >= H + 15 ? B.shoji : B.red_wall) : 0);
      this.fxRoof(du, dv, 6, 16, H + 18, set, B.imperial_tile, 0.7, B.gold_leaf);
    }
    if (du <= 4 && Math.abs(du) > 4 && av <= 14) return;
  },
  fxIn(b, du, dv, y) {
    if (y > b.top) return false;
    let ins = 0; for (const t of b.tiers) if (y > t.y) ins += t.ins;
    const k = ins + (y - FX.CITY_H) * b.taper;
    let hu = b.hu - k, hv = b.hv - k;
    if (b.stack) {
      // the Lotus Stack: a podium, then eight segments that flare outward as they rise
      if (y <= FX.CITY_H + 24) { hu = hv = 18; }
      else { const s = (y - FX.CITY_H - 24) % 18; hu = hv = 11 + Math.floor(s / 5); if (y > FX.CITY_H + 24 + 8 * 18) hu = hv = 6; }
    }
    if (b.opener && y > b.top - 40 && y < b.top - 8) {
      // the opening through the crown, widening upward, the tower's sides left standing round it
      const wgt = Math.min(hu - 3, 3 + (y - (b.top - 40)) * 0.16);
      if (Math.abs(du) < wgt) return false;
    }
    switch (b.shape) {
      case 'round': return du * du + dv * dv <= (hu + 0.45) * (hu + 0.45);
      case 'oct': return Math.abs(du) <= hu && Math.abs(dv) <= hv && Math.abs(du) + Math.abs(dv) <= (hu + hv) * 0.72;
      case 'tri': return dv >= -hv * 0.55 && dv <= hv - 1.6 * Math.abs(du) * hv / hu;
      case 'cross': return (Math.abs(du) <= b.w && Math.abs(dv) <= hv) || (Math.abs(dv) <= b.w && Math.abs(du) <= hu);
      case 'twist': { const a = (y - FX.CITY_H) * b.twist, c = Math.cos(a), s = Math.sin(a), x = du * c - dv * s, z = du * s + dv * c; return Math.abs(x) <= hu * 0.86 && Math.abs(z) <= hv * 0.86; }
      default: return Math.abs(du) <= hu && Math.abs(dv) <= hv;
    }
  },
  // one facade voxel
  fxFace(b, du, dv, y) {
    const fy = y - FX.CITY_H, p = (Math.abs(du) >= Math.abs(dv) ? dv : du) | 0, ap = Math.abs(p);
    const lit = rand01(Math.floor(fy / 4), b.lit & 1023, 77, this.seed) < 0.5;
    switch (b.fac) {
      case 'curtain': return fy % 4 === 0 ? (fy % 16 === 0 ? b.band : b.main) : (lit && fy % 4 === 2 && (ap & 3) === 1 ? B.lit_window : b.main);
      case 'fins': return (ap % 3 === 0) ? B.hull_panel : fy % 12 === 0 ? B.steel_beam : (lit && fy % 4 === 2 && (ap % 3) === 1 ? B.lit_window : b.main);
      case 'panel': return (fy % 4 === 2 || fy % 4 === 3) ? (lit ? B.lit_window : B.glass_curtain) : b.main;
      case 'granite': return (fy % 4 === 2 && ap % 3 !== 0) ? (lit ? B.lit_window : B.glass_curtain) : b.main;
      case 'led': return fy % 4 === 0 ? B.led_band : (lit && (ap & 1) ? B.lit_window : B.glass_curtain);
      case 'resi': return fy % 4 === 1 ? B.concrete : (fy % 4 === 2 && ap % 4 !== 0 ? (lit ? B.lit_window : B.glass_curtain) : b.main);
      case 'shop': return fy <= 4 ? (fy === 4 ? b.main : 0) : (fy % 4 === 2 && ap % 3 === 1 ? (lit ? B.lit_window : B.shoji) : b.main);
      case 'brace': {
        // exposed bracing: a diagonal cross on every face in 36 m modules, a heavy beam at each module line
        const m = fy % 36, side = Math.abs(du) >= Math.abs(dv) ? b.hv : b.hu, line = side * (1 - 2 * Math.abs(m / 36 - 0.5));
        if (m === 0 || Math.abs(ap - line) < 0.9) return B.steel_beam;
        if (ap >= side - 0.5) return B.hull_panel;
        return lit && fy % 4 === 2 ? B.lit_window : b.main;
      }
    }
    return b.main;
  },
  fxTower(b, u, v, set) {
    const du = u - b.cu, dv = v - b.cv, H = FX.CITY_H;
    if (!this.fxIn(b, du, dv, H + 1) && !b.opener && !b.stack && b.taper === 0 && !b.twist) return false;
    let any = false;
    for (let y = H + 1; y <= b.top; y++) {
      if (!this.fxIn(b, du, dv, y)) continue;
      any = true;
      const roof = !this.fxIn(b, du, dv, y + 1);
      const edge = !this.fxIn(b, du + 1, dv, y) || !this.fxIn(b, du - 1, dv, y) || !this.fxIn(b, du, dv + 1, y) || !this.fxIn(b, du, dv - 1, y);
      if (roof) set(y, edge && b.stack ? B.jade_tile : B.concrete);
      else if (edge) {
        let id = this.fxFace(b, du, dv, y);
        // the Lotus Stack's segment lips, the lobby glass
        if (b.stack && y > H + 24 && (y - H - 24) % 18 === 0) id = B.gold_leaf;
        if (y <= H + 4 && !b.podium && b.fac !== 'shop') id = y === H + 4 ? B.concrete : ((Math.abs(du) < 1.5 || Math.abs(dv) < 1.5) && y <= H + 3 ? 0 : B.glass_curtain);
        set(y, id);
      } else if (y === H + 4 && b.fac === 'shop') set(y, B.oak_planks);
    }
    if (any) set(H, B.concrete);
    if (any) this.fxCrown2(b, du, dv, set);
    return any;
  },
  fxCrown2(b, du, dv, set) {
    const top = b.top, room = 252 - top, au = Math.abs(du), av = Math.abs(dv);
    if (room < 2 || !this.fxIn(b, du, dv, top)) return;
    const edge = !this.fxIn(b, du + 1, dv, top) || !this.fxIn(b, du - 1, dv, top) || !this.fxIn(b, du, dv + 1, top) || !this.fxIn(b, du, dv - 1, top);
    switch (b.crown) {
      case 'spire': if (au < 1 && av < 1) { const h = Math.min(room - 1, b.twin ? 16 : 22); for (let y = top + 1; y < top + h; y++) set(y, b.twin ? B.hull_panel : B.steel_beam); set(top + h, B.lamp); } else if (b.twin && au <= 2 && av <= 2) for (let y = top + 1; y <= top + 6; y++) set(y, au + av <= 3 ? B.hull_panel : 0); break;
      case 'heli': { const r = Math.hypot(du, dv); if (Math.abs(r - 6) < 0.6 || (au <= 2 && (dv === 0 || (au === 2 && av <= 3)))) set(top, B.paint); if (Math.abs(r - 8) < 0.5 && ((Math.round(Math.atan2(dv, du) * 4) & 1) === 0)) set(top + 1, B.lamp); break; }
      case 'jade': if (room > 10) this.fxRoof(Math.round(du), Math.round(dv), Math.ceil(b.hu) + 1, Math.ceil(b.hv) + 1, top + 1, set, B.jade_tile, 0.45, B.gold_leaf); break;
      case 'led': if (edge && room > 6) for (let y = top + 1; y <= top + 5; y++) set(y, y % 2 ? B.led_band : 0); break;
      case 'frame': if (edge && room > 10 && ((Math.round(du + dv) & 3) === 0)) for (let y = top + 1; y <= top + 8; y++) set(y, B.steel_beam); else if (edge && room > 10) set(top + 8, B.steel_beam); break;
      case 'pyramid': { const k = Math.min(Math.ceil(b.hu) - au, Math.ceil(b.hv) - av); if (k >= 0 && room > 12) for (let y = top + 1; y <= top + Math.min(10, Math.floor(k * 0.8)); y++) set(y, y === top + Math.floor(k * 0.8) ? b.main : 0); if (k >= 0 && room > 12) set(top + Math.min(10, Math.floor(k * 0.8)), b.main); break; }
      case 'dome': { const R = Math.min(b.hu, b.hv) * 0.8, d = Math.hypot(du, dv); if (d < R && room > R) { const yy = top + Math.round(Math.sqrt(R * R - d * d) * 0.7); for (let y = Math.max(top + 1, yy - 1); y <= yy; y++) set(y, B.glass_silver); } break; }
      case 'masts': if ((Math.abs(du - b.hu * 0.6) < 0.6 || Math.abs(du + b.hu * 0.6) < 0.6) && av < 0.6) { const h = Math.min(room - 1, 18); for (let y = top + 1; y < top + h; y++) set(y, B.steel_beam); set(top + h, B.lamp); } break;
      case 'box': if (au <= 4 && av <= 3 && room > 4) for (let y = top + 1; y <= top + 3; y++) set(y, au === 4 || av === 3 ? B.concrete : 0); if (au <= 4 && av <= 3 && room > 4) set(top + 3, B.concrete); break;
      case 'eaves': { if (room > 4) this.fxRoof(Math.round(du), Math.round(dv), Math.ceil(b.hu) + 1, Math.ceil(b.hv) + 1, top + 1, set, B.glazed_tile, 0.5, null); break; }
      default: if (edge) set(top + 1, B.concrete);
    }
  },
  // the lot writer: towers and blocks, plazas, the market court, landmarks
  fxLotColumn(L, u, v, set) {
    const H = FX.CITY_H;
    set(H, L.plaza ? (((u ^ v) & 3) === 0 ? B.pale_sandstone : B.stone_bricks) : B.concrete);
    if (L.kind === 'sky') { this.fxSkyTower(u, v, set); return; }
    if (L.kind === 'alley') { this.fxAlley(u, v, set); return; }
    if (L.kind === 'park') { set(H, ((u + v) % 9) === 0 ? B.gravel : B.grass); return; }
    if (L.plaza) {
      const uc = (L.u0 + L.u1) / 2, vc = (L.v0 + L.v1) / 2, d = Math.hypot(u - uc, v - vc);
      if (d < 7) { set(H, d > 6 ? B.stone_bricks : B.water); if (d > 6) set(H + 1, B.stone_bricks); if (d < 1) { for (let y = H + 1; y <= H + 5; y++) set(y, B.gold_leaf); } }
      return;
    }
    if (L.kind === 'landmark') { if (this.fxLandmark(L, u, v, set)) return; }
    for (const b of L.b) if (u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1 && this.fxTower(b, u, v, set)) return;
    if (L.market) {
      // the market court: rows of stalls under red and thatch awnings
      const pu = ((u - L.u0) % 6 + 6) % 6, pv = ((v - L.v0) % 5 + 5) % 5;
      if (u > L.u0 + 13 && u < L.u1 - 13 && v > L.v0 + 13 && v < L.v1 - 13 && pu < 4 && pv < 3) { if ((pu === 0 || pu === 3) && (pv === 0 || pv === 2)) { set(H + 1, B.oak_log); set(H + 2, B.oak_log); } if (pv === 1 && pu > 0 && pu < 3) set(H + 1, B.oak_planks); set(H + 3, ((u >> 2) + (v >> 2)) & 1 ? B.red_wall : B.thatch); }
    }
  },
  fxLandmark(L, u, v, set) {
    const H = FX.CITY_H, uc = (L.u0 + L.u1) / 2, vc = (L.v0 + L.v1) / 2, du = u - uc, dv = v - vc;
    if (L.bridge) {
      // the Twin Lanterns' sky bridge between the towers, with its V legs
      if (Math.abs(dv) <= 2 && Math.abs(du) <= 6) { for (let y = H + 82; y <= H + 85; y++) set(y, y === H + 82 || y === H + 85 ? B.hull_panel : Math.abs(dv) === 2 ? B.glass_silver : 0); }
      if (Math.abs(dv) <= 0 && Math.abs(du) <= 6) { const yl = H + 82 - Math.round((6 - Math.abs(du)) * 2.2); if (yl > H + 60) set(yl, B.steel_beam); }
    }
    if (L.pearl) {
      // the Pearl Spire: three legs, a central shaft, two spheres and a needle
      const d = Math.hypot(du, dv);
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.3, lu = Math.cos(a) * 10, lv = Math.sin(a) * 10; if (Math.hypot(du - lu, dv - lv) < 2.2) { for (let y = H + 1; y <= H + 60; y++) set(y, B.hull_panel); return true; } }
      let hit = false;
      if (d < 2.6) { for (let y = H + 1; y <= 238; y++) set(y, B.hull_panel); hit = true; }
      for (const [cy, R] of [[H + 70, 13], [H + 136, 7.5], [H + 104, 3.5]]) {
        if (d > R + 0.5) continue;
        const hh = Math.sqrt(Math.max(0, R * R - d * d));
        for (let y = Math.round(cy - hh); y <= Math.round(cy + hh); y++) { const s = Math.hypot(d, y - cy); if (s > R - 1.3 && s <= R + 0.5) set(y, Math.abs(y - cy) < 1.5 ? B.glass_silver : B.red_wall); }
        hit = true;
      }
      if (d < 1) { for (let y = 239; y <= 252; y++) set(y, B.steel_beam); set(253, B.lamp); }
      if (d < 22 && !hit && d > 16 && ((Math.round(Math.atan2(dv, du) * 6) & 1) === 0)) set(H + 1, B.stone_bricks);
      return hit;
    }
    if (L.wheel) {
      // the Harbor Wheel: a ring of cabins on spokes, standing on A frames, the axle along u
      const R = 24, cy = H + 29, hub = Math.hypot(dv, 0);
      if (Math.abs(du) <= 1) {
        let hit = false;
        for (let y = H + 1; y <= cy + R + 3; y++) {
          const dy = y - cy, r = Math.hypot(dv, dy);
          const spoke = Math.abs(du) === 0 && r < R && (() => { const a = Math.atan2(dy, dv); const k = Math.round(a / 0.3927) * 0.3927; return Math.abs(Math.sin(a - k)) * r < 0.55; })();
          if ((Math.abs(du) === 1 && Math.abs(r - R) < 0.7) || spoke || (r < 2 && du === 0)) { set(y, B.steel_beam); hit = true; }
        }
        if (hit) return true;
      }
      // cabins hang off the rim on both sides
      for (let k = 0; k < 16; k++) { const a = k * 0.3927, cv = Math.cos(a) * R, cyy = cy + Math.sin(a) * R; if (Math.abs(dv - cv) <= 1.2 && Math.abs(du) >= 2 && Math.abs(du) <= 3) { for (let y = Math.round(cyy) - 3; y <= Math.round(cyy) - 1; y++) set(y, y === Math.round(cyy) - 2 ? B.glass : [B.container_red, B.container_blue, B.container_green][k % 3]); return true; } }
      // the A frame legs
      for (const s of [-1, 1]) if (Math.abs(du - s * 3) < 0.6) for (const side of [-1, 1]) { const t = (dv * side) / 14; if (t > 0 && t <= 1) { const y = Math.round(cy - t * (cy - H)); set(y, B.steel_beam); set(y + 1, B.steel_beam); return true; } }
      return false;
    }
    if (L.hill) {
      // the Hill Tower: a slender shaft on the park hill with a glazed pod and an antenna
      const d = Math.hypot(du, dv), g = H + Math.round(FXL.hill.h * sstep(FXL.hill.r, 6, d));
      if (d < 3.2) { for (let y = g + 1; y <= g + 78; y++) set(y, B.concrete); for (let y = g + 79; y <= Math.min(252, g + 100); y++) set(y, B.steel_beam); set(Math.min(253, g + 101), B.lamp); }
      if (d < 9 && d >= 3.2) for (let y = g + 56; y <= g + 64; y++) set(y, y === g + 56 || y === g + 64 ? B.hull_panel : d > 8 ? B.glass_silver : 0);
      return d < 9;
    }
    if (L.shrine) {
      // a city temple: the great lantern gate on the street, a court, a hall under imperial roofs, a small pagoda
      const gate = Math.abs(dv - (L.v0 - vc)) <= 2 && Math.abs(du) <= 9;
      if (gate) {
        if (Math.abs(du) >= 6) { for (let y = H + 1; y <= H + 10; y++) set(y, B.lacquer_wood); }
        if (Math.abs(du) <= 1 && Math.abs(dv - (L.v0 - vc)) <= 1) { for (let y = H + 5; y <= H + 8; y++) set(y, y === H + 5 || y === H + 8 ? B.iron_block : B.red_wall); set(H + 9, B.lamp); }
        set(H + 11, B.lacquer_wood);
        this.fxRoof(du, dv - (L.v0 - vc), 10, 4, H + 12, set, B.imperial_tile, 0.7, B.gold_leaf);
        return true;
      }
      if (Math.abs(du) <= 2 && dv < 0) { set(H, B.stone_bricks); return true; }
      const hv = dv - 8;
      if (Math.abs(du) <= 13 && Math.abs(hv) <= 9) {
        set(H + 1, B.pale_sandstone);
        if (Math.abs(du) <= 9 && Math.abs(hv) <= 6) { const e = Math.abs(du) === 9 || Math.abs(hv) === 6; for (let y = H + 2; y <= H + 8; y++) set(y, e ? (Math.abs(du) % 3 === 0 ? B.lacquer_wood : (hv === -6 && Math.abs(du) <= 2 && y <= H + 5 ? 0 : y > H + 5 ? B.shoji : B.red_wall)) : 0); }
        this.fxRoof(du, hv, 13, 9, H + 9, set, B.imperial_tile, 0.8, B.gold_leaf);
        return true;
      }
      return false;
    }
    return false;
  },
});

// ---------------------------------------------------------------- the Peak: a steep summit behind Lumen Bay
// A cone of green forest rising 146 m over the city's south edge. One road winds up it in two and a half turns
// (the cone's slope and the road's climb agree, so the road sits on a level bench all the way), lined with
// villas and slim apartment towers on stilted podiums. A cable hauled tram climbs straight up its city face on a
// trestle (Peak Tram, two cars), from a station on the street to the summit plaza, where the Bowl lookout (a
// terrace under an upswept roof deck) and the Hill Tower needle look over the city and the harbor.
const FXK = { u: 250, v: 500, r: 150, top: SEA + 150, rs: 22, turns: 2.5 };
// the cone: city level at its foot, the summit plate at rs
function fxPeakH(r) { return r >= FXK.r ? SEA + 4 : r <= FXK.rs ? FXK.top : SEA + 4 + (FXK.top - SEA - 4) * (FXK.r - r) / (FXK.r - FXK.rs); }
// the road: radius falls from the foot to the summit as the angle winds on (t in 0..1 along the road)
function fxPeakRoadR(t) { return FXK.r - 4 - (FXK.r - 4 - FXK.rs - 4) * t; }
const FXK_TH = FXK.turns * 6.2832, FXK_A0 = -1.2;
// the peak is not a perfect cone: its spread varies with the bearing (the road and the slopes scale together)
function fxPeakF(a) { return 1 + 0.13 * Math.sin(2 * a + 1.1) + 0.07 * Math.sin(3 * a - 0.4); }
Object.assign(WorldGen.prototype, {
  // nearest stretch of road to a point: { d (radial distance), t, r }
  fxPeakRoad(du, dv) {
    const rc = Math.hypot(du, dv) / fxPeakF(Math.atan2(dv, du));
    let a = Math.atan2(dv, du) - FXK_A0; a = ((a % 6.2832) + 6.2832) % 6.2832;
    let best = { d: 1e9, t: 0, r: 0 };
    for (let k = 0; k <= FXK.turns + 1; k++) {
      const t = (a + k * 6.2832) / FXK_TH;
      if (t < 0 || t > 1) continue;
      const r = fxPeakRoadR(t), d = Math.abs(rc - r);
      if (d < best.d) best = { d, t, r };
    }
    return best;
  },
  // villas and apartment towers along the road's downhill side
  fxPeakPlan() {
    let P = this.structCache.get('fxpeak');
    if (P) return P;
    const b = [], r = mulberry32(ihash(9, 9, 0xf7, this.seed));
    for (let t = 0.04; t < 0.9; t += 0.055 + r() * 0.03) {
      const a = t * FXK_TH + FXK_A0, rr = (fxPeakRoadR(t) + 12) * fxPeakF(a), bu = FXK.u + Math.cos(a) * rr, bv = FXK.v + Math.sin(a) * rr;
      if (Math.abs(Math.sin(a) + 1) < 0.08) continue; // keep the tram line clear
      const tower = t < 0.45 && r() < 0.55;
      b.push({ u: Math.round(bu), v: Math.round(bv), base: Math.round(fxPeakH(fxPeakRoadR(t))), tower, hu: tower ? 6 : 6 + Math.floor(r() * 3), hv: tower ? 6 : 4 + Math.floor(r() * 2), floors: tower ? 10 + Math.floor(r() * 12) : 2, mat: [B.plaster, B.pale_sandstone, B.hull_panel, B.terracotta][Math.floor(r() * 4)] });
    }
    P = { b };
    this.structCache.set('fxpeak', P);
    return P;
  },
  fxPeakShape(x, z, o, u, v, w, h) {
    const du = u - FXK.u, dv = v - FXK.v, rc = Math.hypot(du, dv) / fxPeakF(Math.atan2(dv, du));
    let H = fxPeakH(rc);
    // ridges and gullies between the road's turns
    const rd = this.fxPeakRoad(du, dv);
    const relief = (this.sD.n2(Math.atan2(dv, du) * 3, rc / 26) * 7 + this.sD.n2(x / 13, z / 13) * 1.5) * sstep(FXK.rs, FXK.rs + 12, rc) * sstep(FXK.r + 20, FXK.r - 20, rc);
    H += relief * sstep(3.5, 9, rd.d);
    if (rd.d < 3.5) H = fxPeakH(rd.r);
    const k = sstep(FXK.r + 40, FXK.r, rc);
    h = lerp(h, Math.max(h * (rc < FXK.r ? 0 : 1), H), k * w);
    if (rc < FXK.r + 4) { o.fxPeak = 1; o.urban = 0; o.village = rc < FXK.rs + 2 ? 1 : 0; o.fxRoad = rd.d < 4.5 ? 1 : 0; }
    return h;
  },
  fxPeakTree(c, r, r2) {
    const du = c.au - FXK.u, dv = c.av - FXK.v, rc = Math.hypot(du, dv) / fxPeakF(Math.atan2(dv, du));
    if (rc < FXK.rs + 6 || c.fxRoad || Math.abs(du) < 6 && dv < 0) return null;
    if (this.fxPeakRoad(du, dv).d < 7) return null;
    for (const b of this.fxPeakPlan().b) if (Math.abs(c.au - b.u) < b.hu + 4 && Math.abs(c.av - b.v) < b.hv + 4) return null;
    if (r > 0.78) return null;
    return r2 < 0.35 ? 'oak' : r2 < 0.55 ? 'maple' : r2 < 0.75 ? 'blossom' : r2 < 0.9 ? 'pine' : 'bamboo';
  },
  fxPeakColumn(u, v, set, c, g) {
    const du = u - FXK.u, dv = v - FXK.v, rc = Math.hypot(du, dv) / fxPeakF(Math.atan2(dv, du)), H = FX.CITY_H;
    if (rc > FXK.r) { set(Math.max(g, H), B.concrete); return; }
    // the summit plaza: the Bowl lookout, the Hill Tower, a railed terrace
    if (rc <= FXK.rs + 1) { this.fxSummit(du, dv, rc, set); return; }
    // the tram: a trestle straight up the city face, two cars, stations at both ends
    if (Math.abs(du) <= 3 && dv < -FXK.rs) { if (this.fxTram(du, dv, rc, set, g)) return; }
    // the road: asphalt on its bench, a low wall on the downhill side, lamps
    const rd = this.fxPeakRoad(du, dv);
    if (rd.d <= 4.5) {
      const y = Math.round(fxPeakH(rd.r));
      const out = rc > rd.r;

      set(y, rd.d < 0.6 && ((Math.round(rd.t * 900) >> 1) & 1) ? B.paint : rd.d > 3.6 ? B.concrete : B.asphalt);
      for (let yy = y + 1; yy <= y + 6; yy++) set(yy, 0);
      if (rd.d > 3.6 && out) { set(y + 1, B.concrete); if ((Math.round(rd.t * 400) % 9) === 0) { for (let yy = y + 2; yy <= y + 5; yy++) set(yy, B.steel_beam); set(y + 6, B.lamp); } }
      for (let yy = y - 1; yy >= y - 4; yy--) set(yy, B.stone);
      return;
    }
    // villas and towers on podiums stepping down the slope
    for (const b of this.fxPeakPlan().b) {
      const a = u - b.u, bb = v - b.v;
      if (Math.abs(a) > b.hu + 1 || Math.abs(bb) > b.hv + 1) continue;
      const e = Math.abs(a) === b.hu || Math.abs(bb) === b.hv, inB = Math.abs(a) <= b.hu && Math.abs(bb) <= b.hv;
      if (!inB) { set(b.base, B.concrete); return; }
      for (let y = Math.min(g, b.base) - 1; y < b.base; y++) set(y, (Math.abs(a) === b.hu && Math.abs(bb) === b.hv) || (Math.abs(a) <= 1 && Math.abs(bb) <= 1) ? B.concrete : y >= b.base - 2 ? B.concrete : 0);
      set(b.base, B.concrete);
      const top = b.base + b.floors * 4;
      for (let y = b.base + 1; y < top; y++) {
        const fy = y - b.base;
        let id = 0;
        if (e) id = b.tower ? (fy % 4 === 1 ? B.concrete : fy % 4 === 2 ? (rand01(Math.floor(fy / 4), b.u, 83, this.seed) < 0.6 ? B.lit_window : B.glass_curtain) : b.mat) : (fy === 4 || fy === 8 ? B.concrete : (fy === 2 || fy === 6) && ((a + bb) & 1) ? B.lit_window : (fy <= 3 ? B.glass_curtain : b.mat));
        else if (!b.tower && fy === 4) id = B.oak_planks;
        set(y, id);
      }
      set(top, b.tower ? B.concrete : B.grass);
      if (e) set(top + 1, b.tower ? B.concrete : B.glass);
      return;
    }
  },
  fxSummit(du, dv, rc, set) {
    const T = FXK.top;
    set(T, ((Math.round(du) + Math.round(dv)) & 3) === 0 ? B.pale_sandstone : B.stone_bricks);
    for (let y = T + 1; y <= T + 40; y++) set(y, 0);
    if (rc > FXK.rs - 0.5) { set(T + 1, B.glass); set(T + 2, B.steel_beam); if ((Math.round(Math.atan2(dv, du) * 12) % 5) === 0) { set(T + 3, B.steel_beam); set(T + 4, B.lamp); } return; }
    // the Hill Tower needle on the summit's south side
    const nu = du, nv = dv - 12, nd = Math.hypot(nu, nv);
    if (nd < 2.6) { for (let y = T + 1; y <= T + 66; y++) set(y, B.concrete); for (let y = T + 67; y <= Math.min(252, T + 88); y++) set(y, B.steel_beam); set(Math.min(253, T + 89), B.lamp); return; }
    if (nd < 8) { for (let y = T + 46; y <= T + 54; y++) set(y, y === T + 46 || y === T + 54 ? B.hull_panel : nd > 7 ? B.glass_silver : 0); if (nd > 7 && ((Math.round(Math.atan2(nv, nu) * 6) & 1) === 0)) set(T + 55, B.lamp); return; }
    // the Bowl: a glazed hall carrying a roof deck that sweeps up at both ends
    const bu = du, bv = dv + 4;
    if (Math.abs(bu) <= 14 && Math.abs(bv) <= 6) {
      const e = Math.abs(bu) === 12 || Math.abs(bv) === 5, inner = Math.abs(bu) <= 12 && Math.abs(bv) <= 5;
      if (inner) for (let y = T + 1; y <= T + 7; y++) set(y, e ? ((Math.abs(bu) % 4 === 0) ? B.steel_beam : y === T + 1 ? B.concrete : B.glass_silver) : (y === T + 4 ? B.oak_planks : 0));
      const deck = T + 8 + Math.round(((bu / 14) ** 2) * 6);
      for (let y = T + 8; y <= deck; y++) set(y, y === deck ? B.hull_panel : (Math.abs(bu) > 12 || Math.abs(bv) > 5) ? 0 : B.concrete);
      if (Math.abs(bv) === 6 || Math.abs(bu) === 14) { set(deck + 1, B.glass); }
      if (Math.abs(bu) <= 1 && bv === 0) set(T + 3, B.lamp);
      return;
    }
    // telescopes and benches round the terrace
    if (Math.abs(rc - (FXK.rs - 3)) < 0.5 && (Math.round(Math.atan2(dv, du) * 10) % 4) === 0) { set(T + 1, B.iron_block); set(T + 2, B.steel_beam); }
  },
  fxTram(du, dv, rc, set, g) {
    const deck = Math.round(fxPeakH(rc)) + 4;
    if (rc > FXK.r - 4) {
      // the lower station on the street: a long glazed shed over the platform
      const L = FXK.r - rc;
      if (Math.abs(du) <= 3) { const y0 = FX.CITY_H; set(y0, B.concrete); for (let y = y0 + 1; y <= y0 + 6; y++) set(y, Math.abs(du) === 3 ? (y <= y0 + 2 ? B.concrete : B.glass_silver) : 0); set(y0 + 7, B.red_wall); return true; }
      return false;
    }
    if (Math.abs(du) <= 2) {
      if (((Math.round(rc) % 6) === 0) && Math.abs(du) === 2) for (let y = g; y < deck; y++) set(y, B.concrete);
      set(deck, Math.abs(du) === 2 ? B.concrete : B.oak_planks);
      if (Math.abs(du) === 1) set(deck + 1, B.iron_block);
      if (du === 0 && (Math.round(rc) % 3) === 0) set(deck + 1, B.steel_beam);
      for (let y = deck + 2; y <= deck + 6; y++) set(y, 0);
      // two cars, cream over red
      for (const cr of [62, 112]) if (Math.abs(rc - cr) <= 7 && Math.abs(du) <= 2) { for (let y = deck + 2; y <= deck + 5; y++) set(y, y === deck + 2 ? B.red_wall : y === deck + 4 ? B.glass : y === deck + 5 ? B.plaster : B.plaster); if (Math.abs(rc - cr) === 7) set(deck + 4, B.plaster); }
      return true;
    }
    return Math.abs(du) <= 3;
  },
});

// the Peak's battle: up the road from the tram's lower station to the summit terrace
{
  const at = (t) => { const a = t * FXK_TH + FXK_A0, r = fxPeakRoadR(t) * fxPeakF(a); return [Math.round(FXK.u + Math.cos(a) * r), Math.round(FXK.v + Math.sin(a) * r), Math.round(fxPeakH(fxPeakRoadR(t))) + 1 - SEA]; };
  const lo = [FXK.u + 8, Math.round(FXK.v - FXK.r * fxPeakF(-Math.PI / 2)) - 6];
  const p = [at(0.3), at(0.55), at(0.78), at(0.95)];
  AREA_BATTLE.fareast.push({ name: 'The Peak', c: [FXK.u, FXK.v - 60], bases: [[lo[0], lo[1]], [FXK.u - 12, FXK.v - 6, FXK.top + 1 - SEA]], pts: [['A', p[0][0], p[0][1], p[0][2]], ['B', p[1][0], p[1][1], p[1][2]], ['C', p[2][0], p[2][1]], ['D', p[3][0], p[3][1]], ['E', FXK.u + 12, FXK.v - 14, FXK.top + 1 - SEA]] });
}

// ---------------------------------------------------------------- villages of the old side
// Kiyoshan's lanes now wander (jittered blocks) and mix small houses, courtyard houses, merchant houses with
// banners, tea houses with balconies, shrines, wells with carts and fenced gardens; a drum tower stands over the
// crossing of the main and market streets, a bell tower up the market street. Out in the country: Kumo, a
// mountain village of stilt houses among the rice terraces; Shuimen, a water town of white walled houses on canals
// with hump bridges and boats, fed by a stream that falls from the mountains into a gorge; Amihama, a fishing
// village of huts on stilts over the river with sampans and drying racks. A winding road links them all.
const FXV = {
  kumo: { u: -210, v: -350, r: 50 },
  shui: { u0: -178, u1: -36, v0: 362, v1: 522, cu: -100, cv: [404, 474] },
  ami: { v0: 566, v1: 668 },
  falls: { u: -300, v: 474, H: SEA + 30 },
  drum: { u: -150, v: -40 }, bell: { u: -150, v: 66 },
  roads: [
    [[-200, -264], [-232, -298], [-216, -336], [-196, -372], [-160, -408], [-118, -438]],
    [[-150, 178], [-112, 214], [-96, 252], [-98, 300], [-100, 344], [-100, 364]],
    [[-56, 522], [-48, 552], [-44, 590], [-40, 630], [-36, 668]],
  ],
};
function fxRoadD(u, v) {
  let best = 1e9;
  for (const R of FXV.roads) for (let k = 1; k < R.length; k++) {
    const [a0, b0] = R[k - 1], [a1, b1] = R[k];
    if (u < Math.min(a0, a1) - 8 || u > Math.max(a0, a1) + 8 || v < Math.min(b0, b1) - 8 || v > Math.max(b0, b1) + 8) continue;
    const du = a1 - a0, dv = b1 - b0, L2 = du * du + dv * dv, t = clamp(((u - a0) * du + (v - b0) * dv) / L2, 0, 1);
    best = Math.min(best, Math.hypot(u - a0 - du * t, v - b0 - dv * t));
  }
  return best;
}
Object.assign(WorldGen.prototype, {
  // terrain for the water town, its canals, the gorge and the falls above it, and the fishing village's shore
  fxVillageShape(x, z, u, v, w, h, wl) {
    const S = FXV.shui, F = FXV.falls, ru = fxRiverU(v);
    const tp = sstep(30, 0, rectDist(u, v, S.u0, S.u1, S.v0, S.v1));
    if (tp > 0) h = lerp(h, SEA + 3, tp * w);
    const canal = (Math.abs(u - S.cu) <= 4 && v > S.v0 - 6 && v < S.v1 + 6) || (S.cv.some((cv) => Math.abs(v - cv) <= 4) && u > S.u0 - 2 && u < ru - 20);
    if (canal) h = SEA - 3;
    // the gorge: from the falls east to the canal head
    const gv = v - F.v;
    if (u > F.u - 1 && u < S.u0 + 2 && Math.abs(gv) < 36) {
      const wall = SEA - 2 + Math.max(0, Math.abs(gv) - 4) * 1.9;
      if (wall < h) h = lerp(h, wall, w * sstep(36, 18, Math.abs(gv)));
      if (Math.abs(gv) <= 4) h = SEA - 2;
    }
    if (u <= F.u - 1 && u > F.u - 30 && Math.abs(gv) < 22) {
      const pd = Math.hypot(u - (F.u - 12), gv);
      if (pd < 20) h = lerp(h, Math.max(F.H + 1, Math.min(h, F.H + 5)), sstep(20, 12, pd) * w);
      if (pd < 9) { h = F.H - 3 + pd * 0.15; wl = F.H; }
      if (u > F.u - 4 && Math.abs(gv) <= 3) { h = F.H - 1; wl = F.H; }
    }
    // the fishing village's shore plate
    const du = u - ru;
    if (v > FXV.ami.v0 - 20 && v < FXV.ami.v1 + 20 && du > -90 && du < -34) h = lerp(h, SEA + 3, sstep(-90, -70, du) * sstep(FXV.ami.v0 - 20, FXV.ami.v0, v) * sstep(FXV.ami.v1 + 20, FXV.ami.v1, v) * w);
    return { h, wl };
  },
  // a house: (du, dv) from its centre, half sizes, a floor level, storeys, wall and roof blocks; o: { door: [su, sv], stilt: groundY, balcony, shop, banner }
  fxHouse(du, dv, hu, hv, y0, storeys, wall, roof, set, o) {
    const au = Math.abs(du), av = Math.abs(dv);
    const H = y0 + storeys * 4;
    if (au <= hu && av <= hv) {
      const edge = au === hu || av === hv, corner = au === hu && av === hv;
      if (o.stilt !== undefined) { if (corner || (edge && (au + av) % 3 === 0)) for (let y = Math.min(o.stilt, y0) - 1; y < y0; y++) set(y, B.oak_log); }
      set(y0, B.oak_planks);
      for (let y = y0 + 1; y <= H; y++) {
        let id = 0;
        if (edge) {
          const post = corner || (au + av) % 4 === 0, fy = (y - y0) % 4;
          id = post ? (o.post || B.lacquer_wood) : fy === 2 || fy === 3 ? B.shoji : wall;
          if (o.door && y <= y0 + 2 && ((o.door[0] && du === o.door[0] * hu && dv === 0) || (o.door[1] && dv === o.door[1] * hv && du === 0))) id = 0;
          if (o.shop && y <= y0 + 3 && !post && ((o.door[0] && du === o.door[0] * hu) || (o.door[1] && dv === o.door[1] * hv))) id = y === y0 + 3 ? B.lacquer_wood : 0;
          if (y === y0 + 4 && storeys > 1) id = B.lacquer_wood;
        } else if (y === y0 + 4 && storeys > 1) id = B.oak_planks;
        set(y, id);
      }
      if (!edge && au <= 0 && av <= 0) set(y0 + 3, B.lamp);
    }
    // a balcony on the upper storey of tea houses, lanterns under its eaves
    if (o.balcony && storeys > 1 && au <= hu + 1 && av <= hv + 1 && (au === hu + 1 || av === hv + 1)) { set(y0 + 4, B.oak_planks); set(y0 + 5, ((au + av) & 1) ? B.oak_planks : 0); if ((au + av) % 4 === 1) set(y0 + 7, B.lamp); }
    // a skirt of eaves between storeys, then the roof
    if (storeys > 1 && au <= hu + 2 && av <= hv + 2 && (au > hu || av > hv) && !(o.balcony && (au === hu + 1 || av === hv + 1))) set(y0 + 5, roof);
    this.fxRoof(du, dv, hu + 2, hv + 2, H + 1, set, roof, o.rise || 0.7, o.ridge || null);
    // a banner on a pole by merchant doors
    if (o.banner && ((o.door[0] && du === o.door[0] * (hu + 1) && dv === hv - 1) || (o.door[1] && dv === o.door[1] * (hv + 1) && du === hu - 1))) { for (let y = y0 + 1; y <= y0 + 7; y++) set(y, B.lacquer_wood); for (let y = y0 + 3; y <= y0 + 6; y++) set(y, o.banner); }
  },
  // Kiyoshan's blocks: lanes at jittered spacing so no two blocks line up quite the same
  fxTownLane(k, axis) { const base = axis ? FX.TOWN[2] : FX.TOWN[0], step = axis ? 20 : 24; return base + step * k + (k ? (ihash(k, axis, 0xe1, this.seed) % 7) - 3 : 0); },
  fxTown(u, v, set, g) {
    const H = FX.TOWN_H, T = FX.TOWN;
    // the drum tower over the crossing of the main and market streets, the bell tower up the market street
    for (const [tw, D, bell] of [[FXV.drum, 9, false], [FXV.bell, 7, true]]) {
      const du = u - tw.u, dv = v - tw.v;
      if (Math.abs(du) <= D + 2 && Math.abs(dv) <= D + 2) { this.fxDrumTower(du, dv, D, bell, set, H); return true; }
    }
    // the main street and the market street with its stalls, awnings and banners
    if (Math.abs(v - FX.GATE.v) <= 4) { set(H, ((u + v) & 3) === 0 ? B.gravel : B.cobble); for (let y = H + 1; y <= H + 6; y++) set(y, 0); if (Math.abs(v - FX.GATE.v) === 4 && ((u % 12) + 12) % 12 === 0) { set(H + 1, B.stone_bricks); set(H + 2, B.lamp); } return true; }
    if (Math.abs(u + 150) <= 6) {
      const m = u + 150;
      set(H, Math.abs(m) <= 2 ? B.cobble : B.gravel); for (let y = H + 1; y <= H + 7; y++) set(y, 0);
      if (Math.abs(m) >= 4) {
        const sv = ((v % 7) + 7) % 7;
        if (sv < 5) { if (Math.abs(m) === 6 && (sv === 0 || sv === 4)) { set(H + 1, B.oak_log); set(H + 2, B.oak_log); set(H + 3, B.oak_log); } if (Math.abs(m) === 5 && sv > 0 && sv < 4) { set(H + 1, B.oak_planks); set(H + 2, [B.terracotta, B.berry_bush, B.bush, B.gold_leaf][ihash(Math.floor(v / 7), m > 0 ? 1 : 0, 0xe2, this.seed) % 4]); } set(H + 4, ((Math.floor(v / 7)) & 1) ? B.red_wall : B.thatch); }
        if (Math.abs(m) === 4 && ((v % 14) + 14) % 14 === 6) { for (let y = H + 1; y <= H + 8; y++) set(y, B.lacquer_wood); for (let y = H + 4; y <= H + 7; y++) set(y, ((v >> 4) & 1) ? B.red_wall : B.jade_tile); }
      }
      if (m === 0 && ((v % 20) + 20) % 20 === 10) { set(H + 6, B.lamp); }
      return true;
    }
    let ku = Math.floor((u - T[0]) / 24), kv = Math.floor((v - T[2]) / 20);
    if (u < this.fxTownLane(ku, 0)) ku--; else if (u >= this.fxTownLane(ku + 1, 0)) ku++;
    if (v < this.fxTownLane(kv, 1)) kv--; else if (v >= this.fxTownLane(kv + 1, 1)) kv++;
    const lu0 = this.fxTownLane(ku, 0), lu1 = this.fxTownLane(ku + 1, 0), lv0 = this.fxTownLane(kv, 1), lv1 = this.fxTownLane(kv + 1, 1);
    const pu = u - lu0, pv = v - lv0, W = lu1 - lu0, D = lv1 - lv0;
    // the lanes: stone paths, a lantern post at each corner
    if (pu < 3 || pv < 3) { set(H, ((u * 3 + v) % 5) === 0 ? B.cobble : B.gravel); if (pu === 1 && pv === 1) { set(H + 1, B.stone_bricks); set(H + 2, B.lamp); } return true; }
    const r = mulberry32(ihash(ku, kv, 0xe3, this.seed)), k = r();
    const cu = lu0 + 3 + (W - 3) / 2, cv = lv0 + 3 + (D - 3) / 2, du = Math.round(u - cu), dv = Math.round(v - cv);
    const iu = Math.floor((W - 3) / 2) - 1, iv = Math.floor((D - 3) / 2) - 1;
    set(H, B.gravel);
    const walls = [B.plaster, B.plaster, B.pale_sandstone, B.clay_bricks, B.oak_planks], roofs = [B.glazed_tile, B.glazed_tile, B.jade_tile, B.thatch];
    const wall = walls[Math.floor(r() * walls.length)], roof = roofs[Math.floor(r() * roofs.length)];
    const door = r() < 0.5 ? [0, -1] : [-1, 0];
    if (k >= 0.5 && k < 0.6 && iu >= 7 && iv >= 5) return this.fxDojo(du, dv, iu, iv, H, set, r) || true; // BX
    if (k >= 0.6 && k < 0.68 && iu >= 7 && iv >= 5) return this.fxTempleHall(du, dv, iu, iv, H, set, r) || true;
    if (k < 0.3) {
      // one or two small houses of different sizes
      const hu = 2 + Math.floor(r() * (iu - 3)), hv = 3 + Math.floor(r() * (iv - 4)), ou = Math.floor((r() - 0.5) * (iu - hu)), ov = Math.floor((r() - 0.5) * (iv - hv));
      this.fxHouse(du - ou, dv - ov, Math.max(2, hu), Math.max(3, hv), H, 1, wall, roof, set, { door, rise: 0.55 + r() * 0.35 });
    } else if (k < 0.44) {
      // a courtyard house: four wings round a paved court with a tree
      const ia = iu - 1, ib = iv - 1, au = Math.abs(du), av = Math.abs(dv);
      if (au <= ia && av <= ib) {
        const ring = Math.min(ia - au, ib - av);
        if (ring <= 3) this.fxWing(du, dv, ia, ib, H, wall, roof, set);
        else { set(H, B.stone_bricks); if (au === 0 && av === 0) set(H, B.grass); }
      }
    } else if (k < 0.56) {
      // a merchant house: two storeys, an open shop front on the lane, a banner
      this.fxHouse(du, dv, iu - 1, iv - 1, H, 2, wall, roof, set, { door, shop: true, banner: r() < 0.5 ? B.red_wall : B.jade_tile, rise: 0.6 });
    } else if (k < 0.63) {
      // a tea house: two storeys with a balcony all round and lanterns
      this.fxHouse(du, dv, iu - 2, iv - 2, H, 2, B.oak_planks, B.glazed_tile, set, { door, balcony: true, rise: 0.8, ridge: B.gold_leaf });
    } else if (k < 0.69) {
      // a neighbourhood shrine: a lacquered gate, a stone path, a small hall
      if (this.fxGateCol(du, dv + iv - 1, H, set)) return true;
      if (Math.abs(du) <= 1 && dv < 0) { set(H, B.stone_bricks); return true; }
      if (Math.abs(du) <= 4 && dv >= 0 && dv <= 8) this.fxHouse(du, dv - 4, 3, 3, H + 1, 1, B.lacquer_wood, B.jade_tile, set, { door: [0, -1], ridge: B.gold_leaf, rise: 0.9 });
    } else if (k < 0.76) {
      // a well in a small square, a cart beside it
      const d = Math.hypot(du, dv);
      set(H, ((du + dv) & 1) ? B.cobble : B.stone_bricks);
      if (d < 2.2) { if (d > 1.2) set(H + 1, B.stone_bricks); else set(H, B.water); }
      if (Math.abs(du) === 2 && dv === 0) { set(H + 1, B.oak_log); set(H + 2, B.oak_log); set(H + 3, B.oak_log); }
      if (Math.abs(du) <= 2 && dv === 0) set(H + 4, B.oak_planks);
      if (du >= 4 && du <= 7 && dv >= 3 && dv <= 4) set(H + 1, B.oak_planks);
      if ((du === 5 || du === 6) && (dv === 2 || dv === 5)) set(H + 1, B.oak_log);
    } else if (k < 0.88) {
      // a garden behind a bamboo fence
      const au = Math.abs(du), av = Math.abs(dv);
      if (au === iu || av === iv) { if (!(av === iv && du === 0)) { set(H + 1, B.oak_planks); if ((au + av) & 1) set(H + 2, B.oak_planks); } }
      else { set(H, B.grass); if (((du * 7 + dv * 3) % 9) === 0) set(H + 1, B.fern); }
    } else {
      // two houses back to back
      const half = Math.floor(iu / 2);
      for (const s of [-1, 1]) { const ddu = du - s * (half + 1); if (Math.abs(ddu) <= half + 2) { this.fxHouse(ddu, dv, Math.max(2, half - 1), iv - 1, H, 1 + (s > 0 && r() < 0.5 ? 1 : 0), walls[(ku + kv + s + 2) % walls.length], roof, set, { door: [0, -1], rise: 0.7 }); } }
    }
    return true;
  },
  // BX: a dojo: a raised training hall open to a sand yard (practice posts, a weapon rack), a low wall with a
  // tiled cap and a gate in front. du, dv run across the lot; iu, iv are its half sizes inside the lanes.
  fxDojo(du, dv, iu, iv, H, set, r) {
    const au = Math.abs(du), av = Math.abs(dv);
    if (au > iu || av > iv) return false;
    const hv = Math.max(2, Math.floor(iv * 0.45)), hu = iu - 2, hc = iv - hv - 1; // the hall at the back of the lot
    // the wall round the lot, its gate on the front lane
    if (au === iu || av === iv) {
      set(H, B.cobble);
      if (dv === -iv && au <= 1) { if (au === 1) { for (let y = H + 1; y <= H + 4; y++) set(y, B.lacquer_wood); set(H + 3, B.red_wall); } set(H + 5, B.glazed_tile); return true; }
      set(H + 1, B.plaster); set(H + 2, B.plaster); set(H + 3, B.glazed_tile); return true;
    }
    const ddv = dv - hc;
    if (Math.abs(ddv) <= hv + 2 && au <= hu + 2) {
      if (Math.abs(ddv) <= hv && au <= hu) set(H + 1, B.stone_bricks);
      this.fxHouse(du, ddv, hu, hv, H + 1, 1, B.oak_planks, B.glazed_tile, set, { door: [0, -1], shop: true, rise: 0.75, ridge: B.lacquer_wood, post: B.lacquer_wood });
      // a name board over the open front, a drum inside
      if (ddv === -hv && au <= 2) set(H + 5, B.lacquer_wood);
      if (ddv === hv - 1 && du === 0) { set(H + 2, B.red_wall); set(H + 3, B.oak_planks); }
      if (ddv === hv - 1 && (du === -hu + 1 || du === hu - 1)) { set(H + 2, B.lacquer_wood); set(H + 3, B.lacquer_wood); set(H + 4, B.lacquer_wood); } // weapon racks
      return true;
    }
    // the yard: raked sand, practice posts with cross arms, a weapon rack by the wall
    set(H, B.sand);
    const pv = dv + iv - 2;
    if ((du === -3 || du === 0 || du === 3) && pv === 2) { set(H + 1, B.oak_log); set(H + 2, B.oak_log); set(H + 3, B.oak_planks); }
    if (du === iu - 1 && dv > -iv + 1 && dv < hc - hv - 2 && (dv & 1)) { set(H + 1, B.lacquer_wood); set(H + 2, B.lacquer_wood); }
    if (du === -iu + 1 && pv === 1) { set(H + 1, B.stone_bricks); set(H + 2, B.lamp); }
    return true;
  },
  // BX: a temple hall: a two storey hall with double eaves on a stone terrace up a step, a lacquered gate on the
  // lane, stone lanterns, a bronze bell in a frame and an incense burner in the court
  fxTempleHall(du, dv, iu, iv, H, set, r) {
    const au = Math.abs(du), av = Math.abs(dv);
    if (au > iu || av > iv) return false;
    if (au === iu || av === iv) { set(H, B.stone_bricks); if (!(dv === -iv && au <= 2)) { set(H + 1, B.red_wall); set(H + 2, B.red_wall); set(H + 3, B.jade_tile); } return true; }
    if (this.fxGateCol(dv + iv - 2, du, H, set)) return true;
    const hv = Math.max(2, Math.floor(iv * 0.5)), hu = Math.max(3, iu - 3), hc = iv - hv - 1, ddv = dv - hc;
    if (Math.abs(ddv) <= hv + 2 && au <= hu + 2) {
      if (au <= hu + 1 && Math.abs(ddv) <= hv + 1) { set(H + 1, B.stone_bricks); set(H + 2, B.stone_bricks); }
      if (ddv === -hv - 2 && au <= 2) set(H + 1, B.stone_slab); // the step up to the terrace
      this.fxHouse(du, ddv, hu, hv, H + 2, 2, B.red_wall, B.jade_tile, set, { door: [0, -1], rise: 0.9, ridge: B.gold_leaf, post: B.lacquer_wood });
      if (du === 0 && ddv === 0) { set(H + 3, B.gold_leaf); set(H + 4, B.gold_leaf); }
      return true;
    }
    set(H, ((du + dv) & 1) ? B.pale_sandstone : B.stone_bricks);
    if (au === 3 && dv === -iv + 3) { set(H + 1, B.stone_bricks); set(H + 2, B.stone_bricks); set(H + 3, B.lamp); set(H + 4, B.stone_slab); }
    if (du === 0 && dv === hc - hv - 4) { set(H + 1, B.stone_bricks); set(H + 2, B.campfire); }
    // the bell: two posts, a beam, a bronze bell hung under it
    if (du === iu - 2 && Math.abs(dv - (hc - hv - 4)) <= 1) { if (dv - (hc - hv - 4) !== 0) for (let y = H + 1; y <= H + 5; y++) set(y, B.lacquer_wood); else { set(H + 5, B.lacquer_wood); set(H + 4, B.copper_block || B.gold_leaf); set(H + 3, B.copper_block || B.gold_leaf); } set(H + 6, B.glazed_tile); }
    return true;
  },
  // one wing of a courtyard house (the four wings share one hipped roof ring)
  fxWing(du, dv, ia, ib, H, wall, roof, set) {
    const au = Math.abs(du), av = Math.abs(dv), outer = au === ia || av === ib, inner = Math.min(ia - au, ib - av) === 3;
    set(H, B.oak_planks);
    for (let y = H + 1; y <= H + 4; y++) set(y, outer ? ((au + av) % 4 === 0 ? B.lacquer_wood : y >= H + 3 ? B.shoji : wall) : inner ? ((au + av) % 3 === 0 ? B.lacquer_wood : y === H + 1 || y === H + 2 ? (((au + av) % 3 === 1) ? 0 : B.shoji) : wall) : 0);
    const ring = Math.min(ia - au, ib - av);
    set(H + 5 + (ring === 0 || ring === 3 ? 0 : 1), roof);
    if (ring === 1 || ring === 2) set(H + 7, roof);
  },
  // drum and bell towers: a stone base with arched passages along both streets, a pavilion under double eaves
  fxDrumTower(du, dv, D, bell, set, H) {
    const au = Math.abs(du), av = Math.abs(dv);
    const base = H + 9;
    if (au <= D && av <= D) {
      for (let y = H; y <= base; y++) set(y, (au <= 2 || av <= 2) && y > H && y <= H + 5 ? 0 : B.stone_bricks);
      set(base, B.cobble);
      if ((au === D || av === D) && ((au + av) & 1) === 0) set(base + 1, B.stone_bricks);
      const P = D - 3;
      if (au <= P && av <= P) {
        const e = au === P || av === P;
        for (let y = base + 1; y <= base + 8; y++) set(y, e ? (((au + av) % 3 === 0) ? B.lacquer_wood : y >= base + 5 ? B.shoji : B.red_wall) : (y === base + 4 ? B.oak_planks : 0));
        if (!e && au <= 1 && av <= 1) set(base + (bell ? 6 : 2), bell ? B.iron_block : B.red_wall);
        if (!e && au === 0 && av === 0) set(base + 7, B.lamp);
      }
      if (au <= P + 2 && av <= P + 2 && (au > P || av > P)) set(base + 5, bell ? B.glazed_tile : B.imperial_tile);
    }
    this.fxRoof(du, dv, D - 1, D - 1, base + 9, set, bell ? B.glazed_tile : B.imperial_tile, 0.8, B.gold_leaf);
    if (au <= D + 2 && av <= D + 2 && (au > D || av > D)) set(H, B.cobble);
  },
});

Object.assign(WorldGen.prototype, {
  fxKumoPlan() {
    let P = this.structCache.get('fxkumo');
    if (P) return P;
    const K = FXV.kumo, r = mulberry32(ihash(5, 7, 0xe4, this.seed)), h = [];
    for (let k = 0; k < 12; k++) {
      const a = k * 0.5236 + r() * 0.4, d = 10 + r() * (K.r - 16), hu = 3 + Math.floor(r() * 2), hv = 3 + Math.floor(r() * 3);
      const u = Math.round(K.u + Math.cos(a) * d), v = Math.round(K.v + Math.sin(a) * d);
      let gmax = -1e9, gmin = 1e9;
      for (const [a2, b2] of [[-hu, -hv], [hu, -hv], [-hu, hv], [hu, hv], [0, 0]]) { const gg = this.fxG(u + a2, v + b2); gmax = Math.max(gmax, gg); gmin = Math.min(gmin, gg); }
      if (h.some((q) => Math.abs(q.u - u) < q.hu + hu + 4 && Math.abs(q.v - v) < q.hv + hv + 4)) continue;
      h.push({ u, v, hu, hv, floor: gmax + 2, roof: r() < 0.6 ? B.thatch : B.glazed_tile, wall: r() < 0.5 ? B.pine_planks : B.oak_planks });
    }
    P = { h };
    this.structCache.set('fxkumo', P);
    return P;
  },
  // Kumo: stilt houses standing over the terraces, a little shrine above them
  fxKumo(u, v, set, g) {
    for (const q of this.fxKumoPlan().h) {
      const du = u - q.u, dv = v - q.v;
      if (Math.abs(du) > q.hu + 2 || Math.abs(dv) > q.hv + 2) continue;
      this.fxHouse(du, dv, q.hu, q.hv, q.floor, 1, q.wall, q.roof, set, { door: [0, 1], stilt: g, rise: 0.9, post: B.oak_log });
      // a ladder of steps down from the door
      if (du === 0 && dv > q.hv && dv <= q.hv + 2) { for (let y = g + 1; y < q.floor - (dv - q.hv - 1) * 1; y++) set(y, B.oak_planks); }
      return true;
    }
    // BX: a mountain temple and a dojo on stone terraces just outside the village
    for (const [ou, ov, kind] of [[44, 18, 'temple'], [-40, 30, 'dojo']]) {
      const K0 = FXV.kumo, cu = K0.u + ou, cv = K0.v + ov, du2 = u - cu, dv2 = v - cv;
      if (Math.abs(du2) > 10 || Math.abs(dv2) > 9) continue;
      const g0 = this.fxG(cu, cv) + 1;
      for (let y = g + 1; y <= g0; y++) set(y, B.stone_bricks);
      for (let y = g0 + 1; y <= g0 + 24; y++) set(y, 0);
      return (kind === 'temple' ? this.fxTempleHall(du2, dv2, 10, 9, g0, set, null) : this.fxDojo(du2, dv2, 10, 9, g0, set, null)) || true;
    }
    const K = FXV.kumo, du = u - (K.u - 30), dv = v - (K.v - 26);
    if (Math.abs(du) <= 6 && Math.abs(dv) <= 6) {
      const g0 = this.fxG(K.u - 30, K.v - 26);
      if (this.fxGateCol(du, dv + 6, g0, set)) return true;
      if (Math.abs(du) <= 3 && dv >= -2 && dv <= 4) { this.fxHouse(du, dv - 1, 2, 2, g0 + 1, 1, B.lacquer_wood, B.jade_tile, set, { door: [0, -1], ridge: B.gold_leaf, rise: 1 }); return true; }
    }
    return false;
  },
  // Shuimen: white walled houses along the canals, hump backed bridges, boats, lanterns on the quays
  fxShuimen(u, v, set, c, g) {
    const S = FXV.shui, H = SEA + 3, ru = fxRiverU(v);
    const onCanalU = Math.abs(u - S.cu) <= 4 && v > S.v0 - 6 && v < S.v1 + 6;
    const onCanalV = S.cv.find((cv) => Math.abs(v - cv) <= 4 && u > S.u0 - 2 && u < ru - 20);
    // hump bridges where the lanes cross the canals
    if (onCanalU && ((v - S.v0) % 40 + 40) % 40 < 4 && Math.abs(u - S.cu) <= 5) { const k = Math.abs(u - S.cu); set(H + 2 - Math.floor(k / 2), B.stone_bricks); if (((v - S.v0) % 40 + 40) % 40 === 0 || ((v - S.v0) % 40 + 40) % 40 === 3) set(H + 3 - Math.floor(k / 2), B.stone_bricks); return true; }
    if (onCanalV !== undefined && ((u - S.u0) % 36 + 36) % 36 < 4) { const k = Math.abs(v - onCanalV); set(H + 2 - Math.floor(k / 2), B.stone_bricks); const q = ((u - S.u0) % 36 + 36) % 36; if (q === 0 || q === 3) set(H + 3 - Math.floor(k / 2), B.stone_bricks); return true; }
    if (onCanalU || onCanalV !== undefined) {
      // boats tied along the canals: a plank hull under a thatch awning
      const along = onCanalU ? v : u, across = onCanalU ? u - S.cu : v - onCanalV, bk = ((along % 23) + 23) % 23;
      if (Math.abs(across - 2) <= 1 && bk >= 4 && bk <= 11) { set(SEA, B.oak_planks); if (Math.abs(across - 2) === 1 || bk === 4 || bk === 11) set(SEA + 1, B.oak_planks); if (bk >= 6 && bk <= 9) set(SEA + 3, B.thatch); if ((bk === 6 || bk === 9) && Math.abs(across - 2) === 1) set(SEA + 2, B.oak_log); return true; }
      return true;
    }
    if (u < S.u0 || u > S.u1 + 20 || v < S.v0 || v > S.v1) return false;
    // quays along the canals: stone edges, lanterns, stalls
    const qd = Math.min(Math.abs(u - S.cu) - 5, ...S.cv.map((cv) => Math.abs(v - cv) - 5));
    if (qd >= 0 && qd < 3) { set(H, B.stone_bricks); for (let y = H + 1; y <= H + 5; y++) set(y, 0); if (qd === 0 && (((u + v) % 9) + 9) % 9 === 0) { set(H + 1, B.stone_bricks); set(H + 2, B.lamp); } if (qd === 2 && (((u * 3 + v) % 13) + 13) % 13 < 3) { set(H + 1, B.oak_planks); set(H + 3, B.red_wall); } return true; }
    // houses: white walls, dark tile roofs with stepped gables, two storeys, a lane every 18 m
    const lu = ((u - S.u0) % 18 + 18) % 18, lv = ((v - S.v0) % 14 + 14) % 14;
    if (lu < 3 || lv < 2) { set(H, B.cobble); return true; }
    const r = mulberry32(ihash(Math.floor((u - S.u0) / 18), Math.floor((v - S.v0) / 14), 0xe5, this.seed));
    const kind = r();
    const hu = 3 + Math.floor(r() * 4), hv = 3 + Math.floor(r() * 3), cu = u - lu + 3 + 7 + Math.round((r() - 0.5) * (12 - 2 * hu)), cv = v - lv + 2 + 6 + Math.round((r() - 0.5) * (10 - 2 * hv));
    if (kind < 0.12) { set(H, B.grass); if (((u * 5 + v * 3) % 7) === 0) set(H + 1, B.fern); if (lu === 3 || lv === 2) { set(H + 1, B.plaster); set(H + 2, B.glazed_tile); } return true; }
    if (kind < 0.2) { set(H, B.stone_bricks); if ((u + v) % 6 === 0) { set(H + 1, B.oak_planks); set(H + 3, B.red_wall); } return true; }
    const st = 1 + (r() < 0.55 ? 1 : 0);
    set(H, B.cobble);
    this.fxHouse(u - cu, v - cv, hu, hv, H, st, r() < 0.85 ? B.plaster : B.pale_sandstone, r() < 0.75 ? B.glazed_tile : B.slate, set, { door: [0, r() < 0.5 ? -1 : 1], rise: 0.4 + r() * 0.4, balcony: st > 1 && r() < 0.3, post: B.oak_log });
    return true;
  },
  // Amihama: huts on stilts over the river, a plank walk, sampans, drying racks on the shore, houses behind
  fxAmihama(u, v, set, g, ru) {
    const A = FXV.ami, du = u - ru;
    if (v < A.v0 || v > A.v1 || du < -72 || du > -8) return false;
    const k = Math.floor((v - A.v0) / 20), pv = v - A.v0 - k * 20;
    if (du >= -34 && du <= -32) { set(SEA + 3, B.oak_planks); if (du === -34 && (pv % 4) === 0) for (let y = SEA - 6; y <= SEA + 2; y++) set(y, B.oak_log); return true; }
    if (du > -32 && du <= -18 && pv >= 4 && pv <= 15) { this.fxHouse(du + 25, pv - 9.5 | 0, 5, 4, SEA + 3, 1, B.oak_planks, B.thatch, set, { door: [-1, 0], stilt: SEA - 6, rise: 0.8 }); return true; }
    // sampans moored off the huts
    if (du >= -14 && du <= -10 && pv >= 2 && pv <= 9) { const e = du === -14 || du === -10 || pv === 2 || pv === 9; set(SEA, B.oak_planks); if (e) set(SEA + 1, B.oak_planks); if (!e && pv >= 4 && pv <= 6) set(SEA + 2, B.thatch); return true; }
    // drying racks on the shore
    if (du >= -52 && du <= -46 && pv >= 3 && pv <= 15) { if ((du === -52 || du === -46) && (pv === 3 || pv === 15)) for (let y = g + 1; y <= g + 3; y++) set(y, B.oak_log); if ((du === -52 || du === -46) && pv > 3 && pv < 15) { set(g + 4, B.oak_planks); if (pv % 2) set(g + 3, B.dead_bush); } return true; }
    if (du >= -70 && du <= -58 && pv >= 3 && pv <= 15) { this.fxHouse(du + 64, pv - 9, 4, 4, g, 1, B.oak_planks, B.thatch, set, { door: [1, 0], rise: 0.8 }); return true; }
    return false;
  },
  // the falls: water pouring off the pool's lip into the gorge
  fxVFalls(u, v, set, g) {
    const F = FXV.falls;
    if (u >= F.u - 2 && u <= F.u && Math.abs(v - F.v) <= 3) { for (let y = Math.max(g + 1, SEA); y <= F.H; y++) set(y, B.water); return true; }
    return false;
  },
  // the road: cobbles between gravel shoulders, a lantern post every so often
  fxRoadCol(u, v, set, g, c) {
    const d = fxRoadD(u, v);
    if (d > 2.6 || c.wl || g < SEA) return false;
    set(g, d < 1.6 ? B.cobble : B.gravel);
    for (let y = g + 1; y <= g + 4; y++) set(y, 0);
    if (d > 2 && (((u * 7 + v * 13) % 31) + 31) % 31 === 0) { set(g + 1, B.stone_bricks); set(g + 2, B.lamp); }
    return true;
  },
});
{
  // the old side's column writer gains the villages, the falls and the road
  const old0 = WorldGen.prototype.fxOldColumn;
  WorldGen.prototype.fxOldColumn = function (u, v, x, z, set, get, c, g, ru) {
    const K = FXV.kumo, S = FXV.shui;
    if (Math.abs(u - K.u) < K.r + 8 && Math.abs(v - K.v) < K.r + 8 && this.fxKumo(u, v, set, g)) return;
    if (u > S.u0 - 8 && v > S.v0 - 8 && v < S.v1 + 8 && u < ru - 18 && this.fxShuimen(u, v, set, c, g)) return;
    if (v > FXV.ami.v0 - 2 && v < FXV.ami.v1 + 2 && this.fxAmihama(u, v, set, g, ru)) return;
    if (Math.abs(u - FXV.falls.u) < 4 && Math.abs(v - FXV.falls.v) < 5 && this.fxVFalls(u, v, set, g)) return;
    old0.call(this, u, v, x, z, set, get, c, g, ru);
    if (!(u > FX.TOWN[0] && u < FX.TOWN[1] && v > FX.TOWN[2] && v < FX.TOWN[3])) this.fxRoadCol(u, v, set, g, c);
  };
  // no trees on the road, in the villages or the water town
  const nt0 = WorldGen.prototype.fxNoTree;
  WorldGen.prototype.fxNoTree = function (u, v) {
    if (nt0.call(this, u, v)) return true;
    if (fxRoadD(u, v) < 4) return true;
    if (u > FXV.falls.u - 30 && u < FXV.shui.u0 && Math.abs(v - FXV.falls.v) < 9) return true;
    const S = FXV.shui; if (u > S.u0 - 6 && u < S.u1 + 26 && v > S.v0 - 6 && v < S.v1 + 6) return true;
    if (Math.hypot(u - FXV.kumo.u, v - FXV.kumo.v) < FXV.kumo.r - 8) return true;
    if (v > FXV.ami.v0 && v < FXV.ami.v1 && u > fxRiverU(v) - 76) return true;
    return false;
  };
}

// lit floors for the skyline seen from far away (the Peak, the air): one warm band per lit floor on each face
Object.assign(WorldGen.prototype, {
  fxGlowLot(i, j) {
    const L = this.fxLot(i, j), a = AREA.fareast, out = [];
    if (!a || !L.b.length) return out;
    const H = FX.CITY_H, W = (u, v) => areaToWorld(a, u, v), D = (nu, nv) => [nu * a.dirX - nv * a.dirZ, nu * a.dirZ + nv * a.dirX];
    for (const b of L.b) {
      if (b.top < H + 24 || b.podium) continue;
      const faces = [[b.u1 + 0.7, (b.v0 + b.v1) / 2, 1, 0, b.v1 - b.v0], [b.u0 - 0.7, (b.v0 + b.v1) / 2, -1, 0, b.v1 - b.v0], [(b.u0 + b.u1) / 2, b.v1 + 0.7, 0, 1, b.u1 - b.u0], [(b.u0 + b.u1) / 2, b.v0 - 0.7, 0, -1, b.u1 - b.u0]];
      for (let y = H + 6; y < b.top - 4; y += 8) for (let f = 0; f < 4; f++) {
        if (rand01(y, b.lit & 1023, 90 + f, this.seed) > 0.42) continue;
        const [fu, fv, nu, nv, len] = faces[f];
        const shrink = b.taper ? (y - H) * b.taper : 0;
        const [x, z] = W(fu - nu * shrink, fv - nv * shrink);
        out.push({ p: [x, y, z], n: D(nu, nv), t: D(-nv, nu), w: Math.max(4, (len - 2 * shrink) * 0.82), h: 2.4, warm: rand01(y, b.lit & 511, 97, this.seed) < 0.75 });
      }
    }
    return out;
  },
});
