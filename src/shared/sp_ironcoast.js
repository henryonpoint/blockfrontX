// ---------------------------------------------------------------- BX: Iron Coast, 1944 (set pieces)
// Local frame: u runs from the inland fields (negative) over the bluffs (u ~ 150) down the beach to the sea (u > 270).
// The landing beach carries rows of steel hedgehogs and timber stakes; concrete bunkers and a zigzag trench hold
// the bluff top; hedgerow fields fill the plateau; a ruined old town with a church tower sits inland beside a
// field airstrip of pierced steel planking. All voxels: everything can be mined and blown apart.
const IC_H = SEA + 21, IC_WL = SEA + 15;
const IC_CITY = { u0: -700, u1: -18, v0: -660, v1: 660 };
const IC_STRIP = { u0: 30, u1: 55, v0: -600, v1: -250 };
function icRiverU(v) { return -360 + Math.sin(v / 170) * 30 + Math.sin(v / 61) * 6; }
const IC_OT = { u: -220, v: -10, r: 150 };
const IC_CATH = { u0: -268, v: -40 };
const IC_MARKET = { u0: -150, u1: -110, v0: 40, v1: 90 };
const IC_PALACE = { u0: -500, u1: -470, v0: 70, v1: 230 };
const IC_CASTLE = { u: -610, v: 400, top: SEA + 52 };
const IC_STATION = { u0: -150, u1: -90, v0: -480, v1: -400 };
const IC_YARD = { u0: -200, u1: -40, v0: -660, v1: -484 };
const IC_PARK = { u0: -640, u1: -440, v0: -540, v1: -300 };
const IC_FLAK = { u: -540, v: -420, half: 20, top: IC_H + 40 };
const IC_BRIDGES_V = [-448, -320, -40, 128, 256, 512];
function icBluffU(gen, v) { return 150 + gen.sD.n2(v / 70, 9.1) * 8; }
function icTrenchU(gen, v) { const z = ((v % 28) + 28) % 28; return icBluffU(gen, v) - 27 + (z < 14 ? z - 7 : 21 - z) * 0.6; }

