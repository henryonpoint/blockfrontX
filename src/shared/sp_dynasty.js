// ---------------------------------------------------------------- BX: The Sun Dynasty (set pieces)
// Local frame: the great river meanders along v at u ~ 40; the builders' plateau lies at negative u.
// A pyramid rises in courses on its plate with a long mudbrick ramp from the floodplain, scaffolds around the
// working top and a passage to a granite chamber; a temple faces the river behind a painted pylon and two
// obelisks; a rose granite quarry is cut in terraces into the hill; reed marshes and irrigated fields line the
// banks, with a stone quay and moored barges. All voxels.
const DY_PYR = { u: -170, v: -65, half: 52, done: 34, casing: 18 };
const DY_TEM = { u0: -126, u1: -44, v0: 114, v1: 196, ax: 155 };
const DY_QUARRY = [-310, 120];

Object.assign(WorldGen.prototype, {
  dyH0() { return SEA + 8; },
  // pyramid: courses, casing, ramp, scaffolds, passage and chamber
  dyPyramidColumn(u, v, set) {
    const P = DY_PYR, H0 = this.dyH0();
    const du = u - P.u, dv = v - P.v, d = Math.max(Math.abs(du), Math.abs(dv));
    if (d > P.half) return false;
    const lv = Math.min(P.half - d, P.done);
    for (let l = 0; l <= lv; l++) {
      const y = H0 + 1 + l;
      let id = l === lv ? (lv <= P.casing ? B.limestone : B.sandstone_blocks) : l >= lv - 1 ? B.sandstone_blocks : B.sandstone;
      // the top course is still being laid
      if (lv === P.done && l === lv && rand01(u, v, 61, this.seed) < 0.35) id = 0;
      set(y, id);
    }
    // the passage from the north face and the burial chamber lined with granite
    const py = H0 + 9;
    if (Math.abs(du + 0.5) <= 1 && dv > 5 && dv <= P.half - 8) { set(py, 0); set(py + 1, 0); set(py - 1, B.red_granite); set(py + 2, B.red_granite); }
    if (Math.abs(du) <= 5 && Math.abs(dv) <= 5) {
      const wall = Math.abs(du) === 5 || Math.abs(dv) === 5;
      for (let y = py - 1; y <= py + 5; y++) set(y, wall || y === py - 1 || y === py + 5 ? B.red_granite : 0);
      if (!wall && Math.abs(du) <= 1 && Math.abs(dv) <= 2) set(py, B.gold_leaf);
      if (wall && (Math.abs(du) === 0 || Math.abs(dv) === 0) && !(dv === 5 && Math.abs(du) <= 1)) set(py + 3, B.lamp);
      if (dv === 5 && Math.abs(du + 0.5) <= 1) { set(py, 0); set(py + 1, 0); }
    }
    // scaffolds around the working top
    if (d >= P.half - P.done - 3 && d < P.half - P.done && ((u & 3) === 0 || (v & 3) === 0)) {
      const base = H0 + 1 + (P.half - d), top = H0 + 1 + P.done + 2;
      if ((u & 3) === 0 && (v & 3) === 0) for (let y = base; y <= top; y++) set(y, B.oak_log);
      else for (let y = base + 1; y <= top; y++) if ((y - H0) % 4 === 0) set(y, B.oak_planks);
    }
    return true;
  },
  dyRampColumn(u, v, set, c) {
    const P = DY_PYR, H0 = this.dyH0();
    if (Math.abs(v - P.v) > 5) return false;
    const start = P.u + (P.half - P.done);
    if (u < start) return false;
    const y = Math.round(H0 + 1 + P.done - (u - start) / 2.5);
    const dd = Math.max(Math.abs(u - P.u), Math.abs(v - P.v));
    const g = Math.max(Math.floor(c.h), dd <= P.half ? H0 + 1 + Math.min(P.half - dd, P.done) : 0);
    if (y <= g) return false;
    const side = Math.abs(v - P.v) === 5;
    for (let k = g + 1; k <= y; k++) set(k, B.mudbrick);
    if (side) set(y + 1, B.mudbrick);
    // sledges hauling blocks up the ramp
    if (!side && Math.abs(v - P.v) <= 1 && ((u - start) % 23 + 23) % 23 < 3) { set(y + 1, B.oak_planks); if (((u - start) % 23 + 23) % 23 === 1) set(y + 2, B.sandstone_blocks); }
    return true;
  },
  dyCampColumn(u, v, set) {
    const H0 = this.dyH0();
    // workers' houses along the south edge of the plate
    if (v >= -150 && v <= -124 && u >= -244 && u <= -100) {
      const hu = ((u + 244) % 11 + 11) % 11, hv = ((v + 150) % 13 + 13) % 13;
      if (hu < 7 && hv < 8) {
        const e = hu === 0 || hu === 6 || hv === 0 || hv === 7;
        const door = hv === 7 && hu === 3;
        for (let y = H0 + 1; y <= H0 + 4; y++) set(y, e ? (door && y <= H0 + 2 ? 0 : B.mudbrick) : 0);
        set(H0 + 5, e ? B.mudbrick : B.thatch);
        if (!e && hu === 1 && hv === 1) set(H0 + 1, B.campfire);
        return true;
      }
      if (hu >= 8 && hv === 3 && rand01(u, v, 62, this.seed) < 0.5) { set(H0 + 1, B.sandstone_blocks); return true; }
    }
    // stacks of dressed blocks beside the ramp foot
    if (u >= -112 && u <= -92 && ((v >= -95 && v <= -76) || (v >= -54 && v <= -35))) {
      const su = ((u + 112) % 4 + 4) % 4, sv = ((v + 95) % 4 + 4) % 4;
      if (su < 3 && sv < 3) { const n = 1 + Math.floor(rand01(Math.floor((u + 112) / 4), Math.floor((v + 95) / 4), 63, this.seed) * 3); for (let k = 1; k <= n; k++) set(H0 + k, B.sandstone_blocks); }
      return true;
    }
    // the gilded capstone waiting on its sledge
    const cu = -100, cv = -108, du = u - cu, dv = v - cv;
    if (Math.abs(du) <= 3 && Math.abs(dv) <= 3) {
      set(H0 + 1, B.oak_planks);
      const dd = Math.max(Math.abs(du), Math.abs(dv));
      if (dd <= 2) set(H0 + 2, B.gold_leaf);
      if (dd <= 1) set(H0 + 3, B.gold_leaf);
      if (dd === 0) set(H0 + 4, B.gold_leaf);
      return true;
    }
    return false;
  },
  // the temple: enclosure, pylon, court with colonnades, hypostyle hall, sanctuary, obelisks, avenue
  dyTempleColumn(u, v, x, z, set, c) {
    const T = DY_TEM, H = SEA + 3;
    if (u < T.u0 - 6 || u > T.u1 + 14 || v < T.v0 - 6 || v > T.v1 + 6) return false;
    const inside = u > T.u0 && u < T.u1 && v > T.v0 && v < T.v1;
    const onWall = (u === T.u0 || u === T.u1 || v === T.v0 || v === T.v1) && u >= T.u0 && u <= T.u1 && v >= T.v0 && v <= T.v1;
    const dax = v - T.ax;
    // obelisks before the pylon
    for (const ov of [T.ax - 12, T.ax + 11]) {
      const ou = T.u1 + 8, a = u - ou, b = v - ov;
      if (a >= 0 && a <= 1 && b >= 0 && b <= 1) {
        set(H, B.sandstone_blocks); set(H + 1, B.sandstone_blocks);
        for (let y = H + 2; y <= H + 21; y++) set(y, B.red_granite);
        if (a === 0 && b === 0) { set(H + 22, B.gold_leaf); set(H + 23, B.gold_leaf); } else set(H + 22, B.gold_leaf);
        return true;
      }
    }
    if (!inside && !onWall) {
      set(H, Math.abs(dax) <= 3 && u > T.u1 ? B.sandstone_blocks : B.sand);
      return u <= T.u1;
    }
    // pylon: two tapering towers with painted river faces and a gate between
    if (u >= T.u1 - 6) {
      const gate = Math.abs(dax) <= 3;
      const tw = v < T.ax ? v - T.v0 : T.v1 - v;
      set(H, B.sandstone_blocks);
      for (let y = H + 1; y <= H + 22; y++) {
        const k = Math.floor((y - H) / 6), back = T.u1 - u;
        // battered walls: the faces lean back as the towers rise, with a cornice at the top
        const cornice = y === H + 22;
        if (!gate && (tw < k - (cornice ? 1 : 0) || back < k - (cornice ? 1 : 0))) continue;
        let id = back === k && !cornice ? B.painted_plaster : B.sandstone_blocks;
        if (gate) id = y >= H + 15 ? (back === 0 ? B.gold_leaf : B.sandstone_blocks) : 0;
        if (gate && y > H + 17) id = 0;
        if (!gate && y === H + 22 - Math.floor(k / 2)) id = B.sandstone_blocks;
        set(y, id);
      }
      return true;
    }
    set(H, (((u >> 1) + (v >> 1)) & 1) ? B.sandstone_blocks : B.pale_sandstone);
    // enclosure wall
    if (onWall) { for (let y = H + 1; y <= H + 7; y++) set(y, B.mudbrick); set(H + 8, B.sandstone_blocks); return true; }
    const col = (cu, cv, top) => {
      const a = ((u - cu) % 5 + 5) % 5, b = ((v - cv) % 5 + 5) % 5;
      if (a < 2 && b < 2) { for (let y = H + 1; y < top - 1; y++) set(y, (y - H) % 3 === 0 ? B.painted_plaster : B.sandstone_blocks); set(top - 1, B.painted_plaster); set(top, B.sandstone_blocks); return true; }
      return false;
    };
    // open court with colonnades down both sides, roofed aisles
    if (u > -82) {
      const aisle = v < T.v0 + 9 || v > T.v1 - 9;
      if (aisle) {
        if ((v === T.v0 + 6 || v === T.v0 + 7 || v === T.v1 - 7 || v === T.v1 - 6) && col(-81, T.v0 + 6, H + 11)) return true;
        set(H + 11, B.sandstone_blocks);
        return true;
      }
      // a sacred pool in the court
      if (Math.abs(dax) <= 6 && u > -76 && u < -60) { set(H, B.water); set(H - 1, B.sandstone_blocks); if (Math.abs(dax) === 6 || u === -75 || u === -61) set(H, B.sandstone_blocks); }
      return true;
    }
    // hypostyle hall: a forest of columns under a stone roof with a clerestory down the middle
    if (u > -106) {
      if (u === -82 || u === -105) { for (let y = H + 1; y <= H + 14; y++) set(y, Math.abs(dax) <= 2 && y <= H + 8 ? 0 : B.sandstone_blocks); return true; }
      const tall = Math.abs(dax) <= 6;
      if (col(-104, T.ax + 1, tall ? H + 14 : H + 11)) return true;
      set(tall ? H + 15 : H + 12, B.sandstone_blocks);
      if (!tall && Math.abs(dax) === 7) for (let y = H + 12; y <= H + 15; y++) set(y, y === H + 15 ? B.sandstone_blocks : 0);
      if (Math.abs(dax) <= 1 && ((u + 200) % 6) === 0) set(H + 1, B.lamp);
      return true;
    }
    // sanctuary: a closed chamber, painted inside, the gilded shrine at its heart
    const sw = u === -106 || u === T.u0 + 1 || Math.abs(dax) === 10;
    if (Math.abs(dax) <= 10 && u > T.u0) {
      for (let y = H + 1; y <= H + 10; y++) set(y, sw ? (u === -106 && Math.abs(dax) <= 1 && y <= H + 5 ? 0 : B.painted_plaster) : (y === H + 10 ? B.sandstone_blocks : 0));
      if (!sw && Math.abs(dax) <= 1 && u > T.u0 + 2 && u < T.u0 + 6) { set(H + 1, B.gold_leaf); set(H + 2, B.gold_leaf); }
      if (!sw && Math.abs(dax) === 8 && (u & 3) === 0) set(H + 1, B.lamp);
      return true;
    }
    return true;
  },
  // the quarry: terraces cut into rose granite, an unfinished obelisk still in its trench
  dyQuarryColumn(u, v, x, z, set, c) {
    const qd = Math.hypot(u - DY_QUARRY[0], v - DY_QUARRY[1]);
    if (qd > 48) return false;
    const top = Math.floor(c.h);
    const steps = Math.floor((48 - qd) / 7);
    const floor = top - steps * 3;
    for (let y = floor + 1; y <= top + 2; y++) set(y, 0);
    set(floor, B.red_granite);
    // the obelisk lying along u on the pit floor
    const ou = u - (DY_QUARRY[0] - 14), ov = v - DY_QUARRY[1];
    if (ou >= 0 && ou <= 30 && Math.abs(ov) <= 3) {
      const pf = top - 6 * 3;
      if (Math.abs(ov) <= 1 + (ou < 26 ? 0 : -1)) for (let y = pf - 2; y <= pf - 1 + (ou < 28 ? 1 : 0); y++) set(y, B.red_granite);
      else for (let y = pf - 3; y <= pf; y++) set(y, 0);
    }
    if (steps > 0 && rand01(u, v, 64, this.seed) < 0.02) set(floor + 1, B.rubble);
    return true;
  },
  // riverside: quay, jetties, barges, irrigated fields, papyrus
  dyRiverColumn(u, v, x, z, set, get, c) {
    const ru = dynRiverU(v), du = u - ru;
    const T = DY_TEM;
    // stone quay on the west bank in front of the temple avenue, with a stair down to the water
    if (v > T.ax - 26 && v < T.ax + 26 && du > -34 && du < -18) {
      if (du < -22) { for (let y = SEA - 3; y <= SEA + 2; y++) set(y, B.sandstone_blocks); for (let y = SEA + 3; y <= SEA + 5; y++) set(y, 0); }
      else { const st = Math.floor((du + 22) / 1); for (let y = SEA - 3; y <= SEA + 2 - st; y++) set(y, B.sandstone_blocks); for (let y = SEA + 3 - st; y <= SEA + 2; y++) set(y, y <= SEA ? B.water : 0); }
      if (du === -23 && ((v % 6) + 6) % 6 === 0) set(SEA + 3, B.oak_log);
      return true;
    }
    // avenue from the quay to the pylon
    if (Math.abs(v - T.ax) <= 3 && u > T.u1 + 14 && du <= -34) {
      const g = Math.max(Math.floor(c.h), SEA + 2);
      for (let y = Math.floor(c.h) + 1; y <= g; y++) set(y, B.sandstone_blocks);
      set(g, B.sandstone_blocks);
      for (let y = g + 1; y < g + 4; y++) set(y, 0);
      return true;
    }
    if (Math.abs(v - T.ax) <= 6 && Math.abs(v - T.ax) >= 5 && u > T.u1 + 16 && du <= -36 && ((u % 7) + 7) % 7 < 3) {
      const g = Math.max(Math.floor(c.h), SEA + 2);
      set(g + 1, B.sandstone_blocks); set(g + 2, ((u % 7) + 7) % 7 === 0 ? B.sandstone_blocks : 0);
      return true;
    }
    // timber jetties and moored barges
    for (const jv of [T.ax - 18, T.ax + 18]) {
      if (Math.abs(v - jv) <= 1 && du >= -18 && du <= -6) { set(SEA + 1, B.oak_planks); if (Math.abs(v - jv) === 1 && ((u % 4) + 4) % 4 === 0) { set(SEA, B.oak_log); set(SEA - 1, B.oak_log); set(SEA - 2, B.oak_log); } return true; }
      const bu = ru - 12, bv = jv + (jv < T.ax ? -5 : 5), a = u - bu, b = v - bv;
      const L = 9, Wd = 2.6;
      const prof = Wd * Math.sqrt(Math.max(0, 1 - (b / (L + 0.5)) ** 2));
      if (Math.abs(b) <= L && Math.abs(a) <= prof + 0.4) {
        const rim = Math.abs(a) > prof - 0.8 || Math.abs(b) === L;
        set(SEA, B.oak_planks);
        if (rim) { set(SEA + 1, B.oak_planks); if (Math.abs(b) >= L - 1) set(SEA + 2, B.oak_planks); }
        else set(SEA + 1, 0);
        if (a === 0 && b === 0) for (let y = SEA + 1; y <= SEA + 11; y++) set(y, B.oak_log);
        if (a === 0 && Math.abs(b) <= 3) for (let y = SEA + 5; y <= SEA + 10; y++) if (b !== 0 || y === SEA + 10) set(y, y === SEA + 10 || y === SEA + 5 ? B.oak_log : B.plaster);
        return true;
      }
    }
    // irrigated fields on the floodplain: strips of crops between canals
    if (c.flood > 0.6 && c.h > SEA + 0.8 && Math.abs(du) > 36 && c.urban < 0.3) {
      const g = Math.floor(c.h);
      if (get(g + 1) !== 0) return false;
      const canal = ((v % 48) + 48) % 48 === 0;
      if (canal) { set(g, B.water); set(g - 1, B.clay); return true; }
      const strip = Math.floor(((v % 48) + 48) % 48 / 6), kind = ihash(Math.floor(v / 48), strip, Math.floor(u / 40), this.seed) % 4;
      if (kind === 0) { set(g, ((u & 1) === 0) ? B.dirt : B.mud); }
      else if (kind === 1 && rand01(x, 65, z, this.seed) < 0.8) set(g + 1, B.tall_grass);
      else if (kind === 2 && (u & 1) === 0 && rand01(x, 66, z, this.seed) < 0.7) set(g + 1, B.fern);
      return true;
    }
    // papyrus thickets in the marsh and along the banks
    if ((c.swamp > 0.35 || (Math.abs(du) > 29 && Math.abs(du) < 36)) && c.h > SEA - 1.2) {
      const g = Math.floor(c.h);
      if (g >= SEA && get(g + 1) === 0 && rand01(x, 67, z, this.seed) < 0.55 && this.sD.n2(x / 9, z / 9) > -0.3) { set(g + 1, B.papyrus); if (rand01(x, 68, z, this.seed) < 0.5) set(g + 2, B.papyrus); }
      return true;
    }
    return false;
  },
  dyColumn(a, u, v, x, z, set, get, c) {
    if (Math.abs(v) > 520 || u < -520 || u > 360) return;
    const pyr = this.dyPyramidColumn(u, v, set);
    if (this.dyRampColumn(u, v, set, c) || pyr) return;
    if (this.dyTempleColumn(u, v, x, z, set, c)) return;
    if (this.dyCampColumn(u, v, set)) return;
    if (this.dyQuarryColumn(u, v, x, z, set, c)) return;
    this.dyRiverColumn(u, v, x, z, set, get, c);
  },
  stamp_dynasty(a, blocks, x0, z0, cols) {
    this._stampColumns(a, blocks, x0, z0, cols, (u, v, x, z, set, get, c) => this.dyColumn(a, u, v, x, z, set, get, c));
  },
  top_dynasty(a, u, v) {
    const P = DY_PYR, d = Math.max(Math.abs(u - P.u), Math.abs(v - P.v));
    if (d <= P.half) return { h: this.dyH0() + 2 + Math.min(P.half - d, P.done), layer: P.half - d <= P.casing ? LAYER.limestone : LAYER.sandstone_blocks };
    const T = DY_TEM;
    if (u >= T.u1 - 6 && u <= T.u1 && v >= T.v0 && v <= T.v1 && Math.abs(v - T.ax) > 3) return { h: SEA + 25, layer: LAYER.sandstone_blocks };
    if (u > T.u0 && u < T.u1 && v > T.v0 && v < T.v1) return { h: SEA + 17, layer: LAYER.sandstone_blocks };
    return null;
  },
});

