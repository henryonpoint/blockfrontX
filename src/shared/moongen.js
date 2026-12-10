// ---------------------------------------------------------------- BX: the Moon (a separate world: WorldGen with features.world === 'moon')
// Grey regolith crater fields around Selene Base. Craters come in four sizes on jittered grids, each a bowl with a
// raised rim (big ones carry a central peak and terraced walls). The ground never drops to sea level, so no water forms.
// Everything is a pure function of (seed, x, z), like the Earth generator.
const MOON_H = SEA + 48;
const MOON_FLAT = 240; // radius of the graded base plateau

Object.assign(WorldGen.prototype, {
  moonInit() {
    this.isMoon = true;
    // instance methods shadow the Earth versions
    this.baseColumn = this.moonBaseColumn; this.column = this.moonColumn; this.generate = this.moonGenerate;
    this.biomeOf = () => BIOME.MESA; this.treeAt = () => null; this.villageAt = () => null; this.villageSite = () => null;
    this.tintsFor = this.moonTints; this.structTop = this.moonTop; this.snowLine = () => 9999;
    this.cliffAmount = () => 0; this.ravineAt = () => null;
    this.areaList = [];
  },
  // craters of one size class: returns the height offset at (x, z) and a freshness weight for glassy floors
  moonCraters(x, z, S, prob, depthK, out) {
    const gx = Math.floor(x / S), gz = Math.floor(z / S);
    let dh = 0, fresh = 0, floor = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = gx + i, cz = gz + j;
      const r0 = rand01(cx, cz, S, this.seed + 701);
      if (r0 > prob) continue;
      const px = (cx + 0.15 + rand01(cx, cz, S, this.seed + 702) * 0.7) * S, pz = (cz + 0.15 + rand01(cx, cz, S, this.seed + 703) * 0.7) * S;
      const R = S * (0.16 + Math.pow(rand01(cx, cz, S, this.seed + 704), 1.6) * 0.3);
      // keep the base plateau clear of all but the smallest pits
      if (S > 30 && Math.hypot(px, pz) < MOON_FLAT + R * 1.4) continue;
      const d = Math.hypot(x - px, z - pz) / R;
      if (d > 1.7) continue;
      const age = rand01(cx, cz, S, this.seed + 705);
      const depth = R * depthK * (0.55 + 0.45 * age);
      let h;
      if (d < 1) {
        // bowl, flatter floor on big craters, gentle terraces on the inner wall
        const flat = S > 150 ? 0.42 : 0.12;
        const t = Math.max(0, (d - flat) / (1 - flat));
        h = -depth * (1 - t * t);
        if (S > 150) h += Math.floor(t * 4) * depth * 0.035 * Math.sin(t * 9.4) * 0.6;
        if (S > 150 && d < 0.2) h += depth * 0.5 * Math.pow(1 - d / 0.2, 1.5);
        floor = Math.max(floor, 1 - d);
      } else {
        const t = (d - 1) / 0.7;
        h = depth * 0.36 * Math.pow(1 - t, 2.2) * (1 + this.sD.n2(x / 9, z / 9) * 0.25);
      }
      // softened by age: old craters are shallow and rounded
      h *= 0.45 + 0.55 * age;
      dh += h;
      if (age > 0.72) fresh = Math.max(fresh, (1 - Math.min(1, Math.abs(d - 0.92) / 0.5)) * (age - 0.72) * 3.5);
    }
    out.f = Math.max(out.f, fresh); out.fl = Math.max(out.fl, floor);
    return dh;
  },
  moonBaseColumn(x, z, o) {
    const r = Math.hypot(x, z);
    const big = this.sC.fbm2(x / 1300, z / 1300, 4, 0.5);
    const mare = sstep(0.05, 0.35, this.sW.fbm2(x / 1800 + 4, z / 1800 - 3, 3, 0.5));
    let h = MOON_H + big * 22 * (1 - mare * 0.7) + this.sH.fbm2(x / 160, z / 160, 3) * 3.5 * (1 - mare * 0.5) + this.sH.n2(x / 31, z / 31) * 0.8;
    // highland massifs far from the base
    const hl = Math.pow(Math.max(0, erodedRidge(x / 700, z / 700, 4, this.seed + 77) - 0.35), 1.4) * 70 * (1 - mare) * sstep(500, 900, r);
    h += hl;
    const cr = { f: 0, fl: 0 };
    h += this.moonCraters(x, z, 520, 0.55, 0.2, cr);
    h += this.moonCraters(x, z, 170, 0.6, 0.22, cr);
    h += this.moonCraters(x, z, 56, 0.55, 0.24, cr);
    h += this.moonCraters(x, z, 19, 0.35, 0.26, cr);
    // the base plateau is graded flat, with a soft berm where the bulldozers pushed the regolith
    const flat = sstep(MOON_FLAT + 70, MOON_FLAT - 20, r);
    h = lerp(h, MOON_H + this.sD.n2(x / 70, z / 70) * 0.4, flat);
    h += Math.max(0, 1 - Math.abs(r - MOON_FLAT - 30) / 18) * 2.2 * (1 - flat);
    // the helium mine pit
    const md = Math.hypot(x + 110, z - 130);
    if (md < 52) h = Math.min(h, MOON_H - Math.floor((52 - md) / 7) * 3);
    o.h = Math.max(SEA + 6, h);
    o.cont = 0.3; o.temp = 0; o.hum = -1; o.mm = hl > 3 ? 0.5 : 0; o.desert = 0; o.mesa = 0; o.swamp = 0; o.lake = 0; o.river = 0; o.valley = 0; o.rn = 1;
    o.village = flat > 0.5 ? 1 : 0; o.area = 'moon'; o.aw = 1; o.au = x; o.av = z; o.urban = flat; o.wl = 0; o.flood = 0; o.beach = 0; o.island = 0; o.cliffK = 0;
    o.moon = 1; o.fresh = cr.f; o.mare = mare; o.crFloor = cr.fl;
    return o;
  },
  moonColumn(x, z, o = {}) { this.moonBaseColumn(x, z, o); o.biome = BIOME.MESA; return o; },
  moonTints() { return [[128, 128, 128], [128, 128, 128]]; },
  moonGenerate(cx, cz) {
    const blocks = new Uint16Array(CHUNK * CHUNK * WORLD_H);
    const biomes = new Uint8Array(256).fill(BIOME.MESA);
    const x0 = cx * 16, z0 = cz * 16;
    const cols = new Array(24 * 24);
    for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) cols[j * 24 + i] = this.col(x0 + i - 4, z0 + j - 4);
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const x = x0 + lx, z = z0 + lz, ci = (lz + 4) * 24 + lx + 4, c = cols[ci];
      const top = Math.floor(c.h);
      let slope = 0;
      for (const d of [1, -1, 24, -24]) slope = Math.max(slope, Math.abs(Math.floor(cols[ci + d].h) - top));
      const n = this.sD.n2(x / 6.1, z / 6.1);
      let skin = B.regolith, depth = 3;
      if (slope >= 3 || (slope >= 2 && n > 0.2)) { skin = B.lunar_rock; depth = 0; }
      if (c.fresh > 0.35 && n > -0.2) skin = B.impact_glass;
      if (c.mare > 0.6 && n > 0.45 && slope < 2) skin = B.lunar_rock;
      for (let y = 1; y <= top; y++) {
        const dd = top - y;
        let id = dd === 0 ? skin : dd <= depth ? B.regolith : B.lunar_rock;
        if (dd > 20 && this.sK.n3(x / 19, y / 13, z / 19) > 0.55) id = B.basalt;
        blocks[bidx(lx, y, lz)] = id;
      }
    }
    // scattered blocks of ejecta, fewer on the graded plateau
    for (let gz = Math.floor((z0 - 4) / 7); gz <= Math.floor((z0 + 19) / 7); gz++) for (let gx = Math.floor((x0 - 4) / 7); gx <= Math.floor((x0 + 19) / 7); gx++) {
      const r = rand01(gx, gz, 61, this.seed);
      const bx = gx * 7 + Math.floor(rand01(gx, gz, 62, this.seed) * 6), bz = gz * 7 + Math.floor(rand01(gx, gz, 63, this.seed) * 6);
      const c = this.col(bx, bz);
      if (r > (c.urban > 0.5 ? 0.02 : 0.16 + c.fresh * 0.3)) continue;
      const rad = 0.6 + Math.pow(rand01(gx, gz, 64, this.seed), 3) * 2.6, by = Math.floor(c.h), ir = Math.ceil(rad);
      for (let dy = -1; dy <= ir; dy++) for (let dz = -ir; dz <= ir; dz++) for (let dx = -ir; dx <= ir; dx++) {
        const lx = bx + dx - x0, lz = bz + dz - z0;
        if (lx < 0 || lx > 15 || lz < 0 || lz > 15) continue;
        if (Math.hypot(dx, dy * 1.3, dz) < rad - rand01(bx + dx, by + dy, bz + dz, 65) * 0.5) blocks[bidx(lx, by + 1 + dy, lz)] = rad > 2 && dy > 0 && rand01(bx + dx, dy, bz + dz, 66) < 0.3 ? B.regolith : B.lunar_rock;
      }
    }
    this.stamp_moon(AREA.moon, blocks, x0, z0, cols);
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) blocks[bidx(lx, 0, lz)] = B.bedrock;
    return { blocks, biomes };
  },

  // ------------------------------------------------------------ Selene Base
  moonPlan() {
    if (this._moonPlan) return this._moonPlan;
    const H = MOON_H;
    const domes = [
      { x: 0, z: 0, r: 19, name: 'hub' }, { x: 64, z: 6, r: 12 }, { x: -58, z: 22, r: 13 }, { x: 8, z: -66, r: 11 }, { x: -14, z: 70, r: 12 }, { x: 70, z: 74, r: 9 },
    ];
    // tubes run along the axes between domes (an L where needed)
    const tubes = [];
    const link = (a, b) => {
      const A = domes[a], Bd = domes[b];
      if (A.z === Bd.z || Math.abs(A.z - Bd.z) < 4) tubes.push({ ax: 'x', c: Math.round((A.z + Bd.z) / 2), a0: Math.min(A.x, Bd.x), a1: Math.max(A.x, Bd.x) });
      else if (Math.abs(A.x - Bd.x) < 4) tubes.push({ ax: 'z', c: Math.round((A.x + Bd.x) / 2), a0: Math.min(A.z, Bd.z), a1: Math.max(A.z, Bd.z) });
      else { tubes.push({ ax: 'x', c: A.z, a0: Math.min(A.x, Bd.x), a1: Math.max(A.x, Bd.x) + 3 }); tubes.push({ ax: 'z', c: Bd.x, a0: Math.min(A.z, Bd.z), a1: Math.max(A.z, Bd.z) }); }
    };
    link(0, 1); link(0, 2); link(0, 3); link(0, 4); link(1, 5);
    const pads = [{ x: 128, z: -58, r: 15 }, { x: 140, z: 30, r: 15 }, { x: 118, z: 118, r: 11 }];
    this._moonPlan = { H, domes, tubes, pads, solar: { x0: -190, x1: -86, z0: -150, z1: -40 }, mine: { x: -110, z: 130, r: 52 }, rail: { z: -132, x0: 30, x1: 420 } };
    return this._moonPlan;
  },
  moonStructColumn(x, z, set, get, c) {
    const P = this.moonPlan(), H = P.H;
    const top = Math.floor(c.h);
    // pads: concrete disc, painted ring and cross, lamps on the rim
    for (const p of P.pads) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > p.r + 1) continue;
      for (let y = top + 1; y <= H + 6; y++) set(y, 0);
      for (let y = H - 2; y <= H; y++) set(y, B.concrete);
      const ring = Math.abs(d - (p.r - 2.5)) < 0.7, cross = (Math.abs(x - p.x) <= 1 && Math.abs(z - p.z) < 6) || (Math.abs(z - p.z) <= 1 && Math.abs(x - p.x) < 6);
      if (ring || cross) set(H, B.paint);
      if (d > p.r - 0.8 && (Math.round(Math.atan2(z - p.z, x - p.x) * 8 / Math.PI) & 1) === 0 && Math.abs(d - p.r) < 0.5) set(H + 1, B.lamp);
      return;
    }
    // solar field: rows of panels on posts, tilted toward the low sun by stepping
    const S = P.solar;
    if (x >= S.x0 && x <= S.x1 && z >= S.z0 && z <= S.z1) {
      const rz = ((z - S.z0) % 9 + 9) % 9, cxm = ((x - S.x0) % 26 + 26) % 26;
      if (cxm < 24 && rz < 5) {
        const y = H + 1 + (rz >> 1);
        set(y + 1, B.solar_panel);
        if (rz === 2 && (cxm % 6) === 0) for (let k = H + 1; k <= y; k++) set(k, B.steel_beam);
      }
      if (rz === 7 && cxm < 25 && (cxm & 1) === 0) set(H + 1, B.hull_panel);
      return;
    }
    // the mine: terraced pit with a gantry, a conveyor to the processing hall
    const M = P.mine, md = Math.hypot(x - M.x, z - M.z);
    if (md < M.r + 2) {
      if (Math.abs(x - M.x) <= 1 && md < M.r * 0.9) for (let y = top + 1; y <= H + 16; y++) set(y, y === H + 16 || y % 4 === 0 ? B.steel_beam : 0);
      if (Math.abs(x - M.x) <= 3 && Math.abs(z - M.z) <= 3 && (Math.abs(x - M.x) === 3 || Math.abs(z - M.z) === 3)) for (let y = top + 1; y <= H + 18; y++) set(y, B.steel_beam);
      if (Math.abs(x - M.x) <= 3 && Math.abs(z - M.z) <= 3) set(H + 18, B.steel_beam);
      if (md > M.r - 1.5 && md < M.r + 0.5) { set(top + 1, B.steel_beam); if ((Math.round(md * 9 + x) & 7) === 0) { set(top + 2, B.steel_beam); set(top + 3, B.lamp); } }
    }
    if (Math.abs(z - M.z) <= 1 && x > M.x && x < M.x + 86) {
      const y = H + 4 + Math.round(Math.max(0, M.r - (x - M.x)) * 0);
      set(y, B.corrugated);
      if (Math.abs(z - M.z) === 1 && x % 12 === 0) for (let k = top + 1; k < y; k++) set(k, B.steel_beam);
    }
    if (x >= M.x + 84 && x <= M.x + 112 && z >= M.z - 12 && z <= M.z + 12) {
      const edge = x === M.x + 84 || x === M.x + 112 || z === M.z - 12 || z === M.z + 12;
      for (let y = H + 1; y <= H + 9; y++) set(y, edge ? (y <= H + 3 && Math.abs(z - M.z) <= 1 && x === M.x + 84 ? 0 : B.hull_panel) : 0);
      set(H + 10, B.hull_panel); set(H, B.concrete);
      if (!edge && (x - M.x) % 7 === 0 && (z - M.z) % 7 === 0) set(H + 9, B.lamp);
      if (x === M.x + 98 && Math.abs(z - M.z) <= 2) for (let y = H + 10; y <= H + 22; y++) set(y, B.steel_beam);
    }
    // launch rail on pylons: climbs from the pad apron toward the horizon
    const R = P.rail;
    if (x >= R.x0 && x <= R.x1 && Math.abs(z - R.z) <= 3) {
      const t = (x - R.x0) / (R.x1 - R.x0), ry = Math.round(H + 3 + t * t * 46);
      if (Math.abs(z - R.z) <= 1) { set(ry, B.steel_beam); if (z === R.z) set(ry + 1, B.hull_panel); }
      if (Math.abs(z - R.z) === 3 && x % 24 === 0) for (let y = top + 1; y < ry; y++) set(y, B.steel_beam);
      if (Math.abs(z - R.z) >= 2 && x % 24 === 0) { set(ry, B.steel_beam); if (x % 48 === 0) set(ry + 1, B.lamp); }
      if (Math.abs(z - R.z) === 3 && x % 24 === 12 && x < R.x0 + 40) set(top + 1, B.lamp);
    }
    // tubes and domes
    let inTube = false;
    for (const tb of P.tubes) {
      const along = tb.ax === 'x' ? x : z, off = (tb.ax === 'x' ? z : x) - tb.c;
      if (along < tb.a0 || along > tb.a1 || Math.abs(off) > 4) continue;
      inTube = true;
      for (let y = H - 1; y <= H + 6; y++) {
        const dy = y - (H + 2.5), rr = Math.hypot(off, dy);
        if (y <= H) set(y, Math.abs(off) <= 3 ? B.concrete : B.hull_panel);
        else if (rr < 3.4) { if (!this.moonInDome(x, z, y, P)) set(y, 0); }
        else if (rr < 4.5) set(y, dy > 2.4 && Math.abs(off) <= 1 ? B.glass : ((along % 8 + 8) % 8 === 0 ? B.steel_beam : B.hull_panel));
      }
      if (off === 0 && (along % 10 + 10) % 10 === 5) set(H + 6, B.lamp);
    }
    for (const dm of P.domes) {
      const dx = x - dm.x, dz = z - dm.z, d = Math.hypot(dx, dz);
      if (d > dm.r + 0.6) continue;
      const ang = Math.atan2(dz, dx);
      const rib = Math.abs(((ang * 8 / Math.PI) % 1 + 1) % 1 - 0.5) > 0.44;
      set(H, d < dm.r - 2 ? (((Math.floor(dx / 3) + Math.floor(dz / 3)) & 1) ? B.concrete : B.stone_bricks) : B.hull_panel);
      for (let y = H + 1; y <= H + dm.r + 1; y++) {
        const dd = Math.hypot(d, y - H);
        if (dd < dm.r - 0.6) { if (get(y) !== 0 && !inTube) set(y, 0); continue; }
        if (dd > dm.r + 0.6) continue;
        const ringY = y - H;
        // doors where tubes meet the dome
        const tubeHere = P.tubes.some((tb) => { const along = tb.ax === 'x' ? x : z, off = (tb.ax === 'x' ? z : x) - tb.c; return along >= tb.a0 && along <= tb.a1 && Math.abs(off) <= 2 && ringY <= 5; });
        if (tubeHere) { set(y, 0); continue; }
        const airlock = dm.name === 'hub' && dz < -dm.r + 3 && Math.abs(dx) <= 1 && ringY <= 3;
        if (airlock) { set(y, 0); continue; }
        set(y, ringY <= 2 ? B.hull_panel : rib || (ringY % 6 === 0) ? B.steel_beam : B.glass);
      }
      // a garden ring and lamps inside the hub
      if (d < dm.r - 3 && d > dm.r - 7 && dm.name === 'hub') { set(H, B.dirt); set(H + 1, (Math.round(ang * 30) & 3) === 0 ? B.lamp : 0); }
      if (dm.name === 'hub' && d < 2.5) for (let y = H + 1; y <= H + 6; y++) set(y, y === H + 6 ? B.lamp : B.steel_beam);
    }
  },
  moonInDome(x, z, y, P) { for (const dm of P.domes) if (Math.hypot(x - dm.x, y - P.H, z - dm.z) < dm.r - 0.6) return true; return false; },
  stamp_moon(a, blocks, x0, z0, cols) {
    if (x0 > 440 || x0 + 16 < -260 || z0 > 230 || z0 + 16 < -200) return;
    let lx = 0, lz = 0;
    const set = (y, id) => { if (y > 0 && y < WORLD_H) blocks[bidx(lx, y, lz)] = id; };
    const get = (y) => (y > 0 && y < WORLD_H ? blocks[bidx(lx, y, lz)] : 0);
    for (lz = 0; lz < 16; lz++) for (lx = 0; lx < 16; lx++) this.moonStructColumn(x0 + lx, z0 + lz, set, get, cols[(lz + 4) * 24 + lx + 4]);
  },
  moonTop(x, z) {
    const P = this.moonPlan();
    for (const dm of P.domes) { const d = Math.hypot(x - dm.x, z - dm.z); if (d < dm.r) return { h: P.H + Math.sqrt(dm.r * dm.r - d * d), layer: LAYER.glass_curtain }; }
    const R = P.rail;
    if (x >= R.x0 && x <= R.x1 && Math.abs(z - R.z) <= 1) { const t = (x - R.x0) / (R.x1 - R.x0); return { h: P.H + 4 + t * t * 46, layer: LAYER.steel_beam }; }
    const M = P.mine;
    if (x >= M.x + 84 && x <= M.x + 112 && Math.abs(z - M.z) <= 12) return { h: P.H + 11, layer: LAYER.hull_panel };
    return null;
  },
});