Object.assign(WorldGen.prototype, {
  icPlan(a) {
    let P = this.structCache.get('icplan');
    if (P) return P;
    const r = mulberry32(ihash(7, 1944, 3, this.seed));
    // bunkers on the bluff top: casemates flank both draws, pillboxes in between
    const bunkers = [];
    for (const [v, kind] of [[-630, 'box'], [-560, 'case'], [-480, 'box'], [-392, 'box'], [-318, 'box'], [-246, 'case'], [-176, 'case'], [-104, 'box'], [-30, 'box'], [28, 'case'], [94, 'case'], [168, 'box'], [244, 'box'], [318, 'case'], [394, 'box'], [470, 'box'], [550, 'case'], [626, 'box']]) {
      const vv = v + Math.round((r() - 0.5) * 10), bu = Math.round(icBluffU(this, vv)) - (kind === 'case' ? 11 : 8);
      const half = kind === 'case' ? 6 : 4, depth = kind === 'case' ? 9 : 7;
      const gy = Math.floor(this.col(...areaToWorld(a, bu, vv)).h);
      bunkers.push({ v: vv, u0: bu - depth, u1: bu, v0: vv - half, v1: vv + half, kind, gy });
    }
    P = { bunkers, H: IC_H };
    this.structCache.set('icplan', P);
    return P;
  },
  // damage mask for ruins: true where a block has been blown away
  icRuined(x, y, z, base, amount) {
    if (amount <= 0) return false;
    const n = this.sK.n3(x / 6.5, y / 4.5, z / 6.5) * 0.7 + this.sK2.n3(x / 2.7, y / 2.4, z / 2.7) * 0.3;
    return n + (y - base) * 0.035 > 1.05 - amount;
  },
  icColumn(a, u, v, x, z, set, get, c) {
    if (Math.abs(v) > 700 || u < -720 || u > 360) return;
    if (u <= IC_CITY.u1 && u >= IC_CITY.u0 && v >= IC_CITY.v0 && v <= IC_CITY.v1) { this.icCityColumn(a, u, v, x, z, set, get, c); return; }
    const P = this.icPlan(a);
    const bu = icBluffU(this, v);
    const gy = Math.floor(c.h);
    // landing craft stranded at the waterline, ramps down on the sand
    for (const lv of [-512, -340, -128, 34, 196, 388, 560]) {
      const du = u - 268, dv = v - lv;
      if (du >= -8 && du <= 9 && Math.abs(dv) <= 3) {
        const rim = Math.abs(dv) === 3 || du === 9;
        if (du < -3) { // the lowered ramp
          const ry = SEA - 1 + Math.round((du + 8) * 0.5);
          if (Math.abs(dv) <= 2) set(ry, B.container_green);
          return;
        }
        set(SEA - 2, B.container_green);
        for (let y = SEA - 1; y <= SEA + 2; y++) set(y, rim ? (y === SEA + 2 ? B.steel_beam : B.container_green) : (y <= SEA - 1 ? B.water : 0));
        if (du === 8 && Math.abs(dv) <= 1) { set(SEA + 3, B.container_green); set(SEA + 4, B.steel_beam); }
        return;
      }
    }
    // the beach: hedgehogs, stakes, wire at the shingle line
    if (u > bu + 26 && u < 266) {
      const cu = Math.floor((u - bu) / 8), cv = Math.floor(v / 7);
      const k = rand01(cu, cv, 41, this.seed);
      const band = cu === 7 || cu === 9 || cu === 11 || (cu === 13 && (cv & 1));
      if (band && k < 0.55) {
        const ou = Math.round(bu + cu * 8 + 4 + (rand01(cu, cv, 42, this.seed) - 0.5) * 3), ov = cv * 7 + 3 + Math.round((rand01(cu, cv, 43, this.seed) - 0.5) * 2);
        const du = u - ou, dv = v - ov, top = Math.max(gy, SEA - 2);
        if (k < 0.44) {
          // steel hedgehog: three crossed girders
          if (Math.abs(du) <= 1 && Math.abs(dv) <= 1) {
            if (Math.abs(du) === 1 && Math.abs(dv) === 1) set(top + 1, B.steel_beam);
            if (du === 0 && dv === 0) set(top + 2, B.steel_beam);
            if ((Math.abs(du) === 1) !== (Math.abs(dv) === 1)) set(top + 3, B.steel_beam);
          }
        } else if (du === 0 && dv === 0) {
          // a timber stake with a rusted mine plate on top
          for (let y = top + 1; y <= top + 3; y++) set(y, B.oak_log);
          set(top + 4, B.iron_block);
        }
      }
      if (Math.abs(u - (bu + 30)) < 0.6 && rand01(u, v, 44, this.seed) < 0.85) set(gy + 1, B.barbed_wire);
      return;
    }
    if (u >= 266) return;
    // the bluff edge: double wire with posts
    if (u > bu - 5 && u < bu - 2 && c.urban < 0.3) {
      const line = Math.abs(u - (bu - 3.5)) < 0.6;
      if (line) { set(gy + 1, ((v % 5) + 5) % 5 === 0 ? B.oak_log : B.barbed_wire); }
    }
    // bunkers
    for (const b of P.bunkers) {
      if (u < b.u0 - 1 || u > b.u1 + 1 || v < b.v0 - 1 || v > b.v1 + 1) continue;
      const floor = b.gy - 1, roof = floor + 5;
      const inside = u > b.u0 && u < b.u1 && v > b.v0 && v < b.v1;
      const onWall = !inside && u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1;
      if (!onWall && !inside) {
        // sandbags banked against the walls
        if (rand01(u, v, 45, this.seed) < 0.7) { set(b.gy + 1, B.sandbags); if (u < b.u1 - 1) set(b.gy + 2, rand01(u, v, 46, this.seed) < 0.5 ? B.sandbags : 0); }
        return;
      }
      for (let y = floor - 3; y < floor; y++) set(y, B.concrete);
      set(floor, B.concrete);
      for (let y = floor + 1; y <= roof + 1; y++) {
        let id = B.concrete;
        if (inside && y < roof) id = 0;
        // firing slit toward the sea, door at the back
        if (onWall && u === b.u1 && y === floor + 3 && v > b.v0 + 1 && v < b.v1 - 1) id = 0;
        if (onWall && u === b.u0 && y <= floor + 2 && Math.abs(v - b.v) <= 0) id = 0;
        set(y, id);
      }
      set(roof + 2, rand01(u, v, 47, this.seed) < 0.55 ? B.dirt : 0);
      if (b.kind === 'case' && inside && Math.abs(v - b.v) === 0 && u > b.u1 - 4) set(floor + 3, B.steel_beam);
      if (inside && u === b.u0 + 1 && Math.abs(v - b.v) === 2) set(roof - 1, B.lamp);
      return;
    }
    // gun barrels of the casemates poke out over the bluff
    for (const b of P.bunkers) if (b.kind === 'case' && v === b.v && u > b.u1 && u <= b.u1 + 3) set(b.gy + 2, B.steel_beam);
    // trench line with sandbag parapets, timber revetments and communication trenches to the bunkers
    if (c.urban < 0.3 && u > bu - 60 && u < bu - 6) {
      const tu = icTrenchU(this, v), d = u - tu;
      let trench = Math.abs(d) <= 1 ? 1 : Math.abs(d) === 2 ? 2 : 0;
      for (const b of P.bunkers) {
        if (Math.abs(v - b.v) <= 1 && u > tu && u < b.u0) trench = Math.abs(v - b.v) <= 0 ? 1 : 2;
        if (Math.abs(v - b.v) === 1 && u > tu + 1 && u < b.u0) trench = 1;
      }
      if (trench === 1) { set(gy, 0); set(gy - 1, 0); set(gy - 2, ((u + v) & 3) === 0 ? B.mud : B.oak_planks); set(gy + 1, 0); return; }
      if (trench === 2) { set(gy - 1, B.oak_planks); set(gy, B.oak_planks); if (d === 2 || d === 3) { set(gy + 1, B.sandbags); if (rand01(u, v, 48, this.seed) < 0.4) set(gy + 2, B.sandbags); } return; }
      if (d === 3 && rand01(u, v, 49, this.seed) < 0.75) { set(gy + 1, B.sandbags); return; }
    }
    // the airstrip: steel planking runway, taxiway, huts, tower, revetments
    const S = IC_STRIP;
    if (u >= S.u0 - 30 && u <= S.u1 + 34 && v >= S.v0 - 12 && v <= S.v1 + 30) {
      const H = SEA + 19;
      if (u >= S.u0 && u <= S.u1 && v >= S.v0 && v <= S.v1) {
        set(H, B.steel_mat);
        if ((u === S.u0 || u === S.u1) && ((v % 20) + 20) % 20 === 0) set(H + 1, B.lamp);
        if (v < S.v0 + 12 && ((u - S.u0) % 3 === 1)) set(H, B.paint);
        return;
      }
      if (u > S.u1 && u <= S.u1 + 8 && v >= S.v1 - 60 && v <= S.v1) { set(H, B.steel_mat); return; }
      // three quonset huts
      for (let k = 0; k < 3; k++) {
        const hv = S.v1 - 50 - k * 22, hu = S.u1 + 22;
        const dv = v - hv, du = u - hu;
        if (Math.abs(du) <= 5 && dv >= -7 && dv <= 7) {
          const rr = 5.3;
          set(H, B.concrete);
          for (let y = H + 1; y <= H + 6; y++) {
            const dd = Math.hypot(du, y - H);
            if (dd < rr - 1) set(y, Math.abs(dv) === 7 ? (Math.abs(du) <= 1 && y <= H + 2 ? 0 : B.oak_planks) : 0);
            else if (dd < rr) set(y, Math.abs(dv) === 7 ? B.oak_planks : B.corrugated);
          }
          if (du === 0 && dv === 0) set(H + 4, B.lamp);
          return;
        }
      }
      // wooden control tower with a glass cab
      const cu = S.u1 + 14, cv = S.v1 + 14;
      if (Math.abs(u - cu) <= 2 && Math.abs(v - cv) <= 2) {
        const e = Math.abs(u - cu) === 2 || Math.abs(v - cv) === 2, corner = Math.abs(u - cu) === 2 && Math.abs(v - cv) === 2;
        for (let y = H + 1; y <= H + 12; y++) {
          let id = 0;
          if (y < H + 9) id = corner ? B.oak_log : (y === H + 5 ? B.oak_planks : 0);
          else if (y === H + 9) id = B.oak_planks;
          else if (y < H + 12) id = e ? (corner ? B.oak_log : B.glass) : 0;
          else id = B.wood_slab;
          if (!e && u === cu - 1 && v === cv - 1 && y < H + 9) id = B.ladder | (2 << 8);
          set(y, id);
        }
        return;
      }
      // sandbag revetments for parked aircraft: open U shapes facing the taxiway
      for (let k = 0; k < 4; k++) {
        const rv = S.v0 + 40 + k * 46, ru = S.u0 - 16;
        const du = u - ru, dv = v - rv;
        if (du >= -10 && du <= 8 && Math.abs(dv) <= 12) {
          if ((du === -10 && Math.abs(dv) <= 12) || (Math.abs(dv) === 12 && du < 6)) { set(H + 1, B.sandbags); set(H + 2, B.sandbags); if (du === -10) set(H + 3, B.sandbags); }
          return;
        }
      }
      // windsock
      if (u === S.u1 + 4 && v === S.v0 + 6) { for (let y = H + 1; y <= H + 7; y++) set(y, B.steel_beam); }
      if (u === S.u1 + 4 && (v === S.v0 + 7 || v === S.v0 + 8)) set(H + 7, B.terracotta);
      return;
    }
    // hedgerow fields
    if (u > IC_CITY.u1 + 2 && u < bu - 44 && c.urban < 0.2) {
      const wobU = this.sD.n2(v / 37, 3.3) * 5, wobV = this.sD.n2(u / 41, 7.7) * 5;
      const fu = (u + 400 + wobU) / 54, fv = (v + 600 + wobV) / 42;
      const iu = Math.floor(fu), iv = Math.floor(fv);
      const eu = Math.min(fu - iu, iu + 1 - fu) * 54, ev = Math.min(fv - iv, iv + 1 - fv) * 42;
      const onU = eu < 1.3, onV = ev < 1.3;
      if (onU || onV) {
        // gates: a gap in the middle of some sides
        const side = onU ? ihash(Math.round(fu), iv, 1, this.seed) : ihash(iu, Math.round(fv), 2, this.seed);
        const along = onU ? fv - iv : fu - iu;
        if ((side & 3) === 0 && Math.abs(along - 0.5) < 0.06) return;
        set(gy + 1, B.dirt);
        const n = rand01(x, 50, z, this.seed);
        set(gy + 2, n < 0.08 ? B.birch_leaves : B.oak_leaves);
        if (n < 0.86) set(gy + 3, B.oak_leaves);
        if (n < 0.35) set(gy + 4, B.oak_leaves);
        return;
      }
      const crop = ihash(iu, iv, 3, this.seed) % 5;
      if (gy > SEA + 2 && get(gy + 1) === 0) {
        if (crop === 0) { if (((u % 3) + 3) % 3 === 0) set(gy, B.mud); else set(gy, B.dirt); }
        else if (crop === 1) { set(gy + 1, rand01(x, 51, z, this.seed) < 0.75 ? B.tall_grass : 0); }
        else if (crop === 2 && rand01(x, 52, z, this.seed) < 0.004) { set(gy + 1, B.thatch); }
      }
    }
  },
  stamp_ironcoast(a, blocks, x0, z0, cols) {
    this._stampColumns(a, blocks, x0, z0, cols, (u, v, x, z, set, get, c) => this.icColumn(a, u, v, x, z, set, get, c));
    // hedgerow oaks at some field corners
    const L = { u: 0, v: 0 };
    areaLocal(a, x0 + 8, z0 + 8, L);
    // the park's trees, many of them stripped by the fighting
    const T = IC_PARK;
    if (L.u > T.u0 - 20 && L.u < T.u1 + 20 && L.v > T.v0 - 20 && L.v < T.v1 + 20) {
      for (let gu = Math.floor((L.u - 24) / 9); gu <= Math.floor((L.u + 24) / 9); gu++) for (let gv = Math.floor((L.v - 24) / 9); gv <= Math.floor((L.v + 24) / 9); gv++) {
        const pu = gu * 9 + Math.floor(rand01(gu, gv, 86, this.seed) * 6), pv = gv * 9 + Math.floor(rand01(gu, gv, 87, this.seed) * 6);
        if (pu < T.u0 + 3 || pu > T.u1 - 3 || pv < T.v0 + 3 || pv > T.v1 - 3 || rand01(gu, gv, 88, this.seed) > 0.55) continue;
        if (Math.max(Math.abs(pu - IC_FLAK.u), Math.abs(pv - IC_FLAK.v)) < IC_FLAK.half + 12) continue;
        if (Math.abs(pv - IC_FLAK.v - Math.sin(pu / 23) * 9) < 4 || Math.abs(pu - IC_FLAK.u - Math.sin(pv / 29) * 11) < 4) continue;
        const [x, z] = areaToWorld(a, pu, pv), k = rand01(gu, gv, 89, this.seed);
        this._growAt(blocks, x0, z0, x, IC_H, z, k < 0.3 ? 'fallen' : k < 0.75 ? 'oak' : 'birch', ihash(gu, gv, 90, this.seed));
      }
    }
    if (L.u > IC_CITY.u1 - 20 && L.u < 110 && Math.abs(L.v) < 700) {
      const iu0 = Math.floor((L.u + 400 - 30) / 54), iv0 = Math.floor((L.v + 600 - 30) / 42);
      for (let iu = iu0; iu <= iu0 + 2; iu++) for (let iv = iv0; iv <= iv0 + 2; iv++) {
        if (rand01(iu, iv, 53, this.seed) > 0.45) continue;
        const u = iu * 54 - 400, v = iv * 42 - 600 + Math.floor(rand01(iu, iv, 54, this.seed) * 30);
        if (u < IC_CITY.u1 + 8 || (u > IC_STRIP.u0 - 40 && u < IC_STRIP.u1 + 40 && v > IC_STRIP.v0 - 20 && v < IC_STRIP.v1 + 40)) continue;
        if (u > icBluffU(this, v) - 50) continue;
        const [x, z] = areaToWorld(a, u, v);
        this._growAt(blocks, x0, z0, x, Math.floor(this.col(x, z).h) + 1, z, rand01(iu, iv, 55, this.seed) < 0.3 ? 'bigoak' : 'oak', ihash(iu, iv, 56, this.seed));
      }
    }
  },
  top_ironcoast(a, u, v) {
    if (u <= IC_CITY.u1 && u >= IC_CITY.u0 && v >= IC_CITY.v0 && v <= IC_CITY.v1) return this.top_icCity(u, v);
    return null;
  },
});

