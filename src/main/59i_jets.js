// ================================================================ BX: modern jets
// A kit for modern airframes (flat faceted bodies, thin wings with real hinge lines, eight-sided nozzles with a live
// flame, glass cockpits, oleo landing gear, missiles) and seven jets built from it. All names and markings invented.

const JSKIN = (st = 0, o = {}) => Object.assign({ kind: VK.skin, py: st }, o);
const J_DARK = { kind: VK.plain, color: [0.05, 0.052, 0.056], rough: 0.7 };
const J_STEEL = { kind: VK.steel, color: [0.62, 0.62, 0.6] };
const J_WHITE = { kind: VK.plain, color: [0.84, 0.85, 0.85], rough: 0.4 };
const mirrorX = (r) => r.map(([x, y, z]) => [-x, y, z]);

// a cross-section with separate roundness above and below: et, eb under 2 pinch into a chine at the widest line
const chineSect = (z, w, ht, hb, cy, et, eb, seg, cx = 0) => geoSect(z, w, ht, hb, cy, et, eb, cx);
// a body from stations [z, half width, height above, depth below, centre y, roundness above, below]
// o: seg, cx (sideways), sill { z0, z1, y } cuts the top flat for a cockpit, caps
function jBody(vb, st, P, o = {}) {
  const at = lineRows(st.map((s) => [s[0], s[1], s[2], s[3], s[4], s[5] || 2.1, s[6] || s[5] || 2.1])), sill = o.sill;
  const zs = st.map((s) => s[0]); if (sill) zs.push(sill.z0 - 0.03, sill.z0, sill.z1, sill.z1 + 0.03); zs.sort((a, b) => a - b);
  vb.rings(zs.map((z) => { const s = at(z), r = chineSect(z, s[1], s[2], s[3], s[4], s[5], s[6], 8, o.cx || 0); return sill && z >= sill.z0 && z <= sill.z1 ? geoCut(r, sill.y) : r; }), P, o.caps);
  return at;
}
// a wing, tail or fin through sections [x, y, z of the leading edge, chord, thickness ratio]; rounded tip.
// The shader gets span and chord per vertex, so hinge lines and coated edges sit exactly where they belong.
function jSurf(vb, secs, st = 1, o = {}) {
  const run = (mb, arr, res, sub) => {
    const rows = [];
    for (let i = 0; i < secs.length - 1; i++) for (let k = 0; k < sub; k++) rows.push(secs[i].map((v, j) => lerp(v, secs[i + 1][j], k / sub)));
    const last = secs[secs.length - 1]; rows.push(last);
    // the tip is one flat bevel
    const a = secs[secs.length - 2], L = Math.hypot(last[0] - a[0], last[1] - a[1]) || 1, ux = (last[0] - a[0]) / L, uy = (last[1] - a[1]) / L, th0 = last[3] * last[4] * 0.5;
    for (const [e, k] of [[0.7, 0.05]]) rows.push([last[0] + ux * th0 * e, last[1] + uy * th0 * e, last[2] + last[3] * 0.02 * e, last[3] * (1 - 0.05 * e), last[4] * k]);
    const s0 = secs[0], S = Math.hypot(last[0] - s0[0], last[1] - s0[1]) || 1;
    const th = [-uy, ux, 0]; if (th[1] < 0 || (Math.abs(th[1]) < 1e-6 && th[0] < 0)) { th[0] = -th[0]; th[1] = -th[1]; }
    const rings = rows.map((r) => foilRing([r[0], r[1], r[2]], r[3], r[4], th, res));
    const n0 = mb.n; loftRings(mb, rings, Object.assign({}, o, { kind: VK.skin }), [false, false]);
    const nS = rings[0].length;
    for (let i = n0; i < mb.n; i++) { const q = i - n0, ri = Math.floor(q / (nS + 1)), p = rings[ri][(q % (nS + 1)) % nS], r = rows[ri]; arr.push(VK.skin, st, clamp(Math.hypot(r[0] - s0[0], r[1] - s0[1]) / S, 0, 1), clamp((p[2] - r[2]) / Math.max(1e-4, r[3]), 0, 1)); }
  };
  run(vb.full, vb.paint, o.res || 11, o.sub || 4);
  run(vb.lod, vb.paintLod, 4, 1);
}
const jPair = (vb, secs, st, o) => { jSurf(vb, secs, st, o); jSurf(vb, secs.map((s) => [-s[0], ...s.slice(1)]), st, o); };
// a boxy trunk with rounded corners: stations [x, y, z, half width, half height, roundness]; rake slants the mouth
function jIntake(vb, st, P, o = {}) {
  const ring = (s, k = 1, dz = 0) => chineSect(s[2], s[3] * k, s[4] * k, s[4] * k, s[1], s[5] || 4, s[5] || 4, o.seg || 24, s[0]).map(([x, y, z]) => [x, y, z + dz]);
  const rake = (r, s) => r.map(([x, y, z]) => [x, y, z - (o.rake || 0) * (y - s[1]) / s[4] * s[4] - (o.sweep || 0) * (s[0] ? (Math.abs(x) - Math.abs(s[0])) : 0)]);
  const m = st[0], lip = 1 - 0.03 / Math.min(m[3], m[4]);
  vb.rings([rake(ring(m), m), ...st.slice(1).map((s) => ring(s))], P, [false, true]);
  vb.rings([rake(ring(m, lip), m), rake(ring(m), m)], P, [false, false]);
  vb.rings([rake(ring(m, lip), m), ring(m, lip * 0.97, 0.5), ring(m, lip * 0.9, 1.3)], J_DARK, [false, true]);
}
// a round nozzle: overlapping outer petals, an inner ring of narrower ones, the pipe behind them and a flame holder
function jNozzle(vb, c, r, len, o = {}) {
  const ex = { kind: VK.exhaust, color: [0.95, 0.93, 0.9] };
  const ring = (rad, z) => { const out = []; for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2; out.push([c[0] + Math.cos(a) * rad * 1.05, c[1] + Math.sin(a) * rad * 1.05, c[2] + z]); } return out; };
  vb.rings([ring(r * 1.03, -0.06, 0), ring(r * 1.03, 0.05, 0)], J_STEEL, [false, false]);
  vb.rings([ring(r, 0, 0.012), ring(r * 0.99, len * 0.35), ring(r * 0.8, len, 0.024)], ex, [false, false]);
  vb.rings([ring(r * 0.8, len, 0.024), ring(r * 0.8, len * 0.97, 0.02)], { kind: VK.exhaust, color: [0.6, 0.58, 0.55] }, [false, false]);
  const pipe = (z0, r0, z1, r1, d) => vb.lathe([[r0, z0], [r1, z1]], 8, { kind: VK.burner, py: d, noCap: true }, c);
  pipe(len * 0.97, r * 0.8, len * 0.45, r * 0.62, 0.15); pipe(len * 0.45, r * 0.62, -0.25, r * 0.7, 0.5);
  vb.lathe([[0.001, -0.26], [r * 0.7, -0.25]], 8, { kind: VK.burner, py: 1 }, c);
  for (const k of [0.25, 0.48]) vb.lathe([[r * k, -0.14], [r * (k + 0.05), -0.2], [r * (k + 0.09), -0.14]], 8, { kind: VK.burner, py: 0.7, noCap: true, detail: true }, c);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; vb.box([c[0] + Math.cos(a) * r * 0.36, c[1] + Math.sin(a) * r * 0.36, c[2] - 0.16], [0.02 + Math.abs(Math.cos(a)) * r * 0.3, 0.02 + Math.abs(Math.sin(a)) * r * 0.3, 0.02], { kind: VK.burner, py: 0.7, detail: true }); }
}
// a flat two-dimensional nozzle: an upper and a lower paddle with saw-tooth ends between side walls
function jFlatNozzle(vb, c, w, h, len, o = {}) {
  const ex = { kind: VK.exhaust, color: [0.85, 0.84, 0.82] }, t = o.teeth || 2;
  for (const s of [1, -1]) {
    const n = t * 2, a = [], b = [];
    for (let i = 0; i <= n; i++) { const x = lerp(-w, w, i / n), z = len * (i % 2 ? 1 : 0.68); a.push([c[0] + x, c[1] + s * h, c[2]]); b.push([c[0] + x, c[1] + s * h * 0.5, c[2] + z]); }
    for (let i = 0; i < n; i++) vb.rings([[a[i], a[i + 1], [a[i + 1][0], a[i + 1][1] - s * 0.05, a[i + 1][2]], [a[i][0], a[i][1] - s * 0.05, a[i][2]]], [b[i], b[i + 1], [b[i + 1][0], b[i + 1][1] - s * 0.02, b[i + 1][2]], [b[i][0], b[i][1] - s * 0.02, b[i][2]]]], ex);
    vb.box([c[0] + s * w, c[1], c[2] + len * 0.3], [0.035, h * 0.92, len * 0.34], ex);
  }
  const R = (z, k) => [[c[0] - w * k, c[1] - h * k, c[2] + z], [c[0] + w * k, c[1] - h * k, c[2] + z], [c[0] + w * k, c[1] + h * k, c[2] + z], [c[0] - w * k, c[1] + h * k, c[2] + z]];
  vb.rings([R(0.05, 0.93), R(-0.6, 0.86)], { kind: VK.burner, py: 0.5 }, [false, false]);
  vb.box([c[0], c[1], c[2] - 0.58], [w * 0.86, h * 0.86, 0.01], { kind: VK.burner, py: 1 });
}
// the canopy: a one-piece bubble with a frame arch, a sill rail and a tinted coat
function jCanopy(vb, z0, z1, w, h, y, o = {}) {
  // flat panes: three stations between the ends, and at each one two sides, two bevels and a level top
  const K = 5, rings = [], smooth = (t) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, o.lean || 0.72))), 0.62), keys = [0.004, 0.2, 0.42, 0.68, 0.996];
  const prof = (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1]) i++; return lerp(smooth(keys[i]), smooth(keys[i + 1]), clamp((t - keys[i]) / (keys[i + 1] - keys[i]), 0, 1)); };
  const ring = (t, k = 1) => { const q = prof(t), ww = w * lerp(0.12, 1, q) * k, hh = h * q * k; return [[1, 0], [0.92, 0.52], [0.5, 1], [-0.5, 1], [-0.92, 0.52], [-1, 0]].map(([x, yy]) => [x * ww, y + yy * hh, lerp(z0, z1, t)]); };
  for (const t of keys) rings.push(ring(t));
  vb.glassRings(rings, o.tint || [0.94, 0.86, 0.66], 0.08, [false, false], true);
  const F = { kind: VK.plain, color: [0.075, 0.078, 0.085], rough: 0.5 };
  for (const t of o.arches || [0.3]) vb.tube(ring(t, 1.004), 0.022, 6, F);
  for (const s of [0, K]) vb.tube(rings.map((r) => r[s]), 0.026, 6, F);
}
// a modern office: side consoles, three screens, a head-up display, an ejection seat
function jCockpit(vb, z, y, o = {}) {
  const w = o.w || 0.4, D = { kind: VK.interior }, blk = { kind: VK.plain, color: [0.17, 0.175, 0.185], rough: 0.7 };
  vb.detail = true;
  for (const s of [-1, 1]) { vb.bbox([s * (w - 0.07), y + 0.02, z + 0.02], [0.08, 0.05, 0.5], 0.02, blk); for (let i = 0; i < 6; i++) vb.box([s * (w - 0.07), y + 0.075, z - 0.35 + i * 0.13], [0.05, 0.006, 0.025], { kind: VK.plain, color: i % 3 ? [0.3, 0.31, 0.3] : [0.7, 0.45, 0.1], rough: 0.5 }); }
  // the instrument panel leans back a little under a glare shield
  const pz = z - 0.62, py = y + 0.1;
  vb.bbox([0, py, pz], [w * 0.92, 0.17, 0.05], 0.03, blk);
  vb.rings([[-0.1, 0.04], [0.02, 0.055], [0.12, 0.03]].map(([dz, dh]) => { const r = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; r.push([Math.cos(a) * w * 0.9, py + 0.19 + Math.sin(a) * dh, pz + dz]); } return r; }), blk);
  const scr = (x, yy, hw, hh, pg) => { const zz = pz + 0.056, pts = [[x - hw, yy - hh, zz], [x + hw, yy - hh, zz], [x + hw, yy + hh, zz], [x - hw, yy + hh, zz]], q = { paint: [VK.screen, pg, 0, 0], decalUv: [[0, 0], [1, 0], [1, 1], [0, 1]], detail: true }; vb._wrap((mb) => mb.quad(pts, [[0, 0], [1, 0], [1, 1], [0, 1]], q, [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]]), q); };
  scr(-w * 0.57, py + 0.03, 0.095, 0.095, 0); scr(w * 0.57, py + 0.03, 0.095, 0.095, 3); scr(0, py - 0.02, 0.1, 0.12, 2); scr(-w * 0.57, py - 0.11, 0.09, 0.03, 1); scr(w * 0.57, py - 0.11, 0.09, 0.03, 1);
  // head-up display: a projector and a slanted combiner glass
  if (!o.rear) { vb.bbox([0, py + 0.25, pz + 0.02], [0.07, 0.03, 0.1], 0.015, blk); vb.glassQuad([[-0.085, py + 0.27, pz + 0.05], [0.085, py + 0.27, pz + 0.05], [0.08, py + 0.43, pz - 0.05], [-0.08, py + 0.43, pz - 0.05]], [0.8, 1.0, 0.86], 0.05); for (const s of [-1, 1]) vb.tube([[s * 0.088, py + 0.26, pz + 0.055], [s * 0.082, py + 0.435, pz - 0.055]], 0.007, 5, blk); }
  // stick and throttle on the consoles
  vb.tube([[w - 0.1, y + 0.05, z - 0.12], [w - 0.1, y + 0.17, z - 0.15]], 0.018, 6, blk); vb.bbox([-w + 0.1, y + 0.1, z - 0.1], [0.025, 0.045, 0.05], 0.015, blk);
  // the seat: a tall back with a headrest, straps, side rails and striped pull handles
  vb.bbox([0, y - 0.08, z + 0.1], [0.19, 0.05, 0.2], 0.03, { kind: VK.canvas, color: [0.5, 0.52, 0.4] });
  vb.bbox([0, y + 0.12, z + 0.34], [0.17, 0.24, 0.05], 0.03, { kind: VK.canvas, color: [0.5, 0.52, 0.4] });
  vb.bbox([0, y + 0.42, z + 0.37], [0.12, 0.08, 0.07], 0.03, { kind: VK.canvas, color: [0.42, 0.3, 0.2] });
  for (const s of [-1, 1]) { vb.bbox([s * 0.19, y + 0.14, z + 0.4], [0.025, 0.34, 0.05], 0.012, blk); vb.tube([[s * 0.07, y + 0.49, z + 0.31], [s * 0.05, y + 0.54, z + 0.29], [0, y + 0.55, z + 0.29]], 0.012, 6, { kind: VK.plain, color: [0.85, 0.68, 0.08], rough: 0.5 }); vb.box([s * 0.08, y + 0.12, z + 0.285], [0.018, 0.22, 0.006], { kind: VK.canvas, color: [0.72, 0.68, 0.5] }); }
  vb.bbox([0, y + 0.03, z + 0.72], [w * 0.8, 0.07, 0.22], 0.04, blk);        // avionics shelf behind the seat
  vb.detail = false;
}
// one leg: an oleo strut with a polished piston, torque links, a drag brace, wheels, a door
function jLeg(vb, x, z, top, r, o = {}) {
  const w = o.w || 0.16, twin = o.twin ? w * 0.75 : 0, lean = o.lean || 0, pt = { kind: VK.plain, color: [0.82, 0.83, 0.83], rough: 0.42 };
  const T = [x - lean, top, z + (o.rake || 0)], M = [lerp(T[0], x, 0.55), lerp(top, r, 0.55), lerp(T[2], z, 0.55)];
  vb.tube([T, M], 0.07, 12, pt); vb.tube([M, [x, r, z]], 0.043, 12, { kind: VK.plain, color: [0.85, 0.85, 0.86], metal: 1, rough: 0.12 });
  vb.lathe([[0.085, -0.03], [0.085, 0.03]], 12, pt, M, [Math.PI / 2, 0, 0]);
  vb.tube([[M[0], M[1], M[2] + 0.06], [lerp(M[0], x, 0.5), lerp(M[1], r, 0.5), z + 0.19], [x, r + 0.05, z + 0.05]], 0.017, 6, pt, 1);
  vb.tube([[T[0], top, T[2] + (o.brace || 0.7)], [M[0], M[1] + 0.05, M[2]]], 0.028, 8, pt);
  vb.cyl([x, r, z], 0.04, (twin ? twin * 2 : 0) + w * 1.1, 10, J_STEEL, [0, Math.PI / 2, 0]);
  for (const s of twin ? [-1, 1] : [0]) {
    const c = [x + s * twin, r, z];
    vb.lathe([[r * 0.6, -w * 0.5], [r * 0.84, -w * 0.5], [r * 0.96, -w * 0.4], [r, -w * 0.2], [r, w * 0.2], [r * 0.96, w * 0.4], [r * 0.84, w * 0.5], [r * 0.6, w * 0.5]], 28, { kind: VK.tyre, py: 0 }, c, [0, Math.PI / 2, 0]);
    for (const f of [-1, 1]) { vb.lathe([[r * 0.62, f * w * 0.46], [r * 0.5, f * w * 0.34], [r * 0.22, f * w * 0.3], [r * 0.2, f * w * 0.5], [0.001, f * w * 0.52]], 20, pt, c, [0, Math.PI / 2, 0]); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; vb.cyl([c[0] + f * w * 0.35, c[1] + Math.cos(a) * r * 0.37, c[2] + Math.sin(a) * r * 0.37], r * 0.055, 0.012, 7, { kind: VK.plain, color: [0.05, 0.05, 0.05], detail: true }, [0, Math.PI / 2, 0]); } }
  }
  // gear door with red edges, and a landing light on the nose leg
  const dx = o.door === undefined ? (x ? Math.sign(x) * 0.26 : 0.2) : o.door, sides = x ? [dx] : [dx, -dx];
  const dh = Math.min(0.24, (top - r) * 0.24), dl = x ? 0.3 : 0.36, dz = z + (o.rake || 0) + (x ? 0 : 0.2);
  for (const q of sides) { vb.bbox([T[0] + q, top - dh * 0.8, dz], [0.014, dh, dl], 0.008, JSKIN(3, { paint: [VK.skin, 3, 0, -1] })); vb.box([T[0] + q, top - dh * 1.8, dz], [0.015, 0.01, dl - 0.01], { kind: VK.plain, color: [0.6, 0.09, 0.06], rough: 0.5, detail: true }); }
  if (o.light) { vb.ellipsoid([x, M[1] + 0.02, M[2] - 0.1], [0.07, 0.07, 0.03], 12, 6, { kind: VK.lamp, color: [0.95, 0.96, 1], emissive: 26 }); }
}
// an air-to-air missile on its rail, nose forward (centre c)
function jMissile(vb, c, len = 2.9, r = 0.075, o = {}) {
  const [x, y, z] = c, h = len / 2, body = { kind: VK.plain, color: o.color || [0.8, 0.81, 0.8], rough: 0.42 };
  vb.lathe([[0.001, -h], [r * 0.45, -h + 0.05], [r * 0.8, -h + 0.15]], 14, { kind: VK.darkglass }, c);
  vb.lathe([[r * 0.8, -h + 0.15], [r, -h + 0.34], [r, h - 0.05], [r * 0.85, h]], 14, body, c);
  vb.lathe([[r * 0.7, h - 0.001], [r * 0.3, h - 0.08]], 12, { kind: VK.plain, color: [0.02, 0.02, 0.02] }, c);
  for (const [zz, col] of [[-h + 0.62, [0.75, 0.6, 0.08]], [0.2, [0.42, 0.24, 0.1]]]) vb.lathe([[r * 1.012, zz], [r * 1.012, zz + 0.06]], 14, { kind: VK.plain, color: col, rough: 0.5, noCap: true, detail: true }, c);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, u = [Math.cos(a), Math.sin(a)], t = [-u[1] * 0.007, u[0] * 0.007];
    const fin = (z0, z1, zt0, zt1, sp) => vb.rings([[[z0, r * 0.8], [z1, r * 0.8]], [[zt0, r + sp], [zt1, r + sp]]].map((q) => [[q[0][0], q[0][1], 1], [q[1][0], q[1][1], 1], [q[1][0], q[1][1], -1], [q[0][0], q[0][1], -1]].map(([zz, rr, s]) => [x + u[0] * rr + t[0] * s, y + u[1] * rr + t[1] * s, z + zz])), body);
    fin(h - 0.42, h - 0.04, h - 0.2, h - 0.03, 0.2); fin(-h + 0.72, -h + 1.0, -h + 0.92, -h + 1.0, 0.13);
  }
  if (o.rail !== 0) vb.bbox([x, y + r + 0.07, z + 0.1], [0.045, 0.06, h * 0.72], 0.02, JSKIN(3, { paint: [VK.skin, 3, 0, -1] }));
}
// a wing pylon and what hangs from it: a tank, a bomb or a rocket pod
function jPylon(vb, x, y, z, drop = 0.3, len = 0.8) { vb.rings([[0, 1], [-drop, 0.86]].map(([dy, k]) => foilRing([x, y + dy, z - len * k + (1 - k) * 0.4], len * 2 * k, 0.09, [1, 0, 0], 5)), JSKIN(3, { paint: [VK.skin, 3, 0, -1] })); }
function jTank(vb, c, len, r) { const h = len / 2; vb.lathe([[0.001, -h], [r * 0.5, -h * 0.82], [r * 0.9, -h * 0.5], [r, -h * 0.1], [r * 0.95, h * 0.4], [r * 0.5, h * 0.85], [0.001, h]], 20, JSKIN(3, { paint: [VK.skin, 3, 0, -1] }), c); for (const a of [0.6, 2.54, -0.6, -2.54]) vb.box([c[0] + Math.cos(a) * r * 1.05, c[1] + Math.sin(a) * r * 1.05, c[2] + h * 0.72], [0.12 * Math.abs(Math.cos(a)) + 0.008, 0.12 * Math.abs(Math.sin(a)) + 0.008, 0.16], J_WHITE); }
function jBomb(vb, c, len = 1.9, r = 0.17) { const h = len / 2, g = { kind: VK.plain, color: [0.24, 0.27, 0.2], rough: 0.6 }; vb.lathe([[0.001, -h], [r * 0.4, -h * 0.85], [r * 0.9, -h * 0.4], [r, 0], [r * 0.85, h * 0.4], [r * 0.4, h * 0.8], [r * 0.3, h]], 16, g, c); vb.lathe([[r * 0.93, -h * 0.36], [r * 0.99, -h * 0.28]], 16, { kind: VK.plain, color: [0.8, 0.65, 0.08], noCap: true, detail: true }, c); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; vb.box([c[0] + Math.cos(a) * r * 0.8, c[1] + Math.sin(a) * r * 0.8, c[2] + h * 0.78], [r * 0.5, r * 0.5, 0.17].map((v, j) => j === 2 ? v : 0.006 + Math.abs(j ? Math.sin(a) : Math.cos(a)) * r * 0.45), g); } }
function jRocketPod(vb, c, r = 0.22, len = 1.7) { vb.cyl(c, r, len, 20, { kind: VK.plain, color: [0.32, 0.35, 0.28], rough: 0.55 }); vb.lathe([[r, len / 2], [r * 0.6, len / 2 + 0.25]], 20, { kind: VK.plain, color: [0.28, 0.31, 0.25], rough: 0.6 }, c); for (let k = 0; k < 19; k++) { const ri = k === 0 ? 0 : k < 7 ? r * 0.4 : r * 0.78, a = k < 7 ? k / 6 * 6.283 : (k - 7) / 12 * 6.283; vb.cyl([c[0] + Math.cos(a) * ri, c[1] + Math.sin(a) * ri, c[2] - len / 2 - 0.004], r * 0.12, 0.02, 9, { kind: VK.plain, color: [0.015, 0.015, 0.015], detail: true }); } }
// lights: red to port, green to starboard, a white tail light, and pale glowing formation strips
function jLights(vb, wing, tail, strips = []) {
  for (const s of [-1, 1]) vb.ellipsoid([s * wing[0], wing[1], wing[2]], [0.035, 0.03, 0.1], 10, 6, { kind: VK.plain, color: s < 0 ? [1, 0.06, 0.04] : [0.05, 1, 0.25], rough: 0.1, emissive: 7 });
  if (tail) vb.ellipsoid(tail, [0.03, 0.03, 0.05], 8, 6, { kind: VK.plain, color: [1, 1, 0.95], rough: 0.1, emissive: 6 });
  for (const [x, y, z, h, l] of strips) for (const s of [-1, 1]) vb.box([s * x, y, z], [0.008, h, l], { kind: VK.plain, color: [0.55, 0.6, 0.42], rough: 0.5, emissive: 0.22, detail: true });
}
const jGear = (nose, mains) => [{ x: -mains[0], y: mains[2], z: mains[1], r: mains[2] }, { x: mains[0], y: mains[2], z: mains[1], r: mains[2] }, { x: 0, y: nose[1], z: nose[0], r: nose[1], steer: 1 }];
const jMark = (vb, x, y, z, n, size, id, up, sides = [-1, 1]) => { for (const s of sides) vb.decal([s * x, y, z], [s * n[0], n[1], n[2]], up || [0, 1, 0], [size, size * (id >= 100 ? 0.7 : 1)], id, { detail: true }); };
// a marking laid on the top of a wing at a span position x and a share of the chord
function jTopMark(vb, secs, x, c, size, id = 1, sides) {
  let i = 0; while (i < secs.length - 2 && x > secs[i + 1][0]) i++;
  const k = clamp((x - secs[i][0]) / (secs[i + 1][0] - secs[i][0]), 0, 1), r = secs[i].map((v, j) => lerp(v, secs[i + 1][j], k));
  const yt = (q) => 5 * r[4] * (0.2969 * Math.sqrt(q) - 0.126 * q - 0.3516 * q * q + 0.2843 * q ** 3 - 0.1036 * q ** 4) * r[3] * 1.1;
  const h = size / 2 / r[3], slope = (yt(Math.min(1, c + h)) - yt(Math.max(0, c - h))) / size, dih = (secs[i + 1][1] - secs[i][1]) / (secs[i + 1][0] - secs[i][0]);
  jMark(vb, x, r[1] + Math.max(yt(c), (yt(c + h) + yt(c - h)) / 2) + 0.004, r[2] + r[3] * c, [-dih, 1, -slope], size, id, [0, 0, -1], sides);
}
const jDeck = (vb, z0, z1, w, y) => vb.box([0, y + 0.004, (z0 + z1) / 2], [w, 0.004, (z1 - z0) / 2 - 0.02], { kind: VK.plain, color: [0.13, 0.135, 0.145], rough: 0.8 });

