// ================================================================ gun kit: procedural weapon models, hands and sleeves
// Every weapon is modelled in metres in a gun frame: barrel along -Z, up +Y, the top of the pistol grip at the origin.
// The same geometry feeds the first person view model, the item icon, the dropped item and the soldiers' weapons.
//   GK.build(modelId, lod?) -> { body, mag, bolt, extra, muzzle, sight, sightY, sightZ, eject, rh, lh, len, magAt, boltAt }
//                              (ModelBuilders + data; lod 1 is the lighter third person build, cached separately)
//   GK.thirdPerson(weaponKey) -> { mb, shield, info }  one merged ModelBuilder of the whole weapon at third person
//                              detail in the gun frame (the buckler apart, it rides on the forearm), cached
// Models are built from a small part library (GK.slab, GK.loft, GK.lathe, GK.annulus and the sight kit: notch,
// post, aperture, reflex, scope), so receivers, stocks and barrels get rounded sections, chamfers and real details.
// A model declares its sight: { type: 'iron' | 'aperture' | 'reflex' | 'bead' | 'scope' | 'side' | 'none', x, y, z, eye }
// where y is the line of sight, z the rear sight element and eye the eye distance behind it when aiming.

// append one ModelBuilder into another through a Matrix4 (mirrors flip the winding so faces stay outward)
function mbAppend(dst, src, m, bone) {
  const e = m.elements, det = m.determinant();
  const nm = new THREE.Matrix3().getNormalMatrix(m).elements;
  const base = dst.n;
  for (let i = 0; i < src.n; i++) {
    const x = src.pos[i * 3], y = src.pos[i * 3 + 1], z = src.pos[i * 3 + 2];
    dst.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    const a = src.nrm[i * 3], b = src.nrm[i * 3 + 1], c = src.nrm[i * 3 + 2];
    let nx = nm[0] * a + nm[3] * b + nm[6] * c, ny = nm[1] * a + nm[4] * b + nm[7] * c, nz = nm[2] * a + nm[5] * b + nm[8] * c;
    const l = Math.hypot(nx, ny, nz) || 1; dst.nrm.push(nx / l, ny / l, nz / l);
    dst.uv.push(src.uv[i * 2], src.uv[i * 2 + 1]);
    for (let k = 0; k < 4; k++) { dst.mat.push(src.mat[i * 4 + k]); dst.tint.push(src.tint[i * 4 + k]); }
    if (bone === undefined) for (let k = 0; k < 4; k++) dst.bone.push(src.bone[i * 4 + k]);
    else dst.bone.push(bone, bone, 0, 0);
  }
  for (let i = 0; i < src.idx.length; i += 3) {
    if (det < 0) dst.idx.push(src.idx[i] + base, src.idx[i + 2] + base, src.idx[i + 1] + base);
    else dst.idx.push(src.idx[i] + base, src.idx[i + 1] + base, src.idx[i + 2] + base);
  }
  dst.n += src.n;
  return dst;
}
const _gkM = new THREE.Matrix4(), _gkE = new THREE.Euler(), _gkQ = new THREE.Quaternion(), _gkS = new THREE.Vector3(1, 1, 1);
function gkMatrix(px, py, pz, rx = 0, ry = 0, rz = 0, s = 1) {
  return new THREE.Matrix4().compose(V3(px, py, pz), _gkQ.setFromEuler(_gkE.set(rx, ry, rz, 'YXZ')), _gkS.set(s, s, s));
}
function mbBounds(mb) {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < mb.n; i++) for (let k = 0; k < 3; k++) { const v = mb.pos[i * 3 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
  return { mn, mx };
}
// ear clipping for a simple polygon of [a, b] points in counter clockwise order; returns index triples
function gkEarClip(P) {
  const n = P.length, V = []; for (let i = 0; i < n; i++) V.push(i);
  const out = [];
  const cross = (o, a, b) => (P[a][0] - P[o][0]) * (P[b][1] - P[o][1]) - (P[a][1] - P[o][1]) * (P[b][0] - P[o][0]);
  const inside = (p, a, b, c) => { const d1 = (P[b][0] - P[a][0]) * (p[1] - P[a][1]) - (P[b][1] - P[a][1]) * (p[0] - P[a][0]), d2 = (P[c][0] - P[b][0]) * (p[1] - P[b][1]) - (P[c][1] - P[b][1]) * (p[0] - P[b][0]), d3 = (P[a][0] - P[c][0]) * (p[1] - P[c][1]) - (P[a][1] - P[c][1]) * (p[0] - P[c][0]); return d1 > 1e-12 && d2 > 1e-12 && d3 > 1e-12; };
  let guard = 0;
  while (V.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let i = 0; i < V.length; i++) {
      const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length];
      if (cross(a, b, c) <= 1e-12) continue;
      let ok = true;
      for (const j of V) if (j !== a && j !== b && j !== c && inside(P[j], a, b, c)) { ok = false; break; }
      if (!ok) continue;
      out.push([a, b, c]); V.splice(i, 1); cut = true; break;
    }
    if (!cut) { for (let i = 1; i < V.length - 1; i++) out.push([V[0], V[i], V[i + 1]]); return out; }
  }
  if (V.length === 3) out.push([V[0], V[1], V[2]]);
  return out;
}

