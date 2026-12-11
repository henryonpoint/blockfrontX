// ---------------------------------------------------------------- BX: area terrain (climate bending and landform shaping)
// Runs inside WorldGen.baseColumn. Outside every area this does nothing, so the Heartlands stay ASHLAR's world.
const _AP = { a: null, w: 0, u: 0, v: 0, cont: 0, temp: 0, hum: 0 };
const _AL = { u: 0, v: 0 };

// distance from (u,v) to an axis-aligned rectangle in area space (negative inside)
function rectDist(u, v, u0, u1, v0, v1) {
  const du = Math.max(u0 - u, 0, u - u1), dv = Math.max(v0 - v, 0, v - v1);
  if (du === 0 && dv === 0) return -Math.min(u - u0, u1 - u, v - v0, v1 - v);
  return Math.hypot(du, dv);
}

// the river of the Sun Dynasty: meanders along v at around u = 40
function dynRiverU(v) { return 40 + Math.sin(v / 130) * 26 + Math.sin(v / 47 + 1.3) * 6; }
// the Frostspire pass and reservoir valley: centre line in v
function frostValleyV(u) { return Math.sin(u / 95) * 14 + Math.sin(u / 37) * 3; }

Object.assign(WorldGen.prototype, {
  areaInit() {
    this.areas = buildAreas(this.seed);
    this.areaList = this.areas.filter((a) => !a.world && a.id !== 'heartlands');
    this.structCache = new Map();
  },
  // climate pass: returns the scratch with the bent continent, temperature and humidity
  areaPre(x, z, cont, temp, hum) {
    const P = _AP;
    P.a = null; P.w = 0; P.cont = cont; P.temp = temp; P.hum = hum;
    let best = null, bw = 0;
    const wob = this.sD.n2(x / 210 + 3.1, z / 210 - 7.7) * 70 + this.sD.n2(x / 61, z / 61) * 16;
    for (const a of this.areaList) {
      const w = areaWeight(a, x, z, wob);
      if (w > bw) { bw = w; best = a; }
    }
    // land bridges: the ground between the Heartlands and each land area never drowns completely
    for (const a of this.areaList) {
      if (a.id === 'atoll') continue;
      const L = Math.hypot(a.x, a.z), t = clamp((x * a.x + z * a.z) / (L * L), 0, 1);
      const d = Math.hypot(x - a.x * t, z - a.z * t);
      if (d < 150 && t > 0.15 && t < 0.92) {
        const k = sstep(150, 60, d + wob * 0.4) * sstep(0.15, 0.3, t) * sstep(0.92, 0.75, t);
        P.cont = Math.max(P.cont, lerp(P.cont, 0.07, k));
      }
    }
    if (!best) return P;
    areaLocal(best, x, z, _AL);
    const u = _AL.u, v = _AL.v, w = bw;
    P.a = best; P.w = w; P.u = u; P.v = v;
    const toward = (cur, tgt, k) => lerp(cur, tgt, k);
    switch (best.id) {
      case 'harbor': {
        const coast = HC.COAST + this.sD.n2(v / 160, 4.2) * 40 * sstep(HC.V1 - 40, HC.V1 + 80, Math.abs(v));
        const land = sstep(coast + 70, coast - 30, u) * 0.16 + sstep(coast - 30, coast + 70, u) * -0.4;
        P.cont = toward(P.cont, land, w); P.temp = toward(P.temp, 0.02, w); P.hum = toward(P.hum, 0.08, w);
        break;
      }
      case 'ironcoast': {
        const land = sstep(300, 210, u) * 0.18 + sstep(210, 300, u) * -0.38;
        P.cont = toward(P.cont, land, w); P.temp = toward(P.temp, -0.04, w); P.hum = toward(P.hum, 0.16, w);
        break;
      }
      case 'atoll':
        P.cont = toward(P.cont, -0.46, w); P.temp = toward(P.temp, 0.5, w); P.hum = toward(P.hum, 0.45, w);
        break;
      case 'dynasty':
        P.cont = toward(P.cont, 0.2, w); P.temp = toward(P.temp, 0.52, w); P.hum = toward(P.hum, -0.5, w);
        break;
      case 'frostspire':
        P.cont = toward(P.cont, 0.32, w); P.temp = toward(P.temp, -0.72, w); P.hum = toward(P.hum, 0.05, w);
        break;
    }
    return P;
  },
  // mountain pass: Frostspire raises the range, the others flatten theirs
  areaMM(P, mm) {
    const id = P.a.id, w = P.w;
    if (id === 'frostspire') return lerp(mm, Math.max(mm, 0.78 + 0.22 * sstep(-200, 100, P.u)), w);
    return mm * (1 - w);
  },
  // landform pass: final height and flags for the column (o.h is the natural height)
  areaShape(x, z, o, P) {
    const a = P.a, w = P.w, u = P.u, v = P.v;
    let h = o.h;
    o.urban = 0;
    switch (a.id) {
      case 'harbor': {
        const H = HC.H;
        // the city plate on its island grid, a straight quay facing the bay, two rivers cut across it
        const plate = sstep(70, 0, rectDist(u, v, HC.U0, HC.COAST, -HC.V1, HC.V1)) * w;
        const sea = sstep(HC.COAST - 2, HC.COAST + 6, u) * sstep(HC.V1 + 60, HC.V1, Math.abs(v));
        h = lerp(h, H + this.sD.n2(x / 90, z / 90) * 0.4 * (1 - plate), plate);
        if (sea > 0) h = lerp(h, Math.min(h, SEA - 8 - sstep(HC.COAST + 6, HC.COAST + 120, u) * 7), sea * w);
        const riv = Math.abs(Math.abs(v) - HC.RIV);
        const ch = sstep(HC.RW + 4, HC.RW - 2, riv) * w * sstep(HC.U0 - 260, HC.U0 - 40, u) * sstep(HC.COAST + 12, HC.COAST, u);
        if (ch > 0) { h = lerp(h, SEA - 7, ch); o.river = Math.max(o.river, ch); }
        // the colossus' island in the bay
        const sd = Math.hypot(u - HC_STATUE[0], v - HC_STATUE[1]);
        if (sd < 56) h = lerp(h, SEA + 5.6, sstep(56, 44, sd) * w);
        o.urban = plate * (1 - sea);
        o.village = Math.max(o.village, plate > 0.3 ? 1 : plate * 2);
        o.lake = 0; if (plate > 0.4 && riv > HC.RW + 4) o.river = 0;
        o.swamp *= 1 - plate;
        break;
      }
      case 'ironcoast': {
        const vw = sstep(720, 650, Math.abs(v));
        const draw = Math.max(0, 1 - Math.abs(v - 60) / 22, 1 - Math.abs(v + 210) / 18);
        const bluffU = 150 + this.sD.n2(v / 70, 9.1) * 8;
        const top = SEA + 21 + this.sD.fbm2(x / 160, z / 160, 3) * 4 - draw * 9 * sstep(bluffU - 90, bluffU, u);
        let prof;
        if (u < bluffU) prof = top;
        else if (u < bluffU + 22) { const t = (u - bluffU) / 22; prof = lerp(top, SEA + 2.2, Math.pow(t, 0.7 + draw * 0.8)) + this.sD.n2(x / 9, z / 9) * 1.4 * (1 - draw); }
        else if (u < 270) prof = SEA + 2.2 - (u - bluffU - 22) / (270 - bluffU - 22) * 4.2 + this.sD.n2(x / 23, z / 23) * 0.25;
        else prof = Math.max(SEA - 15, SEA - 2 - (u - 270) * 0.09);
        const k = w * vw;
        h = lerp(h, prof, k * sstep(-820, -700, u));
        if (u > bluffU) { o.river *= 1 - k; o.lake *= 1 - k; }
        o.beach = u > bluffU + 12 ? k : 0;
        o.cliffK = u > bluffU - 2 && u < bluffU + 22 ? k * (1 - draw) : 0;
        // the city of Kaltmark and the airstrip are levelled plates; the fields carry no wild trees
        const town = sstep(40, 0, rectDist(u, v, IC_CITY.u0, IC_CITY.u1, IC_CITY.v0, IC_CITY.v1)) * k;
        const S_ = IC_STRIP, strip = sstep(30, 0, rectDist(u, v, S_.u0 - 2, S_.u1 + 2, S_.v0, S_.v1)) * k;
        if (town > 0) h = lerp(h, IC_H, town);
        if (strip > 0) h = lerp(h, SEA + 19, strip);
        if (town > 0.2) {
          // the river through the city, held between stone quays (raised water like the reservoir)
          const ru = icRiverU(v), dr = Math.abs(u - ru);
          if (dr < 30) { const ch = sstep(30, 25, dr) * town; h = lerp(h, IC_WL - 5 + this.sD.n2(x / 13, z / 13) * 0.6, ch); if (dr < 25 && ch > 0.5) o.wl = IC_WL; }
          // the castle hill and the road that climbs it
          const hd = Math.hypot(u - IC_CASTLE.u, v - IC_CASTLE.v);
          if (hd < 120) {
            const cone = IC_CASTLE.top - Math.max(0, hd - 46) * 0.55 + this.sD.fbm2(x / 19, z / 19, 3) * 3 * sstep(48, 70, hd);
            let hh = Math.max(h, lerp(h, cone, sstep(120, 100, hd)));
            if (hd < 48) hh = IC_CASTLE.top;
            const rd = Math.abs(v - IC_CASTLE.v - 12), ramp = u > IC_CASTLE.u + 40 && u < IC_CASTLE.u + 130 && rd < 7;
            if (ramp) hh = lerp(IC_CASTLE.top, IC_H, clamp((u - IC_CASTLE.u - 44) / 84, 0, 1));
            h = hh;
          }
        }
        o.village = Math.max(o.village, Math.max(town, strip) > 0.3 ? 1 : u < bluffU - 8 ? 0.4 * k : 0);
        o.urban = Math.max(town, strip);
        // sandbars off the beach, half drowned at this tide
        if (u > 272 && u < 360) {
          const bar = Math.max(0, 1 - Math.abs(u - 300 - Math.sin(v / 90) * 9) / 10) + Math.max(0, 1 - Math.abs(u - 336 - Math.sin(v / 70 + 2) * 7) / 8) * 0.8;
          if (bar > 0) h = Math.max(h, lerp(h, SEA - 0.6 + this.sD.n2(x / 31, z / 31) * 1.1, bar * k));
        }
        // shell craters over the beach, the bluffs and the fields
        o.crater = 0;
        if (u > IC_CITY.u1 + 4 && town < 0.2) {
          const gu = Math.floor(u / 23), gv = Math.floor(v / 23);
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
            const cu = gu + i, cv = gv + j, rr = rand01(cu, cv, 811, this.seed);
            if (rr > (cu * 23 > 60 ? 0.55 : 0.3)) continue;
            const pu = (cu + 0.2 + rand01(cu, cv, 812, this.seed) * 0.6) * 23, pv = (cv + 0.2 + rand01(cu, cv, 813, this.seed) * 0.6) * 23;
            const R = 2.6 + rand01(cu, cv, 814, this.seed) * 3.6, d = Math.hypot(u - pu, v - pv) / R;
            if (d > 1.6) continue;
            if (pu > IC_STRIP.u0 - 8 && pu < IC_STRIP.u1 + 8 && pv > IC_STRIP.v0 && pv < IC_STRIP.v1) continue;
            const depth = R * 0.42 * k;
            if (d < 1) { h -= depth * (1 - d * d); o.crater = Math.max(o.crater, 1 - d * 0.6); }
            else { h += depth * 0.3 * (1 - (d - 1) / 0.6); o.crater = Math.max(o.crater, 0.4 * (1 - (d - 1) / 0.6)); }
          }
        }
        break;
      }
      case 'atoll': {
        const d = Math.hypot(u, v), ang = Math.atan2(v, u);
        const ring = 300 + this.sD.n2(ang * 1.9, 3.3) * 26;
        const dr = d - ring;
        let prof;
        if (dr > 40) prof = SEA - 6 - Math.min(26, (dr - 40) * 0.35);
        else if (dr > -50) prof = SEA - 2.6 + this.sD.n2(x / 17, z / 17) * 0.8;
        else prof = SEA - 6.5 + this.sD.n2(x / 41, z / 41) * 2.2 + sstep(-50, -80, dr) * -1;
        // motus: little islands along the ring, with passes for boats
        const motu = sstep(0.05, 0.25, this.sF.n2(ang * 3.1 + 5, d / 400)) * sstep(26, 10, Math.abs(dr + 4));
        if (motu > 0) prof = lerp(prof, SEA + 1.4 + this.sD.n2(x / 13, z / 13) * 0.9, motu);
        // the main island facing the Heartlands: airfield flats and a jungle ridge
        const mi = sstep(26, -8, rectDist(u, v, -345, -228, -250, 300) + this.sD.n2(x / 37, z / 37) * 14);
        if (mi > 0) {
          const ridge = sstep(150, 300, v) * sstep(-170, -300, u) * 30 * (0.7 + 0.3 * this.sD.n2(x / 33, z / 33));
          prof = lerp(prof, SEA + 2.6 + ridge + this.sD.n2(x / 19, z / 19) * 0.6, mi);
        }
        // a volcanic islet inside the lagoon
        const vd = Math.hypot(u - 70, v + 90);
        if (vd < 80) prof = Math.max(prof, SEA + 38 * Math.pow(sstep(80, 6, vd + this.sD.n2(x / 15, z / 15) * 9), 1.6) - 3);
        h = lerp(h, prof, w);
        const strip = sstep(14, 0, rectDist(u, v, -300, -268, -230, 160)) * w;
        if (strip > 0) h = lerp(h, SEA + 2.6, strip);
        o.urban = strip; o.village = Math.max(o.village, strip > 0.2 ? 1 : 0);
        o.island = mi; o.river = 0; o.lake = 0; o.swamp = 0;
        break;
      }
      case 'dynasty': {
        const ru = dynRiverU(v), du = u - ru;
        const vw = sstep(560, 470, Math.abs(v)) * w;
        // flat green floodplain on both banks, the river cut into it
        const flood = sstep(120, 70, Math.abs(du) + this.sD.n2(x / 60, z / 60) * 18) * vw;
        h = lerp(h, SEA + 1.4 + this.sD.n2(x / 33, z / 33) * 0.5, flood);
        const marsh = sstep(150, 60, Math.abs(v + 260)) * sstep(95, 40, Math.abs(du)) * vw;
        if (marsh > 0) h = lerp(h, SEA - 0.4 + this.sD.n2(x / 7, z / 7) * 0.7, marsh);
        const ch = sstep(30, 20, Math.abs(du)) * vw;
        if (ch > 0) { h = lerp(h, SEA - 4.2, ch); o.river = Math.max(o.river, ch); }
        // the west-bank plateau where the builders work
        const west = sstep(-70, -130, du) * vw;
        h = lerp(h, Math.max(h * 0.25 + (SEA + 8) * 0.75, SEA + 6), west * sstep(560, 300, Math.abs(v)) * (1 - flood));
        const pyr = sstep(30, 0, rectDist(u, v, -250, -90, -150, 20)) * vw;
        const tem = sstep(24, 0, rectDist(u, v, -132, -26, 108, 202)) * vw;
        const qua = sstep(50, 0, Math.hypot(u + 310, v - 120) - 60) * vw;
        if (pyr > 0) h = lerp(h, SEA + 8, pyr);
        if (tem > 0) h = lerp(h, SEA + 3, tem);
        if (qua > 0) h = lerp(h, SEA + 24 + this.sD.n2(x / 40, z / 40) * 3, qua);
        o.flood = Math.max(flood, marsh) * (1 - ch);
        o.desert *= 1 - Math.max(flood, marsh) * 0.95;
        o.mesa *= 1 - Math.max(pyr, tem, qua, flood);
        o.urban = Math.max(pyr, tem);
        o.village = Math.max(o.village, Math.max(pyr, tem, qua) > 0.3 ? 1 : 0);
        o.swamp = marsh > 0.4 ? marsh : o.swamp * (1 - vw);
        o.lake = 0;
        break;
      }
      case 'frostspire': {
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
          // an organic shoreline: the banks wander, and rise as natural slopes rather than terraces
          const dw = dv + this.sD.n2(u / 47, 3.7) * 11 + this.sD.n2(u / 13, 8.1) * 2.5 - Math.max(0, u + 120) * 0.25;
          if (dw < 60 && k > 0.6 && h < WL) o.wl = WL;
          if (dw >= 46 && dw < 95 && k > 0.6) { const bank = WL + 1 + (dw - 46) * 0.55 + this.sD.n2(x / 9, z / 9) * 1.2; if (h < bank) h = bank; }
          if (o.wl && dw >= 46) o.wl = 0;
        }
        // the fortress peak: a crag lifted above the range with a level crown
        const fd = Math.hypot(u - 70, v + 40);
        if (fd < 260) {
          const crown = SEA + 128;
          const cone = crown - Math.max(0, fd - 36) * 1.05 + this.sD.fbm2(x / 23, z / 23, 3) * 6 * sstep(36, 70, fd);
          h = Math.max(h, lerp(h, cone, w));
          if (fd < 44) { h = lerp(h, crown, sstep(44, 32, fd) * w); o.village = 1; o.urban = 1; }
        }
        // the dam crest stands on solid ground
        if (u > -275 && u < -232 && dv < 80) { o.village = 1; o.urban = Math.max(o.urban, 0.5); }
        o.lake = 0; o.river *= 1 - w; o.swamp = 0;
        break;
      }
    }
    o.h = h;
    o.area = a.id; o.aw = w; o.au = u; o.av = v;
  },
});

