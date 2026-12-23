// ================================================================ BX: faceted car bodies
// Cars built from one skin of flat panels: cross-sections joined by straight lines, angular wheel arches cut into the
// sides with a lip and a dark liner, a glasshouse of flat panes, and lamps, seams and grilles that lie on the panels.

// straight lines through points; u runs 0 to 1 over the whole path
function cLine(pts) { const seg = pts.length - 1; return (u) => { const q = clamp(u, 0, 1) * seg, i = Math.min(seg - 1, Math.floor(q)); return [0, 1].map((k) => lerp(pts[i][k], pts[i + 1][k], q - i)); }; }
// stations: [z, sill y, sill half width, shoulder y, shoulder half width, deck edge y, deck half width, centre y]
// arches: [z, wheel centre y, radius]
function cBody(vb, st, P, arches, o = {}) {
  const at = lineRows(st), KU = [0, 0.2, 0.4, 0.6, 0.8, 1], AR = 6;   // KU: where the panels fold, AR: flats in a wheel arch
  const curve = (z) => { const r = at(z); return cLine([[r[2], r[1]], [lerp(r[2], r[4], 0.8), lerp(r[1], r[3], 0.5)], [r[4], r[3]], [r[6], r[5]], [r[6] * 0.52, lerp(r[5], r[7], 0.76)], [0, r[7]]]); };
  const start = (z, use) => { // how far up the side the skin begins at this z (above the wheel)
    if (use === false) return 0;
    for (const [wz, wy, R] of arches) { const d = Math.abs(z - wz); if (d > R + 1e-4) continue; const ya = wy + Math.sqrt(Math.max(0, R * R - d * d)), f = curve(z); let lo = 0, hi = 0.7; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (f(m)[1] < ya) lo = m; else hi = m; } return lo; }
    return 0;
  };
  const S = (z, u, s = 1, off = 0) => { // a point on the skin; off lifts it outward
    const f = curve(z), a = f(u), b = f(Math.min(1, u + 0.01)), c = f(Math.max(0, u - 0.01)); let tx = b[0] - c[0], ty = b[1] - c[1]; const L = Math.hypot(tx, ty) || 1; let x = a[0] + ty / L * off, y = a[1] - tx / L * off;
    return [x * s, y, z];
  };
  const build = (opt) => {
    const zs = st.map((r) => [r[0]]);
    for (const [wz, , R] of arches) { for (let k = 1; k < AR; k++) zs.push([wz - R * Math.cos(k / AR * Math.PI)]); zs.push([wz - R - 1e-3, false], [wz - R], [wz + R], [wz + R + 1e-3, false]); }
    if (o.cabin) zs.push([o.cabin[0]], [o.cabin[1]]);
    zs.sort((a, b) => a[0] - b[0]);
    const rings = zs.map(([z, use]) => { const u0 = start(z, use), R = []; for (const u of KU) R.push(S(z, Math.max(u, u0))); return R.concat(R.slice(0, -1).reverse().map(([x, y, q]) => [-x, y, q])); });
    const from = [vb.full, vb.lod].map((mb) => [mb, mb.n, mb.idx.length]);
    vb.rings(rings, Object.assign({ open: true }, P, opt), [false, false]);
    // the cabin is open under the glass: take out the deck panels there
    if (o.cabin) for (const [mb, n0, i0] of from) { const keep = mb.idx.slice(0, i0); for (let i = i0; i < mb.idx.length; i += 3) { const t = [0, 1, 2].map((k) => mb.idx[i + k]), q = t.map((v) => (v - n0) % (rings[0].length + 1)), z = t.map((v) => mb.pos[v * 3 + 2]); if (!(q.every((c) => c >= 3 && c <= 7) && z.every((v) => v > o.cabin[0] - 1e-4 && v < o.cabin[1] + 1e-4))) keep.push(...t); } mb.idx = keep; }
    return rings;
  };
  build({});
  // arch liners
  const D = { kind: VK.plain, color: [0.018, 0.018, 0.019], rough: 0.9 };
  for (const [wz, wy, R] of arches) for (const s of [-1, 1]) {
    const a = [], b = [], c = []; for (let k = 0; k <= AR; k++) { const z = wz - R * Math.cos(k / AR * Math.PI), p = S(z, start(z), s); a.push([p[0] - s * 0.004, p[1] + 0.002, p[2]]); b.push([p[0] - s * 0.045, p[1] - 0.004, p[2]]); c.push([s * 0.42, p[1], p[2]]); }
    vb._wrap((mb) => { for (let k = 0; k < AR; k++) for (const [q, r] of [[a, b], [b, c]]) { const n = v3norm([0, wy - (q[k][1] + q[k + 1][1]) / 2, wz - (q[k][2] + q[k + 1][2]) / 2]); mb.quad([q[k], q[k + 1], r[k + 1], r[k]], [[0, 0], [1, 0], [1, 1], [0, 1]], D, [n, n, n, n]); } }, D);
    vb.tube(a, 0.011, 6, Object.assign({}, P, { detail: true }));
  }
  vb.box([0, st[0][1] + 0.06, 0], [Math.min(...st.map((r) => r[2])) * 0.94, 0.05, (st[st.length - 1][0] - st[0][0]) / 2 - 0.12], D);
  // a dark tub under the glass: floor, door cards, bulkheads
  if (o.cabin) {
    const [c0, c1] = o.cabin, mid = (c0 + c1) / 2, hz = (c1 - c0) / 2, r0 = at(c0), r1 = at(c1), fl = Math.min(r0[1], r1[1]) + 0.09;
    vb.box([0, fl, mid], [Math.min(r0[2], r1[2]) * 0.96, 0.02, hz], C_TRIM);
    for (const r of [r0, r1]) vb.box([0, (fl + r[5]) / 2 - 0.01, r[0]], [r[6] * 0.97, (r[5] - fl) / 2 - 0.01, 0.012], C_TRIM);
    for (const s of [-1, 1]) vb.rings([r0, r1].map((r) => [[s * (r[6] - 0.03), fl, r[0]], [s * (r[6] + 0.0), r[5] - 0.012, r[0]], [s * (r[6] - 0.05), r[5] - 0.012, r[0]], [s * (r[6] - 0.08), fl, r[0]]]), C_TRIM);
  }
  // things that lie on the skin
  const patch = (z0, z1, u0, u1, opt, off = 0.004, nz = 8, nu = 4, slant = 0) => {
    off += 0.006; nz = Math.max(nz, Math.ceil(Math.abs(z1 - z0) / 0.05)); nu = Math.max(nu, Math.ceil(Math.abs(u1 - u0) / 0.045)); // finer than the skin and clear of it, so it never flickers through
    for (const s of [-1, 1]) { const rs = []; for (let i = 0; i <= nz; i++) { const r = []; for (let j = 0; j <= nu; j++) r.push(S(lerp(z0, z1, i / nz) + slant * (j / nu), lerp(u0, u1, j / nu), s, off)); rs.push(r); } vb.rings(rs, Object.assign({ open: true }, opt), [false, false]); } };
  const seam = (path, r = 0.0045, opt) => { for (const s of [-1, 1]) { const pts = []; for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < 6; k++) pts.push(S(lerp(path[i][0], path[i + 1][0], k / 6), lerp(path[i][1], path[i + 1][1], k / 6), s, 0)); const e = path[path.length - 1]; pts.push(S(e[0], e[1], s, 0)); vb.tube(pts, r, 5, Object.assign({ kind: VK.plain, color: [0.015, 0.015, 0.016], rough: 0.9, detail: true }, opt)); } };
  const cap = (end, opt) => { const z = end < 0 ? st[0][0] : st[st.length - 1][0], r = []; for (const u of KU) r.push(S(z, u)); const ring = r.concat(r.slice(0, -1).reverse().map(([x, y, q]) => [-x, y, q])); vb._wrap((mb) => { const n = [0, 0, end], c = mb.vert([0, (ring[0][1] + ring[5][1]) / 2, z], n, 0, 0, opt), ids = ring.map((p) => mb.vert(p, n, p[0], p[1], opt)); for (let i = 0; i < ids.length; i++) { const a = ids[i], b = ids[(i + 1) % ids.length]; if (end < 0) mb.tri(c, a, b); else mb.tri(c, b, a); } }, opt); };
  return { S, patch, seam, cap };
}
// the glasshouse. rows: [z, belt y, belt half width, roof height above the belt]; roof [z0, z1]; pillars at given z
function cGlass(vb, rows, P, o = {}) {
  const zk = rows.map((r) => r[0]).concat(o.roof).sort((a, b) => a - b), at = lineRows(rows), e = o.e || 3.2, rk = o.roofA || 0.3, F = { kind: VK.plain, color: [0.02, 0.02, 0.022], rough: 0.25 }, tint = o.tint || [0.3, 0.34, 0.37];
  // flat side panes lean in from the belt to the roof edge, and the roof is level: a is 0 at one belt line, PI at the other
  const G = (z, a, off = 0) => { const r = at(z), q = a / Math.PI, s = q <= 0.5 ? 1 : -1, u = Math.min(q, 1 - q) / rk, w = r[2], xe = Math.max(0.1, Math.pow(Math.cos(rk * Math.PI), 2 / e) * w - (o.lean || 0.14) * 0.6 * Math.min(1, r[3] / 0.35)), k = Math.min(1, u); return [s * (u <= 1 ? lerp(w, xe, k) + off : xe * (0.5 - Math.min(q, 1 - q)) / (0.5 - rk)), r[1] + (r[3] + off) * k, z]; };
  const z0 = rows[0][0], z1 = rows[rows.length - 1][0], rings = zk.map((z) => [0, rk, 1 - rk, 1].map((q) => G(z, q * Math.PI)));
  vb.glassRings(rings, tint, 0.15, [false, false], true);
  const sheet = (za, zb, a0, a1, opt, off = 0.006, nz = 12, na = 12) => { const rs = [za, ...zk.filter((z) => z > za + 1e-4 && z < zb - 1e-4), zb].map((z) => [a0, a1].map((a) => G(z, a, off))); vb.rings(rs, Object.assign({ open: true }, opt), [false, false]); };
  const ra = o.roofA || 0.3; sheet(o.roof[0], o.roof[1], ra * Math.PI, (1 - ra) * Math.PI, P, 0.008);
  // black borders: round the roof, along the belt, up the screen pillars; painted posts where asked
  const line = (f, r, opt = F, n = 16) => { const p = []; for (let i = 0; i <= n; i++) p.push(f(i / n)); vb.tube(p, r, 5, opt); };
  for (const s of [ra, 1 - ra]) { line((t) => G(lerp(z0 + 0.01, o.roof[0], t), Math.PI * lerp(s < 0.5 ? ra * 0.35 : 1 - ra * 0.35, s, Math.pow(t, 0.5)), 0.004), 0.02, o.pillar || F); line((t) => G(lerp(o.roof[0], o.roof[1], t), Math.PI * s, 0.006), 0.013); line((t) => G(lerp(o.roof[1], z1 - 0.01, t), Math.PI * lerp(s, s < 0.5 ? ra * 0.4 : 1 - ra * 0.4, t), 0.004), 0.02, o.pillar || F); }
  for (const z of o.roof) line((t) => G(z, Math.PI * lerp(ra, 1 - ra, t), 0.006), 0.012);
  for (const s of [0, 1]) line((t) => G(lerp(z0, z1, t), Math.PI * s, 0.002), 0.014, F, 20);
  for (const [z, w] of o.posts || []) for (const s of [0, 1]) sheet(z - w, z + w, s ? Math.PI * (1 - ra) : 0.02, s ? Math.PI - 0.02 : Math.PI * ra, o.post || F, 0.005, 2, 8);
  return { G, sheet };
}
const C_BLACK = { kind: VK.plain, color: [0.02, 0.02, 0.022], rough: 0.35 }, C_TRIM = { kind: VK.plain, color: [0.045, 0.045, 0.048], rough: 0.7 }, C_CHROME = { kind: VK.plain, color: [0.85, 0.86, 0.88], metal: 1, rough: 0.12 };
const C_HEAD = (e = 14) => ({ kind: VK.lamp, color: [1, 0.98, 0.94], emissive: e }), C_TAIL = { kind: VK.lamp, color: [1, 0.05, 0.03], emissive: 4 };
// seats with bolsters and headrests, a dash with a screen, a leather wheel
function cInterior(vb, y, z, rows = [0], o = {}) {
  const L = { layer: LAYER.leather, color: o.hide || [0.13, 0.12, 0.115], kind: VK.plain }, w = o.w || 0.37;
  vb.bbox([0, y + 0.3, z - 0.62], [0.72, 0.1, 0.16], 0.05, C_TRIM); vb.box([0, y + 0.37, z - 0.47], [0.13, 0.06, 0.012], { kind: VK.plain, color: [0.05, 0.12, 0.2], rough: 0.1, emissive: 0.6, detail: true });
  vb.lathe([[0.155, -0.014], [0.176, 0], [0.155, 0.014]], 22, C_BLACK, [-w, y + 0.27, z - 0.36], [-0.35, 0, 0]); vb.box([-w, y + 0.27, z - 0.36], [0.15, 0.016, 0.01], C_BLACK);
  vb.gauge([-w - 0.07, y + 0.345, z - 0.46], [0, 0.4, 1], [0, 1, 0], 0.045, 0, 'speed', 260); vb.gauge([-w + 0.07, y + 0.345, z - 0.46], [0, 0.4, 1], [0, 1, 0], 0.045, 3, 'rpm', 1);
  for (const r of rows) for (const s of [-1, 1]) { vb.bbox([s * w, y + 0.02, z + r], [0.22, 0.07, 0.24], 0.05, L); vb.bbox([s * w, y + 0.32, z + r + 0.27], [0.2, 0.27, 0.06], 0.05, L); for (const q of [-1, 1]) vb.bbox([s * w + q * 0.2, y + 0.26, z + r + 0.22], [0.035, 0.2, 0.06], 0.025, L); vb.bbox([s * w, y + 0.66, z + r + 0.3], [0.11, 0.07, 0.04], 0.03, L); }
}
const cMirrors = (vb, x, y, z, P) => { for (const s of [-1, 1]) { vb.tube([[s * (x - 0.12), y - 0.05, z + 0.02], [s * x, y, z]], 0.016, 6, C_BLACK); vb.ellipsoid([s * (x + 0.05), y + 0.02, z], [0.1, 0.06, 0.055], 14, 10, P); vb.box([s * (x + 0.05), y + 0.02, z + 0.05], [0.075, 0.04, 0.006], C_CHROME); } };
const cWheels = (xf, zf, xr, zr, r, w) => [[-xf, zf, 1], [xf, zf, 1], [-xr, zr, 0], [xr, zr, 0]].map(([x, z, steer]) => ({ x, y: r, z, r, w, steer, drive: 1 }));