// ---------------------------------------------------------------- Lance: single-engine multirole
VModels.jet = () => {
  const vb = new VB(), P = JSKIN(0);
  jBody(vb, [[-8.0, 0.02, 0.02, 0.02, 1.98], [-7.3, 0.2, 0.2, 0.19, 1.99], [-6.0, 0.4, 0.42, 0.37, 2.02], [-4.8, 0.52, 0.55, 0.45, 2.05], [-3.0, 0.62, 0.66, 0.5, 2.08, 2.1, 2.4], [-1.0, 0.78, 0.66, 0.55, 2.1, 1.9, 2.6], [1.5, 0.84, 0.62, 0.6, 2.1, 1.9, 2.6], [4.0, 0.74, 0.55, 0.6, 2.1, 2, 2.3], [5.6, 0.62, 0.52, 0.56, 2.1], [6.4, 0.54, 0.5, 0.52, 2.1]], P, { sill: { z0: -5.0, z1: -2.75, y: 2.45 }, caps: [true, false] });
  jDeck(vb, -5.0, -2.75, 0.36, 2.45);
  // belly intake and its trunk
  jIntake(vb, [[0, 1.34, -3.3, 0.56, 0.3, 3], [0, 1.36, -2.0, 0.6, 0.33, 3], [0, 1.5, 0.8, 0.64, 0.34, 3], [0, 1.72, 3.4, 0.5, 0.22, 2.6]], P, { rake: 0.35 });
  vb.box([0, 1.64, -2.9], [0.4, 0.035, 0.5], J_DARK);
  // strakes blend into cropped delta wings
  jPair(vb, [[0.42, 2.12, -4.5, 4.6, 0.018], [0.8, 2.12, -3.3, 3.4, 0.02], [1.15, 2.11, -1.9, 2.4, 0.03]], 3);
  const WG = [[0.75, 2.1, -1.95, 4.7, 0.042], [4.75, 2.04, 1.0, 1.35, 0.035]]; jPair(vb, WG, 1);
  jSurf(vb, [[0, 2.5, 2.9, 3.0, 0.055], [0, 5.1, 5.0, 1.25, 0.045]], 2);
  jBody(vb, [[1.6, 0.05, 0.05, 0.1, 2.68], [3.0, 0.17, 0.2, 0.3, 2.66], [5.6, 0.18, 0.2, 0.25, 2.62], [6.5, 0.1, 0.1, 0.1, 2.62]], P, { seg: 16 });
  jPair(vb, [[0.4, 1.66, 3.9, 1.25, 0.05], [0.72, 1.12, 4.4, 0.75, 0.04]], 3);
  jNozzle(vb, [0, 2.1, 6.4], 0.52, 0.8);
  for (const s of [-1, 1]) {
    vb.bbox([s * 4.8, 2.03, 1.3], [0.05, 0.05, 1.1], 0.02, JSKIN(3, { paint: [VK.skin, 3, 0, -1] })); jMissile(vb, [s * 4.93, 2.03, 0.9], 2.9, 0.07, { rail: 0 });
    jPylon(vb, s * 3.3, 2.02, 0.9, 0.26, 0.7); jMissile(vb, [s * 3.3, 1.64, 0.8], 3.3, 0.09, { rail: 0 });
    jPylon(vb, s * 2.1, 2.02, 0.3, 0.3, 0.9); jTank(vb, [s * 2.1, 1.42, 0.3], 4.6, 0.3);
  }
  vb.lathe([[0.012, -0.5], [0.02, 0.35]], 8, J_STEEL, [0, 1.98, -8.2]);
  jTopMark(vb, WG, 3.0, 0.45, 0.85); jMark(vb, 0.075, 3.9, 4.9, [1, 0, 0], 0.6, 100 + 24); jMark(vb, 0.085, 3.1, 4.6, [1, 0, 0], 0.5, 4); jMark(vb, 0.6, 2.06, -3.9, [1, 0.1, -0.1], 0.42, 100 + 24);
  jLights(vb, [4.86, 2.1, 0.4], [0, 2.75, 6.55], [[0.57, 2.12, -5.0, 0.03, 0.4], [0.07, 4.5, 5.2, 0.35, 0.03]]);
  jCanopy(vb, -5.25, -2.35, 0.43, 0.74, 2.42, { arches: [0.86] }); jCockpit(vb, -3.75, 2.43);
  const gear = new VB(); jLeg(gear, 0, -2.6, 1.1, 0.27, { w: 0.13, light: 1 }); for (const s of [-1, 1]) jLeg(gear, s * 1.15, 0.7, 1.35, 0.34, { w: 0.2, lean: s * 0.4 });
  const el = new VB(); jPair(el, [[0.55, 0, -0.75, 1.9, 0.045], [2.75, -0.2, 0.75, 0.75, 0.04]], 3);
  return { vb, gear: jGear([-2.6, 0.27], [1.15, 0.7, 0.34]), parts: { gear: { vb: gear, at: [0, 0, 0] }, elevator: { vb: el, at: [0, 2.0, 5.7] } } };
};

