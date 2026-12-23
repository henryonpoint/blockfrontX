// ================================================================ BX: people, the bodies
/*
  The look: an animated film hero. A large head with big eyes and strong brows, styled hair, broad shoulders, thick boots
  and bulky, clean gear (PH_S is how much larger than life the heads are). Every limb, torso and head is one continuous skin lofted from cross-sections taken from real
  proportions, with folds in the cloth, sculpted faces, separate fingers and fitted gear. Fine detail (eyes, brows,
  lips, stubble, pores, weave, wrinkles, camouflage, hair strands, webbing) is drawn per pixel by G_PEOPLE_FRAG from the
  rest pose position, so it stays sharp up close and costs no geometry.
  Detail levels: 0 close (under about 9 m), 1 middle, 2 far and shadows. PeopleModels.build(era, team, variant, lod).
*/
// what a surface is made of; the vertex stores it as a negative texture layer (-2 - kind)
const PK = { skin: 0, cloth: 1, camo: 2, leather: 3, hair: 4, web: 5, metal: 6, shell: 7, patch: 8, bronze: 9, knit: 10, visor: 11, suit: 12 };

const PH_S = 1.34, PH_W = 1.09, PH_SF = 1.4, PH_WF = 1.15, PH_D = 0.024, PH_C = 1.552;   // head size, and the height it grows from
class PeopleBuilder extends ModelBuilder {
  vert(p, n, u, v, o) {
    if (o.kind === undefined) return super.vert(p, n, u, v, o);
    const i = super.vert(p, n, o.keepUv ? u : o.a || 0, o.keepUv ? v : o.b || 0, o);
    this.mat[i * 4] = -2 - o.kind;
    if (o.wf) { const w = o.wf(p); this.bone[i * 4] = w[0]; this.bone[i * 4 + 1] = w[1]; this.bone[i * 4 + 2] = w[2]; }
    return i;
  }
  // a sheet of points rows[j][i] with smooth normals; wrap joins the last column to the first
  sheet(rows, o, wrap = true, flip = false) {
    const R = rows.length, C = rows[0].length, N = rows.map((r) => r.map(() => [0, 0, 0]));
    const add = (n, f) => { n[0] += f[0]; n[1] += f[1]; n[2] += f[2]; };
    const cols = wrap ? C : C - 1;
    for (let j = 0; j < R - 1; j++) for (let i = 0; i < cols; i++) {
      const k = (i + 1) % C, a = rows[j][i], b = rows[j][k], c = rows[j + 1][k], d = rows[j + 1][i];
      const f = v3cross(v3sub(c, a), v3sub(d, b)); if (flip) { f[0] = -f[0]; f[1] = -f[1]; f[2] = -f[2]; }
      add(N[j][i], f); add(N[j][k], f); add(N[j + 1][k], f); add(N[j + 1][i], f);
    }
    // a row that has shrunk to a point shares one normal
    for (const j of [0, R - 1]) { const r = rows[j]; if (wrap && v3len(v3sub(r[0], r[C >> 1])) < 1e-4) { const s = [0, 0, 0]; for (const n of N[j]) add(s, n); for (const n of N[j]) { n[0] = s[0]; n[1] = s[1]; n[2] = s[2]; } } }
    const id = rows.map((r, j) => { const out = r.map((p, i) => this.vert(p, v3norm(N[j][i]), i / C, j / (R - 1), o)); if (wrap) out.push(this.vert(r[0], v3norm(N[j][0]), 1, j / (R - 1), o)); return out; });
    for (let j = 0; j < R - 1; j++) for (let i = 0; i < cols; i++) { if (flip) this.quadIdx(id[j][i], id[j + 1][i], id[j + 1][i + 1], id[j][i + 1]); else this.quadIdx(id[j][i], id[j][i + 1], id[j + 1][i + 1], id[j + 1][i]); }
  }
  // a block with rounded edges (pouches, packs, plates); n: steps across each face
  rbox(c, h, r, o, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], n = 3) {
    r = Math.min(r, h[0], h[1], h[2]);
    const X = (l) => [0, 1, 2].map((k) => axes[0][k] * l[0] + axes[1][k] * l[1] + axes[2][k] * l[2]);
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, sg = f & 1 ? 1 : -1, u = (ax + 1) % 3, v = (ax + 2) % 3, id = [];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        // the corners take the first and last step, the flat takes the middle
        const at = (k, H) => (k === 0 ? -H : k === n ? H : (n === 2 ? 0 : lerp(-(H - r), H - r, (k - 1) / (n - 2))));
        const l = [0, 0, 0]; l[ax] = sg * h[ax]; l[u] = at(i, h[u]); l[v] = at(j, h[v]);
        const inn = [0, 1, 2].map((k) => clamp(l[k], -(h[k] - r), h[k] - r)); let d = v3sub(l, inn); d = v3norm(d);
        const p = v3add(inn, v3mul(d, r)); id.push(this.vert(v3add(c, X(p)), v3norm(X(d)), i / n, j / n, o));
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; if (sg > 0) this.quadIdx(id[a], id[a + 1], id[a + n + 2], id[a + n + 1]); else this.quadIdx(id[a], id[a + n + 1], id[a + n + 2], id[a + 1]); }
    }
  }
}

