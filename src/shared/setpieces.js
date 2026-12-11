// ---------------------------------------------------------------- BX: set pieces stamped per chunk (pure functions of world position)
// Each area has a column function: given area-local (u, v) and world (x, z) it writes the voxels of that column
// through set(y, id). Because nothing depends on chunk boundaries, every chunk agrees with its neighbours.
// structTop(x, z) reports the tallest structure in a column so the distant rings can draw skylines.

// Harbor City plan (area-local metres): avenues along v at u = A0 - k * AP, streets along u at v = j * SP
const HC = { H: SEA + 4, U0: -650, A0: 180, AP: 84, AH: 10, SP: 56, SH: 7, COAST: 222, V1: 680, RIV: 420, RW: 55 };
const CITY_H = HC.H;
const HC_PARK = { u0: -481, u1: -335, v0: -160, v1: 272 };
const HC_GIANT = { u0: -230, u1: -166, v0: -329, v1: -231 };
const HC_STATUE = [470, -60];
const HC_STADIUM = { u: -250, v: 575, ru: 62, rv: 46 };
const HC_EL = { k: 3, station: 168 };
const HC_BRIDGES = [96, -408];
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

  // ------------------------------------------------------------ Harbor City: a Manhattan of avenues, towers, a great park
  // Local frame: u runs from the inland edge (u ~ -650) to the bay (coast at u = 222); v runs along the island.
  // Avenues run along v every 84 m (20 m wide), streets along u every 56 m (14 m wide): blocks of 62 by 40 m.
  // Two rivers cross the city along u at v = -420 and +420 under suspension bridges; the boroughs beyond them are
  // low brick, a stadium and the container port. Every building is solid behind its facades except lobbies and a
  // few open floors joined by a ladder shaft to the roof, so the mesher sees only outside faces.
  hcAve(u) { const k = Math.round((HC.A0 - u) / HC.AP); return { k, d: u - (HC.A0 - k * HC.AP) }; },
  hcStr(v) { const j = Math.round(v / HC.SP); return { j, d: v - j * HC.SP }; },
  hcRiver(v) { const r = Math.abs(Math.abs(v) - HC.RIV); return r; },
  // density of tall buildings: Midtown around the giant, Downtown by the ferry piers, a lower ridge between
  hcCore(u, v) {
    const mid = sstep(300, 40, Math.hypot((u + 200) * 1.1, (v + 250) * 0.8)), down = sstep(250, 30, Math.hypot(u - 120, (v - 60) * 0.85));
    const upt = sstep(220, 60, Math.hypot(u + 520, v - 150)) * 0.45;
    return Math.max(mid, down, upt, 0.12);
  },
  cityLot(a, i, j) {
    const key = 'h' + i + ',' + j;
    let L = this.structCache.get(key);
    if (L) return L;
    const r = mulberry32(ihash(i, j, 0x51, this.seed));
    // lot i sits between avenues i (east) and i + 1 (west); lot j between streets j and j + 1
    const u1 = HC.A0 - i * HC.AP - HC.AH - 1, u0 = HC.A0 - (i + 1) * HC.AP + HC.AH + 1;
    const v0 = j * HC.SP + HC.SH + 1, v1 = (j + 1) * HC.SP - HC.SH - 1;
    L = { i, j, u0, u1, v0, v1, b: [], trees: [], kind: 'lot' };
    const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
    const P = HC_PARK, G = HC_GIANT, S = HC_STADIUM;
    if (u1 < HC.U0 || u0 > HC.A0 || Math.abs(vc) > HC.V1) L.kind = 'none';
    else if (this.hcRiver(v0) < HC.RW + 2 || this.hcRiver(v1) < HC.RW + 2 || (Math.abs(vc) > HC.RIV - HC.RW && Math.abs(vc) < HC.RIV + HC.RW)) L.kind = 'river';
    else if (uc > P.u0 && uc < P.u1 && vc > P.v0 && vc < P.v1) L.kind = 'park';
    else if (uc > G.u0 - 2 && uc < G.u1 + 2 && vc > G.v0 - 2 && vc < G.v1 + 2) L.kind = 'giant';
    else if (Math.abs(uc - S.u) < S.ru + 30 && Math.abs(vc - S.v) < S.rv + 26) L.kind = 'stadium';
    else if (vc < -HC.RIV - HC.RW && uc > 30) L.kind = 'port';
    if (L.kind !== 'lot') { this.structCache.set(key, L); return L; }
    const borough = Math.abs(vc) > HC.RIV;
    const core = borough ? 0.05 : this.hcCore(uc, vc);
    const W = u1 - u0, D = v1 - v0;
    const mk = (bu0, bu1, bv0, bv1, floors, style, opts = {}) => {
      if (bu1 - bu0 < 6 || bv1 - bv0 < 6) return null;
      floors = Math.min(floors, Math.floor((WORLD_H - 34 - HC.H) / 4));
      const b = { u0: bu0, u1: bu1, v0: bv0, v1: bv1, floors, style, tiers: [], lobby: r() < 0.6, hollow: new Set(), roof: [] };
      const top = HC.H + floors * 4, minSide = Math.min(bu1 - bu0, bv1 - bv0);
      // setbacks: the taller and wider the tower, the more tiers it steps back through
      if (floors > 12 && minSide > 18 && r() < 0.85) {
        const nt = floors > 30 && minSide > 30 ? 3 : floors > 20 && minSide > 24 ? 2 : 1;
        const step = Math.max(3, Math.floor(minSide / (2 * nt + 3)));
        let f = 0;
        for (let k = 0; k <= nt; k++) {
          const fk = k === nt ? floors : Math.round(floors * (0.28 + 0.62 * (k + 1) / (nt + 1) * (0.85 + r() * 0.2)));
          if (fk <= f) continue;
          f = fk;
          b.tiers.push({ k: k * step, top: HC.H + fk * 4 });
        }
      } else b.tiers.push({ k: 0, top });
      if (floors > 3 && r() < 0.7) b.hollow.add(1 + Math.floor(r() * Math.max(1, Math.min(floors - 2, 8))));
      const lt = b.tiers[b.tiers.length - 1], kk = lt.k;
      const tu0 = bu0 + kk, tu1 = bu1 - kk, tv0 = bv0 + kk, tv1 = bv1 - kk, tw = tu1 - tu0, td = tv1 - tv0;
      const cu = Math.floor((tu0 + tu1) / 2), cv = Math.floor((tv0 + tv1) / 2);
      // crowns
      const crown = opts.crown || (style === 'deco' ? (r() < 0.6 ? 'stepped' : 'spire') : style === 'glass' ? (r() < 0.3 ? 'slant' : r() < 0.55 ? 'heli' : r() < 0.75 ? 'mast' : 'flat') : style === 'brick' ? 'tank' : r() < 0.4 ? 'tank' : 'flat');
      if (crown === 'stepped' && tw >= 10 && td >= 10) b.roof.push({ t: 'stepped', u: cu, v: cv, hw: Math.floor(Math.min(tw, td) / 2) - 1, gold: r() < 0.35 });
      if ((crown === 'spire' || (crown === 'stepped' && floors > 30)) && floors > 18) b.roof.push({ t: 'spire', u: cu, v: cv, h: 12 + Math.floor(r() * 18) });
      if (crown === 'slant' && tw >= 12) b.roof.push({ t: 'slant', u0: tu0, u1: tu1, v0: tv0, v1: tv1, alongU: r() < 0.5 });
      if (crown === 'heli' && tw >= 18 && td >= 18) b.roof.push({ t: 'heli', u: cu, v: cv });
      if (crown === 'mast') b.roof.push({ t: 'spire', u: cu, v: cv, h: 8 + Math.floor(r() * 10) });
      if ((crown === 'tank' || crown === 'flat') && tw >= 10 && td >= 10 && r() < (crown === 'tank' ? 0.4 : 0.15)) b.roof.push({ t: 'tank', u: tu0 + 4, v: tv0 + 4, wood: r() < 0.6 });
      if (crown !== 'slant' && crown !== 'stepped' && tw >= 14 && td >= 12 && r() < 0.6 && !b.roof.some((p) => p.t === 'heli')) b.roof.push({ t: 'box', u0: tu1 - 8, u1: tu1 - 3, v0: tv1 - 7, v1: tv1 - 3, h: 3 + Math.floor(r() * 2) });
      b.top = lt.top + (b.roof.some((p) => p.t === 'stepped') ? Math.min(12, Math.floor(Math.min(tw, td) / 2)) : 0);
      [b.sx, b.sz] = areaToWorld(a, Math.floor((bu0 + bu1) / 2), Math.floor((bv0 + bv1) / 2));
      L.b.push(b);
      return b;
    };
    const fl = (lo, hi) => Math.max(2, Math.round(lerp(lo, hi, Math.pow(r(), 1.2))));
    const styleFor = (floors) => floors > 24 ? (r() < 0.45 ? 'glass' : r() < 0.7 ? 'deco' : 'band') : floors > 10 ? (r() < 0.35 ? 'grid' : r() < 0.6 ? 'deco' : r() < 0.8 ? 'band' : 'glass') : (r() < 0.7 ? 'brick' : 'grid');
    const roll = r();
    const hiF = lerp(8, 42, core), loF = lerp(3, 16, core);
    if (borough) {
      // boroughs: rows of brick walk-ups and a few warehouses around small yards
      if (roll < 0.2) { L.kind = 'pocket'; for (let k = 0; k < 8; k++) L.trees.push([u0 + 4 + Math.floor(r() * (W - 8)), v0 + 4 + Math.floor(r() * (D - 8)), r() < 0.5 ? 'oak' : 'birch']); }
      else if (roll < 0.35) mk(u0 + 2, u1 - 2, v0 + 2, v1 - 2, 3 + Math.floor(r() * 2), 'warehouse');
      else {
        const n = 4 + Math.floor(r() * 3); let at = u0 + 1;
        for (let k = 0; k < n && at < u1 - 6; k++) { const w = k === n - 1 ? u1 - 1 - at : Math.max(7, Math.floor((u1 - at) / (n - k))); mk(at, at + w - 1, v0 + 1, v0 + 14, fl(3, 7), 'brick', { crown: 'tank' }); mk(at, at + w - 1, v1 - 14, v1 - 1, fl(3, 7), 'brick', { crown: 'tank' }); at += w; }
      }
    } else if (core > 0.55 && roll < 0.72) {
      // a tower on a plaza, sometimes with a low annex
      const s = Math.min(W, D) - 2 - Math.floor(r() * 8), su = Math.min(W - 4, s + Math.floor(r() * 16));
      const ou = u0 + Math.floor((W - su) / 2 + (r() - 0.5) * 6), ov = v0 + Math.floor((D - s) / 2);
      const f = fl(lerp(18, 28, core), lerp(28, 44, core));
      mk(ou, ou + su, ov, ov + s, f, styleFor(f));
      L.plaza = true;
      if (r() < 0.45 && su < W - 16) { const f2 = fl(4, 9); mk(ou + su + 4, u1 - 1, v0 + 1, v1 - 1, f2, 'grid'); }
    } else if (roll < 0.86 || core > 0.45) {
      // the classic block: a wall of buildings of different heights along both streets
      for (const side of [0, 1]) {
        const n = 3 + Math.floor(r() * 3), dep = Math.min(Math.floor(D / 2) - 1, 14 + Math.floor(r() * 6));
        let at = u0 + 1;
        for (let k = 0; k < n && at < u1 - 6; k++) {
          const w = k === n - 1 ? u1 - 1 - at : Math.max(8, Math.floor((u1 - at) / (n - k) + (r() - 0.5) * 8));
          const f = fl(loF, hiF * (r() < 0.25 ? 1 : 0.7));
          if (side) mk(at, at + w - 1, v1 - dep, v1 - 1, f, styleFor(f)); else mk(at, at + w - 1, v0 + 1, v0 + dep, f, styleFor(f));
          at += w + (r() < 0.2 ? 2 : 0);
        }
      }
    } else if (roll < 0.94) {
      // a plaza with a fountain and trees
      L.kind = 'plaza';
      for (let k = 0; k < 8; k++) L.trees.push([u0 + 4 + Math.floor(r() * (W - 8)), r() < 0.5 ? v0 + 3 : v1 - 3, r() < 0.6 ? 'birch' : 'oak']);
    } else {
      L.kind = 'pocket';
      for (let k = 0; k < 10; k++) L.trees.push([u0 + 4 + Math.floor(r() * (W - 8)), v0 + 4 + Math.floor(r() * (D - 8)), r() < 0.3 ? 'bigoak' : r() < 0.6 ? 'oak' : 'birch']);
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
    const H = HC.H;
    const onU = Math.min(u - b.u0, b.u1 - u), onV = Math.min(v - b.v0, b.v1 - v);
    set(H, B.concrete);
    let yStart = H + 1, lastTop = H, lastK = 0, lastTier = null;
    const dx = x - b.sx, dz = z - b.sz, ring = Math.max(Math.abs(dx), Math.abs(dz));
    const LADDER = B.ladder | (ladderMeta(-1, 0) << 8);
    const tall = b.floors > 6;
    for (const t of b.tiers) {
      if (d < t.k) break;
      const edge = d === t.k;
      const corner = edge && onU === onV;
      const p = onU === t.k ? v : u;
      const pm9 = ((p % 9) + 9) % 9;
      for (let y = yStart; y <= t.top; y++) {
        const yy = y - H - 1, f = Math.floor(yy / 4), w = yy % 4;
        const lobby = f === 0 && b.lobby, hollow = b.hollow.has(f) && t.k === 0;
        let id;
        if (edge) {
          if (f === 0 && b.style !== 'warehouse') {
            const door = lobby && pm9 >= 3 && pm9 <= 4 && w >= 1 && w <= 2;
            id = w === 0 ? B.concrete : door ? 0 : corner || pm9 === 0 ? (b.style === 'deco' ? B.stone_bricks : B.concrete) : lobby ? B.glass : B.glass_curtain;
            if (w === 3) id = b.style === 'brick' ? B.brick : b.style === 'deco' ? B.stone_bricks : B.concrete;
          } else id = this.cityFacade(b.style, p, w, corner, hollow, y === t.top);
        } else if (tall && ring === 0) id = LADDER;
        else if (tall && ring === 1) id = (lobby || hollow) && dx === 1 && dz === 0 && w >= 1 && w <= 2 ? 0 : B.concrete;
        else if (lobby || hollow || b.style === 'warehouse') {
          const cu = ((u - b.u0) % 12 + 12) % 12, cv = ((v - b.v0) % 12 + 12) % 12;
          if (w === 0) id = f > 0 && ((u - b.u0) % 8 + 8) % 8 === 4 && ((v - b.v0) % 8 + 8) % 8 === 4 ? B.lamp : B.concrete;
          else id = cu === 0 && cv === 0 ? B.concrete : 0;
          if (b.style === 'warehouse' && y === t.top) id = B.corrugated;
        } else id = B.concrete;
        set(y, id);
      }
      lastTop = t.top; lastK = t.k; lastTier = t; yStart = t.top + 1;
    }
    if (d === lastK) set(lastTop + 1, b.style === 'brick' ? B.stone_slab : b.style === 'deco' ? B.stone_bricks : B.concrete);
    if (tall && ring === 0) { set(lastTop, LADDER); set(lastTop + 1, 0); }
    if (lastTier === b.tiers[b.tiers.length - 1] && d > lastK && ring > 1) this.cityRoofColumn(b, u, v, lastTop, set);
    return true;
  },
  cityFacade(style, p, w, corner, hollow, top) {
    const pm = ((p % 4) + 4) % 4;
    switch (style) {
      case 'glass': return corner ? B.steel_beam : hollow ? B.glass : B.glass_curtain;
      case 'band': return w === 0 || corner ? B.concrete : hollow ? B.glass : B.glass_curtain;
      case 'grid': return w === 0 || pm === 0 || corner ? B.concrete : hollow ? B.glass : B.lit_window;
      // art deco: unbroken limestone piers between tall ribbons of windows (vertical runs also mesh into few quads)
      case 'deco': return pm === 0 || corner || top ? B.plaster : hollow ? B.glass : B.lit_window;
      case 'warehouse': return w === 3 ? B.brick : pm === 0 || corner ? B.brick : w === 2 ? B.glass : B.brick;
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
          const Hm = (Math.abs(du) <= 3 && (Math.abs(dv) === 2 || Math.abs(dv) === 3)) || (Math.abs(du) === 0 && Math.abs(dv) <= 2);
          if (ring || Hm) set(top + 1, B.paint);
          if ((Math.abs(du) === 8 || Math.abs(dv) === 8) && (du + dv) % 4 === 0) set(top + 2, B.lamp);
        }
      } else if (p.t === 'tank') {
        const du = u - p.u, dv = v - p.v, dd = Math.hypot(du + 0.5, dv + 0.5);
        if ((du === -2 || du === 1) && (dv === -2 || dv === 1)) for (let y = top + 1; y <= top + 4; y++) set(y, B.steel_beam);
        if (dd < 3.2) {
          const wall = dd > 2.2;
          for (let y = top + 5; y <= top + 9; y++) set(y, wall || y === top + 5 ? (p.wood ? B.pine_planks : B.iron_block) : B.concrete);
          set(top + 10, p.wood ? B.wood_slab : B.iron_block);
          if (dd < 1.8) set(top + 11, p.wood ? B.wood_slab : B.iron_block);
          if (dd < 0.8) set(top + 12, B.steel_beam);
        }
      } else if (p.t === 'box') {
        if (u >= p.u0 && u <= p.u1 && v >= p.v0 && v <= p.v1) { for (let y = top + 1; y < top + p.h; y++) set(y, B.concrete); set(top + p.h, B.corrugated); }
      } else if (p.t === 'spire') {
        const du = Math.abs(u - p.u), dv = Math.abs(v - p.v);
        const base = b.roof.some((q) => q.t === 'stepped') ? b.top : top;
        if (du <= 1 && dv <= 1) for (let y = top + 1; y <= base + 3; y++) set(y, B.steel_beam);
        if (du === 0 && dv === 0) { for (let y = base + 4; y <= Math.min(WORLD_H - 3, base + p.h); y++) set(y, B.steel_beam); set(Math.min(WORLD_H - 2, base + p.h + 1), B.lamp); }
      } else if (p.t === 'stepped') {
        // an art deco crown: stacked, shrinking stages, the uppermost faced in gold on some towers
        const dd = Math.max(Math.abs(u - p.u), Math.abs(v - p.v));
        for (let s = 0; s * 2 <= p.hw; s++) {
          if (dd > p.hw - s * 2) break;
          const edge = dd === p.hw - s * 2 || dd === p.hw - s * 2 - 1;
          for (let y = top + 1 + s * 3; y <= top + 3 + s * 3; y++) set(y, edge ? (p.gold && s * 2 >= p.hw - 3 ? B.gold_leaf : (y - top) % 3 === 2 ? B.lit_window : B.plaster) : B.concrete);
        }
      } else if (p.t === 'slant') {
        // a sloping glass crown that rises toward one face
        if (u >= p.u0 && u <= p.u1 && v >= p.v0 && v <= p.v1) {
          const t = p.alongU ? (u - p.u0) / Math.max(1, p.u1 - p.u0) : (v - p.v0) / Math.max(1, p.v1 - p.v0);
          const hh = Math.round(t * Math.min(16, (p.alongU ? p.u1 - p.u0 : p.v1 - p.v0) * 0.6));
          for (let y = top + 1; y <= top + hh; y++) set(y, y === top + hh ? B.glass_curtain : B.concrete);
        }
      }
    }
  },
  // the giant: an original art deco skyscraper in five setbacks, a lantern crown and a mooring mast
  hcGiantColumn(u, v, x, z, set) {
    const G = HC_GIANT, H = HC.H;
    if (u < G.u0 || u > G.u1 || v < G.v0 || v > G.v1) return false;
    const cu = (G.u0 + G.u1) / 2, cv = (G.v0 + G.v1) / 2;
    const du = Math.abs(u - cu), dv = Math.abs(v - cv);
    // tiers as half sizes around the centre: [halfU, halfV, top]
    const T = [[32, 49, H + 22], [26, 36, H + 64], [20, 24, H + 112], [15, 15, H + 150], [11, 11, H + 158], [7, 7, H + 164]];
    set(H, B.stone_bricks);
    let y0 = H + 1, lastTop = H;
    for (let k = 0; k < T.length; k++) {
      const [hu, hv, top] = T[k];
      if (du > hu || dv > hv) break;
      const eu = du === hu || du === hu - 0, ev = dv === hv;
      const edge = du === hu || dv === hv;
      const p = du === hu ? v : u, pm = ((p % 3) + 3) % 3;
      for (let y = y0; y <= top; y++) {
        const yy = y - H - 1, f = Math.floor(yy / 4), w = yy % 4;
        let id = B.concrete;
        if (edge) {
          if (k === 0 && f === 0) id = w === 0 ? B.stone_bricks : (pm !== 0 && w <= 2 && Math.abs(v - cv) < 6 && du === hu) ? 0 : pm === 0 ? B.stone_bricks : B.glass;
          else if (k >= 4) id = (y - H) % 3 === 0 ? B.plaster : B.lit_window;
          else id = pm === 0 || (eu && ev) ? B.plaster : w === 0 ? B.stone_bricks : B.lit_window;
          if (y === top) id = B.plaster;
        } else if (k === 0 && f === 0) id = ((u - G.u0) % 7 === 0 && (v - G.v0) % 7 === 0) ? B.stone_bricks : (w === 3 ? B.stone_bricks : 0);
        else if (du <= 1 && dv <= 1) id = du === 0 && dv === 0 ? B.ladder | (ladderMeta(-1, 0) << 8) : (k === 0 && f === 0 && w >= 1 && w <= 2 && du === 1 && dv === 0 ? 0 : B.concrete);
        set(y, id);
      }
      // parapet with lamps at each setback
      if (edge && k < T.length - 1) { set(top + 1, B.plaster); if ((Math.abs(p) & 7) === 0) set(top + 2, B.lamp); }
      y0 = top + 1; lastTop = top;
    }
    if (du === 0 && dv === 0) for (let y = H + 1; y <= lastTop; y++) set(y, B.ladder | (ladderMeta(-1, 0) << 8));
    // the mast: a lit, tapering steel needle
    if (du <= 2 && dv <= 2 && du + dv <= 3) {
      const top = du === 0 && dv === 0 ? WORLD_H - 3 : du + dv <= 1 ? H + 176 : H + 168;
      for (let y = H + 165; y <= top; y++) set(y, (y & 7) === 0 && du + dv > 0 ? B.lamp : B.steel_beam);
      if (du === 0 && dv === 0) set(WORLD_H - 2, B.lamp);
    }
    return true;
  },
  // streets: asphalt with lane paint, sidewalks with lamps; the avenue median on el rail avenues
  streetTop(side, hw, alongV, a, junction, along) {
    if (Math.abs(side) >= hw - 1) return B.concrete;
    if (junction) return B.asphalt;
    const vIsZ = a.dirX !== 0;
    const laneAlong = alongV ? (vIsZ ? B.lane_z : B.lane_x) : (vIsZ ? B.lane_x : B.lane_z);
    const across = alongV ? (vIsZ ? B.lane_x : B.lane_z) : (vIsZ ? B.lane_z : B.lane_x);
    const P = alongV ? HC.SP : HC.AP, k = ((along % P) + P) % P, fromJ = Math.min(k, P - k);
    const jw = alongV ? HC.SH : HC.AH;
    if (fromJ >= jw + 1 && fromJ <= jw + 3 && Math.abs(side) < hw - 1 && (side & 1) === 0) return B.paint;
    if (fromJ === jw + 4) return across;
    if (side === 0 || side === -1) return laneAlong;
    if ((side === -4 || side === 3) && ((along >> 1) & 1) === 0 && fromJ > jw + 4) return laneAlong;
    return B.asphalt;
  },
  harborColumn(a, u, v, x, z, set, get, c) {
    if (Math.abs(v) > HC.V1 + 20 || u < HC.U0 - 20 || u > 560) return;
    const H = HC.H;
    // the statue's island and the bay
    const sd = Math.hypot(u - HC_STATUE[0], v - HC_STATUE[1]);
    if (sd < 52) { this.hcStatueColumn(u, v, x, z, set, sd); return; }
    if (u > HC.COAST) { this.hcBayColumn(a, u, v, x, z, set, get); return; }
    if (c.urban < 0.4 && u < HC.U0 + 4) return;
    const riv = this.hcRiver(v);
    // suspension bridges and the el rail viaduct cross the rivers
    if (riv < HC.RW + 46 && this.hcBridgeColumn(u, v, x, z, set, riv)) return;
    if (riv < HC.RW + 2) { this.hcRiverColumn(u, v, x, z, set, riv); return; }
    if (this.hcGiantColumn(u, v, x, z, set)) return;
    const av = this.hcAve(u), st = this.hcStr(v);
    const onA = Math.abs(av.d) <= HC.AH && av.k >= 0 && av.k <= 10, onS = Math.abs(st.d) <= HC.SH;
    const P = HC_PARK;
    if (u >= P.u0 && u <= P.u1 && v >= P.v0 && v <= P.v1) { this.hcParkColumn(a, u, v, x, z, set); return; }
    if (this.hcStadiumColumn(u, v, set)) return;
    if (onA || onS) {
      // waterfront drive along the coast, a riverside drive by the rivers
      set(H, this.streetTop(onA ? av.d : st.d, onA ? HC.AH : HC.SH, onA, a, onA && onS, onA ? v : u));
      for (let y = H + 1; y < H + 9; y++) if (get(y)) set(y, 0);
      const side = onA ? av.d : st.d, along = onA ? v : u, hw = onA ? HC.AH : HC.SH;
      if (Math.abs(side) === hw && !(onA && onS) && ((along % 24) + 24) % 24 === 12) { for (let y = H + 1; y <= H + 5; y++) set(y, B.steel_beam); set(H + 6, B.lamp); }
      if (onA && av.k === HC_EL.k) this.hcElColumn(u, v, set, av.d, onS);
      if (onA && onS && Math.abs(av.d) === HC.AH - 2 && Math.abs(st.d) === HC.SH + 0 && ((av.k + st.j) % 3 === 0)) this.hcSubwayKiosk(set);
      return;
    }
    const L = this.cityLot(a, Math.floor((HC.A0 - u) / HC.AP), Math.floor(v / HC.SP));
    if (L.kind === 'none' || L.kind === 'river') { set(H, B.concrete); return; }
    if (L.kind === 'giant') { set(H, ((u + v) & 7) === 0 ? B.stone_bricks : B.concrete); return; }
    if (L.kind === 'port') { this.hcPortColumn(u, v, x, z, set); return; }
    if (L.kind === 'pocket') { set(H, B.grass); if (rand01(u, 7, v, this.seed) < 0.06) set(H + 1, B.tall_grass); return; }
    if (L.kind === 'plaza') {
      const pu = u - (L.u0 + L.u1) / 2, pv = v - (L.v0 + L.v1) / 2, fd = Math.hypot(pu, pv);
      set(H, ((Math.floor(u / 3) + Math.floor(v / 3)) & 1) ? B.stone_bricks : B.concrete);
      if (fd < 6) { set(H, fd > 5 ? B.stone_bricks : B.water); if (fd > 5) set(H + 1, B.stone_slab); if (fd < 1) { set(H + 1, B.stone_bricks); set(H + 2, B.water); } }
      for (const t of L.trees) if (Math.abs(u - t[0]) <= 1 && Math.abs(v - t[1]) <= 1) set(H, B.grass);
      return;
    }
    let built = false;
    for (const b of L.b) if (this.cityBuildingColumn(b, u, v, x, z, set)) { built = true; break; }
    if (!built) {
      const nearB = L.b.some((b) => u >= b.u0 - 2 && u <= b.u1 + 2 && v >= b.v0 - 2 && v <= b.v1 + 2);
      set(H, nearB ? B.concrete : ((Math.floor(u / 3) + Math.floor(v / 3)) & 1 ? B.concrete : B.stone_bricks));
      for (const t of L.trees) if (Math.abs(u - t[0]) <= 1 && Math.abs(v - t[1]) <= 1) set(H, B.grass);
    }
  },
  hcSubwayKiosk(set) {
    const H = HC.H;
    set(H + 1, B.steel_beam); set(H + 2, B.steel_beam); set(H + 3, B.lamp);
  },
  // the el: a steel viaduct over the avenue median, gravel and rails on top, stations with ladders to the street
  hcElColumn(u, v, set, d, onS) {
    const H = HC.H, Y = H + 10;
    if (Math.abs(d) > 6) return;
    const st = ((v % HC_EL.station) + HC_EL.station) % HC_EL.station;
    const station = st > HC_EL.station - 30;
    if (Math.abs(d) <= 3) {
      set(Y - 1, B.steel_beam);
      set(Y, Math.abs(d) === 2 ? B.iron_block : B.gravel);
      if (Math.abs(d) === 3 && !station) set(Y + 1, B.steel_beam);
      if (Math.abs(d) === 3 && ((v % 16) + 16) % 16 === 0 && !onS) for (let y = H + 1; y < Y - 1; y++) set(y, B.steel_beam);
    } else if (station) {
      set(Y, B.concrete); set(Y - 1, B.steel_beam);
      if (Math.abs(d) === 6) { set(Y + 1, B.steel_beam); if ((v & 3) === 0) { set(Y + 2, B.steel_beam); set(Y + 3, B.steel_beam); } }
      if (Math.abs(d) === 5) set(Y + 4, B.corrugated);
      if (Math.abs(d) === 5 && st === HC_EL.station - 2) for (let y = H + 1; y < Y; y++) set(y, B.ladder | ((d > 0 ? 3 : 1) << 8));
      if (Math.abs(d) === 4 && st === HC_EL.station - 15) set(Y + 3, B.lamp);
    }
  },
  hcRiverColumn(u, v, x, z, set, riv) {
    const H = HC.H;
    if (riv > HC.RW - 1) { for (let y = SEA - 8; y <= H; y++) set(y, B.concrete); if (riv < HC.RW) set(H + 1, B.steel_beam); return; }
    for (let y = SEA - 7; y <= SEA; y++) set(y, B.water);
    for (let y = SEA + 1; y <= H + 6; y++) set(y, 0);
    set(SEA - 8, B.gravel);
  },
  // suspension bridges: stone towers on piers, two main cables, suspenders, a deck with ramps into the avenues
  hcBridgeColumn(u, v, x, z, set, riv) {
    const H = HC.H;
    const sv = Math.sign(v) || 1, dvr = Math.abs(v) - HC.RIV; // across the river from its centre line
    // el rail girder bridge
    if (Math.abs(u - (HC.A0 - HC_EL.k * HC.AP)) <= 3) {
      if (riv >= HC.RW + 2) return false;
      const Y = H + 10, d = u - (HC.A0 - HC_EL.k * HC.AP);
      this.hcRiverColumn(u, v, x, z, set, riv);
      set(Y - 1, B.steel_beam); set(Y, Math.abs(d) === 2 ? B.iron_block : B.gravel);
      if (Math.abs(d) === 3) { set(Y + 1, B.steel_beam); if (((v % 6) + 6) % 6 === 0) { set(Y + 2, B.steel_beam); set(Y + 3, B.steel_beam); } set(Y + 4, B.steel_beam); }
      if (Math.abs(d) === 3 && ((v % 30) + 30) % 30 === 0) for (let y = SEA - 7; y < Y - 1; y++) set(y, B.concrete);
      return true;
    }
    for (const ub of HC_BRIDGES) {
      const du = u - ub;
      if (Math.abs(du) > 13) continue;
      const span = HC.RW + 46;
      if (Math.abs(dvr) > span) return false;
      const deckY = Math.abs(dvr) < HC.RW + 4 ? H + 9 : Math.round(H + 9 - (Math.abs(dvr) - HC.RW - 4) * 9 / 42);
      if (riv < HC.RW + 2) this.hcRiverColumn(u, v, x, z, set, riv);
      const T = HC.RW - 12, topY = H + 62;
      // towers: two legs each side, cross beams
      if (Math.abs(Math.abs(dvr) - T) <= 2 && Math.abs(du) >= 10 && Math.abs(du) <= 13) {
        for (let y = SEA - 8; y <= topY; y++) set(y, B.stone_bricks);
        set(topY + 1, B.stone_slab);
        return true;
      }
      if (Math.abs(Math.abs(dvr) - T) <= 1 && Math.abs(du) < 10) { for (const yb of [deckY - 1, H + 32, topY - 2, topY - 1, topY]) set(yb, B.stone_bricks); if (Math.abs(du) <= 5) { set(H + 33, B.stone_bricks); } }
      if (Math.abs(du) <= 9) {
        // deck
        if (deckY > H) {
          set(deckY, Math.abs(du) >= 8 ? B.concrete : Math.abs(du) < 1 ? B.paint : B.asphalt);
          set(deckY - 1, B.steel_beam);
          if (Math.abs(du) === 9) { set(deckY + 1, B.steel_beam); if (((v % 12) + 12) % 12 === 0) { set(deckY + 2, B.steel_beam); set(deckY + 3, B.lamp); } }
          if (riv >= HC.RW + 2) for (let y = H + 1; y < deckY - 1; y++) set(y, B.concrete);
          for (let y = deckY + 1; y <= deckY + 5; y++) if (Math.abs(du) < 9) set(y, 0);
        }
      }
      // main cables at the deck edges and the suspenders below them
      if (Math.abs(du) === 10) {
        const t = Math.abs(dvr);
        let cy;
        if (t <= T) cy = Math.round(topY - (topY - (H + 13)) * (1 - (t / T) * (t / T)));
        else cy = Math.round(topY - (t - T) / (span - T) * (topY - (deckY + 1)));
        set(cy, B.iron_block);
        if (t < T && ((Math.round(t) % 4) === 0)) for (let y = deckY + 1; y < cy; y++) set(y, B.iron_block);
      }
      return Math.abs(du) <= 10 && (deckY > H || riv < HC.RW + 2);
    }
    return false;
  },
  // Central Park: a reservoir in a stone rim, a lake with an arched bridge, a great lawn, winding paths, rock
  // outcrops, low stone walls with gates and thick groves (trees grown in stamp_harbor)
  hcParkColumn(a, u, v, x, z, set) {
    const H = HC.H, P = HC_PARK;
    const edge = u <= P.u0 || u >= P.u1 || v <= P.v0 || v >= P.v1;
    if (edge) { set(H, B.stone_bricks); const gate = (Math.abs(this.hcStr(v).d) <= 3) || Math.abs(this.hcAve(u).d) <= 3; if (!gate) set(H + 1, B.stone_slab); return; }
    const pf = this.hcParkFeature(u, v);
    if (pf.water) { set(H - 3, B.clay); for (let y = H - 2; y <= H; y++) set(y, B.water); if (pf.rim) { set(H, B.stone_bricks); set(H + 1, B.stone_slab); } return; }
    if (pf.bridge) {
      set(H, B.water); set(H - 1, B.water);
      set(H + 1, B.stone_bricks); set(H + 2, B.stone_bricks);
      if (pf.bridgeSide) set(H + 3, B.stone_slab);
      return;
    }
    if (pf.path) { set(H, pf.path === 2 ? B.stone_bricks : B.gravel); if (pf.lamp) { set(H + 1, B.steel_beam); set(H + 2, B.steel_beam); set(H + 3, B.lamp); } return; }
    set(H, B.grass);
    const rock = this.sD.n2(x / 17, z / 17) + this.sD.n2(x / 5, z / 5) * 0.25;
    if (!pf.lawn && rock > 0.62) { const hh = Math.floor((rock - 0.62) * 9); for (let y = H; y <= H + hh; y++) set(y, B.stone); if (hh === 0) set(H, B.moss_block); return; }
    const r = rand01(u, 8, v, this.seed);
    if (r < (pf.lawn ? 0.05 : 0.14)) set(H + 1, r < 0.012 ? B.flower_yellow : r < 0.02 ? B.flower_white : B.tall_grass);
  },
  hcParkFeature(u, v) {
    const P = HC_PARK, out = { water: false, rim: false, bridge: false, bridgeSide: false, path: 0, lawn: false, lamp: false };
    // the reservoir (oval, stone rim) and the lake (lobed) with a stone bridge over its neck
    const rd = Math.hypot((u + 428) / 40, (v + 70) / 56);
    if (rd < 1) { out.water = true; out.rim = rd > 0.965; return out; }
    const la = Math.atan2(v - 170, u + 380), ld = Math.hypot((u + 380) / 34, (v - 170) / 60) - (Math.sin(la * 3) * 0.12 + Math.sin(la * 5 + 1) * 0.06);
    const neck = Math.abs(v - 170) < 4 && Math.abs(u + 380) < 30;
    if (ld < 1) { if (neck && Math.abs(u + 380) < 26) { out.bridge = true; out.bridgeSide = Math.abs(v - 170) === 3 || Math.abs(v - 170) === 4; return out; } out.water = true; return out; }
    // the great lawn
    if (Math.hypot((u + 410) / 40, (v - 50) / 38) < 1) out.lawn = true;
    // paths: a loop drive, cross paths, a promenade along the lawn
    const loop = Math.abs(Math.hypot((u + 408) / 62, (v - 56) / 205) - 1) * 62;
    const w1 = Math.abs(u + 408 + Math.sin(v / 37) * 20 + Math.sin(v / 13) * 3);
    const c1 = Math.abs(v - 240 + Math.sin(u / 25) * 6), c2 = Math.abs(v + 130 + Math.sin(u / 21) * 5), c3 = Math.abs(v - 50 - Math.sin(u / 19) * 8);
    if (loop < 3.2) { out.path = 2; out.lamp = ((Math.round(v) % 18) + 18) % 18 === 0 && loop > 2.4; }
    else if (w1 < 1.6 && !out.lawn) out.path = 1;
    else if ((c1 < 1.4 || c2 < 1.4 || (c3 < 1.4 && !out.lawn))) out.path = 1;
    return out;
  },
  hcParkTrees(a, blocks, x0, z0) {
    const P = HC_PARK, L = { u: 0, v: 0 };
    areaLocal(a, x0 + 8, z0 + 8, L);
    if (L.u < P.u0 - 20 || L.u > P.u1 + 20 || L.v < P.v0 - 20 || L.v > P.v1 + 20) return;
    for (let gu = Math.floor((L.u - 24) / 7); gu <= Math.floor((L.u + 24) / 7); gu++) for (let gv = Math.floor((L.v - 24) / 7); gv <= Math.floor((L.v + 24) / 7); gv++) {
      const pu = gu * 7 + Math.floor(rand01(gu, gv, 81, this.seed) * 5), pv = gv * 7 + Math.floor(rand01(gu, gv, 82, this.seed) * 5);
      if (pu < P.u0 + 4 || pu > P.u1 - 4 || pv < P.v0 + 4 || pv > P.v1 - 4) continue;
      const grove = this.sD.n2(pu / 40 + 3, pv / 40) > -0.15;
      if (rand01(gu, gv, 83, this.seed) > (grove ? 0.7 : 0.12)) continue;
      const f = this.hcParkFeature(pu, pv);
      if (f.water || f.bridge || f.path || f.lawn) continue;
      let clear = true;
      for (const [du, dv] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const g = this.hcParkFeature(pu + du, pv + dv); if (g.water || g.path || g.bridge) clear = false; }
      if (!clear) continue;
      const [x, z] = areaToWorld(a, pu, pv), k = rand01(gu, gv, 84, this.seed);
      this._growAt(blocks, x0, z0, x, HC.H, z, k < 0.18 ? 'bigoak' : k < 0.62 ? 'oak' : k < 0.85 ? 'birch' : 'blossom', ihash(gu, gv, 85, this.seed));
    }
  },
  // the stadium: an oval bowl of raked concrete tiers around a grass pitch, light towers at the corners
  hcStadiumColumn(u, v, set) {
    const S = HC_STADIUM, H = HC.H;
    const e = Math.hypot((u - S.u) / S.ru, (v - S.v) / S.rv);
    if (e > 1.18) return false;
    if (e < 0.62) {
      const pu = u - S.u, pv = v - S.v;
      set(H, (Math.floor(pu / 6) & 1) ? B.grass : B.moss_block);
      if (Math.abs(pu) < 0.6 || Math.abs(Math.hypot(pu, pv) - 9) < 0.6 || Math.abs(Math.abs(pu) - 36) < 0.6 && Math.abs(pv) < 22) set(H, B.paint);
      return true;
    }
    if (e < 1.12) {
      const tier = Math.floor((e - 0.62) / 0.5 * 14);
      for (let y = H; y <= H + 1 + tier; y++) set(y, B.concrete);
      if (tier % 2 === 0) set(H + 1 + tier, B.stone_slab);
      if (e > 1.06) for (let y = H + 2 + tier; y <= H + 17; y++) set(y, y >= H + 15 ? B.concrete : (Math.round(Math.atan2(v - S.v, u - S.u) * 20) & 1) ? B.concrete : 0);
      return true;
    }
    set(H, B.concrete);
    const ang = Math.atan2((v - S.v) / S.rv, (u - S.u) / S.ru);
    if (Math.abs(Math.abs(ang) - 0.78) < 0.04 || Math.abs(Math.abs(ang) - 2.36) < 0.04) { if (e > 1.14) { for (let y = H + 1; y <= H + 34; y++) set(y, B.steel_beam); for (let y = H + 35; y <= H + 37; y++) set(y, B.lamp); } }
    return true;
  },
  // waterfront: finger piers with sheds, the ferry terminal and its ferries, the bay floor
  hcBayColumn(a, u, v, x, z, set, get) {
    const H = HC.H;
    const water = () => { for (let y = SEA - 12; y <= SEA; y++) if (get(y) === 0 || T_SOLID[get(y) & 255]) set(y, B.water); for (let y = SEA + 1; y < H + 4; y++) set(y, 0); };
    if (u <= HC.COAST + 3) { for (let y = SEA - 12; y <= H; y++) set(y, B.concrete); if (u === HC.COAST + 2 && ((v % 10) + 10) % 10 === 0) set(H + 1, B.iron_block); return; }
    if (Math.abs(v) > HC.V1 || u > HC.COAST + 300) return;
    // ferry terminal on a wide pier at v = 0
    if (Math.abs(v) <= 18 && u < HC.COAST + 70) {
      for (let y = SEA - 12; y <= H; y++) set(y, y === H ? B.concrete : (((u + v) % 6 === 0) ? B.concrete : B.water));
      for (let y = SEA - 12; y < H; y++) if ((((u % 6) + 6) % 6 === 0 && ((v % 6) + 6) % 6 === 0)) set(y, B.concrete);
      const e = u === HC.COAST + 66 || Math.abs(v) === 18;
      if (u > HC.COAST + 10 && u < HC.COAST + 67) for (let y = H + 1; y <= H + 10; y++) set(y, e ? (y <= H + 3 && Math.abs(v) <= 3 ? 0 : y > H + 7 ? B.steel_beam : B.glass_curtain) : (y === H + 10 ? B.glass : 0));
      if (u > HC.COAST + 10 && u < HC.COAST + 67) set(H + 11, (u & 3) === 0 ? B.steel_beam : B.glass);
      return;
    }
    // ferries moored on both sides of the terminal
    for (const fv of [-27, 27]) {
      const fu = HC.COAST + 40, du = u - fu, dv = v - fv;
      const prof = 6 * Math.sqrt(Math.max(0, 1 - (du / 26) ** 2));
      if (Math.abs(du) <= 26 && Math.abs(dv) <= prof + 0.4) {
        water();
        const rim = Math.abs(dv) > prof - 1.2 || Math.abs(du) >= 25;
        set(SEA - 1, B.hull_panel); set(SEA, rim ? B.plaster : B.hull_panel); set(SEA + 1, rim ? B.plaster : B.hull_panel);
        if (Math.abs(du) < 18 && Math.abs(dv) < prof - 1) { for (let y = SEA + 2; y <= SEA + 4; y++) set(y, Math.abs(dv) > prof - 2.2 || Math.abs(du) === 17 ? (y === SEA + 3 ? B.glass : B.plaster) : 0); set(SEA + 5, B.plaster); }
        if (Math.abs(du) < 8 && Math.abs(dv) < 3) { for (let y = SEA + 6; y <= SEA + 7; y++) set(y, Math.abs(dv) === 2 || Math.abs(du) === 7 ? B.glass : 0); set(SEA + 8, B.plaster); }
        if (du === 4 && dv === 0) for (let y = SEA + 9; y <= SEA + 11; y++) set(y, B.steel_beam);
        return;
      }
    }
    // finger piers with long sheds, every other one
    const downtown = Math.abs(v) < HC.RIV - HC.RW - 8;
    const pj = Math.round(v / 44), pd = v - pj * 44;
    if (downtown && Math.abs(pd) <= 7 && u < HC.COAST + 90 && Math.abs(v) > 36) {
      for (let y = SEA - 12; y < H; y++) if ((((u % 8) + 8) % 8 === 0) && Math.abs(pd) % 7 === 0) set(y, B.concrete); else set(y, B.water);
      set(H, B.concrete);
      if ((pj & 1) && u > HC.COAST + 8 && u < HC.COAST + 84 && Math.abs(pd) <= 5) {
        const e = Math.abs(pd) === 5 || u === HC.COAST + 9 || u === HC.COAST + 83;
        for (let y = H + 1; y <= H + 7; y++) set(y, e ? (y <= H + 4 && u === HC.COAST + 9 && Math.abs(pd) <= 2 ? 0 : B.corrugated) : 0);
        const rr = 5 - Math.abs(pd);
        set(H + 8, B.corrugated); if (rr >= 2) set(H + 9, B.corrugated);
      } else if (Math.abs(pd) === 7 && ((u % 8) + 8) % 8 === 0) set(H + 1, B.iron_block);
      return;
    }
    water();
  },
  // the port in the south borough: container stacks, gantry cranes at the quay
  hcPortColumn(u, v, x, z, set) {
    const H = HC.H;
    set(H, ((Math.floor(u / 4) + Math.floor(v / 4)) & 1) ? B.concrete : B.asphalt);
    if (((u - 30) % 11 + 11) % 11 === 10) set(H, B.paint);
    if (u > HC.COAST - 50) this.hcCrane(u, v, set);
    const su = Math.floor((u - 36) / 11), fu = u - 36 - su * 11;
    const sv = Math.floor((v + 700) / 4), fv = v + 700 - sv * 4;
    if (su < 0 || u > HC.COAST - 52 || fu > 8 || fv > 2 || sv % 9 === 8) return;
    const hgt = Math.floor(rand01(su, sv, 31, this.seed) * 5.2) - 1;
    for (let t = 0; t < hgt; t++) {
      const k = rand01(su, sv * 7 + t, 32, this.seed);
      const id = k < 0.38 ? B.container_red : k < 0.72 ? B.container_blue : B.container_green;
      for (let y = H + 1 + t * 3; y <= H + 3 + t * 3; y++) set(y, id);
    }
  },
  hcCrane(u, v, set) {
    const H = HC.H, c0 = HC.COAST - 30;
    for (const vc of [-640, -590, -540, -490]) {
      const dv = v - vc;
      if (Math.abs(dv) > 7) continue;
      const lu = u - c0;
      const leg = (lu === 0 || lu === 1 || lu === 12 || lu === 13) && (Math.abs(dv) === 6 || Math.abs(dv) === 5);
      if (leg) for (let y = H + 1; y <= H + 30; y++) set(y, B.steel_beam);
      if ((lu === 0 || lu === 13) && Math.abs(dv) <= 6) set(H + 15, B.steel_beam);
      if (lu >= -14 && lu <= 70 && Math.abs(dv) <= 2) { set(H + 31, B.steel_beam); if (Math.abs(dv) === 2) set(H + 32, ((lu & 3) === 0) ? B.steel_beam : 0); }
      if (lu >= -14 && lu <= -4 && Math.abs(dv) <= 4) for (let y = H + 32; y <= H + 35; y++) set(y, B.container_red);
      if (lu === 50 && Math.abs(dv) <= 1) for (let y = H + 22; y <= H + 30; y++) if (dv === 0) set(y, B.iron_block);
    }
  },
  // the colossus: an original robed figure in weathered copper raising a torch, on a pedestal in a star fort
  hcStatueColumn(u, v, x, z, set, sd) {
    const G = SEA + 6, du = u - HC_STATUE[0], dv = v - HC_STATUE[1];
    if (sd > 46) { for (let y = SEA - 3; y <= SEA + 2; y++) set(y, y <= SEA - 1 ? B.stone : B.sand); return; }
    set(G, B.grass);
    // star fort: eleven points
    const ang = Math.atan2(dv, du), star = 22 + 7 * Math.abs(Math.cos(ang * 5.5));
    if (Math.abs(sd - star) < 1.5) { for (let y = G; y <= G + 7; y++) set(y, B.stone_bricks); set(G + 8, B.stone_slab); return; }
    if (sd < star - 1.5) set(G, B.stone_bricks);
    // pedestal: a stepped granite base and a tall square shaft with a balcony
    const m = Math.max(Math.abs(du), Math.abs(dv));
    const PT = G + 34;
    if (m <= 13) {
      const top = m <= 8 ? PT : m <= 10 ? G + 12 : m <= 12 ? G + 7 : G + 3;
      for (let y = G + 1; y <= top; y++) set(y, m === 8 && (y - G) % 8 > 4 && (Math.abs(du) === 0 || Math.abs(dv) === 0) ? 0 : y > G + 12 ? B.plaster : B.stone_bricks);
      if (m === 8 || m === 9) set(PT + 1, B.stone_slab);
    }
    // the figure (body faces the open sea, +u)
    const S = PT + 1;
    for (let h = 0; h <= 54; h++) {
      const y = S + h;
      let on = false, mat = B.verdigris;
      if (h <= 32) {
        // robe: an ellipse tapering to the shoulders, with folds
        const ru = 4.2 - h * 0.035, rv = 5.6 - h * 0.05;
        const fold = 1 + 0.08 * Math.sin(Math.atan2(dv, du) * 9 + h * 0.3);
        if (Math.hypot(du / ru, dv / rv) < fold) on = true;
      } else if (h <= 35) on = Math.hypot(du / 2.4, dv / 3.4) < 1;
      // head and crown rays
      if (h >= 35 && h <= 40) { const r = Math.hypot(du, dv, (h - 37.5) * 1.1); if (r < 2.6) on = true; }
      if (h === 40 || h === 41) { const a2 = Math.atan2(dv, du), ray = Math.abs(((a2 / (Math.PI * 2 / 7)) % 1 + 1) % 1 - 0.5) < 0.12; const r = Math.hypot(du, dv); if (r < 2.2 || (ray && r < 5 && h === 41 - (r > 3.5 ? 0 : 1))) on = true; }
      // raised right arm (+v side) to the torch
      if (h >= 28 && h <= 48) { const t = (h - 28) / 20, au = 0.5 - t * 0.5, av = 3.8 + t * 1.6; if (Math.hypot(du - au, dv - av) < 1.5) on = true; }
      if (h >= 48 && h <= 50 && Math.hypot(du, dv - 5.4) < 2.1) { on = true; mat = B.verdigris; }
      if (h >= 51 && h <= 53 && Math.hypot(du, dv - 5.4) < 1.6 - (h - 51) * 0.45) { on = true; mat = B.gold_leaf; }
      if (h === 54 && du === 0 && Math.round(dv) === 5) { on = true; mat = B.lamp; }
      // the tablet held at the left side
      if (h >= 16 && h <= 26 && du >= 1 && du <= 3 && dv <= -4 && dv >= -6.5) on = true;
      if (on) set(y, mat);
    }
  },
  stamp_harbor(a, blocks, x0, z0, cols) {
    this._stampColumns(a, blocks, x0, z0, cols, (u, v, x, z, set, get, c) => this.harborColumn(a, u, v, x, z, set, get, c));
    const L = { u: 0, v: 0 };
    areaLocal(a, x0 + 8, z0 + 8, L);
    if (Math.abs(L.v) > HC.V1 + 40 || L.u < HC.U0 - 40 || L.u > HC.A0 + 20) return;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const Lt = this.cityLot(a, Math.floor((HC.A0 - L.u) / HC.AP) + di, Math.floor(L.v / HC.SP) + dj);
      if (Lt.kind !== 'lot' && Lt.kind !== 'plaza' && Lt.kind !== 'pocket') continue;
      for (const t of Lt.trees) { const [x, z] = areaToWorld(a, t[0], t[1]); this._growAt(blocks, x0, z0, x, HC.H, z, t[2], ihash(t[0], t[1], 11, this.seed)); }
    }
    this.hcParkTrees(a, blocks, x0, z0);
  },
  top_harbor(a, u, v) {
    const G = HC_GIANT;
    if (u >= G.u0 && u <= G.u1 && v >= G.v0 && v <= G.v1) {
      const du = Math.abs(u - (G.u0 + G.u1) / 2), dv = Math.abs(v - (G.v0 + G.v1) / 2);
      const T = [[7, 7, 164], [11, 11, 158], [15, 15, 150], [20, 24, 112], [26, 36, 64], [32, 49, 22]];
      for (const [hu, hv, t] of T) if (du <= hu && dv <= hv) return { h: HC.H + t + 1 + (du <= 2 && dv <= 2 ? 12 : 0), layer: LAYER.plaster, facade: 1 };
    }
    if (Math.hypot(u - HC_STATUE[0], v - HC_STATUE[1]) < 6) return { h: SEA + 6 + 35 + 40, layer: LAYER.verdigris };
    if (u >= HC.A0 || u < HC.U0 || Math.abs(v) > HC.V1) return null;
    const L = this.cityLot(a, Math.floor((HC.A0 - u) / HC.AP), Math.floor(v / HC.SP));
    if (L.kind === 'port') return u < HC.COAST - 52 ? { h: HC.H + 6, layer: LAYER.container_red } : null;
    if (L.kind !== 'lot') return null;
    for (const b of L.b) {
      const t = this.cityBuildingTop(b, u, v);
      if (t) return { h: t + 1, layer: b.style === 'brick' || b.style === 'warehouse' ? LAYER.brick : b.style === 'deco' ? LAYER.plaster : b.style === 'grid' ? LAYER.concrete : LAYER.glass_curtain, facade: 1 };
    }
    return null;
  },
});