// ---------------------------------------------------------------- Vela: mid-engined coupe
VModels.sportscar = () => {
  const vb = new VB(), P = { kind: VK.paint, py: -1 }, zf = -1.35, zr = 1.32;
  const b = cBody(vb, [
    [-2.3, 0.2, 0.62, 0.36, 0.78, 0.43, 0.6, 0.45], [-2.12, 0.15, 0.76, 0.43, 0.91, 0.54, 0.66, 0.54], [-1.75, 0.14, 0.84, 0.55, 0.96, 0.69, 0.72, 0.63], [-1.35, 0.14, 0.86, 0.6, 0.975, 0.77, 0.74, 0.69],
    [-0.75, 0.14, 0.85, 0.58, 0.93, 0.78, 0.78, 0.77], [0.0, 0.14, 0.84, 0.58, 0.915, 0.81, 0.78, 0.82], [0.7, 0.14, 0.86, 0.62, 0.95, 0.85, 0.8, 0.86], [1.32, 0.15, 0.9, 0.66, 1.0, 0.9, 0.78, 0.9], [1.9, 0.19, 0.88, 0.66, 0.97, 0.86, 0.76, 0.87], [2.2, 0.28, 0.84, 0.64, 0.92, 0.82, 0.74, 0.84], [2.3, 0.36, 0.8, 0.62, 0.88, 0.78, 0.72, 0.8]], P, [[zf, 0.34, 0.405], [zr, 0.35, 0.415]], { cabin: [-0.6, 0.92] });
  b.cap(-1, C_BLACK); b.cap(1, C_BLACK);
  const g = cGlass(vb, [[-0.98, 0.72, 0.62, 0.02], [-0.5, 0.77, 0.74, 0.25], [0.0, 0.8, 0.79, 0.4], [0.42, 0.82, 0.8, 0.42], [1.0, 0.84, 0.77, 0.34], [1.6, 0.86, 0.66, 0.14], [1.95, 0.87, 0.56, 0.02]], P, { roof: [0.02, 0.82], roofA: 0.27, posts: [[0.86, 0.05]], lean: 0.16 });
  // engine cover louvres under the rear glass
  for (let i = 0; i < 5; i++) g.sheet(1.0 + i * 0.15, 1.08 + i * 0.15, Math.PI * 0.33, Math.PI * 0.67, C_BLACK, 0.012, 1, 8);
  // slim lamps swept along the wings, daylight strips beneath, a full-width tail bar
  b.patch(-2.13, -1.72, 0.52, 0.6, C_BLACK, 0.003, 10, 4, 0.1); b.patch(-2.1, -1.8, 0.545, 0.575, C_HEAD(16), 0.006, 10, 2, 0.05); b.patch(-2.24, -2.02, 0.36, 0.385, C_HEAD(7), 0.004, 8, 2);
  vb.bbox([0, 0.7, 2.31], [0.78, 0.045, 0.02], 0.015, C_BLACK); vb.bbox([0, 0.7, 2.325], [0.76, 0.014, 0.014], 0.006, C_TAIL);
  // front splitter and dark intakes, side blades, skirts, diffuser, pipes, a small wing
  vb.bbox([0, 0.15, -2.24], [0.8, 0.014, 0.16], 0.01, C_BLACK); b.patch(-2.27, -2.06, 0.06, 0.26, C_BLACK, 0.003, 6, 4);
  b.patch(0.42, 0.88, 0.3, 0.52, C_BLACK, 0.003, 8, 4, 0.12); b.patch(-0.86, 0.84, 0.0, 0.09, C_BLACK, 0.006, 12, 2);
  for (let i = -3; i <= 3; i++) vb.bbox([i * 0.17, 0.3, 2.26], [0.009, 0.06, 0.09], 0.004, C_BLACK);
  for (const s of [-1, 1]) { vb.lathe([[0.062, -0.12], [0.066, 0.03], [0.055, 0.035], [0.05, -0.1]], 18, C_CHROME, [s * 0.14, 0.44, 2.33]); vb.tube([[s * 0.58, 0.84, 2.12], [s * 0.6, 0.97, 2.2]], 0.016, 6, C_BLACK, 1); }
  vb.rings([-0.72, -0.5, 0, 0.5, 0.72].map((x) => foilRing([x, 0.98 + (Math.abs(x) > 0.7 ? -0.02 : 0), 2.06], 0.27, 0.12, [0, 1, 0], 7)), P);
  // door and bonnet shut lines, flush handles, wipers, mirrors
  b.seam([[-0.72, 0.1], [-0.66, 0.4], [-0.5, 0.62]]); b.seam([[0.38, 0.1], [0.44, 0.35], [0.36, 0.62]]); b.seam([[-0.72, 0.1], [0.38, 0.1]]); b.seam([[-1.95, 0.72], [-1.3, 0.66], [-0.95, 0.68]]); b.patch(0.12, 0.3, 0.5, 0.515, C_BLACK, 0.004, 3, 1);
  cMirrors(vb, 0.93, 0.92, -0.5, P);
  cInterior(vb, 0.36, 0.2, [0], { hide: [0.2, 0.05, 0.04] });
  return { vb, wheels: cWheels(0.84, zf, 0.86, zr, 0.345, 0.27).map((w, i) => Object.assign(w, i > 1 ? { r: 0.355, y: 0.355 } : { r: 0.34, y: 0.34 })), wheelR: 0.35, wheelW: 0.27 };
};

