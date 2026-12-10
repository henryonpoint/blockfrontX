// ---------------------------------------------------------------- BX: Iron Coast, 1944 (set pieces)
// Local frame: u runs from the inland fields (negative) over the bluffs (u ~ 150) down the beach to the sea (u > 270).
// The landing beach carries rows of steel hedgehogs and timber stakes; concrete bunkers and a zigzag trench hold
// the bluff top; hedgerow fields fill the plateau; a ruined old town with a church tower sits inland beside a
// field airstrip of pierced steel planking. All voxels: everything can be mined and blown apart.
const IC_TOWN = [-170, 140], IC_TOWN_R = 92;
const IC_STRIP = { u0: -273, u1: -248, v0: -410, v1: -52 };
function icBluffU(gen, v) { return 150 + gen.sD.n2(v / 70, 9.1) * 8; }
function icTrenchU(gen, v) { const z = ((v % 28) + 28) % 28; return icBluffU(gen, v) - 27 + (z < 14 ? z - 7 : 21 - z) * 0.6; }

Object.assign(WorldGen.prototype, {
  icPlan(a) {
    let P = this.structCache.get('icplan');
    if (P) return P;
    const r = mulberry32(ihash(7, 1944, 3, this.seed));
    // bunkers on the bluff top: casemates flank both draws, pillboxes in between
    const bunkers = [];
    for (const [v, kind] of [[-392, 'box'], [-318, 'box'], [-246, 'case'], [-176, 'case'], [-104, 'box'], [-30, 'box'], [28, 'case'], [94, 'case'], [168, 'box'], [244, 'box'], [318, 'case'], [394, 'box']]) {
      const vv = v + Math.round((r() - 0.5) * 10), bu = Math.round(icBluffU(this, vv)) - (kind === 'case' ? 11 : 8);
      const half = kind === 'case' ? 6 : 4, depth = kind === 'case' ? 9 : 7;
      const gy = Math.floor(this.col(...areaToWorld(a, bu, vv)).h);
      bunkers.push({ v: vv, u0: bu - depth, u1: bu, v0: vv - half, v1: vv + half, kind, gy });
    }
    // the town: blocks of narrow houses on a street grid around a square with the church
    const houses = [];
    const [tu, tv] = IC_TOWN;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const cu = tu + i * 26, cv = tv + j * 26;
      if (Math.hypot(cu - tu, cv - tv) > IC_TOWN_R - 10) continue;
      if (Math.abs(i) <= 1 && Math.abs(j) <= 0) continue; // the square and the church
      if (i === 0 && j === 1) continue;
      // a block 18 x 18 inside 4 m streets, cut into 2 to 4 houses along its long side
      const u0 = cu - 9, v0 = cv - 9, n = 2 + Math.floor(r() * 3), alongU = r() < 0.5;
      let at = alongU ? u0 : v0;
      for (let k = 0; k < n; k++) {
        const w = k === n - 1 ? (alongU ? u0 : v0) + 18 - at : Math.max(5, Math.floor(18 / n + (r() - 0.5) * 3));
        const deep = 7 + Math.floor(r() * 3);
        for (const side of [0, 1]) {
          const h = alongU
            ? { u0: at, u1: at + w - 1, v0: side ? v0 + 18 - deep : v0, v1: side ? v0 + 17 : v0 + deep - 1 }
            : { u0: side ? u0 + 18 - deep : u0, u1: side ? u0 + 17 : u0 + deep - 1, v0: at, v1: at + w - 1 };
          h.floors = 2 + (r() < 0.45 ? 1 : 0); h.mat = r() < 0.45 ? B.plaster : r() < 0.7 ? B.stone_bricks : B.brick;
          h.ridgeU = alongU ? false : true; h.dmg = r(); h.seed = (r() * 1e9) | 0; h.alongU = alongU;
          houses.push(h);
        }
        at += w;
      }
    }
    const church = { u0: tu - 16, u1: tu + 14, v0: tv + 16, v1: tv + 29, tower: { u0: tu - 23, u1: tu - 16, v0: tv + 19, v1: tv + 26 } };
    P = { bunkers, houses, church, H: SEA + 20 };
    this.structCache.set('icplan', P);
    return P;
  },
  // damage mask for ruins: true where a block has been blown away
  icRuined(x, y, z, base, amount) {
    if (amount <= 0) return false;
    const n = this.sK.n3(x / 6.5, y / 4.5, z / 6.5) * 0.7 + this.sK2.n3(x / 2.7, y / 2.4, z / 2.7) * 0.3;
    return n + (y - base) * 0.035 > 1.05 - amount;
  },
  icHouseColumn(h, u, v, x, z, set, H) {
    if (u < h.u0 || u > h.u1 || v < h.v0 || v > h.v1) return false;
    const eu = u === h.u0 || u === h.u1, ev = v === h.v0 || v === h.v1, edge = eu || ev;
    const wallTop = H + h.floors * 4;
    // gable roof along the long axis
    const across = h.ridgeU ? [h.v0, h.v1, v] : [h.u0, h.u1, u];
    const half = (across[1] - across[0]) / 2, dc = Math.abs(across[2] - (across[0] + across[1]) / 2);
    const roofY = wallTop + Math.floor(half - dc + 0.5);
    const dmg = h.dmg < 0.18 ? 0 : h.dmg < 0.5 ? 0.35 : h.dmg < 0.8 ? 0.6 : 0.85;
    const p = eu ? v : u, pm = ((p - (eu ? h.v0 : h.u0)) % 3 + 3) % 3;
    set(H, B.oak_planks);
    for (let y = H + 1; y <= roofY + 1; y++) {
      let id = 0;
      const f = Math.floor((y - H - 1) / 4), w = (y - H - 1) % 4;
      if (y <= wallTop) {
        if (edge) {
          const corner = eu && ev;
          const win = !corner && pm === 1 && (w === 1 || w === 2);
          const door = !corner && f === 0 && pm === 1 && w <= 2 && ((h.alongU && ev) || (!h.alongU && eu)) && ((p >> 1) & 1);
          id = door ? 0 : win ? (h.dmg < 0.3 && f > 0 ? B.glass : 0) : h.mat;
          if (corner && h.mat === B.plaster) id = B.stone_bricks;
        } else if (w === 0 && f > 0) id = B.oak_planks;
      } else {
        // gable ends in masonry, the rest is tiled roof with a ridge
        const gable = h.ridgeU ? eu : ev;
        if (y === roofY + 1) id = 0;
        else if (y === roofY) id = B.roof_tile;
        else if (gable) id = h.mat;
      }
      if (id && this.icRuined(x, y, z, H + 3, dmg)) id = 0;
      if (id || y > H) set(y, id);
    }
    if (h.seed % 5 === 0 && u === h.u0 + 1 && v === h.v0 + 1) for (let y = wallTop; y <= roofY + 2; y++) if (!this.icRuined(x, y, z, H + 3, dmg)) set(y, B.brick);
    return true;
  },
  icChurchColumn(C, u, v, x, z, set, H) {
    const T = C.tower;
    if (u >= T.u0 && u <= T.u1 && v >= T.v0 && v <= T.v1) {
      const e = u === T.u0 || u === T.u1 || v === T.v0 || v === T.v1;
      const top = H + 27, du = Math.min(u - T.u0, T.u1 - u), dv = Math.min(v - T.v0, T.v1 - v);
      set(H, B.stone_bricks);
      for (let y = H + 1; y <= top; y++) {
        let id = e ? B.stone_bricks : (y - H) % 9 === 0 ? B.oak_planks : 0;
        // belfry openings and a ladder up the inside
        if (e && y > top - 5 && y < top - 1 && (du === 3 || dv === 3)) id = 0;
        if (e && y >= H + 1 && y <= H + 3 && u === T.u0 && dv === 3) id = 0;
        if (!e && u === T.u0 + 1 && v === T.v0 + 1) id = B.ladder | (3 << 8);
        if (y === top) id = B.stone_slab;
        // a shell hole torn through the seaward face
        if (e && u === T.u1 && Math.hypot(v - (T.v0 + 4), y - (H + 15)) < 2.2) id = 0;
        set(y, id);
      }
      // the spire: a stepped slate pyramid
      const d = Math.max(Math.abs(u - (T.u0 + T.u1) / 2), Math.abs(v - (T.v0 + T.v1) / 2));
      for (let k = 0; k < 14; k++) { const rr = 4 - k * 0.28; if (d <= rr) set(top + 1 + k, B.slate); }
      if (d < 0.6) { set(top + 15, B.iron_block); set(top + 16, B.iron_block); }
      return true;
    }
    if (u < C.u0 || u > C.u1 || v < C.v0 || v > C.v1) return false;
    const eu = u === C.u0 || u === C.u1, ev = v === C.v0 || v === C.v1, wallTop = H + 11;
    const half = (C.v1 - C.v0) / 2, dc = Math.abs(v - (C.v0 + C.v1) / 2), roofY = wallTop + Math.floor(half - dc + 0.5);
    set(H, ((u + v) & 1) ? B.stone_bricks : B.cobble);
    for (let y = H + 1; y <= roofY; y++) {
      let id = 0;
      if (y <= wallTop) {
        if (eu || ev) {
          id = B.stone_bricks;
          const bay = ((u - C.u0) % 5 + 5) % 5;
          if (ev && bay === 2 && y > H + 3 && y < H + 9) id = B.glass;
          if (eu && u === C.u1 && Math.abs(v - (C.v0 + C.v1) / 2) <= 1 && y <= H + 4) id = 0;
        } else if ((u - C.u0) % 5 === 0 && (v === C.v0 + 3 || v === C.v1 - 3) && y < wallTop) id = B.stone_bricks;
      } else id = y === roofY ? B.slate : (eu ? B.stone_bricks : 0);
      // the nave roof has fallen in at its seaward end
      if (id && y > wallTop - 2 && this.icRuined(x, y, z, wallTop - 6, (u - C.u0) / (C.u1 - C.u0) * 0.9)) id = 0;
      set(y, id);
    }
    return true;
  },
  icColumn(a, u, v, x, z, set, get, c) {
    if (Math.abs(v) > 460 || u < -470 || u > 360) return;
    const P = this.icPlan(a);
    const bu = icBluffU(this, v);
    const gy = Math.floor(c.h);
    // landing craft stranded at the waterline, ramps down on the sand
    for (const lv of [-128, 34, 196]) {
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
    // the town
    const [tu0, tv0] = IC_TOWN;
    const td = Math.hypot(u - tu0, v - tv0);
    if (td < IC_TOWN_R + 6) {
      const H = P.H;
      if (this.icChurchColumn(P.church, u, v, x, z, set, H)) return;
      for (const h of P.houses) if (this.icHouseColumn(h, u, v, x, z, set, H)) return;
      if (td > IC_TOWN_R) return;
      // streets and square: cobbles, rubble heaps under the broken walls, a well on the square; gardens behind the houses
      const sq = Math.abs(u - tu0) < 15 && Math.abs(v - tv0) < 13;
      const su = Math.abs(((u - tu0 + 13) % 26 + 26) % 26 - 13), sv = Math.abs(((v - tv0 + 13) % 26 + 26) % 26 - 13);
      const street = sq || su > 9 || sv > 9;
      if (!street) { set(H, rand01(x, 57, z, this.seed) < 0.2 ? B.dirt : B.grass); if (rand01(x, 58, z, this.seed) < 0.15) set(H + 1, B.tall_grass); return; }
      if (td > IC_TOWN_R - 4 && !sq) { set(H, B.gravel); return; }
      set(H, sq ? (((u >> 1) + (v >> 1)) & 1 ? B.stone_bricks : B.cobble) : B.cobble);
      const rub = this.sD.n2(x / 7, z / 7) + this.sD.n2(x / 2.3, z / 2.3) * 0.4;
      if (rub > 0.45) { set(H + 1, B.rubble); if (rub > 0.75) set(H + 2, B.rubble); }
      const wd = Math.hypot(u - tu0 - 4, v - tv0 + 4);
      if (wd < 1.8) { set(H, B.water); set(H - 1, B.water); set(H + 1, wd > 0.9 ? B.cobble : 0); }
      return;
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
    if (u > -460 && u < bu - 44 && c.urban < 0.2) {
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
    if (L.u > -460 && L.u < 110 && Math.abs(L.v) < 460) {
      const iu0 = Math.floor((L.u + 400 - 30) / 54), iv0 = Math.floor((L.v + 600 - 30) / 42);
      for (let iu = iu0; iu <= iu0 + 2; iu++) for (let iv = iv0; iv <= iv0 + 2; iv++) {
        if (rand01(iu, iv, 53, this.seed) > 0.45) continue;
        const u = iu * 54 - 400, v = iv * 42 - 600 + Math.floor(rand01(iu, iv, 54, this.seed) * 30);
        if (Math.hypot(u - IC_TOWN[0], v - IC_TOWN[1]) < IC_TOWN_R + 20 || (u > IC_STRIP.u0 - 40 && u < IC_STRIP.u1 + 40 && v > IC_STRIP.v0 - 20 && v < IC_STRIP.v1 + 40)) continue;
        if (u > icBluffU(this, v) - 50) continue;
        const [x, z] = areaToWorld(a, u, v);
        this._growAt(blocks, x0, z0, x, Math.floor(this.col(x, z).h) + 1, z, rand01(iu, iv, 55, this.seed) < 0.3 ? 'bigoak' : 'oak', ihash(iu, iv, 56, this.seed));
      }
    }
  },
  top_ironcoast(a, u, v) {
    const P = this.icPlan(a), T = P.church.tower, C = P.church;
    if (u >= T.u0 && u <= T.u1 && v >= T.v0 && v <= T.v1) return { h: P.H + 38, layer: LAYER.stone_bricks };
    if (u >= C.u0 && u <= C.u1 && v >= C.v0 && v <= C.v1) return { h: P.H + 16, layer: LAYER.slate };
    if (Math.hypot(u - IC_TOWN[0], v - IC_TOWN[1]) < IC_TOWN_R - 8) {
      for (const h of P.houses) if (u >= h.u0 && u <= h.u1 && v >= h.v0 && v <= h.v1) return { h: P.H + h.floors * 4 + 3, layer: h.dmg < 0.5 ? LAYER.roof_tile : LAYER.stone_bricks };
    }
    return null;
  },
});
