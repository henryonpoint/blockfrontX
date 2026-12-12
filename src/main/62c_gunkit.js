// ================================================================ gun kit: procedural weapon models, hands and sleeves
// Every weapon is modelled in metres in a gun frame: barrel along -Z, up +Y, the top of the pistol grip at the origin.
// The same geometry feeds the first person view model, the item icon, the dropped item and the soldiers' rifles.
// GK.build(modelId) -> { body, mag, bolt, extra, muzzle, sightY, sightZ, eject, rh, lh, len } (ModelBuilders + data)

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

const GK = {
  cache: new Map(),
  // physically based material presets: layer from the texture arrays, tint, roughness, metalness
  get M() {
    if (this._M) return this._M;
    const L = LAYER;
    this._M = {
      blued: { layer: L.iron, color: [0.34, 0.36, 0.42], metal: 0.92, rough: 0.32, uvScale: 3.2 },
      worn: { layer: L.iron, color: [0.5, 0.5, 0.48], metal: 0.82, rough: 0.46, uvScale: 3.2 },
      dark: { layer: L.iron, color: [0.2, 0.2, 0.215], metal: 0.65, rough: 0.52, uvScale: 3.6 },
      steel: { layer: L.iron, color: [0.72, 0.73, 0.75], metal: 1, rough: 0.24, uvScale: 3 },
      walnut: { layer: L.oak_planks, color: [0.74, 0.47, 0.3], metal: 0, rough: 0.4, uvScale: 2.4 },
      beech: { layer: L.birch_planks, color: [0.86, 0.64, 0.42], metal: 0, rough: 0.46, uvScale: 2.4 },
      ash: { layer: L.pine_planks, color: [0.92, 0.82, 0.62], metal: 0, rough: 0.6, uvScale: 2.6 },
      polymer: { layer: L.leather, color: [0.17, 0.17, 0.18], metal: 0, rough: 0.62, uvScale: 6 },
      tan: { layer: L.leather, color: [0.6, 0.52, 0.38], metal: 0, rough: 0.66, uvScale: 6 },
      olive: { layer: L.leather, color: [0.34, 0.36, 0.25], metal: 0, rough: 0.6, uvScale: 6 },
      rubber: { layer: L.leather, color: [0.07, 0.07, 0.075], metal: 0, rough: 0.86, uvScale: 9 },
      brass: { layer: L.iron, color: [1.0, 0.76, 0.42], metal: 1, rough: 0.28, uvScale: 3 },
      bronze: { layer: L.iron, color: [0.86, 0.58, 0.32], metal: 0.95, rough: 0.36, uvScale: 2.6 },
      leather: { layer: L.leather, color: [0.62, 0.42, 0.26], metal: 0, rough: 0.7, uvScale: 4 },
      darkLeather: { layer: L.leather, color: [0.3, 0.2, 0.13], metal: 0, rough: 0.72, uvScale: 4 },
      cord: { layer: L.cloth, color: [0.8, 0.74, 0.6], metal: 0, rough: 0.9, uvScale: 8 },
      lens: { color: [0.03, 0.05, 0.07], metal: 0.4, rough: 0.04 },
      hull: { layer: L.hull_panel, color: [0.9, 0.91, 0.93], metal: 0.2, rough: 0.34, uvScale: 3 },
      hullDark: { layer: L.hull_panel, color: [0.26, 0.28, 0.31], metal: 0.5, rough: 0.4, uvScale: 3 },
      olivePaint: { layer: L.iron, color: [0.34, 0.37, 0.26], metal: 0.25, rough: 0.55, uvScale: 3 },
      feather: { color: [0.86, 0.84, 0.78], metal: 0, rough: 0.9 },
      redFeather: { color: [0.62, 0.16, 0.1], metal: 0, rough: 0.9 },
    };
    // handling wear and grime so nothing reads as flat plastic: a soft blotchy variation in the finish, faces that
    // look up catch a little polish, faces underneath sit darker
    const wear = (o, k) => {
      const c = o.color;
      o.colorFn = (p, n) => { const v = rand01(Math.floor(p[0] * 28 + 500), Math.floor(p[1] * 28 + 500), Math.floor(p[2] * 28 + 500), 7) - 0.5, up = Math.max(0, n[1]) * k; return [c[0] * (1 + v * 0.1 + up), c[1] * (1 + v * 0.1 + up), c[2] * (1 + v * 0.09 + up)]; };
      o.aoFn = (p, n) => 1 - Math.max(0, -n[1]) * 0.22;
    };
    for (const key of ['blued', 'worn', 'dark', 'walnut', 'beech', 'ash', 'polymer', 'tan', 'olive', 'olivePaint', 'bronze', 'leather', 'darkLeather', 'hullDark']) wear(this._M[key], key === 'polymer' || key === 'dark' ? 0.05 : 0.08);
    return this._M;
  },
  glow(c, e = 6) { return { color: c, emissive: e, rough: 0.3, metal: 0 }; },

  // ---------------------------------------------------------------- primitives in the gun frame
  // side profile (z, y pairs) extruded across x with a chamfered rim; w = thickness, cx = centre in x
  prof(mb, pts, w, o, cx = 0, bevel = 0.004) { mb.extrude(pts, w, bevel, (p) => [cx - p[2], p[1], p[0]], o); },
  // bar along z
  bar(mb, z0, z1, y, r0, r1, o, seg = 14, x = 0) { mb.tube([[x, y, z0], [x, y, z1]], [r0, r1 === undefined ? r0 : r1], seg, o); },
  box(mb, x, y, z, hx, hy, hz, o) { mb.box([x, y, z], [hx, hy, hz], o); },
  // a rounded box made of a chamfered side profile
  rbox(mb, z0, z1, y0, y1, w, o, cx = 0, ch = 0.006) { this.prof(mb, [[z0, y0 + ch], [z0 + ch, y0], [z1 - ch, y0], [z1, y0 + ch], [z1, y1 - ch], [z1 - ch, y1], [z0 + ch, y1], [z0, y1 - ch]], w, o, cx, Math.min(0.003, w * 0.2)); },
  ring(mb, z, y, r, t, o, x = 0) { mb.tube([[x, y, z - t], [x, y, z + t]], [r, r], 16, o); },
  // pistol grip: a tilted profile below the origin
  grip(mb, o, w = 0.03, len = 0.11, tilt = 0.32) {
    const k = Math.tan(tilt);
    const pts = [[-0.022, 0.004], [0.026, 0.004], [0.03, -0.02], [0.028, -len * 0.6], [0.022, -len], [-0.022, -len], [-0.028, -len * 0.55], [-0.026, -0.02]];
    // shear the profile back for the grip angle
    this.prof(mb, pts.map(([z, y]) => [z - y * k, y]), w, o, 0, 0.005);
  },
  trigger(mb, z = -0.03) {
    const M = this.M;
    mb.tube([[0, -0.004, z - 0.034], [0, -0.03, z - 0.03], [0, -0.034, z + 0.0], [0, -0.03, z + 0.026], [0, -0.006, z + 0.03]], 0.0032, 6, M.dark);
    mb.tube([[0, -0.002, z - 0.004], [0, -0.016, z - 0.006], [0, -0.024, z + 0.002]], [0.0035, 0.003, 0.0025], 6, M.blued);
  },
  rail(mb, y, z0, z1, o) { this.box(mb, 0, y, (z0 + z1) / 2, 0.011, 0.004, Math.abs(z1 - z0) / 2, o); for (let z = Math.min(z0, z1) + 0.008; z < Math.max(z0, z1); z += 0.016) this.box(mb, 0, y + 0.006, z, 0.012, 0.003, 0.004, o); },
  scope(mb, y, z0, z1, r, o) {
    const M = this.M;
    this.bar(mb, z0, z0 - 0.05, y, r * 1.35, r * 1.0, o, 18);
    this.bar(mb, z0 - 0.05, z1 + 0.05, y, r * 0.8, r * 0.8, o, 18);
    this.bar(mb, z1 + 0.05, z1, y, r * 1.0, r * 1.55, o, 18);
    this.bar(mb, (z0 + z1) / 2 + 0.02, (z0 + z1) / 2 - 0.02, y, r * 1.05, r * 1.05, o, 18);
    mb.tube([[0, y + r * 0.8, (z0 + z1) / 2], [0, y + r * 1.35, (z0 + z1) / 2]], r * 0.32, 10, o);
    mb.tube([[r * 0.8, y, (z0 + z1) / 2 - 0.01], [r * 1.35, y, (z0 + z1) / 2 - 0.01]], r * 0.3, 10, o);
    mb.ellipsoid([0, y, z1 - 0.001], [r * 1.4, r * 1.4, 0.004], 16, 6, M.lens);
    mb.ellipsoid([0, y, z0 + 0.001], [r * 1.2, r * 1.2, 0.004], 16, 6, M.lens);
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

  // ---------------------------------------------------------------- hands: fingers wrapped around a bar on the local Y axis
  // palm on the +X side, fingers wrap around the front (-Z); armDir is the forearm direction in the same local frame
  handInto(mb, style, armDir, rb = 0.017, team = 1) {
    const M = this.M, S = this.handStyle(style, team);
    const k = rb / 0.017;
    const skin = S.hand;
    const ad = v3norm(armDir);
    // palm and the heel of the hand
    mb.ellipsoid([0.032 * k, -0.02, 0.012], [0.036, 0.054, 0.04], 16, 12, skin, (d) => 1 - Math.max(0, -d[0]) * 0.18);
    const wrist = [0.04 * k + ad[0] * 0.03, -0.045 + ad[1] * 0.03, 0.025 + ad[2] * 0.03];
    mb.tube([[0.03 * k, -0.03, 0.02], wrist, v3add(wrist, v3mul(ad, 0.05))], [0.034, 0.03, 0.033], 14, skin, 0.8);
    for (let i = 0; i < 4; i++) {
      const y = 0.016 - i * 0.0235, r = 0.0125 - i * 0.0005, reach = i === 3 ? 0.9 : 1;
      const pts = [[0.038 * k, y - 0.005, -0.006], [0.026 * k, y, -0.036 * reach * k], [-0.004 * k, y + 0.002, -0.043 * reach * k], [-0.03 * k, y + 0.002, -0.022 * k], [-0.028 * k, y, 0.002]];
      mb.tube(pts, [r * 1.1, r * 1.04, r, r * 0.92, r * 0.8], 9, skin);
      mb.ellipsoid([0.031 * k, y - 0.001, -0.034 * reach * k], [r * 1.06, r * 0.98, r * 1.06], 9, 7, skin);
      if (S.nail) mb.ellipsoid([-0.034 * k, y + 0.001, -0.004], [r * 0.34, r * 0.5, r * 0.6], 7, 5, S.nail);
    }
    mb.tube([[0.03 * k, -0.01, 0.03], [0.005 * k, 0.02, 0.036 * k], [-0.02 * k, 0.04, 0.018 * k], [-0.024 * k, 0.046, -0.006]], [0.019, 0.016, 0.0132, 0.0102], 10, skin);
    // cuff, then the sleeve swelling toward the elbow
    const c0 = v3add(wrist, v3mul(ad, 0.035)), c1 = v3add(wrist, v3mul(ad, 0.07));
    mb.tube([c0, c1], [0.039, 0.042], 14, S.cuff, 0.86);
    const s1 = v3add(wrist, v3mul(ad, 0.24)), s2 = v3add(wrist, v3mul(ad, 0.46)), s3 = v3add(wrist, v3mul(ad, 0.72));
    mb.tube([v3add(wrist, v3mul(ad, 0.06)), s1, s2, s3], [0.046, 0.056, 0.066, 0.076], 14, S.sleeve, 0.88);
    if (S.band) mb.tube([v3add(wrist, v3mul(ad, 0.3)), v3add(wrist, v3mul(ad, 0.36))], [0.06, 0.062], 14, S.band, 0.88);
    if (S.bracer) mb.tube([v3add(wrist, v3mul(ad, 0.07)), v3add(wrist, v3mul(ad, 0.2))], [0.044, 0.05], 12, S.bracer, 0.86);
    if (S.fold) for (const f of [0.15, 0.4]) mb.tube([v3add(wrist, v3mul(ad, f)), v3add(wrist, v3mul(ad, f + 0.02))], [0.058 + f * 0.03, 0.058 + f * 0.03], 14, S.sleeve, 0.88);
  },
  handStyle(style, team) {
    const M = this.M;
    const tc = team === 2 ? [0.72, 0.36, 0.2] : [0.3, 0.5, 0.78];
    const skin = { layer: LAYER.skin, color: [0.93, 0.84, 0.78], rough: 0.55, metal: 0, uvScale: 2.5 };
    const nail = { color: [0.74, 0.55, 0.48], rough: 0.28, metal: 0 };
    if (style === 'ancient') return { hand: skin, nail, cuff: M.darkLeather, sleeve: { layer: LAYER.cloth, color: [0.78, 0.7, 0.56], rough: 0.95, metal: 0, uvScale: 3 }, bracer: M.bronze, skin: true };
    if (style === 'modern') return { hand: { layer: LAYER.leather, color: [0.24, 0.23, 0.21], rough: 0.7, metal: 0, uvScale: 5 }, cuff: M.polymer, sleeve: { layer: LAYER.cloth, color: team === 2 ? [0.5, 0.44, 0.34] : [0.36, 0.4, 0.34], rough: 0.95, metal: 0, uvScale: 2.8 }, band: { layer: LAYER.cloth, color: tc, rough: 0.9, metal: 0, uvScale: 4 }, fold: true };
    if (style === 'moon') return { hand: { layer: LAYER.cloth, color: [0.86, 0.86, 0.84], rough: 0.8, metal: 0, uvScale: 4 }, cuff: M.hullDark, sleeve: { layer: LAYER.cloth, color: [0.88, 0.88, 0.86], rough: 0.85, metal: 0, uvScale: 3 }, band: { layer: LAYER.cloth, color: tc, rough: 0.8, metal: 0, uvScale: 4 }, fold: true };
    return { hand: skin, nail, cuff: { layer: LAYER.cloth, color: team === 2 ? [0.4, 0.33, 0.25] : [0.3, 0.33, 0.27], rough: 0.95, metal: 0, uvScale: 3 }, sleeve: { layer: LAYER.cloth, color: team === 2 ? [0.46, 0.38, 0.28] : [0.36, 0.39, 0.3], rough: 0.95, metal: 0, uvScale: 2.6 }, band: { layer: LAYER.cloth, color: tc, rough: 0.9, metal: 0, uvScale: 4 }, fold: true, skin: true };
  },
  // a hand placed in the gun frame: pos, grip axis (local Y) and palm direction (local +X), forearm direction, all world-ish vectors
  hand(style, pos, axis, palm, arm, rb, team, mirror) {
    // mirror makes a left hand: the right hand geometry reflected across its local X
    const y = V3(...axis).normalize(), p0 = V3(...palm);
    const p = p0.addScaledVector(y, -p0.dot(y)).normalize();
    const x = mirror ? p.clone().negate() : p;
    const z = V3().crossVectors(x, y);
    const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(pos[0], pos[1], pos[2]);
    if (mirror) m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    const a = V3(...arm).normalize();
    const local = [a.dot(x) * (mirror ? -1 : 1), a.dot(y), a.dot(z)];
    const mb = new ModelBuilder();
    this.handInto(mb, style, local, rb, team);
    return { mb, m };
  },

  // ---------------------------------------------------------------- weapon models
  build(id) {
    let g = this.cache.get(id);
    if (g) return g;
    const [name, variant] = id.split(':');
    const f = this.models[name];
    if (!f) throw new Error('no gun model ' + id);
    const P = { body: new ModelBuilder(), mag: null, bolt: null, extra: null, variant };
    const info = f.call(this, P, this.M) || {};
    g = Object.assign(P, { muzzle: [0, 0.05, -0.7], sightY: 0.09, sightZ: 0.05, eject: [0.03, 0.06, -0.05], len: 1, rh: { p: [0, -0.04, 0.02], tilt: 0.32 }, lh: { p: [0, 0.02, -0.32] }, adsDist: 0.16 }, info);
    this.cache.set(id, g);
    return g;
  },
  models: {
    // WW2 semi automatic rifle: full wooden stock, en bloc clip, gas cylinder under the barrel
    semi(P, M) {
      const b = P.body;
      this.prof(b, [[0.46, -0.11], [0.46, 0.035], [0.3, 0.04], [0.12, 0.03], [0.06, 0.02], [0.05, -0.02], [0.03, -0.085], [-0.005, -0.09], [-0.02, -0.02], [-0.1, -0.012], [-0.44, -0.004], [-0.47, 0.022], [-0.44, 0.04], [0.04, 0.042], [0.16, 0.05], [0.33, 0.05], [0.46, 0.042]], 0.042, M.walnut, 0, 0.006);
      this.box(b, 0, -0.035, 0.452, 0.022, 0.075, 0.006, M.worn);
      this.rbox(b, -0.14, 0.07, 0.03, 0.074, 0.034, M.blued);
      this.bar(b, -0.14, -0.78, 0.055, 0.0105, 0.0085, M.blued);
      this.bar(b, -0.32, -0.66, 0.035, 0.0085, 0.008, M.blued, 10);
      this.ring(b, -0.48, 0.045, 0.024, 0.008, M.worn); this.ring(b, -0.66, 0.045, 0.02, 0.006, M.worn);
      this.box(b, 0, 0.069, -0.56, 0.019, 0.006, 0.13, M.walnut);
      this.box(b, 0, 0.088, 0.05, 0.012, 0.012, 0.012, M.blued); mb_ring(b, 0.05, 0.094, M.dark);
      this.prof(b, [[-0.765, 0.06], [-0.745, 0.06], [-0.75, 0.083], [-0.758, 0.083]], 0.004, M.blued, 0, 0.001);
      for (const s of [-1, 1]) this.box(b, s * 0.008, 0.074, -0.755, 0.002, 0.012, 0.008, M.blued);
      this.trigger(b, -0.005);
      this.box(b, -0.016, 0.054, -0.07, 0.007, 0.006, 0.05, M.worn);
      P.mag = new ModelBuilder();
      this.rbox(P.mag, -0.075, -0.005, 0.06, 0.08, 0.026, M.brass, 0, 0.003);
      for (let i = 0; i < 4; i++) this.bar(P.mag, -0.07 + i * 0.017, -0.07 + i * 0.017 + 0.001, 0.082, 0.007, 0.007, M.brass, 8);
      P.bolt = new ModelBuilder();
      this.box(P.bolt, 0.024, 0.054, -0.045, 0.006, 0.006, 0.026, M.steel);
      this.box(P.bolt, 0.034, 0.054, -0.025, 0.01, 0.007, 0.007, M.steel);
      return { muzzle: [0, 0.055, -0.79], sightY: 0.1, sightZ: 0.05, eject: [0.02, 0.08, -0.04], rh: { p: [0, -0.03, 0.03], tilt: 0.55 }, lh: { p: [0, 0.008, -0.33] }, len: 1.25, adsDist: 0.2 };
    },
    // WW2 bolt action sniper: slim stock, turned bolt handle, long scope on rings
    bolt(P, M) {
      const b = P.body;
      this.prof(b, [[0.46, -0.115], [0.46, 0.03], [0.24, 0.036], [0.08, 0.026], [0.05, 0.0], [0.035, -0.07], [0.0, -0.075], [-0.015, -0.02], [-0.1, -0.012], [-0.5, -0.002], [-0.52, 0.02], [-0.5, 0.036], [0.03, 0.038], [0.18, 0.046], [0.46, 0.04]], 0.04, M.beech, 0, 0.006);
      this.box(b, 0, -0.04, 0.452, 0.021, 0.075, 0.006, M.darkLeather);
      this.bar(b, 0.08, -0.17, 0.052, 0.015, 0.015, M.blued, 16);
      this.bar(b, -0.17, -0.86, 0.052, 0.011, 0.008, M.blued);
      this.ring(b, -0.42, 0.04, 0.022, 0.007, M.blued);
      this.box(b, 0, -0.026, -0.04, 0.016, 0.014, 0.04, M.blued);
      this.trigger(b, -0.0);
      this.scope(b, 0.11, 0.07, -0.2, 0.0165, M.blued);
      for (const z of [0.03, -0.16]) { this.box(b, 0, 0.082, z, 0.012, 0.02, 0.01, M.blued); this.ring(b, z, 0.11, 0.0185, 0.008, M.blued); }
      P.bolt = new ModelBuilder();
      this.bar(P.bolt, 0.1, 0.03, 0.054, 0.0095, 0.0095, M.steel, 12);
      P.bolt.tube([[0.006, 0.054, 0.085], [0.04, 0.035, 0.09], [0.05, 0.02, 0.092]], [0.005, 0.005, 0.0045], 8, M.steel);
      P.bolt.ellipsoid([0.052, 0.018, 0.092], [0.011, 0.011, 0.011], 10, 8, M.steel);
      P.mag = new ModelBuilder();
      for (let i = 0; i < 5; i++) this.bar(P.mag, 0.0, -0.06, 0.05 + i * 0.0002, 0.0045, 0.003, M.brass, 8, (i - 2) * 0.008);
      return { muzzle: [0, 0.052, -0.87], sightY: 0.11, sightZ: 0.07, eject: [0.02, 0.07, 0.02], rh: { p: [0, -0.03, 0.035], tilt: 0.6 }, lh: { p: [0, 0.01, -0.3] }, len: 1.3, adsDist: 0.18, scope: true };
    },
    // WW2 submachine gun: tube receiver, ventilated barrel shroud, wooden stock, side box magazine
    smg(P, M) {
      const b = P.body;
      this.bar(b, 0.16, -0.24, 0.045, 0.02, 0.02, M.blued, 16);
      this.bar(b, -0.24, -0.42, 0.045, 0.021, 0.021, M.dark, 16);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) this.box(b, s * 0.019, 0.045, -0.26 - i * 0.026, 0.004, 0.007, 0.008, M.polymer);
      this.bar(b, -0.42, -0.47, 0.045, 0.008, 0.008, M.blued);
      this.prof(b, [[0.42, -0.1], [0.42, 0.03], [0.22, 0.035], [0.14, 0.03], [0.1, 0.02], [0.06, -0.01], [0.03, -0.08], [-0.005, -0.085], [-0.02, -0.01], [-0.12, 0.0], [-0.12, 0.028], [0.16, 0.034], [0.42, 0.034]], 0.038, M.walnut, 0, 0.006);
      this.box(b, 0, -0.036, 0.414, 0.02, 0.068, 0.006, M.worn);
      this.trigger(b, -0.01);
      this.box(b, 0, 0.074, 0.12, 0.004, 0.012, 0.008, M.blued); this.box(b, 0, 0.074, -0.44, 0.003, 0.012, 0.004, M.blued);
      this.box(b, -0.028, 0.045, -0.12, 0.012, 0.016, 0.02, M.blued);
      P.mag = new ModelBuilder();
      this.rbox(P.mag, -0.15, -0.115, -0.17, 0.03, 0.026, M.dark, 0, 0.003);
      P.mag.box([0, -0.172, -0.132], [0.014, 0.004, 0.02], M.worn);
      P.bolt = new ModelBuilder();
      this.box(P.bolt, 0.022, 0.05, -0.02, 0.005, 0.006, 0.012, M.steel);
      return { muzzle: [0, 0.045, -0.48], sightY: 0.085, sightZ: 0.12, eject: [0.025, 0.06, -0.05], rh: { p: [0, -0.03, 0.04], tilt: 0.45 }, lh: { p: [0, -0.07, -0.135], under: true }, len: 0.9, adsDist: 0.2 };
    },
    // WW2 light machine gun: finned heavy barrel with a carry handle, bipod, curved top box magazine; the sights sit
    // on the left of the magazine (drum rear sight on the receiver, blade on a bracket off the barrel)
    lmg(P, M) {
      const b = P.body;
      this.rbox(b, -0.2, 0.12, 0.01, 0.074, 0.046, M.olivePaint);
      this.rbox(b, -0.19, -0.05, 0.068, 0.08, 0.04, M.blued, 0, 0.004);
      this.bar(b, -0.2, -0.78, 0.05, 0.016, 0.013, M.blued, 16);
      for (let i = 0; i < 9; i++) this.ring(b, -0.24 - i * 0.036, 0.05, 0.0185, 0.004, M.dark);
      this.bar(b, -0.73, -0.8, 0.05, 0.02, 0.017, M.dark, 14);
      this.bar(b, -0.2, -0.5, 0.025, 0.011, 0.011, M.dark, 10);
      this.prof(b, [[0.48, -0.1], [0.48, 0.03], [0.2, 0.06], [0.12, 0.05], [0.12, 0.0], [0.36, -0.03]], 0.04, M.walnut, 0, 0.006);
      this.box(b, 0, -0.035, 0.472, 0.021, 0.066, 0.006, M.worn);
      this.grip(b, M.walnut, 0.032);
      this.trigger(b, -0.02);
      b.tube([[0.026, 0.07, -0.26], [0.03, 0.115, -0.3], [0.03, 0.115, -0.4], [0.026, 0.07, -0.44]], 0.007, 8, M.blued);
      for (const s of [-1, 1]) b.tube([[0, 0.04, -0.66], [s * 0.06, -0.12, -0.7], [s * 0.07, -0.2, -0.72]], [0.006, 0.005, 0.005], 6, M.blued);
      // left side sights: drum rear sight and a blade on a bracket, both on the line x = -0.04
      b.tube([[-0.04, 0.084, 0.07], [-0.04, 0.084, 0.04]], [0.011, 0.011], 12, M.blued);
      this.box(b, -0.022, 0.08, 0.055, 0.018, 0.005, 0.012, M.blued);
      this.box(b, -0.04, 0.1, 0.055, 0.0045, 0.012, 0.004, M.blued);
      this.box(b, -0.028, 0.062, -0.7, 0.014, 0.004, 0.008, M.blued);
      this.prof(b, [[-0.712, 0.062], [-0.692, 0.062], [-0.697, 0.1], [-0.705, 0.1]], 0.004, M.blued, -0.04, 0.001);
      P.mag = new ModelBuilder();
      this.prof(P.mag, [[-0.02, 0.07], [-0.11, 0.07], [-0.15, 0.13], [-0.175, 0.2], [-0.12, 0.208], [-0.1, 0.15], [-0.045, 0.1]], 0.016, M.olivePaint, 0, 0.004);
      this.box(P.mag, 0, 0.206, -0.147, 0.017, 0.006, 0.028, M.dark);
      P.bolt = new ModelBuilder();
      this.box(P.bolt, 0.032, 0.04, -0.06, 0.012, 0.006, 0.006, M.steel);
      return { muzzle: [0, 0.05, -0.81], sightX: -0.04, sightY: 0.1, sightZ: 0.07, eject: [0.0, -0.01, -0.04], rh: { p: [0, -0.035, 0.025], tilt: 0.3 }, lh: { p: [0, -0.01, -0.3] }, len: 1.3, adsDist: 0.22 };
    },
    // WW2 pistol: slide over a frame, wooden grip panels
    pistol(P, M) {
      const b = P.body;
      this.rbox(b, -0.16, 0.02, 0.0, 0.025, 0.026, M.blued);
      this.prof(b, [[-0.02, 0.005], [0.03, 0.005], [0.036, -0.03], [0.03, -0.11], [-0.012, -0.11], [-0.022, -0.04]], 0.028, M.blued, 0, 0.004);
      for (const s of [-1, 1]) this.prof(b, [[-0.012, -0.012], [0.026, -0.012], [0.03, -0.035], [0.024, -0.1], [-0.008, -0.1], [-0.016, -0.04]], 0.004, M.walnut, s * 0.015, 0.0015);
      this.trigger(b, -0.04);
      P.bolt = new ModelBuilder();
      this.rbox(P.bolt, -0.17, 0.03, 0.022, 0.05, 0.027, M.blued);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) this.box(P.bolt, s * 0.0137, 0.036, 0.01 + i * 0.0035 - 0.012, 0.0006, 0.009, 0.0008, M.dark);
      this.box(P.bolt, 0, 0.054, -0.16, 0.003, 0.005, 0.004, M.blued); for (const s of [-1, 1]) this.box(P.bolt, s * 0.006, 0.054, 0.02, 0.003, 0.005, 0.004, M.blued);
      P.mag = new ModelBuilder();
      this.rbox(P.mag, -0.006, 0.022, -0.12, -0.03, 0.02, M.dark, 0, 0.002);
      return { muzzle: [0, 0.036, -0.18], sightY: 0.06, sightZ: 0.02, eject: [0.02, 0.05, -0.04], rh: { p: [0, -0.045, 0.004], tilt: 0.2 }, lh: null, len: 0.25, adsDist: 0.3, pistol: true };
    },
    // modern assault rifle: flat top receiver with rails, polymer furniture, curved magazine, reflex sight
    assault(P, M) {
      const b = P.body;
      this.rbox(b, -0.13, 0.13, 0.025, 0.078, 0.034, M.dark);
      this.rbox(b, -0.07, 0.1, -0.015, 0.03, 0.03, M.dark);
      this.rbox(b, -0.42, -0.13, 0.02, 0.08, 0.044, M.tan, 0, 0.008);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) this.box(b, s * 0.0225, 0.05, -0.16 - i * 0.042, 0.002, 0.009, 0.012, M.polymer);
      this.rail(b, 0.082, 0.12, -0.42, M.polymer);
      this.bar(b, -0.42, -0.58, 0.05, 0.0085, 0.0085, M.dark);
      this.bar(b, -0.58, -0.64, 0.05, 0.014, 0.014, M.dark);
      for (let i = 0; i < 3; i++) this.box(b, 0, 0.05, -0.595 - i * 0.015, 0.015, 0.0035, 0.003, M.polymer);
      this.grip(b, M.polymer, 0.03, 0.105, 0.35);
      this.trigger(b, -0.04);
      this.bar(b, 0.13, 0.34, 0.06, 0.018, 0.018, M.dark);
      this.prof(b, [[0.2, 0.08], [0.38, 0.075], [0.38, -0.05], [0.33, -0.05], [0.24, 0.03], [0.2, 0.04]], 0.038, M.tan, 0, 0.006);
      this.box(b, 0, 0.012, 0.386, 0.02, 0.064, 0.008, M.rubber);
      // reflex sight
      this.rbox(b, -0.02, 0.06, 0.085, 0.098, 0.026, M.polymer);
      for (const s of [-1, 1]) this.box(b, s * 0.0135, 0.118, -0.005, 0.002, 0.02, 0.012, M.polymer);
      this.box(b, 0, 0.14, -0.005, 0.015, 0.002, 0.012, M.polymer);
      for (const s of [-1, 1]) b.box([s * 0.0105, 0.118, -0.0125], [0.0012, 0.018, 0.0008], { color: [0.12, 0.16, 0.18], rough: 0.04, metal: 0.5 });
      b.ellipsoid([0, 0.118, -0.011], [0.0012, 0.0012, 0.0012], 6, 4, this.glow([1, 0.15, 0.08], 30));
      this.rbox(b, -0.34, -0.26, -0.06, 0.02, 0.026, M.polymer);
      P.mag = new ModelBuilder();
      this.prof(P.mag, [[-0.09, 0.0], [-0.045, 0.0], [-0.035, -0.07], [-0.02, -0.14], [-0.07, -0.15], [-0.085, -0.075]], 0.026, M.polymer, 0, 0.003);
      P.bolt = new ModelBuilder();
      this.box(P.bolt, 0, 0.074, 0.12, 0.016, 0.005, 0.012, M.dark);
      return { muzzle: [0, 0.05, -0.65], sightY: 0.118, sightZ: -0.01, eject: [0.025, 0.06, -0.03], rh: { p: [0, -0.035, 0.012], tilt: 0.35 }, lh: { p: [0, -0.03, -0.3], under: true }, len: 1.0, adsDist: 0.2 };
    },
    // modern pump shotgun: tube magazine, ribbed pump, polymer stock
    shotgun(P, M) {
      const b = P.body;
      this.rbox(b, -0.16, 0.1, 0.0, 0.07, 0.036, M.dark);
      this.bar(b, -0.16, -0.72, 0.054, 0.0125, 0.0125, M.blued, 16);
      this.bar(b, -0.16, -0.66, 0.026, 0.011, 0.011, M.blued, 14);
      this.box(b, 0, 0.069, -0.44, 0.004, 0.0025, 0.28, M.dark);
      b.ellipsoid([0, 0.072, -0.71], [0.003, 0.003, 0.003], 6, 4, { color: [0.95, 0.9, 0.7], rough: 0.2, metal: 0.8 });
      this.prof(b, [[0.1, 0.06], [0.42, 0.04], [0.42, -0.1], [0.36, -0.1], [0.1, -0.01]], 0.04, M.polymer, 0, 0.006);
      this.box(b, 0, -0.03, 0.426, 0.022, 0.072, 0.008, M.rubber);
      this.grip(b, M.polymer, 0.032, 0.1, 0.45);
      this.trigger(b, -0.03);
      P.bolt = new ModelBuilder();
      this.bar(P.bolt, -0.26, -0.44, 0.026, 0.022, 0.022, M.polymer, 16);
      for (let i = 0; i < 8; i++) this.ring(P.bolt, -0.28 - i * 0.02, 0.026, 0.0235, 0.003, M.rubber);
      P.mag = new ModelBuilder();
      P.mag.tube([[0, 0, 0], [0, 0, -0.066]], [0.0105, 0.0105], 12, { layer: LAYER.leather, color: [0.62, 0.12, 0.08], rough: 0.5, metal: 0, uvScale: 6 });
      P.mag.tube([[0, 0, 0.0], [0, 0, 0.012]], [0.011, 0.011], 12, M.brass);
      return { muzzle: [0, 0.054, -0.73], sightY: 0.075, sightZ: 0.05, eject: [0.025, 0.04, -0.06], rh: { p: [0, -0.03, 0.03], tilt: 0.45 }, lh: { p: [0, 0.026, -0.35], pump: true }, len: 1.15, adsDist: 0.2, shells: true };
    },
    // modern heavy sniper: big muzzle brake, long fluted barrel, chassis stock, large scope, bipod folded
    heavy(P, M) {
      const b = P.body;
      this.rbox(b, -0.24, 0.16, 0.0, 0.085, 0.05, M.olivePaint);
      this.bar(b, -0.24, -1.0, 0.052, 0.017, 0.014, M.dark, 16);
      for (let i = 0; i < 6; i++) this.box(b, 0, 0.052, -0.3 - i * 0.1, 0.0172, 0.004, 0.04, M.blued);
      this.rbox(b, -1.12, -1.0, 0.025, 0.08, 0.05, M.dark);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) this.box(b, s * 0.026, 0.052, -1.03 - i * 0.03, 0.002, 0.014, 0.008, M.polymer);
      this.rail(b, 0.092, 0.12, -0.3, M.dark);
      this.prof(b, [[0.16, 0.08], [0.5, 0.075], [0.5, -0.07], [0.44, -0.09], [0.36, -0.04], [0.22, -0.02], [0.16, 0.0]], 0.042, M.olivePaint, 0, 0.007);
      this.box(b, 0, 0.004, 0.506, 0.024, 0.08, 0.008, M.rubber);
      this.box(b, 0, 0.1, 0.36, 0.02, 0.012, 0.06, M.polymer);
      this.grip(b, M.polymer, 0.032, 0.11, 0.3);
      this.trigger(b, -0.03);
      this.scope(b, 0.13, 0.1, -0.24, 0.021, M.dark);
      for (const z of [0.04, -0.17]) { this.box(b, 0, 0.1, z, 0.014, 0.012, 0.012, M.dark); this.ring(b, z, 0.13, 0.023, 0.01, M.dark); }
      for (const s of [-1, 1]) b.tube([[s * 0.02, 0.02, -0.26], [s * 0.025, 0.02, -0.5]], 0.006, 6, M.dark);
      P.mag = new ModelBuilder();
      this.rbox(P.mag, -0.1, -0.02, -0.07, 0.01, 0.04, M.dark, 0, 0.004);
      P.bolt = new ModelBuilder();
      P.bolt.tube([[0.03, 0.06, 0.08], [0.06, 0.04, 0.085]], [0.006, 0.006], 8, M.steel);
      P.bolt.ellipsoid([0.064, 0.038, 0.085], [0.013, 0.013, 0.013], 10, 8, M.polymer);
      return { muzzle: [0, 0.052, -1.13], sightY: 0.13, sightZ: 0.1, eject: [0.03, 0.07, 0.02], rh: { p: [0, -0.035, 0.03], tilt: 0.3 }, lh: { p: [0, -0.01, -0.32], under: true }, len: 1.6, adsDist: 0.2, scope: true };
    },
    // modern grenade launcher: revolving cylinder, short fat barrel, folding stock
    glauncher(P, M) {
      const b = P.body;
      this.bar(b, -0.06, -0.42, 0.05, 0.032, 0.032, M.olivePaint, 18);
      this.bar(b, -0.42, -0.44, 0.05, 0.036, 0.036, M.dark, 18);
      this.rbox(b, -0.06, 0.14, 0.0, 0.07, 0.046, M.dark);
      this.grip(b, M.polymer, 0.032);
      this.trigger(b, -0.03);
      this.bar(b, 0.14, 0.4, 0.04, 0.012, 0.012, M.dark);
      this.box(b, 0, 0.0, 0.4, 0.012, 0.06, 0.008, M.rubber);
      this.rail(b, 0.088, 0.1, -0.3, M.dark);
      this.rbox(b, -0.08, 0.0, 0.1, 0.12, 0.02, M.polymer);
      this.box(b, 0, -0.03, -0.3, 0.014, 0.05, 0.018, M.polymer);
      P.mag = new ModelBuilder();
      P.mag.tube([[0, 0.04, -0.07], [0, 0.04, 0.05]], [0.06, 0.06], 6, M.olivePaint);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; P.mag.ellipsoid([Math.cos(a) * 0.036, 0.04 + Math.sin(a) * 0.036, -0.071], [0.016, 0.016, 0.003], 10, 4, M.brass); }
      return { muzzle: [0, 0.05, -0.45], sightY: 0.11, sightZ: -0.04, eject: [0.0, 0.0, 0.0], rh: { p: [0, -0.03, 0.03], tilt: 0.35 }, lh: { p: [0, -0.03, -0.3], under: true }, len: 0.95, adsDist: 0.24 };
    },
    // rocket tube (WW2 and modern): long tube over the shoulder, grips below, sight box
    rocket(P, M) {
      const modern = P.variant === 'modern';
      const b = P.body;
      const o = modern ? M.olive : M.olivePaint;
      this.bar(b, 0.5, -0.65, 0.07, 0.045, 0.045, o, 22);
      this.bar(b, -0.65, -0.72, 0.07, 0.052, 0.05, M.dark, 22);
      this.bar(b, 0.5, 0.56, 0.07, 0.05, 0.056, M.dark, 22);
      for (const z of [-0.2, 0.25]) this.ring(b, z, 0.07, 0.048, 0.01, M.dark);
      this.grip(b, modern ? M.polymer : M.walnut, 0.03);
      this.trigger(b, -0.03);
      this.box(b, 0, -0.04, -0.3, 0.014, 0.05, 0.018, modern ? M.polymer : M.walnut);
      this.rbox(b, -0.1, 0.02, 0.11, 0.15, 0.03, M.dark);
      this.box(b, -0.05, 0.13, -0.05, 0.002, 0.012, 0.03, M.dark);
      P.mag = new ModelBuilder();
      P.mag.tube([[0, 0.07, -0.6], [0, 0.07, -0.72], [0, 0.07, -0.82]], [0.04, 0.04, 0.005], 16, modern ? M.olivePaint : M.worn);
      return { muzzle: [0, 0.07, -0.73], sightY: 0.15, sightZ: -0.04, eject: [0, 0, 0], rh: { p: [0, -0.035, 0.0], tilt: 0.25 }, lh: { p: [0, -0.04, -0.3], under: true }, len: 1.25, adsDist: 0.3, back: [0, 0.07, 0.56] };
    },
    // modern rotary gun: six barrels around a spindle, motor housing, belt box
    minigun(P, M) {
      const b = P.body;
      this.bar(b, 0.2, -0.12, 0.02, 0.07, 0.07, M.dark, 20);
      this.box(b, 0, -0.07, 0.02, 0.06, 0.05, 0.12, M.olivePaint);
      this.box(b, 0.0, 0.11, 0.02, 0.016, 0.03, 0.1, M.dark);
      b.tube([[0, 0.14, -0.06], [0, 0.17, 0.0], [0, 0.17, 0.12], [0, 0.14, 0.18]], 0.012, 8, M.polymer);
      this.grip(b, M.polymer, 0.034);
      this.trigger(b, -0.03);
      P.extra = new ModelBuilder();
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; this.bar(P.extra, -0.1, -0.68, Math.sin(a) * 0.032, 0.0085, 0.0085, M.blued, 10, Math.cos(a) * 0.032); }
      for (const z of [-0.14, -0.4, -0.66]) P.extra.tube([[0, 0, z], [0, 0, z - 0.02]], [0.046, 0.046], 18, M.dark);
      return { muzzle: [0, 0.02, -0.7], sightY: 0.15, sightZ: 0.0, eject: [-0.05, -0.05, 0.0], rh: { p: [0, -0.04, 0.05], tilt: 0.15 }, lh: { p: [-0.0, 0.1, -0.02], top: true }, len: 0.95, adsDist: 0.3, spinAt: [0, 0.02, 0] };
    },
    // future energy rifle: white hull shell, glowing coils, emitter fork
    energy(P, M) {
      const b = P.body, glow = this.glow([0.35, 0.85, 1.0], 9);
      this.prof(b, [[0.42, -0.08], [0.42, 0.06], [0.1, 0.085], [-0.3, 0.08], [-0.52, 0.06], [-0.55, 0.035], [-0.3, 0.012], [-0.06, 0.0], [0.08, -0.01], [0.22, 0.0]], 0.05, M.hull, 0, 0.012);
      this.prof(b, [[0.3, 0.0], [0.4, -0.02], [0.4, -0.07], [0.3, -0.07]], 0.03, M.hullDark, 0, 0.006);
      for (let i = 0; i < 5; i++) this.ring(b, -0.12 - i * 0.05, 0.048, 0.024, 0.009, glow);
      this.bar(b, -0.1, -0.36, 0.048, 0.02, 0.02, M.hullDark, 14);
      for (const s of [-1, 1]) this.prof(b, [[-0.5, 0.02 * s + 0.048], [-0.62, 0.03 * s + 0.048], [-0.64, 0.024 * s + 0.048], [-0.52, 0.01 * s + 0.048]], 0.012, M.hullDark, 0, 0.003);
      b.ellipsoid([0, 0.048, -0.6], [0.008, 0.008, 0.008], 8, 6, this.glow([0.6, 0.95, 1.0], 24));
      this.grip(b, M.hullDark, 0.032);
      this.trigger(b, -0.03);
      this.box(b, 0, 0.1, 0.0, 0.012, 0.012, 0.05, M.hullDark);
      b.box([0, 0.112, -0.02], [0.006, 0.006, 0.003], this.glow([0.4, 1.0, 0.6], 12));
      P.mag = new ModelBuilder();
      this.rbox(P.mag, 0.1, 0.2, -0.06, 0.0, 0.03, M.hullDark, 0, 0.004);
      P.mag.box([0, -0.03, 0.15], [0.016, 0.02, 0.046], glow);
      return { muzzle: [0, 0.048, -0.64], sightY: 0.118, sightZ: -0.02, eject: [0.02, 0.06, 0.0], rh: { p: [0, -0.035, 0.03], tilt: 0.32 }, lh: { p: [0, 0.0, -0.32], under: true }, len: 1.0, adsDist: 0.22, glowColor: [0.35, 0.85, 1.0] };
    },
    // future plasma launcher: bulbous chamber with a glowing core
    plasma(P, M) {
      const b = P.body, glow = this.glow([1.0, 0.45, 0.85], 10);
      this.bar(b, 0.4, 0.1, 0.07, 0.05, 0.06, M.hull, 18);
      b.ellipsoid([0, 0.07, -0.05], [0.075, 0.075, 0.12], 20, 14, M.hull);
      this.bar(b, -0.15, -0.55, 0.07, 0.042, 0.032, M.hull, 18);
      for (let i = 0; i < 4; i++) this.ring(b, -0.22 - i * 0.08, 0.07, 0.044 - i * 0.003, 0.008, glow);
      b.ellipsoid([0, 0.07, -0.05], [0.04, 0.04, 0.06], 14, 10, this.glow([1, 0.55, 0.9], 16));
      this.bar(b, -0.55, -0.58, 0.07, 0.03, 0.03, M.hullDark, 18);
      this.grip(b, M.hullDark, 0.034);
      this.trigger(b, -0.03);
      this.box(b, 0, -0.04, -0.3, 0.014, 0.05, 0.018, M.hullDark);
      this.rbox(b, -0.1, 0.06, 0.13, 0.16, 0.024, M.hullDark);
      P.mag = new ModelBuilder();
      P.mag.ellipsoid([0, 0.0, 0.0], [0.03, 0.03, 0.045], 12, 8, glow);
      return { muzzle: [0, 0.07, -0.6], sightY: 0.16, sightZ: -0.0, eject: [0, 0, 0], rh: { p: [0, -0.035, 0.03], tilt: 0.3 }, lh: { p: [0, -0.04, -0.3], under: true }, len: 1.0, adsDist: 0.3, glowColor: [1.0, 0.45, 0.85] };
    },
    // ancient longbow: laminated stave, leather grip, linen string; the arrow is the magazine
    bow(P, M) {
      const b = P.body;
      const pts = [], rad = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12 * 2 - 1; pts.push([0, t * 0.72, 0.1 * (1 - t * t) - 0.1 + 0.02 * t * t * t * t * Math.sign(t)]); rad.push(0.011 + 0.008 * (1 - Math.abs(t))); }
      b.tube(pts, rad, 8, M.ash, 0.7);
      b.tube([[0, -0.07, 0.0], [0, 0.07, 0.0]], [0.017, 0.017], 10, M.darkLeather, 0.8);
      for (const s of [-1, 1]) b.tube([[0, s * 0.7, 0.012], [0, s * 0.74, 0.02]], [0.007, 0.004], 6, M.bronze);
      P.extra = new ModelBuilder();
      P.extra.tube([[0, 0.72, 0.02], [0, 0, 0.02]], 0.0022, 5, M.cord);
      P.bolt = new ModelBuilder();
      P.bolt.tube([[0, -0.72, 0.02], [0, 0, 0.02]], 0.0022, 5, M.cord);
      P.mag = new ModelBuilder();
      GK.arrowInto(P.mag, 0.0);
      return { muzzle: [0, 0.0, -0.1], sightY: 0.02, sightZ: 0.4, eject: [0, 0, 0], rh: { p: [0, 0, 0.0], tilt: 0 }, lh: null, len: 1.45, adsDist: 0.5, bow: true };
    },
    // ancient spear: ash shaft, leaf shaped bronze head, leather wrap
    spear(P, M) {
      const b = P.body;
      b.tube([[0, 0, 0.9], [0, 0, 0.3], [0, 0, -0.6]], [0.016, 0.017, 0.015], 10, M.ash, 0.9);
      b.tube([[0, 0, 0.12], [0, 0, -0.06]], [0.019, 0.019], 10, M.darkLeather, 0.9);
      b.tube([[0, 0, -0.6], [0, 0, -0.66]], [0.017, 0.014], 10, M.bronze);
      this.prof(b, [[-0.66, 0.0], [-0.7, 0.03], [-0.8, 0.038], [-0.92, 0.02], [-0.99, 0.0], [-0.92, -0.02], [-0.8, -0.038], [-0.7, -0.03]], 0.01, M.bronze, 0, 0.004);
      b.tube([[0, 0, 0.9], [0, 0, 0.95]], [0.017, 0.01], 8, M.bronze);
      return { muzzle: [0, 0, -0.99], sightY: 0.05, sightZ: 0, eject: [0, 0, 0], rh: { p: [0, 0, 0.0], tilt: 0, axisZ: true }, lh: null, len: 1.9, melee: true };
    },
    // ancient sword and round buckler
    sword(P, M) {
      const b = P.body;
      b.tube([[0, -0.045, 0], [0, 0.05, 0]], [0.016, 0.016], 10, M.darkLeather, 0.8);
      b.ellipsoid([0, -0.06, 0], [0.024, 0.02, 0.024], 10, 8, M.bronze);
      this.prof(b, [[-0.07, 0.06], [0.07, 0.06], [0.06, 0.072], [-0.06, 0.072]].map(([z, y]) => [z, y]), 0.026, M.bronze, 0, 0.004);
      b.extrude([[-0.024, 0.07], [-0.03, 0.3], [-0.04, 0.48], [-0.02, 0.62], [0, 0.66], [0.02, 0.62], [0.034, 0.46], [0.026, 0.3], [0.024, 0.07]], 0.008, 0.009, (p) => [p[2], p[1], p[0]], M.steel);
      P.extra = new ModelBuilder();
      P.extra.ellipsoid([0, 0, 0], [0.24, 0.24, 0.04], 26, 8, M.walnut, (d) => (d[2] > 0 ? 1 : 0.6));
      P.extra.tube([[0, 0, 0.025], [0, 0, 0.035]], [0.24, 0.24], 26, M.bronze);
      P.extra.ellipsoid([0, 0, 0.04], [0.06, 0.06, 0.03], 14, 8, M.bronze);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; P.extra.ellipsoid([Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.03], [0.008, 0.008, 0.006], 6, 4, M.bronze); }
      return { muzzle: [0, 0.66, 0], sightY: 0.05, sightZ: 0, eject: [0, 0, 0], rh: { p: [0, 0, 0], tilt: 0, axisY: true }, lh: null, len: 0.75, melee: true, shield: true };
    },
    // future energy blade: hilt with an emitter, a blade of light
    blade(P, M) {
      const b = P.body;
      b.tube([[0, -0.07, 0], [0, 0.07, 0]], [0.018, 0.017], 14, M.hullDark, 0.9);
      for (let i = 0; i < 4; i++) this.ring(b, 0, -0.05 + i * 0.03, 0.019, 0.004, M.hull);
      b.tube([[0, 0.07, 0], [0, 0.1, 0]], [0.024, 0.02], 14, M.hull);
      b.box([0.02, 0.04, 0], [0.004, 0.006, 0.004], this.glow([1, 0.3, 0.2], 12));
      P.extra = new ModelBuilder();
      P.extra.extrude([[-0.012, 0.1], [-0.014, 0.5], [0, 0.78], [0.014, 0.5], [0.012, 0.1]], 0.006, 0.006, (p) => [p[2], p[1], p[0]], this.glow([0.55, 0.9, 1.0], 26));
      P.extra.extrude([[-0.02, 0.1], [-0.022, 0.5], [0, 0.82], [0.022, 0.5], [0.02, 0.1]], 0.012, 0.01, (p) => [p[2], p[1], p[0]], this.glow([0.2, 0.55, 1.0], 9));
      return { muzzle: [0, 0.8, 0], sightY: 0.05, sightZ: 0, eject: [0, 0, 0], rh: { p: [0, 0, 0], tilt: 0, axisY: true }, lh: null, len: 0.85, melee: true, glowColor: [0.4, 0.8, 1.0] };
    },
    // frag grenade: segmented iron body, spoon, ring
    frag(P, M) {
      const b = P.body;
      b.ellipsoid([0, 0, 0], [0.032, 0.042, 0.032], 16, 12, M.olivePaint, (d) => 1 + (Math.abs(Math.sin(d[1] * 9)) * 0.06 + Math.abs(Math.sin(Math.atan2(d[2], d[0]) * 4)) * 0.05));
      b.tube([[0, 0.038, 0], [0, 0.058, 0]], [0.012, 0.011], 10, M.worn);
      b.tube([[0.01, 0.055, 0], [0.024, 0.05, 0], [0.036, 0.02, 0], [0.038, -0.02, 0]], [0.004, 0.004, 0.004, 0.004], 4, M.worn, 0.4);
      b.tube([[-0.01, 0.058, 0], [-0.03, 0.062, 0], [-0.034, 0.08, 0], [-0.016, 0.084, 0], [-0.01, 0.062, 0]], 0.0018, 5, M.steel);
      return { muzzle: [0, 0, 0], sightY: 0.05, eject: [0, 0, 0], rh: { p: [0, 0, 0], tilt: 0, axisY: true }, lh: null, len: 0.2, thrown: true };
    },
    smoke(P, M) {
      const b = P.body;
      b.tube([[0, -0.05, 0], [0, 0.05, 0]], [0.028, 0.028], 16, { layer: LAYER.iron, color: [0.56, 0.6, 0.6], metal: 0.4, rough: 0.5, uvScale: 3 });
      b.tube([[0, 0.0, 0], [0, 0.012, 0]], [0.0285, 0.0285], 16, { color: [0.9, 0.9, 0.86], rough: 0.6, metal: 0 });
      b.tube([[0, 0.05, 0], [0, 0.065, 0]], [0.012, 0.011], 10, M.worn);
      b.tube([[0.01, 0.06, 0], [0.026, 0.056, 0], [0.032, 0.0, 0]], [0.004, 0.004, 0.004], 4, M.worn, 0.4);
      return { muzzle: [0, 0, 0], sightY: 0.05, eject: [0, 0, 0], rh: { p: [0, 0, 0], tilt: 0, axisY: true }, lh: null, len: 0.2, thrown: true };
    },
    c4(P, M) {
      const b = P.body;
      this.box(b, 0, 0, 0, 0.05, 0.02, 0.075, { layer: LAYER.clay, color: [0.92, 0.88, 0.8], rough: 0.8, metal: 0 });
      this.box(b, 0, 0.022, 0.0, 0.03, 0.006, 0.03, M.polymer);
      b.box([0.01, 0.03, 0.0], [0.004, 0.002, 0.004], this.glow([1, 0.2, 0.1], 10));
      for (const z of [-0.04, 0.04]) this.box(b, 0, 0, z, 0.051, 0.021, 0.006, M.polymer);
      b.tube([[-0.03, 0.022, 0.02], [-0.06, 0.03, 0.06], [-0.04, 0.02, 0.09]], 0.002, 4, { color: [0.7, 0.1, 0.06], rough: 0.5, metal: 0 });
      return { muzzle: [0, 0, 0], sightY: 0.05, eject: [0, 0, 0], rh: { p: [0, 0, 0], tilt: 0, axisY: true }, lh: null, len: 0.2, thrown: true };
    },
  },
  arrowInto(mb, z0) {
    const M = this.M;
    mb.tube([[0, 0, z0 + 0.04], [0, 0, z0 - 0.7]], [0.0045, 0.0045], 6, M.ash);
    mb.extrude([[-0.012, 0], [0, 0.03], [0.012, 0], [0, -0.006]].map(([a, c]) => [a, c]), 0.003, 0.002, (p) => [p[0], p[2], z0 - 0.7 - p[1]], M.bronze);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const c = Math.cos(a), s = Math.sin(a); mb.quad([[c * 0.003, s * 0.003, z0 + 0.0], [c * 0.016, s * 0.016, z0 - 0.02], [c * 0.014, s * 0.014, z0 - 0.09], [c * 0.003, s * 0.003, z0 - 0.1]], [[0, 0], [1, 0], [1, 1], [0, 1]], i ? M.feather : M.redFeather); }
  },
};
function mb_ring(mb, z, y, o) { mb.tube([[0, y, z - 0.002], [0, y, z + 0.002]], [0.009, 0.009], 12, o); }