// ---------------------------------------------------------------- Sentinel: patrol saloon
VModels.interceptor = () => {
  const vb = new VB(), P = { kind: VK.paint, py: -1 }, WH = { kind: VK.plain, color: [0.9, 0.91, 0.92], rough: 0.14 }, zf = -1.45, zr = 1.5;
  const b = cBody(vb, [
    [-2.44, 0.36, 0.66, 0.62, 0.8, 0.76, 0.62, 0.78], [-2.3, 0.26, 0.8, 0.66, 0.91, 0.86, 0.7, 0.88], [-1.9, 0.24, 0.88, 0.7, 0.945, 0.92, 0.76, 0.95], [-1.1, 0.24, 0.88, 0.72, 0.945, 0.97, 0.8, 1.02],
    [0, 0.24, 0.88, 0.74, 0.95, 1.0, 0.84, 1.02], [1.2, 0.24, 0.89, 0.76, 0.955, 1.02, 0.84, 1.04], [2.0, 0.26, 0.87, 0.76, 0.94, 1.03, 0.78, 1.06], [2.35, 0.34, 0.82, 0.74, 0.88, 1.01, 0.72, 1.04], [2.46, 0.44, 0.76, 0.72, 0.82, 0.92, 0.68, 0.95]], P, [[zf, 0.38, 0.45], [zr, 0.38, 0.45]], { cabin: [-0.72, 1.35] });
  b.cap(-1, C_BLACK); b.cap(1, P);
  cGlass(vb, [[-1.05, 0.98, 0.74, 0.02], [-0.55, 1.0, 0.82, 0.32], [-0.15, 1.01, 0.84, 0.46], [0.5, 1.02, 0.84, 0.49], [1.1, 1.03, 0.82, 0.42], [1.6, 1.04, 0.76, 0.16], [1.85, 1.05, 0.7, 0.02]], P, { roof: [-0.18, 1.12], roofA: 0.25, posts: [[0.42, 0.05]], pillar: P, lean: 0.17 });
  // the livery: a white door band, a gold line, a unit number
  b.patch(-0.86, 1.02, 0.12, 0.58, WH, 0.003, 14, 8); b.patch(-2.2, 2.3, 0.43, 0.465, { kind: VK.plain, color: [0.95, 0.7, 0.08], rough: 0.2 }, 0.012, 60, 2); jMark(vb, 0.965, 0.62, 0.05, [1, 0, 0], 0.42, 100 + 17);
  b.patch(-2.36, -2.02, 0.44, 0.58, C_BLACK, 0.004, 8, 4, 0.06); b.patch(-2.33, -2.08, 0.48, 0.545, C_HEAD(), 0.008, 8, 3, 0.03); b.patch(2.16, 2.43, 0.44, 0.58, C_TAIL, 0.006, 6, 4);
  vb.bbox([0, 0.62, -2.45], [0.55, 0.13, 0.012], 0.01, C_BLACK); for (let i = 0; i < 5; i++) vb.bbox([0, 0.53 + i * 0.045, -2.465], [0.53, 0.006, 0.01], 0.004, C_CHROME);
  // push bar, bumpers, plates, pipes
  for (const s of [-1, 1]) vb.tube([[s * 0.42, 0.32, -2.45], [s * 0.44, 0.42, -2.62], [s * 0.4, 0.86, -2.6]], 0.032, 8, C_BLACK); for (const y of [0.45, 0.8]) vb.tube([[-0.44, y, -2.61], [0.44, y, -2.61]], 0.028, 8, C_BLACK);
  vb.bbox([0, 0.42, 2.44], [0.8, 0.1, 0.06], 0.03, C_TRIM); vb.box([0, 0.72, 2.475], [0.22, 0.055, 0.008], WH); for (const s of [-1, 1]) vb.lathe([[0.045, -0.1], [0.048, 0.03], [0.038, 0.03]], 14, C_CHROME, [s * 0.5, 0.33, 2.46]);
  b.seam([[-0.88, 0.1], [-0.84, 0.4], [-0.72, 0.6]]); b.seam([[0.42, 0.1], [0.42, 0.6]]); b.seam([[1.02, 0.3], [1.2, 0.5], [1.24, 0.6]]); b.seam([[-0.88, 0.1], [0.98, 0.1]]); b.seam([[-2.1, 0.7], [-1.5, 0.66], [-1.0, 0.66]]); for (const z of [0.18, 0.82]) b.patch(z, z + 0.17, 0.525, 0.548, C_CHROME, 0.012, 3, 1);
  cMirrors(vb, 0.94, 1.1, -0.6, P); cInterior(vb, 0.65, 0.05, [0, 0.95]); vb.bbox([0, 0.62, -0.2], [0.1, 0.1, 0.2], 0.02, C_TRIM);
  const bar = new VB(); bar.bbox([0, -0.02, 0], [0.6, 0.02, 0.13], 0.012, C_BLACK); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bar.bbox([s * (0.1 + i * 0.135), 0.035, 0], [0.062, 0.038, 0.12], 0.02, { kind: VK.lamp, color: s < 0 ? [0.2, 0.45, 1] : [1, 0.2, 0.08], emissive: 0.8 });
  return { vb, wheels: cWheels(0.84, zf, 0.84, zr, 0.38, 0.25), wheelR: 0.38, wheelW: 0.25, parts: { lightbar: { vb: bar, at: [0, 1.56, 0.35] } } };
};