// a smooth curve through rows of numbers keyed by their first column; it never overshoots the rows it joins
function splineRows(R) {
  const n = R.length, w = R[0].length, M = R.map((r) => r.map(() => 0));
  for (let k = 1; k < w; k++) for (let i = 1; i < n - 1; i++) { const d0 = (R[i][k] - R[i - 1][k]) / (R[i][0] - R[i - 1][0]), d1 = (R[i + 1][k] - R[i][k]) / (R[i + 1][0] - R[i][0]); M[i][k] = d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); }
  for (let k = 1; k < w; k++) { M[0][k] = (R[1][k] - R[0][k]) / (R[1][0] - R[0][0]); M[n - 1][k] = (R[n - 1][k] - R[n - 2][k]) / (R[n - 1][0] - R[n - 2][0]); }
  return (x) => { let i = 0; while (i < n - 2 && x > R[i + 1][0]) i++; const a = R[i], b = R[i + 1], h = b[0] - a[0], t = clamp((x - a[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t; return a.map((v, k) => (k ? v * (2 * t3 - 3 * t2 + 1) + M[i][k] * h * (t3 - 2 * t2 + t) + b[k] * (3 * t2 - 2 * t3) + M[i + 1][k] * h * (t3 - t2) : x)); };
}
// smooth value noise for folds and hair clumps
function pbNoise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (a, b, c) => rand01(X + a, Y + b, Z + c, 77);
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w) * 2 - 1;
}
// a body part as a surface: rows [y, cx, cz, half width, front depth, back depth, squareness], smooth between rows
function pbSurf(rows, k = [1, 1, 1]) {
  const f = splineRows(rows.map((r) => [r[0], r[1], r[2], r[3] * k[0], r[4] * k[1], r[5] * k[2], r[6] || 2.2]));
  const S = (a, y, off = 0) => { const r = f(y), c = Math.cos(a), s = Math.sin(a), e = 2 / r[6], sg = Math.sign; return [r[1] + sg(s) * Math.pow(Math.abs(s), e) * (r[3] + off), y, r[2] + sg(c) * Math.pow(Math.abs(c), e) * ((c > 0 ? r[4] : r[5]) + off)]; };  // a: 0 is the front, positive toward +X
  S.y0 = rows[0][0]; S.y1 = rows[rows.length - 1][0]; S.f = f;
  S.n = (a, y) => { const p = S(a - 0.05, y), q = S(a + 0.05, y), l = S(a, y - 0.01), u = S(a, y + 0.01); return v3norm(v3cross(v3sub(q, p), v3sub(u, l))); };  // outward
  return S;
}
const pbUp = (n) => { const u = v3norm(v3sub([0, 1, 0], v3mul(n, n[1]))); return [v3norm(v3cross(u, n)), u, n]; };
const pbStep = (a, b, w) => (y) => { const t = clamp((y - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) * (w || 1); };

Object.assign(PeopleModels, {
  // clothes colours (sRGB): Larkspur slate blue, Cinder ochre khaki, civilians plain clothes
  palette(team, era) {
    const t2 = team === 2;
    const P = {
      ww2: { coat: t2 ? [0.5, 0.43, 0.3] : [0.36, 0.42, 0.47], trousers: t2 ? [0.44, 0.38, 0.27] : [0.31, 0.36, 0.41], helmet: t2 ? [0.4, 0.36, 0.25] : [0.27, 0.33, 0.34], gear: t2 ? [0.42, 0.33, 0.21] : [0.5, 0.46, 0.35], leather: [0.27, 0.17, 0.1] },
      modern: { coat: t2 ? [0.6, 0.5, 0.36] : [0.24, 0.27, 0.32], trousers: t2 ? [0.58, 0.48, 0.35] : [0.24, 0.27, 0.32], helmet: t2 ? [0.58, 0.48, 0.35] : [0.38, 0.41, 0.33], gear: t2 ? [0.38, 0.33, 0.2] : [0.46, 0.46, 0.33], leather: [0.24, 0.2, 0.15] },
      ancient: { coat: t2 ? [0.6, 0.27, 0.16] : [0.82, 0.78, 0.68], trousers: t2 ? [0.5, 0.24, 0.14] : [0.72, 0.68, 0.58], helmet: [0.72, 0.5, 0.24], gear: t2 ? [0.36, 0.22, 0.13] : [0.74, 0.68, 0.54], leather: [0.38, 0.24, 0.14] },
      moon: { coat: [0.86, 0.86, 0.85], trousers: [0.84, 0.84, 0.83], helmet: [0.92, 0.92, 0.91], gear: [0.3, 0.32, 0.35], leather: [0.28, 0.3, 0.33] },
      civ: { coat: [0.5, 0.42, 0.34], trousers: [0.26, 0.28, 0.34], helmet: [0.4, 0.33, 0.25], gear: [0.36, 0.27, 0.18], leather: [0.26, 0.17, 0.1] },
    }[era] || {};
    P.band = t2 ? [0.82, 0.38, 0.13] : team === 1 ? [0.24, 0.5, 0.86] : [0.6, 0.6, 0.57];
    return P;
  },
  SKIN: [[0.89, 0.63, 0.48], [0.83, 0.54, 0.37], [0.7, 0.44, 0.29], [0.45, 0.28, 0.19], [0.91, 0.67, 0.53], [0.57, 0.36, 0.24]],
  HAIR: [[0.13, 0.09, 0.07], [0.27, 0.17, 0.1], [0.52, 0.38, 0.22], [0.06, 0.05, 0.05], [0.38, 0.19, 0.1], [0.62, 0.59, 0.55]],

  build(era, team, variant, lod) {
    const mb = new PeopleBuilder(), I = PB, P = this.palette(team, era), hi = lod === 0, far = lod === 2;
    const r = mulberry32(BX.hash(variant * 97 + 13, team * 7 + 3, era.length));
    const moon = era === 'moon', ancient = era === 'ancient', modern = era === 'modern', ww2 = era === 'ww2', civ = era === 'civ';
    const fem = civ ? variant % 2 === 1 : variant % 4 === 3, sk = (variant * 5 + team * 3) % 6;
    const skinC = this.SKIN[sk], hairI = sk === 2 || sk === 3 || sk === 5 ? [0, 3][variant % 2] : civ && variant % 8 === 6 ? 5 : (variant * 3 + team) % 5, hairC = this.HAIR[hairI];
    if (civ) {
      const C = [[0.44, 0.36, 0.27], [0.62, 0.3, 0.27], [0.36, 0.43, 0.52], [0.84, 0.81, 0.74], [0.3, 0.36, 0.28], [0.42, 0.5, 0.56], [0.3, 0.26, 0.24], [0.76, 0.6, 0.36]];
      const T = [[0.28, 0.26, 0.24], [0.24, 0.26, 0.33], [0.4, 0.34, 0.26], [0.34, 0.24, 0.2], [0.24, 0.23, 0.22], [0.28, 0.3, 0.36], [0.33, 0.31, 0.28], [0.22, 0.27, 0.34]];
      P.coat = C[variant % 8]; P.trousers = T[variant % 8];
    }
    // ring and segment counts per detail level
    const seg = hi ? 20 : far ? 6 : 10, segT = hi ? 32 : far ? 8 : 16, rk = hi ? 1 : far ? 0.3 : 0.55;
    const mk = (kind, color, x) => Object.assign({ kind, color, rough: 0.9, metal: 0 }, x);
    const clothK = modern && team === 2 ? PK.camo : moon ? PK.suit : PK.cloth;
    const O = {
      skin: mk(PK.skin, skinC, { a: hairI, b: (sk === 3 || sk === 5 ? 3 : sk === 2 ? 0 : (variant + team) % 4) + 4 * (fem ? 4 : [1, 0, 2, 0][(variant + team) % 4]), rough: 0.5 }),
      coat: mk(clothK, P.coat, { a: 1, rough: moon ? 0.7 : 0.92 }), trou: mk(clothK, P.trousers, { a: 1, rough: moon ? 0.7 : 0.92 }),
      hair: mk(PK.hair, hairC, { rough: 0.55 }), leath: mk(PK.leather, P.leather, { rough: 0.55 }), web: mk(PK.web, P.gear, { rough: 0.85 }),
      band: mk(PK.cloth, P.band, { a: 0.4 }), boot: mk(PK.leather, moon ? [0.4, 0.42, 0.45] : modern ? (team === 2 ? [0.4, 0.29, 0.18] : [0.36, 0.33, 0.22]) : ww2 ? [0.17, 0.11, 0.08] : [0.2, 0.13, 0.09], { rough: 0.5 }),
      sole: mk(PK.leather, [0.07, 0.065, 0.06], { rough: 0.95 }), steel: mk(PK.metal, [0.5, 0.5, 0.5], { rough: 0.4, metal: 0.85 }), dark: mk(PK.metal, [0.09, 0.09, 0.1], { rough: 0.5, metal: 0.3 }), bronze: mk(PK.bronze, [0.78, 0.54, 0.26], { rough: 0.32, metal: 1 }),
    };
    const at = (o, bone, x) => Object.assign({}, o, { bone, bone2: bone, wf: undefined }, x);
    const lerpW = (b1, b2, t) => [b1, b2, clamp(t, 0, 1)];
    // ---- skin weights by height; joints blend over a hand's breadth
    const sT = [pbStep(0.98, 1.12), pbStep(1.16, 1.34)];
    const torsoW = (p) => (p[1] < 1.13 ? lerpW(I.pelvis, I.spine, sT[0](p[1])) : lerpW(I.spine, I.chest, sT[1](p[1])));
    const legW = (s) => { const th = s > 0 ? I.thL : I.thR, sh = s > 0 ? I.shL : I.shR, ft = s > 0 ? I.ftL : I.ftR, a = pbStep(1.0, 0.86), b = pbStep(0.585, 0.455), c = pbStep(0.14, 0.075); return (p) => (p[1] > 0.8 ? lerpW(I.pelvis, th, a(p[1])) : p[1] > 0.3 ? lerpW(th, sh, b(p[1])) : lerpW(sh, ft, c(p[1]))); };
    const armW = (s) => { const ua = s > 0 ? I.uaL : I.uaR, fa = s > 0 ? I.faL : I.faR, hd = s > 0 ? I.hdL : I.hdR, b = pbStep(1.225, 1.115), c = pbStep(0.965, 0.925); return (p) => (p[1] > 1.3 ? lerpW(I.chest, ua, clamp((Math.abs(p[0]) - 0.135) / 0.075, 0, 1) * 0.8 + clamp((1.42 - p[1]) / 0.08, 0, 1) * 0.2) : p[1] > 1.02 ? lerpW(ua, fa, b(p[1])) : lerpW(fa, hd, c(p[1]))); };
    // ---- a loft around a surface between two heights, with cloth folds and closed or open ends
    const skinOf = (S, y0, y1, rings, sg, o, x = {}) => {
      const n = Math.max(2, Math.round(rings * rk)), rows = [];
      const ring = (y, off) => { const row = [], y_ = y; for (let i = 0; i < sg; i++) { const a = -(i / sg) * Math.PI * 2; if (x.yw) y = x.yw(a, y_); const p = S(a, y, off + (x.fold ? x.fold(a, y) : 0)); if (x.warp) x.warp(p, a); row.push(p); } return row; };
      if (x.lo !== undefined) rows.push(ring(y0 + 0.001, x.lo));
      for (let j = 0; j <= n; j++) rows.push(ring(lerp(y0, y1, j / n), x.off || 0));
      if (x.hi !== undefined) rows.push(ring(y1 - 0.001, x.hi));
      if (x.capLo) { const c = S.f(y0); rows.unshift(rows[0].map(() => [c[1], y0 - x.capLo, c[2]])); }
      if (x.capHi) { const c = S.f(y1); rows.push(rows[0].map(() => [c[1], y1 + x.capHi, c[2]])); }
      mb.sheet(rows, o, true);
    };
    const foldOf = (amp, sd, zones) => (far ? null : (a, y) => { let z = 0.25; for (const [yc, w, k] of zones) z += k * Math.exp(-(((y - yc) / w) ** 2)); const c = Math.cos(a) * 1.3, s = Math.sin(a) * 1.3; return amp * z * (pbNoise(c * 1.6 + sd, y * 24 + c * 2.2, s * 1.6) * 0.65 + pbNoise(c * 3 + sd, y * 13 - s * 3, s * 3 + 7) * 0.5); });
    const pouch = (S, a, y, h, o, bone, x = {}) => { const n = S.n(a, y), ax = pbUp(n), c = v3add(S(a, y, x.off || 0), v3mul(n, h[2] * 0.86)); mb.rbox(c, h, x.r || 0.008, at(o, bone), ax, hi ? 3 : 2); if (hi && x.flap) mb.rbox(v3add(v3add(c, v3mul(ax[1], h[1] * 0.62)), v3mul(n, h[2] * 0.18)), [h[0] * 1.06, h[1] * 0.42, h[2]], 0.006, at(x.flap, bone), ax, 3); return [c, ax]; };
    const strap = (S, path, w, o, bones, off = 0.004) => {
      const n = far ? 3 : hi ? 14 : 7, rows = []; const f = splineRows(path.map((p, i) => [i, p[0], p[1]]));
      const c = []; for (let i = 0; i <= n; i++) { const q = f(i / n * (path.length - 1)); c.push([q[1], q[2]]); }
      for (let i = 0; i <= n; i++) { const p = S(c[i][0], c[i][1], off), nn = S.n(c[i][0], c[i][1]), a = S(...c[Math.max(0, i - 1)], off), b = S(...c[Math.min(n, i + 1)], off), d = v3norm(v3sub(b, a)), sd = v3mul(v3norm(v3cross(d, nn)), w); rows.push([v3sub(v3sub(p, sd), v3mul(nn, 0.006)), v3add(v3sub(p, sd), v3mul(nn, 0.0025)), v3add(v3add(p, sd), v3mul(nn, 0.0025)), v3sub(v3add(p, sd), v3mul(nn, 0.006))]); }
      mb.sheet(rows, Object.assign({}, o, { wf: bones }), false);
    };
    const bulk = moon ? 1.2 : fem ? 0.95 : 1.02 + r() * 0.05, sh = fem ? 0.94 : 1.07;
    // ================================================================ torso
    const bust = fem ? 0.02 : 0, T0 = [
      [0.84, 0, -0.004, 0.163, 0.112, 0.124, 2.3], [0.92, 0, -0.006, 0.17, 0.112, 0.128, 2.3], [0.99, 0, -0.002, fem ? 0.146 : 0.153, 0.106, 0.108, 2.3], [1.08, 0, 0.002, fem ? 0.132 : 0.149, 0.107, 0.103, 2.3], [1.18, 0, 0.002, fem ? 0.142 : 0.159, 0.114 + bust * 0.4, 0.109, 2.35],
      [1.29, 0, -0.002, 0.172 * sh, 0.12 + bust, 0.119, 2.5], [1.37, 0, -0.008, 0.18 * sh, 0.108 + bust * 0.3, 0.117, 2.45], [1.415, 0, -0.012, 0.18 * sh, 0.088, 0.104, 2.35], [1.445, 0, -0.012, 0.154 * sh, 0.073, 0.088, 2.2], [1.468, 0, -0.01, 0.112 * sh, 0.062, 0.074, 2.05], [1.49, 0, -0.007, 0.082, 0.059, 0.067, 2], [1.515, 0, -0.004, 0.066, 0.0575, 0.062, 2], [1.56, 0, 0.002, 0.0565, 0.053, 0.054, 2]];
    const T = pbSurf(T0, [bulk, bulk, bulk]);
    const armFold = 0.011, tf = foldOf(moon ? 0.011 : 0.007, variant * 3.1 + team, [[1.02, 0.06, 0.9], [1.38, 0.05, 0.5], [0.88, 0.05, 0.3]]);
    const coatT = Object.assign({}, O.coat, { wf: torsoW, aoFn: (p) => 1 - 0.3 * Math.exp(-(((p[1] - 1.36) / 0.06) ** 2)) * clamp((Math.abs(p[0]) - 0.11) / 0.05, 0, 1) });
    const vneck = (a, y) => { const q = Math.atan2(Math.sin(a), Math.cos(a)), t = clamp((y - 0.98) / 0.38, 0, 1); return y - 0.15 * Math.exp(-((q / 0.5) ** 2)) * t * t; };
    const dress = civ && fem && variant % 4 === 3, tunic = ww2;
    if (ancient) {
      // a pleated tunic to the mid thigh under a fitted cuirass
      const K = pbSurf([[0.6, 0, 0, 0.205, 0.15, 0.155, 2.1], [0.75, 0, 0, 0.192, 0.138, 0.146, 2.1], [0.9, 0, -0.004, 0.176, 0.12, 0.132, 2.2], [1.0, 0, 0, 0.158, 0.112, 0.112, 2.3]]);
      const hip = (p) => { const s = p[0] > 0 ? I.thL : I.thR; return lerpW(I.pelvis, s, pbStep(0.96, 0.62)(p[1]) * 0.85 * clamp(Math.abs(p[0]) / 0.05, 0, 1)); };
      skinOf(K, 0.6, 1.0, 9, hi ? 48 : segT, Object.assign({}, O.coat, { wf: hip, a: 0.5 }), { fold: far ? null : (a, y) => Math.cos(a * 15 + Math.sin(a * 3)) * 0.009 * pbStep(1.0, 0.72)(y), lo: -0.02 });
      skinOf(T, 0.96, 1.475, 14, segT, Object.assign({}, O.coat, { wf: torsoW }), { hi: -0.03 });
      const plate = mk(team === 2 ? PK.leather : PK.bronze, team === 2 ? P.gear : [0.76, 0.54, 0.28], { rough: team === 2 ? 0.55 : 0.34, metal: team === 2 ? 0 : 1, wf: torsoW });
      const musc = (a, y) => { const x = Math.sin(a) * 0.17, f = Math.cos(a) > 0 ? 1 : 0, g = (cx, cy, sx, sy, k) => k * Math.exp(-(((Math.abs(x) - cx) / sx) ** 2) - ((y - cy) / sy) ** 2); return f * (g(0.062, 1.305, 0.045, 0.036, 0.013) + g(0.03, 1.2, 0.022, 0.02, 0.006) + g(0.03, 1.145, 0.022, 0.02, 0.005) + g(0.03, 1.09, 0.022, 0.022, 0.004) - g(0, 1.2, 0.007, 0.12, 0.004)); };
      skinOf(T, 1.0, 1.4, 22, segT, plate, { off: 0.012, lo: 0, hi: 0, fold: far ? null : musc, yw: (a, y) => y - 0.03 * Math.pow(Math.max(0, Math.cos(a)), 6) * pbStep(1.28, 1.4)(y) });
      for (const s of [1, -1]) strap(T, [[s * 0.55, 1.36], [s * 0.75, 1.42], [s * 1.55, 1.45], [s * 2.35, 1.42], [s * 2.6, 1.36]], 0.026, Object.assign({}, plate), torsoW, 0.012);
      const nP = far ? 0 : hi ? 18 : 10;
      for (let i = 0; i < nP; i++) { const a = (i / nP) * Math.PI * 2, n = K.n(a, 0.9), ax = pbUp(n); mb.rbox(K(a, 0.885, 0.014), [0.02, 0.085, 0.003], 0.003, Object.assign({}, O.leath, { wf: hip }), ax, 2); if (hi) mb.rbox(K(a, 0.812, 0.018), [0.012, 0.007, 0.003], 0.003, Object.assign({}, O.bronze, { wf: hip }), ax, 2); }
      skinOf(T, 0.965, 1.005, 2, segT, at(O.leath, I.pelvis), { off: 0.018, lo: 0, hi: 0 });
      if (!far) mb.rbox(T(0, 0.985, 0.022), [0.026, 0.02, 0.006], 0.004, at(O.bronze, I.pelvis));
    } else if (dress) {
      const K = pbSurf([[0.36, 0, 0.005, 0.245, 0.19, 0.2, 2.05], [0.6, 0, 0, 0.225, 0.165, 0.175, 2.1], [0.85, 0, -0.004, 0.193, 0.13, 0.142, 2.2], [1.02, 0, 0, 0.144, 0.108, 0.106, 2.3]]);
      const hip = (p) => { const L = p[0] > 0; if (p[1] > 0.6) return lerpW(I.pelvis, L ? I.thL : I.thR, pbStep(0.98, 0.65)(p[1]) * 0.8 * clamp(Math.abs(p[0]) / 0.06, 0, 1)); return lerpW(I.pelvis, L ? I.thL : I.thR, 0.8 * clamp(Math.abs(p[0]) / 0.06, 0, 1)); };
      skinOf(K, 0.36, 1.02, 14, hi ? 40 : segT, Object.assign({}, O.coat, { wf: hip, a: 0.6 }), { fold: far ? null : (a, y) => (Math.cos(a * 9 + 1) * 0.013 + Math.cos(a * 5) * 0.008) * pbStep(0.95, 0.45)(y), lo: -0.015 });
      skinOf(T, 1.0, 1.485, 18, segT, coatT, { off: 0.006, fold: tf, hi: -0.022, yw: (a, y) => y - 0.03 * Math.pow(Math.max(0, Math.cos(a)), 3) * pbStep(1.38, 1.48)(y) });
      skinOf(T, 0.99, 1.03, 2, segT, at(O.leath, I.spine, { wf: torsoW }), { off: 0.018, lo: 0, hi: 0 });
    } else if (moon) {
      skinOf(T, 0.86, 1.5, 20, segT, coatT, { off: 0.012, fold: tf, capLo: 0.02 });
      const hard = mk(PK.shell, [0.9, 0.9, 0.89], { rough: 0.35, wf: torsoW });
      skinOf(T, 1.14, 1.42, 10, segT, hard, { off: 0.03, lo: 0, hi: 0 });
      skinOf(T, 0.95, 1.0, 2, segT, at(mk(PK.shell, P.gear, { rough: 0.4, metal: 0.4 }), I.pelvis), { off: 0.022, lo: 0, hi: 0 });
      mb.rbox([0, 1.27, -0.235], [0.165, 0.2, 0.075], 0.03, at(hard, I.chest), undefined, hi ? 4 : 2);
      if (!far) {
        mb.rbox([0, 1.34, -0.312], [0.1, 0.06, 0.008], 0.006, at(O.dark, I.chest)); mb.rbox([0, 1.26, 0.175], [0.085, 0.06, 0.026], 0.012, at(mk(PK.shell, P.gear, { rough: 0.4, metal: 0.3 }), I.chest));
        for (let i = 0; i < 3; i++) mb.box([-0.045 + i * 0.045, 1.275, 0.202], [0.01, 0.01, 0.003], Object.assign(GK.glow(i === 0 ? [0.4, 1, 0.5] : i === 1 ? [1, 0.7, 0.2] : P.band, 6), { bone: I.chest }));
        for (const s of [1, -1]) mb.tube([[s * 0.13, 1.44, -0.2], [s * 0.15, 1.46, -0.06], [s * 0.1, 1.38, 0.12], [s * 0.05, 1.29, 0.17]], 0.014, 8, at(O.dark, I.chest));
      }
    } else {
      // jacket or shirt: tunics hang to the hip over the trousers, shirts tuck into the belt
      const y0 = tunic ? 0.84 : modern ? 0.88 : 0.985, off = tunic ? 0.007 : 0.005;
      const flare = (a, y) => (tf ? tf(a, y) : 0) + (tunic ? 0.012 : modern ? 0.006 : 0) * pbStep(0.97, 0.86)(y);
      // the skirt of a tunic goes along with the thighs, so knees do not push through it
      const hem = (p) => (p[1] < 0.99 ? lerpW(I.pelvis, p[0] > 0 ? I.thL : I.thR, pbStep(0.99, 0.86)(p[1]) * 0.95 * clamp(Math.abs(p[0]) / 0.05, 0, 1)) : torsoW(p));
      skinOf(T, y0, 1.485, 26, segT, tunic ? Object.assign({}, coatT, { wf: hem }) : coatT, { off, fold: flare, lo: -0.02 });
      if (y0 > 0.9) skinOf(T, 0.86, 1.0, 5, segT, Object.assign({}, O.trou, { wf: (p) => torsoW([0, Math.min(p[1], 0.98), 0]) }), { off: 0.004, capLo: 0.03 });
      // the front placket and its buttons, a collar that stands around the neck
      const openC = civ && variant % 4 !== 1;
      if (!far && !modern) { for (let i = 0; i < 5; i++) { const y = 1.4 - i * (tunic ? 0.115 : 0.085); if (y > y0 + 0.02 && hi) mb.ellipsoid(T(0.02, y, off + 0.004), [0.0065, 0.0065, 0.003], 8, 4, at(civ ? mk(PK.leather, [0.6, 0.55, 0.45]) : O.steel, I.chest, { wf: torsoW })); } }
      if (!far) {
        // collar: two leaves that fold down and part at the throat
        const n = hi ? 22 : 10, rows = [[], [], [], []], tall = modern ? 0.024 : 0, gap = modern ? 0.03 : openC ? 0.42 : 0.12;
        for (let i = 0; i <= n; i++) { const a = lerp(gap, Math.PI * 2 - gap, i / n), fr = Math.pow(Math.max(0, Math.cos(a)), 2), dr = fr * (openC ? 0.03 : 0.012); rows[0].push(T(a, 1.487 - dr, 0.004)); rows[1].push(T(a, 1.536 + tall - dr * 0.6, 0.0075 + tall * 0.45)); rows[2].push(T(a, 1.53 + tall - dr * 0.7, 0.0155 + tall * 0.45)); const p = T(a, 1.482 - dr * 1.6, modern ? 0.012 : 0.02); rows[3].push(p); }
        mb.sheet(rows, Object.assign({}, O.coat, { wf: () => [I.chest, I.neck, 0.35], color: P.coat.map((v) => v * 0.96) }), false, true);
      }
      if (civ && !far && variant % 4 === 0) skinOf(T, 1.47, 1.505, 3, seg, at(mk(PK.cloth, [0.8, 0.77, 0.7]), I.chest), { off: -0.006 });
      if (civ && !fem && variant % 4 === 2) { // waistcoat
        skinOf(T, 0.96, 1.36, 14, segT, Object.assign({}, coatT, { color: P.coat.map((v) => v * 0.5) }), { off: 0.021, lo: 0, hi: 0, yw: vneck });
        for (const s of [1, -1]) strap(T, [[s * 0.5, 1.33], [s * 0.75, 1.42], [s * 1.55, 1.45], [s * 2.35, 1.42], [s * 2.6, 1.33]], 0.025, Object.assign({}, O.coat, { color: P.coat.map((v) => v * 0.5) }), torsoW, 0.018);
      }
      if (civ && !dress) { skinOf(T, 0.968, 1.0, 2, segT, at(O.leath, I.pelvis), { off: tunic ? 0.014 : 0.009, lo: 0, hi: 0 }); if (!far) mb.rbox(T(0, 0.984, 0.017), [0.018, 0.014, 0.003], 0.003, at(O.steel, I.pelvis)); }
    }
    // ================================================================ legs and feet
    for (const s of [1, -1]) {
      const wf = legW(s), ft = s > 0 ? I.ftL : I.ftR, shb = s > 0 ? I.shL : I.shR, th = s > 0 ? I.thL : I.thR, lk = moon ? 1.24 : fem ? 1.12 : 1.22;
      const bare = ancient || dress;
      const L0 = bare
        ? [[0.09, 0.1, -0.004, 0.034, 0.04, 0.046], [0.17, 0.1, -0.004, 0.036, 0.038, 0.044], [0.26, 0.1, -0.004, 0.046, 0.042, 0.056], [0.36, 0.1, -0.002, 0.054, 0.047, 0.066], [0.44, 0.1, 0.002, 0.05, 0.05, 0.054], [0.5, 0.1, 0.006, 0.052, 0.056, 0.046], [0.56, 0.1, 0.006, 0.055, 0.06, 0.052], [0.68, 0.097, 0.004, 0.067, 0.073, 0.07], [0.82, 0.092, 0, 0.08, 0.086, 0.088], [0.98, 0.085, 0, 0.084, 0.09, 0.1]]
        : [[0.09, 0.1, 0, 0.05, 0.05, 0.054], [0.17, 0.1, 0, 0.053, 0.05, 0.057], [0.25, 0.1, -0.002, 0.06, 0.056, 0.064], [0.36, 0.1, -0.002, 0.063, 0.058, 0.07], [0.45, 0.1, 0.002, 0.061, 0.061, 0.063], [0.52, 0.1, 0.006, 0.062, 0.067, 0.058], [0.6, 0.099, 0.006, 0.068, 0.073, 0.066], [0.72, 0.097, 0.004, 0.079, 0.084, 0.083], [0.84, 0.092, 0, 0.09, 0.095, 0.102], [0.92, 0.088, 0, 0.093, 0.098, 0.112], [0.99, 0.08, 0, 0.082, 0.092, 0.1]];
      const L = pbSurf(L0.map((q) => [q[0], q[1] * s, ...q.slice(2)]), [lk, lk, lk]);
      const boots = !bare, bootTop = moon ? 0.27 : modern ? 0.245 : ww2 ? 0.225 : 0.14, lo = bare ? 0.09 : modern || moon || ww2 ? bootTop - 0.02 : 0.055;
      const lf = bare ? null : foldOf(0.0115, variant * 5.3 + s * 2 + team, [[0.5, 0.07, 1], [lo + 0.05, 0.05, 1.3], [0.88, 0.06, 0.7]]);
      // trousers bloused over the boot top for soldiers, straight for civilians
      const blouse = (a, y) => (lf ? lf(a, y) : 0) + (ww2 || modern ? 0.024 * Math.exp(-(((y - bootTop - 0.04) / 0.036) ** 2)) + 0.007 * Math.exp(-(((y - bootTop - 0.12) / 0.025) ** 2)) : 0);
      skinOf(L, lo, dress ? 0.5 : bare ? 0.655 : 0.985, 26, seg, Object.assign({}, bare ? O.skin : O.trou, { wf, b: bare ? 0 : O.trou.b }), { fold: bare ? null : blouse, lo: bare ? undefined : -0.018, capHi: 0.012 });
      if (ancient) {
        const g = Object.assign({}, O.bronze, { wf }); skinOf(L, 0.16, 0.47, 12, seg, g, { off: 0.008, lo: 0, hi: 0, fold: far ? null : (a, y) => Math.max(0, Math.cos(a)) * 0.006 * Math.exp(-(((y - 0.36) / 0.12) ** 2)) });
        if (!far) mb.rbox(L(0, 0.49, 0.006), [0.036, 0.034, 0.012], 0.01, at(O.bronze, shb), undefined, 3);
      }
      if (boots) { const bt = pbSurf([[0.05, 0.1 * s, -0.004, 0.036, 0.04, 0.05], [0.11, 0.1 * s, -0.004, 0.038, 0.043, 0.049], [0.18, 0.1 * s, -0.003, 0.046, 0.046, 0.054], [0.3, 0.1 * s, -0.002, 0.056, 0.052, 0.062]], [lk, lk, lk]); skinOf(bt, 0.05, bootTop, 8, seg, Object.assign({}, O.boot, { wf }), { off: civ ? 0.007 : 0.015, hi: -0.004, fold: far ? null : (a, y) => pbNoise(a * 2, y * 45, s) * 0.0022 });
        if (hi && !moon && !civ) { for (let k = 0; k < 6; k++) { const y = 0.115 + k * 0.02; if (y < bootTop - 0.02) for (const q of [1, -1]) mb.tube([bt(-0.42 * q, y, 0.018), bt(0, y + 0.009, 0.0225), bt(0.42 * q, y + 0.018, 0.018)], 0.0032, 5, at(O.sole, shb, { wf })); }
          mb.rbox(bt(0, 0.15, 0.0145), [0.018, 0.07, 0.004], 0.004, at(mk(PK.leather, O.boot.color.map((v) => v * 0.55), { rough: 0.6 }), shb, { wf }), undefined, 2); skinOf(bt, bootTop - 0.028, bootTop - 0.004, 2, seg, Object.assign({}, O.sole, { wf, color: O.boot.color.map((v) => v * 0.6) }), { off: 0.02, lo: 0, hi: 0 }); }
        if (ww2 && team === 1) skinOf(bt, 0.17, 0.27, 5, seg, Object.assign({}, O.web, { wf }), { off: 0.013, lo: 0, hi: 0 }); }
      // the foot: sections from heel to toe over a sole with a heel
      const F = [[-0.062, 0.02, 0.05], [-0.05, 0.031, 0.078], [-0.025, 0.036, 0.1], [0.005, 0.036, 0.112], [0.04, 0.038, 0.098], [0.075, 0.043, 0.075], [0.11, 0.0455, 0.06], [0.14, 0.041, 0.05], [0.162, 0.03, 0.041], [0.176, 0.012, 0.03]], fk = moon ? 1.3 : bare ? 1.0 : civ ? 1.12 : 1.26, fr = [], n = far ? 6 : hi ? 14 : 8;
      const fx = (z) => s * (0.1 + Math.max(0, z) * 0.09), step = far ? 2 : 1;
      for (let k = 0; k < F.length; k += step) { const [z, w, t] = F[k], row = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); row.push([fx(z) + Math.sign(c) * Math.pow(Math.abs(c), 0.8) * w * fk, 0.02 + Math.max(0, sn > 0 ? Math.pow(sn, 0.85) : 0) * (t - 0.02) * (moon ? 1.15 : 1), z * fk]); } fr.push(row); }
      fr.unshift(fr[0].map(() => [fx(-0.062), 0.03, -0.063 * fk])); fr.push(fr[1].map(() => [fx(0.176), 0.024, 0.178 * fk]));
      mb.sheet(fr, at(bare && !dress ? O.skin : dress ? O.leath : O.boot, ft, bare && !dress ? { b: 0 } : {}), true, true);
      for (const [za, zb, h] of far ? [[-0.062, 0.176, 0.022]] : [[-0.064, -0.012, 0.024], [-0.012, 0.178, 0.018]]) { const N = far ? 5 : 10, up = [], dn = [], w = lineRowsSafe(F); for (const sd of [1, -1]) for (let i = 0; i <= N; i++) { const z = sd > 0 ? lerp(za, zb, i / N) : lerp(zb, za, i / N), ww = w(z) * fk + 0.004; up.push([fx(z) + sd * ww, h * 1.35, z * fk]); dn.push([fx(z) + sd * ww * 0.97, 0.0, z * fk]); } const mid = [fx((za + zb) / 2), 0, (za + zb) / 2 * fk]; mb.sheet([up.map(() => [mid[0], h * 1.35, mid[2]]), up, dn, up.map(() => mid)], at(O.sole, ft), true, false); }
      if (boots && !civ && !moon && !far) { const cap = []; for (const k of [6, 7, 8, 9]) { const [z, w, t] = F[k], row = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); row.push([fx(z) + Math.sign(c) * Math.pow(Math.abs(c), 0.8) * (w * fk + 0.004), 0.022 + Math.max(0, sn > 0 ? Math.pow(sn, 0.85) : 0) * (t - 0.014), z * fk + 0.002]); } cap.push(row); } cap.push(cap[0].map(() => [fx(0.178), 0.026, 0.182 * fk])); mb.sheet(cap, at(mk(PK.leather, O.boot.color.map((v) => v * 0.42), { rough: 0.45 }), ft), true, true); }
      if (ancient && !far) for (const [z, y] of [[0.03, 0.095], [0.07, 0.073], [0.11, 0.056]]) mb.tube([[fx(z) - 0.042, 0.02, z], [fx(z) - 0.022, y, z - 0.005], [fx(z) + 0.022, y, z - 0.005], [fx(z) + 0.042, 0.02, z]], 0.005, 6, at(O.leath, ft));
      if (modern && !far) { const K = L; const kc = K(0, 0.515, 0.02), kp = mk(PK.shell, team === 2 ? P.gear : [0.11, 0.115, 0.125], { rough: 0.5 }), pad = []; for (let j = 0; j <= 7; j++) { const row = [], t = j / 7 * 2 - 1, wd = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 3.4)), 0.4); for (let i = 0; i <= 8; i++) { const u = i / 8 * 2 - 1; row.push([kc[0] + u * 0.064 * wd, 0.515 + t * 0.078, kc[2] - 0.012 + 0.022 * Math.pow(Math.max(0, 1 - u * u * wd * wd), 0.5) * (0.5 + 0.5 * wd) - 0.03 * u * u * wd * wd]); } pad.push(row); } mb.sheet(pad, at(kp, shb, { wf }), false, false);
        if (hi) for (const [u, t] of [[-0.6, 0.5], [0.6, 0.5], [-0.6, -0.5], [0.6, -0.5]]) mb.ellipsoid([kc[0] + u * 0.058, 0.515 + t * 0.07, kc[2] - 0.004], [0.005, 0.005, 0.004], 7, 4, at(O.steel, shb, { wf })); for (const y of [0.475, 0.56]) skinOf(K, y - 0.012, y + 0.012, 2, seg, Object.assign({}, O.web, { wf }), { off: 0.011, lo: 0, hi: 0 }); }
      if (modern && s < 0) { const [hc, hx] = pouch(L, -Math.PI / 2, 0.76, [0.042, 0.095, 0.03], O.web, th, { off: 0.012, r: 0.012 }); if (!far) { mb.rbox(v3add(hc, [0, 0.1, 0]), [0.018, 0.04, 0.02], 0.006, at(O.dark, th), hx, 2); for (const y of [0.705, 0.79]) skinOf(L, y - 0.014, y + 0.014, 2, seg, Object.assign({}, O.web, { wf, color: P.gear.map((v) => v * 0.8) }), { off: 0.0135, lo: 0, hi: 0 }); } }
      if (modern && s > 0 && !far) pouch(L, Math.PI / 2, 0.735, [0.06, 0.075, 0.018], team === 2 ? O.trou : mk(PK.cloth, P.gear.map((v) => v * 1.05), { a: 0.6 }), th, { off: 0.006, r: 0.012, flap: team === 2 ? O.trou : mk(PK.cloth, P.gear, { a: 0.3 }) });
      if (moon && !far) for (const y of [0.52, 0.29]) skinOf(L, y - 0.014, y + 0.014, 2, seg, Object.assign({}, mk(PK.shell, P.gear, { rough: 0.45, metal: 0.3 }), { wf }), { off: 0.012, lo: 0, hi: 0 });
    }
    // ================================================================ arms and hands
    for (const s of [1, -1]) {
      const wf = armW(s), ua = s > 0 ? I.uaL : I.uaR, fa = s > 0 ? I.faL : I.faR, hd = s > 0 ? I.hdL : I.hdR, ak = (moon ? 1.26 : fem ? 0.98 : 1.16) * (0.98 + r() * 0.04);
      const short = civ && (variant % 4 === 1 || variant % 8 === 2), bare = ancient, shx = sh;
      const A = pbSurf([[0.925, 0.222, 0.004, 0.025, 0.031, 0.031], [0.96, 0.2215, 0.004, 0.028, 0.034, 0.034], [1.03, 0.22, 0.003, 0.036, 0.041, 0.042], [1.1, 0.2175, 0.002, 0.041, 0.047, 0.045], [1.165, 0.215, 0, 0.0395, 0.043, 0.045], [1.24, 0.212, 0.001, 0.0425, 0.052, 0.046], [1.31, 0.208 * shx, 0, 0.044, 0.053, 0.048], [1.365, 0.203 * shx, -0.003, 0.0475, 0.055, 0.053], [1.4, 0.195 * shx, -0.006, 0.047, 0.052, 0.053], [1.425, 0.183 * shx, -0.009, 0.04, 0.043, 0.046], [1.442, 0.163 * shx, -0.011, 0.024, 0.026, 0.03]].map((q) => [q[0], q[1] * s, ...q.slice(2)]), [ak, ak, ak]);
      const sf = foldOf(armFold, variant * 7.7 + s + team, [[1.165, 0.06, 1.1], [1.0, 0.05, 0.6], [1.36, 0.05, 0.5]]), sleeve = Object.assign({}, O.coat, { wf });
      const end = bare ? 1.33 : short ? 1.13 : 0.955;
      if (bare || short) skinOf(A, 0.925, bare ? 1.44 : 1.22, 22, seg, Object.assign({}, O.skin, { wf, b: 0 }), { capHi: 0.005 });
      skinOf(A, end, 1.442, short ? 14 : 24, seg, sleeve, { off: bare ? 0.008 : moon ? 0.01 : 0.006, fold: sf, lo: -0.006, capHi: 0.008 });
      if (short) skinOf(A, 1.12, 1.155, 3, seg, sleeve, { off: 0.014, lo: 0, hi: 0, fold: sf });
      else if (!bare) skinOf(A, 0.955, modern ? 0.985 : 0.995, 3, seg, moon ? at(mk(PK.shell, P.gear, { rough: 0.45, metal: 0.3 }), fa) : Object.assign({}, sleeve, { color: P.coat.map((v) => v * 0.9) }), { off: moon ? 0.014 : 0.0105, lo: 0, hi: 0 });
      if (ancient) { skinOf(A, 0.965, 1.07, 5, seg, Object.assign({}, team === 2 ? O.leath : O.bronze, { wf }), { off: 0.005, lo: 0, hi: 0 }); }
      // the team's armband, and the badge on the left sleeve
      if (team) skinOf(A, 1.27, 1.325, 3, seg, Object.assign({}, O.band, { wf, emissive: 0.05 }), { off: bare ? 0.004 : 0.0115, lo: 0, hi: 0, fold: sf });
      if (team && s > 0 && !far) { const n = 6, rows = []; for (let j = 0; j <= n; j++) { const row = []; for (let i = 0; i <= n; i++) row.push(A(Math.PI / 2 + (0.5 - i / n) * 1.0, 1.366 + (j / n - 0.5) * 0.054, bare ? 0.0145 : 0.0125)); rows.push(row); } mb.sheet(rows, mk(PK.patch, P.band, { keepUv: true, wf, rough: 0.8 }), false, false); }
      if (modern && !far) { const sp = team === 2 ? O.coat : mk(PK.cloth, P.coat.map((v) => v * 1.25), { a: 0.4 }); pouch(A, s * Math.PI / 2, 1.225, [0.032, 0.036, 0.01], sp, ua, { off: 0.011, r: 0.006, flap: sp }); skinOf(A, 1.09, 1.118, 2, seg, Object.assign({}, O.web, { wf }), { off: 0.0105, lo: 0, hi: 0, fold: sf }); }
      // the hand: a palm, four fingers in a relaxed grip, and a thumb
      const glove = modern ? mk(PK.leather, P.gear.map((v) => v * 0.8), { rough: 0.7 }) : moon ? mk(PK.suit, [0.7, 0.7, 0.7], { rough: 0.7 }) : null, h = at(glove || Object.assign({}, O.skin, { b: 0 }), hd), hk = (glove ? 1.08 : 1) * (moon ? 1.16 : fem ? 1.08 : 1.2), bareF = modern ? at(Object.assign({}, O.skin, { b: 0 }), hd) : h, X = 0.2225 * s, m = -s;
      if (team && !far) { // soldiers: the very hands that hold the guns, modelled closed on a grip (right) and under a stock (left)
        const G = PeopleModels.handRest(s), T0 = new PeopleBuilder(), q0 = HandKit.q; HandKit.q = hi ? 0.68 : 0.4;
        const S = { hand: h, skin: !glove, bare: moon ? h : bareF, nail2: hi ? at(mk(PK.leather, skinC.map((v) => Math.min(1, v * 1.12 + 0.05)), { rough: 0.35 }), hd) : null, strap: at(mk(PK.leather, P.gear.map((v) => v * 0.62), { rough: 0.6 }), hd), hard: at(mk(PK.shell, [0.1, 0.1, 0.11], { rough: 0.5 }), hd) }; S.cuff = S.strap;
        try { GK.handInto(T0, moon ? 'moon' : modern ? 'modern' : 'ww2', G.ad, 0.017, 1, T0, { S, trig: s < 0, sup: s > 0 ? G.sup : null, noSleeve: true }); } finally { HandKit.q = q0; }
        const n0 = mb.n; mbAppend(mb, T0, G.mesh);
        for (let i = n0; i < mb.n; i++) { const w = lerpW(fa, hd, pbStep(0.985, 0.945)(mb.pos[i * 3 + 1])); mb.bone[i * 4] = w[0]; mb.bone[i * 4 + 1] = w[1]; mb.bone[i * 4 + 2] = w[2]; mb.bone[i * 4 + 3] = 0; }
        continue;
      }
      const PmS = pbSurf([[0.862, X + m * 0.004, 0.004, 0.0125, 0.038, 0.038, 2.8], [0.885, X + m * 0.002, 0.005, 0.0145, 0.039, 0.037, 2.7], [0.915, X, 0.005, 0.0165, 0.034, 0.033, 2.5], [0.94, X, 0.004, 0.019, 0.026, 0.026, 2.2], [0.965, X, 0.004, 0.021, 0.026, 0.026, 2.1]], [hk, hk, hk]);
      skinOf(PmS, 0.862, 0.965, 7, hi ? 14 : seg, Object.assign({}, h, { wf: (p) => lerpW(fa, hd, pbStep(0.96, 0.925)(p[1])) }), { capLo: 0.006 });
      if (modern && !far) skinOf(PmS, 0.935, 0.962, 2, seg, at(mk(PK.leather, P.gear.map((v) => v * 0.62), { rough: 0.6 }), hd), { off: 0.006, lo: 0, hi: 0 });
      if (far) mb.rbox([X + m * 0.014, 0.842, 0.006], [0.015, 0.03, 0.034], 0.01, h, undefined, 2);
      else {
        const curl = [0.35, 1.05, 1.65], fl = [[-0.028, 0.029, 0.0076], [-0.009, 0.034, 0.0084], [0.0105, 0.036, 0.0087], [0.029, 0.033, 0.0085]];
        const nail = moon || !hi ? null : at(mk(PK.leather, skinC.map((v) => Math.min(1, v * 1.12 + 0.05)), { rough: 0.35 }), hd), sg = hi ? 10 : 6, rg = hi ? 13 : 7;
        for (const [z, len, rad] of fl) {
          let p = [X + m * 0.003, 0.872, z * hk + 0.004]; const pts = [p]; for (let k = 0; k < 3; k++) { const l = len * [1.1, 0.74, 0.58][k] * hk; p = [p[0] + m * Math.sin(curl[k]) * l, p[1] - Math.cos(curl[k]) * l, p[2] * (1 - 0.05 * k)]; pts.push(p); }
          const F = { axis: [0, 0, 1], mid: [X + m * 0.05, 0.87, p[2]], seg: sg, rings: rg, nail };
          HandKit.finger(mb, pts, rad * hk * 1.02, bareF, modern ? Object.assign({ from: 0.34 }, F) : F);
          if (modern) { HandKit.finger(mb, pts, rad * hk * 1.02, h, Object.assign({}, F, { to: 0.4, grow: 0.0018 * hk, rings: hi ? 4 : 2 })); if (hi) mb.rbox(v3add(pts[0], [-m * 0.0125 * hk, 0.002, 0]), [0.0042, 0.012, 0.0085], 0.004, at(mk(PK.shell, [0.1, 0.1, 0.11], { rough: 0.5 }), hd), undefined, 2); }
          else if (hi) mb.ellipsoid([X - m * 0.011 * hk, 0.872, z * hk + 0.004], [0.0055 * hk, 0.009 * hk, 0.0075 * hk], 8, 6, h);   // knuckles
        }
        // the ball of the thumb and the thumb
        mb.ellipsoid([X + m * 0.0085 * hk, 0.912, 0.022 * hk], [0.0125 * hk, 0.0245 * hk, 0.0155 * hk], hi ? 12 : 7, hi ? 9 : 5, h);
        HandKit.finger(mb, [[X + m * 0.004, 0.928, 0.026 * hk], [X + m * 0.013, 0.902, 0.043 * hk], [X + m * 0.026, 0.878, 0.0485 * hk], [X + m * 0.037, 0.857, 0.045 * hk]], 0.0106 * hk, modern ? bareF : h, { axis: [0.5 * m, 0.3, -0.8], mid: [X + m * 0.04, 0.9, 0.02], thumb: true, seg: sg, rings: rg, nail, from: modern ? 0.44 : 0 });
        if (modern) HandKit.finger(mb, [[X + m * 0.004, 0.928, 0.026 * hk], [X + m * 0.013, 0.902, 0.043 * hk], [X + m * 0.026, 0.878, 0.0485 * hk], [X + m * 0.037, 0.857, 0.045 * hk]], 0.0106 * hk, h, { axis: [0.5 * m, 0.3, -0.8], mid: [X + m * 0.04, 0.9, 0.02], thumb: true, seg: sg, rings: 4, to: 0.5, grow: 0.0018 * hk });
      }
    }
    // ================================================================ neck, head, hair, headgear, kit
    const C = { mb, O, P, T, at, mk, skinOf, pouch, strap, torsoW, lerpW, hi, far, seg, segT, fem, r, skinC, hairC, variant, team, era, tunic, r0: r() };
    const nk = pbSurf([[1.43, 0, -0.012, 0.082, 0.06, 0.071], [1.5, 0, -0.006, 0.078, 0.061, 0.069], [1.55, 0, -0.003, 0.076, 0.054, 0.067], [1.6, 0, 0, 0.073, 0.049, 0.065]], [fem ? 0.77 : 1, fem ? 0.86 : 1, fem ? 0.9 : 1]);
    if (!moon) skinOf(nk, 1.43, 1.6, 7, seg, Object.assign({}, O.skin, { b: 0, ao: 0.92, wf: (p) => (p[1] < 1.515 ? lerpW(I.chest, I.neck, pbStep(1.45, 1.52)(p[1])) : lerpW(I.neck, I.head, pbStep(1.53, 1.6)(p[1]))) }), {});
    this.headNew(C);
    if (ww2) this.kitWW2(C); else if (modern) this.kitModern(C);
    // the head, its hair and headgear grow about the top of the neck
    for (let i = 0; i < mb.n; i++) { const o = i * 4, w = mb.bone[o + 2], k = (mb.bone[o] === I.head ? 1 - w : 0) + (mb.bone[o + 1] === I.head ? w : 0); if (k > 0) { const f = 1 + ((fem ? PH_SF : PH_S) - 1) * k; mb.pos[i * 3] *= f * (1 + ((fem ? PH_WF : PH_W) - 1) * k); mb.pos[i * 3 + 1] = PH_C - PH_D * k + (mb.pos[i * 3 + 1] - PH_C) * f; mb.pos[i * 3 + 2] *= f; } }
    return mb;
  },

  // ---------------------------------------------------------------- the head: one sculpted skin
  headNew(C) {
    const { mb, O, P, at, mk, hi, far, fem, r, variant, team, era } = C, I = PB;
    if (era === 'moon') {
      const sh = mk(PK.shell, [0.93, 0.93, 0.92], { rough: 0.3 });
      mb.ellipsoid([0, 1.67, 0], [0.158, 0.168, 0.168], hi ? 28 : far ? 8 : 16, hi ? 20 : far ? 6 : 12, at(sh, I.head));
      mb.ellipsoid([0, 1.675, 0.035], [0.134, 0.108, 0.15], hi ? 28 : far ? 8 : 16, hi ? 18 : far ? 5 : 10, at(mk(PK.visor, [0.85, 0.6, 0.24], { rough: 0.05, metal: 1 }), I.head));
      PM.ring(mb, [0, 1.52, 0], 0.118, 0.022, at(mk(PK.shell, P.gear, { rough: 0.4, metal: 0.5 }), I.neck), 1, hi ? 24 : 10);
      PM.ring(mb, [0, 1.79, -0.01], 0.104, 0.012, at(O.band, I.head, { emissive: 0.08 }), 1.06, hi ? 24 : 10);
      if (!far) for (const s of [1, -1]) { mb.rbox([s * 0.155, 1.69, -0.01], [0.016, 0.034, 0.04], 0.01, at(mk(PK.shell, P.gear, { rough: 0.4, metal: 0.3 }), I.head)); mb.box([s * 0.15, 1.735, 0.05], [0.012, 0.01, 0.012], Object.assign(GK.glow([1, 0.95, 0.85], 5), { bone: I.head })); }
      return;
    }
    const jw = (fem ? 0.87 : 0.98) + r() * 0.08, nose = (fem ? 0.84 : 0.95) + r() * 0.22, brow = fem ? 0.15 : 0.9 + r() * 0.3, chin = (fem ? 0.55 : 0.9) + r() * 0.4, lips = (fem ? 1.25 : 0.85) + r() * 0.4, cheek = 0.7 + r() * 0.7;
    const J = fem ? [0.031, 0.043, 0.059, 0.0715, 0.0775] : [0.0395, 0.0525, 0.0665, 0.0755, 0.0765];   // from the chin up to the cheekbones
    const H = splineRows([[fem ? 1.551 : 1.5405, fem ? 0.036 : 0.031, fem ? 0.034 : 0.05, 0.045, fem ? 2 : 2.3], [fem ? 1.5605 : 1.551, J[0] * jw, fem ? 0.0715 : 0.0765, 0.048, fem ? 2 : 2.5], [fem ? 1.572 : 1.568, J[1] * jw, fem ? 0.083 : 0.0835, 0.057, fem ? 2.1 : 2.75], [1.59, J[2] * jw, 0.0885, 0.064, fem ? 2.05 : 3.1], [fem ? 1.615 : 1.607, J[3] * jw, 0.0885, 0.077, fem ? 2.1 : 3.1], [1.645, J[4], 0.0875, 0.088, fem ? 2.3 : 2.7], [1.675, 0.077, 0.0875, 0.095, 2.25], [1.7, 0.0765, 0.0885, 0.099, 2.25], [1.725, 0.0765, 0.087, 0.1, 2.2], [1.75, 0.0735, 0.0785, 0.096, 2.15], [1.775, 0.06, 0.06, 0.08, 2.05], [1.79, 0.038, 0.037, 0.052, 2], [1.7975, 0.012, 0.011, 0.016, 2]]);
    const g = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
    // the face as a height field over the front of the skull
    const face = (x, y) => {
      // proportions of an animated hero: eyes wide apart at mid head, a low small nose, a low mouth and a short chin
      const ax = Math.abs(x), nT = fem ? 1.634 : 1.6265, mY = fem ? 1.6035 : 1.596, eX = fem ? 0.0365 : 0.0345, eY = fem ? 1.6745 : 1.6795;
      const t = clamp((1.694 - y) / (1.694 - nT), 0, 1), ns = clamp((y - nT + 0.011) / 0.0115, 0, 1), nb = ns * ns * (3 - 2 * ns);
      let d = brow * 0.005 * g(ax, y, 0.03, 1.7, 0.026, 0.0085) - (fem ? 0.0036 : 0.006) * g(ax, y, eX - 0.002, eY + 0.001, 0.019, 0.0125) + 0.0034 * g(ax, y, eX, eY - 0.001, 0.0145, 0.0105);
      if (y < 1.7) d += nose * (fem ? lerp(0.0012, 0.0152, Math.pow(t, 1.8)) : lerp(0.0064, 0.0258, Math.pow(t, 1.1))) * Math.exp(-((x / (fem ? lerp(0.0064, 0.0088, t) : lerp(0.006, 0.0092, t))) ** 2)) * nb;   // a straight, narrow bridge
      d += nose * (fem ? 0.0048 : 0.0082) * g(ax, y, fem ? 0.0088 : 0.0118, nT - 0.003, 0.0043, 0.0054) + nose * (fem ? 0.0022 : 0.003) * g(ax, y, 0, nT + 0.0012, fem ? 0.0078 : 0.0088, 0.0074);
      d += cheek * (fem ? 0.0042 : 0.0034) * g(ax, y, 0.047, fem ? 1.645 : 1.651, 0.019, 0.015) - (fem ? 0 : 0.0028) * g(ax, y, 0.048, 1.612, 0.014, 0.018) + 0.0026 * g(ax, y, 0, mY, 0.024, 0.014);
      if (!fem) { // a soldier's planes: jaw corners, a level chin with a hint of a cleft, a heavy brow, flat cheeks under strong cheekbones
        d += 0.0048 * g(ax, y, 0.0145, 1.5605, 0.0125, 0.0085) - 0.0014 * g(ax, y, 0, 1.5605, 0.003, 0.006) + 0.003 * g(ax, y, 0.034, 1.7035, 0.028, 0.0062);
        const cb = y - 1.6555 + (0.055 - ax) * 0.25;   // the cheekbone runs up and out; the cheek falls away in one plane beneath it
        d += 0.0042 * Math.exp(-((cb / 0.0062) ** 2)) * _ss(0.026, 0.044, ax) - 0.0046 * Math.exp(-(((cb + 0.03) / 0.017) ** 2)) * Math.exp(-(((ax - 0.045) / 0.0135) ** 2));
      }
      d += lips * (0.0021 * g(ax, y, 0.0035, mY + 0.0036, 0.0105, 0.0029) + 0.0032 * g(ax, y, 0, mY - 0.0046, 0.0095, 0.0036)) - 0.0024 * g(ax, y, 0, mY, 0.017, 0.0014) - 0.0016 * g(ax, y, 0.0195, mY, 0.003, 0.004) - 0.0013 * g(ax, y, 0, mY + 0.0125, 0.0026, 0.0055);
      d += -0.0022 * g(ax, y, 0, mY - 0.0125, 0.014, 0.0045) + chin * (fem ? 0.0034 : 0.0052) * g(ax, y, 0, fem ? 1.5745 : 1.561, fem ? 0.014 : 0.0175, 0.0095);
      return d;
    };
    const pt = (a, y, off = 0) => { const h = H(y), s = Math.sin(a), c = Math.cos(a), e = 2 / h[4], x = Math.sign(s) * Math.pow(Math.abs(s), e) * (h[1] + off); let z = 0.004 + Math.sign(c) * Math.pow(Math.abs(c), e) * ((c > 0 ? h[2] : h[3]) + off); if (c > 0.05) z += face(x, y) * clamp((c - 0.05) / 0.3, 0, 1); return [x, y, z]; };
    // rows and columns bunch up where the face is
    const ys = [], band = (a, b, n) => { for (let i = 0; i < n; i++) ys.push(lerp(a, b, i / n)); };
    if (hi) { band(fem ? 1.551 : 1.5405, 1.58, 11); band(1.58, 1.645, 32); band(1.645, 1.71, 22); band(1.71, 1.79, 8); } else if (far) { band(1.543, 1.6, 2); band(1.6, 1.7, 4); band(1.7, 1.79, 3); } else { band(1.543, 1.58, 4); band(1.58, 1.71, 22); band(1.71, 1.79, 5); }
    ys.push(1.79, 1.7975);
    const nc = hi ? 76 : far ? 10 : 34, az = []; for (let i = 0; i < nc; i++) { const u = i / nc * 2 - 1; az.push(-Math.PI * (far ? u : Math.sign(u) * (0.3 * Math.abs(u) + 0.7 * Math.pow(Math.abs(u), 2.5)))); }
    // where the skin is in front of (x, y)
    const zf = (x, y) => { const h = H(y), q = Math.min(0.999, Math.abs(x) / h[1]); return pt(Math.sign(x) * Math.asin(Math.pow(q, h[4] / 2)), y)[2]; };
    const EX = fem ? 0.0365 : 0.0345, EY = fem ? 1.6745 : 1.6795, EW = fem ? 0.0174 : 0.016, UP = fem ? 0.0103 : 0.0082, LO = fem ? 0.0077 : 0.006;
    // the lid line (e: along the eye, positive outward)
    const lidU = (e) => { const x = e / EW, y = UP * (1 - Math.pow(Math.min(1, Math.abs(x)), fem ? 2.3 : 2.5)) + 0.0014 * x; return fem ? y : Math.min(y, 0.0066 + e * 0.15); }, lidL = (e) => -LO * (1 - Math.pow(Math.min(1, Math.abs(e / EW)), 2.2)) + 0.0014 * e / EW;
    const sock = (x, y) => { const k = Math.hypot((Math.abs(x) - EX) / (EW + 0.0068), (y - EY) / (UP + 0.0062)); return far || k > 1 ? 0 : -0.009 * clamp((1 - k) / 0.22, 0, 1); };
    const rows = ys.map((y) => az.map((a) => { const p = pt(a, y); if (p[2] > 0.04) p[2] += sock(p[0], y); return p; })); rows.push(rows[0].map(() => [0, 1.7995, 0]));
    if (!far) for (const s of [1, -1]) {
      const sl = (zf(EX + 0.012, EY) - zf(EX - 0.012, EY)) / 0.024, z0 = zf(EX, EY) - 0.0012;
      // the eyeball bulges forward out of its socket and turns with the side of the face
      const zb = (e, y) => z0 + sl * e * 0.9 - 0.0105 * (1 - Math.sqrt(1 - Math.min(0.96, (e / (EW * 1.28)) ** 2 + (y / 0.0172) ** 2)));
      const bn = hi ? 14 : 8, ball = []; for (let j = 0; j <= bn; j++) { const row = []; for (let i = 0; i <= bn; i++) { const e = lerp(1, -1, i / bn) * EW * 1.1 * (s), y = lerp(-LO - 0.0025, UP + 0.0025, j / bn); row.push([s * EX + e, EY + y, zb(e * s, y)]); } ball.push(row); }
      mb.sheet(ball, at(O.skin, I.head, { a: O.skin.a + 24, rough: 0.2 }), false, false);
      // the lids: from the wet edge over a soft roll and out into the cheek and brow
      const n = hi ? 30 : 16, prof = [[-0.0012, -0.0014, 0, 0], [0, 0.0016, 0, 0], [0.0009, 0.0029, 0, 0], [0.0026, 0.0034, 0, 0.12], [0.0044, 0.0022, 0.0003, 0.6], [0.0064, 0.001, 0.0004, 1], [0.01, 0, 0.0003, 1], [0.0125, 0, -0.0009, 1]], ring = prof.map(() => []);
      for (let i = 0; i < n; i++) {
        const f = i / n * Math.PI * 2, c = Math.cos(f), q = Math.sin(f), e = c * EW, y = q >= 0 ? lidU(e) : lidL(e), dx = c * 0.85, dy = q >= 0 ? Math.max(0.12, q) : q, dl = Math.hypot(dx, dy) || 1;
        prof.forEach(([o, lift, sk, w], k) => { const e2 = e + dx / dl * o, y2 = y + dy / dl * o, up = q > 0 ? 1.15 : 0.7; ring[k].push([s * (EX + e2), EY + y2, lerp(zb(e2, y2) + lift * up, zf(EX + e2, EY + y2) + sk, w)]); });
      }
      const v0 = mb.n; mb.sheet(ring, at(O.skin, I.head, { a: O.skin.a + 32 }), true, s > 0);
      for (let k = 4; k < prof.length; k++) for (let i = 0; i <= n; i++) { // the outer rings take the face's own slope, so no edge shows
        const v = (v0 + k * (n + 1) + i) * 3, x = mb.pos[v], y = mb.pos[v + 1], d = 0.0012, w = k === 4 ? 0.65 : 1, f = v3norm([(zf(x - d, y) - zf(x + d, y)) / (2 * d), (zf(x, y - d) - zf(x, y + d)) / (2 * d), 1]);
        const m = v3norm([0, 1, 2].map((q) => lerp(mb.nrm[v + q], f[q], w))); for (let q = 0; q < 3; q++) mb.nrm[v + q] = m[q];
      }
      // lashes: a dark tapered line along the upper lid that runs a little past the corner
      const lash = [], lr = [], ln = hi ? 12 : 7; for (let i = 0; i <= ln; i++) { const u = i / ln, e = lerp(-0.94, fem ? 1.13 : 1.0, u) * EW, y = (Math.abs(e) <= EW ? lidU(e) : lidU(EW) + (e - EW) * 0.9) + 0.0002; lash.push([s * (EX + e), EY + y, zb(Math.min(e, EW), y) + 0.0024]); lr.push((fem ? 0.0016 : 0.00135) * Math.pow(Math.sin(lerp(0.25, 2.75, u)), 0.6) * (0.65 + 0.5 * u)); }
      mb.tube(lash, lr, hi ? 6 : 4, at(mk(PK.leather, [0.05, 0.035, 0.03], { rough: 0.7 }), I.head));
      // brows: solid tapered shapes that sit on the brow bone
      const m = hi ? 12 : 7, br = Array.from({ length: 5 }, () => []), mood = fem ? 0 : [0, 0.0014, 0.0028][(variant * 5 + team) % 3];
      for (let i = 0; i <= m; i++) {
        const u = i / m, x = lerp(fem ? 0.0165 : 0.0112, fem ? 0.0535 : 0.0545, u), y = fem ? 1.699 + 0.0062 * Math.sin(u * 2.25) : 1.6925 + 0.0088 * Math.sin(u * 1.75) + mood * (1 - u), w = (fem ? 0.0032 : 0.0053) * (1 - (fem ? 0.8 : 0.66) * Math.pow(u, 2.6)) * Math.min(1, 0.55 + u * 5), z = (yy) => zf(x, yy);
        [[-1, -0.0015], [-0.8, 0.0016], [0, 0.0032], [0.8, 0.0018], [1, -0.0015]].forEach(([k, d], j) => br[j].push([s * x, y + k * w, z(y + k * w) + d * (0.45 + 0.55 * w / 0.0045)]));
      }
      mb.sheet(br, at(O.hair, I.head, { color: C.hairC.map((v) => v * 0.62), rough: 0.8 }), false, s > 0);
    }
    const wf = (p) => C.lerpW(I.neck, I.head, clamp((p[1] - 1.548) / 0.02, 0, 1));
    mb.sheet(rows, Object.assign({}, O.skin, { wf, a: O.skin.a + (far ? 8 : 16) }), true);   // a over 8: this is the head, draw the face
    if (!far) for (const s of [1, -1]) { // an ear: a cupped shell with a rolled rim and a lobe
      const nr = hi ? 6 : 4, na = hi ? 20 : 12, E = [], c0 = [s * (H(1.67)[1] * 0.99), 1.6695, -0.012], out = v3norm([s * 0.86, 0, 0.36]), fw = v3norm([-s * 0.36, 0, 0.86]);
      const P2 = (rad, f, h) => { const cy = Math.sin(f), cz = Math.cos(f), wd = 0.0165 * (cy < 0 ? 1 + cy * 0.3 : 1 + cy * 0.12), z = cz * wd * rad - cy * 0.004, y = cy * 0.0285 * rad; return [c0[0] + fw[0] * z + out[0] * h, c0[1] + y, c0[2] + fw[2] * z + out[2] * h]; };
      const pr = [[0.05, 0.0035], [0.42, 0.003], [0.68, 0.0065], [0.86, 0.0125], [1, 0.0115], [1.02, 0.005], [0.8, -0.008]];
      for (const [rad, h] of pr) { const row = []; for (let i = 0; i < na; i++) { const f = i / na * Math.PI * 2, back = 0.5 - 0.5 * Math.cos(f); row.push(P2(rad, f, h * lerp(0.35, 1.1, back))); } E.push(row); }
      mb.sheet(E, at(O.skin, I.head, { b: 0 }), true, s > 0);
    }
    // ---- hair: a second skin over the skull that rises where the hairline says so
    const civ = era === 'civ', cap = civ && !fem && variant % 4 === 0, bareH = era === 'modern' && variant % 4 === 0, under = (!civ && !bareH) || cap, style = under ? (fem ? 'tail' : 'crop') : fem ? ['', 'long', '', 'bun', '', 'tail', '', 'long'][variant % 8] : bareH ? 'part' : ['part', '', 'crop', '', 'curly', '', 'recede', ''][variant % 8];
    const line = (a) => { const q = Math.abs(a); const L = [[0, 1.748], [0.5, 1.744], [0.85, 1.728], [1.12, 1.716], [1.24, 1.69], [1.42, fem ? 1.68 : 1.655], [1.58, 1.695], [1.85, 1.68], [2.1, 1.628], [3.2, 1.607]]; let i = 0; while (i < L.length - 2 && q > L[i + 1][0]) i++; let y = lerp(L[i][1], L[i + 1][1], clamp((q - L[i][0]) / (L[i + 1][0] - L[i][0]), 0, 1)); if (style === 'recede') y += 0.035 * clamp((1.2 - q) / 0.6, 0, 1); return y; };
    const th = { crop: 0.011, tied: 0.0075, part: 0.0125, curly: 0.02, recede: 0.006, long: 0.019, bun: 0.014, tail: 0.014 }[style] || 0.006;
    const hy = []; { const n = hi ? 26 : far ? 6 : 13; for (let i = 0; i <= n; i++) hy.push(lerp(1.6, 1.7975, i / n)); } const hc = hi ? 72 : far ? 10 : 24;
    const hr = hy.map((y) => { const row = []; for (let i = 0; i < hc; i++) { const a = -(i / hc) * Math.PI * 2 + 1e-4, e = clamp((y - line(((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) / 0.016, -1, 1), m = e > 0 ? e * e * (3 - 2 * e) : 0; let k = e <= 0 ? -0.007 + 0.024 * e : th * m;   // below the hairline it sinks well under the face
      if (e > 0) { k += th * 0.35 * m * pbNoise(a * (style === 'curly' ? 9 : 3), y * (style === 'curly' ? 90 : 26), variant) + (style === 'part' ? 0.008 * clamp((y - 1.74) / 0.04, 0, 1) * Math.max(0, Math.sin(a + 0.4)) : 0); k = Math.max(k, 0.0015 * m); } const hp = pt(a, y, k); if (k > 0) hp[1] += k * clamp((y - 1.735) / 0.06, 0, 1) ** 2; row.push(hp); } return row; });
    hr.push(hr[0].map(() => [0, 1.7985 + th, 0]));
    mb.sheet(hr, at(O.hair, I.head), true);
    if (style === 'bun' || style === 'tied') mb.ellipsoid([0, style === 'bun' ? 1.735 : 1.635, style === 'bun' ? -0.122 : -0.098], [0.034, 0.03, 0.028], hi ? 14 : 7, hi ? 10 : 5, at(O.hair, I.head));
    if (style === 'tail') mb.tube([[0, 1.73, -0.1], [0, 1.72, -0.14], [0, 1.64, -0.15], [0, 1.57, -0.135], [0, 1.51, -0.142]], [0.018, 0.026, 0.029, 0.021, 0.004], hi ? 12 : 6, Object.assign(at(O.hair, I.head), { wf: (p) => C.lerpW(I.head, I.chest, clamp((1.62 - p[1]) / 0.2, 0, 0.6)) }));
    if (style === 'long') { // hair that falls to the shoulders behind the ears
      const nA = hi ? 22 : far ? 6 : 12, R = [1.72, 1.68, 1.63, 1.58, 1.53, 1.49, 1.465], sheet = [[], []]; const out = R.map(() => []), inn = R.map(() => []);
      R.forEach((y, j) => { for (let i = 0; i <= nA; i++) { const a = lerp(1.42, Math.PI * 2 - 1.42, i / nA), w = lerp(0.082, 0.096, j / 6), f = pbNoise(a * 6, y * 8, 3) * 0.006, d = lerp(0.105, 0.112, j / 6); const p = [Math.sin(a) * (w + f), y + (j === 6 ? pbNoise(a * 9, 0, 1) * 0.02 : 0), 0.004 + Math.cos(a) * (Math.cos(a) > 0 ? 0.06 : d + f)]; out[j].push(p); inn[j].push([p[0] * 0.86, p[1], p[2] * 0.86 + 0.002]); } });
      mb.sheet(out.concat(inn.slice().reverse()), Object.assign(at(O.hair, I.head), { wf: (p) => C.lerpW(I.head, I.chest, clamp((1.6 - p[1]) / 0.25, 0, 0.5)) }), false, false);
    }
    // ---- styled locks: tapered tufts swept off the crown, and a fringe; under a helmet only the loose ends show
    if (!far && style !== 'curly' && style !== 'recede') {
      const smooth = style === 'long' || style === 'bun' || style === 'tail';
      const lock = (a, y, dir, len, w, lift, bend = 0) => {
        const p = pt(a, y, th * 0.3), n = v3norm([p[0], (p[1] - 1.69) * 1.1, p[2]]), f = v3norm(v3sub(dir, v3mul(n, v3dot(dir, n)))), b = v3cross(n, f), R2 = hi ? 8 : 4, K = hi ? 8 : 4, L = [];
        for (let i = 0; i <= R2; i++) {
          const t = i / R2, pw = (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, t * 1.6))) * Math.pow(Math.max(0.0004, 1 - Math.pow(t, 1.9)), 0.8), up = lift * Math.sin(Math.PI * (0.08 + t * 0.62)) - 0.005 * (1 - t) * (1 - t), c = v3add(v3add(v3add(p, v3mul(f, len * (t - 0.12))), v3mul(n, up)), v3mul(b, bend * len * t * t)), row = [];
          for (let k = 0; k <= K; k++) { const u = k / K * 2 - 1; row.push(v3add(v3add(c, v3mul(b, w * pw * u)), v3mul(n, w * pw * (0.4 * (1 - u * u) - 0.22 * u * u)))); }
          L.push(row);
        }
        mb.sheet(L, at(O.hair, I.head), false, false);
      };
      const side = variant % 2 ? 1 : -1, short = style === 'crop' || style === 'part';
      if (!under && !smooth) {
        const R4 = hi ? [[1.722, 12], [1.744, 11], [1.765, 9], [1.782, 7], [1.793, 4]] : [[1.742, 9], [1.774, 7]];
        for (const [y, n] of R4) for (let i = 0; i < n; i++) {
          const a = (i + 0.5 * ((y * 1000) & 1) + r() * 0.5) / n * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); if (y < line(Math.atan2(sn, c)) + 0.004) continue;
          const front = c > 0.35;
          const d = short ? (front ? [side * 0.8 + sn * 0.35, 0.35, 0.45] : [sn * 0.8 + side * 0.35, -0.8, c * 0.7 - 0.35]) : [sn * 0.8, -0.8, c * 0.35 - 0.75];
          lock(a, y, d, (short ? (y < 1.75 && !front ? 0.03 : 0.045) : 0.05) * (0.8 + r() * 0.4), (short ? 0.0165 : 0.013) * (0.8 + r() * 0.4), (short ? (front ? 0.017 : y < 1.75 ? 0.003 : 0.0085) : 0.006) * (0.7 + r() * 0.7), (r() - 0.5) * 0.7);
        }
      }
      // the fringe falls to one side over the brow
      if (!under || fem) for (const [a, l] of under ? [[0.75, 0.05], [-0.8, 0.044], [0.5, 0.034], [-1.2, 0.075], [1.22, 0.07]] : fem ? [[0.95, 0.075], [0.72, 0.055], [-0.62, 0.05], [-0.92, 0.075]] : [[0.7, 0.024], [0.42, 0.03], [0.16, 0.027], [-0.14, 0.032], [-0.42, 0.026], [-0.68, 0.022]]) lock(a, line(a) + (under ? -0.004 : 0.008), [Math.sign(a) * (fem ? 0.55 : 0) + (fem ? 0 : -side * 0.6), -1, 0.25], l, under ? 0.0055 : fem ? 0.014 : 0.0165, under ? 0.004 : fem ? 0.004 : 0.007);
      if (!under) for (const s of [1, -1]) lock(s * 1.4, 1.7, [0, -1, 0.12], fem ? 0.07 : 0.03, 0.0085, 0.004);
    }
    // a full beard rises from the jaw the same way
    const beard = !fem && (O.skin.b >> 2) === 2;
    if (beard && !far) { const by = []; const n = hi ? 20 : 9; for (let i = 0; i <= n; i++) by.push(lerp(1.552, 1.645, i / n)); const bn = hi ? 34 : 16; const br = by.map((y) => { const row = []; for (let i = 0; i <= bn; i++) { const a = lerp(1.5, -1.5, i / bn), q = Math.abs(a), top = lerp(1.592, 1.652, clamp((q - 0.35) / 0.9, 0, 1)) + (q < 0.5 ? 0.0145 * (1 - q / 0.5) * clamp(q / 0.07, 0, 1) : 0), x = pt(a, y)[0]; let k = clamp((top - y) / 0.012, -1, 1), lipHole = Math.abs(x) < 0.0205 && y > 1.5885 && y < 1.6035 ? 1 : 0; k = lipHole ? -0.006 : k > 0 ? 0.0065 * k + 0.0025 * pbNoise(a * 14, y * 120, 5) : -0.006; row.push(pt(a, y, k)); } return row; }); mb.sheet(br, at(O.hair, I.head), false); }
    // ---- headgear
    if (era === 'ww2') this.helmWW2(C); else if (era === 'modern') { if (!bareH) this.helmModern(C); } else if (era === 'ancient') this.helmAncient(C);
    else if (civ && !fem && variant % 4 === 0) {
      const cp = mk(PK.cloth, P.coat.map((v) => v * 0.72), { a: 0.5 }); this.shell(C, [[1.735, 1.02], [1.752, 1.14], [1.775, 1.16], [1.797, 0.98], [1.81, 0.55], [1.814, 0]], 0.081, 0.1, 0.102, cp, { cz: 0.0 });
      this.peak(C, 1.742, 0.45, 0.05, 0.081, 0.1, cp);
    } else if (civ && fem && variant % 8 === 7 && !far) this.shell(C, [[1.752, 1.09], [1.768, 1.14], [1.792, 0.96], [1.814, 0.45], [1.819, 0]], 0.084, 0.097, 0.112, mk(PK.knit, [0.62, 0.28, 0.26]), {});
  },
  // a shell of revolution stretched to a head: prof [[y, radius share]...] from the rim up; rim(a) moves the rim, brim(a) widens it
  shell(C, prof, sx, sf, sb, o, x = {}) {
    const { mb, hi, far, at } = C, n = hi ? 32 : far ? 9 : 18, rows = [], y0 = prof[0][0], y1 = prof[prof.length - 1][0], f = splineRows(prof);
    const J = hi ? 14 : far ? 4 : 8, ring = (y, k, dy, inn) => { const row = []; for (let i = 0; i < n; i++) { const a = -(i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), t = 1 - (y - y0) / (y1 - y0), low = t * t, br = (x.brim ? x.brim(a) : 0) * Math.pow(Math.max(0, t), 9); const q = k * inn; row.push([s * (sx * q + br), y + dy + (x.rim ? x.rim(a) * low : 0), (x.cz || 0) + c * ((c > 0 ? sf : sb) * q + br)]); } return row; };
    if (!far) { rows.push(ring(y0 + 0.03, f(y0 + 0.03)[1], 0, 0.9)); rows.push(ring(y0, f(y0)[1], 0.001, 0.955)); }
    for (let j = 0; j <= J; j++) { const u = j / J, y = lerp(y0, y1, u < 0.5 ? u * 0.9 : 0.45 + (1 - Math.pow(1 - (u - 0.5) * 2, 1.6)) * 0.55); rows.push(ring(y, Math.max(0, f(y)[1]), 0, 1)); }
    mb.sheet(rows, at(o, PB.head), true);
  },
  peak(C, y, w, len, sx, sf, o, drop = 0.012) {
    const { mb, hi, at } = C, n = hi ? 14 : 6, up = [], out = [], lo = [], inn = [];
    for (let i = 0; i <= n; i++) { const a = lerp(-1, 1, i / n) * 1.05, s = Math.sin(a), c = Math.cos(a), l = len * Math.pow(Math.max(0, Math.cos(a / 1.05 * 1.35)), 0.6); up.push([s * sx * 1.02, y, c * sf * 1.02]); out.push([s * (sx + l * 0.5), y - drop, c * sf + l]); lo.push([s * (sx + l * 0.5), y - drop - 0.004, c * sf + l - 0.001]); inn.push([s * sx, y - 0.006, c * sf]); }
    mb.sheet([up, out, lo, inn], at(o, PB.head), false, true);
  },
  chinStrap(C, o, y = 1.7, w = 0.0045) {
    const { mb, hi, far, at } = C; if (far) return;
    for (const s of [1, -1]) mb.tube(!C.fem ? [[s * 0.086, y, 0.018], [s * 0.0805, 1.64, 0.026], [s * 0.0775, 1.606, 0.034], [s * 0.0585, 1.5665, 0.052], [s * 0.032, 1.546, 0.069], [0, 1.5415, 0.075]] : [[s * 0.086, y, 0.018], [s * 0.076, 1.64, 0.03], [s * 0.062, 1.592, 0.045], [s * 0.03, 1.562, 0.07], [0, 1.557, 0.078]], w, hi ? 6 : 4, at(o, PB.head), 0.5);
  },
  helmWW2(C) {
    const v0 = C.mb.n;
    const { mb, P, O, mk, at, team, hi, far } = C, o = mk(PK.shell, P.helmet, { rough: 0.62, metal: 0.15, a: 1 });
    if (team === 2) {
      // Cinder: a brimmed shell with a comb along the crown
      this.shell(C, [[1.7, 1.07], [1.712, 1.02], [1.74, 1.0], [1.775, 0.9], [1.805, 0.68], [1.822, 0.36], [1.827, 0]], 0.101, 0.118, 0.124, o, { brim: (a) => 0.024 + 0.004 * Math.max(0, Math.cos(a)) + 0.01 * Math.max(0, -Math.cos(a)), rim: (a) => -0.012 * Math.max(0, -Math.cos(a)) });
      if (!far) { const n = hi ? 16 : 8, L = [], R = [], M = []; for (let i = 0; i <= n; i++) { const a = lerp(-0.95, 1.05, i / n), y = 1.7 + Math.cos(a) * 0.126, z = -Math.sin(a) * 0.121; L.push([-0.013, y - 0.004, z]); M.push([0, y + 0.013 * Math.cos(a * 1.35), z]); R.push([0.013, y - 0.004, z]); } mb.sheet([L, M, R], at(o, PB.head), false, true); }
    } else {
      // Larkspur: a deep round bowl with a short lip
      this.shell(C, [[1.688, 1.06], [1.7, 1.0], [1.735, 0.995], [1.772, 0.9], [1.805, 0.68], [1.823, 0.36], [1.829, 0]], 0.107, 0.124, 0.128, o, { brim: (a) => 0.009 + 0.013 * Math.pow(Math.max(0, Math.cos(a)), 2), rim: (a) => 0.006 * Math.cos(a) - 0.004 });
    }
    if (!far) { // the team's band around the base of the shell
      this.shell(C, team === 2 ? [[1.722, 1.035], [1.73, 1.035], [1.738, 1.025]] : [[1.716, 1.02], [1.724, 1.02], [1.733, 1.015]], team === 2 ? 0.101 : 0.107, team === 2 ? 0.118 : 0.124, team === 2 ? 0.124 : 0.128, mk(PK.cloth, P.band, { a: 0.2, emissive: 0.05 }), {});
    }
    for (let i = v0; i < mb.n; i++) mb.pos[i * 3 + 1] += 0.017;   // worn high, so the eyes catch the light
    this.chinStrap(C, O.leath, 1.712);
  },
  helmModern(C) {
    const { mb, P, O, mk, at, variant, hi, far } = C, H = PB.head, o = mk(PK.camo, P.helmet, { rough: 0.8, a: 0.15 });
    this.shell(C, [[1.706, 1.03], [1.72, 1.015], [1.745, 1.0], [1.78, 0.89], [1.81, 0.66], [1.826, 0.34], [1.831, 0]], 0.105, 0.118, 0.125, o, { rim: (a) => { const c = Math.cos(a); return c > 0 ? 0.018 * c + 0.012 * Math.sin(a) ** 2 : 0.012 * Math.sin(a) ** 2 - 0.05 * c * c; }, brim: () => 0.002 });
    if (far) return;
    this.shell(C, [[1.752, 1.01], [1.758, 1.012], [1.766, 0.985]], 0.105, 0.118, 0.125, mk(PK.cloth, P.band, { a: 0.2, emissive: 0.05 }), {});
    for (const s of [1, -1]) {
      mb.rbox([s * 0.108, 1.735, 0.0], [0.005, 0.011, 0.05], 0.004, at(O.dark, H), undefined, 2);
      // a headset over the ears with a boom microphone on one side
      mb.rbox([s * 0.094, 1.668, -0.006], [0.021, 0.036, 0.031], 0.017, at(mk(PK.shell, C.team === 2 ? [0.3, 0.26, 0.17] : [0.13, 0.135, 0.145], { rough: 0.6 }), H), undefined, hi ? 4 : 2);
    }
    if (hi) mb.tube([[0.1, 1.65, 0.01], [0.092, 1.625, 0.055], [0.055, 1.612, 0.095], [0.032, 1.614, 0.106]], [0.003, 0.0028, 0.0028, 0.006], 6, at(O.dark, H));
    // the mount for night glasses, and goggles pushed up or worn
    if (variant % 2 === 0) mb.rbox([0, 1.772, 0.118], [0.017, 0.02, 0.009], 0.005, at(O.dark, H), undefined, 2);
    const worn = variant % 4 === 1;
    if (variant % 2 === 1) {
      const y = worn ? 1.684 : 1.756, z0 = worn ? 0.101 : 0.123, n = hi ? 18 : 9, wd = worn ? 0.076 : 0.086, H2 = worn ? 0.021 : 0.022;
      const G = (u, v, d) => { const e = Math.pow(Math.abs(u), 6), nz = v < 0 ? 0.013 * Math.exp(-((u / 0.24) ** 2)) : 0; return [u * wd, y + v * H2 * (1 - 0.32 * e) + nz * -v, z0 - 0.042 * u * u * (worn ? 1 : 1.15) + d]; };
      const lens = [], fr = [[], [], [], []], ring = []; for (let i = 0; i <= n; i++) ring.push([lerp(-1, 1, i / n), 1]); for (let i = n; i >= 0; i--) ring.push([lerp(-1, 1, i / n), -1]);
      for (const v of [-0.8, 0, 0.8]) lens.push(Array.from({ length: n + 1 }, (_, i) => G(lerp(-0.9, 0.9, i / n), v, 0.0135)));
      for (const [u, v] of ring) { fr[0].push(G(u * 1.06, v * 1.22, -0.012)); fr[1].push(G(u * 1.05, v * 1.2, 0.012)); fr[2].push(G(u * 0.92, v * 0.86, 0.017)); fr[3].push(G(u * 0.88, v * 0.76, 0.01)); }
      mb.sheet(lens, at(mk(PK.visor, worn ? [0.1, 0.36, 0.46] : [0.1, 0.12, 0.15], { rough: 0.1, metal: 0.55 }), H), false, false);
      mb.sheet(fr, at(mk(PK.shell, C.team === 2 ? [0.32, 0.28, 0.18] : [0.12, 0.13, 0.14], { rough: 0.5 }), H), true, false);
      if (!worn) this.shell(C, [[1.748, 1.03], [1.76, 1.03], [1.772, 1.0]], 0.105, 0.118, 0.125, mk(PK.web, C.team === 2 ? [0.3, 0.26, 0.17] : [0.12, 0.13, 0.14]), {});
    }
    this.chinStrap(C, O.web, 1.72, 0.0055);
  },
  helmAncient(C) {
    const { mb, P, O, mk, at, team, hi, far } = C, H = PB.head, o = O.bronze;
    this.shell(C, [[1.7, 1.02], [1.715, 1.0], [1.745, 0.995], [1.78, 0.88], [1.81, 0.62], [1.828, 0.3], [1.834, 0]], 0.092, 0.106, 0.114, o, { rim: (a) => { const c = Math.cos(a); return c > 0 ? 0.014 * c : -0.075 * c * c; }, brim: (a) => 0.004 + 0.016 * Math.max(0, -Math.cos(a)) });
    if (!far) {
      for (const s of [1, -1]) { const G = []; const ny = hi ? 9 : 5, na = hi ? 7 : 4; for (let j = 0; j <= ny; j++) { const y = lerp(1.572, 1.712, j / ny), row = []; for (let i = 0; i <= na; i++) { const a = lerp(1.62, 0.62 + 0.25 * Math.sin(j / ny * Math.PI), i / na), k = C.fem ? 0.012 : lerp(0.024, 0.014, j / ny); row.push([s * Math.sin(a) * (lerp(0.064, 0.082, j / ny) + k), y, 0.004 + Math.cos(a) * (0.088 + k)]); } G.push(row); } mb.sheet(G, at(o, H), false, s < 0); }
      mb.rbox([0, 1.69, 0.121], [0.006, 0.03, 0.004], 0.003, at(o, H), undefined, 2);
    }
    // a tall horsehair crest from brow to nape
    const n = hi ? 22 : far ? 6 : 12, L = [], M1 = [], M2 = [], R = [], col = team === 2 ? [0.6, 0.12, 0.07] : [0.14, 0.27, 0.6];
    for (let i = 0; i <= n; i++) { const a = lerp(-1.0, 1.75, i / n), y = 1.715 + Math.cos(a) * 0.112, z = -Math.sin(a) * 0.118 + (a > 1.2 ? -(a - 1.2) * 0.02 : 0), h = 0.052 * Math.pow(Math.sin(clamp((i + 0.6) / (n + 1), 0, 1) * Math.PI), 0.5) + (far ? 0 : pbNoise(i * 1.7, 0, 2) * 0.004), dy = Math.cos(a) * h, dz = -Math.sin(a) * h; L.push([-0.011, y, z]); M1.push([-0.014, y + dy, z + dz]); M2.push([0.014, y + dy, z + dz]); R.push([0.011, y, z]); }
    mb.sheet([L, M1, M2, R], at(mk(PK.hair, col, { rough: 0.8 }), H), false, true);
  },
  // ---------------------------------------------------------------- field kit
  kitWW2(C) {
    const { mb, O, P, T, at, mk, skinOf, pouch, strap, torsoW, hi, far, segT, variant, team } = C, I = PB, W = Object.assign({}, O.web), Lp = O.leath, off = 0.012;
    skinOf(T, 0.955, 1.0, 2, segT, at(team === 2 ? Lp : W, I.pelvis), { off: off + 0.008, lo: 0, hi: 0 });
    const po = team === 2 ? Lp : W;
    for (const a of far ? [0.75, -0.75] : [0.44, 0.88, 1.32, -0.44, -0.88, -1.32]) pouch(T, a, 0.975, [far ? 0.06 : 0.033, 0.047, 0.029], po, I.pelvis, { off: off + 0.006, flap: Object.assign({}, po, { color: po.color.map((v) => v * 0.86) }) });
    for (const s of [1, -1]) strap(T, [[s * 0.5, 0.99], [s * 0.48, 1.15], [s * 0.52, 1.3], [s * 0.7, 1.4], [s * 1.55, 1.452], [s * 2.4, 1.41], [s * 2.7, 1.25], [Math.PI - s * 0.12 * s * s + (s < 0 ? -2 * Math.PI : 0), 1.0]], 0.017, po, torsoW, off + 0.004);
    // chest pockets sit in the cloth under the straps
    if (!far) for (const s of [1, -1]) pouch(T, s * 0.52, 1.265, [0.044, 0.046, 0.006], O.coat, I.chest, { off: off - 0.006, r: 0.005, flap: Object.assign({}, O.coat, { color: P.coat.map((v) => v * 0.9) }) });
    // pack, blanket roll, canteen, spade
    mb.rbox([0, 1.245, -0.18], [0.125, 0.14, 0.05], 0.022, at(W, I.chest), undefined, hi ? 4 : 2);
    if (!far) {
      mb.rbox([0, 1.31, -0.19], [0.13, 0.075, 0.05], 0.02, at(W, I.chest, { color: P.gear.map((v) => v * 0.88) }), undefined, hi ? 4 : 2);
      for (const s of [1, -1]) { mb.rbox([s * 0.06, 1.235, -0.236], [0.011, 0.1, 0.004], 0.003, at(Lp, I.chest), undefined, 2); if (hi) mb.rbox([s * 0.06, 1.215, -0.242], [0.015, 0.011, 0.003], 0.003, at(O.steel, I.chest), undefined, 2); }
    }
    if (variant % 2 === 0) mb.tube([[-0.142, 1.17, -0.19], [-0.142, 1.36, -0.19], [-0.1, 1.41, -0.19], [0.1, 1.41, -0.19], [0.142, 1.36, -0.19], [0.142, 1.17, -0.19]], 0.03, hi ? 12 : far ? 5 : 8, at(mk(PK.cloth, team === 2 ? [0.36, 0.32, 0.24] : [0.4, 0.4, 0.37], { a: 1 }), I.chest));
    pouch(T, 2.05, 0.93, [0.045, 0.06, 0.028], mk(PK.cloth, team === 2 ? [0.4, 0.34, 0.24] : [0.42, 0.42, 0.35], { a: 0.6 }), I.pelvis, { off: off + 0.01, r: 0.024 });
    if (!far) { pouch(T, -2.15, 0.9, [0.042, 0.075, 0.012], Lp, I.pelvis, { off: off + 0.012 }); mb.tube([v3add(T(-2.15, 0.9, 0.04), [0, -0.05, 0]), v3add(T(-2.15, 0.9, 0.04), [0, -0.26, 0])], 0.011, 7, at(mk(PK.leather, [0.42, 0.29, 0.17]), I.pelvis)); }
  },
  kitModern(C) {
    const { mb, O, P, T, at, mk, skinOf, pouch, strap, torsoW, hi, far, segT, variant } = C, I = PB, W = Object.assign({}, O.web, { wf: torsoW }), D = P.gear.map((v) => v * 0.82);
    // plate carrier: a fitted vest, front and back plates, shoulder straps
    skinOf(T, 1.09, 1.36, 9, segT, W, { off: 0.022, lo: 0, hi: 0 });
    for (const [z, a] of [[1, 0], [-1, Math.PI]]) { const c = T(a, 1.25, 0.032), rows = [], ny = hi ? 8 : 3, na = hi ? 10 : 4; for (let j = 0; j <= ny; j++) { const y = lerp(1.115, 1.395, j / ny), row = []; for (let i = 0; i <= na; i++) { const u = (i / na * 2 - 1), cut = j / ny > 0.72 ? lerp(1, 0.68, (j / ny - 0.72) / 0.28) : 1; row.push(T(a + u * 0.86 * cut, y, i === 0 || i === na || j === 0 || j === ny ? 0.016 : 0.047)); } rows.push(row); } mb.sheet(rows, W, false, false); void c; }
    if (!far) for (const a of [0, Math.PI]) mb.rbox(T(a, 1.335, 0.049), [0.05, 0.022, 0.004], 0.003, at(mk(PK.cloth, [0.09, 0.095, 0.1], { a: 0 }), I.chest), pbUp(T.n(a, 1.335)), 2);
    for (const s of [1, -1]) strap(T, [[s * 0.55, 1.37], [s * 0.72, 1.42], [s * 1.55, 1.455], [s * 2.35, 1.42], [s * 2.6, 1.37]], 0.034, W, torsoW, 0.02);
    // padded shoulders with a buckle on each strap
    if (!far) for (const s of [1, -1]) { const a = s * 1.12, n = v3norm([s * 0.42, 1, 0.12]), c = v3add(T(a, 1.452, 0.012), v3mul(n, 0.012)); mb.rbox(c, [0.034, 0.05, 0.0125], 0.01, at(O.web, I.chest), [v3norm(v3cross([0, 0, 1], n)).map((v) => -v), [0, 0, -1], n], 3); if (hi) pouch(T, s * 0.6, 1.385, [0.019, 0.015, 0.006], O.dark, I.chest, { off: 0.03, r: 0.004 }); }
    const mag = mk(PK.shell, [0.11, 0.11, 0.115], { rough: 0.55 });
    for (const x of far ? [0] : [-0.56, 0, 0.56]) { const [c, ax] = pouch(T, x, 1.16, [far ? 0.12 : 0.04, 0.068, 0.027], O.web, I.spine, { off: 0.042, r: 0.01, flap: Object.assign({}, O.web, { color: D }) }); if (hi) { for (const q of [-0.018, 0, 0.018]) mb.rbox(v3add(v3add(c, v3mul(ax[1], 0.075)), v3mul(ax[0], q)), [0.0065, 0.016, 0.012], 0.003, at(mag, I.spine, { wf: torsoW }), ax, 2); mb.rbox(v3add(v3add(c, v3mul(ax[1], 0.004)), v3mul(ax[2], 0.03)), [0.009, 0.012, 0.004], 0.003, at(O.dark, I.spine, { wf: torsoW }), ax, 2); } }
    if (!far) {
      pouch(T, 1.08, 1.2, [0.036, 0.06, 0.028], O.web, I.spine, { off: 0.026, r: 0.01, flap: Object.assign({}, O.web, { color: D }) }); pouch(T, -1.08, 1.2, [0.036, 0.06, 0.028], O.web, I.spine, { off: 0.026, r: 0.01, flap: Object.assign({}, O.web, { color: D }) });
      pouch(T, 1.15, 1.33, [0.02, 0.04, 0.016], mag, I.chest, { off: 0.024 }); const p = T(1.05, 1.36, 0.045); mb.tube([p, v3add(p, [0.004, 0.13, -0.012])], [0.0045, 0.002], 6, at(O.dark, I.chest));
      pouch(T, -0.62, 1.33, [0.03, 0.026, 0.01], Object.assign({}, O.web, { color: D }), I.chest, { off: 0.032 });
      if (hi) mb.rbox(T(0.42, 1.3, 0.052), [0.032, 0.012, 0.003], 0.002, at(mk(PK.cloth, P.band, { a: 0 }), I.chest), pbUp(T.n(0.42, 1.3)), 2);
    }
    const belt = mk(PK.web, team2(C) ? D : [0.12, 0.125, 0.135]); skinOf(T, 0.95, 1.008, 2, segT, at(belt, I.pelvis), { off: 0.022, lo: 0, hi: 0 }); if (!far) mb.rbox(T(0, 0.979, 0.026), [0.03, 0.026, 0.006], 0.005, at(O.dark, I.pelvis), undefined, 2);
    for (const a of far ? [] : [1.0, 1.65, -1.05, 2.4]) pouch(T, a, 0.965, [0.041, 0.054, 0.03], Object.assign({}, O.web, { color: D }), I.pelvis, { off: 0.018, flap: O.web });
    if (variant % 3 !== 1) { mb.rbox([0, 1.27, -0.205], [0.125, 0.155, 0.055], 0.028, at(O.web, I.chest), undefined, hi ? 4 : 2); if (!far) { mb.rbox([0, 1.2, -0.262], [0.09, 0.07, 0.016], 0.012, at(O.web, I.chest, { color: D }), undefined, 3); if (hi) mb.tube([[0.1, 1.4, -0.21], [0.135, 1.44, -0.13], [0.13, 1.42, 0.02], [0.1, 1.34, 0.13]], 0.0065, 7, at(O.dark, I.chest)); } }
    else pouch(T, Math.PI, 1.2, [0.075, 0.06, 0.03], Object.assign({}, O.web, { color: D }), I.chest, { off: 0.034 });
  },
});
const team2 = (C) => C.team === 2;
function lineRowsSafe(F) { return (z) => { let i = 0; while (i < F.length - 2 && z > F[i + 1][0]) i++; return lerp(F[i][1], F[i + 1][1], clamp((z - F[i][0]) / (F[i + 1][0] - F[i][0]), 0, 1)); }; }

