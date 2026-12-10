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
  // ---- pyramid: courses, casing, ramp, scaffolds, passage and chamber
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
  // ---- the temple: enclosure, pylon, court with colonnades, hypostyle hall, sanctuary, obelisks, avenue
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
  // ---- the quarry: terraces cut into rose granite, an unfinished obelisk still in its trench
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
  // ---- riverside: quay, jetties, barges, irrigated fields, papyrus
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