// ---------------------------------------------------------------- Rook: pickup
VModels.pickup = () => {
  const vb = new VB(), P = { kind: VK.paint, py: -1 }, zf = -1.6, zr = 1.45, D = C_TRIM;
  const b = cBody(vb, [
    [-2.52, 0.6, 0.78, 0.92, 0.86, 1.1, 0.74, 1.14], [-2.38, 0.48, 0.88, 0.94, 0.95, 1.18, 0.82, 1.22], [-1.6, 0.45, 0.92, 0.96, 0.985, 1.22, 0.86, 1.28], [-0.9, 0.45, 0.92, 0.97, 0.98, 1.24, 0.9, 1.29],
    [0.12, 0.45, 0.92, 0.97, 0.98, 1.25, 0.92, 1.27], [0.16, 0.45, 0.92, 0.97, 0.98, 1.2, 0.93, 0.94], [2.4, 0.47, 0.92, 0.97, 0.98, 1.2, 0.93, 0.94], [2.5, 0.55, 0.88, 0.95, 0.95, 1.15, 0.9, 0.94]], P, [[zf, 0.42, 0.52], [zr, 0.42, 0.52]], { cabin: [-1.0, 0.08] });
  b.cap(-1, C_BLACK);
  cGlass(vb, [[-1.12, 1.24, 0.8, 0.02], [-0.72, 1.25, 0.88, 0.38], [-0.4, 1.25, 0.9, 0.54], [-0.05, 1.25, 0.9, 0.55], [0.12, 1.25, 0.89, 0.5]], P, { roof: [-0.44, 0.115], roofA: 0.23, pillar: P, post: P, posts: [[0.09, 0.03]], lean: 0.13, e: 3.8 });
  vb.box([0, 1.32, 0.135], [0.86, 0.1, 0.02], P); vb.glassQuad([[-0.6, 1.4, 0.13], [0.6, 1.4, 0.13], [0.56, 1.7, 0.125], [-0.56, 1.7, 0.125]], [0.3, 0.34, 0.37], 0.2);
  // the bed: ribbed floor, inner walls, rails with a liner, the tailgate
  vb.box([0, 0.86, 1.32], [0.84, 0.02, 1.14], { kind: VK.steel, color: [0.22, 0.22, 0.22] }); for (let i = 0; i < 9; i++) vb.bbox([-0.72 + i * 0.18, 0.89, 1.32], [0.035, 0.014, 1.12], 0.008, D); for (const s of [-1, 1]) { vb.bbox([s * 0.88, 1.0, 1.32], [0.045, 0.2, 1.16], 0.02, D); vb.bbox([s * 0.9, 1.215, 1.32], [0.075, 0.02, 1.18], 0.012, C_BLACK); }
  vb.bbox([0, 1.0, 0.2], [0.86, 0.2, 0.03], 0.02, D); vb.bbox([0, 0.97, 2.5], [0.88, 0.23, 0.035], 0.02, P); vb.bbox([0, 1.03, 2.54], [0.14, 0.035, 0.012], 0.01, C_BLACK);
  for (const s of [-1, 1]) vb.tube([[s * 0.8, 1.2, 0.3], [s * 0.78, 1.86, 0.3], [s * 0.7, 1.9, 0.3], [0, 1.91, 0.3]], 0.038, 10, C_BLACK); vb.bbox([0, 1.95, 0.28], [0.55, 0.035, 0.03], 0.015, C_BLACK); for (let i = -2; i <= 2; i++) vb.bbox([i * 0.21, 1.95, 0.248], [0.085, 0.026, 0.008], 0.006, C_HEAD(8));
  // face: a big grille with a bar, stacked lamps, bumpers with hooks
  vb.bbox([0, 0.92, -2.54], [0.56, 0.19, 0.02], 0.02, C_BLACK); for (let i = -6; i <= 6; i++) vb.bbox([i * 0.083, 0.92, -2.56], [0.012, 0.17, 0.008], 0.004, D); vb.bbox([0, 0.94, -2.575], [0.56, 0.028, 0.012], 0.01, C_CHROME);
  b.patch(-2.5, -2.18, 0.4, 0.6, C_BLACK, 0.004, 6, 5); b.patch(-2.47, -2.22, 0.43, 0.495, C_HEAD(), 0.01, 6, 2); b.patch(-2.47, -2.22, 0.515, 0.58, C_HEAD(), 0.01, 6, 2); b.patch(2.26, 2.47, 0.34, 0.6, C_TAIL, 0.006, 4, 6);
  vb.bbox([0, 0.58, -2.58], [0.92, 0.11, 0.09], 0.04, D); vb.bbox([0, 0.58, 2.58], [0.92, 0.09, 0.08], 0.035, D); for (const s of [-1, 1]) { vb.tube([[s * 0.5, 0.52, -2.66], [s * 0.5, 0.5, -2.74], [s * 0.42, 0.52, -2.74], [s * 0.42, 0.54, -2.66]], 0.018, 6, { kind: VK.plain, color: [0.75, 0.1, 0.06], rough: 0.4 }); vb.lathe([[0.075, 0.02], [0.07, 0], [0.001, -0.01]], 16, C_HEAD(8), [s * 0.72, 0.6, -2.67]); vb.bbox([s * 1.0, 0.44, -0.08], [0.09, 0.03, 0.82], 0.02, D); }
  b.seam([[-0.95, 0.08], [-0.93, 0.6]]); b.seam([[0.06, 0.08], [0.06, 0.6]]); b.seam([[-0.95, 0.08], [0.06, 0.08]]); b.seam([[0.17, 0.05], [0.17, 0.6]]); b.patch(-0.2, 0.0, 0.5, 0.53, C_BLACK, 0.014, 3, 1);
  for (const [z, r] of [[zf, 0.55], [zr, 0.55]]) for (const s of [-1, 1]) { const arc = []; for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; arc.push([s * 0.985, 0.42 + Math.sin(a) * r, z - Math.cos(a) * r]); } vb.tube(arc, 0.042, 8, D); }
  cMirrors(vb, 1.0, 1.36, -0.72, C_BLACK); cInterior(vb, 0.92, -0.28, [0]);
  return { vb, wheels: cWheels(0.9, zf, 0.9, zr, 0.42, 0.3), wheelR: 0.42, wheelW: 0.3 };
};
// ---------------------------------------------------------------- Ranger: utility vehicle with a roof gun
VModels.suv = () => {
  const vb = new VB(), P = { kind: VK.paint, py: -1 }, zf = -1.45, zr = 1.35, D = C_TRIM;
  const b = cBody(vb, [
    [-2.32, 0.58, 0.76, 0.9, 0.82, 1.1, 0.7, 1.14], [-2.18, 0.48, 0.85, 0.94, 0.91, 1.18, 0.78, 1.22], [-1.4, 0.46, 0.88, 0.96, 0.94, 1.24, 0.82, 1.28], [-0.8, 0.46, 0.88, 0.98, 0.935, 1.28, 0.86, 1.31],
    [0.6, 0.46, 0.88, 1.0, 0.935, 1.32, 0.88, 1.33], [1.9, 0.47, 0.88, 1.0, 0.93, 1.33, 0.86, 1.34], [2.2, 0.52, 0.85, 1.0, 0.9, 1.33, 0.84, 1.34]], P, [[zf, 0.42, 0.51], [zr, 0.42, 0.51]], { cabin: [-0.95, 1.5] });
  b.cap(-1, C_BLACK); b.cap(1, P);
  cGlass(vb, [[-1.0, 1.29, 0.78, 0.03], [-0.62, 1.31, 0.86, 0.46], [-0.35, 1.32, 0.87, 0.6], [0.8, 1.33, 0.87, 0.64], [1.9, 1.33, 0.86, 0.6], [2.12, 1.33, 0.84, 0.4], [2.2, 1.33, 0.82, 0.05]], P, { roof: [-0.36, 1.95], roofA: 0.22, pillar: P, post: P, posts: [[0.62, 0.05], [1.62, 0.09]], lean: 0.1, e: 4 });
  // a stout face: slotted grille, round lamps in dark rings, bumpers, a winch
  vb.bbox([0, 0.92, -2.33], [0.56, 0.17, 0.02], 0.02, C_BLACK); for (let i = -3; i <= 3; i++) vb.bbox([i * 0.145, 0.92, -2.35], [0.042, 0.14, 0.01], 0.012, D);
  for (const s of [-1, 1]) { vb.lathe([[0.125, 0.02], [0.13, -0.02], [0.1, -0.03]], 24, C_BLACK, [s * 0.68, 0.94, -2.33]); vb.lathe([[0.105, -0.015], [0.07, -0.035], [0.001, -0.042]], 24, C_HEAD(), [s * 0.68, 0.94, -2.33]); vb.tube([[s * 0.64, 1.84, -0.05], [s * 0.64, 1.95, 0.03], [s * 0.64, 1.96, 0.75], [s * 0.64, 1.95, 1.5], [s * 0.64, 1.84, 1.58]], 0.02, 8, C_BLACK); vb.tube([[s * 0.64, 1.84, 0.75], [s * 0.64, 1.96, 0.75]], 0.018, 8, C_BLACK); vb.bbox([s * 0.96, 0.45, -0.05], [0.09, 0.03, 0.78], 0.02, D); }
  b.patch(2.0, 2.18, 0.36, 0.58, C_TAIL, 0.006, 4, 6); vb.bbox([0, 0.6, -2.4], [0.88, 0.1, 0.1], 0.04, D); vb.bbox([0, 0.62, 2.28], [0.88, 0.1, 0.08], 0.04, D); vb.cyl([0, 0.72, -2.42], 0.07, 0.4, 14, J_STEEL, [0, Math.PI / 2, 0]);
  // the spare on the back door
  vb.lathe([[0.2, -0.09], [0.33, -0.1], [0.39, -0.06], [0.39, 0.06], [0.33, 0.1], [0.2, 0.09]], 28, { kind: VK.tyre, py: 0, noCap: true }, [0.1, 1.08, 2.36]); vb.cyl([0.1, 1.08, 2.37], 0.21, 0.12, 8, { kind: VK.plain, color: [0.6, 0.61, 0.63], metal: 0.4, rough: 0.35 }); vb.cyl([0.1, 1.08, 2.44], 0.07, 0.04, 8, C_BLACK);
  b.seam([[-0.86, 0.08], [-0.84, 0.4], [-0.78, 0.62]]); b.seam([[0.62, 0.08], [0.62, 0.62]]); b.seam([[0.95, 0.4], [1.5, 0.62]]); b.seam([[-0.86, 0.08], [0.72, 0.08]]); for (const z of [0.36, 0.72]) b.patch(z, z + 0.16, 0.5, 0.53, C_BLACK, 0.012, 3, 1);
  for (const z of [zf, zr]) for (const s of [-1, 1]) { const arc = []; for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; arc.push([s * 0.94, 0.42 + Math.sin(a) * 0.54, z - Math.cos(a) * 0.54]); } vb.tube(arc, 0.04, 8, D); }
  jMark(vb, 0.957, 0.92, 0.05, [1, 0, 0], 0.4, 1); cMirrors(vb, 0.96, 1.42, -0.62, C_BLACK); cInterior(vb, 1.0, -0.22, [0, 1.05], { w: 0.42 });
  vb.lathe([[0.3, 0], [0.34, 0.02], [0.34, 0.06], [0.28, 0.07]], 26, C_BLACK, [0, 1.98, 0.75], [-Math.PI / 2, 0, 0]); vb.tube([[0, 1.95, 0.6], [0, 2.22, 0.6]], 0.05, 10, C_BLACK);
  const gun = new VB(); mgModel(gun, 0.9);
  return { vb, wheels: cWheels(0.86, zf, 0.86, zr, 0.42, 0.28), wheelR: 0.42, wheelW: 0.28, parts: { gun: { vb: gun, at: [0, 2.26, 0.6] } } };
};
for (const k of ['sportscar', 'interceptor', 'pickup', 'suv']) VEH.types[k].model = VModels[k];