// ---------------------------------------------------------------- Wraith: the diamond-wing stealth fighter
VModels.stealth = () => {
  const vb = new VB(), P = JSKIN(4), hump = [[-1.4, 0.2, 0.05, 0.2, 2.15], [0.4, 0.5, 0.36, 0.3, 2.14, 1.9, 2], [2.8, 0.58, 0.42, 0.3, 2.1, 1.9, 2], [4.8, 0.52, 0.22, 0.25, 2.04, 1.9, 2], [5.6, 0.48, 0.1, 0.15, 2.0]];
  jBody(vb, [[-8.7, 0.02, 0.01, 0.01, 1.9, 1.5, 1.7], [-7.7, 0.32, 0.2, 0.14, 1.92, 1.5, 1.7], [-6.2, 0.66, 0.46, 0.28, 1.94, 1.55, 1.7], [-4.6, 0.86, 0.62, 0.36, 1.95, 1.6, 1.8], [-2.8, 1.05, 0.62, 0.42, 1.95, 1.55, 2.2], [-0.5, 1.6, 0.52, 0.46, 1.94, 1.5, 2.6], [2.2, 1.95, 0.42, 0.42, 1.94, 1.5, 2.6], [4.8, 1.75, 0.26, 0.28, 1.94, 1.5, 2.2], [6.2, 1.35, 0.1, 0.1, 1.93, 1.6, 1.8], [6.7, 1.15, 0.03, 0.03, 1.92, 1.6, 1.8]], P, { sill: { z0: -5.55, z1: -3.15, y: 2.36 } });
  jDeck(vb, -5.55, -3.15, 0.36, 2.36);
  for (const s of [-1, 1]) {
    jBody(vb, hump, P, { cx: s * 0.95, seg: 24 });
    // exhausts lie in troughs on the flat tail, hidden from below
    vb.box([s * 0.95, 2.03, 5.25], [0.44, 0.02, 0.85], { kind: VK.exhaust, color: [0.5, 0.5, 0.52] }); vb.box([s * 0.95, 2.13, 4.5], [0.4, 0.09, 0.02], { kind: VK.burner, py: 0.9 });
  }
  for (const s of [-1, 1]) jIntake(vb, [[s * 1.18, 1.6, -2.3, 0.42, 0.27, 6], [s * 1.2, 1.62, -1.2, 0.46, 0.3, 6], [s * 1.15, 1.7, 1.4, 0.5, 0.26, 5], [s * 1.0, 1.78, 3.4, 0.4, 0.12, 4]], P, { rake: 0.9, sweep: 0.5 });
  const WG = [[1.0, 1.95, -3.1, 7.2, 0.035], [1.9, 1.94, -1.7, 5.4, 0.04], [6.1, 1.9, 1.35, 0.95, 0.03]]; jPair(vb, WG, 5, { sub: 3 });
  jPair(vb, [[1.35, 2.02, 3.4, 3.0, 0.045], [3.35, 3.75, 5.5, 1.05, 0.035]], 6);
  jTopMark(vb, WG, 3.9, 0.45, 0.7); jMark(vb, 2.42, 2.9, 5.1, [0.65, -0.75, 0], 0.5, 100 + 13); jMark(vb, 2.3, 2.98, 5.1, [-0.65, 0.75, 0], 0.5, 100 + 13);
  jLights(vb, [6.1, 1.91, 1.7], [0, 1.95, 6.72], [[0.83, 2.05, -5.3, 0.025, 0.45]]);
  jCanopy(vb, -5.8, -2.6, 0.47, 0.72, 2.33, { tint: [0.95, 0.8, 0.5], arches: [] }); jCockpit(vb, -4.1, 2.34);
  const gear = new VB(); jLeg(gear, 0, -4.2, 1.6, 0.28, { w: 0.13, light: 1, rake: 0.2 }); for (const s of [-1, 1]) jLeg(gear, s * 1.65, 1.2, 1.55, 0.37, { w: 0.22, lean: s * 0.2 });
  return { vb, gear: jGear([-4.2, 0.28], [1.65, 1.2, 0.37]), parts: { gear: { vb: gear, at: [0, 0, 0] } } };
};