// ---------------------------------------------------------------- per pixel detail, spliced into G_MODEL_FRAG
const G_PEOPLE_FN = /* glsl */`
vec4 pTex(vec3 q, vec3 w, vec2 s){ return texture(uNoiseTex, q.zy * s) * w.x + texture(uNoiseTex, q.xz * s.xx) * w.y + texture(uNoiseTex, q.xy * s) * w.z; }
vec4 pSoft(vec3 q, vec3 w, vec2 s, float mu){ float L = max(4.2, log2(mu * s.y * float(textureSize(uNoiseTex, 0).x))); return textureLod(uNoiseTex, q.zy * s, L) * w.x + textureLod(uNoiseTex, q.xz * s.xx, L) * w.y + textureLod(uNoiseTex, q.xy * s, L) * w.z; }
vec3 pBump(vec3 N, float h, vec3 dx, vec3 dy){ vec3 r1 = cross(dy, N), r2 = cross(N, dx); float d = dot(dx, r1); return normalize(abs(d) * N - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2)); }
float gs(vec2 p, vec2 c, vec2 s){ vec2 d = (p - c) / s; return exp(-dot(d, d)); }
vec3 hairCol(float i){ return i < 0.5 ? vec3(0.13, 0.09, 0.07) : i < 1.5 ? vec3(0.27, 0.17, 0.1) : i < 2.5 ? vec3(0.52, 0.38, 0.22) : i < 3.5 ? vec3(0.06, 0.05, 0.05) : i < 4.5 ? vec3(0.38, 0.19, 0.1) : vec3(0.62, 0.59, 0.55); }
`;
const G_PEOPLE_FRAG = /* glsl */`
  if (vMat.x < -1.5) {
    int K = int(-vMat.x - 1.5);
    vec3 q = vRest; if (K == 0 && vUv.x > 7.5) { bool fm = vUv.y > 15.5; float hs = fm ? ${PH_SF.toFixed(4)} : ${PH_S.toFixed(4)}; q.y -= ${(PH_C - PH_D).toFixed(4)}; q = q / vec3(hs * (fm ? ${PH_WF.toFixed(4)} : ${PH_W.toFixed(4)}), hs, hs); q.y += ${PH_C.toFixed(4)}; }
    vec3 rn = normalize(vRestN), w = pow(abs(rn), vec3(4.0)); w /= w.x + w.y + w.z;
    float mu = length(fwidth(q)) + 1e-6;                    // metres per pixel
    float f1 = sat(1.6 - mu / 0.0022), f2 = sat(1.6 - mu / 0.009), h = 0.0;
    vec4 n1 = pTex(q, w, vec2(2.3)), n2 = f2 > 0.0 ? pTex(q + 0.37, w, vec2(9.0)) : vec4(0.5);
    float g = n1.b - 0.5, gf = n2.b - 0.5;
    if (K == 0) {                                            // skin
      matClass = 3.0;
      float beard = floor(vUv.y * 0.25 + 0.01), iris = vUv.y - beard * 4.0; vec3 hc = srgbToLin(hairCol(mod(vUv.x + 0.25, 8.0)));
      vec3 base = albedo; float lum = luma(base);
      albedo = base * (1.0 + g * 0.03);
      albedo *= mix(vec3(1.0), vec3(1.07, 0.96, 0.94), sat(n1.a * 1.6 - 0.5) * 0.12);
      rough = 0.56;
      if (f1 > 0.0) { float po = texture(uNoiseTex, (w.x > w.z ? q.zy : q.xy) * 38.0).a; h += (po - 0.5) * 0.00004 * f1; }
      if (vUv.x > 7.5) if (q.y > 1.54 && q.z > 0.0) {
        float ax = abs(q.x); vec2 p = vec2(ax, q.y); float aa = max(mu, 0.0003), fr = smoothstep(0.02, 0.05, q.z);
        bool wo = beard == 4.0;
        // a gentle warmth in the cheeks and nose, less on deep skin; soft shade under the nose and lip
        float pale = smoothstep(0.03, 0.3, lum), mY = wo ? 1.6035 : 1.596, nT = wo ? 1.634 : 1.6265;
        albedo *= mix(vec3(1.0), vec3(1.1, 0.7, 0.62), fr * (0.3 + 0.7 * pale) * sat(gs(p, vec2(0.047, wo ? 1.644 : 1.646), vec2(0.019, 0.013)) * (wo ? 0.85 : 0.18) + gs(p, vec2(0.0, nT + 0.001), vec2(0.011, 0.009)) * (wo ? 0.55 : 0.3)));
        ao *= 1.0 - fr * sat(0.34 * gs(p, vec2(0.0, nT - 0.0105), vec2(0.0125, 0.0032)) + 0.18 * gs(p, vec2(0.0, mY - 0.0115), vec2(0.012, 0.0035)));
        // painted form, so the nose and cheekbones read in any light
        float nk = wo ? 0.6 : 1.0; vec2 np = vec2(ax, q.y);
        albedo *= mix(vec3(1.0), vec3(0.74, 0.62, 0.58), fr * nk * sat(gs(np, vec2(0.0118, nT + 0.001), vec2(0.0036, 0.0085)) * 0.12 + gs(np, vec2(0.0108, 1.668), vec2(0.0042, 0.018)) * 0.12 + gs(np, vec2(0.0, nT - 0.0098), vec2(0.0105, 0.0026)) * 0.4));
        albedo *= 1.0 + fr * (0.08 * gs(np, vec2(0.0, nT + 0.0015), vec2(0.0042, 0.0048)) + 0.04 * nk * gs(np, vec2(0.0, 1.668), vec2(0.0032, 0.018)) + 0.07 * gs(np, vec2(0.044, 1.659), vec2(0.014, 0.006)));
        if (!wo) { float cb = q.y - 1.6555 + (0.055 - ax) * 0.25; albedo *= mix(vec3(1.0), vec3(0.8, 0.72, 0.69), 0.55 * exp(-pow((cb + 0.021) / 0.014, 2.0)) * exp(-pow((ax - 0.05) / 0.013, 2.0))); albedo *= 1.0 + 0.1 * exp(-pow(cb / 0.005, 2.0)) * smoothstep(0.028, 0.042, ax); }
        albedo *= 1.0 - 0.55 * fr * gs(np, vec2(wo ? 0.0048 : 0.0066, nT - 0.0082), vec2(0.002, 0.0011));   // nostrils
        // beard shadow
        float bs = fr * smoothstep(1.645, 1.6, q.y + ax * -0.35 + 0.012) * (wo ? 0.0 : beard == 1.0 ? 0.85 : beard == 2.0 ? 0.9 : 0.42);
        bs *= 1.0 - 0.8 * gs(p, vec2(0.0, mY), vec2(0.018, 0.007));
        albedo = mix(albedo, mix(hc, vec3(lum) * vec3(0.34, 0.34, 0.38), 0.55), bs * 0.62);
        // a small natural mouth: level and set for men, turned up at the corners for women; it opens to shout
        float tm = mod(floor(vUv.x + 0.25) + iris, 3.0), op = clamp(vSkFx.w, 0.0, 1.0), sx = q.x;
        float mw = (wo ? 0.0165 : 0.0205) * (1.0 - 0.1 * op), lx = sx / mw, al = abs(lx), curl = wo ? 0.0026 : tm < 0.5 ? 0.0007 : -0.0007;
        float my = mY + curl * lx * lx * (1.0 - 0.7 * op), hO = op * 0.011 * sqrt(max(0.0, 1.0 - lx * lx));
        float up = my + hO * 0.3, dn = my - hO * 0.8, sh = sqrt(max(0.0, 1.0 - al * al));
        float lip = fr * smoothstep(-aa, aa * 2.0, min(up + (wo ? 0.0031 : 0.0024) * (1.0 - al * al) * (1.0 - 0.35 * exp(-lx * lx * 30.0)) - q.y, q.y - dn + (wo ? 0.0044 : 0.0036) * sh)) * step(al, 1.0);
        albedo = mix(albedo, base * (wo ? vec3(0.98, 0.5, 0.46) : vec3(0.92, 0.64, 0.58)), lip * (wo ? 0.8 : 0.6)); rough = mix(rough, 0.42, lip);
        float ins = fr * smoothstep(-aa * 0.5, aa * 0.5, min(up - q.y, q.y - dn)) * step(al, 1.0) * step(0.02, op);
        vec3 mi = mix(vec3(0.09, 0.018, 0.016), vec3(0.6, 0.58, 0.54), smoothstep(aa, -aa, up - q.y - 0.003) * smoothstep(0.88, 0.76, al));
        albedo = mix(albedo, mi, ins);
        float ml = fr * (1.0 - smoothstep(0.0005, 0.0007 + aa * 1.3, min(abs(q.y - up), abs(q.y - dn)))) * smoothstep(1.06, 0.9, al);
        albedo = mix(albedo, base * vec3(0.3, 0.13, 0.11), 0.75 * ml);
        // the eyes: wide apart, almond shaped, a large dark iris that touches both lids so they never stare, a heavy lash line
        float EX = wo ? 0.0365 : 0.0345, EY = wo ? 1.6745 : 1.6795;
        vec2 e = vec2(ax - EX, q.y - EY); float W = wo ? 0.0176 : 0.0161, UP = wo ? 0.0102 : 0.0079, LO = wo ? 0.0078 : 0.006, IR = wo ? 0.0095 : 0.0079;
        float gzi = floor(vSkFx.z * 0.5 + 0.001), gz = gzi / 4.0 - 1.0, bl = 1.0 - clamp(vSkFx.z - gzi * 2.0, 0.0, 1.0), ex = e.x / W;
        float yU = (UP * (1.0 - pow(abs(ex), wo ? 2.3 : 2.6)) + 0.0014 * ex) * bl - LO * 0.8 * (1.0 - bl) * (1.0 - ex * ex); if (!wo) yU = min(yU, 0.0062 + e.x * 0.16 + 0.2 * (1.0 - bl)); float yL = -LO * (1.0 - pow(abs(ex), 2.2)) + 0.0014 * ex;
        float open = smoothstep(-aa * 0.6, aa * 0.6, min(yU - e.y, e.y - yL)) * step(abs(ex), 1.0) * fr;
        // brows: thick and dark. Men: low and straight, falling toward the nose. Women: a clean arch set higher
        float bx = (ax - (wo ? 0.0175 : 0.0115)) / (wo ? 0.037 : 0.0435), sb = sat(bx);
        float by = wo ? 1.6985 + 0.0065 * sin(sb * 2.25) : 1.691 + 0.0118 * sin(sb * 1.75), bw = (wo ? 0.0029 : 0.0046) * (1.0 - 0.78 * pow(sb, 2.4)) * (0.78 + 0.22 * smoothstep(0.0, 0.2, sb)); if (!wo && tm > 0.5) by += (tm > 1.5 ? 0.0042 : 0.002) * (1.0 - sb); by -= 0.002 * op * (1.0 - sb);
        float part = floor(vUv.x / 8.0 + 0.01);   // 1: far head with a painted face, 2: sculpted head, 3: eyeball
        float eb = (part < 1.5 ? 1.0 : 0.0) * smoothstep(bw + aa * 0.8, bw - aa * 0.8, abs(q.y - by)) * smoothstep(-0.03, 0.03, bx) * smoothstep(1.03, 0.97, bx) * fr;
        albedo = mix(albedo, hc * 0.55, eb * 0.95);
        // the skin darkens softly around the eye, most in the fold above it and at the outer corner, with a fine lash line below
        if (part > 1.5 && part != 3.0) {
          float sh = gs(vec2(e.x - 0.001, e.y - 0.0045), vec2(0.0), vec2(W * 1.3, 0.0085)) * 0.6 + gs(vec2(e.x - 0.002, e.y + LO + 0.0012), vec2(0.0), vec2(W * 1.05, 0.0042)) * 0.4;
          albedo *= mix(vec3(1.0), wo ? vec3(0.56, 0.4, 0.38) : vec3(0.52, 0.41, 0.38), sat(sh) * fr);
          if (part > 3.5) { float dl = abs(e.y - yL), du = abs(e.y - yU); albedo *= 1.0 - (0.72 * smoothstep(0.0021, 0.0004, dl) * smoothstep(-1.0, 0.1, ex) + 0.6 * smoothstep(0.0024, 0.0006, du)) * step(abs(ex), 1.06); }
        }
        float yL0 = yU; if (part == 3.0) { yU = mix(-LO * 1.15, 0.022, bl); yL = -0.02; open = smoothstep(-aa * 0.6, aa * 0.6, yU - e.y); }
        if ((part < 1.5 || part == 3.0) && abs(ex) < 1.6 && abs(e.y) < 0.022 && fr > 0.0) {
          vec2 ip = vec2(e.x + 0.0006 - gz * sign(q.x) * 0.0026, e.y - (wo ? 0.0009 : 0.0004)); float ir = length(ip);
          vec3 ic = iris < 0.5 ? vec3(0.13, 0.042, 0.01) : iris < 1.5 ? vec3(0.02, 0.075, 0.17) : iris < 2.5 ? vec3(0.045, 0.075, 0.018) : vec3(0.075, 0.025, 0.007);
          ic *= mix(0.3, 1.5, smoothstep(IR * 0.6, -IR, ip.y)); ic *= mix(1.0, 0.18, smoothstep(IR * 0.7, IR * 0.98, ir));
          vec3 ey = vec3(0.68, 0.655, 0.635) * (1.0 - 0.35 * pow(abs(ex), 3.0)); ey = mix(ey, ic, smoothstep(IR + aa * 0.6, IR - aa * 0.6, ir)); ey = mix(ey, vec3(0.003), smoothstep(IR * 0.6 + aa * 0.6, IR * 0.6 - aa * 0.6, ir));
          ey *= mix(0.4, 1.0, smoothstep(0.0, 0.0038, yL0 - e.y));
          vec2 ch = vec2(q.x - sign(q.x) * EX + IR * 0.32 - gz * 0.0026, e.y - IR * 0.42);
          ey = mix(ey, vec3(0.95), sat(smoothstep(IR * 0.24 + aa * 0.5, IR * 0.24 - aa * 0.5, length(ch)) + 0.35 * smoothstep(IR * 0.13 + aa * 0.5, IR * 0.13 - aa * 0.5, length(ch + vec2(-IR * 0.62, IR * 0.8)))));
          albedo = mix(albedo, ey, open); rough = mix(rough, part == 3.0 ? 0.22 : 0.5, open); if (open > 0.5) { matClass = 0.0; h = 0.0; }
          float lt = (wo ? 0.0023 : 0.0018) * (0.6 + 0.6 * sat(ex * 0.5 + 0.5)); float ls = smoothstep(lt + aa * 0.7, lt - aa * 0.7, abs(e.y - yU - lt * 0.5)) * smoothstep(wo ? 1.22 : 1.08, 1.0, ex) * step(-1.02, ex) * fr;
          albedo = mix(albedo, vec3(0.012, 0.007, 0.006), ls * 0.96);
          float ll = smoothstep(0.0007 + aa, 0.0002, abs(e.y - yL)) * step(abs(ex), 0.96) * fr; albedo *= 1.0 - 0.4 * ll;
          float cr = smoothstep(0.0009 + aa, 0.0, abs(e.y - yU - 0.0038)) * step(abs(ex), 0.9) * fr * (1.0 - open) * (1.0 - eb); albedo *= 1.0 - 0.22 * cr;
        }
      }
    } else if (K == 1 || K == 2 || K == 10 || K == 12) {     // cloth, camouflage, knit, pressure suit
      if (K == 2) {
        float a1 = pTex(q + 2.1, w, vec2(1.35, 2.0)).b + (n1.a - 0.5) * 0.3, a2 = pTex(q + 5.7, w, vec2(1.8, 2.7)).b + (n1.r - 0.5) * 0.22, a3 = pTex(q * 1.1 + 9.2, w, vec2(3.1, 4.4)).b;
        float ed = 0.012 + mu; albedo = mix(albedo, albedo * vec3(0.5, 0.52, 0.46), smoothstep(-ed, ed, a1 - 0.55)); albedo = mix(albedo, srgbToLin(vTint.rgb) * vec3(1.5, 1.42, 1.25), smoothstep(-ed, ed, a2 - 0.58)); albedo = mix(albedo, srgbToLin(vTint.rgb) * vec3(0.24, 0.2, 0.17), smoothstep(-ed, ed, a3 - 0.63));
      }
      float fold = vUv.x, u = w.x > w.z ? q.z : q.x;
      float c1 = pSoft(q + 0.7, w, vec2(0.9, 1.5), mu).b, c2 = pSoft(q * vec3(1.0, 1.0, 1.0) + vec3(3.3, 3.3 + q.x * 0.5, 3.3), w, vec2(1.5, 3.2), mu).b, r1 = 1.0 - abs(c1 * 2.0 - 1.0), r2 = 1.0 - abs(c2 * 2.0 - 1.0);
      h += fold * f2 * (r1 * r1 * 0.0032 + r2 * r2 * 0.0014) * (K == 12 ? 1.4 : 1.0);
      ao *= 1.0 - fold * f2 * 0.16 * (1.0 - smoothstep(0.35, 0.8, r1)) ;
      albedo *= 1.0 + g * 0.06 + gf * 0.025 + (r1 - 0.6) * 0.05 * fold; { float lc = luma(albedo); albedo = max(vec3(0.0), mix(vec3(lc), albedo, 1.18)); }   // clean, slightly richer colour
      if (f1 > 0.0) { float tw = K == 10 ? sin(q.y * 1900.0) * sin(u * 1400.0) : sin((u + q.y) * 3600.0) * 0.6 + sin(q.y * 5200.0) * 0.4; h += tw * 0.00005 * f1; albedo *= 1.0 + tw * 0.025 * f1; }
      if (K == 12) { rough = 0.62; albedo *= 0.94 + 0.1 * n1.a; }
      albedo *= mix(vec3(1.0), vec3(0.72, 0.66, 0.56), smoothstep(0.42, 0.05, q.y + g * 0.3) * 0.55);   // dust and mud low on the legs
    } else if (K == 3) {                                     // leather
      h += (gf * 0.0009 + (n1.a - 0.5) * 0.0006) * f2; albedo *= 0.86 + n1.a * 0.3; float sc = smoothstep(0.62, 0.8, n2.a); albedo = mix(albedo, albedo * 1.7 + 0.01, sc * 0.35 * f2); rough = clamp(rough + g * 0.35, 0.2, 1.0);
      albedo *= mix(vec3(1.0), vec3(0.85, 0.76, 0.64), smoothstep(0.12, 0.0, q.y) * 0.6);
    } else if (K == 4) {                                     // hair: strands that run down and back
      float an = atan(q.x, q.z + 0.02), st = texture(uNoiseTex, vec2(an * 5.0 + q.y * 0.8, q.y * 1.1 + q.z * 0.7)).a, s2 = texture(uNoiseTex, vec2(an * 15.0, q.y * 2.4)).b;
      albedo *= 0.9 + st * 0.2 + s2 * 0.06; h += st * 0.00022 * f2; rough = 0.42 + st * 0.2; ao *= 0.85 + 0.15 * s2;
    } else if (K == 5) {                                     // webbing: woven rows of loops
      float row = fract(q.y / 0.0265), ln = smoothstep(0.0, 0.06 + mu * 20.0, row) * smoothstep(1.0, 0.94 - mu * 20.0, row); h += ln * 0.0016 * f2; albedo *= mix(0.72, 1.0, mix(1.0, ln, f2)) * (1.0 + g * 0.24);
      if (f1 > 0.0) { float tw = sin((w.x > w.z ? q.z : q.x) * 3000.0) * sin(q.y * 3000.0); albedo *= 1.0 + tw * 0.1 * f1; }
    } else if (K == 6) { albedo *= 0.8 + n1.a * 0.35; rough = clamp(rough + gf * 0.3, 0.1, 1.0);
    } else if (K == 7) {                                     // painted shell: chips, scuffs, fine casting texture
      albedo *= 0.9 + g * 0.24 + n1.a * 0.12; h += gf * 0.0005 * f2; float ch = smoothstep(0.7, 0.76, n2.a + g * 0.3) * f2; if (vUv.x > 0.5) { albedo = mix(albedo, vec3(0.2, 0.19, 0.17), ch * 0.7); metal = mix(metal, 0.8, ch * 0.7); rough = mix(rough, 0.42, ch); }
    } else if (K == 8) {                                     // the shoulder badge: petals for Larkspur, an ember for Cinder
      vec2 b = vUv * 2.0 - 1.0; vec3 dk = vec3(0.012, 0.014, 0.018), cl = albedo; float d = length(b), m = 0.0;
      if (albedo.b > albedo.r) { for (int i = 0; i < 3; i++) { float t = 1.5708 + float(i) * 2.0944; m = max(m, smoothstep(0.31, 0.25, length(b - vec2(cos(t), sin(t)) * 0.36))); } cl = vec3(0.35, 0.6, 0.95); m = max(m, 0.0); }
      else m = smoothstep(0.66, 0.6, abs(b.x) * 1.25 + abs(b.y)) * (1.0 - smoothstep(0.3, 0.24, abs(b.x) * 1.4 + abs(b.y + 0.12)));
      albedo = mix(dk, cl, m); albedo = mix(albedo, cl, smoothstep(0.82, 0.86, max(abs(b.x), abs(b.y))) * 0.8);
    } else if (K == 9) {                                     // bronze: hammered, darker in the hollows, a little green
      h += (n2.b * 0.0011 + n1.a * 0.0009) * f2; albedo *= 0.72 + n1.a * 0.5; float pt = smoothstep(0.58, 0.72, n1.b); albedo = mix(albedo, vec3(0.13, 0.2, 0.15), pt * 0.35); metal = mix(metal, 0.35, pt * 0.5); rough = clamp(rough + g * 0.4 + pt * 0.25, 0.15, 1.0);
    }
    if (h != 0.0 || f2 > 0.0) N = pBump(N, h, dpx, dpy);
  } else
`;