// ---------------------------------------------------------------- BX: area queries usable from the main thread through Game.world.gen
Object.assign(WorldGen.prototype, {
  areaDefs() { return AREAS; },
  // battle sites in world coordinates: [{ name, c: [x, z], bases: [[x, y|null, z]...], pts: [{ name, x, y|null, z }] }]
  areaBattleSites(id) {
    const a = AREA[id], L = AREA_BATTLE[id];
    if (!a || !L || a.world) return [];
    buildAreas(this.seed);
    const Y = AREA_STREET_Y[id] || null;
    const w = (u, v) => areaToWorld(a, u, v);
    return L.map((s) => ({ name: s.name, c: w(s.c[0], s.c[1]),
      bases: s.bases.map((b) => { const p = w(b[0], b[1]); return [p[0], b[2] !== undefined ? Y + b[2] : null, p[1]]; }),
      pts: s.pts.map((q) => { const p = w(q[1], q[2]); return { name: q[0], x: p[0], y: q[3] !== undefined ? Y + q[3] : null, z: p[1] }; }) }));
  },
  // the world point a new arrival in an area should face, or null
  areaLookPoint(id) { const a = AREA[id], l = AREA_LOOK[id]; if (!a || !l || a.world) return null; buildAreas(this.seed); return areaToWorld(a, l[0], l[1]); },
  // which area a point belongs to: { id, name, era, w (0..1 strength), def }
  areaInfo(x, z) {
    if (this.isMoon) return { id: 'moon', name: AREA.moon.name, era: AREA.moon.era, w: 1, def: AREA.moon };
    const r = areaAt(x, z, this.seed);
    return { id: r.id, name: r.name, era: r.area.era, w: r.id === 'heartlands' ? 1 : r.w, def: r.area };
  },
  // a good open spot of ground inside an area (world x, z), or null to use ASHLAR's own search
  areaSpawnSearch(id) {
    let base = id === 'moon' ? [0, -30] : areaSpawn(id, this.seed);
    if (!base) return null;
    const ok = (x, z) => {
      const c = this.col(x, z);
      if (c.h < SEA + 1.5 || c.river > 0.05 || c.lake > 0.05 || (c.wl && c.h < c.wl + 1)) return false;
      if (this.structTop(x, z)) return false;
      const t = this.topSolid(x, z);
      for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
        if (Math.abs(this.topSolid(x + dx, z + dz) - t) > 1.5) return false;
        if (this.structTop(x + dx, z + dz)) return false;
      }
      return true;
    };
    for (let r = 0; r < 260; r += 4) {
      const steps = Math.max(1, Math.floor((r * 6.28) / 8));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * 6.283 + r * 0.37;
        const x = Math.round(base[0] + Math.cos(a) * r), z = Math.round(base[1] + Math.sin(a) * r);
        if (ok(x, z)) return [x, z];
      }
    }
    return base;
  },
});

