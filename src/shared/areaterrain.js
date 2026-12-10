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
        const coast = 175 + this.sD.n2(v / 160, 4.2) * 40 * sstep(380, 520, Math.abs(v));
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
        const H = SEA + 4;
        // the city plate with a straight quay facing the bay
        const plate = sstep(60, 0, rectDist(u, v, -440, 180, -440, 440)) * w;
        const sea = sstep(178, 186, u) * sstep(470, 420, Math.abs(v));
        h = lerp(h, H + this.sD.n2(x / 90, z / 90) * 0.4 * (1 - plate), plate);
        if (sea > 0) h = lerp(h, Math.min(h, SEA - 7 - sstep(186, 260, u) * 6), sea * w);
        // a canal river crossing the city to the bay
        const rv = Math.abs(v - 150 - Math.sin(u / 160) * 18);
        if (u > -520 && u < 186) {
          const ch = sstep(16, 13, rv) * w * sstep(-520, -440, u);
          if (ch > 0) { h = lerp(h, SEA - 4.5, ch); o.river = Math.max(o.river, ch); }
        }
        o.urban = plate * (1 - sea);
        o.village = Math.max(o.village, plate > 0.3 ? 1 : plate * 2);
        o.lake = 0; if (plate > 0.4 && rv > 16) o.river = 0;
        o.swamp *= 1 - plate;
        break;
      }
      case 'ironcoast': {
        const vw = sstep(470, 400, Math.abs(v));
        const draw = Math.max(0, 1 - Math.abs(v - 60) / 22, 1 - Math.abs(v + 210) / 18);
        const bluffU = 150 + this.sD.n2(v / 70, 9.1) * 8;
        const top = SEA + 21 + this.sD.fbm2(x / 160, z / 160, 3) * 4 - draw * 9 * sstep(bluffU - 90, bluffU, u);
        let prof;
        if (u < bluffU) prof = top;
        else if (u < bluffU + 22) { const t = (u - bluffU) / 22; prof = lerp(top, SEA + 2.2, Math.pow(t, 0.7 + draw * 0.8)) + this.sD.n2(x / 9, z / 9) * 1.4 * (1 - draw); }
        else if (u < 270) prof = SEA + 2.2 - (u - bluffU - 22) / (270 - bluffU - 22) * 4.2 + this.sD.n2(x / 23, z / 23) * 0.25;
        else prof = Math.max(SEA - 15, SEA - 2 - (u - 270) * 0.09);
        const k = w * vw;
        h = lerp(h, prof, k * sstep(-480, -300, u));
        if (u > bluffU) { o.river *= 1 - k; o.lake *= 1 - k; }
        o.beach = u > bluffU + 12 ? k : 0;
        o.cliffK = u > bluffU - 2 && u < bluffU + 22 ? k * (1 - draw) : 0;
        // town and airstrip are levelled plates; the fields carry no wild trees
        const town = sstep(40, 0, Math.hypot(u + 170, v - 140) - 90) * k;
        const strip = sstep(30, 0, rectDist(u, v, -290, -230, -420, -40)) * k;
        if (town > 0) h = lerp(h, SEA + 20, town);
        if (strip > 0) h = lerp(h, SEA + 19, strip);
        o.village = Math.max(o.village, Math.max(town, strip) > 0.3 ? 1 : u < bluffU - 8 ? 0.4 * k : 0);
        o.urban = Math.max(town, strip);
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
        const tem = sstep(24, 0, rectDist(u, v, -95, -40, 95, 215)) * vw;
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
          const floor = SEA + 18 + Math.max(0, u + 130) * 0.55 + this.sD.n2(x / 29, z / 29) * 1.2;
          const prof = floor + Math.max(0, dv - 46) * 1.25;
          const k = along * w;
          if (prof < h) h = lerp(h, prof, k);
          const WL = SEA + 44;
          if (dv < 72 && k > 0.6) {
            if (h < WL) o.wl = WL;
            else if (dv > 50 && h < WL + 3) h = WL + 3;
          }
          if (dv >= 50 && dv < 90 && h < WL + 3 && k > 0.6) h = WL + 3;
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
