// ---------------------------------------------------------------- BX: Heartlands gateways (set pieces near the home spawn)
// An airfield (a 200 by 26 m runway between mown grass shoulders, cleared approaches 250 m out at both ends, a
// corrugated hangar, a windsock, a control hut), a launch site (a concrete pad,
// a steel gantry, a blockhouse) and a signpost by the spawn. Their places are a pure function of the seed: the
// same search Game.findSpawn makes finds the home meadow, then the flattest nearby ground is chosen for each
// site and gently levelled, with the terrain blended back over a margin so the meadow keeps its look.
const HG_RW_L = 200, HG_RW_W = 26, HG_SH = 8, HG_AIR_W = 72, HG_PAD = 11, HG_BLEND = 10, HG_APP = 250;
// runway approaches: a shallow glide slope (about 4 degrees) kept clear of trees and high ground, thinning back
// into the natural forest at the sides and the far end. Used for the home airfield and the other areas' strips.
const APP_SLOPE = 0.07, APP_LEN = 320;

Object.assign(WorldGen.prototype, {
  hlGate() {
    if (this._hlGate) return this._hlGate;
    const col = (x, z) => this.col(Math.round(x), Math.round(z));
    // the home spawn, as Game.findSpawn finds it
    let sp = [0, 0];
    search: for (let r = 0; r < 3000; r += 14) {
      const steps = Math.max(1, Math.floor((r * 6.28) / 26));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * 6.283 + r;
        const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
        const c = this.col(x, z);
        if (![BIOME.MEADOW, BIOME.FOREST, BIOME.GROVE].includes(c.biome) || c.h < SEA + 3 || c.h > SEA + 34 || c.river > 0.02 || c.lake > 0.02) continue;
        if ([[6, 0], [-6, 0], [0, 6], [0, -6]].every(([dx, dz]) => Math.abs(this.col(x + dx, z + dz).h - c.h) < 3.4)) { sp = [x, z]; break search; }
      }
    }
    // score a rectangle: spread of heights, water, distance; returns [score, meanHeight]
    const rate = (x0, z0, x1, z1, nx, nz) => {
      let mn = 1e9, mx = -1e9, sum = 0, n = 0, bad = 0;
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const c = col(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz);
        if (c.h < SEA + 2 || c.river > 0.05 || c.lake > 0.05 || c.cliff > 0.1 || c.village > 0.1) { bad++; continue; }
        mn = Math.min(mn, c.h); mx = Math.max(mx, c.h); sum += c.h; n++;
      }
      if (bad > (nx + 1) * (nz + 1) * 0.06 || !n) return [1e9, 0];
      return [mx - mn + bad * 2, sum / n];
    };
    const near = (r, x0, z0, x1, z1, m) => r[0] < x1 + m && r[2] > x0 - m && r[1] < z1 + m && r[3] > z0 - m;
    // airfield: a runway along x or z with the apron on one side
    let air = null, best = 1e9;
    for (const R of [110, 150, 190, 230, 270, 320]) for (let k = 0; k < 24; k++) {
      const a = k / 24 * 6.283, cx = Math.round(sp[0] + Math.cos(a) * R), cz = Math.round(sp[1] + Math.sin(a) * R);
      for (const axis of ['x', 'z']) {
        const hl = HG_RW_L / 2, hw = HG_AIR_W / 2;
        const x0 = axis === 'x' ? cx - hl : cx - hw, x1 = axis === 'x' ? cx + hl : cx + hw, z0 = axis === 'x' ? cz - hw : cz - hl, z1 = axis === 'x' ? cz + hw : cz + hl;
        if (sp[0] > x0 - 25 && sp[0] < x1 + 25 && sp[1] > z0 - 25 && sp[1] < z1 + 25) continue;
        const [spread, mean] = rate(x0, z0, x1, z1, axis === 'x' ? 16 : 5, axis === 'x' ? 5 : 16);
        if (spread > 40) continue;
        // high ground under the glide slopes counts against a site
        let block = 0;
        const cxl = axis === 'x' ? 0 : x0 + HG_SH + HG_RW_W / 2, czl = axis === 'x' ? z0 + HG_SH + HG_RW_W / 2 : 0;
        for (let d = 10; d <= HG_APP; d += 20) for (const end of [-1, 1]) {
          const px = axis === 'x' ? (end < 0 ? x0 - d : x1 + d) : cxl, pz = axis === 'x' ? czl : (end < 0 ? z0 - d : z1 + d);
          block += Math.max(0, col(px, pz).h - (mean + 1 + d * APP_SLOPE));
        }
        const s = spread + R / 70 + block / 8;
        if (s < best) { best = s; air = { x0, x1, z0, z1, axis, H: Math.round(mean) }; }
      }
    }
    // launch site: a square pad clear of the airfield and the spawn
    let pad = null; best = 1e9;
    for (const R of [55, 80, 105, 135, 165]) for (let k = 0; k < 16; k++) {
      const a = k / 16 * 6.283 + 0.2, cx = Math.round(sp[0] + Math.cos(a) * R), cz = Math.round(sp[1] + Math.sin(a) * R);
      const x0 = cx - 20, x1 = cx + 20, z0 = cz - 20, z1 = cz + 20;
      if (air && near([x0, z0, x1, z1], air.x0, air.z0, air.x1, air.z1, 14)) continue;
      if (air && (air.axis === 'x' ? near([x0, z0, x1, z1], air.x0 - HG_APP, air.z0, air.x1 + HG_APP, air.z0 + HG_SH * 2 + HG_RW_W, 30) : near([x0, z0, x1, z1], air.x0, air.z0 - HG_APP, air.x0 + HG_SH * 2 + HG_RW_W, air.z1 + HG_APP, 30))) continue;
      if (Math.abs(sp[0] - cx) < 30 && Math.abs(sp[1] - cz) < 30) continue;
      const [spread, mean] = rate(x0, z0, x1, z1, 5, 5);
      const s = spread + R / 60;
      if (s < best) { best = s; pad = { cx, cz, x0, x1, z0, z1, H: Math.round(mean) }; }
    }
    const sc = this.col(sp[0] + 4, sp[1] + 3);
    this._hlGate = { sp, air, pad, sign: { x: sp[0] + 4, z: sp[1] + 3, y: Math.floor(sc.h) + 1 } };
    return this._hlGate;
  },
  // world facts for the main thread: where the rocket parks, where the runway starts and which way it runs
  hlGateInfo() {
    const g = this.hlGate(), a = g.air;
    const info = { spawn: g.sp, sign: g.sign };
    const cw = HG_SH + HG_RW_W / 2;
    if (a) info.runway = a.axis === 'x' ? { from: [a.x0 + 6, a.H + 1, a.z0 + cw], to: [a.x1 - 6, a.H + 1, a.z0 + cw], len: HG_RW_L, width: HG_RW_W } : { from: [a.x0 + cw, a.H + 1, a.z0 + 6], to: [a.x0 + cw, a.H + 1, a.z1 - 6], len: HG_RW_L, width: HG_RW_W };
    if (g.pad) info.pad = [g.pad.cx + 0.5, g.pad.H + 1, g.pad.cz + 0.5];
    return info;
  },
  stamp_heartlands(a, blocks, x0, z0, cols) {
    const g = this.hlGate(), A = g.air, P = g.pad, S = g.sign, M = HG_BLEND;
    const AX = A && A.axis === 'x' ? HG_APP + 10 : 60, AZ = A && A.axis === 'x' ? 60 : HG_APP + 10;
    const hitA = A && x0 + 16 > A.x0 - AX && x0 < A.x1 + AX && z0 + 16 > A.z0 - AZ && z0 < A.z1 + AZ;
    const hitP = P && x0 + 16 > P.x0 - M && x0 < P.x1 + M && z0 + 16 > P.z0 - M && z0 < P.z1 + M;
    const hitS = S.x >= x0 - 1 && S.x < x0 + 17 && S.z >= z0 - 1 && S.z < z0 + 17;
    if (!hitA && !hitP && !hitS) return;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const x = x0 + lx, z = z0 + lz, c = cols[(lz + 4) * 24 + lx + 4];
      const set = (y, id) => { if (y > 0 && y < WORLD_H) blocks[bidx(lx, y, lz)] = id; };
      if (hitA) {
        this._hgSite(set, x, z, c, A.x0, A.z0, A.x1, A.z1, A.H, (y) => this._hgAir(set, x, z, A));
        const sAl = A.axis === 'x' ? x - A.x0 : z - A.z0, wAc = (A.axis === 'x' ? z - A.z0 : x - A.x0) - (HG_SH + HG_RW_W / 2);
        if (sAl < 0 || sAl > HG_RW_L) this.approachColumn(set, (y) => (y > 0 && y < WORLD_H ? blocks[bidx(lx, y, lz)] : 0), x, z, c, sAl, HG_RW_L, wAc, HG_RW_W, A.H, A.H);
      }
      if (hitP) this._hgSite(set, x, z, c, P.x0, P.z0, P.x1, P.z1, P.H, (y) => this._hgPad(set, x, z, P));
      if (hitS) this._hgSign(set, x, z, S);
    }
  },
  // level a rectangle at H (blending back over the margin), then let the site write its column
  _hgSite(set, x, z, c, x0, z0, x1, z1, H, site) {
    const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1), d = Math.hypot(dx, dz);
    if (d > HG_BLEND) return;
    const top = Math.floor(c.h), f = sstep(0, HG_BLEND, d), t = Math.round(lerp(H, top, f));
    if (d > 0 && t === top) return;
    const grass = c.biome === BIOME.TAIGA ? B.snowy_grass : B.grass;
    // cut down to t (and clear trees and plants above), or fill up to t
    for (let y = Math.max(t, top) + 16; y > t; y--) set(y, 0);
    for (let y = Math.min(t, top) - 2; y <= t; y++) set(y, y === t ? grass : y > t - 3 ? B.dirt : B.stone);
    if (d === 0) site(t);
  },
  _hgAir(set, x, z, A) {
    const H = A.H;
    const s = A.axis === 'x' ? x - A.x0 : z - A.z0, w = A.axis === 'x' ? z - A.z0 : x - A.x0;
    const rw = w - HG_SH, hw = w - (HG_SH * 2 + HG_RW_W);
    if (w < HG_SH) return; // mown grass shoulder (levelled and cleared by _hgSite)
    if (rw < HG_RW_W) {
      // runway: concrete, a dashed centre line, threshold bars, side stripes, edge lamps
      let id = B.concrete;
      if (rw === HG_RW_W >> 1 && ((s >> 2) & 1) === 0 && s > 14 && s < HG_RW_L - 14) id = B.paint;
      if ((s < 8 || s > HG_RW_L - 8) && rw % 3 === 1 && rw > 1 && rw < HG_RW_W - 2) id = B.paint;
      if ((rw === 1 || rw === HG_RW_W - 2) && s > 8 && s < HG_RW_L - 8) id = B.paint;
      set(H, id); set(H - 1, B.concrete);
      if ((rw === 0 || rw === HG_RW_W - 1) && s % 15 === 0) set(H + 1, B.lamp);
      return;
    }
    if (hw < 0) {
      // the far shoulder, with the windsock: a steel mast and a red and white sleeve
      if (s === 30 && hw === -4) { for (let y = H + 1; y <= H + 6; y++) set(y, B.steel_beam); set(H + 7, B.lamp); }
      if (s >= 31 && s <= 33 && hw === -4) set(H + 6, s === 32 ? B.paint : B.container_red);
      return;
    }
    set(H, (hw === 1 && s % 6 < 3) ? B.paint : B.concrete); set(H - 1, B.concrete);
    // hangar: an arched corrugated roof open toward the runway
    const ds = s - 100;
    if (Math.abs(ds) <= 10 && hw >= 6 && hw <= 24) {
      for (let y = H + 1; y <= H + 11; y++) {
        const dd = Math.hypot(ds, (y - H) * 1.1);
        let id = 0;
        if (dd >= 9 && dd < 10.2) id = B.corrugated;
        if (hw === 24 && dd < 10.2) id = (Math.abs(ds) <= 1 && y <= H + 2) ? 0 : B.corrugated;
        if (hw === 6 && dd >= 9 && dd < 10.2 && y > H + 7) id = B.steel_beam;
        set(y, id);
      }
      if (hw === 23 && ds === 4) set(H + 1, B.lamp);
      return;
    }
    // control hut with windows and a lamp on the roof
    const hs = s - 40;
    if (hs >= 0 && hs <= 5 && hw >= 12 && hw <= 17) {
      const edge = hs === 0 || hs === 5 || hw === 12 || hw === 17;
      for (let y = H + 1; y <= H + 4; y++) set(y, edge ? (y === H + 3 && !(hs % 5 === 0 && (hw - 12) % 5 === 0) ? B.glass : (hw === 12 && hs === 2 && y <= H + 2 ? 0 : B.oak_planks)) : 0);
      set(H + 5, B.oak_planks);
      if (hs === 2 && hw === 14) set(H + 6, B.lamp);
    }
  },
  // one column of a runway approach: s along the runway (0..L is the runway), w across from its centre line
  approachColumn(set, get, x, z, c, s, L, w, W, H0, H1) {
    const d = s < 0 ? -s : s - L, H = s < 0 ? H0 : H1;
    if (d <= 0 || d > APP_LEN) return;
    const core = W / 2 + 6 + d * 0.12, outer = core + 10 + d * 0.06, aw = Math.abs(w);
    if (aw > outer) return;
    const k = (aw <= core ? 1 : sstep(outer, core, aw)) * sstep(APP_LEN, APP_LEN - 60, d);
    if (k <= 0.02) return;
    const g0 = Math.floor(c.h), slope = H + 1 + d * APP_SLOPE;
    // trees and plants go (all of them in the core, fewer toward the edges)
    const clearTrees = k > 0.8 || rand01(x, 91, z, this.seed) < k;
    let gy = -1;
    for (let y = Math.min(WORLD_H - 1, g0 + 48); y > 1; y--) {
      const id = get(y) & 255; if (!id) continue;
      const tree = T_KIND[id] === KIND.leaves || T_KIND[id] === KIND.cross || BLOCKS[id].axis;
      if (tree) { if (clearTrees && y > slope - 30) set(y, 0); continue; }
      gy = y; break;
    }
    if (gy < 0) return;
    // natural high ground above the glide slope is shaved down to it, easing back toward the sides and far end
    const allowed = Math.floor(slope + (1 - k) * 26);
    const gid = get(gy) & 255;
    if (gy > allowed && BLOCKS[gid].group === 'natural') {
      const top = gid === B.snow || gid === B.snowy_grass || gid === B.packed_snow ? B.snow : gid === B.sand ? B.sand : B.grass;
      for (let y = gy; y > allowed; y--) { const q = get(y) & 255; if (!q || BLOCKS[q].group === 'natural' || T_KIND[q] === KIND.leaves || T_KIND[q] === KIND.cross || BLOCKS[q].axis) set(y, 0); }
      set(allowed, top); if (get(allowed - 1) === 0) set(allowed - 1, B.dirt);
    }
  },
  _hgPad(set, x, z, P) {
    const H = P.H, dx = x - P.cx, dz = z - P.cz, ad = Math.max(Math.abs(dx), Math.abs(dz));
    if (ad <= HG_PAD) {
      let id = B.concrete;
      if ((dx === 0 || dz === 0) && ad > 3 && ad < HG_PAD - 1) id = B.paint;
      if (ad <= 2) id = B.scorched;
      if (ad === HG_PAD) id = B.paint;
      set(H, id); set(H - 1, B.concrete); set(H - 2, B.concrete);
      if (dz === 0 && dx >= 4) for (const y of [H + 12, H + 22]) set(y, B.steel_beam); // the gantry's swing arms
      return;
    }
    // gantry: a steel lattice tower east of the pad with two swing arms toward the rocket
    const gx = dx - (HG_PAD + 3), gz = dz;
    if (Math.abs(gx) <= 1 && Math.abs(gz) <= 1) {
      set(H, B.concrete);
      const corner = Math.abs(gx) === 1 && Math.abs(gz) === 1;
      const spine = gx === 0 && gz === 1;
      for (let y = H + 1; y <= H + 26; y++) set(y, corner || spine || ((y - H) % 5 === 0 && !(gx === 0 && gz === 0)) ? B.steel_beam : (gx === 0 && gz === 0 ? B.ladder | (2 << 8) : 0));
      if (gx === 0 && gz === 0) set(H + 27, B.lamp);
      return;
    }
    if (gz === 0 && gx === -2) for (const y of [H + 12, H + 22]) set(y, B.steel_beam);
    // a blockhouse to watch the launch from
    const bx = dx + 17, bz = dz - 9;
    if (Math.abs(bx) <= 2 && Math.abs(bz) <= 2) {
      const edge = Math.abs(bx) === 2 || Math.abs(bz) === 2;
      for (let y = H + 1; y <= H + 3; y++) set(y, edge ? (y === H + 2 && bx === 2 && Math.abs(bz) <= 1 ? B.glass : bx === -2 && bz === 0 && y < H + 3 ? 0 : B.concrete) : 0);
      set(H + 4, B.concrete);
      return;
    }
    // a wire fence around the site with a gate toward the blockhouse
    if (ad === HG_PAD + 7 && !(dx < 0 && Math.abs(dz) <= 2) && Math.abs(dx - (HG_PAD + 3)) > 2) set(H + 1, B.barbed_wire);
  },
  // a signpost: a log post with marker arms (the main thread shows the names when you stand by it)
  _hgSign(set, x, z, S) {
    if (x === S.x && z === S.z) { for (let y = S.y; y < S.y + 3; y++) set(y, B.oak_log); set(S.y + 3, B.oak_planks); set(S.y + 4, B.lamp); }
    const dx = x - S.x, dz = z - S.z;
    if (Math.abs(dx) + Math.abs(dz) === 1) set(S.y + 2, B.oak_planks);
  },
});
// the Heartlands is not in the area list the dispatcher walks, so the gateways hook in after the other areas
{
  const placeAreas0 = WorldGen.prototype.placeAreas;
  WorldGen.prototype.placeAreas = function (blocks, cx, cz, cols) {
    placeAreas0.call(this, blocks, cx, cz, cols);
    if (this.features && this.features.world === 'moon') return;
    this.stamp_heartlands(null, blocks, cx * 16, cz * 16, cols);
    for (const a of this.areaList) { const sp = this._appSpecs && this._appSpecs[a.id]; if (sp) this._appPass(a, blocks, cx * 16, cz * 16, cols, sp.call(this, a)); }
  };
}
// the other areas' strips get the same cleared approaches (their set pieces stay as they were)
Object.assign(WorldGen.prototype, {
  _appPass(a, blocks, x0, z0, cols, sp) {
    const L = { u: 0, v: 0 }, len = sp.s1 - sp.s0;
    // quick reject: the chunk centre far from the strip and its approaches
    areaLocal(a, x0 + 8, z0 + 8, L);
    const s0 = sp.along === 'u' ? L.u : L.v, w0 = (sp.along === 'u' ? L.v : L.u) - sp.wc(s0);
    if (s0 < sp.s0 - APP_LEN - 24 || s0 > sp.s1 + APP_LEN + 24 || Math.abs(w0) > sp.W / 2 + 80) return;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const x = x0 + lx, z = z0 + lz;
      areaLocal(a, x, z, L);
      const s = (sp.along === 'u' ? L.u : L.v) - sp.s0;
      if (s >= 0 && s <= len) continue;
      const w = (sp.along === 'u' ? L.v : L.u) - sp.wc(s + sp.s0);
      const set = (y, id) => { if (y > 0 && y < WORLD_H) blocks[bidx(lx, y, lz)] = id; };
      const get = (y) => (y > 0 && y < WORLD_H ? blocks[bidx(lx, y, lz)] : 0);
      this.approachColumn(set, get, x, z, cols[(lz + 4) * 24 + lx + 4], s, len, w, sp.W, sp.H0(), sp.H1());
    }
  },
});
{
  // run from the dispatcher for every chunk (approaches reach beyond the areas' own stamping bounds)
  const specs = WorldGen.prototype._appSpecs = {};
  const wrap = (id, spec) => { specs[id] = spec; };
  wrap('ironcoast', function () { const S = IC_STRIP; return { along: 'v', s0: S.v0, s1: S.v1, wc: () => (S.u0 + S.u1) / 2, W: S.u1 - S.u0, H0: () => SEA + 19, H1: () => SEA + 19 }; });
  wrap('atoll', function () { const R = AT_RW; return { along: 'v', s0: R.v0, s1: R.v1, wc: () => (R.u0 + R.u1) / 2, W: R.u1 - R.u0, H0: () => AT_H, H1: () => AT_H }; });
  wrap('frostspire', function (a) {
    const S = FS_STRIP, gen = this;
    const end = (u) => { const k = '_fsEnd' + u; if (gen[k] === undefined) { const p = areaToWorld(a, u, frostValleyV(u)); gen[k] = Math.floor(gen.col(Math.round(p[0]), Math.round(p[1])).h); } return gen[k]; };
    return { along: 'u', s0: S.u0, s1: S.u1, wc: (u) => frostValleyV(u), W: S.half * 2, H0: () => end(S.u0), H1: () => end(S.u1) };
  });
}
// no trees grow on the runways or in their approach cores at all (so no cut crowns, and the distant forest
// cards drawn by lod.js agree with the voxels)
Object.assign(WorldGen.prototype, {
  _rwZones() {
    if (this._rwZ) return this._rwZ;
    const Z = [];
    const g = this.hlGate(), A = g.air;
    if (A) { const cw = HG_SH + HG_RW_W / 2; Z.push(A.axis === 'x' ? { a: null, along: 'u', s0: A.x0, s1: A.x1, wc: () => A.z0 + cw, W: HG_AIR_W, half: HG_AIR_W / 2 + 4 } : { a: null, along: 'v', s0: A.z0, s1: A.z1, wc: () => A.x0 + cw, W: HG_AIR_W, half: HG_AIR_W / 2 + 4 }); }
    for (const a of this.areaList || []) {
      if (a.id === 'ironcoast') Z.push({ a, along: 'v', s0: IC_STRIP.v0, s1: IC_STRIP.v1, wc: () => (IC_STRIP.u0 + IC_STRIP.u1) / 2, W: 26, half: 18 });
      if (a.id === 'atoll') Z.push({ a, along: 'v', s0: AT_RW.v0, s1: AT_RW.v1, wc: () => (AT_RW.u0 + AT_RW.u1) / 2, W: 25, half: 18 });
      if (a.id === 'frostspire') Z.push({ a, along: 'u', s0: FS_STRIP.u0, s1: FS_STRIP.u1, wc: (u) => frostValleyV(u), W: 27, half: 19 });
    }
    return (this._rwZ = Z);
  },
  noTreeAt(x, z) {
    const L = this._ntL || (this._ntL = { u: 0, v: 0 });
    for (const q of this._rwZones()) {
      if (q.a) areaLocal(q.a, x, z, L); else { L.u = x; L.v = z; }
      const s = q.along === 'u' ? L.u : L.v, w = (q.along === 'u' ? L.v : L.u) - q.wc(s);
      const d = s < q.s0 ? q.s0 - s : s > q.s1 ? s - q.s1 : 0;
      if (d > APP_LEN - 60) continue;
      const core = d === 0 ? q.half : q.W / 2 + 6 + d * 0.12;
      if (Math.abs(w) < core + 3) return true;
    }
    return false;
  },
});
{
  const treeAt0 = WorldGen.prototype.treeAt;
  WorldGen.prototype.treeAt = function (gx, gz) { const t = treeAt0.call(this, gx, gz); if (t && this.noTreeAt(t.x, t.z)) return null; return t; };
}
