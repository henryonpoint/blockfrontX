// ---------------------------------------------------------------- BX: Frostspire (set pieces)
// Local frame: the pass climbs from the Heartlands (u ~ -560) up a glacial valley whose centre line is
// frostValleyV(u). A concrete gravity dam closes the valley at u ~ -256 and holds the reservoir (water level
// SEA + 44); a snow airstrip runs along the valley floor below it; a cable car climbs from the dam to a fortress
// on the crag at (70, -40), whose crown is levelled at SEA + 128. All voxels.
const FS_WL = SEA + 44, FS_CREST = SEA + 47, FS_DAM = { up: -241, crest: -249, toe: -276 };
const FS_FORT = { u: 70, v: -40, top: SEA + 128 };
const FS_STRIP = { u0: -540, u1: -300, half: 13 };

Object.assign(WorldGen.prototype, {
  fsPlan() {
    let P = this.structCache.get('fsplan');
    if (P) return P;
    // the cable car: lower station beside the dam's east abutment, upper station at the fortress gate
    const vA = frostValleyV(-246) + 54;
    const gAng = Math.atan2(-40 - (vA + 0), 70 - (-246)) + Math.PI;
    const B_ = [FS_FORT.u + Math.cos(gAng) * 40, FS_FORT.v + Math.sin(gAng) * 40];
    const A_ = [-246, vA];
    const ground = (u, v) => this.column(...areaToWorld(AREA.frostspire, u, v), {}).h;
    const yA = Math.max(FS_CREST + 6, Math.floor(ground(A_[0], A_[1])) + 6), yB = FS_FORT.top + 6;
    const n = 5, pylons = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = lerp(A_[0], B_[0], t), v = lerp(A_[1], B_[1], t);
      let y = lerp(yA, yB, t);
      if (i > 0 && i < n) { let gmax = 0; for (let k = -6; k <= 6; k++) gmax = Math.max(gmax, ground(u + k * (B_[0] - A_[0]) / 300, v + k * (B_[1] - A_[1]) / 300)); y = Math.max(y, gmax + 16); }
      pylons.push({ t, u, v, y: Math.round(y), g: Math.floor(ground(u, v)) });
    }
    const L = Math.hypot(B_[0] - A_[0], B_[1] - A_[1]);
    P = { A: A_, B: B_, L, dir: [(B_[0] - A_[0]) / L, (B_[1] - A_[1]) / L], pylons, gAng };
    this.structCache.set('fsplan', P);
    return P;
  },
  fsCableY(P, t) {
    const ps = P.pylons;
    for (let i = 1; i < ps.length; i++) if (t <= ps[i].t) { const a = ps[i - 1], b = ps[i], f = (t - a.t) / (b.t - a.t); return lerp(a.y, b.y, f) - Math.sin(f * Math.PI) * Math.min(6, (b.t - a.t) * P.L * 0.04); }
    return ps[ps.length - 1].y;
  },
  // ---- the dam: gravity section with a stepped downstream face, crest road, spillway, intake towers,
  //      an inspection gallery and the powerhouse at its toe
  fsDamColumn(u, v, x, z, set, c) {
    const vc = frostValleyV(u), dv = v - vc;
    if (u < FS_DAM.toe - 18 || u > FS_DAM.up + 9 || Math.abs(dv) > 90) return false;
    const g = Math.floor(c.h);
    // intake towers standing in the reservoir
    for (const tv of [-26, 26]) {
      const d = Math.hypot(u - (FS_DAM.up + 6), dv - tv);
      if (d < 3.6) {
        for (let y = SEA + 16; y <= FS_CREST + 3; y++) set(y, d < 2.4 && y < FS_CREST ? (y > FS_WL ? 0 : B.water) : B.concrete);
        set(FS_CREST + 4, d < 2.6 ? B.concrete : 0);
        if (d < 1) set(FS_CREST + 5, B.lamp);
        return true;
      }
      if (Math.abs(dv - tv) <= 1 && u > FS_DAM.up && u < FS_DAM.up + 3) { set(FS_CREST, B.concrete); if (Math.abs(dv - tv) === 1) set(FS_CREST + 1, B.steel_beam); return true; }
    }
    if (u > FS_DAM.up) return false;
    // powerhouse at the toe
    if (u < FS_DAM.toe && u >= FS_DAM.toe - 16 && Math.abs(dv) <= 18) {
      const e = u === FS_DAM.toe - 16 || Math.abs(dv) === 18, base = Math.floor(this.column(...areaToWorld(AREA.frostspire, FS_DAM.toe - 8, vc), {}).h);
      for (let y = base - 2; y <= base; y++) set(y, B.concrete);
      for (let y = base + 1; y <= base + 11; y++) {
        let id = e ? B.concrete : 0;
        if (e && (y - base) % 5 >= 2 && (y - base) % 5 <= 3 && ((u + dv) & 1) === 0) id = B.lit_window;
        if (e && u === FS_DAM.toe - 16 && Math.abs(dv) <= 2 && y <= base + 4) id = 0;
        set(y, id);
      }
      set(base + 12, B.corrugated);
      if (!e && (((u + 300) % 6) === 0) && Math.abs(dv) % 6 === 0) set(base + 11, B.lamp);
      if (!e && Math.abs(dv) <= 3 && u > FS_DAM.toe - 12 && u < FS_DAM.toe - 2) set(base + 1, B.iron_block);
      return true;
    }
    if (u < FS_DAM.toe) return false;
    // the body
    const top = u >= FS_DAM.crest ? FS_CREST : Math.round(FS_CREST - (FS_DAM.crest - u) * 1.45);
    const spill = Math.abs(dv) <= 9;
    if (top <= g && !spill) return false;
    const abut = Math.abs(dv) > 40 && top <= g + 1;
    if (abut) return false;
    for (let y = Math.min(g, top) - 3; y <= top; y++) set(y, B.concrete);
    if (spill) {
      // the spillway: a lip at the water line under a road bridge on piers, a smooth chute below
      const pier = ((dv + 30) % 5) === 0;
      if (u >= FS_DAM.crest) {
        for (let y = FS_WL + 1; y < FS_CREST; y++) set(y, pier ? B.concrete : 0);
        set(FS_WL, B.concrete);
        set(FS_CREST, B.concrete); if (u === FS_DAM.crest || u === FS_DAM.up) set(FS_CREST - 1, B.steel_beam);
      }
    }
    // crest road with parapets and lamps
    if (u >= FS_DAM.crest) {
      const edge = u === FS_DAM.crest || u === FS_DAM.up;
      set(FS_CREST, edge ? B.concrete : u === FS_DAM.crest + 4 ? (((Math.floor(dv) >> 1) & 1) ? B.paint : B.asphalt) : B.asphalt);
      if (edge) { set(FS_CREST + 1, B.concrete); if (((Math.round(dv) % 12) + 12) % 12 === 0) { set(FS_CREST + 2, B.steel_beam); set(FS_CREST + 3, B.steel_beam); set(FS_CREST + 4, B.lamp); } }
      else for (let y = FS_CREST + 1; y <= FS_CREST + 4; y++) set(y, 0);
    }
    // inspection gallery along the dam, reached by an adit from the downstream face
    const gy = SEA + 20;
    if (u >= -258 && u <= -255 && Math.abs(dv) < 38 && top > gy + 4) { set(gy, B.concrete); set(gy + 1, 0); set(gy + 2, 0); set(gy + 3, u === -257 && ((Math.round(dv) % 8) + 8) % 8 === 0 ? B.lamp : B.concrete); }
    if (Math.abs(dv - 16) <= 1 && u < -255 && top >= gy && top <= gy + 30) { set(gy, B.concrete); if (top > gy + 2) { set(gy + 1, 0); set(gy + 2, 0); } }
    return true;
  },
  // ---- the cable car
  fsCableColumn(u, v, x, z, set, c) {
    const P = this.fsPlan();
    const du = u - P.A[0], dv = v - P.A[1];
    const along = du * P.dir[0] + dv * P.dir[1], perp = -du * P.dir[1] + dv * P.dir[0];
    if (along < -14 || along > P.L + 6 || Math.abs(perp) > 7) return false;
    const t = clamp(along / P.L, 0, 1), cy = Math.round(this.fsCableY(P, t));
    const g = Math.floor(c.h);
    let hit = false;
    // stations at both ends
    const atB = along > P.L - 6;
    if ((along < 6 && along > -14 && Math.abs(perp) <= 6) || (atB && Math.abs(perp) <= 6)) {
      const sy = (atB ? P.pylons[P.pylons.length - 1].y : P.pylons[0].y) - 4;
      for (let y = g + 1; y < sy; y++) set(y, Math.abs(perp) === 6 && ((Math.round(along) & 3) === 0) ? B.concrete : 0);
      for (let y = Math.min(g, sy) - 2; y <= sy; y++) set(y, B.concrete);
      for (let y = sy + 1; y <= sy + 6; y++) set(y, Math.abs(perp) === 6 && (Math.round(along) & 3) === 0 ? B.steel_beam : 0);
      set(sy + 7, B.corrugated);
      if (Math.abs(perp) <= 1 && Math.round(along) === -6) set(sy + 6, B.lamp);
      hit = true;
    }
    // pylons: four-legged lattice towers with a cross arm
    for (let i = 1; i < P.pylons.length - 1; i++) {
      const p = P.pylons[i], pa = p.t * P.L;
      if (Math.abs(along - pa) <= 1.5 && Math.abs(perp) <= 3.5) {
        const leg = Math.abs(Math.abs(along - pa) - 1) < 0.5 && Math.abs(Math.abs(perp) - 1) < 0.5;
        if (leg) for (let y = g - 1; y < p.y; y++) set(y, B.steel_beam);
        if (Math.abs(along - pa) < 0.5) set(p.y - 1, B.steel_beam);
        hit = true;
      }
    }
    // two haul cables, gondola cabins hanging from them
    if (Math.abs(Math.abs(perp) - 2) < 0.5 && along >= 0 && along <= P.L) { set(cy, B.iron_block); hit = true; }
    for (const [gt, side] of [[0.32, -2], [0.71, 2]]) {
      const ga = gt * P.L, gyy = Math.round(this.fsCableY(P, gt));
      if (Math.abs(along - ga) <= 1.5 && Math.abs(perp - side) <= 1.5) {
        const e = Math.abs(along - ga) > 0.9 || Math.abs(perp - side) > 0.9;
        if (Math.abs(along - ga) < 0.5 && Math.abs(perp - side) < 0.5) set(gyy - 1, B.steel_beam);
        for (let y = gyy - 5; y <= gyy - 2; y++) set(y, y === gyy - 5 || y === gyy - 2 ? B.hull_panel : e ? B.glass : 0);
        hit = true;
      }
    }
    return hit;
  },
  // ---- the fortress on the peak: curtain wall, round towers, gatehouse, barracks, keep with a radar dome
  fsFortColumn(u, v, x, z, set, c) {
    const F = FS_FORT, du = u - F.u, dv = v - F.v, r = Math.hypot(du, dv);
    if (r > 46) return false;
    const H = F.top, ang = Math.atan2(dv, du);
    const P = this.fsPlan();
    let gd = Math.abs(((ang - P.gAng) % 6.2832 + 9.4248) % 6.2832 - 3.1416);
    set(H, r < 33 ? (((u >> 1) + (v >> 1)) & 1 ? B.stone_bricks : B.cobble) : B.packed_snow);
    // towers
    for (let k = 0; k < 6; k++) {
      const ta = P.gAng + 0.52 + k * 1.047, tu = Math.cos(ta) * 36, tv = Math.sin(ta) * 36, td = Math.hypot(du - tu, dv - tv);
      if (td < 5.5) {
        const wall = td > 4.4;
        for (let y = H + 1; y <= H + 17; y++) set(y, wall ? ((y - H) % 6 === 3 && ((Math.round(td * 10 + y) & 3) === 0) ? 0 : B.stone_bricks) : (y - H) % 6 === 0 ? B.oak_planks : 0);
        if (!wall && Math.round(du - tu) === 0 && Math.round(dv - tv) === -2) for (let y = H + 1; y <= H + 17; y++) set(y, B.ladder);
        for (let kk = 0; kk < 7; kk++) if (td < 5.6 - kk * 0.8) set(H + 18 + kk, B.slate);
        return true;
      }
    }
    // curtain wall with a wall walk and crenellations; the gate faces the cable car
    if (r >= 33.5 && r <= 36.5) {
      const gate = gd < 0.09;
      for (let y = H + 1; y <= H + 10; y++) set(y, gate && y <= H + 6 ? 0 : B.stone_bricks);
      if (r > 35.5 && ((Math.round(ang * 36 / 3.1416) & 1) === 0)) set(H + 11, B.stone_bricks);
      if (gate && r > 35.5) set(H + 11, B.stone_bricks);
      return true;
    }
    if (r > 36.5) {
      // the approach outside the gate
      if (gd < 0.11) set(H, B.cobble);
      return true;
    }
    // keep: square tower in the middle with floors, ladder, windows and a radar dome on the roof
    if (Math.abs(du) <= 8 && Math.abs(dv) <= 8) {
      const e = Math.abs(du) === 8 || Math.abs(dv) === 8;
      const kTop = H + 26;
      for (let y = H + 1; y <= kTop; y++) {
        let id = e ? B.stone_bricks : (y - H) % 6 === 0 ? B.oak_planks : 0;
        if (e && (y - H) % 6 === 3 && (Math.abs(du) === 0 || Math.abs(dv) === 0 || Math.abs(du) === 4 || Math.abs(dv) === 4)) id = B.glass;
        if (e && y <= H + 3 && ((Math.cos(P.gAng) * du + Math.sin(P.gAng) * dv) > 7) && Math.abs(-Math.sin(P.gAng) * du + Math.cos(P.gAng) * dv) <= 1.2) id = 0;
        if (!e && du === -6 && dv === -6) id = B.ladder | (1 << 8);
        if (!e && (y - H) % 6 === 5 && du === 0 && dv === 0) id = B.lamp;
        set(y, id);
      }
      set(kTop + 1, e ? B.stone_bricks : 0);
      const rd = Math.hypot(du, dv, 0);
      if (rd < 4.6) for (let y = kTop + 2; y <= kTop + 10; y++) { const s = Math.hypot(du, dv, y - (kTop + 6)); if (s < 4.5 && s > 3.4) set(y, B.plaster); }
      if (Math.abs(du) <= 1 && Math.abs(dv) <= 1 && (du === dv || du === -dv)) for (let y = kTop + 2; y <= kTop + 3; y++) set(y, B.steel_beam);
      if (du === 5 && dv === 5) for (let y = kTop + 2; y <= kTop + 14; y++) set(y, B.steel_beam);
      if (du === 5 && dv === 5) set(kTop + 15, B.lamp);
      return true;
    }
    // barracks along the inner wall, opposite the gate
    if (r > 24 && r < 32 && gd > 1.2) {
      const e = r < 24.8 || r > 31.2;
      const door = r < 24.8 && ((Math.round(ang * 40) % 9) === 0);
      for (let y = H + 1; y <= H + 5; y++) set(y, e ? (door && y <= H + 2 ? 0 : (y === H + 3 && (Math.round(ang * 40) & 3) === 1 ? B.glass : B.stone_bricks)) : 0);
      const rr = 6 - Math.abs(r - 28) * 1.6;
      for (let y = H + 6; y <= H + 6 + Math.max(0, Math.floor(rr * 0.5)); y++) set(y, y === H + 6 + Math.max(0, Math.floor(rr * 0.5)) ? B.slate : (e ? B.stone_bricks : 0));
      return true;
    }
    if (r < 22 && ((Math.round(du) + 100) % 9 === 0) && ((Math.round(dv) + 100) % 9 === 0) && r > 10) { set(H + 1, B.steel_beam); set(H + 2, B.steel_beam); set(H + 3, B.lamp); }
    return true;
  },
  fsColumn(a, u, v, x, z, set, get, c) {
    if (Math.abs(v) > 520 || u < -580 || u > 340) return;
    if (this.fsCableColumn(u, v, x, z, set, c)) {
      // the cable can cross above the fortress and the dam: let them draw too
      this.fsFortColumn(u, v, x, z, set, c); return;
    }
    if (this.fsFortColumn(u, v, x, z, set, c)) return;
    if (this.fsDamColumn(u, v, x, z, set, c)) return;
    const vc = frostValleyV(u), dv = v - vc;
    // the snow airstrip on the valley floor, with lamps along its edges
    if (u >= FS_STRIP.u0 && u <= FS_STRIP.u1 && Math.abs(dv) <= FS_STRIP.half + 1) {
      const g = Math.floor(c.h);
      for (let y = g + 1; y <= g + 8; y++) set(y, 0);
      set(g, Math.abs(dv) <= FS_STRIP.half ? (Math.abs(dv) < 0.6 && ((u >> 2) & 1) === 0 ? B.paint : B.packed_snow) : B.packed_snow);
      if (Math.abs(Math.abs(dv) - FS_STRIP.half) < 0.6 && (((u % 24) + 24) % 24) === 0) set(g + 1, B.lamp);
      return;
    }
    // the frozen stream below the dam
    if (u < FS_DAM.toe - 16 && u > FS_STRIP.u1 && Math.abs(dv) < 3) {
      const g = Math.floor(c.h);
      set(g, rand01(x, 71, z, this.seed) < 0.6 ? B.ice : B.water); set(g - 1, B.gravel);
      for (let y = g + 1; y <= g + 3; y++) set(y, 0);
    }
  },
  stamp_frostspire(a, blocks, x0, z0, cols) {
    this._stampColumns(a, blocks, x0, z0, cols, (u, v, x, z, set, get, c) => this.fsColumn(a, u, v, x, z, set, get, c));
  },
  top_frostspire(a, u, v) {
    const F = FS_FORT, r = Math.hypot(u - F.u, v - F.v);
    if (Math.abs(u - F.u) <= 8 && Math.abs(v - F.v) <= 8) return { h: F.top + 30, layer: LAYER.stone_bricks };
    if (r < 37) return { h: F.top + (r > 33 ? 12 : 2), layer: LAYER.stone_bricks };
    const vc = frostValleyV(u), dv = v - vc;
    if (u >= FS_DAM.toe && u <= FS_DAM.up && Math.abs(dv) < 48) return { h: u >= FS_DAM.crest ? FS_CREST + 1 : FS_CREST - (FS_DAM.crest - u) * 1.45, layer: LAYER.concrete };
    return null;
  },
});