// ---------------------------------------------------------------- Argent: twin-engine air superiority, vectoring nozzles
VModels.argent = () => {
  const vb = new VB(), P = JSKIN(4);
  jBody(vb, [[-9.3, 0.02, 0.02, 0.02, 2.02, 1.7, 1.8], [-8.3, 0.33, 0.24, 0.2, 2.05, 1.7, 1.8], [-6.8, 0.6, 0.5, 0.36, 2.08, 1.75, 1.8], [-5.2, 0.78, 0.68, 0.44, 2.1, 1.8, 1.9], [-3.4, 0.92, 0.7, 0.55, 2.12, 1.8, 2.6], [-1.4, 1.5, 0.62, 0.7, 2.12, 1.7, 3.4], [1.5, 1.75, 0.56, 0.7, 2.12, 1.8, 3.6], [4.2, 1.6, 0.5, 0.55, 2.12, 2.1, 3], [6.2, 1.35, 0.42, 0.42, 2.12, 2.6, 2.8]], P, { sill: { z0: -6.1, z1: -3.6, y: 2.58 }, seg: 40, caps: [true, false] });
  jDeck(vb, -6.1, -3.6, 0.4, 2.58);
  for (const s of [-1, 1]) jIntake(vb, [[s * 1.22, 1.98, -3.7, 0.36, 0.46, 7], [s * 1.26, 1.98, -2.6, 0.42, 0.5, 7], [s * 1.25, 2.0, -0.4, 0.46, 0.5, 6], [s * 1.1, 2.05, 2.0, 0.4, 0.36, 4]], P, { rake: 0.55, sweep: 0.7 });
  const WG = [[1.4, 2.22, -2.7, 6.3, 0.045], [1.9, 2.21, -1.9, 5.4, 0.045], [6.3, 2.12, 2.1, 1.35, 0.035]]; jPair(vb, WG, 5, { sub: 3 });
  jPair(vb, [[1.35, 2.5, 3.0, 3.1, 0.05], [2.35, 4.75, 5.0, 1.45, 0.04]], 6);
  for (const s of [-1, 1]) { vb.rings([chineSect(5.6, 0.62, 0.42, 0.42, 2.12, 4, 4, 20, s * 0.7), chineSect(6.35, 0.58, 0.36, 0.36, 2.12, 6, 6, 20, s * 0.7)], P, [false, false]); }
  vb.rings([chineSect(5.6, 0.2, 0.3, 0.3, 2.12, 2, 2, 12), chineSect(6.9, 0.1, 0.05, 0.05, 2.12, 2, 2, 12)], P);
  // weapon bay doors under the belly: saw-toothed outlines
  for (const s of [-1, 1]) { const y = 1.415, o = { kind: VK.plain, color: [0.1, 0.105, 0.11], rough: 0.7, detail: true }; const pts = [[0.03, -1.6], [0.35, -1.95], [0.72, -1.6], [0.72, 1.9], [0.35, 2.25], [0.03, 1.9]]; for (let i = 0; i < pts.length - 1; i++) vb.tube([[s * pts[i][0], y, pts[i][1]], [s * pts[i + 1][0], y, pts[i + 1][1]]], 0.007, 4, o); }
  jTopMark(vb, WG, 4.0, 0.45, 0.85); jMark(vb, 1.98, 3.6, 5.0, [1, -0.44, 0], 0.62, 100 + 57); jMark(vb, 0.78, 2.2, -5.4, [1, 0.45, -0.1], 0.4, 100 + 57);
  jLights(vb, [6.33, 2.13, 2.6], [0, 2.16, 6.95], [[0.82, 2.18, -5.9, 0.028, 0.5], [2.02, 3.95, 5.2, 0.3, 0.03]]);
  jCanopy(vb, -6.4, -3.1, 0.5, 0.76, 2.54, { tint: [0.95, 0.83, 0.55], arches: [] }); jCockpit(vb, -4.6, 2.56, { w: 0.42 });
  const gear = new VB(); jLeg(gear, 0, -4.7, 1.7, 0.3, { w: 0.14, light: 1, rake: 0.25 }); for (const s of [-1, 1]) jLeg(gear, s * 1.5, 1.0, 1.55, 0.4, { w: 0.24, lean: s * 0.2 });
  const el = new VB(); jPair(el, [[1.3, 0, -1.3, 2.9, 0.045], [2.0, -0.02, -0.9, 2.9, 0.045], [3.9, -0.06, 0.9, 1.0, 0.035]], 7);
  const noz = new VB(); for (const s of [-1, 1]) jFlatNozzle(noz, [s * 0.7, 0, 0], 0.54, 0.34, 0.95);
  return { vb, gear: jGear([-4.7, 0.3], [1.5, 1.0, 0.4]), parts: { gear: { vb: gear, at: [0, 0, 0] }, elevator: { vb: el, at: [0, 2.1, 5.9] }, vector: { vb: noz, at: [0, 2.12, 6.35] } } };
};