// hands are lofted as continuous skins. Works for any builder that has vert() and quadIdx().
const HandKit = {
  q: 1,   // detail: 1 for your own hands, less for soldiers
  curve(P, t) { // a smooth curve through points
    const n = P.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)];
    return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u));
  },
  val(V, t) { const n = V.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, w = u * u * (3 - 2 * u); return V[i] * (1 - w) + V[i + 1] * w; },
  // write rows as a closed skin whose normals face away from the centre line
  skin(mb, rows, cen, o, tone) {
    const j = rows.length >> 1, a = rows[j][0], b = rows[j][1], c = rows[Math.min(rows.length - 1, j + 1)][1], d = rows[Math.min(rows.length - 1, j + 1)][0], f = v3cross(v3sub(c, a), v3sub(d, b));
    const v0 = mb.n, C = rows[0].length + 1; PeopleBuilder.prototype.sheet.call(mb, rows, o, true, v3dot(f, v3sub(a, cen[j])) < 0);
    if (o.kind !== undefined) return;
    // cloth and leather keep their weave the same size everywhere
    if (o.layer !== undefined) { const r = v3len(v3sub(a, cen[j])), k = (o.uvScale || 1) * 1.6; let len = 0; for (let i = 1; i < cen.length; i++) len += v3len(v3sub(cen[i], cen[i - 1])); for (let v = v0; v < mb.n; v++) { mb.uv[v * 2] *= k * Math.max(0.15, r * 6.28); mb.uv[v * 2 + 1] *= k * Math.max(0.05, len); } }
    // living skin: warmer over the joints and at the tips
    if (tone) for (let v = v0; v < mb.n; v++) { const t = tone(Math.floor((v - v0) / C), ((v - v0) % C) / (C - 1)); mb.tint[v * 4] *= t[0]; mb.tint[v * 4 + 1] *= t[1]; mb.tint[v * 4 + 2] *= t[2]; }
  },
  // centre line P, half widths W along the axis, half depths D along the back direction
  loft(mb, P, W, D, axis, back, o, x = {}) {
    const n = Math.max(P.length - 1, Math.round((x.rings || (P.length - 1) * 5) * this.q)), m = Math.max(8, Math.round((x.seg || 22) * this.q)), rows = [], cen = [], e = 2 / (x.sq || 2.2), g = x.grow || 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = this.curve(P, t), T = v3norm(v3sub(this.curve(P, t + 0.02), this.curve(P, t - 0.02))), s = v3norm(v3sub(axis, v3mul(T, v3dot(axis, T)))); let u = v3cross(s, T); if (v3dot(u, back) < 0) u = v3mul(u, -1);
      const w = this.val(W, t) + g, d = this.val(D, t) + g, row = [];
      for (let k = 0; k < m; k++) { const a = k / m * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a), px = Math.sign(cs) * Math.pow(Math.abs(cs), e), py = Math.sign(sn) * Math.pow(Math.abs(sn), e), b = x.bump ? x.bump(t, px * w, sn, a) : 0; row.push(v3add(v3add(c, v3mul(s, px * (w + (x.rings ? b : 0)))), v3mul(u, py * d + (x.rings ? py * b : b)))); }
      rows.push(row); cen.push(c);
    }
    if (x.warm) { // knuckles flush, the hollows between them and the creases of the wrist fall into shade
      x.tone = (j, q) => { const t = clamp((j - 1) / n, 0, 1), a = q * Math.PI * 2, w = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), e) * this.val(W, t), up = Math.max(0, Math.sin(a)); let kn = 0; for (const y of x.warm) kn += Math.exp(-(((w - y) / 0.0075) ** 2)); const z = Math.exp(-(((t - 0.12) / 0.09) ** 2)) * up, sh = 1 - 0.26 * z * (1 - Math.min(1, kn)) - 0.1 * Math.exp(-(((t - 0.79) / 0.018) ** 2)); const r = z * Math.min(1, kn) * 0.55; return [sh * (1 + 0.02 * r), sh * (1 - 0.15 * r), sh * (1 - 0.18 * r)]; };
    }
    // close both ends
    rows.unshift(rows[0].map(() => cen[0])); rows.push(rows[0].map(() => cen[n])); cen.unshift(cen[0]); cen.push(cen[n]);
    this.skin(mb, rows, cen, o, x.tone);
  },
  // the girth of a finger: full at its joints, slimmer between, rounded at the tip
  girth(t, th) { const g = (c, w) => Math.exp(-(((t - c) / w) ** 2)); return (lerp(1.12, 0.88, t) + 0.075 * g(th ? 0.45 : 0.37, 0.06) + 0.06 * g(0.69, 0.055) - 0.035 * g(0.54, 0.07) + 0.05 * g(0.86, 0.06)) * (t > 0.9 ? Math.sqrt(Math.max(0, 1 - ((t - 0.9) / 0.1) ** 2)) : 1); },
  finger(mb, P, r, o, x = {}) {
    const t0 = x.from || 0, t1 = x.to || 1, n = Math.max(2, Math.round((x.rings || (t1 < 1 ? 7 : 26)) * this.q)), m = Math.max(6, Math.round((x.seg || 14) * this.q)), rows = [], cen = [], F = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, t = t1 < 1 ? lerp(t0, t1, u) : lerp(t0, 1, u < 0.6 ? u / 0.6 * 0.82 : 0.82 + 0.18 * Math.sin((u - 0.6) / 0.4 * Math.PI / 2)), fr = this.frame(P, t, x), q = r * this.girth(t, x.thumb) + (x.grow || 0), row = [];
      for (let k = 0; k < m; k++) { const a = k / m * Math.PI * 2, sn = Math.sin(a); row.push(v3add(v3add(fr.c, v3mul(fr.s, Math.cos(a) * q)), v3mul(fr.u, sn * q * (sn > 0 ? 0.9 : 0.98)))); }
      rows.push(row); cen.push(fr.c); F.push(fr);
    }
    if (t1 < 1) { rows.push(rows[n].map(() => cen[n])); cen.push(cen[n]); }
    this.skin(mb, rows, cen, o, x.warm ? (j, q) => { const t = Math.min(1, j / n), g = (c, w) => Math.exp(-(((t - c) / w) ** 2)), k = 0.55 * g(0.3, 0.08) + 0.5 * g(0.56, 0.07) + 0.75 * _ss(0.8, 1, t), sd = 1 - (x.thumb ? 0.16 : 0.42) * Math.pow(Math.abs(Math.cos(q * Math.PI * 2)), 3) * (1 - 0.4 * _ss(0.8, 1, t)), cr = 1 - 0.2 * (g(0.385, 0.012) + g(0.7, 0.012)) * Math.max(0, Math.sin(q * Math.PI * 2)); return [(1 + 0.02 * k) * sd * cr, (1 - 0.15 * k) * sd * cr * cr, (1 - 0.18 * k) * sd * cr * cr]; } : null);
    if (x.nail && t1 === 1) { // a nail set into the back of the tip
      const N = [], K = 6; for (let j = 0; j <= 5; j++) { const t = lerp(0.835, 0.962, j / 5), fr = this.frame(P, t, x), q = r * this.girth(t, x.thumb), w = 0.82 * Math.sqrt(Math.max(0.12, 1 - Math.pow(Math.abs(j / 5 * 2 - 1), 4))), row = []; for (let k = 0; k <= K; k++) { const a = (k / K * 2 - 1) * w, ed = Math.max(Math.abs(k / K * 2 - 1), Math.abs(j / 5 * 2 - 1)) > 0.99 ? -0.0008 : 0.0026; row.push(v3add(v3add(fr.c, v3mul(fr.s, Math.sin(a) * (q + ed))), v3mul(fr.u, Math.cos(a) * (q * 0.9 + ed)))); } N.push(row); }
      const f = v3cross(v3sub(N[3][3], N[2][2]), v3sub(N[3][2], N[2][3])); PeopleBuilder.prototype.sheet.call(mb, N, x.nail, false, v3dot(f, this.frame(P, 0.9, x).u) < 0);
    }
  },
  frame(P, t, x) { const c = this.curve(P, t), T = v3norm(v3sub(this.curve(P, Math.min(1, t + 0.02)), this.curve(P, Math.max(0, t - 0.02)))), s = v3norm(v3sub(x.axis, v3mul(T, v3dot(x.axis, T)))); let u = v3cross(s, T); if (v3dot(u, v3sub(c, x.mid)) < 0) u = v3mul(u, -1); return { c, s, u }; },
};
const GK = {
  cache: new Map(),
  lod: 0,
  // physically based material presets: layer from the texture arrays, tint, roughness, metalness
  get M() {
    if (this._M) return this._M;
    const L = LAYER;
    this._M = {
      blued: { layer: L.iron, color: [0.3, 0.32, 0.38], metal: 0.92, rough: 0.3, uvScale: 3.2 },
      worn: { layer: L.iron, color: [0.5, 0.5, 0.48], metal: 0.85, rough: 0.42, uvScale: 3.2 },
      dark: { layer: L.iron, color: [0.19, 0.19, 0.2], metal: 0.6, rough: 0.5, uvScale: 3.6 },
      park: { layer: L.iron, color: [0.27, 0.28, 0.26], metal: 0.55, rough: 0.62, uvScale: 4 },
      anod: { layer: L.iron, color: [0.15, 0.15, 0.16], metal: 0.5, rough: 0.42, uvScale: 4 },
      steel: { layer: L.iron, color: [0.72, 0.73, 0.75], metal: 1, rough: 0.22, uvScale: 3 },
      edge: { layer: L.iron, color: [0.84, 0.85, 0.87], metal: 1, rough: 0.16, uvScale: 3 },
      bore: { color: [0.02, 0.02, 0.022], metal: 0.5, rough: 0.6 },
      walnut: { layer: L.oak_planks, color: [0.52, 0.38, 0.29], metal: 0, rough: 0.36, uvScale: 1.3 },
      beech: { layer: L.birch_planks, color: [0.84, 0.6, 0.4], metal: 0, rough: 0.42, uvScale: 2.4 },
      ash: { layer: L.pine_planks, color: [0.92, 0.82, 0.62], metal: 0, rough: 0.6, uvScale: 2.6 },
      bakelite: { layer: L.leather, color: [0.3, 0.16, 0.1], metal: 0, rough: 0.34, uvScale: 5 },
      polymer: { layer: L.leather, color: [0.16, 0.16, 0.17], metal: 0, rough: 0.6, uvScale: 6 },
      tan: { layer: L.leather, color: [0.62, 0.53, 0.38], metal: 0, rough: 0.64, uvScale: 6 },
      olive: { layer: L.leather, color: [0.34, 0.36, 0.25], metal: 0, rough: 0.6, uvScale: 6 },
      rubber: { layer: L.leather, color: [0.07, 0.07, 0.075], metal: 0, rough: 0.86, uvScale: 9 },
      brass: { layer: L.iron, color: [1.0, 0.74, 0.4], metal: 1, rough: 0.26, uvScale: 3 },
      copper: { layer: L.iron, color: [0.95, 0.55, 0.38], metal: 1, rough: 0.3, uvScale: 3 },
      bronze: { layer: L.iron, color: [0.86, 0.58, 0.32], metal: 0.95, rough: 0.34, uvScale: 2.6 },
      leather: { layer: L.leather, color: [0.62, 0.42, 0.26], metal: 0, rough: 0.7, uvScale: 4 },
      darkLeather: { layer: L.leather, color: [0.3, 0.2, 0.13], metal: 0, rough: 0.72, uvScale: 4 },
      webbing: { layer: L.cloth, color: [0.36, 0.37, 0.28], metal: 0, rough: 0.92, uvScale: 9 },
      cord: { layer: L.cloth, color: [0.8, 0.74, 0.6], metal: 0, rough: 0.9, uvScale: 8 },
      lens: { color: [0.04, 0.07, 0.12], metal: 0.6, rough: 0.04 },
      hull: { layer: L.hull_panel, color: [0.9, 0.91, 0.93], metal: 0.2, rough: 0.32, uvScale: 3 },
      hullDark: { layer: L.hull_panel, color: [0.24, 0.26, 0.29], metal: 0.5, rough: 0.38, uvScale: 3 },
      ceramic: { layer: L.hull_panel, color: [0.62, 0.64, 0.68], metal: 0.1, rough: 0.28, uvScale: 3 },
      olivePaint: { layer: L.iron, color: [0.33, 0.36, 0.25], metal: 0.25, rough: 0.55, uvScale: 3 },
      sandPaint: { layer: L.iron, color: [0.6, 0.53, 0.38], metal: 0.2, rough: 0.6, uvScale: 3 },
      feather: { color: [0.86, 0.84, 0.78], metal: 0, rough: 0.9 },
      redFeather: { color: [0.62, 0.16, 0.1], metal: 0, rough: 0.9 },
      redPaint: { layer: L.leather, color: [0.62, 0.12, 0.08], metal: 0, rough: 0.5, uvScale: 6 },
    };
    // handling wear and grime so nothing reads as flat plastic: a soft blotchy variation in the finish, faces that
    // look up catch a little polish, faces underneath sit darker
    const wear = (o, k) => {
      const c = o.color;
      o.colorFn = (p, n) => { const v = rand01(Math.floor(p[0] * 28 + 500), Math.floor(p[1] * 28 + 500), Math.floor(p[2] * 28 + 500), 7) - 0.5, up = Math.max(0, n[1]) * k; return [c[0] * (1 + v * 0.1 + up), c[1] * (1 + v * 0.1 + up), c[2] * (1 + v * 0.09 + up)]; };
      o.aoFn = (p, n) => 1 - Math.max(0, -n[1]) * 0.22;
    };
    for (const key of ['blued', 'worn', 'dark', 'park', 'anod', 'walnut', 'beech', 'ash', 'bakelite', 'polymer', 'tan', 'olive', 'olivePaint', 'sandPaint', 'bronze', 'leather', 'darkLeather', 'hullDark', 'webbing']) wear(this._M[key], key === 'polymer' || key === 'dark' || key === 'anod' ? 0.05 : 0.08);
    return this._M;
  },
  glow(c, e = 6) { return { color: c, emissive: e, rough: 0.3, metal: 0 }; },
  // segment count under the level of detail (third person builds use about half)
  sg(n) { return this.lod ? Math.max(5, Math.round(n * 0.5)) : n; },

  // ---------------------------------------------------------------- low level: quads and triangles that face their normals
  _q(mb, a, b, c, d) { if (this._faces(mb, a, b, c)) mb.quadIdx(a, b, c, d); else mb.quadIdx(a, d, c, b); },
  _t(mb, a, b, c) { if (this._faces(mb, a, b, c)) mb.tri(a, b, c); else mb.tri(a, c, b); },
  _faces(mb, a, b, c) {
    const P = mb.pos, N = mb.nrm;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    return nx * (N[a * 3] + N[b * 3] + N[c * 3]) + ny * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + nz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]) >= 0;
  },

  // ---------------------------------------------------------------- part library
  // slab: a side profile [[z, y], ...] (any simple polygon) extruded across x with a chamfered rim. w = thickness,
  // cx = centre in x. Smooth walls round gentle bends, crisp edges at corners. The workhorse for flat steel parts.
  slab(mb, pts0, w, o, cx = 0, bevel = 0.003) {
    let pts = pts0.slice();
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) pts.reverse();
    const n = pts.length, bv = Math.min(bevel, w * 0.3);
    // outward edge normals in the (z, y) plane
    const en = []; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1; en.push([dy / l, -dz / l]); }
    const inner = pts.map((p, i) => { const n1 = en[(i + n - 1) % n], n2 = en[i]; let bx = n1[0] + n2[0], by = n1[1] + n2[1]; const l = Math.hypot(bx, by) || 1; bx /= l; by /= l; const k = bv / Math.max(0.35, bx * n2[0] + by * n2[1]); return [p[0] - bx * k, p[1] - by * k]; });
    const P = (q, x) => [cx + x, q[1], q[0]];
    const hw = w / 2, hx = hw - bv;
    // caps
    const tris = gkEarClip(inner);
    for (const s of [1, -1]) {
      const ids = inner.map((q) => mb.vert(P(q, s * hw), [s, 0, 0], q[0] * (o.uvScale || 1) * 2, q[1] * (o.uvScale || 1) * 2, o));
      for (const t of tris) this._t(mb, ids[t[0]], ids[t[1]], ids[t[2]]);
    }
    // walls and chamfers, edge by edge (normals blend across gentle bends)
    const smoothN = (i, e) => { const a = en[(i + n - 1) % n], b = en[i], c = en[(i + 1) % n]; if (e === 0) { const d = a[0] * b[0] + a[1] * b[1]; if (d > 0.8) { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; } return b; } const d = b[0] * c[0] + b[1] * c[1]; if (d > 0.8) { const x = b[0] + c[0], y = b[1] + c[1], l = Math.hypot(x, y); return [x / l, y / l]; } return b; };
    let run = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = pts[i], B = pts[j], Ai = inner[i], Bi = inner[j];
      const nA = smoothN(i, 0), nB = smoothN(i, 1), len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const u0 = run * (o.uvScale || 1) * 2, u1 = (run + len) * (o.uvScale || 1) * 2; run += len;
      const a0 = mb.vert(P(A, -hx), [0, nA[1], nA[0]], u0, 0, o), b0 = mb.vert(P(B, -hx), [0, nB[1], nB[0]], u1, 0, o);
      const a1 = mb.vert(P(A, hx), [0, nA[1], nA[0]], u0, w * 2, o), b1 = mb.vert(P(B, hx), [0, nB[1], nB[0]], u1, w * 2, o);
      this._q(mb, a0, b0, b1, a1);
      if (bv > 0.0002) for (const s of [1, -1]) {
        const cn = v3norm([s, nA[1] * 1.2, nA[0] * 1.2]), cm = v3norm([s, nB[1] * 1.2, nB[0] * 1.2]);
        const c0 = mb.vert(P(A, s * hx), cn, u0, 0, o), c1 = mb.vert(P(B, s * hx), cm, u1, 0, o), c2 = mb.vert(P(Bi, s * hw), cm, u1, 0.02, o), c3 = mb.vert(P(Ai, s * hw), cn, u0, 0.02, o);
        this._q(mb, c0, c1, c2, c3);
      }
    }
    return mb;
  },
  // loft: rounded sections joined into a smooth solid. sec = { c: [x, y, z], u: width axis, v: height axis, hw, hh, p }
  // p shapes the section: 2 an ellipse, 3 to 4 a soft rounded box, 6 or more a crisp box with round corners.
  loft(mb, secs, o, seg = 16, caps = [true, true]) {
    seg = this.sg(seg);
    const rings = [];
    let run = 0;
    for (let s = 0; s < secs.length; s++) {
      const S = secs[s], u = S.u || [1, 0, 0], v = S.v || [0, 1, 0], p = S.p || 3, e = 2 / p, ring = [];
      if (s > 0) run += v3len(v3sub(S.c, secs[s - 1].c));
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2 + Math.PI / 4, cs = Math.cos(a), sn = Math.sin(a);
        const px = Math.sign(cs) * Math.pow(Math.abs(cs), e), py = Math.sign(sn) * Math.pow(Math.abs(sn), e);
        const pos = [S.c[0] + u[0] * S.hw * px + v[0] * S.hh * py, S.c[1] + u[1] * S.hw * px + v[1] * S.hh * py, S.c[2] + u[2] * S.hw * px + v[2] * S.hh * py];
        const gx = Math.sign(cs) * Math.pow(Math.abs(cs), 2 - e) / S.hw, gy = Math.sign(sn) * Math.pow(Math.abs(sn), 2 - e) / S.hh;
        const nn = v3norm([u[0] * gx + v[0] * gy, u[1] * gx + v[1] * gy, u[2] * gx + v[2] * gy]);
        ring.push(mb.vert(pos, nn, (k / seg) * (o.uvScale || 1) * (S.hw + S.hh) * 4, run * (o.uvScale || 1), o));
      }
      rings.push(ring);
    }
    for (let s = 0; s < rings.length - 1; s++) for (let k = 0; k < seg; k++) this._q(mb, rings[s][k], rings[s][k + 1], rings[s + 1][k + 1], rings[s + 1][k]);
    for (const [end, nb, on] of [[0, 1, caps[0]], [secs.length - 1, secs.length - 2, caps[1]]]) {
      if (!on) continue;
      const dir = v3norm(v3sub(secs[end].c, secs[nb].c));
      const ci = mb.vert(secs[end].c, dir, 0.5, 0.5, o);
      const ids = rings[end].map((id) => mb.vert([mb.pos[id * 3], mb.pos[id * 3 + 1], mb.pos[id * 3 + 2]], dir, 0, 0, o));
      for (let k = 0; k < seg; k++) this._t(mb, ci, ids[k], ids[k + 1]);
    }
    return mb;
  },
  // straight loft along z with sections [z, yTop, yBottom, halfWidth, p?] (stocks, hand guards, receivers)
  zloft(mb, rows, o, x = 0, p = 3, seg = 16, caps) {
    return this.loft(mb, rows.map((r) => ({ c: [x, (r[1] + r[2]) / 2, r[0]], u: [1, 0, 0], v: [0, 1, 0], hw: r[3], hh: Math.max(0.0005, (r[1] - r[2]) / 2), p: r[4] || p })), o, seg, caps);
  },
  // lathe: a profile [[t, r], ...] turned round an axis through c ('z' barrels, 'y' grenades, 'x' drums).
  // Flat shaded along the profile so steps stay crisp; ends close with flat caps, or a dark bore when asked.
  lathe(mb, prof, o, c = [0, 0, 0], axis = 'z', seg = 16, bore = null) {
    seg = this.sg(seg);
    const B = axis === 'z' ? [[0, 0, 1], [1, 0, 0], [0, 1, 0]] : axis === 'y' ? [[0, 1, 0], [0, 0, 1], [1, 0, 0]] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const [D, U, V] = B;
    const at = (t, r, a) => [c[0] + D[0] * t + (U[0] * Math.cos(a) + V[0] * Math.sin(a)) * r, c[1] + D[1] * t + (U[1] * Math.cos(a) + V[1] * Math.sin(a)) * r, c[2] + D[2] * t + (U[2] * Math.cos(a) + V[2] * Math.sin(a)) * r];
    const rad = (a) => [U[0] * Math.cos(a) + V[0] * Math.sin(a), U[1] * Math.cos(a) + V[1] * Math.sin(a), U[2] * Math.cos(a) + V[2] * Math.sin(a)];
    let run = 0;
    for (let i = 0; i < prof.length - 1; i++) {
      const [t0, r0] = prof[i], [t1, r1] = prof[i + 1], dt = t1 - t0, dr = r1 - r0, l = Math.hypot(dt, dr) || 1;
      if (r0 < 1e-5 && r1 < 1e-5) continue;
      const ring = [];
      for (const [t, r, v] of [[t0, r0, run], [t1, r1, run + l]]) {
        const row = [];
        for (let k = 0; k <= seg; k++) {
          const a = (k / seg) * Math.PI * 2, R = rad(a);
          const nn = v3norm([R[0] * dt / l - D[0] * dr / l, R[1] * dt / l - D[1] * dr / l, R[2] * dt / l - D[2] * dr / l]);
          row.push(mb.vert(at(t, r, a), nn, (k / seg) * Math.max(1, r * 40) * (o.uvScale || 1), v * (o.uvScale || 1) * 3, o));
        }
        ring.push(row);
      }
      run += l;
      for (let k = 0; k < seg; k++) this._q(mb, ring[0][k], ring[0][k + 1], ring[1][k + 1], ring[1][k]);
    }
    const end = (t, r, sgn, isBore) => {
      if (r < 1e-5) return;
      const nd = [D[0] * sgn, D[1] * sgn, D[2] * sgn];
      if (isBore) {
        const rb = Math.min(r * 0.8, bore.r), dep = bore.depth || r * 3;
        const outer = [], inner = [];
        for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2; outer.push(mb.vert(at(t, r, a), nd, 0, 0, o)); inner.push(mb.vert(at(t, rb, a), nd, 0, 0, o)); }
        for (let k = 0; k < seg; k++) this._q(mb, outer[k], outer[k + 1], inner[k + 1], inner[k]);
        const M = this.M.bore, w0 = [], w1 = [];
        for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2, R = rad(a); w0.push(mb.vert(at(t, rb, a), [-R[0], -R[1], -R[2]], 0, 0, M)); w1.push(mb.vert(at(t - sgn * dep, rb, a), [-R[0], -R[1], -R[2]], 0, 0, M)); }
        for (let k = 0; k < seg; k++) this._q(mb, w0[k], w0[k + 1], w1[k + 1], w1[k]);
        const cc = mb.vert(at(t - sgn * dep, 0, 0), nd, 0, 0, M);
        for (let k = 0; k < seg; k++) this._t(mb, cc, w1[k], w1[k + 1]);
        return;
      }
      const cc = mb.vert(at(t, 0, 0), nd, 0.5, 0.5, o), ids = [];
      for (let k = 0; k <= seg; k++) ids.push(mb.vert(at(t, r, (k / seg) * Math.PI * 2), nd, 0, 0, o));
      for (let k = 0; k < seg; k++) this._t(mb, cc, ids[k], ids[k + 1]);
    };
    const f = prof[0], g = prof[prof.length - 1], up = g[0] > f[0] ? 1 : -1;
    end(f[0], f[1], -up, bore && bore.end === 0);
    end(g[0], g[1], up, bore && bore.end === 1);
    return mb;
  },
  // a barrel along z: chamber, taper, optional steps; bore at the muzzle (z1 < z0)
  barrel(mb, z0, z1, y, r0, r1, o, x = 0, seg = 16) {
    const L = z1 - z0;
    return this.lathe(mb, [[z0, r0 * 1.0], [z0 + L * 0.08, r0], [z0 + L * 0.1, r0 * 0.92], [z1, r1]], o, [x, y, 0], 'z', seg, { end: 1, r: Math.min(r1 * 0.55, 0.0045) });
  },
  // a ring (annulus) along an axis: outer and inner walls and both faces, rIn > 0 (apertures, hoods, barrel bands)
  annulus(mb, c, rIn, rOut, len, o, axis = 'z', seg = 20) {
    seg = this.sg(seg);
    const B = axis === 'z' ? [[0, 0, 1], [1, 0, 0], [0, 1, 0]] : axis === 'y' ? [[0, 1, 0], [0, 0, 1], [1, 0, 0]] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const [D, U, V] = B;
    const P = (t, r, a) => [c[0] + D[0] * t + (U[0] * Math.cos(a) + V[0] * Math.sin(a)) * r, c[1] + D[1] * t + (U[1] * Math.cos(a) + V[1] * Math.sin(a)) * r, c[2] + D[2] * t + (U[2] * Math.cos(a) + V[2] * Math.sin(a)) * r];
    const R = (a, s) => [(U[0] * Math.cos(a) + V[0] * Math.sin(a)) * s, (U[1] * Math.cos(a) + V[1] * Math.sin(a)) * s, (U[2] * Math.cos(a) + V[2] * Math.sin(a)) * s];
    const h = len / 2;
    const band = (r, s, t0, t1) => { const A = [], Bv = []; for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; A.push(mb.vert(P(t0, r, a), R(a, s), k / seg, 0, o)); Bv.push(mb.vert(P(t1, r, a), R(a, s), k / seg, 1, o)); } for (let k = 0; k < seg; k++) this._q(mb, A[k], A[k + 1], Bv[k + 1], Bv[k]); };
    band(rOut, 1, -h, h); band(rIn, -1, -h, h);
    for (const t of [-h, h]) { const nd = [D[0] * Math.sign(t), D[1] * Math.sign(t), D[2] * Math.sign(t)], A = [], Bv = []; for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; A.push(mb.vert(P(t, rOut, a), nd, 0, 0, o)); Bv.push(mb.vert(P(t, rIn, a), nd, 0, 0, o)); } for (let k = 0; k < seg; k++) this._q(mb, A[k], A[k + 1], Bv[k + 1], Bv[k]); }
    return mb;
  },
  // a torus segment in the plane of two axes (sight hoods, sling loops, trigger guards seen from the side)
  arc(mb, c, R, r, a0, a1, o, u = [1, 0, 0], v = [0, 1, 0], seg = 12) {
    const pts = [];
    const n = this.sg(seg);
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([c[0] + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * R, c[1] + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * R, c[2] + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * R]); }
    mb.tube(pts, r, this.sg(7), o);
    return mb;
  },
  // small hex screw head or pin seen on the side of a receiver (skipped at third person detail)
  pin(mb, x, y, z, r, o, axis = 'x') { if (this.lod) return; this.lathe(mb, [[-0.0012, r], [0.0012, r * 0.9]], o, [x, y, z], axis, 6); },

  // ---------------------------------------------------------------- the sight kit (the line of sight is y = yl)
  // rear notch: a base with two ears whose tops sit on the line, the notch between them
  notch(mb, x, yl, z, o, hw = 0.011, gap = 0.0034, depth = 0.0042, h = 0.012, len = 0.006) {
    gap = Math.max(gap, hw * 0.28);
    this.slab(mb, [[z - len, yl - h], [z + len, yl - h], [z + len, yl - depth], [z - len, yl - depth]], hw * 2, o, x, 0.0012);
    for (const s of [-1, 1]) this.slab(mb, [[z - len * 0.7, yl - depth - 0.001], [z + len * 0.7, yl - depth - 0.001], [z + len * 0.5, yl], [z - len * 0.5, yl]], hw - gap, o, x + s * (gap + (hw - gap) / 2), 0.0008);
    return mb;
  },
  // front post: a thin blade whose tip is the aim point, on a base; ears or a ring hood guard it
  post(mb, x, yl, z, o, guard = 'ears', base = 0.012, pw = 0.0013) {
    this.slab(mb, [[z - 0.004, yl - base], [z + 0.004, yl - base], [z + 0.0025, yl], [z - 0.0025, yl]], pw * 2, o, x, 0.0005);
    this.slab(mb, [[z - 0.009, yl - base - 0.008], [z + 0.009, yl - base - 0.008], [z + 0.007, yl - base + 0.001], [z - 0.007, yl - base + 0.001]], 0.012, o, x, 0.0015);
    if (guard === 'ears') for (const s of [-1, 1]) this.slab(mb, [[z - 0.005, yl - base], [z + 0.005, yl - base], [z + 0.004, yl + 0.0015], [z - 0.004, yl + 0.0015]], 0.0022, o, x + s * 0.0075, 0.0006);
    else if (guard === 'hood') this.arc(mb, [x, yl - 0.002, z], 0.0085, 0.0011, -0.25, Math.PI + 0.25, o, [1, 0, 0], [0, 1, 0], 14);
    return mb;
  },
  // aperture (peep) rear sight: a thin ring centred on the line with a stem
  aperture(mb, x, yl, z, o, rIn = 0.0042, rOut = 0.0072, h = 0.014) {
    rOut = Math.min(rOut, rIn + 0.0022);
    this.annulus(mb, [x, yl, z], rIn, rOut, 0.0025, o, 'z', 22);
    this.slab(mb, [[z - 0.004, yl - h], [z + 0.006, yl - h], [z + 0.002, yl - rOut + 0.0008], [z - 0.0015, yl - rOut + 0.0008]], 0.0045, o, x, 0.0008);
    for (const s of [-1, 1]) this.slab(mb, [[z - 0.005, yl - h], [z + 0.007, yl - h], [z + 0.004, yl - rOut - 0.005], [z - 0.003, yl - rOut - 0.005]], 0.0022, o, x + s * 0.009, 0.0006);
    return mb;
  },
  // open reflex or holographic sight: a mount, a hood that frames a large window and the red dot on the line.
  // Nothing sits in the window (the game draws no glass), so the target is always clear.
  reflex(mb, x, yl, z, o, hw = 0.017, hh = 0.015, len = 0.04, dot = [1, 0.16, 0.08], boxy = false) {
    const yb = yl - hh - 0.004;
    this.slab(mb, [[z - len * 0.5, yb - 0.012], [z + len * 0.5, yb - 0.012], [z + len * 0.5, yb], [z - len * 0.5, yb]], hw * 2 + 0.006, o, x, 0.002);
    if (boxy) {
      for (const s of [-1, 1]) this.slab(mb, [[z - len * 0.45, yb - 0.001], [z + len * 0.45, yb - 0.001], [z + len * 0.4, yl + hh], [z - len * 0.45, yl + hh]], 0.0035, o, x + s * (hw + 0.00175), 0.0008);
      this.slab(mb, [[z - len * 0.45, yl + hh], [z + len * 0.4, yl + hh], [z + len * 0.4, yl + hh + 0.0035], [z - len * 0.45, yl + hh + 0.0035]], hw * 2 + 0.007, o, x, 0.0008);
    } else {
      // a tube hood seen end on: a ring whose bottom sits in the base
      this.annulus(mb, [x, yl, z - len * 0.15], Math.min(hw, hh) + 0.0005, Math.min(hw, hh) + 0.0042, len * 0.55, o, 'z', 22);
    }
    // the emitter under the window and the dot (a tiny glowing bead exactly on the line)
    this.slab(mb, [[z + len * 0.2, yb], [z + len * 0.42, yb], [z + len * 0.42, yb + 0.006], [z + len * 0.22, yb + 0.004]], 0.008, o, x, 0.001);
    mb.ellipsoid([x, yl, z - len * 0.15], [0.0006, 0.0006, 0.0004], 6, 4, this.glow(dot, 40));
    return mb;
  },
  // telescopic sight on the line y: objective bell at the front, ocular at the back, turrets, coated lenses
  scope(mb, x, y, zRear, zFront, r, o, rings = true) {
    const L = zRear - zFront, M = this.M;
    this.lathe(mb, [[zRear, r * 1.05], [zRear - 0.012, r * 1.18], [zRear - 0.05, r * 1.12], [zRear - 0.07, r * 0.72], [zFront + 0.075, r * 0.72], [zFront + 0.045, r * 1.38], [zFront, r * 1.42]], o, [x, y, 0], 'z', 22);
    this.lathe(mb, [[zRear + 0.002, r * 0.95], [zRear - 0.006, r * 0.95]], M.rubber, [x, y, 0], 'z', 20);
    const zm = zFront + L * 0.48;
    this.lathe(mb, [[zm + 0.022, r * 0.85], [zm + 0.018, r * 1.02], [zm - 0.018, r * 1.02], [zm - 0.022, r * 0.85]], o, [x, y, 0], 'z', 20);
    this.lathe(mb, [[y + r * 0.9, r * 0.38], [y + r * 1.55, r * 0.42], [y + r * 1.62, r * 0.36]], o, [x, 0, zm], 'y', 12);
    this.lathe(mb, [[x + r * 0.9, r * 0.38], [x + r * 1.5, r * 0.4]], o, [0, y, zm], 'x', 12);
    mb.ellipsoid([x, y, zFront + 0.001], [r * 1.32, r * 1.32, 0.003], 18, 6, M.lens);
    mb.ellipsoid([x, y, zRear - 0.003], [r * 0.9, r * 0.9, 0.003], 18, 6, M.lens);
    if (rings) for (const z of [zRear - 0.085, zFront + 0.095]) { this.annulus(mb, [x, y, z], r * 0.72, r * 0.95, 0.014, M.dark, 'z', 18); this.slab(mb, [[z - 0.01, y - r * 1.6], [z + 0.01, y - r * 1.6], [z + 0.007, y - r * 0.8], [z - 0.007, y - r * 0.8]], r * 1.2, M.dark, x, 0.002); }
    return mb;
  },

  // ---------------------------------------------------------------- bigger parts
  // pistol grip: a tilted loft from the receiver down, with gentle finger swells at the front
  pgrip(mb, o, z0 = 0, y0 = 0.004, len = 0.1, tilt = 0.3, hw = 0.015, depth = 0.025, swell = true) {
    const dir = [0, -Math.cos(tilt), Math.sin(tilt)], fw = [0, -Math.sin(tilt), -Math.cos(tilt)], secs = [];
    const n = this.lod ? 5 : 9;
    for (let i = 0; i <= n; i++) {
      const t = i / n, d = depth * (1 + 0.12 * Math.sin(t * Math.PI)) * (i === n ? 0.94 : 1);
      const bump = swell && !this.lod ? Math.max(0, Math.sin(t * Math.PI * 3.2 - 0.6)) * 0.0022 : 0;
      secs.push({ c: [0, y0 + dir[1] * len * t + fw[1] * bump, z0 + dir[2] * len * t + fw[2] * bump], u: [1, 0, 0], v: fw, hw: hw * (0.94 + 0.08 * Math.sin(t * Math.PI)), hh: d, p: 2.6 });
    }
    return this.loft(mb, secs, o, 14);
  },
  // trigger and guard below the receiver; z = trigger position
  trig(mb, z = -0.03, y = 0, guard = true, o) {
    const M = this.M;
    mb.tube([[0, y - 0.002, z - 0.003], [0, y - 0.016, z - 0.005], [0, y - 0.024, z + 0.003]], [0.0034, 0.003, 0.0026], this.sg(6), o || M.blued);
    if (guard) this.slab(mb, [[z - 0.034, y + 0.002], [z - 0.032, y - 0.024], [z - 0.02, y - 0.034], [z + 0.02, y - 0.034], [z + 0.028, y - 0.026], [z + 0.03, y + 0.002], [z + 0.024, y + 0.002], [z + 0.022, y - 0.022], [z + 0.016, y - 0.028], [z - 0.018, y - 0.028], [z - 0.026, y - 0.02], [z - 0.028, y + 0.002]], 0.006, o || M.blued, 0, 0.0012);
  },
  // picatinny rail: base and cross slots
  pic(mb, y, z0, z1, o, hw = 0.011, x = 0) {
    const a = Math.min(z0, z1), b = Math.max(z0, z1);
    this.slab(mb, [[a, y - 0.004], [b, y - 0.004], [b, y + 0.002], [a, y + 0.002]], hw * 2, o, x, 0.0015);
    if (this.lod) return;
    for (let z = a + 0.005; z < b - 0.003; z += 0.01) this.slab(mb, [[z - 0.0026, y + 0.002], [z + 0.0026, y + 0.002], [z + 0.0022, y + 0.0055], [z - 0.0022, y + 0.0055]], hw * 2 + 0.002, o, x, 0.0009);
  },
  // straight or curved box magazine, top front corner at [z0, y0], hanging down len, w wide; curve bends it forward
  boxMag(mb, z0, y0, len, depth, w, o, curve = 0, ribs = true, rake = 0) {
    const n = this.lod ? 4 : 8, front = [], back = [];
    for (let i = 0; i <= n; i++) { const t = i / n, y = y0 - len * t, dz = -curve * t * t - rake * t; front.push([z0 + dz, y]); back.push([z0 + depth + dz + curve * 0.25 * t, y]); }
    const pts = [...front, ...back.reverse()];
    this.slab(mb, pts, w, o, 0, 0.0025);
    const bot = front[n], botB = back[0];
    this.slab(mb, [[bot[0] - 0.003, bot[1] + 0.006], [botB[0] + 0.003, botB[1] + 0.006], [botB[0] + 0.004, botB[1] - 0.004], [bot[0] - 0.004, bot[1] - 0.004]], w + 0.004, o, 0, 0.002);
    if (ribs && !this.lod) for (const s of [-1, 1]) { const k = 0.25, a = front[Math.round(n * k)], b = front[Math.round(n * 0.8)]; this.slab(mb, [[a[0] + 0.007, a[1]], [a[0] + depth * 0.55, a[1]], [b[0] + depth * 0.55, b[1]], [b[0] + 0.007, b[1]]], 0.002, o, s * (w / 2 + 0.0006), 0.0006); }
    return mb;
  },
  muzzleFlashGeometry() {
    // crossed petals and a star, emissive; scaled and spun per shot
    const mb = new ModelBuilder();
    const hot = { color: [1, 0.72, 0.38], emissive: 14, rough: 1, metal: 0 }, core = { color: [1, 0.9, 0.7], emissive: 22, rough: 1, metal: 0 };
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI, ca = Math.cos(a) * 0.035, sa = Math.sin(a) * 0.035;
      mb.quad([[-ca, -sa, 0.0], [ca, sa, 0.0], [ca * 0.4, sa * 0.4, -0.13], [-ca * 0.4, -sa * 0.4, -0.13]], [[0, 0], [1, 0], [1, 1], [0, 1]], hot);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a);
      mb.quad([[0, 0, -0.01], [c * 0.07 - s * 0.012, s * 0.07 + c * 0.012, -0.02], [c * 0.09, s * 0.09, -0.025], [c * 0.07 + s * 0.012, s * 0.07 - c * 0.012, -0.02]], [[0, 0], [1, 0], [1, 1], [0, 1]], hot);
    }
    mb.ellipsoid([0, 0, -0.03], [0.022, 0.022, 0.05], 8, 5, core);
    return mb.geometry();
  },

  // ---------------------------------------------------------------- legacy primitives (kept for other systems)
  prof(mb, pts, w, o, cx = 0, bevel = 0.004) { this.slab(mb, pts, w, o, cx, bevel); },
  bar(mb, z0, z1, y, r0, r1, o, seg = 14, x = 0) { mb.tube([[x, y, z0], [x, y, z1]], [r0, r1 === undefined ? r0 : r1], this.sg(seg), o); },
  box(mb, x, y, z, hx, hy, hz, o) { mb.box([x, y, z], [hx, hy, hz], o); },
  rbox(mb, z0, z1, y0, y1, w, o, cx = 0, ch = 0.006) { this.slab(mb, [[z0, y0 + ch], [z0 + ch, y0], [z1 - ch, y0], [z1, y0 + ch], [z1, y1 - ch], [z1 - ch, y1], [z0 + ch, y1], [z0, y1 - ch]], w, o, cx, Math.min(0.003, w * 0.2)); },
  ring(mb, z, y, r, t, o, x = 0) { this.lathe(mb, [[z + t, r * 0.92], [z + t * 0.6, r], [z - t * 0.6, r], [z - t, r * 0.92]], o, [x, y, 0], 'z', 16); },
  grip(mb, o, w = 0.03, len = 0.11, tilt = 0.32) { this.pgrip(mb, o, 0, 0.004, len, tilt, w / 2, 0.024); },
  trigger(mb, z = -0.03) { this.trig(mb, z); },
  rail(mb, y, z0, z1, o) { this.pic(mb, y, z0, z1, o); },

  // ---------------------------------------------------------------- hands: fingers wrapped around a bar on the local Y axis
  // palm on the +X side, fingers wrap around the front (-Z); armDir is the forearm direction in the same local frame.
  // Skin goes into skinMb when given (so bare hands get the skin shading and sleeves the cloth).
  // opt.trig: the index finger reaches for a trigger; opt.noSleeve: only the hand and wrist.
  handInto(mb, style, armDir, rb = 0.017, team = 1, skinMb, opt = {}) {
    const S = opt.S || this.handStyle(style, team), k = rb / 0.017, ad = v3norm(armDir), bare = skinMb || mb, H = HandKit, Y = [0, 1, 0], sup = opt.sup;
    const gloved = !S.skin, back = gloved ? mb : bare, moon = style === 'moon', g = gloved ? 0.0022 : 0;
    const fy = [0.0165, -0.0065, -0.0295, -0.0505], fr = [0.0112, 0.0118, 0.0113, 0.0099], fingers = []; let heel, wrist, thumb, line;
    if (sup) {
      // the support hand: the stock rests in the palm, the fingers come up its far side, the thumb lies along the near side
      const { hb, hw, a } = sup, c = Math.cos(a), sn = Math.sin(a), far = (y) => -(hw + sn * y) / c, near = (y) => (hw - sn * y) / c;
      heel = [hb + 0.0185, -0.03, Math.max(0.03, near(-0.03) * 0.8 + 0.008)]; wrist = v3add(heel, v3mul(ad, 0.036));
      line = [[hb + 0.0118, -0.0165, far(-0.0165) * 0.62], [hb + 0.0148, -0.0175, far(-0.0175) * 0.2], [hb + 0.0168, -0.022, near(-0.02) * 0.36], heel, wrist, v3add(wrist, v3mul(ad, 0.05))];
      for (let i = 0; i < 4; i++) { const y = fy[i], r = fr[i], z = far(y) - r - g, L = [0.92, 1.04, 1, 0.8][i]; fingers.push([[hb + 0.011, y, far(y) * 0.5], [hb + r * 0.75, y + 0.0005, z * 0.93], [hb * 0.42, y + 0.001, z - 0.0012], [hb * 0.42 - 0.021 * L, y + 0.001, z - 0.0004], [hb * 0.42 - 0.039 * L, y + 0.0005, z + 0.0025]]); }
      const tz = (y) => near(y) + 0.0122 + g; thumb = [[hb + 0.01, -0.02, near(-0.02) * 0.72], [hb * 0.62, 0.004, tz(0.004) + 0.001], [hb * 0.16, 0.03, tz(0.03)], [hb * 0.02, 0.054, tz(0.054) - 0.0006], [hb * 0.04, 0.072, tz(0.072) - 0.0026]];
    } else {
      heel = [0.041 * k + 0.001, -0.029, 0.047]; wrist = v3add(heel, v3mul(ad, 0.034));
      line = [[0.0285 * k, -0.0165, -0.0225 - 0.006 * (k - 1)], [0.0375 * k, -0.0175, 0.0], [0.0405 * k, -0.021, 0.024], heel, wrist, v3add(wrist, v3mul(ad, 0.05))];
      for (let i = 0; i < 4; i++) {
        const y = fy[i], r = fr[i], e = [0.94, 1.03, 1, 0.88][i], f = rb + r * 0.92;
        fingers.push(opt.trig && i === 0
          ? [[0.036 * k, y - 0.002, -0.004], [0.033 * k, y + 0.003, -0.026], [0.025 * k, y + 0.008, -0.05], [0.006 * k, y + 0.0095, -0.062], [-0.01 * k, y + 0.009, -0.058]]
          : [[0.036 * k, y - 0.003, 0.002], [0.0295 * k, y - 0.001, -f * 0.86], [0.004 * k, y + 0.001, -f * 1.1 * e], [-f * 0.8, y + 0.0015, -f * 0.66 * e], [-f * 0.95, y + 0.001, f * 0.28 * e]]);
      }
      thumb = [[0.029 * k, -0.012, 0.034], [0.017 * k, 0.012, 0.034 * k + 0.004], [-0.004 * k, 0.029, 0.029 * k + 0.002], [-0.021 * k, 0.0405, 0.013 * k], [-0.0255 * k, 0.046, -0.006]];
    }
    // the back of the hand: from the knuckles over the palm and heel into the wrist, one skin
    H.loft(back, line, [0.039, 0.0455, 0.0435, 0.036, 0.0285, 0.029], [0.0078, 0.0138, 0.0165, 0.0185, 0.0195, 0.0222], Y, [1, 0, 0], S.hand, { seg: 40, warm: S.skin ? fy.map((y) => -0.0165 - y) : null,
      grow: g, sq: 2.7, bump: (t, w, up) => { let d = 0; if (up > 0) for (let i = 0; i < 4; i++) { const y = -0.0165 - fy[i], q = (w - (-y)) / 0.0072; d += Math.exp(-q * q) * (0.0066 * Math.exp(-(((t - 0.13) / 0.07) ** 2)) + 0.0016 * Math.exp(-(((t - 0.3) / 0.16) ** 2))); } return d * up; } });
    // the ball of the thumb melts into the palm
    if (sup) { const b = HandKit.curve(thumb, 0.1); H.loft(back, [v3add(heel, [-0.006, 0.004, -0.004]), v3add(v3mul(heel, 0.45), v3mul(b, 0.55)), HandKit.curve(thumb, 0.16), HandKit.curve(thumb, 0.3)], [0.011, 0.0185, 0.0168, 0.0125], [0.01, 0.0165, 0.0155, 0.012], Y, [1, 0, 0], S.hand, { grow: g }); }
    else back.ellipsoid([0.0275 * k, -0.013, 0.031], [0.0175 + g, 0.0275 + g, 0.0185 + g], Math.round(24 * HandKit.q), Math.round(18 * HandKit.q), S.hand);
    const dig = (path, r, th) => {
      const o = { axis: th ? (sup ? [1, 0, 0] : [0.35, 0.55, 0.75]) : Y, mid: th ? [0.01, sup ? 0.03 : 0.0, -0.004] : [0, path[2][1], opt.trig && path === fingers[0] ? -0.02 : 0], thumb: th };
      if (moon) { H.finger(mb, path, r * 1.16, S.hand, o); return; }
      H.finger(bare, path, r, S.bare || this.handStyle('ww2', team).hand, Object.assign({ from: gloved ? (th ? 0.47 : 0.35) : 0, warm: true, nail: S.nail2 === undefined ? { color: [0.9, 0.67, 0.56], rough: 0.32, metal: 0 } : S.nail2 }, o));
      // fingerless gloves: the first joint is covered, with a stitched edge
      if (gloved) { const cut = th ? 0.52 : 0.4; H.finger(mb, path, r, S.hand, Object.assign({}, o, { to: cut, grow: 0.0021, rings: 12 })); H.finger(mb, path, r, S.strap || S.cuff, Object.assign({}, o, { from: cut - 0.05, to: cut, grow: 0.0031, rings: 3 })); }
    };
    fingers.forEach((f, i) => dig(f, fr[i], false)); dig(thumb, 0.0136, true);
    if (gloved && !moon) {
      // moulded guards on the knuckles and the back of the hand, and a wrist strap
      const hard = S.hard || { color: [0.15, 0.155, 0.16], rough: 0.5, metal: 0.05 }, K = HandKit.curve(line, 0.15), B = HandKit.curve(line, 0.42);
      for (let i = 0; i < 4; i++) mb.ellipsoid([K[0] + 0.0118, fy[i], K[2]], [0.006, 0.0088, 0.0112], 10, 7, hard);
      mb.ellipsoid([B[0] + 0.0172, -0.02, B[2]], [0.005, 0.0215, 0.0135], 12, 7, hard);
      H.loft(mb, [v3add(wrist, v3mul(ad, -0.006)), v3add(wrist, v3mul(ad, 0.006)), v3add(wrist, v3mul(ad, 0.018))], [0.0325, 0.033, 0.0325], [0.0245, 0.025, 0.0252], Y, [1, 0, 0], S.strap || S.cuff, { grow: 0.002 });
    }
    if (opt.noSleeve) return { wrist, ad };
    // the cuff, then a sleeve with real folds swelling toward the elbow
    const at = (d) => v3add(wrist, v3mul(ad, d)), folds = (t, w, up, a) => 0.0028 * Math.sin(t * 46 + Math.sin(a) * 2.2 + 0.6 * Math.sin(a * 2 + 1)) * (1 - 0.35 * t) + 0.0016 * Math.sin(t * 23 - a * 1.4);
    H.loft(mb, [at(0.03), at(0.036), at(0.06), at(0.066)], [0.033, 0.0385, 0.0405, 0.036], [0.029, 0.034, 0.036, 0.032], Y, [1, 0, 0], S.cuff, {});
    H.loft(mb, [at(0.056), at(0.075), at(0.18), at(0.34), at(0.52), at(0.74)], [0.037, 0.0445, 0.0515, 0.06, 0.068, 0.077], [0.033, 0.04, 0.046, 0.053, 0.06, 0.068], Y, [1, 0, 0], S.sleeve, { bump: S.fold ? folds : null, rings: 34, seg: 26 });
    if (S.band) H.loft(mb, [at(0.29), at(0.32), at(0.35)], [0.0615, 0.0625, 0.063], [0.0545, 0.0555, 0.056], Y, [1, 0, 0], S.band, { grow: 0.0032 });
    if (S.bracer) H.loft(mb, [at(0.066), at(0.1), at(0.2)], [0.046, 0.0475, 0.054], [0.041, 0.043, 0.048], Y, [1, 0, 0], S.bracer, { grow: 0.002 });
    return { wrist, ad };
  },
  handStyle(style, team) {
    const M = this.M;
    const tc = team === 2 ? [0.72, 0.36, 0.2] : [0.3, 0.5, 0.78];
    const skin = { color: [0.84, 0.57, 0.42], rough: 0.52, metal: 0 };
    const nail = { color: [0.74, 0.55, 0.48], rough: 0.28, metal: 0 };
    if (style === 'ancient') return { hand: skin, nail, cuff: M.darkLeather, sleeve: { layer: LAYER.cloth, color: [0.78, 0.7, 0.56], rough: 0.95, metal: 0, uvScale: 3 }, bracer: M.bronze, skin: true };
    if (style === 'modern') return { hand: { layer: LAYER.cloth, color: [0.62, 0.57, 0.42], rough: 0.85, metal: 0, uvScale: 2.5 }, cuff: { layer: LAYER.cloth, color: [0.5, 0.47, 0.36], rough: 0.95, metal: 0, uvScale: 3 }, strap: { layer: LAYER.cloth, color: [0.3, 0.3, 0.27], rough: 0.85, metal: 0, uvScale: 6 }, sleeve: { layer: LAYER.cloth, color: team === 2 ? [0.5, 0.44, 0.34] : [0.36, 0.4, 0.34], rough: 0.95, metal: 0, uvScale: 2.8 }, band: { layer: LAYER.cloth, color: tc, rough: 0.9, metal: 0, uvScale: 4 }, fold: true };
    if (style === 'moon') return { hand: { layer: LAYER.cloth, color: [0.86, 0.86, 0.84], rough: 0.8, metal: 0, uvScale: 4 }, cuff: M.hullDark, sleeve: { layer: LAYER.cloth, color: [0.88, 0.88, 0.86], rough: 0.85, metal: 0, uvScale: 3 }, band: { layer: LAYER.cloth, color: tc, rough: 0.8, metal: 0, uvScale: 4 }, fold: true };
    return { hand: skin, nail, cuff: { layer: LAYER.cloth, color: team === 2 ? [0.4, 0.33, 0.25] : [0.3, 0.33, 0.27], rough: 0.95, metal: 0, uvScale: 3 }, sleeve: { layer: LAYER.cloth, color: team === 2 ? [0.46, 0.38, 0.28] : [0.36, 0.39, 0.3], rough: 0.95, metal: 0, uvScale: 2.6 }, band: { layer: LAYER.cloth, color: tc, rough: 0.9, metal: 0, uvScale: 4 }, fold: true, skin: true };
  },
  // where a hand sits in the gun frame. h: { p, axis (local Y), palm (local +X), arm (forearm direction), rb, trig, sup, mirror }
  // mirror makes a left hand: the right hand geometry reflected across its local X
  frame(h) {
    const y = V3(...h.axis).normalize(), p0 = V3(...h.palm), p = p0.addScaledVector(y, -p0.dot(y)).normalize(), x = h.mirror ? p.clone().negate() : p, z = V3().crossVectors(x, y);
    const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(h.p[0], h.p[1], h.p[2]);
    if (h.mirror) m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    const a = V3(...h.arm).normalize();
    return { m, ad: [a.dot(x) * (h.mirror ? -1 : 1), a.dot(y), a.dot(z)] };
  },
  // Returns { mb, skin, m }: mb holds the sleeve (and gloves), skin the bare skin when the style has it.
  hand(style, h, team) {
    const f = this.frame(h), mb = new ModelBuilder(), skin = new ModelBuilder();
    this.handInto(mb, style, f.ad, h.rb, team, skin, { trig: h.trig, sup: h.sup });
    return { mb, skin, m: f.m };
  },
  // the outline of a weapon where it is held: cut its body with planes across the barrel, return { cx, hw, y0, y1 }
  section(mb, z0, yc) {
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1; const P = mb.pos, I = mb.idx, pts = [];
    for (const z of [z0 - 0.025, z0, z0 + 0.025]) for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = I[t + e] * 3, b = I[t + (e + 1) % 3] * 3, za = P[a + 2] - z, zb = P[b + 2] - z; if ((za < 0) === (zb < 0)) continue;
      const u = za / (za - zb), x = lerp(P[a], P[b], u), y = lerp(P[a + 1], P[b + 1], u); if (Math.abs(y - yc) < 0.06 && Math.abs(x) < 0.07) pts.push([x, y]);
    }
    if (!pts.length) return null;
    for (const q of pts) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    for (const q of pts) if (q[1] < y0 + 0.05) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); }
    return { cx: (x0 + x1) / 2, hw: (x1 - x0) / 2, y0, y1 };
  },
  // both hands of a weapon, fitted to its shape: { r, l } (l is null for one handed weapons)
  holds(info, gun) {
    if (info._holds) return info._holds;
    const rh = info.rh, lh = info.lh, c = Math.cos(rh.tilt || 0), sn = Math.sin(rh.tilt || 0); let r, l = null;
    if (info.bow) {
      l = { p: [0, 0, 0], axis: [0, 1, 0], palm: [-1, 0, 0.3], arm: [-0.45, -0.35, 0.8], rb: 0.019, mirror: true };
      r = { p: [0, 0, 0.03], axis: [0, 1, 0], palm: [1, 0, 0], arm: [0.4, -0.3, 0.85], rb: 0.012 };
    } else {
      r = { p: rh.p, axis: rh.axisY ? [0, 1, 0] : rh.axisZ ? [0, 0, -1] : [0, c, -sn], palm: rh.axisZ ? [0, -0.4, 0] : [1, 0, 0], arm: rh.axisZ ? [0.35, -0.55, 0.75] : [0.25, -0.6, 0.75], rb: rh.axisZ ? 0.016 : 0.017, trig: gun && !rh.axisY && !rh.axisZ };
      if (lh) {
        if (lh.top) l = { p: lh.p, axis: [1, 0, 0], palm: [0, 1, 0], arm: [-0.45, -0.25, 0.85], rb: 0.012, mirror: true };
        else if (lh.support) l = { p: [lh.p[0] - 0.006, lh.p[1] - 0.016, lh.p[2] - 0.012], axis: [0.1, c, -sn], palm: [-0.96, 0, 0.28], arm: [-0.42, -0.6, 0.68], rb: 0.031, mirror: true };
        else if (lh.vertical) l = { p: lh.p, axis: [0, 1, 0.05], palm: [-0.4, 0, 0.9], arm: [-0.4, -0.55, 0.75], rb: lh.r || 0.018, mirror: true };
        else {
          const q = this.section(info.body, lh.p[2], lh.p[1]), w = q ? clamp(q.hw, 0.014, 0.042) : lh.r || 0.02, h = q ? clamp((q.y1 - q.y0) / 2, 0.016, 0.03) : w, a = 0.52;
          l = { p: [q ? q.cx : lh.p[0], (q ? q.y0 : lh.p[1] - w) + h, lh.p[2]], axis: [-Math.sin(a), 0, -Math.cos(a)], palm: [0, -1, 0], arm: [-0.42, -0.62, 0.7], rb: w, mirror: true, sup: { hb: h, hw: w, a } };
        }
      }
    }
    return (info._holds = { r, l });
  },

  // ---------------------------------------------------------------- building
  build(id, lod = 0) {
    const ck = lod ? id + '#tp' : id;
    let g = this.cache.get(ck);
    if (g) return g;
    const [name, variant] = id.split(':');
    const f = this.models[name];
    if (!f) throw new Error('no gun model ' + id);
    const P = { body: new ModelBuilder(), mag: null, bolt: null, extra: null, variant };
    const lod0 = this.lod; this.lod = lod;
    let info;
    try { info = f.call(this, P, this.M) || {}; } finally { this.lod = lod0; }
    g = Object.assign(P, { muzzle: [0, 0.05, -0.7], sightY: 0.09, sightZ: 0.05, eject: [0.03, 0.06, -0.05], len: 1, rh: { p: [0, -0.04, 0.02], tilt: 0.32 }, lh: { p: [0, 0.02, -0.32] }, adsDist: 0.16 }, info);
    if (g.sight) { g.sightY = g.sight.y; g.sightZ = g.sight.z; g.sightX = g.sight.x || 0; g.adsDist = (g.sight.eye || 0.2) - 0.16; if (g.sight.type === 'scope') g.scope = true; }
    // where the hands go during a reload: the middle of the magazine and the bolt
    const mid = (mb) => { if (!mb || !mb.n) return null; const b = mbBounds(mb); return [(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, (b.mn[2] + b.mx[2]) / 2, b.mn[1]]; };
    if (!g.magAt) g.magAt = mid(g.mag);
    if (!g.boltAt) g.boltAt = mid(g.bolt);
    this.cache.set(ck, g);
    return g;
  },
  // the whole weapon at third person detail, merged; the buckler separate (it rides on the forearm)
  thirdPerson(key) {
    this._tp = this._tp || new Map();
    let t = this._tp.get(key);
    if (t) return t;
    const d = WEAPONS[key];
    const g = this.build(d ? d.model : key, 1), mb = new ModelBuilder(), I = new THREE.Matrix4();
    for (const part of [g.body, g.mag, g.bolt, g.extra]) if (part && part.n && !(part === g.extra && g.shield)) mbAppend(mb, part, I);
    t = { mb, shield: g.shield && g.extra ? g.extra : null, info: g };
    this._tp.set(key, t);
    return t;
  },
  models: {},
  arrowInto(mb, z0) {
    const M = this.M;
    mb.tube([[0, 0, z0 + 0.04], [0, 0, z0 - 0.7]], [0.0045, 0.0045], 6, M.ash);
    mb.extrude([[-0.012, 0], [0, 0.03], [0.012, 0], [0, -0.006]].map(([a, c]) => [a, c]), 0.003, 0.002, (p) => [p[0], p[2], z0 - 0.7 - p[1]], M.bronze);
    mb.tube([[0, 0, z0 - 0.69], [0, 0, z0 - 0.71]], [0.0058, 0.0052], 6, M.cord);
    mb.tube([[0, 0, z0 + 0.045], [0, 0, z0 + 0.03]], [0.005, 0.0048], 6, M.darkLeather);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const c = Math.cos(a), s = Math.sin(a); mb.quad([[c * 0.003, s * 0.003, z0 + 0.0], [c * 0.016, s * 0.016, z0 - 0.02], [c * 0.014, s * 0.014, z0 - 0.09], [c * 0.003, s * 0.003, z0 - 0.1]], [[0, 0], [1, 0], [1, 1], [0, 1]], i ? M.feather : M.redFeather); }
  },
};
function mb_ring(mb, z, y, o) { mb.tube([[0, y, z - 0.002], [0, y, z + 0.002]], [0.009, 0.009], 12, o); }
