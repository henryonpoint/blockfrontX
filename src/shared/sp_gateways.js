// ---------------------------------------------------------------- BX: Heartlands gateways (set pieces near the home spawn)
// A small airfield (a 112 m runway, a corrugated hangar, a windsock, a control hut), a launch site (a concrete pad,
// a steel gantry, a blockhouse) and a signpost by the spawn. Their places are a pure function of the seed: the
// same search Game.findSpawn makes finds the home meadow, then the flattest nearby ground is chosen for each
// site and gently levelled, with the terrain blended back over a margin so the meadow keeps its look.
const HG_RW_L = 112, HG_RW_W = 15, HG_AIR_W = 38, HG_PAD = 11, HG_BLEND = 10;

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
      let mn = 1e9, mx = -1e9, sum = 0, n = 0;
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const c = col(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz);
        if (c.h < SEA + 2 || c.river > 0.05 || c.lake > 0.05 || c.cliff > 0.1 || c.village > 0.1) return [1e9, 0];
        mn = Math.min(mn, c.h); mx = Math.max(mx, c.h); sum += c.h; n++;
      }
      return [mx - mn, sum / n];
    };
    const near = (r, x0, z0, x1, z1, m) => r[0] < x1 + m && r[2] > x0 - m && r[1] < z1 + m && r[3] > z0 - m;
    // airfield: a runway along x or z with the apron on one side
    let air = null, best = 1e9;
    for (const R of [80, 110, 140, 175, 210]) for (let k = 0; k < 16; k++) {
      const a = k / 16 * 6.283, cx = Math.round(sp[0] + Math.cos(a) * R), cz = Math.round(sp[1] + Math.sin(a) * R);
      for (const axis of ['x', 'z']) {
        const hl = HG_RW_L / 2, hw = HG_AIR_W / 2;
        const x0 = axis === 'x' ? cx - hl : cx - hw, x1 = axis === 'x' ? cx + hl : cx + hw, z0 = axis === 'x' ? cz - hw : cz - hl, z1 = axis === 'x' ? cz + hw : cz + hl;
        if (sp[0] > x0 - 25 && sp[0] < x1 + 25 && sp[1] > z0 - 25 && sp[1] < z1 + 25) continue;
        const [spread, mean] = rate(x0, z0, x1, z1, axis === 'x' ? 10 : 4, axis === 'x' ? 4 : 10);
        const s = spread + R / 70;
        if (s < best) { best = s; air = { x0, x1, z0, z1, axis, H: Math.round(mean) }; }
      }
    }
    // launch site: a square pad clear of the airfield and the spawn
    let pad = null; best = 1e9;
    for (const R of [55, 80, 105, 135, 165]) for (let k = 0; k < 16; k++) {
      const a = k / 16 * 6.283 + 0.2, cx = Math.round(sp[0] + Math.cos(a) * R), cz = Math.round(sp[1] + Math.sin(a) * R);
      const x0 = cx - 20, x1 = cx + 20, z0 = cz - 20, z1 = cz + 20;
      if (air && near([x0, z0, x1, z1], air.x0, air.z0, air.x1, air.z1, 14)) continue;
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
    if (a) info.runway = a.axis === 'x' ? { from: [a.x0 + 4, a.H + 1, a.z0 + HG_RW_W / 2], to: [a.x1 - 4, a.H + 1, a.z0 + HG_RW_W / 2], len: HG_RW_L } : { from: [a.x0 + HG_RW_W / 2, a.H + 1, a.z0 + 4], to: [a.x0 + HG_RW_W / 2, a.H + 1, a.z1 - 4], len: HG_RW_L };
    if (g.pad) info.pad = [g.pad.cx + 0.5, g.pad.H + 1, g.pad.cz + 0.5];
    return info;
  },
  stamp_heartlands(a, blocks, x0, z0, cols) {
    const g = this.hlGate(), A = g.air, P = g.pad, S = g.sign, M = HG_BLEND;
    const hitA = A && x0 + 16 > A.x0 - M && x0 < A.x1 + M && z0 + 16 > A.z0 - M && z0 < A.z1 + M;
    const hitP = P && x0 + 16 > P.x0 - M && x0 < P.x1 + M && z0 + 16 > P.z0 - M && z0 < P.z1 + M;
    const hitS = S.x >= x0 - 1 && S.x < x0 + 17 && S.z >= z0 - 1 && S.z < z0 + 17;
    if (!hitA && !hitP && !hitS) return;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const x = x0 + lx, z = z0 + lz, c = cols[(lz + 4) * 24 + lx + 4];
      const set = (y, id) => { if (y > 0 && y < WORLD_H) blocks[bidx(lx, y, lz)] = id; };
      if (hitA) this._hgSite(set, x, z, c, A.x0, A.z0, A.x1, A.z1, A.H, (y) => this._hgAir(set, x, z, A));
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
    if (w < HG_RW_W) {
      // runway: concrete, a dashed centre line, threshold bars, edge lamps
      let id = B.concrete;
      if (w === 7 && ((s >> 2) & 1) === 0 && s > 10 && s < HG_RW_L - 10) id = B.paint;
      if ((s < 6 || s > HG_RW_L - 6) && w % 3 === 1) id = B.paint;
      set(H, id); set(H - 1, B.concrete);
      if ((w === 0 || w === HG_RW_W - 1) && s % 12 === 0) set(H + 1, B.lamp);
      // windsock by the far threshold
      return;
    }
    set(H, (w === HG_RW_W + 1 && s % 6 < 3) ? B.paint : B.concrete); set(H - 1, B.concrete);
    // hangar: an arched corrugated roof open toward the runway
    const ds = s - 52, hw = w - HG_RW_W;
    if (Math.abs(ds) <= 10 && hw >= 6 && hw <= 22) {
      for (let y = H + 1; y <= H + 11; y++) {
        const dd = Math.hypot(ds, (y - H) * 1.1);
        let id = 0;
        if (dd >= 9 && dd < 10.2) id = B.corrugated;
        if (hw === 22 && dd < 10.2) id = (Math.abs(ds) <= 1 && y <= H + 2) ? 0 : B.corrugated;
        if (hw === 6 && dd >= 9 && dd < 10.2 && y > H + 7) id = B.steel_beam;
        set(y, id);
      }
      if (hw === 21 && ds === 4) set(H + 1, B.lamp);
      return;
    }
    // control hut with windows and a lamp on the roof
    const hs = s - 18;
    if (hs >= 0 && hs <= 5 && hw >= 10 && hw <= 15) {
      const edge = hs === 0 || hs === 5 || hw === 10 || hw === 15;
      for (let y = H + 1; y <= H + 4; y++) set(y, edge ? (y === H + 3 && !(hs % 5 === 0 && hw % 5 === 0) ? B.glass : (hw === 10 && hs === 2 && y <= H + 2 ? 0 : B.oak_planks)) : 0);
      set(H + 5, B.oak_planks);
      if (hs === 2 && hw === 12) set(H + 6, B.lamp);
      return;
    }
    // windsock: a steel mast with a red and white sleeve
    if (hs === -10 && hw === 2) { for (let y = H + 1; y <= H + 6; y++) set(y, B.steel_beam); set(H + 7, B.lamp); }
    if (hs >= -9 && hs <= -7 && hw === 2) set(H + 6, hs === -8 ? B.paint : B.container_red);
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
    if (!(this.features && this.features.world === 'moon')) this.stamp_heartlands(null, blocks, cx * 16, cz * 16, cols);
  };
}