// ---------------------------------------------------------------- Gale: canard delta
VModels.gale = () => {
  const vb = new VB(), P = JSKIN(0);
  jBody(vb, [[-7.9, 0.02, 0.02, 0.02, 1.98], [-7.1, 0.24, 0.22, 0.2, 2.0], [-5.8, 0.44, 0.44, 0.38, 2.04], [-4.4, 0.56, 0.6, 0.48, 2.08], [-2.8, 0.62, 0.66, 0.55, 2.1, 2, 2.2], [-0.8, 0.9, 0.62, 0.62, 2.1, 1.9, 2.8], [2.2, 1.02, 0.56, 0.62, 2.1, 1.9, 2.8], [4.6, 0.95, 0.48, 0.52, 2.08, 2.2, 2.4], [5.9, 0.88, 0.42, 0.44, 2.06, 2.5, 2.5]], P, { sill: { z0: -5.1, z1: -2.7, y: 2.5 }, caps: [true, true] });
  jDeck(vb, -5.1, -2.7, 0.36, 2.5);
  // half-round intakes tucked under the shoulders
  for (const s of [-1, 1]) jIntake(vb, [[s * 0.8, 1.72, -3.0, 0.36, 0.42, 2.3], [s * 0.84, 1.72, -1.8, 0.42, 0.46, 2.4], [s * 0.8, 1.78, 0.6, 0.46, 0.44, 2.4], [s * 0.6, 1.86, 3.4, 0.4, 0.3, 2.2]], P, { rake: 0.25 });
  const WG = [[0.7, 1.98, -2.3, 7.2, 0.04], [1.2, 1.97, -1.2, 6.1, 0.042], [5.3, 1.9, 3.3, 1.35, 0.035]]; jPair(vb, WG, 1, { sub: 3 });
  jSurf(vb, [[0, 2.5, 1.8, 3.7, 0.055], [0, 5.35, 4.6, 1.35, 0.045]], 2);
  jBody(vb, [[0.6, 0.06, 0.05, 0.1, 2.66], [2.4, 0.18, 0.18, 0.3, 2.62], [5.4, 0.18, 0.18, 0.3, 2.55], [6.3, 0.08, 0.08, 0.1, 2.52]], P, { seg: 16 });
  for (const s of [-1, 1]) {
    jNozzle(vb, [s * 0.46, 2.06, 5.85], 0.42, 0.7, { petals: 13 });
    vb.bbox([s * 5.36, 1.9, 3.7], [0.05, 0.05, 1.0], 0.02, JSKIN(3, { paint: [VK.skin, 3, 0, -1] })); jMissile(vb, [s * 5.48, 1.9, 3.2], 2.8, 0.07, { rail: 0 });
    jPylon(vb, s * 3.7, 1.9, 2.0, 0.25, 0.7); jMissile(vb, [s * 3.7, 1.54, 1.9], 3.3, 0.09, { rail: 0 });
    jPylon(vb, s * 2.2, 1.92, 1.0, 0.28, 0.9); jBomb(vb, [s * 2.2, 1.43, 1.0], 2.3, 0.2);
  }
  // fixed refuelling probe and a small canoe under the nose
  vb.tube([[0.3, 2.48, -5.7], [0.42, 2.72, -6.2], [0.42, 2.76, -7.1]], 0.035, 8, J_WHITE); vb.lathe([[0.05, 0], [0.02, -0.16]], 8, J_STEEL, [0.42, 2.76, -7.1]);
  jTopMark(vb, WG, 3.3, 0.5, 0.85); jMark(vb, 0.085, 4.1, 4.3, [1, 0, 0], 0.7, 100 + 71); jMark(vb, 0.1, 3.2, 3.9, [1, 0, 0], 0.55, 4); jMark(vb, 0.55, 2.06, -4.5, [1, 0.1, -0.1], 0.42, 100 + 71);
  jLights(vb, [5.42, 1.97, 2.8], [0, 2.55, 6.35], [[0.6, 2.14, -5.0, 0.03, 0.4], [0.07, 4.7, 4.8, 0.35, 0.03]]);
  jCanopy(vb, -5.35, -2.3, 0.44, 0.74, 2.47, { tint: [0.9, 0.92, 0.86], arches: [0.26] }); jCockpit(vb, -3.7, 2.48);
  const gear = new VB(); jLeg(gear, 0, -3.7, 1.6, 0.27, { w: 0.12, twin: 1, light: 1, rake: 0.2 }); for (const s of [-1, 1]) jLeg(gear, s * 1.35, 1.4, 1.5, 0.37, { w: 0.22, lean: s * 0.3 });
  const cn = new VB(); jPair(cn, [[0.6, 0, -0.55, 1.5, 0.045], [2.35, 0.14, 0.7, 0.6, 0.035]], 3);
  return { vb, gear: jGear([-3.7, 0.27], [1.35, 1.4, 0.37]), parts: { gear: { vb: gear, at: [0, 0, 0] }, canard: { vb: cn, at: [0, 2.42, -1.9] } } };
};