// ---------------------------------------------------------------- BX: area ground, colour and plants
Object.assign(WorldGen.prototype, {
  // surface stack for an area column, or null to fall back to ASHLAR's biome rules
  areaSurface(x, y, z, c, slope, talus, n1, n2) {
    const k = c.aw;
    switch (c.area) {
      case 'ironcoast': {
        if (c.beach > 0.3 && y <= SEA + 5) {
          if (slope >= 1.6) return [B.limestone, 0, 0];
          return c.au < 168 + n2 * 4 ? [B.gravel, B.sand, 3] : n1 > 0.55 ? [B.gravel, B.sand, 2] : [B.sand, B.sand, 4];
        }
        if (y < SEA - 1) return n1 > 0.4 ? [B.gravel, B.sand, 2] : [B.sand, B.sand, 4];
        if (slope >= 1.6 && y > SEA + 2) return n2 > 0.25 ? [B.stone, 0, 0] : [B.limestone, 0, 0];
        if (c.crater > 0.15) return c.crater > 0.5 || n2 > 0.2 ? [B.scorched, B.dirt, 2] : [B.dirt, B.dirt, 3];
        if (c.urban > 0.5 && c.au < IC_CITY.u1 + 10) return [B.cobble, B.dirt, 2];
        if (y > SEA + 2) return n1 < -0.6 ? [B.moss_block, B.dirt, 3] : [B.grass, B.dirt, 3];
        return null;
      }
      case 'dynasty': {
        if (y < SEA - 1) return c.river > 0.3 ? (n1 > 0.2 ? [B.mud, B.clay, 2] : [B.clay, B.clay, 2]) : [B.sand, B.sand, 3];
        if (slope >= 1.75 || (c.mesa > 0.4 && slope >= 1.1)) return [this.strata(x, y, z, c), 0, 0];
        if (c.flood > 0.55) {
          if (y <= SEA + 1) return n1 > 0.1 ? [B.mud, B.mud, 3] : [B.grass, B.mud, 3];
          return n1 + n2 * 0.4 > 1.0 ? [B.mud, B.dirt, 3] : [B.grass, B.dirt, 3];
        }
        if (c.flood > 0.2) return n1 + c.flood > 0.7 ? [B.grass, B.dirt, 2] : [B.sand, B.sandstone, 3];
        if (talus) return [B.sand, B.sandstone, 2];
        return n2 > 0.55 && n1 > 0.3 ? [B.pebbles === undefined ? B.sand : B.sand, B.pale_sandstone, 2] : [B.sand, B.sandstone, 5];
      }
      case 'atoll': {
        if (y < SEA - 1) return n1 > 0.62 ? [B.gravel, B.sand, 2] : [B.sand, B.sand, 4];
        if (c.urban > 0.5) return [B.concrete, B.sand, 2];
        if (y <= SEA + 2.5 && slope < 1.6 && !(c.island > 0.97 && n1 > -0.25 && (c.au < -300 || c.av > 170 || c.av < -240))) return [B.sand, B.sand, 4];
        if (slope >= 1.75) return [B.basalt, 0, 0];
        return null;
      }
      case 'harbor': {
        if (y < SEA - 1) return n1 > 0.3 ? [B.mud, B.gravel, 2] : [B.gravel, B.gravel, 3];
        if (c.urban > 0.5) return n2 > 0.3 ? [B.asphalt, B.concrete, 2] : [B.concrete, B.dirt, 2];
        return null;
      }
      case 'frostspire': {
        if (slope >= 1.75) return n2 > 0.35 && slope < 2.6 ? [B.packed_snow, 0, 1] : [this.strata(x, y, z, c), 0, 0];
        if (y < SEA - 1) return [B.gravel, B.gravel, 3];
        return n1 + n2 * 0.5 > 0.5 ? [B.packed_snow, B.dirt, 2] : [B.snow, B.dirt, 2];
      }
    }
    return null;
  },
  // grass and foliage colour by area (lush Normandy greens, tropical greens, bright flood fields)
  areaTints(c, g, f) {
    const w = sstep(0.25, 0.8, c.aw);
    const mix = (a, b, t) => { a[0] += (b[0] - a[0]) * t; a[1] += (b[1] - a[1]) * t; a[2] += (b[2] - a[2]) * t; };
    switch (c.area) {
      case 'ironcoast': mix(g, [104, 128, 58], w * 0.7); mix(f, [80, 104, 46], w * 0.7); break;
      case 'atoll': mix(g, [96, 140, 54], w * 0.8); mix(f, [70, 124, 44], w * 0.8); break;
      case 'dynasty': mix(g, [96, 136, 46], w * c.flood); mix(f, [84, 122, 40], w * c.flood); break;
    }
  },
  // which tree grows here: undefined keeps ASHLAR's choice, null means none
  areaTree(c, r, r2, clearing, tx, tz) {
    if (c.aw < 0.35) return undefined;
    switch (c.area) {
      case 'atoll': {
        if (c.h < SEA + 0.6) return null;
        if (c.au > -302 && c.au < -226 && c.av > -236 && c.av < 166) return r < 0.03 && c.au > -268 && c.au < -258 ? null : (c.au < -298 || c.au > -230) && r < 0.1 ? 'palm' : null;
        if (c.h < SEA + 4 && !(c.island > 0.97)) return r < 0.13 ? 'palm' : null;
        return r < (clearing < -0.25 ? 0.08 : 0.5) ? (r2 < 0.3 ? 'palm' : r2 < 0.85 ? 'jungle' : 'bigjungle') : null;
      }
      case 'dynasty': {
        if (c.flood > 0.3 && c.h > SEA + 0.8) return r < 0.035 + c.flood * 0.03 ? 'datepalm' : null;
        if (c.desert > 0.5) return r < 0.004 ? 'datepalm' : null;
        return null;
      }
      case 'ironcoast': return c.cliffK > 0 || c.beach > 0 ? null : c.village > 0.3 ? null : r < 0.006 ? 'oak' : null;
      case 'harbor': return c.urban > 0.3 ? null : undefined;
      case 'frostspire': {
        if (c.wl || c.h > SEA + 70) return null;
        if (c.au < -280 && Math.abs(c.av - frostValleyV(c.au)) < 26) return null;
        return undefined;
      }
    }
    return undefined;
  },
  // palms and jungle trees (called from growTree for the area kinds)
  growAreaTree(t, r, put, blob, trunk) {
    const { x, y, z } = t;
    if (t.kind === 'palm' || t.kind === 'datepalm') {
      // a leaning, gently curving trunk with a crown of drooping fronds
      const H = t.kind === 'palm' ? 7 + Math.floor(r() * 5) : 6 + Math.floor(r() * 4);
      const a = r() * 6.283, lean = t.kind === 'palm' ? 0.18 + r() * 0.22 : 0.06 + r() * 0.08;
      let px = x, pz = z;
      for (let k = 1; k <= H; k++) {
        const off = lean * k * k / H;
        px = Math.round(x + Math.cos(a) * off); pz = Math.round(z + Math.sin(a) * off);
        put(px, y + k, pz, B.palm_log, k < 3);
      }
      const cy = y + H + 1;
      put(px, cy, pz, B.palm_leaves);
      const nf = 7 + Math.floor(r() * 3);
      for (let f = 0; f < nf; f++) {
        const fa = (f / nf) * 6.283 + r() * 0.5, len = t.kind === 'palm' ? 4 + Math.floor(r() * 2) : 3 + Math.floor(r() * 2);
        for (let s = 1; s <= len; s++) {
          const fx = Math.round(px + Math.cos(fa) * s), fz = Math.round(pz + Math.sin(fa) * s);
          const fy = cy + (s <= 1 ? 0 : -Math.floor((s - 1) * (s - 1) / 3));
          put(fx, fy, fz, B.palm_leaves);
          if (s === len && r() < 0.6) put(fx, fy - 1, fz, B.palm_leaves);
        }
      }
      if (t.kind === 'datepalm') for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (r() < 0.5) put(px + dx, cy - 1, pz + dz, B.palm_leaves);
      return true;
    }
    if (t.kind === 'jungle' || t.kind === 'bigjungle') {
      const big = t.kind === 'bigjungle';
      const H = big ? 13 + Math.floor(r() * 6) : 8 + Math.floor(r() * 5);
      trunk(H, B.cypress_log);
      if (big) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const hh = 1 + Math.floor(r() * 3); for (let k = 0; k <= hh; k++) put(x + dx, y + k, z + dz, B.cypress_log); }
      const tiers = big ? 3 : 2;
      for (let k = 0; k < tiers; k++) {
        const ty = y + H - k * 3, rad = (big ? 4.2 : 3.0) - k * 0.4 + r() * 0.6;
        blob(x + Math.round((r() - 0.5) * 2), ty, z + Math.round((r() - 0.5) * 2), rad, 1.2, k === 0 ? B.oak_leaves : B.willow_leaves, 0.16);
      }
      blob(x, y + H + 1.2, z, big ? 3 : 2.1, 1.1, B.palm_leaves, 0.2);
      return true;
    }
    return false;
  },
});