// ---------------------------------------------------------------- BX: the Sun Dynasty, grown into a living ancient world
// A walled city on the west bank north of the temple (gates on all four sides, towers, a palace, a market, a city
// temple, streets of mudbrick houses, a river gate with docks); an avenue of guardian lions from the south gate
// to the pyramid; two finished queens' pyramids beside the great one; sailing boats on the river; two oases in
// the eastern desert. The open desert plateau west of the pyramid is left for chariots.
const DY_CITY = { u0: -250, u1: 0, v0: 225, v1: 445, H: SEA + 5, av: 335, st: -150 };
const DY_GATES = [['w', -250, 335], ['e', 0, 335], ['s', -150, 225], ['n', -110, 445]];
const DY_PALACE = { u0: -240, u1: -172, v0: 366, v1: 436 };
const DY_MARKET = { u0: -182, u1: -118, v0: 306, v1: 364 };
const DY_CTEMPLE = { u0: -92, u1: -26, v0: 236, v1: 296 };
const DY_AVENUE = { u: -150, v0: -6, v1: 222 };
const DY_QUEENS = [[-268, 6, 13], [-268, -34, 11]];
const DY_OASES = [[232, -140, 26], [300, 236, 21], [-410, -250, 18]];
const DY_BOATS = [[-330, 8], [-190, -9], [60, 10], [262, -11], [395, 9], [470, -8], [-440, -10]];
// Conquest and Team Deathmatch battle sites (AREA_BATTLE in areas.js): two bases and five control points in
// area-local (u, v), ordered from the first base to the second
AREA_BATTLE.dynasty = [
  { name: 'The South Gate', c: [-150, 239], bases: [[-150, 160], [-150, 318]], pts: [['A', -188, 200], ['B', -150, 228], ['C', -112, 262], ['D', -200, 284], ['E', -136, 300]] },
  { name: 'The Pyramid Plain', c: [-308, -94], bases: [[-390, -60], [-226, -128]], pts: [['A', -350, -20], ['B', -318, -92], ['C', -290, -14], ['D', -262, -66], ['E', -240, -150]] },
  { name: 'The Temple and the Quay', c: [-82, 155], bases: [[8, 150], [-172, 160]], pts: [['A', -14, 128], ['B', -34, 172], ['C', -64, 150], ['D', -94, 160], ['E', -140, 196]] },
];
AREA_SPAWN.dynasty = [-150, 186];