// ---------------------------------------------------------------- Thresher: ground attack
VModels.thresher = () => {
  const vb = new VB(), P = JSKIN(0);
  jBody(vb, [[-7.3, 0.22, 0.2, 0.24, 1.72], [-6.9, 0.44, 0.4, 0.42, 1.76], [-5.6, 0.62, 0.62, 0.62, 1.84], [-4.0, 0.68, 0.78, 0.7, 1.9, 2.3, 2.6], [-2.0, 0.7, 0.76, 0.7, 1.94, 2.3, 2.8], [1.5, 0.68, 0.7, 0.66, 2.0, 2.3, 2.8], [5.0, 0.5, 0.55, 0.45, 2.15], [7.4, 0.26, 0.3, 0.25, 2.3], [8.2, 0.08, 0.1, 0.1, 2.36]], P, { sill: { z0: -5.5, z1: -3.2, y: 2.4 } });
  jDeck(vb, -5.5, -3.2, 0.42, 2.4);
  // the gun: a seven-barrel cluster under the nose
  const G = { kind: VK.steel, color: [0.3, 0.3, 0.3] }; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; vb.cyl([-0.0 + Math.cos(a) * 0.11, 1.56 + Math.sin(a) * 0.11, -7.65], 0.035, 1.3, 10, G); vb.cyl([Math.cos(a) * 0.11, 1.56 + Math.sin(a) * 0.11, -8.302], 0.02, 0.01, 8, J_DARK); } vb.cyl([0, 1.56, -7.9], 0.17, 0.1, 18, G); vb.cyl([0, 1.56, -7.35], 0.2, 0.2, 18, G);
  // thick straight wings with drooped tips and gear pods
  const WG = [[0.6, 1.62, -1.6, 2.9, 0.14], [2.6, 1.62, -1.55, 2.85, 0.14], [7.6, 2.1, -1.0, 1.7, 0.12]]; jPair(vb, WG, 1, { res: 13 });
  for (const s of [-1, 1]) {
    jBody(vb, [[-3.3, 0.06, 0.06, 0.06, 1.42], [-2.4, 0.3, 0.26, 0.3, 1.42], [-0.4, 0.32, 0.28, 0.32, 1.45], [0.9, 0.1, 0.1, 0.1, 1.5]], P, { cx: s * 2.4, seg: 20 });
    // fan engines carried high behind the wing
    const cx = s * 1.35, cy = 3.05; const nac = [[0.9, 0.5, 0.52, 0.5, cy], [1.15, 0.6, 0.62, 0.6, cy], [2.4, 0.66, 0.68, 0.66, cy], [3.7, 0.56, 0.58, 0.56, cy], [4.3, 0.46, 0.46, 0.46, cy]];
    jBody(vb, nac, P, { cx, seg: 30, caps: [false, false] });
    vb.lathe([[0.5, 0.9], [0.44, 0.98], [0.47, 1.35]], 30, J_STEEL.kind ? { kind: VK.plain, color: [0.7, 0.71, 0.72], metal: 0.9, rough: 0.25, noCap: true } : P, [cx, cy, 0]);
    vb.lathe([[0.001, 1.34], [0.47, 1.35]], 24, J_DARK, [cx, cy, 0]); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; vb.box([cx + Math.cos(a) * 0.28, cy + Math.sin(a) * 0.28, 1.28], [0.025 + Math.abs(Math.cos(a)) * 0.16, 0.025 + Math.abs(Math.sin(a)) * 0.16, 0.012], { kind: VK.steel, color: [0.4, 0.41, 0.42], detail: true }); } vb.lathe([[0.001, 0.98], [0.09, 1.14], [0.13, 1.32]], 16, { kind: VK.plain, color: [0.12, 0.12, 0.13], rough: 0.4 }, [cx, cy, 0]);
    vb.lathe([[0.46, 4.3], [0.42, 4.75], [0.38, 4.74]], 28, { kind: VK.exhaust, noCap: true }, [cx, cy, 0]); vb.lathe([[0.38, 4.74], [0.36, 4.0]], 24, { kind: VK.burner, py: 0.3, noCap: true }, [cx, cy, 0]); vb.lathe([[0.36, 4.0], [0.2, 4.05], [0.16, 4.5], [0.001, 4.95]], 20, { kind: VK.burner, py: 0.45 }, [cx, cy, 0]);
    vb.rings([foilRing([s * 0.45, 2.45, 1.6], 2.3, 0.1, [1, 0, 0], 6), foilRing([s * 1.0, 2.75, 1.7], 2.1, 0.1, [1, 0, 0], 6)], P);
    // stores: rockets, bombs, missiles
    jPylon(vb, s * 1.5, 1.52, -0.3, 0.25, 0.7); jBomb(vb, [s * 1.5, 1.05, -0.3], 2.0, 0.19); jPylon(vb, s * 3.4, 1.62, -0.3, 0.25, 0.7); jRocketPod(vb, [s * 3.4, 1.12, -0.3]); jPylon(vb, s * 4.6, 1.73, -0.3, 0.25, 0.7); jBomb(vb, [s * 4.6, 1.27, -0.3], 1.9, 0.17); jPylon(vb, s * 5.7, 1.84, -0.3, 0.22, 0.6); jMissile(vb, [s * 5.7, 1.5, -0.3], 2.6, 0.07, { rail: 0 });
    vb.lathe([[0.02, -0.7], [0.03, 0.2]], 8, J_STEEL, [7.2 * s, 2.05, -1.2]);
  }
  // tailplane with a fin on each end
  jPair(vb, [[0.2, 2.34, 6.3, 1.7, 0.1], [2.7, 2.34, 6.5, 1.5, 0.1]], 1); jPair(vb, [[2.72, 1.75, 6.5, 1.5, 0.09], [2.72, 2.34, 6.2, 1.9, 0.09], [2.72, 4.0, 6.9, 1.1, 0.08]], 2);
  jTopMark(vb, WG, 5.2, 0.42, 0.9); jMark(vb, 2.82, 3.1, 7.3, [1, 0, 0], 0.7, 100 + 38); jMark(vb, 0.7, 1.95, -4.6, [1, 0, 0], 0.5, 100 + 38); jMark(vb, 0.62, 2.05, 2.8, [1, 0, 0], 0.7, 1);
  jLights(vb, [7.68, 2.12, -0.5], [0, 2.42, 8.2], [[0.68, 2.25, -4.6, 0.03, 0.4]]);
  jCanopy(vb, -5.75, -2.8, 0.5, 0.8, 2.36, { tint: [0.88, 0.93, 0.92], arches: [0.3], lean: 0.66 }); jCockpit(vb, -4.1, 2.39, { w: 0.45 });
  const gear = new VB(); jLeg(gear, 0, -5.2, 1.4, 0.34, { w: 0.18, light: 1 }); for (const s of [-1, 1]) jLeg(gear, s * 2.4, -0.7, 1.3, 0.46, { w: 0.28, door: 0.3 * s });
  return { vb, gear: jGear([-5.2, 0.34], [2.4, -0.7, 0.46]), parts: { gear: { vb: gear, at: [0, 0, 0] } } };
};

// ---------------------------------------------------------------- Umbra: flying-wing stealth bomber
VModels.umbra = () => {
  const vb = new VB(), P = JSKIN(4);
  jBody(vb, [[-6.6, 0.05, 0.03, 0.05, 2.1, 1.6, 1.9], [-5.8, 0.75, 0.42, 0.3, 2.14, 1.7, 1.9], [-4.4, 1.35, 0.95, 0.52, 2.18, 1.9, 2.2], [-2.6, 1.8, 1.22, 0.7, 2.2, 1.9, 2.6], [0.0, 2.1, 1.1, 0.78, 2.2, 1.8, 3], [2.6, 1.9, 0.7, 0.6, 2.2, 1.7, 2.6], [4.6, 1.3, 0.22, 0.25, 2.2, 1.6, 2], [5.6, 0.5, 0.04, 0.05, 2.2, 1.6, 1.8]], P, { sill: { z0: -5.55, z1: -3.45, y: 2.62 } });
  jDeck(vb, -5.55, -3.45, 0.5, 2.62); jCanopy(vb, -5.75, -3.3, 0.74, 0.72, 2.6, { arches: [0.42], lean: 0.8 });
  // one wing from nose to tip, with the trailing edge cut in a zigzag
  const LE = (x) => -6.1 + x * 0.72, TE = (x) => { const k = [[0, 5.6], [2.6, 3.4], [5.2, 5.4], [13.2, 5.6]]; for (let i = 0; i < 3; i++) if (x <= k[i + 1][0]) return lerp(k[i][1], k[i + 1][1], (x - k[i][0]) / (k[i + 1][0] - k[i][0])); return 5.6; };
  const secs = []; for (const x of [0.6, 1.6, 2.6, 3.9, 5.2, 8.0, 10.6, 13.0]) { const l = LE(x), t = x > 5.2 ? lerp(5.4, 5.9, (x - 5.2) / 7.8) : TE(x); secs.push([x, 2.2 - x * 0.012, l, Math.max(0.9, t - l), x < 3 ? 0.11 : x < 6 ? 0.1 : 0.09]); }
  jPair(vb, secs, 5, { sub: 2, res: 13 });
  for (const s of [-1, 1]) {
    jBody(vb, [[-3.2, 0.55, 0.05, 0.2, 2.5, 2.4, 2], [-2.2, 0.85, 0.42, 0.3, 2.52, 2.4, 2], [0.4, 0.95, 0.5, 0.4, 2.5, 2.2, 2], [2.4, 0.8, 0.25, 0.3, 2.44, 2.2, 2], [3.4, 0.7, 0.04, 0.1, 2.4]], P, { cx: s * 2.7, seg: 26 });
    // saw-tooth intake mouths and flat exhaust slots on the top
    for (const k of [-0.42, 0.42]) vb.rings([[[s * 2.7 + k - 0.38, 2.56, -2.75], [s * 2.7 + k, 2.56, -3.1], [s * 2.7 + k + 0.38, 2.56, -2.75], [s * 2.7 + k + 0.36, 2.86, -2.45], [s * 2.7 + k - 0.36, 2.86, -2.45]], [[s * 2.7 + k - 0.3, 2.58, -1.9], [s * 2.7 + k, 2.58, -1.95], [s * 2.7 + k + 0.3, 2.58, -1.9], [s * 2.7 + k + 0.28, 2.8, -1.9], [s * 2.7 + k - 0.28, 2.8, -1.9]]], J_DARK);
    vb.box([s * 2.7, 2.5, 3.0], [0.66, 0.02, 0.7], { kind: VK.exhaust, color: [0.4, 0.4, 0.42] }); vb.box([s * 2.7, 2.58, 2.42], [0.6, 0.07, 0.02], { kind: VK.burner, py: 0.7 });
  }
  jCockpit(vb, -4.13, 2.62, { w: 0.5 });
  jTopMark(vb, secs, 7.6, 0.42, 1.1); jLights(vb, [13.05, 2.05, 3.9], [0, 2.22, 5.62]);
  const gear = new VB(); jLeg(gear, 0, -4.0, 1.7, 0.36, { w: 0.18, twin: 1, light: 1, rake: 0.2 }); for (const s of [-1, 1]) for (const z of [0.55, 1.65]) jLeg(gear, s * 3.0, z, 1.7, 0.46, { w: 0.24, twin: 1, door: z < 1 ? 0.5 * s : 0.52 * s });
  return { vb, gear: jGear([-4.0, 0.36], [3.0, 1.1, 0.46]), parts: { gear: { vb: gear, at: [0, 0, 0] } } };
};