// ---------------------------------------------------------------- BX: Kaltmark, the bombed city behind the Iron Coast
// An invented old European city: a river between stone quays crossed by arched bridges, a castle on a hill, a
// cathedral and the market square in the old town, a palace with formal gardens, a railway station and yard, a flak
// tower in a park, factories with chimneys, and blocks of tall apartment houses. About half the buildings are
// bombed: broken walls, missing roofs, exposed floors, rubble in the streets. Every building is hollow with a floor
// every 4 m and a ladder to its roof, so infantry can fight through it.
Object.assign(WorldGen.prototype, {
  // street lines: major every 64 m (12 m wide), the old town adds lanes every 32 m (8 m wide)
  icOldTown(u, v) { return Math.hypot((u - IC_OT.u) / 1.15, v - IC_OT.v) < IC_OT.r; },
  icLine(p, old) {
    const M = Math.round(p / 64), dM = p - M * 64;
    if (Math.abs(dM) <= 6) return { on: true, d: dM, h: 6 };
    if (old) { const m = Math.round(p / 32), dm = p - m * 32; if (Math.abs(dm) <= 4) return { on: true, d: dm, h: 4 }; }
    return { on: false, d: dM, h: 6 };
  },
  // the block cell containing (u, v) and its interior rectangle
  icBlock(u, v) {
    const old = this.icOldTown(u, v), P = old ? 32 : 64;
    const ku = Math.floor(u / P), kv = Math.floor(v / P);
    const half = (p) => (Math.round(p / 64) * 64 === p ? 6 : 4);
    const u0 = ku * P + half(ku * P) + 1, u1 = (ku + 1) * P - half((ku + 1) * P) - 1;
    const v0 = kv * P + half(kv * P) + 1, v1 = (kv + 1) * P - half((kv + 1) * P) - 1;
    return { old, ku, kv, u0, u1, v0, v1, key: (old ? 'o' : 'b') + ku + ',' + kv };
  },
  // a zone that replaces the grid: castle, cathedral, palace, station, yard, park, river
  icZone(u, v) {
    if (Math.abs(u - icRiverU(v)) < 34) return 'river';
    if (Math.hypot(u - IC_CASTLE.u, v - IC_CASTLE.v) < 118) return 'castle';
    const C = IC_CATH; if (u > C.u0 - 34 && u < C.u0 + 104 && Math.abs(v - C.v) < 40) return 'cathedral';
    const Pl = IC_PALACE; if (u > Pl.u0 - 120 && u < Pl.u1 + 50 && v > Pl.v0 - 12 && v < Pl.v1 + 12) return 'palace';
    const S = IC_STATION; if (u > S.u0 - 10 && u < S.u1 + 10 && v > S.v0 - 4 && v < S.v1 + 36) return 'station';
    if (u > IC_YARD.u0 && u < IC_YARD.u1 && v > IC_YARD.v0 && v < IC_YARD.v1) return 'yard';
    const T = IC_PARK; if (u > T.u0 && u < T.u1 && v > T.v0 && v < T.v1) return 'park';
    const M = IC_MARKET; if (u > M.u0 && u < M.u1 && v > M.v0 && v < M.v1) return 'market';
    return null;
  },
  // how bombed a district is (0..1): the old town, the station and the factories took the worst of it
  icDistrictDamage(u, v) {
    const ot = sstep(200, 60, Math.hypot(u - IC_OT.u, v - IC_OT.v)), st = sstep(220, 60, Math.hypot(u + 120, v + 470)), fac = v > 420 ? 0.5 : 0;
    return clamp(0.25 + ot * 0.35 + st * 0.4 + fac, 0, 0.85);
  },
  icBlockPlan(u, v) {
    const k = this.icBlock(u, v);
    let L = this.structCache.get(k.key);
    if (L) return L;
    const r = mulberry32(ihash(k.ku, k.kv, k.old ? 0x0c : 0xb1, this.seed));
    L = { k, b: [], kind: 'block', trees: [] };
    const W = k.u1 - k.u0, D = k.v1 - k.v0, dd = this.icDistrictDamage((k.u0 + k.u1) / 2, (k.v0 + k.v1) / 2);
    const dmgOf = () => { const x = r(); return x < 0.45 - dd * 0.4 ? 0 : clamp(dd * 0.9 + (r() - 0.35) * 0.7, 0.1, 0.95); };
    const factory = (k.v0 + k.v1) / 2 > 420 && (k.u0 + k.u1) / 2 > -330;
    if (factory && !k.old) {
      L.kind = 'factory';
      L.b.push({ u0: k.u0 + 2, u1: k.u1 - 2, v0: k.v0 + 2, v1: k.v1 - 2, floors: 2, mat: B.brick, roof: 'saw', dmg: dmgOf(), seed: (r() * 1e9) | 0, chimney: r() < 0.7 ? [k.u0 + 6, k.v1 - 6] : null });
      this.structCache.set(k.key, L); return L;
    }
    if (W < 8 || D < 8) { L.kind = 'yard'; this.structCache.set(k.key, L); return L; }
    if (r() < (k.old ? 0.04 : 0.08)) { L.kind = 'green'; for (let i = 0; i < 6; i++) L.trees.push([k.u0 + 3 + Math.floor(r() * (W - 6)), k.v0 + 3 + Math.floor(r() * (D - 6))]); this.structCache.set(k.key, L); return L; }
    // perimeter blocks: rows of houses on every side of the block around a courtyard
    const dep = k.old ? Math.min(Math.floor(Math.min(W, D) / 2), 10 + Math.floor(r() * 2)) : 11 + Math.floor(r() * 3);
    const mats = [B.plaster, B.plaster, B.brick, B.stone_bricks, B.plaster];
    const sides = [[0, 'v0'], [1, 'v1'], [2, 'u0'], [3, 'u1']];
    for (const [si] of sides) {
      const alongU = si < 2, len = alongU ? W : D;
      const n = k.old ? 2 + Math.floor(r() * 3) : 2 + Math.floor(r() * 3);
      let at = 0;
      for (let q = 0; q < n && at < len - 3; q++) {
        const w = q === n - 1 ? len - at : Math.max(6, Math.floor(len / n + (r() - 0.5) * 6));
        let b;
        const a0 = (alongU ? k.u0 : k.v0) + at, a1 = a0 + w - 1;
        // side rows stop short of the corners already taken by the long rows
        const trimA = alongU ? 0 : dep, trimB = alongU ? 0 : dep;
        if (si === 0) b = { u0: a0, u1: a1, v0: k.v0, v1: k.v0 + dep - 1 };
        else if (si === 1) b = { u0: a0, u1: a1, v0: k.v1 - dep + 1, v1: k.v1 };
        else if (si === 2) b = { u0: k.u0, u1: k.u0 + dep - 1, v0: Math.max(a0, k.v0 + trimA), v1: Math.min(a1, k.v1 - trimB) };
        else b = { u0: k.u1 - dep + 1, u1: k.u1, v0: Math.max(a0, k.v0 + trimA), v1: Math.min(a1, k.v1 - trimB) };
        at += w;
        if (b.u1 - b.u0 < 3 || b.v1 - b.v0 < 3) continue;
        b.floors = k.old ? 3 + Math.floor(r() * 3) : 4 + Math.floor(r() * 3);
        b.mat = mats[Math.floor(r() * mats.length)];
        b.roof = k.old ? 'gable' : r() < 0.55 ? 'mansard' : 'gable';
        b.ridgeU = k.old ? !alongU : alongU; // townhouses turn their gables to the street
        b.dmg = dmgOf(); b.seed = (r() * 1e9) | 0;
        L.b.push(b);
      }
    }
    this.structCache.set(k.key, L);
    return L;
  },
  // one column of a hollow masonry building: windowed walls, a floor every 4 m, a ladder to the roof, a pitched,
  // mansard, sawtooth or flat roof, and bomb damage taken out of it
  icBuildingColumn(b, u, v, x, z, set, H) {
    if (u < b.u0 || u > b.u1 || v < b.v0 || v > b.v1) return false;
    const eu = u === b.u0 || u === b.u1, ev = v === b.v0 || v === b.v1, edge = eu || ev, corner = eu && ev;
    const wallTop = H + b.floors * 4;
    const dmg = b.dmg;
    const p = eu ? v : u, pm = ((p % 3) + 3) % 3;
    const lad = u === b.u0 + 1 && v === b.v0 + 1;
    let roofY = wallTop;
    if (b.roof === 'gable') {
      const across = b.ridgeU ? [b.v0, b.v1, v] : [b.u0, b.u1, u];
      const half = (across[1] - across[0]) / 2, dc = Math.abs(across[2] - (across[0] + across[1]) / 2);
      roofY = wallTop + Math.floor(Math.min(half, 9) - Math.max(0, dc - Math.max(0, half - 9)) + 0.5);
    } else if (b.roof === 'mansard') {
      const de = Math.min(u - b.u0, b.u1 - u, v - b.v0, b.v1 - v);
      roofY = wallTop + Math.min(4, de * 2);
    } else if (b.roof === 'saw') {
      const t = ((v - b.v0) % 8 + 8) % 8;
      roofY = wallTop + Math.floor(t / 2);
    }
    set(H, B.oak_planks);
    for (let y = H + 1; y <= roofY + 1; y++) {
      let id = 0;
      const f = Math.floor((y - H - 1) / 4), w = (y - H - 1) % 4;
      if (y <= wallTop) {
        if (edge) {
          const base = f === 0;
          const win = !corner && pm === 1 && (w === 1 || w === 2) && b.roof !== 'saw';
          const shop = base && !corner && pm !== 0 && w >= 1 && w <= 2 && ((b.seed >> 3) & 1);
          const door = base && !corner && pm === 1 && w <= 2 && ((p >> 2) & 1) === 0;
          id = door ? 0 : win || shop ? (dmg > 0.3 && rand01(x, y, z, 91) < dmg ? 0 : B.glass) : (w === 0 && f > 0 ? B.stone_bricks : base ? B.stone_bricks : b.mat);
          if (b.roof === 'saw' && w === 2 && pm !== 0) id = B.glass;
          if (y === wallTop) id = B.stone_bricks;
        } else if (w === 0 && f > 0) id = b.roof === 'saw' ? 0 : B.oak_planks;
        if (lad && !edge && y < wallTop) id = B.ladder | (2 << 8);
      } else {
        if (b.roof === 'gable') { const gable = b.ridgeU ? eu : ev; id = y === roofY + 1 ? 0 : y >= roofY - 1 ? B.roof_tile : gable ? b.mat : 0; }
        else if (b.roof === 'mansard') { const de = Math.min(u - b.u0, b.u1 - u, v - b.v0, b.v1 - v); id = y === roofY + 1 ? 0 : (y === roofY || de <= 2) ? B.slate : 0; }
        else if (b.roof === 'saw') { const t = ((v - b.v0) % 8 + 8) % 8; id = y === roofY + 1 ? 0 : y === roofY ? (t === 7 ? B.glass : B.corrugated) : t === 7 ? B.glass : 0; }
        if (lad && y === wallTop + 1) id = 0;
      }
      if (id && this.icRuined(x, y, z, H + 2, dmg * (edge || y > wallTop ? 1 : 0.6))) id = 0;
      if (id || y > H) set(y, id);
    }
    if (b.chimney && Math.hypot(u - b.chimney[0], v - b.chimney[1]) < 2.4) for (let y = H + 1; y <= H + 38; y++) if (!this.icRuined(x, y, z, H + 20, dmg * 0.5)) set(y, B.brick);
    return true;
  },
  // streets: cobbles, sidewalks, lamps, craters and rubble where the bombs fell
  icStreetColumn(u, v, x, z, set, side, hw, along) {
    const H = IC_H;
    set(H, Math.abs(side) >= hw - 1 ? B.stone_bricks : ((u + v) & 7) === 0 ? B.gravel : B.cobble);
    for (let y = H + 1; y < H + 8; y++) set(y, 0);
    const dd = this.icDistrictDamage(u, v);
    const n = this.sD.n2(x / 9, z / 9) + this.sD.n2(x / 3, z / 3) * 0.35;
    if (n > 1.05 - dd * 0.75) { set(H + 1, B.rubble); if (n > 1.3 - dd * 0.6) set(H + 2, B.rubble); }
    // bomb craters in the roadway
    const cu = Math.floor(u / 29), cv = Math.floor(v / 29);
    if (rand01(cu, cv, 92, this.seed) < dd * 0.45) {
      const pu = (cu + 0.5) * 29, pv = (cv + 0.5) * 29, d = Math.hypot(u - pu, v - pv);
      if (d < 3.6) { set(H, d < 2.4 ? 0 : B.scorched); set(H - 1, d < 1.4 ? 0 : B.scorched); set(H - 2, B.scorched); }
    }
    if (Math.abs(side) === hw && ((along % 18) + 18) % 18 === 9 && dd < 0.6) { set(H + 1, B.iron_block); set(H + 2, B.iron_block); set(H + 3, B.iron_block); set(H + 4, B.lamp); }
  },
  icRiverColumn(u, v, x, z, set) {
    const H = IC_H, dr = Math.abs(u - icRiverU(v));
    // arched stone bridges where the bridge streets cross
    const bv = IC_BRIDGES_V.find((q) => Math.abs(v - q) <= 6);
    if (bv !== undefined && dr < 34) {
      const dv = v - bv;
      if (dr < 27) {
        const s = u - icRiverU(bv) + 24, ax = ((s % 13) + 13) % 13 - 6.5;
        const archTop = Math.abs(ax) < 5.5 ? Math.round(IC_WL + 1 + 4 * Math.sqrt(1 - (ax / 5.5) ** 2)) : IC_WL - 6;
        for (let y = archTop; y < H; y++) set(y, B.stone_bricks);
      }
      set(H, Math.abs(dv) >= 5 ? B.stone_bricks : B.cobble);
      if (Math.abs(dv) === 6) { set(H + 1, B.stone_bricks); if (((u % 9) + 9) % 9 === 0) { set(H + 2, B.stone_bricks); set(H + 3, B.lamp); } }
      for (let y = H + (Math.abs(dv) === 6 ? 2 : 1); y < H + 6; y++) if (!(Math.abs(dv) === 6 && ((u % 9) + 9) % 9 === 0 && y <= H + 3)) set(y, 0);
      return;
    }
    if (dr < 25) { for (let y = IC_WL + 1; y <= H + 6; y++) set(y, 0); return; }
    if (dr < 27) { for (let y = IC_WL - 6; y <= H; y++) set(y, B.stone_bricks); set(H + 1, B.stone_slab); return; }
    set(H, ((u + v) & 3) ? B.cobble : B.stone_bricks);
    for (let y = H + 1; y < H + 6; y++) set(y, 0);
    if (dr > 31 && ((v % 12) + 12) % 12 === 0) { set(H + 1, B.iron_block); set(H + 2, B.iron_block); set(H + 3, B.lamp); }
  },
  // the cathedral: a long nave with aisles, a transept, an apse and two west towers with spires (one shot away)
  icCathedralColumn(u, v, x, z, set) {
    const C = IC_CATH, H = IC_H, du = u - C.u0, dv = v - C.v, adv = Math.abs(dv);
    set(H, ((u >> 1) + (v >> 1)) & 1 ? B.stone_bricks : B.cobble);
    if (du < -2) { for (let y = H + 1; y < H + 6; y++) set(y, 0); if (Math.hypot(du + 18, dv) < 2) { set(H + 1, B.stone_bricks); set(H + 2, B.stone_bricks); set(H + 3, B.stone_bricks); } return; }
    const dmg = 0.42;
    // west towers
    for (const side of [-1, 1]) {
      const tv0 = C.v + side * 8, tv1 = C.v + side * 20;
      const lo = Math.min(tv0, tv1), hi = Math.max(tv0, tv1);
      if (du >= 0 && du <= 12 && v >= lo && v <= hi) {
        const e = du === 0 || du === 12 || v === lo || v === hi, top = H + 52;
        for (let y = H + 1; y <= top; y++) {
          let id = e ? B.stone_bricks : (y - H) % 13 === 0 ? B.oak_planks : 0;
          if (e && (y - H) % 13 >= 6 && (y - H) % 13 <= 10 && (Math.abs(u - C.u0 - 6) <= 1 || Math.abs(v - (lo + hi) / 2) <= 1)) id = 0;
          if (!e && du === 1 && v === lo + 1) id = B.ladder | (2 << 8);
          if (side > 0 && this.icRuined(x, y, z, H + 30, 0.55)) id = 0;
          set(y, id);
        }
        const dm = Math.max(Math.abs(du - 6), Math.abs(v - (lo + hi) / 2));
        const spireTop = side < 0 ? 26 : 9;
        for (let k = 0; k < spireTop; k++) { const rr = 6 - k * 0.23; if (dm <= rr && dm >= rr - 1.2) set(top + 1 + k, B.slate); }
        if (side < 0 && dm < 0.6) for (let y = top + 27; y <= top + 30; y++) set(y, B.iron_block);
        return true;
      }
    }
    // west front between the towers, with the rose window and portal
    if (du >= 0 && du <= 1 && adv < 8) {
      for (let y = H + 1; y <= H + 34; y++) set(y, (adv <= 2 && y <= H + 8 && du === 0) ? 0 : (Math.hypot(dv, y - H - 22) < 5.5 && du === 0) ? B.glass : B.stone_bricks);
      return true;
    }
    // nave (walls 24, steep slate roof), aisles (walls 12), transept and apse
    const inNave = du > 1 && du <= 70 && adv <= 9, inAisle = du > 1 && du <= 70 && adv > 9 && adv <= 16;
    const inTrans = du >= 46 && du <= 60 && adv <= 30;
    const apseD = Math.hypot(du - 70, dv);
    const inApse = du > 70 && apseD <= 9;
    if (!(inNave || inAisle || inTrans || inApse)) return false;
    const naveTop = H + 24, aisleTop = H + 12;
    const edgeN = (inNave && (adv === 9 || du === 2)) || (inTrans && (adv === 30 || du === 46 || du === 60) && adv > 9) || (inApse && apseD > 8);
    const edgeA = inAisle && !inTrans && (adv === 16);
    const wallTop = inNave || inTrans || inApse ? naveTop : aisleTop;
    const bay = (((u - C.u0) % 6) + 6) % 6;
    for (let y = H + 1; y <= wallTop + 12; y++) {
      let id = 0;
      if (y <= wallTop) {
        if (edgeN || edgeA) id = bay === 3 && y > H + 3 && y < wallTop - 2 ? B.glass : B.stone_bricks;
        else if (inNave && adv === 9 && y <= aisleTop) id = bay === 0 ? B.stone_bricks : 0;
        else if (y === aisleTop && inAisle) id = 0;
      }
      // roofs: a steep nave and transept roof, lean-to aisles
      const ridge = inTrans && adv > 9 ? Math.max(0, 7 - Math.abs(du - 53)) : 9 - Math.min(9, adv);
      if (!id && (inNave || inTrans || inApse) && y > naveTop && y === naveTop + Math.round(ridge * 1.2)) id = B.slate;
      if (!id && inAisle && !inTrans && y === aisleTop + Math.round((16 - adv) * 0.6)) id = B.slate;
      if (id && y > H + 10 && this.icRuined(x, y, z, H + 18, dmg)) id = 0;
      if (id) set(y, id);
    }
    if (inNave && adv <= 1 && du > 64 && du < 70) { set(H + 1, B.gold_leaf); set(H + 2, B.gold_leaf); }
    if (inNave && adv === 5 && bay === 0) set(H + 1, B.lamp);
    return true;
  },
  // the palace: a long baroque front with a domed centre pavilion, returning wings, a forecourt and formal gardens
  icPalaceColumn(u, v, x, z, set) {
    const P = IC_PALACE, H = IC_H, vc = (P.v0 + P.v1) / 2;
    set(H, B.gravel);
    // gardens behind (west): parterres of box hedges, gravel walks, fountains
    if (u < P.u0) {
      const gu = u - (P.u0 - 110), gv = v - vc;
      if (gu < 0) return true;
      const walk = Math.abs(gv) <= 2 || Math.abs(((gu % 30) + 30) % 30 - 15) > 13 || Math.abs(Math.abs(gv) - 40) <= 1;
      const fd = Math.hypot(((gu % 30) + 30) % 30 - 15, gv);
      if (fd < 5) { set(H, fd > 4 ? B.stone_bricks : B.water); if (fd > 4) set(H + 1, B.stone_slab); if (fd < 1) { set(H + 1, B.stone_bricks); set(H + 2, B.stone_bricks); set(H + 3, B.water); } return true; }
      if (walk) { set(H, B.gravel); return true; }
      set(H, B.grass);
      const box = Math.abs(((gu % 6) + 6) % 6 - 3) === 3 || Math.abs(((gv % 6) + 6) % 6 - 3) === 3;
      if (box) set(H + 1, B.bush);
      return true;
    }
    // forecourt toward the river
    if (u > P.u1 + (v < P.v0 + 22 || v > P.v1 - 22 ? 32 : 0)) {
      set(H, ((u + v) & 1) ? B.cobble : B.stone_bricks);
      if (u > P.u1 + 46) { if (Math.abs(v - vc) > 4) { set(H + 1, B.iron_block); set(H + 2, ((v & 3) === 0) ? B.iron_block : 0); } }
      if (Math.hypot(u - P.u1 - 22, v - vc) < 1.5) for (let y = H + 1; y <= H + 6; y++) set(y, y === H + 6 ? B.gold_leaf : B.stone_bricks);
      return true;
    }
    const wing = (v < P.v0 + 22 || v > P.v1 - 22);
    const inMain = u <= P.u1, inWing = wing && u <= P.u1 + 32;
    if (!inMain && !inWing) return true;
    const b = { u0: P.u0, u1: inWing && u > P.u1 ? P.u1 + 32 : P.u1, v0: inWing && u > P.u1 ? (v < vc ? P.v0 : P.v1 - 22) : P.v0, v1: inWing && u > P.u1 ? (v < vc ? P.v0 + 22 : P.v1) : P.v1, floors: 3, mat: B.plaster, roof: 'mansard', dmg: 0.22, seed: 5 };
    this.icBuildingColumn(b, u, v, x, z, set, H);
    // pilasters and the domed centre pavilion
    const pav = Math.abs(v - vc) <= 14;
    if (pav && u >= P.u0 && u <= P.u1) {
      const cu = (P.u0 + P.u1) / 2, dd = Math.hypot(u - cu, v - vc);
      for (let y = H + 13; y <= H + 17; y++) if (u === P.u1 || u === P.u0 || Math.abs(v - vc) === 14) set(y, B.plaster);
      if (dd < 12) for (let y = H + 18; y <= H + 31; y++) { const s = Math.hypot(dd, (y - H - 18) * 1.0); if (s < 12 && s > 10.8) set(y, B.verdigris); else if (s <= 10.8 && y < H + 19) set(y, B.plaster); }
      if (dd < 2) { for (let y = H + 30; y <= H + 34; y++) set(y, B.verdigris); set(H + 35, B.gold_leaf); }
    }
    return true;
  },
  // the station: a vaulted train shed over four platforms, a stone front with a clock tower facing the plaza
  icStationColumn(u, v, x, z, set) {
    const S = IC_STATION, H = IC_H;
    set(H, B.cobble);
    if (v > S.v1) {
      // plaza
      set(H, ((u + v) & 1) ? B.stone_bricks : B.cobble);
      if (Math.hypot(u - (S.u0 + S.u1) / 2, v - S.v1 - 18) < 3) { set(H + 1, B.stone_bricks); set(H + 2, B.water); }
      return true;
    }
    if (u < S.u0 || u > S.u1) return true;
    const cu = (S.u0 + S.u1) / 2, du = Math.abs(u - cu), half = (S.u1 - S.u0) / 2;
    // front building
    if (v >= S.v1 - 10) {
      const e = v === S.v1 || v === S.v1 - 10 || du === half;
      const portal = v === S.v1 && du <= 6 && ((u & 3) !== 0);
      for (let y = H + 1; y <= H + 16; y++) set(y, e ? (portal && y <= H + 9 ? 0 : ((y - H) % 4 >= 1 && (y - H) % 4 <= 2 && (u % 3 === 0) ? B.glass : B.stone_bricks)) : ((y - H) % 8 === 0 ? B.oak_planks : 0));
      set(H + 17, B.slate);
      if (du <= 4 && v >= S.v1 - 5) { for (let y = H + 17; y <= H + 34; y++) set(y, du === 4 || v === S.v1 - 5 || v === S.v1 ? (Math.hypot(u - cu, y - H - 29) < 2.4 && v === S.v1 ? B.gold_leaf : B.stone_bricks) : (y === H + 34 ? B.stone_bricks : du === 0 && v === S.v1 - 2 ? B.ladder : 0)); for (let k = 0; k < 6; k++) if (du <= 4 - k * 0.7) set(H + 35 + k, B.slate); }
      return true;
    }
    // the shed: platforms and tracks under an arched roof of steel ribs and glass
    const t = ((u - S.u0) % 15 + 15) % 15;
    if (t >= 10) set(H + 1, B.concrete); else if (t === 3 || t === 6) { set(H, B.gravel); set(H + 1, B.iron_block); } else set(H, B.gravel);
    const arch = Math.round(H + 10 + 14 * Math.sqrt(Math.max(0, 1 - (du / (half + 1)) ** 2)));
    const rib = ((v - S.v0) % 8 + 8) % 8 === 0;
    set(arch, rib ? B.steel_beam : (this.icRuined(x, arch, z, H + 4, 0.5) ? 0 : B.glass));
    if (du >= half - 1) for (let y = H + 1; y < arch; y++) set(y, rib ? B.steel_beam : y < H + 6 ? B.brick : 0);
    for (let y = H + 2; y < arch; y++) if (du < half - 1) set(y, 0);
    if (t === 12 && rib) for (let y = H + 2; y <= H + 6; y++) set(y, B.steel_beam);
    return true;
  },
  // the rail yard: parallel tracks, freight wagons, a signal gantry and a water tower
  icYardColumn(u, v, x, z, set) {
    const Y = IC_YARD, H = IC_H;
    set(H, B.gravel);
    for (let y = H + 1; y < H + 6; y++) set(y, 0);
    const t = ((u - Y.u0) % 6 + 6) % 6, track = Math.floor((u - Y.u0) / 6);
    if (t === 2 || t === 4) set(H + 1, B.iron_block);
    if (((v % 3) + 3) % 3 === 0 && t >= 1 && t <= 5) set(H, B.oak_planks);
    const wagon = Math.floor((v - Y.v0) / 13), wv = ((v - Y.v0) % 13 + 13) % 13;
    if (t >= 1 && t <= 5 && wv < 11 && rand01(track, wagon, 93, this.seed) < 0.45) {
      const k = rand01(track, wagon, 94, this.seed), id = k < 0.4 ? B.container_red : k < 0.7 ? B.oak_planks : B.container_green;
      const burnt = rand01(track, wagon, 95, this.seed) < 0.3;
      for (let y = H + 2; y <= H + 4; y++) set(y, burnt && y === H + 4 ? 0 : id);
    }
    if (((v - Y.v0) % 90 + 90) % 90 === 45 && (t === 0)) for (let y = H + 1; y <= H + 9; y++) set(y, B.steel_beam);
    if (((v - Y.v0) % 90 + 90) % 90 === 45) set(H + 9, B.steel_beam);
    const wt = Math.hypot(u - Y.u1 + 8, v - Y.v0 - 30);
    if (wt < 4) { for (let y = H + 1; y <= H + 8; y++) if (wt > 3 && ((Math.round(u + v)) & 1)) set(y, B.steel_beam); for (let y = H + 9; y <= H + 14; y++) set(y, wt > 3 || y === H + 9 ? B.pine_planks : B.water); set(H + 15, B.wood_slab); }
    return true;
  },
  // the flak tower in the park: a sheer concrete keep with four gun platforms; a ladder climbs to the roof
  icFlakColumn(u, v, x, z, set) {
    const F = IC_FLAK, H = IC_H, du = u - F.u, dv = v - F.v;
    const m = Math.max(Math.abs(du), Math.abs(dv));
    for (const [cu, cv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const d = Math.hypot(du - cu * F.half, dv - cv * F.half);
      if (d < 7) {
        for (let y = H + 1; y <= F.top - 2; y++) set(y, B.concrete);
        for (let y = F.top - 1; y <= F.top + 2; y++) set(y, d > 6 ? B.concrete : 0);
        if (d < 1.5) { set(F.top - 1, B.iron_block); set(F.top, B.iron_block); }
        if (d < 5 && Math.abs((du - cu * F.half) - (dv - cv * F.half) * 0) < 0.6 && (dv - cv * F.half) * cv > 0) set(F.top + 1, B.steel_beam);
        return true;
      }
    }
    if (m > F.half) return false;
    const e = m === F.half;
    for (let y = H + 1; y <= F.top; y++) {
      let id = B.concrete;
      if (!e && m < F.half - 2 && ((y - H) % 8 !== 0)) id = 0;
      if (e && (y - H) % 8 === 4 && (((du + dv) % 5) + 5) % 5 === 0) id = 0;
      if (e && y <= H + 3 && du === 0 && dv === F.half) id = 0;
      if (!e && du === 0 && dv === F.half - 3) id = B.ladder | (0 << 8);
      if ((y - H) % 8 === 0 && du === 0 && dv === F.half - 3) id = B.ladder | (0 << 8);
      if (m === F.half - 1 || m === F.half - 2) id = (y <= H + 3 && du === 0 && dv > 0) ? 0 : B.concrete;
      set(y, id);
    }
    set(F.top + 1, e ? B.concrete : 0);
    if (du === 0 && dv === F.half - 3) set(F.top, 0);
    return true;
  },
  // the castle: curtain walls with round towers around the hilltop, a keep and a gatehouse over the ramp road
  icCastleColumn(u, v, x, z, set, c) {
    const K = IC_CASTLE, du = u - K.u, dv = v - K.v, r = Math.hypot(du, dv), T = K.top;
    const g = Math.floor(c.h);
    const ramp = u > K.u + 40 && u < K.u + 130 && Math.abs(v - K.v - 12) < 7;
    if (ramp) { set(g, Math.abs(v - K.v - 12) >= 6 ? B.stone_bricks : B.cobble); if (Math.abs(v - K.v - 12) === 6) set(g + 1, B.stone_slab); return true; }
    if (r > 46) return false;
    set(T, r < 38 ? (((u >> 1) + (v >> 1)) & 1 ? B.cobble : B.stone_bricks) : B.grass);
    const ang = Math.atan2(dv, du);
    for (let k = 0; k < 6; k++) {
      const ta = k * 1.047 + 0.3, tu = Math.cos(ta) * 40, tv = Math.sin(ta) * 40, td = Math.hypot(du - tu, dv - tv);
      if (td < 5) {
        for (let y = T + 1; y <= T + 18; y++) set(y, td > 4 ? ((y - T) % 6 === 3 && ((Math.round(td * 7 + y) & 3) === 0) ? 0 : B.stone_bricks) : (y - T) % 6 === 0 ? B.oak_planks : 0);
        if (Math.round(du - tu) === 0 && Math.round(dv - tv) === 2) for (let y = T + 1; y <= T + 18; y++) set(y, B.ladder);
        for (let kk = 0; kk < 6; kk++) if (td < 5.2 - kk * 0.85) set(T + 19 + kk, B.slate);
        return true;
      }
    }
    const gate = Math.abs(dv - 12) <= 3 && du > 0;
    if (r >= 38 && r <= 41) {
      for (let y = T + 1; y <= T + 11; y++) set(y, gate && y <= T + 7 ? 0 : B.stone_bricks);
      if (r > 40 && ((Math.round(ang * 40) & 1) === 0)) set(T + 12, B.stone_bricks);
      return true;
    }
    // the keep: a tall square tower with floors, windows and a ladder to its battlements
    if (Math.abs(du + 6) <= 9 && Math.abs(dv + 4) <= 9) {
      const e = Math.abs(du + 6) === 9 || Math.abs(dv + 4) === 9, top = T + 30;
      for (let y = T + 1; y <= top; y++) {
        let id = e ? B.stone_bricks : (y - T) % 6 === 0 ? B.oak_planks : 0;
        if (e && (y - T) % 6 === 3 && (Math.abs(du + 6) <= 1 || Math.abs(dv + 4) <= 1)) id = B.glass;
        if (e && y <= T + 3 && du + 6 === 9 && Math.abs(dv + 4) <= 1) id = 0;
        if (!e && du + 6 === -7 && dv + 4 === -7) id = B.ladder | (1 << 8);
        set(y, id);
      }
      set(top + 1, e && ((u + v) & 1) ? B.stone_bricks : 0);
      return true;
    }
    // a hall along the north wall
    if (dv > 18 && dv < 32 && Math.abs(du) < 22 && r < 37) {
      const e = dv === 19 || dv === 31 || Math.abs(du) === 21;
      for (let y = T + 1; y <= T + 7; y++) set(y, e ? (y === T + 4 && (u & 3) === 0 ? B.glass : y <= T + 2 && dv === 19 && Math.abs(du) <= 1 ? 0 : B.stone_bricks) : 0);
      const rr = 6 - Math.abs(dv - 25);
      set(T + 8 + Math.max(0, rr), B.slate);
      return true;
    }
    return true;
  },
  icParkColumn(u, v, x, z, set) {
    const H = IC_H;
    if (this.icFlakColumn(u, v, x, z, set)) return;
    set(H, B.grass);
    const path = Math.abs(v - IC_FLAK.v - Math.sin(u / 23) * 9) < 2 || Math.abs(u - IC_FLAK.u - Math.sin(v / 29) * 11) < 2;
    if (path) { set(H, B.gravel); return; }
    const cr = this.sD.n2(x / 8, z / 8);
    if (cr > 0.55) { set(H, B.scorched); if (cr > 0.7) set(H, 0); }
    else if (rand01(u, v, 96, this.seed) < 0.08) set(H + 1, B.tall_grass);
  },
  icMarketColumn(u, v, x, z, set) {
    const M = IC_MARKET, H = IC_H;
    set(H, (((u >> 1) + (v >> 1)) & 1) ? B.stone_bricks : B.cobble);
    for (let y = H + 1; y < H + 6; y++) set(y, 0);
    const cu = (M.u0 + M.u1) / 2, cv = (M.v0 + M.v1) / 2, d = Math.hypot(u - cu, v - cv);
    if (d < 4.5) { set(H + 1, d > 3.5 ? B.stone_bricks : B.water); if (d < 1.2) for (let y = H + 1; y <= H + 7; y++) set(y, y === H + 7 ? B.gold_leaf : B.stone_bricks); }
    const n = this.sD.n2(x / 6, z / 6);
    if (n > 0.6 && d > 6) set(H + 1, B.rubble);
  },
  icCityColumn(a, u, v, x, z, set, get, c) {
    const H = IC_H;
    const zone = this.icZone(u, v);
    if (zone === 'river') { this.icRiverColumn(u, v, x, z, set); return; }
    if (zone === 'castle') { if (!this.icCastleColumn(u, v, x, z, set, c)) { const g = Math.floor(c.h); if (rand01(u, v, 97, this.seed) < 0.1) set(g + 1, B.tall_grass); } return; }
    if (zone === 'cathedral' && this.icCathedralColumn(u, v, x, z, set)) return;
    if (zone === 'palace') { this.icPalaceColumn(u, v, x, z, set); return; }
    if (zone === 'station') { this.icStationColumn(u, v, x, z, set); return; }
    if (zone === 'yard') { this.icYardColumn(u, v, x, z, set); return; }
    if (zone === 'park') { this.icParkColumn(u, v, x, z, set); return; }
    if (zone === 'market') { this.icMarketColumn(u, v, x, z, set); return; }
    const old = this.icOldTown(u, v);
    const lu = this.icLine(u, old), lv = this.icLine(v, old);
    if (lu.on || lv.on || zone === 'cathedral') {
      if (lu.on) this.icStreetColumn(u, v, x, z, set, lu.d, lu.h, v); else this.icStreetColumn(u, v, x, z, set, lv.d, lv.h, u);
      return;
    }
    const L = this.icBlockPlan(u, v);
    for (const b of L.b) if (this.icBuildingColumn(b, u, v, x, z, set, H)) return;
    // courtyards: packed earth, rubble, a few trees
    set(H, L.kind === 'green' ? B.grass : rand01(x, 98, z, this.seed) < 0.3 ? B.dirt : B.gravel);
    for (let y = H + 1; y < H + 6; y++) set(y, 0);
    if (L.kind !== 'green' && this.sD.n2(x / 5, z / 5) > 0.55) set(H + 1, B.rubble);
  },
  top_icCity(u, v) {
    const zone = this.icZone(u, v), H = IC_H;
    if (zone === 'cathedral') {
      const C = IC_CATH, du = u - C.u0, adv = Math.abs(v - C.v);
      if (du >= 0 && du <= 12 && adv >= 8 && adv <= 20) return { h: H + (v < C.v ? 76 : 60), layer: LAYER.stone_bricks };
      if (du > 0 && du < 80 && adv <= 16) return { h: H + 30, layer: LAYER.slate };
      return null;
    }
    if (zone === 'castle') { const r = Math.hypot(u - IC_CASTLE.u, v - IC_CASTLE.v); if (r < 41) return { h: IC_CASTLE.top + (r < 14 ? 31 : 12), layer: LAYER.stone_bricks }; return null; }
    if (zone === 'park') { const F = IC_FLAK; if (Math.max(Math.abs(u - F.u), Math.abs(v - F.v)) <= F.half + 4) return { h: F.top + 2, layer: LAYER.concrete }; return null; }
    if (zone === 'station') { const S = IC_STATION; if (u >= S.u0 && u <= S.u1 && v >= S.v0 && v <= S.v1) return { h: H + 24, layer: LAYER.glass }; return null; }
    if (zone === 'palace') { const P = IC_PALACE; if (u >= P.u0 && u <= P.u1 && v >= P.v0 && v <= P.v1) return { h: H + 17, layer: LAYER.slate }; return null; }
    if (zone) return null;
    const old = this.icOldTown(u, v);
    if (this.icLine(u, old).on || this.icLine(v, old).on) return null;
    const L = this.icBlockPlan(u, v);
    for (const b of L.b) if (u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1) return { h: H + b.floors * 4 + (b.dmg > 0.6 ? 0 : 4), layer: b.dmg > 0.6 ? LAYER.stone_bricks : b.roof === 'gable' ? LAYER.roof_tile : LAYER.slate, facade: 1 };
    return null;
  },
});