Object.assign(WorldGen.prototype, {
  dyShape(x, z, o, u, v, w, h) {
    const ru = dynRiverU(v), du = u - ru;
    const vw = sstep(560, 470, Math.abs(v)) * w;
    // flat green floodplain on both banks, the river cut into it
    const flood = sstep(120, 70, Math.abs(du) + this.sD.n2(x / 60, z / 60) * 18) * vw;
    h = lerp(h, SEA + 1.4 + this.sD.n2(x / 33, z / 33) * 0.5, flood);
    const marsh = sstep(150, 60, Math.abs(v + 260)) * sstep(95, 40, Math.abs(du)) * vw;
    if (marsh > 0) h = lerp(h, SEA - 0.4 + this.sD.n2(x / 7, z / 7) * 0.7, marsh);
    const ch = sstep(30, 20, Math.abs(du)) * vw;
    if (ch > 0) { h = lerp(h, SEA - 4.2, ch); o.river = Math.max(o.river, ch); }
    // the west-bank plateau where the builders work
    const west = sstep(-70, -130, du) * vw;
    h = lerp(h, Math.max(h * 0.25 + (SEA + 8) * 0.75, SEA + 6), west * sstep(560, 300, Math.abs(v)) * (1 - flood));
    const pyr = sstep(30, 0, rectDist(u, v, -290, -90, -150, 24)) * vw;
    const tem = sstep(24, 0, rectDist(u, v, -132, -26, 108, 202)) * vw;
    const qua = sstep(50, 0, Math.hypot(u + 310, v - 120) - 60) * vw;
    // the city stands on a raised plate above the flood, its river side a quay
    const city = sstep(22, 0, rectDist(u, v, DY_CITY.u0 - 4, DY_CITY.u1 + 4, DY_CITY.v0 - 4, DY_CITY.v1 + 4)) * vw;
    const dock = sstep(6, 0, rectDist(u, v, DY_CITY.u1, ru - 24, 300, 372)) * vw;
    // the avenue of lions runs on a levelled causeway
    const ave = sstep(16, 0, rectDist(u, v, DY_AVENUE.u - 14, DY_AVENUE.u + 14, DY_AVENUE.v0, DY_AVENUE.v1)) * vw;
    if (pyr > 0) h = lerp(h, SEA + 8, pyr);
    if (tem > 0) h = lerp(h, SEA + 3, tem);
    if (qua > 0) h = lerp(h, SEA + 24 + this.sD.n2(x / 40, z / 40) * 3, qua);
    if (ave > 0) h = lerp(h, lerp(SEA + 8, DY_CITY.H, sstep(150, 222, v)), ave * (1 - tem));
    if (city > 0) h = lerp(h, DY_CITY.H, city);
    if (dock > 0) h = lerp(h, SEA + 2, dock * (1 - ch));
    // oases: a pool in a hollow of the dunes, ringed by grass and date palms
    let oasis = 0;
    for (const [ou, ov, r] of DY_OASES) {
      const d = Math.hypot(u - ou, v - ov) + this.sD.n2(x / 19, z / 19) * 5;
      if (d > r + 46) continue;
      const W = SEA + 6;
      const bowl = W + Math.max(0, d - r) * 0.22;
      const k = sstep(r + 46, r + 8, d) * vw;
      h = lerp(h, Math.min(h, bowl + 1), k);
      if (d < r) { h = W - 2.2 + (d / r) * 1.4; o.wl = W; }
      oasis = Math.max(oasis, sstep(r + 26, r + 6, d) * vw);
    }
    o.oasis = oasis;
    o.flood = Math.max(flood, marsh, oasis * (o.wl ? 0 : 1)) * (1 - ch) * (1 - city);
    o.desert *= 1 - Math.max(flood, marsh, oasis, city) * 0.95;
    o.mesa *= 1 - Math.max(pyr, tem, qua, flood, city, ave, oasis);
    o.urban = Math.max(pyr, tem, city, ave * 0.6);
    o.village = Math.max(o.village, Math.max(pyr, tem, qua, city, ave) > 0.3 ? 1 : 0);
    o.swamp = marsh > 0.4 ? marsh : o.swamp * (1 - vw);
    o.lake = 0;
    return h;
  },
  // ------------------------------------------------------------ the city
  dyCityColumn(u, v, x, z, set, get, c) {
    const C = DY_CITY, H = C.H;
    if (u < C.u0 - 12 || u > C.u1 + 12 || v < C.v0 - 12 || v > C.v1 + 12) return false;
    const g = Math.floor(c.h);
    // gates: a passage through the wall between two tall towers
    for (const [side, gu, gv] of DY_GATES) {
      const along = side === 'w' || side === 'e' ? v - gv : u - gu, across = side === 'w' || side === 'e' ? u - gu : v - gv;
      const out = side === 'w' || side === 's' ? -1 : 1;
      if (Math.abs(along) <= 12 && Math.abs(across) <= 7) {
        set(H, B.sandstone_blocks);
        if (Math.abs(along) <= 3) {
          for (let y = H + 1; y <= H + 9; y++) set(y, 0);
          for (let y = H + 10; y <= H + 12; y++) set(y, B.mudbrick);
          if (Math.abs(across) <= 1) set(H + 13, B.sandstone_blocks);
          if (Math.abs(along) === 3 && across * out === 5) set(H + 7, B.lamp);
          return true;
        }
        // flanking towers with a battered face and a painted band
        const tt = H + 18;
        for (let y = H + 1; y <= tt; y++) set(y, y === H + 13 || y === H + 14 ? B.painted_plaster : B.mudbrick);
        if (Math.abs(along) === 12 || Math.abs(across) === 7 ? ((along + across) & 1) === 0 : false) set(tt + 1, B.mudbrick);
        if (Math.abs(along) === 7 && across === 0) set(tt + 1, B.lamp);
        return true;
      }
    }
    // the wall: five blocks thick, a walk on top behind crenellations, towers every 44 m
    const dw = Math.min(u - C.u0, C.u1 - u, v - C.v0, C.v1 - v);
    if (dw >= -4 && dw < 5 && u > C.u0 - 5 && u < C.u1 + 5 && v > C.v0 - 5 && v < C.v1 + 5) {
      const onU = Math.min(u - C.u0, C.u1 - u) < Math.min(v - C.v0, C.v1 - v);
      const run = onU ? v - C.v0 : u - C.u0;
      const tower = (((run + 4) % 44) + 44) % 44 < 9 || Math.min(Math.abs(u - C.u0), Math.abs(u - C.u1)) < 5 && Math.min(Math.abs(v - C.v0), Math.abs(v - C.v1)) < 5;
      const t = tower && dw >= -4 ? H + 15 : H + 10;
      for (let y = Math.min(g, H) - 2; y <= t; y++) set(y, y <= H ? B.sandstone_blocks : B.mudbrick);
      for (let y = t + 1; y <= t + 3; y++) set(y, 0);
      const outer = dw < -2 || (tower && dw < -2);
      if ((dw <= -3 || dw >= 4) && ((run & 1) === 0)) set(t + 1, B.mudbrick);
      if (tower && dw === 0 && ((run + 4) % 44 + 44) % 44 === 4) set(t + 1, B.lamp);
      return true;
    }
    if (dw < 0) return u > C.u0 - 12 && u < C.u1 + 12 && v > C.v0 - 12 && v < C.v1 + 12 && false;
    // inside: paving, the palace, market, temple, houses
    if (this.dyPalace(u, v, set, H)) return true;
    if (this.dyMarket(u, v, set, H)) return true;
    if (this.dyCityTemple(u, v, set, H)) return true;
    // the two main streets, paved and kept clear
    if (Math.abs(v - C.av) <= 6 || Math.abs(u - C.st) <= 6 || (Math.abs(u + 110) <= 3 && v > C.av)) {
      set(H, Math.abs(v - C.av) <= 6 && Math.abs(u - C.st) <= 6 ? B.pale_sandstone : B.sandstone_blocks);
      for (let y = H + 1; y <= H + 6; y++) set(y, 0);
      if ((Math.abs(v - C.av) === 6 && ((u % 16) + 16) % 16 === 0) || (Math.abs(u - C.st) === 6 && ((v % 16) + 16) % 16 === 0)) { set(H + 1, B.sandstone_blocks); set(H + 2, B.sandstone_blocks); set(H + 3, B.lamp); }
      return true;
    }
    return this.dyHouse(u, v, set, H);
  },
  // houses on 18 m lots between lanes: mudbrick or limewashed walls, one or two storeys, flat roofs with parapets
  dyHouse(u, v, set, H) {
    const C = DY_CITY, L = 18;
    const lu = u - C.u0 - 5, lv = v - C.v0 - 5;
    const iu = Math.floor(lu / L), iv = Math.floor(lv / L), pu = lu - iu * L, pv = lv - iv * L;
    set(H, B.sand);
    for (let y = H + 1; y <= H + 12; y++) set(y, 0);
    if (pu < 3 || pv < 3) { if ((pu < 3) !== (pv < 3) && rand01(u, v, 71, this.seed) < 0.03) set(H + 1, B.terracotta); return true; } // lanes
    const r = mulberry32(ihash(iu, iv, 0x5d, this.seed));
    const k = r();
    if (k < 0.1) { if (((pu + pv) & 3) === 0) set(H + 1, B.tall_grass); return true; } // a garden plot
    const x0 = 3 + Math.floor(r() * 2), x1 = L - 1 - Math.floor(r() * 2), y0 = 3 + Math.floor(r() * 2), y1 = L - 1 - Math.floor(r() * 2);
    if (pu < x0 || pu > x1 || pv < y0 || pv > y1) return true;
    const two = r() < 0.4, rich = r() < 0.3, top = H + (two ? 9 : 5);
    const wallId = rich ? B.plaster : B.mudbrick;
    const e = pu === x0 || pu === x1 || pv === y0 || pv === y1;
    // a courtyard in the back half of larger houses
    const court = !two && x1 - x0 > 9 && pu > x0 + 2 && pu < x0 + 7 && pv > y0 + 2 && pv < y1 - 2;
    const doorSide = r() < 0.5 ? 0 : 1, mid = doorSide ? Math.floor((x0 + x1) / 2) : Math.floor((y0 + y1) / 2);
    const door = e && (doorSide ? pv === y0 && pu === mid : pu === x0 && pv === mid);
    if (court) { set(H, B.sandstone_blocks); if (pu === x0 + 4 && pv === y0 + 4 && r() < 0.6) set(H + 1, B.campfire); return true; }
    for (let y = H + 1; y <= top; y++) {
      let id = e ? wallId : 0;
      if (door && y <= H + 2) id = 0;
      if (e && (y - H) % 4 === 3 && !door && ((pu + pv) % 4) === 1) id = 0; // small windows
      if (!e && two && y === H + 5) id = B.oak_planks;
      set(y, id);
    }
    set(top, e ? wallId : B.mudbrick);
    if (e) set(top + 1, ((pu + pv) & 1) ? wallId : 0);
    if (rich && e && ((pu + pv) & 3) === 0) set(top - 1, B.painted_plaster);
    return true;
  },
  dyPalace(u, v, set, H) {
    const P = DY_PALACE;
    if (u < P.u0 || u > P.u1 || v < P.v0 || v > P.v1) return false;
    const e = u === P.u0 || u === P.u1 || v === P.v0 || v === P.v1, gate = v === P.v0 && Math.abs(u + 206) <= 2;
    set(H, (((u >> 1) + (v >> 1)) & 1) ? B.pale_sandstone : B.sandstone_blocks);
    for (let y = H + 1; y <= H + 14; y++) set(y, 0);
    if (e) { for (let y = H + 1; y <= H + 8; y++) set(y, gate && y <= H + 5 ? 0 : y >= H + 7 ? B.painted_plaster : B.plaster); if (!gate && ((u + v) & 1)) set(H + 9, B.plaster); return true; }
    // the throne hall at the back: a forest of painted columns under a roof
    if (v >= 404) {
      const he = v === 404 || v === P.v1 - 1 || u === P.u0 + 1 || u === P.u1 - 1;
      if (he && !(v === 404 && Math.abs(u + 206) <= 3)) { for (let y = H + 1; y <= H + 11; y++) set(y, y === H + 9 ? B.painted_plaster : B.sandstone_blocks); return true; }
      if (((u + 240) % 5) < 2 && ((v - 404) % 5) < 2 && v > 406 && v < P.v1 - 2) { for (let y = H + 1; y <= H + 10; y++) set(y, (y - H) % 3 === 0 ? B.painted_plaster : B.sandstone_blocks); }
      set(H + 11, B.sandstone_blocks);
      if (Math.abs(u + 206) <= 1 && v >= P.v1 - 6 && v < P.v1 - 2) { set(H + 1, B.gold_leaf); if (v === P.v1 - 4) set(H + 2, B.gold_leaf); }
      if (Math.abs(u + 206) === 6 && ((v & 3) === 0)) set(H + 1, B.lamp);
      return true;
    }
    // the garden court with a long pool
    if (Math.abs(u + 206) <= 4 && v >= 378 && v <= 398) { set(H, Math.abs(u + 206) === 4 || v === 378 || v === 398 ? B.sandstone_blocks : B.water); set(H - 1, B.sandstone_blocks); return true; }
    if (((u & 7) === 3) && ((v & 7) === 5) && Math.abs(u + 206) > 8) { set(H, B.grass); set(H + 1, B.bush); return true; }
    return true;
  },
  dyMarket(u, v, set, H) {
    const M = DY_MARKET;
    if (u < M.u0 || u > M.u1 || v < M.v0 || v > M.v1) return false;
    set(H, (((u >> 2) + (v >> 2)) & 1) ? B.pale_sandstone : B.sandstone_blocks);
    for (let y = H + 1; y <= H + 8; y++) set(y, 0);
    // an obelisk at the crossing
    const cu = u - DY_CITY.st, cv = v - DY_CITY.av;
    if (Math.abs(cu) <= 1 && Math.abs(cv) <= 1 && cu >= 0 && cv >= 0) { set(H + 1, B.sandstone_blocks); for (let y = H + 2; y <= H + 15; y++) set(y, B.red_granite); set(H + 16, B.gold_leaf); return true; }
    if (Math.abs(cu) <= 7 || Math.abs(cv) <= 7) return true;
    // stalls: four posts, a counter of goods, a thatch awning
    const su = ((u - M.u0) % 10 + 10) % 10, sv = ((v - M.v0) % 10 + 10) % 10;
    if (su >= 2 && su <= 6 && sv >= 2 && sv <= 5) {
      const post = (su === 2 || su === 6) && (sv === 2 || sv === 5);
      if (post) for (let y = H + 1; y <= H + 3; y++) set(y, B.oak_log);
      if (sv === 3 && su > 2 && su < 6) { const kk = ihash(Math.floor(u / 10), Math.floor(v / 10), 81, this.seed) % 4; set(H + 1, B.oak_planks); set(H + 2, [B.terracotta, B.gold_leaf, B.berry_bush, B.sandstone][kk]); }
      set(H + 4, ((u + v) & 1) ? B.thatch : B.painted_plaster);
    }
    return true;
  },
  dyCityTemple(u, v, set, H) {
    const T = DY_CTEMPLE;
    if (u < T.u0 || u > T.u1 || v < T.v0 || v > T.v1) return false;
    const cu = (T.u0 + T.u1) / 2, dc = Math.abs(u - cu);
    set(H, B.sandstone_blocks);
    for (let y = H + 1; y <= H + 18; y++) set(y, 0);
    // a pylon on the street side (north), a columned court, a closed sanctuary
    if (v >= T.v1 - 5) {
      const gate = dc <= 2, k = Math.floor((T.v1 - v));
      for (let y = H + 1; y <= H + 16; y++) set(y, gate ? (y >= H + 11 ? B.sandstone_blocks : 0) : (y >= H + 14 && dc + k > 32 ? 0 : y === H + 9 ? B.painted_plaster : B.sandstone_blocks));
      return true;
    }
    const e = u === T.u0 || u === T.u1 || v === T.v0;
    if (e) { for (let y = H + 1; y <= H + 7; y++) set(y, B.mudbrick); return true; }
    if (v > T.v0 + 22) { if (dc > 6 && ((u & 3) === 0) && ((v & 3) === 0)) for (let y = H + 1; y <= H + 8; y++) set(y, (y - H) % 3 ? B.sandstone_blocks : B.painted_plaster); return true; }
    const se = v === T.v0 + 22 || dc === 12;
    if (dc <= 12) { for (let y = H + 1; y <= H + 9; y++) set(y, se ? (v === T.v0 + 22 && dc <= 1 && y <= H + 4 ? 0 : B.painted_plaster) : y === H + 9 ? B.sandstone_blocks : 0); if (!se && dc <= 1 && v < T.v0 + 6) { set(H + 1, B.gold_leaf); set(H + 2, B.gold_leaf); } if (!se && dc === 8 && (v & 3) === 0) set(H + 1, B.lamp); }
    return true;
  },
  // the docks at the river gate: a stone quay, jetties, boats tied up
  dyDocks(u, v, set, c) {
    const C = DY_CITY, ru = dynRiverU(v);
    if (v < 296 || v > 376 || u < C.u1 + 5 || u > ru - 8) return false;
    const du = u - ru;
    if (du < -24) { for (let y = SEA - 3; y <= SEA + 2; y++) set(y, B.sandstone_blocks); for (let y = SEA + 3; y <= SEA + 8; y++) set(y, 0); if (du === -25 && ((v % 7) + 7) % 7 === 0) set(SEA + 3, B.oak_log); return true; }
    for (const jv of [310, 336, 362]) if (Math.abs(v - jv) <= 1) { set(SEA + 1, B.oak_planks); if (Math.abs(v - jv) === 1 && ((u % 4) + 4) % 4 === 0) for (let y = SEA - 3; y <= SEA; y++) set(y, B.oak_log); return true; }
    return false;
  },
  // ------------------------------------------------------------ guardian lions along the avenue to the pyramid
  dyAvenue(u, v, set, c) {
    const A = DY_AVENUE;
    if (v < A.v0 || v > A.v1 || Math.abs(u - A.u) > 14) return false;
    const g = Math.floor(c.h), du = u - A.u;
    if (Math.abs(du) <= 4) { set(g, B.sandstone_blocks); for (let y = g + 1; y <= g + 5; y++) set(y, 0); return true; }
    const k = Math.round((A.v1 - 8 - v) / 14), sv = A.v1 - 8 - k * 14;
    if (k < 0 || sv < A.v0 + 6) return false;
    const side = du < 0 ? -1 : 1, f = -side * (du - side * 10), s = v - sv; // f points toward the avenue
    if (Math.abs(s) > 1 || f < -4 || f > 3) return false;
    set(g + 1, B.sandstone_blocks);
    if (f <= 1) { set(g + 2, B.limestone); set(g + 3, B.limestone); }
    if (f >= 2 && s !== 0) set(g + 2, B.limestone);
    if (f >= 1 && f <= 2) { set(g + 4, s === 0 && f === 2 ? B.painted_plaster : B.limestone); set(g + 5, Math.abs(s) === 1 ? B.painted_plaster : B.limestone); if (s === 0 && f === 1) set(g + 6, B.gold_leaf); }
    if (f === -4 && s === 0) set(g + 4, B.limestone);
    return true;
  },
  // two finished queens' pyramids, cased in white limestone with gilded caps
  dyQueens(u, v, set) {
    for (const [qu, qv, half] of DY_QUEENS) {
      const d = Math.max(Math.abs(u - qu), Math.abs(v - qv));
      if (d > half) continue;
      const H0 = SEA + 8, lv = half - d;
      for (let l = 0; l <= lv; l++) set(H0 + 1 + l, l === lv ? (lv === half ? B.gold_leaf : B.limestone) : B.sandstone);
      return true;
    }
    return false;
  },
  // sailing boats on the river: a curved hull, a mast and a square sail across it
  dyBoat(u, v, set) {
    for (const [bv, off] of DY_BOATS) {
      const a = v - bv; if (Math.abs(a) > 9) continue;
      const bu = Math.round(dynRiverU(bv) + off), b = u - bu;
      if (Math.abs(b) > 4) continue;
      const prof = 2.2 * Math.sqrt(Math.max(0, 1 - (a / 8.5) ** 2));
      let hit = false;
      if (Math.abs(b) <= prof + 0.4 && Math.abs(a) <= 8) {
        const rim = Math.abs(b) > prof - 0.8;
        set(SEA, B.oak_planks); set(SEA + 1, rim ? B.oak_planks : 0);
        if (Math.abs(a) >= 7) set(SEA + 2, B.oak_planks);
        if (Math.abs(a) === 8) set(SEA + 3, B.papyrus);
        hit = true;
      }
      if (a === 0 && b === 0) { for (let y = SEA + 1; y <= SEA + 12; y++) set(y, B.oak_log); hit = true; }
      if (a === 0 && Math.abs(b) <= 4) { for (let y = SEA + 5; y <= SEA + 11; y++) if (b !== 0) set(y, y === SEA + 11 || y === SEA + 5 ? B.oak_log : B.plaster); hit = true; }
      if (hit) return true;
    }
    return false;
  },
  // the city adds its own columns before the old riverside pieces
  dyColumn2(u, v, x, z, set, get, c) {
    if (this.dyCityColumn(u, v, x, z, set, get, c)) return true;
    if (this.dyDocks(u, v, set, c)) return true;
    if (this.dyAvenue(u, v, set, c)) return true;
    if (this.dyQueens(u, v, set)) return true;
    if (this.dyBoat(u, v, set)) return true;
    return false;
  },
});
{
  const col0 = WorldGen.prototype.dyColumn;
  WorldGen.prototype.dyColumn = function (a, u, v, x, z, set, get, c) {
    if (Math.abs(v) > 520 || u < -520 || u > 360) return;
    if (this.dyColumn2(u, v, x, z, set, get, c)) return;
    col0.call(this, a, u, v, x, z, set, get, c);
  };
  const top0 = WorldGen.prototype.top_dynasty;
  WorldGen.prototype.top_dynasty = function (a, u, v) {
    const t = top0.call(this, a, u, v);
    if (t) return t;
    const C = DY_CITY;
    if (u >= C.u0 - 4 && u <= C.u1 + 4 && v >= C.v0 - 4 && v <= C.v1 + 4) {
      const dw = Math.min(u - C.u0, C.u1 - u, v - C.v0, C.v1 - v);
      if (dw < 5) return { h: C.H + 11, layer: LAYER.mudbrick };
      if (u >= DY_CTEMPLE.u0 && u <= DY_CTEMPLE.u1 && v >= DY_CTEMPLE.v1 - 5 && v <= DY_CTEMPLE.v1) return { h: C.H + 17, layer: LAYER.sandstone_blocks };
      return null;
    }
    for (const [qu, qv, half] of DY_QUEENS) { const d = Math.max(Math.abs(u - qu), Math.abs(v - qv)); if (d <= half) return { h: SEA + 9 + half - d, layer: LAYER.limestone }; }
    return null;
  };
  // date palms crowd the oases; the city and the causeway grow none of their own
  const tree0 = WorldGen.prototype.areaTree;
  WorldGen.prototype.areaTree = function (c, r, r2, clearing, tx, tz) {
    if (c.area === 'dynasty' && c.aw >= 0.35) {
      if (c.oasis > 0.3 && !c.wl) return r < 0.3 ? 'datepalm' : null;
      if (c.urban > 0.3) return null;
    }
    return tree0.call(this, c, r, r2, clearing, tx, tz);
  };
}