// ---------------------------------------------------------------- Tern: two-seat naval swing-wing
VModels.tern = () => {
  const vb = new VB(), P = JSKIN(0);
  jBody(vb, [[-9.4, 0.02, 0.02, 0.02, 2.14], [-8.6, 0.26, 0.24, 0.22, 2.16], [-7.2, 0.5, 0.5, 0.42, 2.2], [-5.6, 0.62, 0.66, 0.52, 2.24], [-3.4, 0.66, 0.74, 0.56, 2.28, 2.1, 2.3], [-1.4, 0.7, 0.7, 0.5, 2.32], [1.5, 0.78, 0.45, 0.35, 2.36, 2.2, 2.2], [4.5, 0.75, 0.2, 0.2, 2.3, 2.4, 2.4], [6.6, 0.6, 0.06, 0.06, 2.26]], P, { sill: { z0: -6.7, z1: -2.9, y: 2.68 } });
  jDeck(vb, -6.7, -2.9, 0.4, 2.68);
  // the wing glove: a broad flat shoulder over the engine tunnels
  jPair(vb, [[0.5, 2.5, -4.2, 8.2, 0.03], [1.8, 2.5, -2.0, 6.2, 0.045], [2.55, 2.5, -0.5, 4.0, 0.06]], 7, { sub: 2 });
  for (const s of [-1, 1]) {
    jIntake(vb, [[s * 1.4, 1.98, -3.6, 0.42, 0.5, 6], [s * 1.42, 1.98, -2.2, 0.46, 0.54, 6], [s * 1.38, 2.0, 1.0, 0.56, 0.56, 3.4], [s * 1.35, 2.04, 4.0, 0.56, 0.56, 2.3], [s * 1.35, 2.06, 5.9, 0.5, 0.5, 2]], P, { rake: 0.5, seg: 28 });
    jNozzle(vb, [s * 1.35, 2.06, 5.85], 0.5, 0.85, { petals: 14 });
    jSurf(vb, [[s * 1.55, 2.5, 3.2, 2.9, 0.055], [s * 1.8, 4.7, 5.0, 1.25, 0.045]], 2); jSurf(vb, [[s * 1.5, 1.6, 4.0, 1.3, 0.05], [s * 1.62, 1.05, 4.4, 0.8, 0.04]], 3);
    // long missiles under the tunnel, short ones on the glove
    for (const z of [-0.9, 2.6]) jMissile(vb, [s * 0.42, 1.55, z], 3.4, 0.13, { rail: 0 }); vb.box([s * 0.42, 1.73, 0.8], [0.1, 0.06, 2.6], P);
    jPylon(vb, s * 2.15, 2.42, 0.3, 0.45, 0.8); jMissile(vb, [s * 2.3, 2.05, -0.1], 2.9, 0.07, { rail: 0 }); jMissile(vb, [s * 2.15, 1.82, 0.1], 3.3, 0.09, { rail: 0 });
  }
  vb.tube([[0, 1.95, 5.2], [0, 1.8, 7.2]], 0.045, 8, { kind: VK.plain, color: [0.75, 0.75, 0.72] }); vb.bbox([0, 1.78, 7.25], [0.12, 0.05, 0.14], 0.02, J_STEEL);
  jMark(vb, 1.78, 3.5, 4.9, [1, -0.11, 0], 0.7, 100 + 45); jMark(vb, 1.76, 2.95, 4.6, [1, -0.11, 0], 0.5, 4); jMark(vb, 0.64, 2.24, -5.6, [1, 0.1, -0.05], 0.5, 100 + 45);
  jLights(vb, [2.55, 2.56, -0.4], [0, 2.32, 6.62], [[0.67, 2.3, -6.6, 0.03, 0.4], [1.86, 4.1, 5.1, 0.3, 0.03]]);
  jCanopy(vb, -7.0, -2.4, 0.48, 0.8, 2.64, { tint: [0.9, 0.93, 0.9], arches: [0.2, 0.52], lean: 0.6 }); jCockpit(vb, -5.55, 2.66, { w: 0.42 }); jCockpit(vb, -3.95, 2.7, { w: 0.42, rear: 1 });
  const gear = new VB(); jLeg(gear, 0, -5.6, 1.8, 0.3, { w: 0.14, twin: 1, light: 1, rake: 0.2 }); for (const s of [-1, 1]) jLeg(gear, s * 2.0, 1.0, 1.7, 0.42, { w: 0.25, lean: s * 0.35 });
  // the outer wings, each on its pivot in the glove
  const wing = (s) => { const q = new VB(); jSurf(q, [[s * -0.25, 0, -0.9, 2.5, 0.09], [s * 0.6, 0, -0.75, 2.4, 0.085], [s * 5.4, -0.12, 0.75, 1.15, 0.07]], 1); jTopMark(q, [[-0.25, 0, -0.9, 2.5, 0.09], [0.6, 0, -0.75, 2.4, 0.085], [5.4, -0.12, 0.75, 1.15, 0.07]], 3.2, 0.42, 0.8, 1, [s]); return q; };
  const el = new VB(); jPair(el, [[1.8, 0, -0.9, 2.2, 0.045], [3.9, -0.08, 0.8, 0.9, 0.035]], 3);
  return { vb, gear: jGear([-5.6, 0.3], [2.0, 1.0, 0.42]), parts: { gear: { vb: gear, at: [0, 0, 0] }, elevator: { vb: el, at: [0, 2.05, 6.3] }, sweepL: { vb: wing(-1), at: [-2.35, 2.5, 1.2] }, sweepR: { vb: wing(1), at: [2.35, 2.5, 1.2] } } };
};

