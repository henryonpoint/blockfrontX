// ---------------------------------------------------------------- BX: set pieces stamped per chunk (pure functions of world position)
// Each area has a column function: given area-local (u, v) and world (x, z) it writes the voxels of that column
// through set(y, id). Because nothing depends on chunk boundaries, every chunk agrees with its neighbours.
// structTop(x, z) reports the tallest structure in a column so the distant rings can draw skylines.

const CITY_H = SEA + 4;
const CITY_CORE = [-100, -40];
// street grid: lines every 64 m; v = 0 is a boulevard
const cityHalf = (k, alongU) => (alongU && k === 0 ? 10 : 7);
function cityCanalV(u) { return 150 + Math.sin(u / 160) * 18; }
function ladderMeta(dx, dz) { return dx < 0 ? 1 : dx > 0 ? 3 : dz < 0 ? 0 : 2; }

Object.assign(WorldGen.prototype, {
  // ------------------------------------------------------------ dispatcher
  placeAreas(blocks, cx, cz, cols) {
    const x0 = cx * 16, z0 = cz * 16;
    for (const a of this.areaList) {
      const R = a.radius + 120;
      if (x0 + 16 < a.x - R || x0 > a.x + R || z0 + 16 < a.z - R || z0 > a.z + R) continue;
      const fn = this['stamp_' + a.id];
      if (fn) fn.call(this, a, blocks, x0, z0, cols);
    }
  },
  structTop(x, z) {
    for (const a of this.areaList) {
      const R = a.radius + 120;
      if (x < a.x - R || x > a.x + R || z < a.z - R || z > a.z + R) continue;
      const fn = this['top_' + a.id];
      if (!fn) continue;
      areaLocal(a, x, z, _AL);
      const t = fn.call(this, a, _AL.u, _AL.v);
      if (t) return t;
    }
    return null;
  },
  // run a column writer over a chunk
  _stampColumns(a, blocks, x0, z0, cols, colFn) {
    const L = { u: 0, v: 0 };
    let lx = 0, lz = 0;
    const set = (y, id) => { if (y > 0 && y < WORLD_H) blocks[bidx(lx, y, lz)] = id; };
    const get = (y) => (y > 0 && y < WORLD_H ? blocks[bidx(lx, y, lz)] : 0);
    for (lz = 0; lz < 16; lz++) for (lx = 0; lx < 16; lx++) {
      const x = x0 + lx, z = z0 + lz;
      areaLocal(a, x, z, L);
      colFn(L.u, L.v, x, z, set, get, cols[(lz + 4) * 24 + lx + 4]);
    }
  },
  _growAt(blocks, x0, z0, x, y, z, kind, seed) {
    if (x + 12 < x0 || x - 12 > x0 + 15 || z + 12 < z0 || z - 12 > z0 + 15) return;
    this.growTree(blocks, x0, z0, { x, y, z, kind, seed, c: this.col(x, z) });
  },

  // ------------------------------------------------------------ Harbor City: lots and buildings
  cityLot(a, i, j) {
    const key = 'c' + i + ',' + j;
    let L = this.structCache.get(key);
    if (L) return L;
    const r = mulberry32(ihash(i, j, 0x51, this.seed));
    const u0 = i * 64 + cityHalf(i, false) + 1, u1 = (i + 1) * 64 - cityHalf(i + 1, false) - 1;
    const v0 = j * 64 + cityHalf(j, true) + 1, v1 = (j + 1) * 64 - cityHalf(j + 1, true) - 1;
    L = { i, j, u0, u1, v0, v1, b: [], trees: [], kind: 'lot' };
    const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
    const inCity = u0 >= -436 && u1 <= 66 && v0 >= -436 && v1 <= 436;
    const park = uc > -320 && uc < -192 && vc > -128 && vc < 0;
    if (u1 < -440 || u0 > 66 || v1 < -440 || v0 > 440) L.kind = 'none';
    else if (!inCity) L.kind = 'yard';
    else if (park) L.kind = 'park';
    if (L.kind !== 'lot') {
      if (L.kind === 'yard') for (let k = 0; k < 7; k++) L.trees.push([u0 + 3 + Math.floor(r() * (u1 - u0 - 6)), v0 + 3 + Math.floor(r() * (v1 - v0 - 6)), r() < 0.5 ? 'oak' : 'birch']);
      this.structCache.set(key, L); return L;
    }
    // the canal takes a band out of the lot: build only on the dry side
    let bu0 = u0, bu1 = u1, bv0 = v0, bv1 = v1;
    const cv = cityCanalV(uc);
    if (cv + 24 > v0 && cv - 24 < v1) {
      if (cv - 24 - v0 > v1 - cv - 24) bv1 = Math.floor(cv - 24); else bv0 = Math.ceil(cv + 24);
      L.cut = [bv0, bv1];
      if (bv1 - bv0 < 14) { L.kind = 'promenade'; this.structCache.set(key, L); return L; }
    }
    const rr = Math.hypot(uc - CITY_CORE[0], vc - CITY_CORE[1]);
    const core = sstep(330, 90, rr);
    const W = bu1 - bu0, D = bv1 - bv0;
    const mk = (bu0, bu1, bv0, bv1, floors, style) => {
      if (bu1 - bu0 < 6 || bv1 - bv0 < 6) return null;
      const b = { u0: bu0, u1: bu1, v0: bv0, v1: bv1, floors, style, tiers: [], lobby: r() < 0.55, hollow: new Set(), roof: [] };
      const top = CITY_H + floors * 4;
      const minSide = Math.min(bu1 - bu0, bv1 - bv0);
      if (floors > 14 && r() < 0.7 && minSide > 22) {
        const f1 = Math.round(floors * (0.45 + r() * 0.2));
        b.tiers.push({ k: 0, top: CITY_H + f1 * 4 });
        if (floors > 26 && minSide > 30 && r() < 0.7) {
          const f2 = Math.round(f1 + (floors - f1) * (0.5 + r() * 0.2));
          b.tiers.push({ k: 3, top: CITY_H + f2 * 4 }, { k: 7, top });
        } else b.tiers.push({ k: 4, top });
      } else b.tiers.push({ k: 0, top });
      const nh = 1 + Math.floor(r() * (floors > 10 ? 3 : 1.6));
      for (let k = 0; k < nh; k++) b.hollow.add(1 + Math.floor(r() * Math.max(1, floors - 2)));
      const lt = b.tiers[b.tiers.length - 1], kk = lt.k;
      const tu0 = bu0 + kk, tu1 = bu1 - kk, tv0 = bv0 + kk, tv1 = bv1 - kk;
      const tw = tu1 - tu0, td = tv1 - tv0;
      if (floors >= 24 && tw >= 18 && td >= 18 && r() < 0.6) b.roof.push({ t: 'heli', u: Math.floor((tu0 + tu1) / 2), v: Math.floor((tv0 + tv1) / 2) });
      else if ((style === 'brick' || style === 'grid') && tw >= 10 && td >= 10 && r() < 0.75) b.roof.push({ t: 'tank', u: tu0 + 5, v: tv0 + 5, wood: r() < 0.5 });
      if (tw >= 14 && td >= 12 && r() < 0.7 && !b.roof.some((p) => p.t === 'heli')) b.roof.push({ t: 'box', u0: tu1 - 9, u1: tu1 - 3, v0: tv1 - 8, v1: tv1 - 3, h: 3 + Math.floor(r() * 2) });
      if (floors > 34 && r() < 0.7) b.roof.push({ t: 'spire', u: Math.floor((tu0 + tu1) / 2), v: Math.floor((tv0 + tv1) / 2), h: 10 + Math.floor(r() * 16) });
      b.top = lt.top;
      [b.sx, b.sz] = areaToWorld(a, Math.floor((bu0 + bu1) / 2), Math.floor((bv0 + bv1) / 2));
      L.b.push(b);
      return b;
    };
    const fl = (lo, hi) => Math.max(2, Math.round(lerp(lo, hi, Math.pow(r(), 1.3))));
    const styleFor = (floors) => floors > 22 ? (r() < 0.7 ? 'glass' : 'band') : floors > 9 ? (r() < 0.45 ? 'grid' : r() < 0.6 ? 'band' : 'glass') : (r() < 0.65 ? 'brick' : 'grid');
    const roll = r();
    const hiF = lerp(7, 34, core), loF = lerp(2, 14, core);
    if (core > 0.6 && roll < 0.7) {
      // a tower on a plaza
      const s = Math.min(W, D) - 4 - Math.floor(r() * 10), su = s - Math.floor(r() * 8);
      const ou = bu0 + Math.floor((W - su) / 2 + (r() - 0.5) * 4), ov = bv0 + Math.floor((D - s) / 2 + (r() - 0.5) * 4);
      const f = fl(lerp(14, 26, core), lerp(28, 41, core));
      mk(ou, ou + su, ov, ov + s, f, styleFor(f));
      if (r() < 0.45 && su < W - 18) { const f2 = fl(3, 8); mk(ou + su + 5, bu1 - 1, bv0 + 2, bv0 + Math.floor(D * 0.45), f2, 'grid'); }
    } else {
      const pick = r();
      if (pick < 0.22) {
        // perimeter block around a courtyard (four wings that meet at the corners)
        const f = fl(loF, Math.min(hiF, 12)), st = styleFor(f), wd = 9 + Math.floor(r() * 4);
        mk(bu0 + 1, bu1 - 1, bv0 + 1, bv0 + wd, f, st); mk(bu0 + 1, bu1 - 1, bv1 - wd, bv1 - 1, f, st);
        mk(bu0 + 1, bu0 + wd, bv0 + wd + 1, bv1 - wd - 1, f, st); mk(bu1 - wd, bu1 - 1, bv0 + wd + 1, bv1 - wd - 1, f, st);
        L.trees.push([Math.floor((bu0 + bu1) / 2), Math.floor((bv0 + bv1) / 2), 'oak']);
      } else if (pick < 0.44) {
        // a row of narrow buildings of different heights along one street
        const alongU = r() < 0.5, n = 3 + Math.floor(r() * 3), dep = 12 + Math.floor(r() * 10);
        let at = alongU ? bu0 + 1 : bv0 + 1; const end = alongU ? bu1 - 1 : bv1 - 1;
        for (let k = 0; k < n && at < end - 5; k++) {
          const wdt = k === n - 1 ? end - at : Math.max(6, Math.floor((end - at) / (n - k) + (r() - 0.5) * 6));
          const f = fl(loF, hiF * 0.8);
          if (alongU) mk(at, at + wdt - 1, bv0 + 1, bv0 + dep, f, styleFor(f)); else mk(bu0 + 1, bu0 + dep, at, at + wdt - 1, f, styleFor(f));
          at += wdt + (r() < 0.3 ? 2 : 0);
        }
        for (let k = 0; k < 4; k++) L.trees.push([bu0 + 6 + Math.floor(r() * (W - 12)), bv1 - 4 - Math.floor(r() * 6), 'birch']);
      } else if (pick < 0.56 && core < 0.5) {
        // parking with a corner shop
        L.parking = true;
        const f = fl(2, 4); mk(bu0 + 1, bu0 + 14, bv0 + 1, bv0 + 16, f, 'brick');
      } else if (pick < 0.64 && core < 0.7) {
        // a pocket park
        L.kind = 'pocket';
        for (let k = 0; k < 9; k++) L.trees.push([bu0 + 4 + Math.floor(r() * (W - 8)), bv0 + 4 + Math.floor(r() * (D - 8)), r() < 0.3 ? 'bigoak' : r() < 0.6 ? 'oak' : 'birch']);
      } else if (pick < 0.82) {
        // two slabs
        const alongU = r() < 0.5, gap = 4 + Math.floor(r() * 4);
        if (alongU) { const m = bu0 + Math.floor(W / 2 + (r() - 0.5) * 10); let f = fl(loF, hiF); mk(bu0 + 1, m - gap / 2, bv0 + 2, bv1 - 2 - Math.floor(r() * 10), f, styleFor(f)); f = fl(loF, hiF); mk(m + gap / 2, bu1 - 1, bv0 + 3 + Math.floor(r() * 8), bv1 - 3, f, styleFor(f)); }
        else { const m = bv0 + Math.floor(D / 2 + (r() - 0.5) * 10); let f = fl(loF, hiF); mk(bu0 + 2, bu1 - 2 - Math.floor(r() * 10), bv0 + 1, m - gap / 2, f, styleFor(f)); f = fl(loF, hiF); mk(bu0 + 3 + Math.floor(r() * 8), bu1 - 3, m + gap / 2, bv1 - 1, f, styleFor(f)); }
      } else {
        // four smaller buildings, one of them sometimes replaced by a garden
        const mu = bu0 + Math.floor(W / 2 + (r() - 0.5) * 8), mv = bv0 + Math.floor(D / 2 + (r() - 0.5) * 8);
        for (const [a0, a1, b0, b1] of [[bu0, mu - 2, bv0, mv - 2], [mu + 2, bu1, bv0, mv - 2], [bu0, mu - 2, mv + 2, bv1], [mu + 2, bu1, mv + 2, bv1]]) {
          if (r() < 0.15) { L.trees.push([Math.floor((a0 + a1) / 2), Math.floor((b0 + b1) / 2), r() < 0.5 ? 'oak' : 'birch']); continue; }
          const f = fl(2, lerp(5, 14, core));
          mk(a0 + Math.floor(r() * 3), a1 - Math.floor(r() * 3), b0 + Math.floor(r() * 3), b1 - Math.floor(r() * 3), f, styleFor(f));
        }
      }
    }
    // plaza trees in the leftover ground
    for (let k = 0; k < 6; k++) {
      const tu = bu0 + 2 + Math.floor(r() * (W - 4)), tv = bv0 + 2 + Math.floor(r() * (D - 4));
      if (!L.b.some((b) => tu > b.u0 - 4 && tu < b.u1 + 4 && tv > b.v0 - 4 && tv < b.v1 + 4)) L.trees.push([tu, tv, r() < 0.6 ? 'birch' : 'oak']);
    }
    this.structCache.set(key, L);
    return L;
  },
  // which tier of a building a column reaches: returns the top y (0 if the column is outside)
  cityBuildingTop(b, u, v) {
    const d = Math.min(u - b.u0, b.u1 - u, v - b.v0, b.v1 - v);
    if (d < 0) return 0;
    let top = 0;
    for (const t of b.tiers) { if (d < t.k) break; top = t.top; }
    return top;
  },
  cityBuildingColumn(b, u, v, x, z, set) {
    const d = Math.min(u - b.u0, b.u1 - u, v - b.v0, b.v1 - v);
    if (d < 0) return false;
    const onU = Math.min(u - b.u0, b.u1 - u), onV = Math.min(v - b.v0, b.v1 - v);
    set(CITY_H, B.concrete);
    let yStart = CITY_H + 1, lastTop = CITY_H, lastK = 0, lastTier = null;
    // the service core in world space: a ladder shaft hugging its west wall, with a door to the east
    const dx = x - b.sx, dz = z - b.sz, ring = Math.max(Math.abs(dx), Math.abs(dz));
    const LADDER = B.ladder | (ladderMeta(-1, 0) << 8);
    for (const t of b.tiers) {
      if (d < t.k) break;
      const edge = d === t.k;
      const corner = edge && onU === onV;
      const p = onU === t.k ? v : u;
      const pm9 = ((p % 9) + 9) % 9;
      for (let y = yStart; y <= t.top; y++) {
        const yy = y - CITY_H - 1, f = Math.floor(yy / 4), w = yy % 4;
        const lobby = f === 0 && b.lobby, hollow = b.hollow.has(f) && t.k === 0;
        let id;
        if (edge) {
          if (f === 0) {
            const door = lobby && pm9 >= 3 && pm9 <= 4 && w >= 1 && w <= 2;
            id = w === 0 ? B.concrete : door ? 0 : corner || pm9 === 0 ? B.concrete : lobby ? B.glass : B.glass_curtain;
            if (w === 3) id = b.style === 'brick' ? B.brick : B.concrete;
          } else id = this.cityFacade(b.style, p, w, corner, hollow);
        } else if (ring === 0) id = LADDER;
        else if (ring === 1) id = (lobby || hollow) && dx === 1 && dz === 0 && w >= 1 && w <= 2 ? 0 : B.concrete;
        else if (lobby || hollow) {
          // open floors: a slab underfoot, columns on a grid, lamps let into the ceiling slab
          const cu = ((u - b.u0) % 8 + 8) % 8, cv = ((v - b.v0) % 8 + 8) % 8;
          if (w === 0) id = f > 0 && ((u - b.u0) % 6 + 6) % 6 === 3 && ((v - b.v0) % 6 + 6) % 6 === 3 ? B.lamp : B.concrete;
          else id = cu === 0 && cv === 0 ? B.concrete : 0;
        } else id = B.concrete;
        set(y, id);
      }
      lastTop = t.top; lastK = t.k; lastTier = t; yStart = t.top + 1;
    }
    // roof: parapet on the rim of whatever tier this column ends on; kit on the top tier
    if (d === lastK) set(lastTop + 1, b.style === 'brick' ? B.stone_slab : B.concrete);
    if (ring === 0) { set(lastTop, LADDER); set(lastTop + 1, 0); }
    if (lastTier === b.tiers[b.tiers.length - 1] && d > lastK && ring > 1) this.cityRoofColumn(b, u, v, lastTop, set);
    return true;
  },
  cityFacade(style, p, w, corner, hollow) {
    const pm = ((p % 3) + 3) % 3;
    switch (style) {
      case 'glass': return corner ? B.concrete : hollow ? B.glass : B.glass_curtain;
      case 'band': return w === 0 || corner ? B.concrete : hollow ? B.glass : B.glass_curtain;
      case 'grid': return w === 0 || pm === 0 || corner ? B.concrete : hollow ? B.glass : B.lit_window;
      default: return w === 0 || w === 3 || pm === 0 || corner ? B.brick : hollow ? B.glass : B.lit_window;
    }
  },
  cityRoofColumn(b, u, v, top, set) {
    for (const p of b.roof) {
      if (p.t === 'heli') {
        const du = u - p.u, dv = v - p.v, dd = Math.hypot(du, dv);
        if (Math.abs(du) <= 8 && Math.abs(dv) <= 8) {
          set(top + 1, B.concrete);
          const ring = dd > 6.2 && dd < 7.4;
          const H = (Math.abs(du) <= 3 && (Math.abs(dv) === 2 || Math.abs(dv) === 3)) || (Math.abs(du) === 0 && Math.abs(dv) <= 2);
          if (ring || H) set(top + 1, B.paint);
          if ((Math.abs(du) === 8 || Math.abs(dv) === 8) && (du + dv) % 4 === 0) set(top + 2, B.lamp);
        }
      } else if (p.t === 'tank') {
        const du = u - p.u, dv = v - p.v, dd = Math.hypot(du + 0.5, dv + 0.5);
        if ((du === -2 || du === 1) && (dv === -2 || dv === 1)) for (let y = top + 1; y <= top + 4; y++) set(y, B.steel_beam);
        if (dd < 3.2) {
          const wall = dd > 2.2;
          for (let y = top + 5; y <= top + 9; y++) set(y, wall ? (p.wood ? B.pine_planks : B.iron_block) : (y === top + 5 ? (p.wood ? B.pine_planks : B.iron_block) : B.water));
          if (dd < 3.2) set(top + 10, p.wood ? B.wood_slab : B.iron_block);
          if (dd < 1.8) set(top + 11, p.wood ? B.wood_slab : B.iron_block);
          if (dd < 0.8) set(top + 12, B.steel_beam);
        }
      } else if (p.t === 'box') {
        if (u >= p.u0 && u <= p.u1 && v >= p.v0 && v <= p.v1) { for (let y = top + 1; y < top + p.h; y++) set(y, B.concrete); set(top + p.h, B.corrugated); }
      } else if (p.t === 'spire') {
        const du = Math.abs(u - p.u), dv = Math.abs(v - p.v);
        if (du <= 1 && dv <= 1) for (let y = top + 1; y <= top + 3; y++) set(y, B.concrete);
        if (du === 0 && dv === 0) { for (let y = top + 4; y <= Math.min(WORLD_H - 3, top + p.h); y++) set(y, B.steel_beam); set(Math.min(WORLD_H - 2, top + p.h + 1), B.lamp); }
      }
    }
  },
  // streets, lots, park, canal, port and quay
  harborColumn(a, u, v, x, z, set, get, c) {
    if (Math.abs(v) > 470 || u < -470 || u > 215) return;
    const H = CITY_H;
    // sea, quay wall and the crane booms that reach over the water
    if (u >= 176) {
      if (Math.abs(v) > 436) return;
      if (u <= 179) { for (let y = SEA - 9; y <= H; y++) set(y, B.concrete); if (u === 177 && ((v % 12) + 12) % 12 === 0) set(H + 1, B.iron_block); }
      else { for (let y = SEA - 8; y <= SEA; y++) if (get(y) === 0 || T_SOLID[get(y) & 255]) set(y, B.water); for (let y = SEA + 1; y < H + 4; y++) set(y, 0); }
      this.harborCrane(u, v, set);
      return;
    }
    if (c.urban < 0.5 && !(u > -440 && u < 176 && Math.abs(v) < 440)) return;
    const ki = Math.round(u / 64), du = u - ki * 64, kj = Math.round(v / 64), dv = v - kj * 64;
    const hu = cityHalf(ki, false), hv = cityHalf(kj, true);
    const onSV = Math.abs(du) <= hu && u < 70, onSU = Math.abs(dv) <= hv && u < 70;
    const canalD = v - cityCanalV(u);
    // the canal and its embankments, with bridges where streets cross
    if (Math.abs(canalD) < 18 && u > -440) {
      const bridge = onSV && Math.abs(canalD) < 18;
      if (Math.abs(canalD) < 14) {
        for (let y = SEA - 4; y <= SEA; y++) set(y, B.water);
        set(SEA - 5, B.gravel);
        for (let y = SEA + 1; y < H + 1; y++) set(y, 0);
      } else for (let y = SEA - 5; y <= H; y++) set(y, B.concrete);
      if (bridge) {
        set(H, Math.abs(du) >= hu - 1 ? B.concrete : this.streetTop(du, hu, true, a) ); set(H - 1, B.steel_beam);
        if (Math.abs(du) === hu) { set(H + 1, B.steel_beam); if (((canalD % 4) + 4) % 4 === 0) set(H + 2, B.steel_beam); }
      } else if (Math.abs(canalD) >= 14 && Math.abs(canalD) < 15) set(H + 1, B.steel_beam);
      if (u < 176) this.harborHighway(u, v, set);
      return;
    }
    // elevated highway above the street at v = -192
    this.harborHighway(u, v, set);
    if (u >= 70) { this.harborPort(u, v, x, z, set); return; }
    if (onSV || onSU) {
      // street surface: asphalt with lane paint, concrete sidewalks with lamp posts
      set(H, this.streetTop(onSV ? du : dv, onSV ? hu : hv, onSV, a, onSV && onSU, onSV ? dv : du));
      for (let y = H + 1; y < H + 8; y++) if (get(y) && !(onSU && kj === -3 && Math.abs(dv) <= 1)) set(y, 0);
      const side = onSV ? du : dv, along = onSV ? v : u, hw = onSV ? hu : hv;
      if (Math.abs(side) === hw && !(onSV && onSU) && ((along % 24) + 24) % 24 === 12 && !(onSU && kj === -3)) {
        for (let y = H + 1; y <= H + 5; y++) set(y, B.steel_beam);
        set(H + 6, B.lamp);
      }
      return;
    }
    const L = this.cityLot(a, Math.floor(u / 64), Math.floor(v / 64));
    if (L.kind === 'none') { if (c.urban > 0.5) set(H, B.grass); return; }
    if (L.kind === 'park') { this.harborPark(u, v, set); return; }
    if (L.kind === 'promenade' || (L.cut && (v < L.cut[0] || v > L.cut[1]))) { set(H, ((u + v) & 7) === 0 ? B.stone_bricks : B.concrete); if (((u % 12) + 12) % 12 === 6 && Math.abs(v - cityCanalV(u)) < 20 && Math.abs(v - cityCanalV(u)) > 17) { set(H + 1, B.steel_beam); set(H + 2, B.steel_beam); set(H + 3, B.lamp); } return; }
    if (L.kind === 'yard' || L.kind === 'pocket') { set(H, B.grass); if (rand01(u, 7, v, this.seed) < 0.05) set(H + 1, B.tall_grass); return; }
    let built = false;
    for (const b of L.b) if (this.cityBuildingColumn(b, u, v, x, z, set)) { built = true; break; }
    if (!built) {
      const nearB = L.b.some((b) => u >= b.u0 - 2 && u <= b.u1 + 2 && v >= b.v0 - 2 && v <= b.v1 + 2);
      if (L.parking && !nearB) { const pu = ((u - L.u0) % 6 + 6) % 6; set(H, pu === 0 && ((v - L.v0) % 14 + 14) % 14 > 3 ? B.paint : B.asphalt); }
      else set(H, nearB ? B.concrete : ((Math.floor(u / 3) + Math.floor(v / 3)) & 1 ? B.concrete : B.stone_bricks));
      for (const t of L.trees) if (Math.abs(u - t[0]) <= 1 && Math.abs(v - t[1]) <= 1) set(H, B.grass);
    }
  },
  streetTop(side, hw, alongV, a, junction, along) {
    if (Math.abs(side) >= hw - 1) return B.concrete;
    if (junction) return B.asphalt;
    // lane block orientation in world space: along v means along world z when the frame points along x
    const vIsZ = a.dirX !== 0;
    const laneAlong = alongV ? (vIsZ ? B.lane_z : B.lane_x) : (vIsZ ? B.lane_x : B.lane_z);
    const across = alongV ? (vIsZ ? B.lane_x : B.lane_z) : (vIsZ ? B.lane_z : B.lane_x);
    const k = ((along % 64) + 64) % 64, fromJ = Math.min(k, 64 - k);
    if (fromJ >= 11 && fromJ <= 13 && Math.abs(side) < hw - 1 && (side & 1) === 0) return B.paint;
    if (fromJ === 14) return across;
    if (side === 0 || side === -1) return laneAlong;
    if ((side === -4 || side === 3) && ((along >> 1) & 1) === 0 && fromJ > 14) return laneAlong;
    return B.asphalt;
  },
  harborHighway(u, v, set) {
    const dv = v + 192;
    if (dv < -6 || dv > 5 || u < -430 || u > 132) return;
    const H = CITY_H;
    const top = u < -370 ? H + Math.round((u + 430) / 60 * 10) : u > 72 ? H + Math.round(10 - (u - 72) / 60 * 10) : H + 10;
    if (top <= H) return;
    set(top, dv === -6 || dv === 5 ? B.concrete : dv === -1 || dv === 0 ? B.paint : (dv === -3 || dv === 2) && ((u >> 1) & 1) ? B.paint : B.asphalt);
    if (top > H + 1) set(top - 1, B.concrete);
    if (dv === -6 || dv === 5) set(top + 1, B.concrete);
    if ((dv === -1 || dv === 0) && ((u % 24) + 24) % 24 < 2) for (let y = H + 1; y < top - 1; y++) set(y, B.concrete);
    if ((dv === -6 || dv === 5) && ((u % 32) + 32) % 32 === 0) { set(top + 2, B.steel_beam); set(top + 3, B.steel_beam); set(top + 4, B.lamp); }
  },
  harborPark(u, v, set) {
    const H = CITY_H;
    const pu = u + 256, pv = v + 64;
    const pond = Math.hypot((pu + 18) / 1.4, pv - 16) < 13 + Math.sin(Math.atan2(pv - 16, pu + 18) * 3) * 2;
    const path = Math.abs(pu) <= 1 || Math.abs(pv) <= 1 || Math.abs(Math.hypot(pu, pv) - 34) < 1.3;
    if (pond) { set(H - 2, B.clay); set(H - 1, B.water); set(H, B.water); return; }
    set(H, path ? B.gravel : B.grass);
    if (!path && rand01(u, 5, v, this.seed) < 0.06) set(H + 1, rand01(u, 6, v, this.seed) < 0.3 ? B.flower_yellow : B.tall_grass);
    if (path && (pu === 0 || pv === 0) && ((pu + pv) % 16 + 16) % 16 === 8) { set(H + 1, B.steel_beam); set(H + 2, B.steel_beam); set(H + 3, B.lamp); }
  },
  harborParkTrees(a, blocks, x0, z0) {
    for (let k = 0; k < 46; k++) {
      const pu = -60 + Math.floor(rand01(k, 1, 3, this.seed) * 120), pv = -60 + Math.floor(rand01(k, 2, 3, this.seed) * 120);
      if (Math.abs(pu) <= 3 || Math.abs(pv) <= 3 || Math.abs(Math.hypot(pu, pv) - 34) < 3.5 || Math.hypot((pu + 18) / 1.4, pv - 16) < 17) continue;
      const [x, z] = areaToWorld(a, pu - 256, pv - 64);
      this._growAt(blocks, x0, z0, x, CITY_H, z, rand01(k, 3, 3, this.seed) < 0.15 ? 'bigoak' : rand01(k, 4, 3, this.seed) < 0.5 ? 'oak' : 'birch', ihash(k, 9, 3, this.seed));
    }
  },
  harborCrane(u, v, set) {
    if (v > -50 || v < -430) return;
    const H = CITY_H;
    for (const vc of [-400, -330, -260, -190, -110]) {
      const dv = v - vc;
      if (Math.abs(dv) > 7) continue;
      const leg = (u === 160 || u === 161 || u === 172 || u === 173) && (Math.abs(dv) === 6 || Math.abs(dv) === 5);
      if (leg) for (let y = H + 1; y <= H + 30; y++) set(y, B.steel_beam);
      if ((u >= 160 && u <= 173) && Math.abs(dv) >= 5 && (u === 160 || u === 173 || u === 166 || u === 167)) { set(H + 14, B.steel_beam); }
      if ((u === 160 || u === 173) && Math.abs(dv) <= 6) set(H + 15, B.steel_beam);
      if (u >= 146 && u <= 212 && Math.abs(dv) <= 2) { set(H + 31, B.steel_beam); if (Math.abs(dv) === 2) set(H + 32, ((u & 3) === 0) ? B.steel_beam : 0); }
      if (u >= 146 && u <= 156 && Math.abs(dv) <= 4) for (let y = H + 32; y <= H + 35; y++) set(y, Math.abs(dv) === 4 || u === 146 || u === 156 || y === H + 35 ? B.container_red : B.container_red);
      if (u >= 150 && u <= 154 && Math.abs(dv) <= 3) for (let y = H + 25; y <= H + 30; y++) set(y, y === H + 30 ? B.steel_beam : 0);
      if (u === 196 && Math.abs(dv) <= 1) { for (let y = H + 22; y <= H + 30; y++) if (dv === 0) set(y, B.iron_block); set(H + 21, B.steel_beam); }
    }
  },
  harborPort(u, v, x, z, set) {
    const H = CITY_H;
    set(H, ((Math.floor(u / 4) + Math.floor(v / 4)) & 1) ? B.concrete : B.asphalt);
    if (v >= -40) {
      // waterfront promenade
      set(H, ((u + v) & 7) === 0 ? B.stone_bricks : B.concrete);
      if (u === 170 && ((v % 16) + 16) % 16 === 0) { for (let y = H + 1; y <= H + 4; y++) set(y, B.steel_beam); set(H + 5, B.lamp); }
      if (u === 174) set(H + 1, B.steel_beam);
      return;
    }
    // yellow-lined yard lanes
    if (((u - 82) % 11 + 11) % 11 === 10) set(H, B.paint);
    // warehouses near the highway ramp
    if (v > -186 && v < -60) {
      const w0 = v < -124 ? -180 : -118, w1 = v < -124 ? -130 : -66;
      if (u >= 84 && u <= 152 && v >= w0 && v <= w1) {
        const edge = u === 84 || u === 152 || v === w0 || v === w1;
        const door = edge && (v === w0 || v === w1) && (((u - 84) % 17) + 17) % 17 >= 6 && (((u - 84) % 17) + 17) % 17 <= 10;
        for (let y = H + 1; y <= H + 8; y++) set(y, edge ? (door && y <= H + 5 ? 0 : B.corrugated) : 0);
        set(H + 9, B.corrugated);
        if (!edge && ((u - 84) % 8 === 0) && ((v - w0) % 10 === 0)) set(H + 8, B.lamp);
        set(H, B.concrete);
      }
      return;
    }
    // container stacks: 9 m boxes in rows, one to four high
    const su = Math.floor((u - 82) / 11), fu = u - 82 - su * 11;
    const sv = Math.floor((v + 436) / 4), fv = v + 436 - sv * 4;
    if (su < 0 || su > 5 || fu > 8 || fv > 2 || sv % 9 === 8 || v > -200) return;
    const hgt = Math.floor(rand01(su, sv, 31, this.seed) * 5.2) - 1;
    for (let t = 0; t < hgt; t++) {
      const k = rand01(su, sv * 7 + t, 32, this.seed);
      const id = k < 0.38 ? B.container_red : k < 0.72 ? B.container_blue : B.container_green;
      for (let y = H + 1 + t * 3; y <= H + 3 + t * 3; y++) set(y, id);
    }
  },
  stamp_harbor(a, blocks, x0, z0, cols) {
    this._stampColumns(a, blocks, x0, z0, cols, (u, v, x, z, set, get, c) => this.harborColumn(a, u, v, x, z, set, get, c));
    // trees in plazas and the park
    const L = { u: 0, v: 0 };
    areaLocal(a, x0 + 8, z0 + 8, L);
    if (Math.abs(L.v) > 480 || L.u < -480 || L.u > 120) return;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const Lt = this.cityLot(a, Math.floor(L.u / 64) + di, Math.floor(L.v / 64) + dj);
      if (Lt.kind !== 'lot' && Lt.kind !== 'yard' && Lt.kind !== 'pocket') continue;
      for (const t of Lt.trees) { const [x, z] = areaToWorld(a, t[0], t[1]); this._growAt(blocks, x0, z0, x, CITY_H, z, t[2], ihash(t[0], t[1], 11, this.seed)); }
    }
    if (L.u > -340 && L.u < -170 && L.v > -150 && L.v < 30) this.harborParkTrees(a, blocks, x0, z0);
  },
  top_harbor(a, u, v) {
    if (u >= 70 || u < -440 || Math.abs(v) > 440) {
      if (u >= 82 && u < 150 && v < -200 && v > -436) return { h: CITY_H + 6, layer: LAYER.container_red };
      return null;
    }
    const L = this.cityLot(a, Math.floor(u / 64), Math.floor(v / 64));
    if (L.kind !== 'lot') return null;
    for (const b of L.b) {
      const t = this.cityBuildingTop(b, u, v);
      if (t) return { h: t + 1, layer: b.style === 'brick' ? LAYER.brick : b.style === 'grid' ? LAYER.concrete : LAYER.glass_curtain, facade: 1 };
    }
    return null;
  },
});
