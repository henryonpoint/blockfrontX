// ---------------------------------------------------------------- BX: Frostspire (set pieces)
// Local frame: the pass climbs from the Heartlands (u ~ -560) up a glacial valley whose centre line is
// frostValleyV(u). A concrete gravity dam closes the valley at u ~ -256 and holds the reservoir (water level
// SEA + 44); a snow airstrip runs along the valley floor below it; a cable car climbs from the dam to a fortress
// on the crag at (70, -40), whose crown is levelled at SEA + 128. All voxels.
const FS_WL = SEA + 44, FS_CREST = SEA + 47, FS_DAM = { up: -241, crest: -249, toe: -276 };
const FS_FORT = { u: 70, v: -40, top: SEA + 128 };
// the airstrip on a levelled upland shelf north of the pass, open at both ends (the old valley strip ran into the dam)
const FS_STRIP = { u0: -330, u1: -30, vc: 200, half: 13, H: SEA + 44, plate: 32 };
const FS_VILLAGE = { u: -430, v: -58, r: 56, H: SEA + 12 };
const FS_SKI = { tu: 300, tv: -300, bu: 92, bv: -290, top: SEA + 104, bot: SEA + 34, half: 20 };
const FS_LAKE = { u: -80, v: -250, r: 54, W: SEA + 38 };
const FS_RADAR = { u: 352, v: -318, r: 20, H: SEA + 128 };
const FS_TUNNEL = { u0: -36, u1: 66, v: -40, y: SEA + 47 };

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
  // the dam: gravity section with a stepped downstream face, crest road, spillway, intake towers,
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
  // the cable car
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
  // the fortress on the peak: curtain wall, round towers, gatehouse, barracks, keep with a radar dome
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
    if (this.fsColumn2(u, v, x, z, set, get, c)) return;
    // the frozen stream below the dam
    if (u < FS_DAM.toe - 16 && u > -560 && Math.abs(dv) < 3) {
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

// ---------------------------------------------------------------- BX: Frostspire grown out: an upland airstrip, a mountain village, a ski run with
// a chairlift, a frozen lake with fishing huts, a radar summit, a tunnel up into the castle, and an outer ward
// that turns the fortress into a proper castle.
AREA_STREET_Y.frostspire = SEA; // heights given in the sites below are above sea level
AREA_BATTLE.frostspire = [
  { name: 'The Dam', c: [-275, 33], bases: [[-350, 0], [-200, 66]], pts: [['A', -300, -12], ['B', -245, -30, 48], ['C', -245, 4, 48], ['D', -245, 36, 48], ['E', -238, 62]] }, // B to D stand on the dam crest
  { name: 'The Village', c: [-431, -54], bases: [[-500, -62], [-362, -46]], pts: [['A', -470, -86], ['B', -438, -30], ['C', -430, -58], ['D', -402, -84], ['E', -392, -26]] },
  { name: 'The Upland Strip', c: [-180, 200], bases: [[-262, 200], [-98, 200]], pts: [['A', -232, 228], ['B', -180, 218], ['C', -180, 196], ['D', -128, 176], ['E', -112, 226]] },
  // the castle: one base inside the outer gate (facing the cable car), the other across the outer ward
  (() => {
    const vA = frostValleyV(-246) + 54, g = Math.atan2(-40 - vA, 70 + 246) + Math.PI;
    const at = (r, d) => [Math.round(FS_FORT.u + Math.cos(g + d) * r), Math.round(FS_FORT.v + Math.sin(g + d) * r)];
    const P = [at(40, 0.5), at(28, -0.6), at(10, 0), at(28, 2.4), at(42, 3.6)];
    return { name: 'The Castle', c: [FS_FORT.u, FS_FORT.v], bases: [at(46, 0), at(46, Math.PI)], pts: P.map((q, i) => ['ABCDE'[i], q[0], q[1]]) };
  })(),
];
function fsLadderMeta(du, dv) { const a = AREA.frostspire; const dx = du * a.dirX - dv * a.dirZ, dz = du * a.dirZ + dv * a.dirX; return ladderMeta(dx, dz); }

Object.assign(WorldGen.prototype, {
  fsG(u, v) { const [x, z] = areaToWorld(AREA.frostspire, u, v); return Math.floor(this.col(Math.round(x), Math.round(z)).h); },
  fsSkiAt(u, v) {
    const S = FS_SKI, du = S.tu - S.bu, dv = S.tv - S.bv, L2 = du * du + dv * dv, L = Math.sqrt(L2);
    const t = ((u - S.bu) * du + (v - S.bv) * dv) / L2, pe = (-(u - S.bu) * dv + (v - S.bv) * du) / L;
    return [t, pe, L];
  },
  fsSkiH(t, x, z) { const S = FS_SKI; return S.bot + (S.top - S.bot) * Math.pow(clamp(t, 0, 1), 1.25) + (x === undefined ? 0 : this.sD.n2(x / 37, z / 37) * 1.2); },
  fsShape(x, z, o, u, v, w, h) {
    const vc = frostValleyV(u), dv = Math.abs(v - vc);
    const along = sstep(-560, -470, u) * sstep(-40, -90, u);
    // the pass: a glacial valley climbing gently from the Heartlands to the dam
    if (u < -240) {
      const floor = SEA + 7 + (u + 560) * 0.012 + this.sD.n2(x / 41, z / 41) * 0.7;
      const prof = floor + Math.max(0, dv - 22) * 1.35 + Math.max(0, dv - 50) * 0.8;
      if (prof < h) h = lerp(h, prof, along * w);
    } else if (u < -60) {
      // the reservoir basin behind the dam, closed upstream by a rising floor
      const floor = SEA + 18 + Math.max(0, u + 130 + this.sD.n2(v / 31, 5.5) * 22) * 0.55 + this.sD.n2(x / 29, z / 29) * 1.2;
      const prof = floor + Math.max(0, dv - 46) * 1.25;
      const k = along * w;
      if (prof < h) h = lerp(h, prof, k);
      const WL = SEA + 44;
      // an organic shoreline: the banks wander and rise as natural slopes, fading back into the hills
      const dw = dv + this.sD.n2(u / 47, 3.7) * 11 + this.sD.n2(u / 13, 8.1) * 2.5 - Math.max(0, u + 120) * 0.25;
      if (dw < 60 && k > 0.6 && h < WL) o.wl = WL;
      if (dw >= 46 && dw < 110) { const bank = WL + 1 + (dw - 46) * 0.55 + this.sD.n2(x / 9, z / 9) * 1.2; if (h < bank) h = lerp(h, bank, sstep(0.3, 0.8, k) * sstep(110, 80, dw)); }
      if (o.wl && dw >= 46) o.wl = 0;
    }
    // the castle crag: a peak lifted above the range with a wide level crown for the inner and outer wards
    const fd = Math.hypot(u - 70, v + 40);
    if (fd < 280) {
      const crown = SEA + 128;
      const cone = crown - Math.max(0, fd - 58) * 1.05 + this.sD.fbm2(x / 23, z / 23, 3) * 6 * sstep(58, 90, fd);
      h = Math.max(h, lerp(h, cone, w));
      if (fd < 62) { h = lerp(h, crown, sstep(62, 52, fd) * w); o.village = 1; o.urban = 1; }
    }
    if (u > -275 && u < -232 && dv < 80) { o.village = 1; o.urban = Math.max(o.urban, 0.5); }
    // the upland airstrip: one level shelf, with the ground under both approaches kept below the glide slope
    {
      const S = FS_STRIP, rd = rectDist(u, v, S.u0 - 14, S.u1 + 14, S.vc - S.plate, S.vc + S.plate);
      const k = sstep(34, 0, rd) * w;
      if (k > 0) { h = lerp(h, S.H, k); if (rd < 6) { o.urban = Math.max(o.urban, 1); o.village = 1; } }
      const d = u < S.u0 ? S.u0 - u : u > S.u1 ? u - S.u1 : 0, pv = Math.abs(v - S.vc);
      if (d > 0 && d < 340 && pv < 40 + d * 0.15) { const glide = S.H - 1 + d * 0.06; if (h > glide) h = lerp(h, glide, sstep(40 + d * 0.15, 24 + d * 0.1, pv) * sstep(340, 260, d) * w); }
    }
    // the mountain village on a terrace beside the pass
    {
      const V = FS_VILLAGE, d = Math.hypot(u - V.u, v - V.v) + this.sD.n2(x / 21, z / 21) * 4;
      if (d < V.r + 28) { h = lerp(h, V.H + this.sD.n2(x / 33, z / 33) * 0.3 * sstep(V.r - 20, V.r, d), sstep(V.r + 28, V.r, d) * w); if (d < V.r) { o.urban = Math.max(o.urban, 0.6); o.village = 1; } }
    }
    // the ski run: a smooth wide trail down from the radar summit, cleared of trees
    {
      const [t, pe] = this.fsSkiAt(u, v), S = FS_SKI;
      if (t > -0.2 && t < 1.2 && Math.abs(pe) < S.half + 30) {
        const k = sstep(S.half + 30, S.half, Math.abs(pe)) * sstep(-0.2, -0.04, t) * sstep(1.2, 1.04, t) * w;
        if (k > 0) h = lerp(h, this.fsSkiH(t, x, z), k);
        o.fsSki = sstep(S.half + 4, S.half - 2, Math.abs(pe)) * sstep(-0.1, 0, t) * sstep(1.1, 1, t);
      }
    }
    // the frozen lake in its hollow
    {
      const L = FS_LAKE, d = Math.hypot(u - L.u, v - L.v) + this.sD.n2(x / 25, z / 25) * 7;
      if (d < L.r + 50) {
        h = lerp(h, Math.min(h, L.W + 1 + Math.max(0, d - L.r) * 0.35), sstep(L.r + 50, L.r, d) * w);
        if (d < L.r) { h = L.W - 1.5 - (1 - d / L.r) * 3; o.wl = L.W; o.fsLake = 1; }
      }
    }
    // the radar summit: a levelled pad on the peak
    {
      const R = FS_RADAR, d = Math.hypot(u - R.u, v - R.v);
      if (d < R.r + 24) { h = lerp(h, R.H, sstep(R.r + 24, R.r, d) * w); if (d < R.r) { o.urban = Math.max(o.urban, 1); o.village = 1; } }
    }
    o.lake = 0; o.river *= 1 - w; o.swamp = 0;
    return h;
  },
  // ------------------------------------------------------------ the extra columns
  fsColumn2(u, v, x, z, set, get, c) {
    const g = Math.floor(c.h);
    if (this.fsTunnel(u, v, set, c, g)) return true;
    const S = FS_STRIP;
    if (u > S.u0 - 20 && u < S.u1 + 20 && Math.abs(v - S.vc) < S.plate + 2 && this.fsStrip(u, v, set, g)) return true;
    if (Math.hypot(u - FS_VILLAGE.u, v - FS_VILLAGE.v) < FS_VILLAGE.r + 4 && this.fsVillage(u, v, set, g)) return true;
    if (u > 40 && u < 340 && v < -230 && v > -360 && this.fsSki(u, v, set, c, g)) return true;
    if (Math.hypot(u - FS_LAKE.u, v - FS_LAKE.v) < FS_LAKE.r + 12 && this.fsLake(u, v, set, c, g)) return true;
    if (Math.hypot(u - FS_RADAR.u, v - FS_RADAR.v) < FS_RADAR.r + 2 && this.fsRadar(u, v, set, g)) return true;
    if (Math.hypot(u - FS_FORT.u, v - FS_FORT.v) < 62 && this.fsOuterWard(u, v, set, g)) return true;
    return false;
  },
  // the strip: packed snow, a centre line, threshold bars, edge lamps; a hangar, a hut and a windsock beside it
  fsStrip(u, v, set, g) {
    const S = FS_STRIP, H = S.H, w = v - S.vc;
    if (u >= S.u0 && u <= S.u1 && Math.abs(w) <= S.half) {
      let id = B.packed_snow;
      if (Math.abs(w) < 0.6 && ((u >> 2) & 1) === 0 && u > S.u0 + 12 && u < S.u1 - 12) id = B.paint;
      if ((u < S.u0 + 8 || u > S.u1 - 8) && ((Math.round(w) + 30) % 3) === 1 && Math.abs(w) < S.half - 1) id = B.paint;
      set(H, id); set(H - 1, B.packed_snow); set(H - 2, B.dirt);
      for (let y = H + 1; y <= H + 10; y++) set(y, 0);
      if (Math.abs(w) === S.half && (((u % 20) + 20) % 20) === 0) set(H + 1, B.lamp);
      return true;
    }
    // the hangar on the north side, its open end facing the strip
    const hu = u - (S.u0 + 150), hw = w - 18;
    if (Math.abs(hu) <= 11 && hw >= 0 && hw <= 12) {
      set(H, B.concrete);
      for (let y = H + 1; y <= H + 11; y++) {
        const dd = Math.hypot(hu, y - H);
        let id = 0;
        if (dd >= 9.6 && dd < 10.8) id = B.corrugated;
        if (hw === 12 && dd < 10.8) id = B.corrugated;
        set(y, id);
      }
      return true;
    }
    const ku = u - (S.u0 + 120);
    if (ku >= 0 && ku <= 5 && w >= 18 && w <= 23) {
      const e = ku === 0 || ku === 5 || w === 18 || w === 23;
      for (let y = H + 1; y <= H + 4; y++) set(y, e ? (y === H + 3 && !(ku % 5 === 0) ? B.glass : (w === 18 && ku === 2 && y <= H + 2 ? 0 : B.pine_planks)) : 0);
      set(H + 5, B.slate);
      if (ku === 2 && w === 20) set(H + 6, B.lamp);
      return true;
    }
    if (u === S.u0 + 50 && w === -18) { for (let y = H + 1; y <= H + 6; y++) set(y, B.steel_beam); set(H + 7, B.lamp); return true; }
    if (u >= S.u0 + 51 && u <= S.u0 + 53 && w === -18) { set(H + 6, u === S.u0 + 52 ? B.paint : B.container_red); return true; }
    return false;
  },
  // the village: chalets round a square with a frozen fountain, a stone church with a bell tower, an inn
  fsVillage(u, v, set, g) {
    const V = FS_VILLAGE, du = u - V.u, dv = v - V.v, H = V.H, d = Math.hypot(du, dv);
    if (d < 11) {
      set(H, (((u >> 1) + (v >> 1)) & 1) ? B.cobble : B.stone_bricks);
      for (let y = H + 1; y <= H + 6; y++) set(y, 0);
      if (d < 3.4) { if (d > 2.4) set(H + 1, B.stone_bricks); else set(H + 1, B.ice); }
      if (d < 0.8) { set(H + 1, B.stone_bricks); set(H + 2, B.stone_bricks); set(H + 3, B.lamp); }
      return true;
    }
    // the church to the north-west of the square
    {
      const cu = du + 4, cv = dv - 26;
      if (cu >= -5 && cu <= 5 && cv >= -9 && cv <= 9) {
        const e = Math.abs(cu) === 5 || Math.abs(cv) === 9, door = cv === -9 && Math.abs(cu) <= 1;
        set(H, B.stone_bricks);
        for (let y = H + 1; y <= H + 8; y++) set(y, e ? (door && y <= H + 4 ? 0 : (y === H + 5 || y === H + 6) && Math.abs(cu) === 5 && (cv & 3) === 0 ? B.glass : B.stone_bricks) : 0);
        const ry = H + 9 + (5 - Math.abs(cu));
        set(ry, B.slate);
        if (!e && cu === 0 && cv === 6) set(H + 1, B.lamp);
        // the bell tower over the door, with a slate spire
        if (cv <= -6 && Math.abs(cu) <= 2) {
          const te = Math.abs(cu) === 2 || cv === -9 || cv === -6;
          for (let y = H + 1; y <= H + 18; y++) set(y, te ? ((y >= H + 15 && y <= H + 16 && (cu === 0 || cv === -8 || cv === -7)) || (door && y <= H + 4) ? 0 : B.stone_bricks) : (y === H + 14 ? B.oak_planks : 0));
          const sp = Math.max(Math.abs(cu), Math.abs(cv + 7.5));
          for (let k = 0; k < 7; k++) if (sp <= 2.5 - k * 0.38) set(H + 19 + k, B.slate);
          if (cu === 0 && Math.abs(cv + 7.5) < 1) set(H + 15, B.iron_block);
        }
        return true;
      }
    }
    // chalets on the terrace, gables to the square
    for (let k = 0; k < 9; k++) {
      const ang = k * 0.698 + 0.9 + (k > 4 ? 0.3 : 0), rr = k % 2 ? 40 : 28;
      if (Math.abs(ang - 1.6) < 0.25 && rr === 28) continue;
      const hu = Math.round(V.u + Math.cos(ang) * rr), hv = Math.round(V.v + Math.sin(ang) * rr);
      const a = u - hu, b = v - hv, inn = k === 4;
      const along = Math.abs(Math.cos(ang)) > Math.abs(Math.sin(ang)); // the long axis points at the square
      const la = along ? a : b, lb = along ? b : a;
      const HL = inn ? 7 : 5, HW = inn ? 5 : 4;
      if (Math.abs(la) > HL + 1 || Math.abs(lb) > HW + 1) continue;
      const g0 = this.fsG(hu, hv);
      const e = Math.abs(la) === HL || Math.abs(lb) === HW, ins = Math.abs(la) <= HL && Math.abs(lb) <= HW;
      const top = g0 + (inn ? 8 : 6), toSq = la * (along ? Math.sign(V.u - hu) : Math.sign(V.v - hv));
      if (ins) {
        set(g0, B.cobble);
        for (let y = g0 + 1; y <= top; y++) {
          let id = e ? (y === g0 + 1 ? B.cobble : B.pine_planks) : (y === g0 + 4 ? B.pine_planks : 0);
          if (e && (y === g0 + 2 || y === g0 + 3) && toSq === HL && lb === 0) id = 0;
          if (e && (y === g0 + 3 || y === g0 + 6) && Math.abs(lb) !== HW + 0 && Math.abs(la) === HL && Math.abs(lb) === 2) id = B.glass;
          if (e && (y === g0 + 3 || y === g0 + 6) && Math.abs(lb) === HW && (Math.abs(la) % 3) === 1) id = B.glass;
          set(y, id);
        }
        // gable end walls rise into the roof
        if (Math.abs(la) === HL) for (let y = top + 1; y <= top + (HW + 1 - Math.abs(lb)); y++) set(y, B.pine_planks);
        if (!e && la === 0 && lb === 0) set(g0 + 3, B.lamp);
      }
      // the steep roof with snow along the ridge, one block of overhang
      const ry = top + 1 + (HW + 1 - Math.abs(lb));
      set(ry, Math.abs(lb) <= 0 ? B.snow : B.slate);
      if (Math.abs(lb) <= 1) set(ry + (Math.abs(lb) === 0 ? 0 : 0), Math.abs(lb) === 0 ? B.snow : B.slate);
      // a chimney
      if (la === -HL + 2 && lb === 1) for (let y = top + 1; y <= top + HW + 3; y++) set(y, B.cobble);
      return true;
    }
    // woodpiles and fences
    if (d > 46 && d < 50 && ((Math.round(Math.atan2(dv, du) * 30) & 3) !== 0)) { set(g + 1, B.oak_planks); return true; }
    return false;
  },
  // the ski run: marker poles, the chairlift with its stations, the lodge at the bottom
  fsSki(u, v, set, c, g) {
    const S = FS_SKI, [t, pe, L] = this.fsSkiAt(u, v);
    if (t < -0.2 || t > 1.2) return false;
    const off = -(S.half + 9), lp = pe - off;
    // chairlift: lattice pylons, a haul cable, chairs hanging from it
    if (t > -0.06 && t < 1.06 && Math.abs(lp) < 3) {
      const tl = clamp(t, 0, 1), cy = Math.round(this.fsSkiH(tl) + 9 + Math.sin(tl * 3.1416 * 5) * -0.6);
      let hit = false;
      const along = t * L, pi = Math.round(along / 36);
      if (Math.abs(along - pi * 36) < 0.6 && Math.abs(lp) < 0.6 && pi * 36 <= L) { for (let y = g + 1; y <= cy + 1; y++) set(y, B.steel_beam); hit = true; }
      if (Math.abs(along - pi * 36) < 0.6 && Math.abs(lp) <= 2) { set(cy + 1, B.steel_beam); hit = true; }
      if (Math.abs(Math.abs(lp) - 2) < 0.6 && t >= 0 && t <= 1) { set(cy, B.iron_block); hit = true; const ci = Math.round(along / 12); if (Math.abs(along - ci * 12) < 0.6 && Math.abs(along - pi * 36) > 3) { set(cy - 1, B.steel_beam); set(cy - 2, B.steel_beam); set(cy - 3, B.oak_planks); } }
      if (hit) return true;
    }
    // stations at both ends of the lift
    for (const [st, top] of [[-0.04, false], [1.04, true]]) {
      const da = (t - st) * L;
      if (Math.abs(da) <= 5 && Math.abs(lp) <= 5) {
        const g0 = Math.floor(this.fsSkiH(clamp(st, 0, 1))) - (top ? 0 : 0), cy = Math.round(this.fsSkiH(clamp(st, 0, 1)) + 9);
        const e = Math.abs(da) > 4.4 || Math.abs(lp) > 4.4;
        set(g0, B.concrete);
        for (let y = g0 + 1; y <= cy + 2; y++) set(y, e && ((Math.round(da) + 5) % 5 === 0) && Math.abs(Math.round(lp)) % 5 === 0 ? B.steel_beam : (y <= g0 + 1 && e ? B.concrete : 0));
        set(cy + 3, B.corrugated);
        return true;
      }
    }
    // the lodge beside the bottom of the run
    {
      const a = (t + 0.1) * L, b = pe - (S.half + 12);
      if (Math.abs(a) <= 8 && Math.abs(b) <= 6) {
        const g0 = Math.floor(this.fsSkiH(0)) - 1, e = Math.abs(a) > 7.4 || Math.abs(b) > 5.4;
        set(g0, B.pine_planks);
        for (let y = g0 + 1; y <= g0 + 6; y++) set(y, e ? ((y === g0 + 3 || y === g0 + 4) && (Math.round(a) % 3 === 0) ? B.glass : B.pine_planks) : 0);
        set(g0 + 7 + Math.max(0, Math.round(6 - Math.abs(b))), Math.abs(b) < 0.6 ? B.snow : B.slate);
        return true;
      }
    }
    // orange marker poles down both edges of the run
    if (Math.abs(Math.abs(pe) - S.half) < 0.6 && t >= 0 && t <= 1 && Math.abs((t * L) % 18) < 0.6) { set(g + 1, B.steel_beam); set(g + 2, B.container_red); return true; }
    return false;
  },
  // the frozen lake: ice over dark water, three fishing huts and their holes
  fsLake(u, v, set, c, g) {
    const L = FS_LAKE;
    if (!c.fsLake) return false;
    for (const [hu, hv] of [[-96, -238], [-70, -262], [-58, -232]]) {
      const a = u - hu, b = v - hv;
      if (Math.abs(a) <= 2 && Math.abs(b) <= 2) {
        set(L.W, B.ice);
        const e = Math.abs(a) === 2 || Math.abs(b) === 2;
        for (let y = L.W + 1; y <= L.W + 3; y++) set(y, e ? (a === 2 && b === 0 && y < L.W + 3 ? 0 : B.pine_planks) : 0);
        set(L.W + 4, B.slate);
        return true;
      }
      if (a === 4 && b === 0) { set(L.W, B.water); return true; }
    }
    set(L.W, B.ice);
    return true;
  },
  // the radar summit: two radomes, a lattice tower with a dish frame, a bunker, a wire fence
  fsRadar(u, v, set, g) {
    const R = FS_RADAR, du = u - R.u, dv = v - R.v, H = R.H, d = Math.hypot(du, dv);
    set(H, B.concrete);
    for (const [ou, ov] of [[-8, 4], [7, 6]]) {
      const r3 = Math.hypot(du - ou, dv - ov);
      if (r3 < 5.6) { for (let y = H + 1; y <= H + 9; y++) { const s = Math.hypot(du - ou, dv - ov, y - (H + 3)); if (s < 5.5 && s > 4.4) set(y, B.plaster); } if (r3 < 4) set(H + 1, B.concrete); return true; }
    }
    if (Math.abs(du) <= 1 && Math.abs(dv + 6) <= 1) {
      for (let y = H + 1; y <= H + 18; y++) set(y, Math.abs(du) === 1 && Math.abs(dv + 6) === 1 ? B.steel_beam : (y % 4 === 0 ? B.steel_beam : 0));
      if (du === 0 && dv === -6) { set(H + 19, B.steel_beam); set(H + 20, B.lamp); }
      return true;
    }
    if (dv === -6 && Math.abs(du) <= 5) { for (let y = H + 19; y <= H + 23; y++) if (Math.abs(du) === 5 || y === H + 19 || y === H + 23) set(y, B.steel_beam); return true; }
    if (du >= 4 && du <= 12 && dv >= -14 && dv <= -9) {
      const e = du === 4 || du === 12 || dv === -14 || dv === -9;
      for (let y = H + 1; y <= H + 3; y++) set(y, e ? (du === 4 && dv === -11 && y < H + 3 ? 0 : B.concrete) : 0);
      set(H + 4, B.concrete);
      return true;
    }
    if (d > R.r - 1.5 && ((Math.round(Math.atan2(dv, du) * 40) % 9) !== 0)) { set(H + 1, B.barbed_wire); return true; }
    return d < R.r;
  },
  // a lined tunnel from the crag foot under the castle, then a ladder shaft up into the inner ward
  fsTunnel(u, v, set, c, g) {
    const T = FS_TUNNEL, dv = v - T.v, y = T.y;
    if (u >= T.u0 && u <= T.u1 + 2 && Math.abs(dv) <= 2) {
      if (g < y + 6) return false; // outside the rock: the portal opens here
      const portal = g < y + 9;
      set(y, B.concrete);
      if (Math.abs(dv) <= 1) { for (let k = 1; k <= 4; k++) set(y + k, 0); set(y + 5, B.concrete); if (dv === 0 && ((u % 10) + 10) % 10 === 0) set(y + 4, B.lamp); }
      else for (let k = 1; k <= 5; k++) set(y + k, B.concrete);
      if (portal) for (let k = 5; k <= 7; k++) set(y + k, B.concrete);
      if (u > T.u1 - 1) {
        // the shaft: three by three, ladder on its west wall, up to the courtyard
        const top = FS_FORT.top;
        for (let yy = y + 1; yy <= top; yy++) {
          if (Math.abs(dv) <= 1 && u <= T.u1 + 1) set(yy, u === T.u1 - 1 ? B.ladder | (fsLadderMeta(-1, 0) << 8) : 0);
          else set(yy, B.concrete);
        }
      }
      return true;
    }
    if (u >= T.u1 - 2 && u <= T.u1 + 2 && Math.abs(dv) <= 2 && g >= y) return true;
    return false;
  },
  // the outer ward: a second curtain wall with round towers and a gatehouse facing the cable car, stables and a hall
  fsOuterWard(u, v, set, g) {
    const F = FS_FORT, du = u - F.u, dv = v - F.v, r = Math.hypot(du, dv);
    if (r <= 46) return false;
    const H = F.top, ang = Math.atan2(dv, du), P = this.fsPlan();
    const gd = Math.abs(((ang - P.gAng) % 6.2832 + 9.4248) % 6.2832 - 3.1416);
    set(H, gd < 0.12 ? B.cobble : B.packed_snow);
    for (let y = H + 1; y <= H + 14; y++) set(y, 0);
    // towers
    for (let k = 0; k < 8; k++) {
      const ta = P.gAng + 0.4 + k * 0.785, tu = Math.cos(ta) * 55, tv = Math.sin(ta) * 55, td = Math.hypot(du - tu, dv - tv);
      if (td < 4.6) {
        const wall = td > 3.6;
        for (let y = H + 1; y <= H + 13; y++) set(y, wall ? ((y - H) % 5 === 3 && ((Math.round(td * 10 + y) & 3) === 0) ? 0 : B.stone_bricks) : (y - H) % 5 === 0 ? B.oak_planks : 0);
        if (wall && ((Math.round(Math.atan2(dv - tv, du - tu) * 4) & 1) === 0)) set(H + 14, B.stone_bricks);
        return true;
      }
    }
    // the gatehouse: two square towers and an arch over the road
    if (gd < 0.2 && r >= 51 && r <= 60) {
      const side = Math.abs(-Math.sin(P.gAng) * du + Math.cos(P.gAng) * dv);
      if (side <= 3) { for (let y = H + 10; y <= H + 12; y++) set(y, B.stone_bricks); if (r > 58 && (Math.round(r) & 1)) set(H + 13, B.stone_bricks); return true; }
      if (side <= 8) { for (let y = H + 1; y <= H + 15; y++) set(y, y === H + 8 && side > 4.5 && side < 6.5 ? 0 : B.stone_bricks); if (((Math.round(side) + Math.round(r)) & 1) === 0) set(H + 16, B.stone_bricks); return true; }
    }
    // the curtain wall
    if (r >= 53 && r <= 56) {
      for (let y = Math.min(g, H) - 2; y <= H + 9; y++) set(y, B.stone_bricks);
      if (r > 55 && ((Math.round(ang * 55 / 2) & 1) === 0)) set(H + 10, B.stone_bricks);
      return true;
    }
    if (r > 56) return true;
    // stables and a great hall along the inside of the wall, away from the gate
    if (r > 46.5 && r < 52.5 && gd > 0.6 && gd < 2.6) {
      const e = r < 47.2 || r > 51.8, door = r < 47.2 && ((Math.round(ang * 50) % 7) === 0);
      for (let y = H + 1; y <= H + 5; y++) set(y, e ? (door && y <= H + 2 ? 0 : (y === H + 3 && (Math.round(ang * 50) & 3) === 1 ? B.glass : gd > 1.6 ? B.stone_bricks : B.pine_planks)) : 0);
      set(H + 6 + Math.max(0, Math.round((3 - Math.abs(r - 49.5)) * 0.8)), B.slate);
      return true;
    }
    return true;
  },
});
{
  // no trees on the strip shelf, the village, the ski run, the lake or the summit
  const tree0 = WorldGen.prototype.areaTree;
  WorldGen.prototype.areaTree = function (c, r, r2, clearing, tx, tz) {
    if (c.area === 'frostspire' && c.aw >= 0.35 && (c.urban > 0.3 || c.fsSki > 0.2 || c.fsLake || c.wl)) return null;
    return tree0.call(this, c, r, r2, clearing, tx, tz);
  };
  const top0 = WorldGen.prototype.top_frostspire;
  WorldGen.prototype.top_frostspire = function (a, u, v) {
    const t = top0.call(this, a, u, v);
    if (t) return t;
    const r = Math.hypot(u - FS_FORT.u, v - FS_FORT.v);
    if (r >= 53 && r <= 56) return { h: FS_FORT.top + 10, layer: LAYER.stone_bricks };
    const V = FS_VILLAGE;
    if (Math.abs(u - V.u + 4) <= 2 && Math.abs(v - V.v - 18.5) <= 1.5) return { h: V.H + 25, layer: LAYER.slate };
    return null;
  };
}