// ---------------------------------------------------------------- the flame
// Two nested shells that fade to nothing at the rim and the tail, with the bright knots of a supersonic jet. Added on
// top of the picture in the see-through pass, so it glows through haze and never hides anything.
const VPlume = {
  geo: null, mat: null,
  init() {
    const pos = [], nor = [], uv = [], idx = [], N = 22, K = 18;
    for (const [layer, k] of [[0, 1], [1, 0.52]]) {
      const b = pos.length / 3;
      for (let i = 0; i <= N; i++) { const t = i / N, r = k * (t < 0.16 ? lerp(0.86, 1.06, t / 0.16) : lerp(1.06, 0.16, Math.pow((t - 0.16) / 0.84, 0.85))); for (let j = 0; j <= K; j++) { const a = j / K * Math.PI * 2; pos.push(Math.cos(a) * r, Math.sin(a) * r, t * (layer ? 0.72 : 1)); nor.push(Math.cos(a), Math.sin(a), 0.12); uv.push(t, layer); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const a = b + i * (K + 1) + j; idx.push(a, a + 1, a + K + 2, a, a + K + 2, a + K + 1); }
    }
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); this.geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: Object.assign(uni('uTime', 'uNoiseTex'), { uBurn: { value: V3() } }),
      vertexShader: /* glsl */`precision highp float; out vec3 vN; out vec3 vP; out vec2 vQ;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * vec3(normal.xy, normal.z)); vQ = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`precision highp float; uniform float uTime; uniform sampler2D uNoiseTex; uniform vec3 uBurn; in vec3 vN; in vec3 vP; in vec2 vQ; layout(location=0) out vec4 o;
        void main(){
          float t = vQ.x, core = vQ.y, f = abs(dot(normalize(vN), normalize(cameraPosition - vP)));
          float n = texture(uNoiseTex, vec2(t * 0.6 - uTime * 2.3, uBurn.z + f * 0.2)).a;
          float body = pow(f, core > 0.5 ? 1.2 : 2.0) * pow(1.0 - t, 1.5) * smoothstep(0.0, 0.04, t) * (0.72 + 0.56 * n);
          float knots = pow(0.5 + 0.5 * cos(t * 34.0 - 1.0), 5.0) * (1.0 - t);
          vec3 c = core > 0.5 ? mix(vec3(0.75, 0.8, 1.0), vec3(1.0, 0.55, 0.2), smoothstep(0.1, 0.8, t)) * (0.7 + knots * 2.6) : mix(vec3(0.32, 0.4, 1.0), vec3(1.0, 0.34, 0.09), smoothstep(0.0, 0.45, t)) * 0.55;
          o = vec4(c * body * uBurn.x * (core > 0.5 ? 9.0 : 5.0), 0.0);
        }`,
    });
    this.mat.name = 'vehPlume';
  },
};
function vPlumes(v, dt) {
  const d = v.def, st = v.state, on = !v.dead, ab = on && v.ctl.boost && st.thr > 0.9 && d.afterburner;
  const want = on && (v.driver || st.thr > 0.02) ? 0.1 + (st.thr || 0) * 0.42 + (ab ? 0.48 : 0) : 0;
  st.burn = (st.burn || 0) + (want - (st.burn || 0)) * (1 - Math.exp(-dt * 4)); v.look.trackL = st.burn;
  const flame = d.afterburner ? sstep(0.5, 0.95, st.burn) : 0, show = flame > 0.02 && !v.lodFar || flame > 0.3;
  if (show && !v.plumes) {
    if (!VPlume.mat) VPlume.init();
    v.plumes = d.plumes.map(([x, y, z, rx, ry], i) => { const m = new THREE.Mesh(VPlume.geo, VPlume.mat); m.position.set(x, y, z); m.userData.r = [rx, ry || rx]; m.frustumCulled = false; m.renderOrder = 3; m.onBeforeRender = (r, s, c, g, mat) => { mat.uniforms.uBurn.value.set(v.state.flame, 0, i * 0.37 + (v.id % 7) * 0.13); mat.uniformsNeedUpdate = true; }; v.groot.add(m); return m; });
  }
  st.flame = flame;
  if (v.plumes) for (const m of v.plumes) { m.visible = show; const k = 0.92 + Math.random() * 0.12; m.scale.set(m.userData.r[0], m.userData.r[1], (d.plumeLen || 5.5) * flame * k); }
  if (flame > 0.3) { const p = v.toWorld(_v4.fromArray(d.plumes[0])); v.lightList = [{ x: p.x, y: p.y, z: p.z, color: [1, 0.55, 0.25], power: 3.4 * flame, radius: 13, type: 1, held: true, flicker: 1 }]; } else v.lightList = null;
}

// ---------------------------------------------------------------- the roster
const J_COMMON = { phys: 'plane', cl0: 0.1, cla: 3.6, stall: 0.42, cd0: 0.0135, k: 0.12, stab: [7, 3], sound: 'jet', idleHz: 34, topHz: 110, hearDist: 900, loud: 1.8, wear: 0.15, dirt: 0.03, crashDamage: 10, wreckPower: 3, closed: true, bellyFriction: 0.35, gearSusp: 0.4, cockpitLift: 0.02 };
const J_GUN = (m, o = {}) => Object.assign({ name: 'gun', label: '20 mm', kind: 'bullet', rate: 30, speed: 1000, dmg: 13, spread: 0.006, muzzles: m }, o);
const J_AAM = (m, ammo, o = {}) => Object.assign({ name: 'missile', label: 'Missiles', kind: 'missile', button: 2, rate: 1.4, speed: 40, thrust: 150, dmg: 300, power: 1.8, ammo, muzzles: m }, o);
VEH.define('jet', Object.assign({}, J_COMMON, { name: 'Lance multirole jet', blurb: 'nimble all-rounder, six missiles', model: VModels.jet, mass: 9000, health: 700, com: [0, 1.95, 0.2], inertia: [9.4e4, 1.1e5, 2.3e4], wingArea: 72, span: 9.8, thrust: 95000, afterburner: 0.6, vmax: 420, rates: [3.2, 1.1, 6.2], plumes: [[0, 2.1, 7.0, 0.42]], plumeLen: 6, engine: [0, 2.0, 4.5], paint: [[0.48, 0.516, 0.564], [0.672, 0.708, 0.744], [0.396, 0.432, 0.48]], camo: 0.7,
  seats: [{ role: 'pilot', eye: [0, 2.86, -3.72], figure: [0, 2.22, -3.62], weapons: [J_GUN([[0.62, 2.35, -4.0]]), J_AAM([[-4.93, 2.03, 0.9], [4.93, 2.03, 0.9], [-3.3, 1.64, 0.8], [3.3, 1.64, 0.8]], 6)] }], cam: { dist: 17, height: 3.6, pivotY: 2.1 } }));
VEH.define('stealth', Object.assign({}, J_COMMON, { name: 'Wraith stealth fighter', blurb: 'very fast, two heavy missiles', model: VModels.stealth, mass: 11000, health: 800, com: [0, 1.9, -0.1], inertia: [1.1e5, 1.4e5, 4e4], wingArea: 88, span: 12.2, cla: 3.4, cd0: 0.012, thrust: 125000, afterburner: 0.5, vmax: 470, arcSpeed: 176, rates: [3.0, 1.1, 5.6], idleHz: 36, topHz: 115, loud: 1.7, plumes: [[-0.95, 2.13, 4.7, 0.36, 0.09], [0.95, 2.13, 4.7, 0.36, 0.09]], plumeLen: 4.2, engine: [0, 2.0, 2.5], paint: [[0.174, 0.185, 0.207], [0.224, 0.235, 0.258], [0.129, 0.137, 0.157]], wear: 0.06,
  seats: [{ role: 'pilot', eye: [0, 2.8, -4.07], figure: [0, 2.16, -3.97], weapons: [J_GUN([[0.8, 2.1, -4.6]], { label: '25 mm', rate: 28, speed: 1050, dmg: 14, spread: 0.005 }), J_AAM([[-0.5, 1.3, -1.0], [0.5, 1.3, -1.0]], 2, { rate: 1.2, speed: 45, thrust: 170, dmg: 380, power: 2.1 })] }], cam: { dist: 17, height: 3.6, pivotY: 2 } }));
VEH.define('argent', Object.assign({}, J_COMMON, { name: 'Argent air superiority jet', blurb: 'twin engines, vectoring nozzles, turns on a coin', model: VModels.argent, mass: 14000, health: 950, com: [0, 2.0, 0.2], inertia: [1.6e5, 2.1e5, 5.5e4], wingArea: 116, span: 12.6, cd0: 0.012, thrust: 190000, afterburner: 0.6, vmax: 500, arcSpeed: 168, rates: [4.2, 1.5, 6.6], idleHz: 32, topHz: 112, loud: 2, plumes: [[-0.7, 2.12, 6.85, 0.44, 0.22], [0.7, 2.12, 6.85, 0.44, 0.22]], plumeLen: 6.5, engine: [0, 2.1, 4.0], paint: [[0.444, 0.48, 0.528], [0.564, 0.6, 0.648], [0.336, 0.372, 0.42]], camo: 0.8, wear: 0.06,
  seats: [{ role: 'pilot', eye: [0, 3.02, -4.57], figure: [0, 2.38, -4.47], weapons: [J_GUN([[0.95, 2.6, -3.2]], { rate: 34 }), J_AAM([[-0.4, 1.2, -0.6], [0.4, 1.2, -0.6], [-1.6, 1.5, -1.0], [1.6, 1.5, -1.0]], 8, { rate: 2 })] }], cam: { dist: 19, height: 4, pivotY: 2.2 } }));
VEH.define('gale', Object.assign({}, J_COMMON, { name: 'Gale canard fighter', blurb: 'very agile, short take off', model: VModels.gale, mass: 9800, health: 760, com: [0, 1.95, 0.5], inertia: [9.8e4, 1.2e5, 2.6e4], wingArea: 90, span: 10.9, thrust: 120000, afterburner: 0.55, vmax: 430, arcSpeed: 152, rates: [4.0, 1.3, 7.0], idleHz: 38, topHz: 122, plumes: [[-0.46, 2.06, 6.4, 0.34], [0.46, 2.06, 6.4, 0.34]], plumeLen: 5, engine: [0, 2.0, 4.0], paint: [[0.408, 0.456, 0.516], [0.624, 0.672, 0.72], [0.288, 0.324, 0.384]], camo: 1,
  seats: [{ role: 'pilot', eye: [0, 2.92, -3.67], figure: [0, 2.28, -3.57], weapons: [J_GUN([[0.72, 2.3, -3.2]], { label: '30 mm', rate: 22, dmg: 18 }), J_AAM([[-5.48, 1.9, 3.2], [5.48, 1.9, 3.2], [-3.7, 1.54, 1.9], [3.7, 1.54, 1.9]], 6)] }], cam: { dist: 17, height: 3.6, pivotY: 2.1 } }));
VEH.define('thresher', Object.assign({}, J_COMMON, { name: 'Thresher ground attack jet', blurb: 'slow and tough, a huge nose cannon and rockets', model: VModels.thresher, mass: 14000, health: 2000, armor: 0.55, com: [0, 1.9, -0.9], inertia: [1.7e5, 2.4e5, 1.3e5], wingArea: 130, span: 15.4, cl0: 0.3, cla: 4.8, stall: 0.3, cd0: 0.026, k: 0.05, thrust: 98000, vmax: 200, rates: [2.2, 0.8, 3.2], idleHz: 42, topHz: 98, loud: 1.4, plumes: [[-1.35, 3.05, 4.6, 0.3], [1.35, 3.05, 4.6, 0.3]], engine: [0, 3.0, 2.4], paint: [[0.396, 0.42, 0.396], [0.54, 0.564, 0.552], [0.264, 0.3, 0.264]], camo: 1, wear: 0.35, crashDamage: 6,
  seats: [{ role: 'pilot', eye: [0, 2.88, -4.07], figure: [0, 2.24, -3.97], weapons: [{ name: 'avenger', label: '30 mm rotary cannon', kind: 'shell', rate: 16, speed: 900, dmg: 70, power: 0.45, spread: 0.007, muzzles: [[0, 1.56, -8.4]], caliber: 1.8 }, { name: 'rockets', label: 'Rockets', kind: 'rocket', button: 2, rate: 6, speed: 120, thrust: 120, dmg: 130, power: 1.3, ammo: 38, spread: 0.012, muzzles: [[-3.4, 1.12, -1.2], [3.4, 1.12, -1.2]] }] }], cam: { dist: 19, height: 4.2, pivotY: 2.3 } }));
VEH.define('umbra', Object.assign({}, J_COMMON, { name: 'Umbra stealth bomber', blurb: 'a flying wing with twenty four bombs', model: VModels.umbra, mass: 34000, health: 2200, armor: 0.75, com: [0, 2.1, 0.3], inertia: [6e5, 1.6e6, 1.4e6], wingArea: 330, span: 26, cl0: 0.25, cla: 4.6, stall: 0.3, cd0: 0.011, k: 0.05, thrust: 260000, vmax: 250, rates: [1.4, 0.5, 1.7], stab: [6, 3], idleHz: 26, topHz: 78, loud: 1.7, plumes: [[-2.7, 2.58, 2.5, 0.5, 0.07], [2.7, 2.58, 2.5, 0.5, 0.07]], engine: [0, 2.5, 1.5], paint: [[0.168, 0.177, 0.193], [0.19, 0.202, 0.218], [0.123, 0.131, 0.146]], wear: 0.05, crashDamage: 6, wreckPower: 5, gearSusp: 0.5, cockpitLift: 0.1,
  seats: [{ role: 'pilot', eye: [0, 3.0, -4.1], camDist: 32, weapons: [{ name: 'bombs', label: 'Bombs', kind: 'bomb', button: 2, rate: 5, speed: 0, dmg: 450, power: 3.8, ammo: 24, dropDir: true, muzzles: [[-0.7, 1.2, -1.0], [0.7, 1.2, -1.0], [-0.7, 1.2, 0.6], [0.7, 1.2, 0.6]] }] }, { role: 'second pilot', eye: [0.4, 3.2, -4.1], camDist: 32 }], cam: { dist: 32, height: 6, pivotY: 2.4 } }));
VEH.define('tern', Object.assign({}, J_COMMON, { name: 'Tern swing-wing naval jet', blurb: 'two seats, wings sweep back at speed, loves a carrier', model: VModels.tern, mass: 16000, health: 1050, com: [0, 2.1, 0.4], inertia: [2e5, 2.7e5, 9e4], wingArea: 140, span: 14.6, cl0: 0.15, thrust: 185000, afterburner: 0.65, vmax: 480, arcSpeed: 172, rates: [2.9, 1.1, 5.0], idleHz: 30, topHz: 104, loud: 2.1, plumes: [[-1.35, 2.06, 6.5, 0.41], [1.35, 2.06, 6.5, 0.41]], plumeLen: 6.5, engine: [0, 2.1, 4.0], paint: [[0.6, 0.636, 0.672], [0.888, 0.9, 0.9], [0.504, 0.54, 0.576]], camo: 0.3, wear: 0.25, gearTough: 9, gearSusp: 0.45,
  seats: [{ role: 'pilot', eye: [0, 3.12, -5.52], figure: [0, 2.48, -5.42], weapons: [J_GUN([[-0.6, 2.0, -7.0]], { rate: 34 }), J_AAM([[-0.42, 1.55, -0.9], [0.42, 1.55, -0.9], [-2.3, 2.05, -0.1], [2.3, 2.05, -0.1], [-0.42, 1.55, 2.6], [0.42, 1.55, 2.6]], 8, { dmg: 340, thrust: 165 })] }, { role: 'radar officer', eye: [0, 3.18, -3.92], figure: [0, 2.54, -3.82] }], cam: { dist: 20, height: 4, pivotY: 2.3 } }));
