// ================================================================ vehicles: aircraft and spacecraft models, and the roster
// All names, numbers and insignia are invented. Silhouettes are era-inspired only.

// an airfoil ring at leading edge le, chord along +Z, thickness along `th`
function foilRing(le, chord, t, th = [0, 1, 0], n = 8) {
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const xc = (1 - Math.cos((i / n) * Math.PI)) / 2;
    const yt = 5 * t * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc ** 3 - 0.1036 * xc ** 4) * chord;
    const p = [le[0], le[1], le[2] + xc * chord];
    top.push([p[0] + th[0] * yt * 1.1, p[1] + th[1] * yt * 1.1, p[2] + th[2] * yt * 1.1]);
    bot.push([p[0] - th[0] * yt * 0.9, p[1] - th[1] * yt * 0.9, p[2] - th[2] * yt * 0.9]);
  }
  return top.concat(bot.reverse().slice(1, -1));
}
// a lifting surface from root to tip. o: root LE [x,y,z], dir (span direction), span, rc, tc, sweep (z per metre of span), t, th, n, ellip
function surf(vb, o, P) {
  const rings = [], n = o.n || 5, dir = v3norm(o.dir);
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    let chord = lerp(o.rc, o.tc, k);
    if (o.ellip) chord = Math.max(o.tc, o.rc * Math.sqrt(Math.max(0, 1 - k * k)));
    const s = o.span * k;
    const le = [o.root[0] + dir[0] * s, o.root[1] + dir[1] * s, o.root[2] + dir[2] * s + (o.sweep || 0) * s + (o.ellip ? (o.rc - chord) * 0.3 : 0)];
    rings.push(foilRing(le, chord, o.t || 0.12, o.th || [0, 1, 0], o.res || 7));
  }
  vb.rings(rings, P || { kind: VK.paint, py: 0.9 });
  return rings;
}
const fus = (vb, st, P, seg = 16) => vb.rings(st.map((s) => sect(s[0], s[1], s[2], s[3], s[4], seg, s[5] || 2.2)), P);
// a fuselage cut flat at the canopy sill: the open top is a deck the glazing sits on, so the crew inside look out
const fusSill = (vb, st, P, seg, sill) => vb.rings(st.map((s) => sect(s[0], s[1], s[2], s[3], s[4], seg, s[5] || 2.2).map(([x, y, z]) => [x, Math.min(y, sill), z])), P);
function propModel(vb, blades, r, chord, opts = {}) {
  const P = { kind: VK.paint, py: -1, color: opts.color || [0.12, 0.12, 0.11] };
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    const ax = [Math.cos(a), Math.sin(a), 0], tw = [-Math.sin(a), Math.cos(a), 0];
    const rings = [];
    for (let k = 0; k <= 4; k++) {
      const rr = lerp(0.12, r, k / 4), c = chord * (k === 4 ? 0.55 : 1 - Math.abs(k / 4 - 0.35) * 0.5), twist = lerp(0.9, 0.25, k / 4);
      const ctr = [ax[0] * rr, ax[1] * rr, 0];
      const cdir = [tw[0] * Math.cos(twist), tw[1] * Math.cos(twist), Math.sin(twist)], th = [tw[0] * -Math.sin(twist), tw[1] * -Math.sin(twist), Math.cos(twist)];
      const ring = [];
      for (let j = 0; j < 6; j++) { const q = (j / 6) * Math.PI * 2; const u = Math.cos(q) * c * 0.5, w = Math.sin(q) * c * 0.06; ring.push([ctr[0] + cdir[0] * u + th[0] * w, ctr[1] + cdir[1] * u + th[1] * w, ctr[2] + cdir[2] * u + th[2] * w]); }
      rings.push(ring);
    }
    vb.rings(rings, P);
    vb.box([ax[0] * (r - 0.07), ax[1] * (r - 0.07), 0], [Math.abs(ax[0]) * 0.07 + Math.abs(tw[0]) * chord * 0.3, Math.abs(ax[1]) * 0.07 + Math.abs(tw[1]) * chord * 0.3, 0.012], { color: [0.85, 0.66, 0.1], rough: 0.5, detail: true });
  }
  if (opts.spinner) vb.lathe([[opts.spinner, 0.25], [opts.spinner * 0.95, 0.0], [opts.spinner * 0.6, -0.35], [0.001, -0.55]], 14, { kind: VK.paint, py: -1, color: opts.spinColor || [0.9, 0.88, 0.82] });
}
// a rotor head with long blades in the XZ plane
function rotorModel(vb, blades, r, chord) {
  const P = { kind: VK.paint, py: -1, color: [0.13, 0.13, 0.12] };
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2, ax = [Math.cos(a), 0, Math.sin(a)], tw = [-Math.sin(a), 0, Math.cos(a)];
    const rings = [];
    for (let k = 0; k <= 3; k++) { const rr = lerp(0.4, r, k / 3); const ctr = [ax[0] * rr, -0.02 * k * k * 0.3, ax[2] * rr]; const ring = []; for (let j = 0; j < 6; j++) { const q = (j / 6) * Math.PI * 2; const u = Math.cos(q) * chord * 0.5, w = Math.sin(q) * chord * 0.07; ring.push([ctr[0] + tw[0] * u, ctr[1] + w, ctr[2] + tw[2] * u]); } rings.push(ring); }
    vb.rings(rings, P);
    vb.box([ax[0] * (r - 0.2), 0, ax[2] * (r - 0.2)], [Math.abs(ax[0]) * 0.2 + Math.abs(tw[0]) * chord * 0.5, 0.012, Math.abs(ax[2]) * 0.2 + Math.abs(tw[2]) * chord * 0.5], { color: [0.85, 0.66, 0.1], rough: 0.5, detail: true });
    vb.box([ax[0] * 0.35, 0, ax[2] * 0.35], [Math.abs(ax[0]) * 0.3 + 0.06, 0.05, Math.abs(ax[2]) * 0.3 + 0.06], { kind: VK.steel, color: [0.35, 0.35, 0.33] });
  }
  vb.lathe([[0.3, -0.12], [0.3, 0.1], [0.18, 0.2], [0.001, 0.22]], 12, { kind: VK.steel, color: [0.3, 0.3, 0.28] }, [0, 0, 0], [-Math.PI / 2, 0, 0]);
}
// cockpit tub, seat, stick and an instrument panel with live dials, facing +Z toward the pilot
function cockpitModel(vb, o) {
  const [x, y, z] = o.at, w = o.w || 0.42;
  vb.box([x, y - 0.05, z], [w, 0.03, 0.55], { kind: VK.interior });                                     // floor
  vb.bbox([x, y + 0.12, z + 0.25], [0.2, 0.05, 0.2], 0.04, { layer: LAYER.leather, color: [0.35, 0.28, 0.2], kind: VK.plain });
  vb.bbox([x, y + 0.42, z + 0.45], [0.2, 0.3, 0.05], 0.04, { layer: LAYER.leather, color: [0.35, 0.28, 0.2], kind: VK.plain });
  vb.tube([[x, y, z - 0.1], [x, y + 0.32, z - 0.18]], 0.016, 6, { color: [0.08, 0.08, 0.08] });             // stick
  vb.ellipsoid([x, y + 0.34, z - 0.19], [0.03, 0.045, 0.03], 8, 5, { color: [0.12, 0.1, 0.08], rough: 0.7 });
  const py = o.panelY || y + 0.42, pz = o.panelZ || z - 0.55;
  vb.bbox([x, py, pz], [w * 0.95, 0.15, 0.04], 0.02, { kind: VK.interior });
  vb.box([x, py + 0.17, pz + 0.05], [w * 0.95, 0.025, 0.09], { kind: VK.interior });                    // glare shield
  const g = o.gauges || [['speed', o.vmax || 600], ['alt', 1000], ['rpm', 1], ['climb', 20], ['fuel', 1], ['hp', 1]];
  g.forEach(([kind, max], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const c = [x + (col - 1) * 0.15 * (w / 0.42), py + 0.05 - row * 0.12, pz + 0.042];
    vb.gauge(c, [0, 0, 1], [0, 1, 0], row ? 0.04 : 0.05, kind === 'speed' ? 3 : 0, kind, max);
  });
  if (o.horizon) vb.gauge([x, py + 0.05, pz + 0.043], [0, 0, 1], [0, 1, 0], 0.045, 2);
  if (o.sight) { vb.box([x, py + 0.25, pz + 0.04], [0.035, 0.05, 0.035], { kind: VK.steel, color: [0.15, 0.15, 0.14] }); vb.glassQuad([[x - 0.05, py + 0.29, pz + 0.04], [x + 0.05, py + 0.29, pz + 0.04], [x + 0.05, py + 0.39, pz + 0.06], [x - 0.05, py + 0.39, pz + 0.06]], [0.85, 0.95, 0.85], 0.1); }
}
// a three-wheel landing gear part: legs and wheels hang from y top down to the ground at y 0
function gearLeg(vb, x, z, top, r, w = 0.14) {
  vb.tube([[x, top, z], [x, r + 0.05, z]], 0.06, 8, { kind: VK.steel, color: [0.55, 0.55, 0.53] });
  vb.box([x + (x > 0 ? 0.25 : x < 0 ? -0.25 : 0), (top + r) * 0.55, z], [0.012, (top - r) * 0.4, 0.22], { kind: VK.paint, py: -1, detail: true });  // gear door
  vb.lathe([[r * 0.75, -w * 0.5], [r, -w * 0.4], [r, w * 0.4], [r * 0.75, w * 0.5]], 16, { kind: VK.tyre, py: 1 }, [x, r, z], [0, Math.PI / 2, 0]);
  vb.lathe([[0.001, -w * 0.52], [r * 0.6, -w * 0.5], [r * 0.6, w * 0.5], [0.001, w * 0.52]], 12, { kind: VK.paint, py: -1, color: [0.75, 0.75, 0.72] }, [x, r, z], [0, Math.PI / 2, 0]);
}
// a jet nozzle or intake ring
function nozzle(vb, c, r, len, rot) { vb.lathe([[r, 0], [r * 0.92, len], [r * 0.82, len * 1.02], [r * 0.8, len * 0.3], [0.001, len * 0.25]], 16, { kind: VK.exhaust }, c, rot); }

// ---------------------------------------------------------------- 1940s single-engine fighter
VModels.fighter = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.9 };
  fus(vb, [[-4.15, 0.42, 0.42, 0.42, 1.55], [-3.6, 0.5, 0.52, 0.55, 1.55], [-2.2, 0.55, 0.57, 0.63, 1.55], [-1.0, 0.56, 0.56, 0.65, 1.55], [-0.62, 0.55, 0.46, 0.65, 1.55], [0.9, 0.5, 0.44, 0.6, 1.57], [1.5, 0.43, 0.56, 0.53, 1.6], [2.7, 0.31, 0.44, 0.42, 1.65], [3.9, 0.17, 0.3, 0.27, 1.72], [4.55, 0.05, 0.12, 0.1, 1.78]], P, 18);
  // wings, low and elliptical, with a little dihedral
  for (const s of [-1, 1]) {
    surf(vb, { root: [s * 0.35, 1.05, -1.95], dir: [s * Math.cos(0.1), Math.sin(0.1), 0], span: 5.3, rc: 2.5, tc: 0.55, ellip: true, t: 0.13, n: 7 }, P);
    surf(vb, { root: [s * 0.15, 1.62, 3.45], dir: [s, 0.02, 0], span: 2.0, rc: 1.1, tc: 0.45, ellip: true, t: 0.1, n: 4 }, P);
    vb.decal([s * 3.4, 1.05 + Math.sin(0.1) * 3.1 + 0.11, -1.1], [0, 1, 0], [0, 0, -1], [1.1, 1.1], 1);
    vb.decal([s * 0.5, 1.6, 1.8], [s, 0.1, 0], [0, 1, 0], [0.75, 0.75], 1);
    vb.tube([[s * 2.25, 1.15, -2.05], [s * 2.25, 1.15, -2.3]], 0.025, 6, { kind: VK.steel, color: [0.12, 0.12, 0.12], detail: true });   // gun barrels
    vb.tube([[s * 2.6, 1.17, -2.0], [s * 2.6, 1.17, -2.22]], 0.025, 6, { kind: VK.steel, color: [0.12, 0.12, 0.12], detail: true });
    for (let i = 0; i < 6; i++) vb.box([s * 0.56, 1.72 - (i % 2) * 0.12, -3.2 + Math.floor(i / 2) * 0.22], [0.03, 0.03, 0.07], { kind: VK.exhaust, detail: true });   // exhaust stubs
    vb.lathe([[0.05, 0], [0.06, 0.02], [0.001, 0.04]], 8, { kind: VK.lamp, color: s > 0 ? [0.1, 1, 0.2] : [1, 0.1, 0.05], emissive: 4 }, [s * 5.6, 1.12 + Math.sin(0.1) * 5.3, -0.75], [0, s * Math.PI / 2, 0]);
  }
  surf(vb, { root: [0, 1.95, 3.35], dir: [0, 1, 0], span: 1.45, rc: 1.35, tc: 0.55, ellip: true, t: 0.1, th: [1, 0, 0], n: 4 }, P);
  vb.decal([0.07, 2.4, 3.95], [1, 0, 0], [0, 1, 0], [0.5, 0.55], 4); vb.decal([-0.07, 2.4, 3.95], [-1, 0, 0], [0, 1, 0], [0.5, 0.55], 4);
  vb.decal([0.58, 1.4, 0.95], [1, -0.1, 0], [0, 1, 0], [0.5, 0.36], 100 + 14); vb.decal([-0.58, 1.4, 0.95], [-1, -0.1, 0], [0, 1, 0], [0.5, 0.36], 100 + 14);
  vb.decal([0.53, 1.95, -0.2], [1, 0.4, 0], [0, 0, -1], [0.7, 0.1], 6);
  // belly radiator scoop and carburettor intake
  vb.bbox([0, 0.82, 0.2], [0.32, 0.16, 0.85], 0.06, P);
  vb.box([0, 0.82, -0.66], [0.27, 0.11, 0.02], { color: [0.03, 0.03, 0.03], detail: true });
  vb.bbox([0, 1.0, -3.0], [0.14, 0.08, 0.5], 0.04, P);
  // canopy: windscreen frame, sliding hood, armour headrest
  vb.box([0, 2.03, -0.62], [0.42, 0.02, 0.03], P);
  for (const s of [-1, 1]) vb.tube([[s * 0.4, 2.02, -0.62], [s * 0.3, 2.42, -0.32]], 0.022, 6, P);
  vb.tube([[-0.3, 2.42, -0.32], [0.3, 2.42, -0.32]], 0.022, 6, P);
  const hood = [];
  for (let i = 0; i <= 5; i++) { const z = lerp(-0.62, 1.0, i / 5); const h = i === 0 ? 0.38 : 0.47 - Math.pow(Math.max(0, (z - 0.2) / 0.8), 2) * 0.3; const w = i === 0 ? 0.4 : 0.42 - Math.max(0, z - 0.4) * 0.15; const ring = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; ring.push([Math.cos(a) * w, 2.0 + Math.sin(a) * h, z]); } hood.push(ring); }
  vb.glassRings(hood, [0.86, 0.92, 0.95], 0.12, [false, false], true);
  vb.tube(hood.map((r) => r[5]).slice(1), 0.014, 5, P);
  vb.box([0, 2.25, 0.62], [0.17, 0.17, 0.03], { kind: VK.interior });
  cockpitModel(vb, { at: [0, 1.62, 0.15], w: 0.4, panelY: 2.0, panelZ: -0.5, vmax: 700, sight: true, horizon: true });
  // gear: two main legs with wheels and a tail wheel
  const gear = new VB();
  for (const s of [-1, 1]) gearLeg(gear, s * 1.45, -1.15, 1.05, 0.34, 0.16);
  gear.tube([[0, 1.25, 3.95], [0, 0.18, 4.05]], 0.03, 6, { kind: VK.steel, color: [0.5, 0.5, 0.48] });
  gear.lathe([[0.1, -0.04], [0.15, -0.035], [0.15, 0.035], [0.1, 0.04]], 12, { kind: VK.tyre, py: 1 }, [0, 0.15, 4.05], [0, Math.PI / 2, 0]);
  const prop = new VB(); propModel(prop, 3, 1.55, 0.26, { spinner: 0.3, spinColor: [0.9, 0.88, 0.82] });
  const elev = new VB(); for (const s of [-1, 1]) elev.box([s * 1.1, 0, 0.18], [0.95, 0.03, 0.18], P);
  const rud = new VB(); rud.box([0, 0.65, 0.2], [0.04, 0.65, 0.2], P);
  return {
    vb, gear: [{ x: -1.45, y: 0.34, z: -1.15, r: 0.34 }, { x: 1.45, y: 0.34, z: -1.15, r: 0.34 }, { x: 0, y: 0.15, z: 4.05, r: 0.15, steer: 1 }],
    parts: { prop0: { vb: prop, at: [0, 1.55, -4.35] }, gear: { vb: gear, at: [0, 0, 0] }, elevator: { vb: elev, at: [0, 1.63, 4.2] }, rudder: { vb: rud, at: [0, 1.85, 4.3] } },
  };
};

// ---------------------------------------------------------------- heavy four-engine bomber
VModels.bomber = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.1 };
  const cy = 2.6;
  fus(vb, [[-10.6, 0.6, 0.7, 0.7, cy], [-9.6, 1.05, 1.05, 1.1, cy], [-8.0, 1.25, 1.3, 1.25, cy], [-4.0, 1.35, 1.4, 1.35, cy], [2.0, 1.3, 1.35, 1.3, cy], [6.0, 0.9, 1.0, 0.9, cy + 0.2], [9.5, 0.5, 0.55, 0.45, cy + 0.5], [10.8, 0.35, 0.4, 0.35, cy + 0.6]], P, 20);
  // glazed nose and flight deck windows
  const nose = []; for (let i = 0; i <= 4; i++) { const z = lerp(-11.6, -10.3, i / 4); const r = Math.sqrt(i / 4) * 0.68 + 0.02; const ring = []; for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; ring.push([Math.cos(a) * r, cy + Math.sin(a) * r, z]); } nose.push(ring); }
  vb.glassRings(nose, [0.85, 0.9, 0.92], 0.18, [true, false], false);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; vb.tube([[Math.cos(a) * 0.2, cy + Math.sin(a) * 0.2, -11.55], [Math.cos(a) * 0.68, cy + Math.sin(a) * 0.68, -10.4]], 0.015, 4, P); }
  vb.tube([[0, cy + 0.4, -10.4], [0.08, cy + 0.4, -11.9]], 0.025, 5, { kind: VK.steel, color: [0.15, 0.15, 0.15] });
  const deck = []; for (let i = 0; i <= 3; i++) { const z = lerp(-8.4, -6.6, i / 3); const ring = []; for (let k = 0; k <= 8; k++) { const a = 0.35 + (k / 8) * (Math.PI - 0.7); ring.push([Math.cos(a) * 1.15, cy + 1.0 + Math.sin(a) * (0.75 - Math.abs(i - 1.5) * 0.08), z]); } deck.push(ring); } // a raised flight deck greenhouse the pilot sits up into
  vb.glassRings(deck, [0.8, 0.88, 0.9], 0.2, [false, false], true);
  for (const z of [-8.4, -7.8, -7.2, -6.6]) vb.tube(deck[0].map((p) => [p[0], p[1], z]), 0.025, 4, P);
  for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) vb.box([s * 1.32, cy + 0.35, -5 + i * 1.1], [0.02, 0.12, 0.3], { kind: VK.darkglass, detail: true }); vb.decal([s * 1.36, cy - 0.2, 3.0], [s, 0, 0], [0, 1, 0], [1.4, 1.4], 1); vb.decal([s * 1.37, cy + 0.1, -2.5], [s, 0, 0], [0, 1, 0], [1.2, 0.85], 100 + 72); }
  // wings with four nacelles
  for (const s of [-1, 1]) {
    surf(vb, { root: [s * 1.1, cy - 0.3, -3.6], dir: [s * Math.cos(0.06), Math.sin(0.06), 0], span: 14.8, rc: 5.0, tc: 1.7, sweep: 0.12, t: 0.15, n: 6 }, P);
    vb.decal([s * 9.5, cy - 0.3 + 0.55 + Math.sin(0.06) * 8.4, -1.8], [0, 1, 0], [0, 0, -1], [2.0, 2.0], 1);
    for (const nx of [4.4, 8.6]) {
      const y = cy - 0.35 + Math.sin(0.06) * (nx - 1.1), z0 = -3.6 + 0.12 * (nx - 1.1);
      fus(vb, [[z0 - 2.2, 0.62, 0.62, 0.62, y], [z0 - 1.2, 0.68, 0.7, 0.72, y], [z0 + 1.2, 0.6, 0.62, 0.66, y - 0.05], [z0 + 3.4, 0.2, 0.25, 0.3, y - 0.05]].map((r) => r), P, 14);
      vb.lathe([[0.62, 0], [0.64, 0.4], [0.55, 0.5]], 16, { kind: VK.paint, py: -1, color: [0.75, 0.75, 0.72] }, [s * nx, y, z0 - 2.2], [0, 0, 0]);
      for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; vb.box([s * nx + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, z0 - 2.0], [0.04, 0.04, 0.12], { kind: VK.exhaust, detail: true }); }
      vb.tube([[s * nx + 0.3 * s, y - 0.55, z0 + 0.2], [s * nx + 0.5 * s, y - 0.6, z0 + 1.6]], 0.08, 6, { kind: VK.exhaust, detail: true });
    }
  }
  // tail: tall fin, wide stabilisers
  for (const s of [-1, 1]) surf(vb, { root: [s * 0.3, cy + 0.65, 7.6], dir: [s, 0.03, 0], span: 5.2, rc: 3.0, tc: 1.2, sweep: 0.25, t: 0.1, n: 4 }, P);
  surf(vb, { root: [0, cy + 0.9, 5.2], dir: [0, 1, 0], span: 4.6, rc: 5.0, tc: 2.0, sweep: 0.55, t: 0.1, th: [1, 0, 0], n: 4 }, P);
  vb.decal([0.15, cy + 3.6, 9.4], [1, 0, 0], [0, 1, 0], [1.3, 0.9], 100 + 23); vb.decal([-0.15, cy + 3.6, 9.4], [-1, 0, 0], [0, 1, 0], [1.3, 0.9], 100 + 23);
  vb.decal([0.15, cy + 2.2, 8.6], [1, 0, 0], [0, 1, 0], [0.9, 1.1], 4); vb.decal([-0.15, cy + 2.2, 8.6], [-1, 0, 0], [0, 1, 0], [0.9, 1.1], 4);
  cockpitModel(vb, { at: [-0.5, cy + 0.15, -7.2], w: 0.9, panelY: cy + 0.6, panelZ: -7.95, vmax: 500, horizon: true });
  // bomb bay doors (part) and turrets
  const bay = new VB(); for (const s of [-1, 1]) bay.box([s * 0.48, 0, 0], [0.47, 0.03, 2.2], P);
  const top = new VB(); top.lathe([[0.62, 0], [0.62, 0.15], [0.001, 0.2]], 16, P, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  top.glassRings((() => { const r = []; for (let i = 0; i <= 5; i++) { const t = i / 5; const ring = []; for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; const rr = 0.55 * Math.sqrt(1 - t * t * 0.95); ring.push([Math.cos(a) * rr, 0.2 + t * 0.55, Math.sin(a) * rr]); } r.push(ring); } return r; })(), [0.85, 0.9, 0.92], 0.2, [false, true], false);
  const topGuns = new VB(); for (const s of [-1, 1]) topGuns.cyl([s * 0.16, 0, -0.8], 0.03, 1.2, 8, { kind: VK.steel, color: [0.12, 0.12, 0.12] });
  const tail = new VB(); tail.lathe([[0.001, -0.7], [0.32, -0.35], [0.4, 0.1], [0.36, 0.4]], 14, P, [0, 0, 0]);
  const tailGuns = new VB(); for (const s of [-1, 1]) tailGuns.cyl([s * 0.14, 0, 0.7], 0.03, 1.0, 8, { kind: VK.steel, color: [0.12, 0.12, 0.12] });
  const gear = new VB();
  for (const s of [-1, 1]) for (const dx of [-0.25, 0.25]) gearLeg(gear, s * 4.4 + dx, -2.7, 2.1, 0.62, 0.32);
  gear.tube([[0, 1.6, 9.6], [0, 0.3, 9.7]], 0.05, 6, { kind: VK.steel, color: [0.5, 0.5, 0.48] });
  gear.lathe([[0.18, -0.06], [0.28, -0.06], [0.28, 0.06], [0.18, 0.06]], 12, { kind: VK.tyre, py: 1 }, [0, 0.28, 9.7], [0, Math.PI / 2, 0]);
  const parts = { gear: { vb: gear, at: [0, 0, 0] }, bay: { vb: bay, at: [0, cy - 1.32, -1.2] }, topTurret: { vb: top, at: [0, cy + 1.35, -5.6] }, topGuns: { vb: topGuns, at: [0, 0.45, 0], parent: 'topTurret' }, tailTurret: { vb: tail, at: [0, cy + 0.6, 11.0] }, tailGuns: { vb: tailGuns, at: [0, 0, 0.2], parent: 'tailTurret' } };
  let pi = 0;
  for (const s of [-1, 1]) for (const nx of [4.4, 8.6]) { const pv = new VB(); propModel(pv, 3, 1.75, 0.3, { spinner: 0.32, spinColor: [0.2, 0.2, 0.2] }); parts['prop' + pi++] = { vb: pv, at: [s * nx, cy - 0.35 + Math.sin(0.06) * (nx - 1.1), -3.6 + 0.12 * (nx - 1.1) - 2.45] }; }
  return { vb, gear: [{ x: -4.4, y: 0.62, z: -2.7, r: 0.62 }, { x: 4.4, y: 0.62, z: -2.7, r: 0.62 }, { x: 0, y: 0.28, z: 9.7, r: 0.28, steer: 1 }], parts };
};

// ---------------------------------------------------------------- early twin-engine jet
VModels.earlyjet = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.9 };
  const cy = 1.75;
  fus(vb, [[-5.3, 0.1, 0.12, 0.12, cy], [-4.9, 0.4, 0.42, 0.45, cy], [-3.5, 0.6, 0.6, 0.65, cy], [-1.5, 0.62, 0.52, 0.7, cy], [0.2, 0.6, 0.5, 0.68, cy], [1.0, 0.55, 0.6, 0.6, cy], [3.0, 0.4, 0.45, 0.45, cy + 0.05], [5.0, 0.22, 0.3, 0.25, cy + 0.15], [5.6, 0.08, 0.12, 0.08, cy + 0.2]], P, 18);
  for (const s of [-1, 1]) {
    surf(vb, { root: [s * 0.5, cy - 0.35, -1.6], dir: [s * Math.cos(0.05), Math.sin(0.05), 0], span: 5.8, rc: 2.9, tc: 1.2, sweep: 0.08, t: 0.11, n: 5 }, P);
    const nx = s * 2.3, ny = cy - 0.42 + Math.sin(0.05) * 1.8;
    fus(vb, [[-2.2, 0.36, 0.36, 0.36, ny], [-1.6, 0.46, 0.46, 0.48, ny], [0.8, 0.44, 0.44, 0.46, ny], [1.9, 0.33, 0.33, 0.33, ny]].map((r) => r), P, 14);
    vb.rings([sect(-2.2, 0.36, 0.36, 0.36, ny, 14, 2), sect(-2.1, 0.3, 0.3, 0.3, ny, 14, 2)].map((r) => r.map(([x, y, z]) => [x + nx, y, z])), { kind: VK.steel, color: [0.4, 0.4, 0.4] }, [false, true]);
    nozzle(vb, [nx, ny, 1.9], 0.3, 0.25, [0, 0, 0]);
    vb.decal([s * 4.6, cy - 0.32 + Math.sin(0.05) * 4.1 + 0.11, -0.8], [0, 1, 0], [0, 0, -1], [1.0, 1.0], 1);
    vb.decal([s * 0.62, cy, 2.2], [s, 0.05, 0], [0, 1, 0], [0.75, 0.75], 1);
    surf(vb, { root: [s * 0.12, cy + 0.35, 3.9], dir: [s, 0.12, 0], span: 2.0, rc: 1.3, tc: 0.7, sweep: 0.2, t: 0.09, n: 3 }, P);
  }
  for (const nx of [-2.3, 2.3]) { const ny = cy - 0.42 + Math.sin(0.05) * 1.8; vb.rings([sect(-2.2, 0.36, 0.36, 0.36, ny, 14, 2), sect(-2.2, 0.3, 0.3, 0.3, ny, 14, 2)].map((r) => r.map(([x, y, z]) => [x + nx, y, z])), { kind: VK.paint, py: -1 }, [false, false]); }
  surf(vb, { root: [0, cy + 0.3, 3.1], dir: [0, 1, 0], span: 1.7, rc: 2.0, tc: 0.9, sweep: 0.7, t: 0.09, th: [1, 0, 0], n: 3 }, P);
  vb.decal([0.08, cy + 1.1, 4.2], [1, 0, 0], [0, 1, 0], [0.55, 0.6], 4); vb.decal([-0.08, cy + 1.1, 4.2], [-1, 0, 0], [0, 1, 0], [0.55, 0.6], 4);
  vb.decal([0.6, cy - 0.15, -2.8], [1, 0, 0], [0, 1, 0], [0.55, 0.38], 100 + 31); vb.decal([-0.6, cy - 0.15, -2.8], [-1, 0, 0], [0, 1, 0], [0.55, 0.38], 100 + 31);
  for (let i = 0; i < 4; i++) vb.tube([[(i % 2 ? 1 : -1) * 0.18, cy + 0.15 - Math.floor(i / 2) * 0.18, -5.0], [(i % 2 ? 1 : -1) * 0.18, cy + 0.15 - Math.floor(i / 2) * 0.18, -5.25]], 0.025, 6, { kind: VK.steel, color: [0.12, 0.12, 0.12], detail: true });
  const hood = []; for (let i = 0; i <= 5; i++) { const z = lerp(-1.45, 0.9, i / 5); const h = 0.45 - Math.pow(Math.abs(z + 0.3) / 1.2, 2) * 0.3; const ring = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; ring.push([Math.cos(a) * 0.43, cy + 0.5 + Math.sin(a) * Math.max(0.08, h), z]); } hood.push(ring); }
  vb.glassRings(hood, [0.86, 0.92, 0.95], 0.12, [false, false], true);
  vb.box([0, cy + 0.52, -1.45], [0.44, 0.025, 0.03], P);
  cockpitModel(vb, { at: [0, cy + 0.05, -0.2], w: 0.42, panelY: cy + 0.42, panelZ: -0.95, vmax: 1000, sight: true, horizon: true });
  const gear = new VB();
  for (const s of [-1, 1]) gearLeg(gear, s * 1.5, 0.4, 1.35, 0.36, 0.16);
  gearLeg(gear, 0, -3.6, 1.35, 0.3, 0.14);
  const elev = new VB(); for (const s of [-1, 1]) elev.box([s * 1.1, 0, 0.15], [0.9, 0.025, 0.15], P);
  return { vb, gear: [{ x: -1.5, y: 0.36, z: 0.4, r: 0.36 }, { x: 1.5, y: 0.36, z: 0.4, r: 0.36 }, { x: 0, y: 0.3, z: -3.6, r: 0.3, steer: 1 }], parts: { gear: { vb: gear, at: [0, 0, 0] }, elevator: { vb: elev, at: [0, cy + 0.4, 5.1] } } };
};

// ---------------------------------------------------------------- modern multirole jet
VModels.jet = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.8 };
  const cy = 1.9;
  fus(vb, [[-8.2, 0.04, 0.05, 0.05, cy - 0.1], [-7.4, 0.3, 0.32, 0.3, cy - 0.05], [-5.6, 0.55, 0.55, 0.5, cy], [-3.6, 0.62, 0.5, 0.55, cy], [-2.0, 1.15, 0.5, 0.6, cy - 0.05, 2.6], [1.5, 1.3, 0.55, 0.62, cy - 0.05, 2.8], [4.5, 1.0, 0.5, 0.55, cy, 2.6], [6.2, 0.62, 0.55, 0.55, cy, 2.4], [6.6, 0.55, 0.5, 0.5, cy, 2.2]], P, 20);
  // side intakes
  for (const s of [-1, 1]) {
    vb.rings([sect(-3.0, 0.32, 0.4, 0.4, cy - 0.2, 10, 3), sect(-2.2, 0.38, 0.45, 0.45, cy - 0.2, 10, 3), sect(1.0, 0.36, 0.42, 0.42, cy - 0.2, 10, 3)].map((r) => r.map(([x, y, z]) => [x + s * 1.0, y, z])), P, [false, true]);
    vb.rings([sect(-3.0, 0.32, 0.4, 0.4, cy - 0.2, 10, 3), sect(-2.9, 0.26, 0.33, 0.33, cy - 0.2, 10, 3)].map((r) => r.map(([x, y, z]) => [x + s * 1.0, y, z])), { color: [0.05, 0.05, 0.05], rough: 0.6 }, [false, true]);
    // cropped delta wing
    surf(vb, { root: [s * 1.1, cy - 0.15, -2.6], dir: [s, -0.03, 0], span: 3.9, rc: 6.6, tc: 1.6, sweep: 1.05, t: 0.05, n: 4 }, P);
    surf(vb, { root: [s * 0.9, cy - 0.05, 4.4], dir: [s, -0.05, 0], span: 2.6, rc: 2.4, tc: 0.9, sweep: 0.75, t: 0.05, n: 3 }, P);
    // twin canted fins
    surf(vb, { root: [s * 0.75, cy + 0.4, 3.0], dir: [s * 0.35, 1, 0], span: 2.6, rc: 3.0, tc: 1.1, sweep: 0.75, t: 0.05, th: [1, -0.35 * s, 0], n: 3 }, P);
    vb.decal([s * 1.2, cy + 1.6, 4.6], [s, 0.35, 0], [0, 1, 0], [0.7, 0.7], 100 + 88);
    vb.decal([s * 3.3, cy - 0.15 + 0.07, 1.6], [0, 1, 0], [0, 0, -1], [0.9, 0.9], 1);
    // missile rails with missiles under the wings
    for (const ox of [2.4, 3.6]) { vb.box([s * ox, cy - 0.32, 1.0], [0.04, 0.08, 1.0], { kind: VK.paint, py: -1, color: [0.55, 0.56, 0.55] }); vb.lathe([[0.001, -1.5], [0.07, -1.25], [0.08, 1.2], [0.06, 1.3]], 8, { kind: VK.paint, py: -1, color: [0.85, 0.85, 0.82] }, [s * ox, cy - 0.48, 1.0]); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.785; vb.box([s * ox + Math.cos(a) * 0.12, cy - 0.48 + Math.sin(a) * 0.12, 2.0], [0.07, 0.07, 0.15].map((v, j) => j === 2 ? v : Math.abs(j === 0 ? Math.cos(a) : Math.sin(a)) * 0.08 + 0.008), { kind: VK.paint, py: -1, color: [0.85, 0.85, 0.82], detail: true }); } }
  }
  nozzle(vb, [0, cy, 6.55], 0.52, 0.55, [0, 0, 0]);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; vb.box([Math.cos(a) * 0.53, cy + Math.sin(a) * 0.53, 6.9], [0.06, 0.06, 0.3].map((v, j) => j === 2 ? v : 0.03 + Math.abs(j === 0 ? Math.sin(a) : Math.cos(a)) * 0.08), { kind: VK.exhaust, detail: true }); }
  vb.decal([0.56, cy - 0.1, -4.2], [1, 0, 0], [0, 1, 0], [0.55, 0.38], 100 + 7); vb.decal([-0.56, cy - 0.1, -4.2], [-1, 0, 0], [0, 1, 0], [0.55, 0.38], 100 + 7);
  vb.lathe([[0.001, -0.6], [0.02, 0.3]], 6, { kind: VK.steel, color: [0.3, 0.3, 0.3] }, [0, cy - 0.1, -8.6]);    // pitot probe
  const hood = []; for (let i = 0; i <= 6; i++) { const z = lerp(-5.4, -2.6, i / 6); const h = 0.55 - Math.pow(Math.abs(z + 4.2) / 1.6, 2) * 0.42; const w = 0.42 - Math.abs(z + 4.0) * 0.05; const ring = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; ring.push([Math.cos(a) * w, cy + 0.42 + Math.sin(a) * Math.max(0.05, h), z]); } hood.push(ring); }
  vb.glassRings(hood, [0.95, 0.88, 0.7], 0.1, [false, false], true);
  cockpitModel(vb, { at: [0, cy - 0.05, -3.9], w: 0.4, panelY: cy + 0.32, panelZ: -4.65, vmax: 1600, sight: true, horizon: true, gauges: [['speed', 1600], ['alt', 2000], ['thr', 1], ['climb', 60], ['fuel', 1], ['hp', 1]] });
  const gear = new VB();
  for (const s of [-1, 1]) gearLeg(gear, s * 1.35, 0.6, 1.45, 0.38, 0.2);
  gearLeg(gear, 0, -5.2, 1.5, 0.3, 0.14);
  return { vb, gear: [{ x: -1.35, y: 0.38, z: 0.6, r: 0.38 }, { x: 1.35, y: 0.38, z: 0.6, r: 0.38 }, { x: 0, y: 0.3, z: -5.2, r: 0.3, steer: 1 }], parts: { gear: { vb: gear, at: [0, 0, 0] } } };
};

// ---------------------------------------------------------------- transport helicopter
VModels.heli = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.9 };
  const cy = 1.55;
  // the nose is a low tub up to the canopy sill (the crew see out through the glazing above it); the cabin and
  // tail boom start at the bulkhead behind the seats
  fusSill(vb, [[-3.45, 0.25, 0.3, 0.3, cy - 0.1], [-3.0, 0.8, 0.7, 0.6, cy], [-2.4, 0.98, 0.85, 0.7, cy + 0.05, 2.8], [-1.75, 1.08, 0.95, 0.75, cy + 0.1, 3]], P, 18, cy + 0.05);
  fus(vb, [[-1.8, 1.08, 0.95, 0.75, cy + 0.1, 3], [1.5, 1.1, 1.0, 0.75, cy + 0.1, 3.2], [2.6, 0.9, 0.85, 0.6, cy + 0.15, 3], [3.4, 0.35, 0.35, 0.3, cy + 0.45], [8.0, 0.18, 0.22, 0.2, cy + 0.65], [8.6, 0.12, 0.18, 0.15, cy + 0.7]], P, 18);
  // canopy frame: a sill rail and thin bows at the edges of the glazing
  for (const s of [-1, 1]) vb.tube([[s * 0.62, cy + 0.05, -3.25], [s * 0.86, cy + 0.07, -2.6], [s * 1.02, cy + 0.07, -1.9]], 0.03, 6, { kind: VK.paint, py: -1, color: [0.12, 0.13, 0.11] });
  for (const z of [-2.6]) { const k = Math.sqrt((z + 3.25) / 1.35), ring = []; for (let s2 = 0; s2 <= 10; s2++) { const a2 = -0.3 + (s2 / 10) * (Math.PI + 0.6); ring.push([Math.cos(a2) * lerp(0.62, 1.04, k) * 1.01, cy + 0.05 + Math.sin(a2) * lerp(0.62, 1.12, k) * 1.01, z]); } vb.tube(ring, 0.025, 6, { kind: VK.paint, py: -1, color: [0.12, 0.13, 0.11] }); }
  vb.bbox([0, cy + 1.25, 0.2], [0.75, 0.35, 1.6], 0.15, P);                       // engine housing
  for (const s of [-1, 1]) { vb.box([s * 0.76, cy + 1.25, -0.3], [0.02, 0.18, 0.4], { color: [0.04, 0.04, 0.04], detail: true }); vb.tube([[s * 0.5, cy + 1.3, 1.7], [s * 0.6, cy + 1.25, 2.3]], 0.12, 8, { kind: VK.exhaust }); }
  vb.cyl([0, cy + 1.75, -0.1], 0.18, 0.3, 10, { kind: VK.steel, color: [0.3, 0.3, 0.28] }, [Math.PI / 2, 0, 0]);
  surf(vb, { root: [0, cy + 0.6, 7.6], dir: [0, 1, 0], span: 1.6, rc: 1.2, tc: 0.7, sweep: 0.5, t: 0.12, th: [1, 0, 0], n: 3 }, P);
  for (const s of [-1, 1]) surf(vb, { root: [s * 0.1, cy + 0.5, 7.0], dir: [s, 0, 0], span: 1.5, rc: 0.8, tc: 0.5, t: 0.1, n: 2 }, P);
  // cockpit glazing, cabin windows, open doors
  const wind = []; for (let i = 0; i <= 3; i++) { const z = lerp(-3.25, -1.9, i / 3); const k = i / 3; const ring = []; for (let s2 = 0; s2 <= 10; s2++) { const a = -0.3 + (s2 / 10) * (Math.PI + 0.6); ring.push([Math.cos(a) * lerp(0.62, 1.04, Math.sqrt(k)), cy + 0.05 + Math.sin(a) * lerp(0.62, 1.12, Math.sqrt(k)), z]); } wind.push(ring); }
  vb.glassRings(wind, [0.8, 0.88, 0.9], 0.18, [false, false], true);
  for (const s of [-1, 1]) { vb.box([s * 1.1, cy + 0.15, 0.0], [0.02, 0.55, 0.85], { color: [0.04, 0.04, 0.04], rough: 0.9 }); vb.glassQuad([[s * 1.12, cy + 0.4, 1.3], [s * 1.12, cy + 0.4, 2.0], [s * 1.12, cy + 0.8, 2.0], [s * 1.12, cy + 0.8, 1.3]].map((p) => p), [0.8, 0.88, 0.9], 0.2); vb.decal([s * 0.38, cy + 0.68, 5.0], [s, 0, 0], [0, 1, 0], [0.55, 0.55], 1); vb.decal([s * 1.11, cy + 0.2, 1.65], [s, 0, 0], [0, 1, 0], [0.6, 0.42], 100 + 26); }
  vb.box([0, cy - 0.68, 0], [1.0, 0.05, 1.9], { kind: VK.interior });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) vb.bbox([s * 0.6, cy - 0.35, -0.8 + i * 0.8], [0.25, 0.05, 0.25], 0.04, { kind: VK.canvas, color: [0.4, 0.38, 0.28] });
  cockpitModel(vb, { at: [-0.4, cy - 0.5, -2.25], w: 0.75, panelY: cy + 0.05, panelZ: -2.85, vmax: 350, horizon: true, gauges: [['speed', 350], ['alt', 500], ['rpm', 1], ['climb', 15], ['fuel', 1], ['hp', 1]] });
  // wheels on short sponsons
  for (const s of [-1, 1]) { vb.tube([[s * 0.9, cy - 0.5, -1.6], [s * 1.25, 0.3, -1.6]], 0.05, 6, { kind: VK.steel, color: [0.4, 0.4, 0.38] }); vb.lathe([[0.18, -0.08], [0.3, -0.07], [0.3, 0.07], [0.18, 0.08]], 12, { kind: VK.tyre, py: 1 }, [s * 1.3, 0.3, -1.6], [0, Math.PI / 2, 0]); }
  vb.tube([[0, cy - 0.4, 7.9], [0, 0.18, 8.0]], 0.03, 6, { kind: VK.steel, color: [0.4, 0.4, 0.38] });
  const rotor = new VB(); rotorModel(rotor, 4, 8.0, 0.53);
  const tail = new VB(); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; tail.box([0, Math.cos(a) * 0.65, Math.sin(a) * 0.65], [0.02, Math.abs(Math.cos(a)) * 0.6 + 0.07, Math.abs(Math.sin(a)) * 0.6 + 0.07], { kind: VK.paint, py: -1, color: [0.13, 0.13, 0.12] }); }
  const gunL = new VB(); mgModel(gunL, 1.0); const gunR = new VB(); mgModel(gunR, 1.0);
  return { vb, gear: [{ x: -1.3, y: 0.3, z: -1.6, r: 0.3 }, { x: 1.3, y: 0.3, z: -1.6, r: 0.3 }, { x: 0, y: 0.18, z: 8.0, r: 0.18 }], parts: { rotor: { vb: rotor, at: [0, cy + 1.95, -0.1] }, tail: { vb: tail, at: [0.28, cy + 1.45, 8.2] }, gunL: { vb: gunL, at: [-1.2, cy + 0.15, 0.3] }, gunR: { vb: gunR, at: [1.2, cy + 0.15, 0.3] } } };
};

// ---------------------------------------------------------------- attack helicopter
VModels.attackheli = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.8 };
  const cy = 1.6;
  fus(vb, [[-4.6, 0.12, 0.2, 0.2, cy - 0.2], [-4.2, 0.4, 0.45, 0.45, cy - 0.15], [-3.0, 0.5, 0.75, 0.55, cy, 3], [-0.5, 0.56, 0.85, 0.6, cy, 3], [1.2, 0.62, 0.7, 0.6, cy + 0.1, 3], [2.4, 0.35, 0.4, 0.35, cy + 0.3], [7.4, 0.17, 0.2, 0.18, cy + 0.5], [8.0, 0.12, 0.16, 0.12, cy + 0.55]], P, 18);
  for (const s of [-1, 1]) { fus(vb, [[-1.2, 0.36, 0.35, 0.35, cy + 0.85], [-0.6, 0.4, 0.4, 0.4, cy + 0.85], [1.6, 0.38, 0.38, 0.38, cy + 0.85], [2.2, 0.25, 0.25, 0.25, cy + 0.85]].map((r) => r), P, 12); vb.tube([[s * 0.7, cy + 0.85, 1.9], [s * 0.85, cy + 0.95, 2.5]], 0.11, 8, { kind: VK.exhaust }); }
  vb.rings([sect(-1.2, 0.36, 0.35, 0.35, cy + 0.85, 12, 2.2), sect(1.6, 0.38, 0.38, 0.38, cy + 0.85, 12, 2.2)].map((r) => r.map(([x, y, z]) => [x + 0.62, y, z])), P);
  vb.rings([sect(-1.2, 0.36, 0.35, 0.35, cy + 0.85, 12, 2.2), sect(1.6, 0.38, 0.38, 0.38, cy + 0.85, 12, 2.2)].map((r) => r.map(([x, y, z]) => [x - 0.62, y, z])), P);
  // tandem canopy: gunner in front, pilot raised behind
  for (const [z0, z1, y0, h] of [[-4.1, -2.9, cy + 0.15, 0.55], [-2.75, -1.5, cy + 0.45, 0.6]]) { const g = []; for (let i = 0; i <= 3; i++) { const z = lerp(z0, z1, i / 3); const hh = h * (1 - Math.pow((i / 3 - 0.6) / 1, 2) * 0.6); const ring = []; for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI; ring.push([Math.cos(a) * 0.48, y0 + Math.sin(a) * hh, z]); } g.push(ring); } vb.glassRings(g, [0.75, 0.82, 0.78], 0.15, [true, true], true); }
  for (const s of [-1, 1]) {
    surf(vb, { root: [s * 0.5, cy + 0.15, -0.9], dir: [s, -0.08, 0], span: 1.7, rc: 1.1, tc: 0.9, t: 0.14, n: 2 }, P);
    for (const ox of [1.25, 2.0]) { vb.lathe([[0.001, -0.95], [0.18, -0.8], [0.21, -0.6], [0.21, 0.6], [0.16, 0.7]], 12, { kind: VK.paint, py: -1 }, [s * ox, cy - 0.12 - (ox - 0.5) * 0.08, -0.5]); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; vb.cyl([s * ox + Math.cos(a) * 0.12, cy - 0.12 - (ox - 0.5) * 0.08 + Math.sin(a) * 0.12, -1.42], 0.03, 0.04, 6, { color: [0.03, 0.03, 0.03], detail: true }); } }
    vb.decal([s * 0.42, cy + 0.5, 5.0], [s, 0, 0], [0, 1, 0], [0.42, 0.42], 2); vb.decal([s * 0.6, cy + 0.2, 0.6], [s, 0, 0], [0, 1, 0], [0.5, 0.35], 100 + 64);
    surf(vb, { root: [s * 0.1, cy + 0.45, 7.1], dir: [s, 0, 0], span: 1.4, rc: 0.75, tc: 0.5, t: 0.1, n: 2 }, P);
  }
  surf(vb, { root: [0, cy + 0.5, 7.0], dir: [0, 1, 0], span: 1.6, rc: 1.2, tc: 0.7, sweep: 0.55, t: 0.12, th: [1, 0, 0], n: 3 }, P);
  vb.cyl([0, cy + 1.65, -0.3], 0.16, 0.35, 10, { kind: VK.steel, color: [0.3, 0.3, 0.28] }, [Math.PI / 2, 0, 0]);
  cockpitModel(vb, { at: [0, cy + 0.05, -2.1], w: 0.4, panelY: cy + 0.55, panelZ: -2.7, vmax: 350, horizon: true, gauges: [['speed', 350], ['alt', 500], ['rpm', 1], ['climb', 15], ['fuel', 1], ['hp', 1]] });
  for (const s of [-1, 1]) { vb.tube([[s * 0.5, cy - 0.5, -2.2], [s * 1.0, 0.28, -2.4]], 0.05, 6, { kind: VK.steel, color: [0.4, 0.4, 0.38] }); vb.lathe([[0.16, -0.07], [0.28, -0.06], [0.28, 0.06], [0.16, 0.07]], 12, { kind: VK.tyre, py: 1 }, [s * 1.05, 0.28, -2.4], [0, Math.PI / 2, 0]); }
  vb.tube([[0, cy - 0.2, 7.6], [0, 0.16, 7.7]], 0.03, 6, { kind: VK.steel, color: [0.4, 0.4, 0.38] });
  const rotor = new VB(); rotorModel(rotor, 4, 7.3, 0.5);
  const tail = new VB(); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + (i % 2 ? 0.6 : 0); tail.box([0, Math.cos(a) * 0.65, Math.sin(a) * 0.65], [0.02, Math.abs(Math.cos(a)) * 0.6 + 0.07, Math.abs(Math.sin(a)) * 0.6 + 0.07], { kind: VK.paint, py: -1, color: [0.13, 0.13, 0.12] }); }
  const chin = new VB(); chin.lathe([[0.001, -0.2], [0.24, -0.15], [0.24, 0.1], [0.001, 0.15]], 12, { kind: VK.paint, py: -1 }, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  const chinGun = new VB(); chinGun.box([0, 0, -0.1], [0.1, 0.1, 0.2], { kind: VK.steel, color: [0.2, 0.2, 0.19] }); chinGun.cyl([0, 0, -0.85], 0.035, 1.2, 8, { kind: VK.steel, color: [0.15, 0.15, 0.14] });
  return { vb, gear: [{ x: -1.05, y: 0.28, z: -2.4, r: 0.28 }, { x: 1.05, y: 0.28, z: -2.4, r: 0.28 }, { x: 0, y: 0.16, z: 7.7, r: 0.16 }], parts: { rotor: { vb: rotor, at: [0, cy + 1.9, -0.3] }, tail: { vb: tail, at: [0.28, cy + 1.25, 7.8] }, chin: { vb: chin, at: [0, cy - 0.65, -3.6] }, chinGun: { vb: chinGun, at: [0, -0.08, 0], parent: 'chin' } } };
};

// ---------------------------------------------------------------- multi-stage rocket (nose up, base at y 0)
VModels.rocket = () => {
  const vb = new VB(), W = { kind: VK.paint, py: 1.6 };
  const s1 = new VB(), s2 = new VB(), cap = new VB(), chute = new VB();
  const R1 = 1.8, R2 = 1.45;
  // first stage: four engines, fins, black and white roll pattern
  s1.lathe([[R1, 0.9], [R1, 14.0]], 28, W, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  s1.lathe([[R1 * 0.95, 0.9], [R1, 0.9]], 28, { kind: VK.steel, color: [0.4, 0.4, 0.38] }, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.785; nozzleBell(s1, [Math.cos(a) * 0.85, 0.9, Math.sin(a) * 0.85], 0.6, 1.1); }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const dir = [Math.cos(a), 0, Math.sin(a)];
    s1.rings([0, 1].map((k) => { const r0 = R1 + k * 1.3; const y0 = 0.4 + k * 0.6, y1 = 4.2 - k * 1.8; return [[dir[0] * r0 - dir[2] * 0.08, y0, dir[2] * r0 + dir[0] * 0.08], [dir[0] * r0 - dir[2] * 0.08, y1, dir[2] * r0 + dir[0] * 0.08], [dir[0] * r0 + dir[2] * 0.08, y1, dir[2] * r0 - dir[0] * 0.08], [dir[0] * r0 + dir[2] * 0.08, y0, dir[2] * r0 - dir[0] * 0.08]]; }), { kind: VK.paint, py: -1, color: [0.08, 0.08, 0.08] });
    s1.box([Math.cos(a + 0.785) * (R1 + 0.005), 7.5, Math.sin(a + 0.785) * (R1 + 0.005)], [0.012, 6.0, 0.012].map((v, j) => j === 1 ? v : 0.06), { kind: VK.steel, color: [0.3, 0.3, 0.3], detail: true });
  }
  for (let i = 0; i < 4; i++) { const a0 = (i / 4) * Math.PI * 2; if (i % 2) for (let k = 0; k < 6; k++) { const a = a0 + (k / 6) * (Math.PI / 2); s1.box([Math.cos(a) * (R1 + 0.01), 11.2, Math.sin(a) * (R1 + 0.01)], [0.02, 1.4, 0.02].map((v, j) => j === 1 ? v : Math.abs(j === 0 ? Math.sin(a) : Math.cos(a)) * 0.24 + 0.01), { color: [0.06, 0.06, 0.06], rough: 0.5 }); } }
  s1.decal([R1 + 0.01, 8.0, 0], [1, 0, 0], [0, 1, 0], [1.6, 1.6], 1); s1.decal([-R1 - 0.01, 8.0, 0], [-1, 0, 0], [0, 1, 0], [1.6, 1.6], 1);
  s1.decal([0, 5.0, R1 + 0.01], [0, 0, 1], [1, 0, 0], [2.2, 1.0], 3);
  // interstage and second stage
  s2.lathe([[R1, 0], [R1, 0.6], [R2, 1.6]], 28, { kind: VK.paint, py: -1, color: [0.15, 0.15, 0.15] }, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  s2.lathe([[R2, 1.6], [R2, 9.0]], 28, W, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  nozzleBell(s2, [0, 0.6, 0], 0.7, 1.2);
  s2.decal([R2 + 0.01, 5.0, 0], [1, 0, 0], [0, 1, 0], [1.6, 1.1], 100 + 3); s2.decal([-R2 - 0.01, 5.0, 0], [-1, 0, 0], [0, 1, 0], [1.6, 1.1], 100 + 3);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s2.box([Math.cos(a) * (R2 + 0.005), 3.5, Math.sin(a) * (R2 + 0.005)], [0.02, 1.5, 0.02].map((v, j) => j === 1 ? v : 0.05), { kind: VK.steel, color: [0.35, 0.35, 0.33], detail: true }); }
  // capsule with windows and the escape tower
  cap.lathe([[R2, 0], [R2 * 0.98, 0.4], [0.55, 3.0], [0.3, 3.3], [0.001, 3.32]], 24, { kind: VK.plain, color: [0.82, 0.8, 0.74], metal: 0.6, rough: 0.35 }, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  cap.lathe([[R2 * 1.01, -0.05], [R2 * 1.01, 0.3]], 24, { kind: VK.steel, color: [0.25, 0.22, 0.2] }, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  for (const a of [-0.35, 0.35]) cap.glassQuad([[Math.sin(a) * 1.18 - 0.17, 1.15, -Math.cos(a) * 1.18], [Math.sin(a) * 1.18 + 0.17, 1.15, -Math.cos(a) * 1.18], [Math.sin(a) * 0.95 + 0.14, 1.65, -Math.cos(a) * 0.95], [Math.sin(a) * 0.95 - 0.14, 1.65, -Math.cos(a) * 0.95]], [0.75, 0.8, 0.85], 0.2);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; cap.tube([[Math.cos(a) * 0.3, 3.2, Math.sin(a) * 0.3], [Math.cos(a) * 0.12, 5.2, Math.sin(a) * 0.12]], 0.035, 5, { kind: VK.paint, py: -1, color: [0.75, 0.2, 0.08] }); }
  cap.lathe([[0.18, 5.1], [0.22, 5.8], [0.12, 6.6], [0.001, 7.0]], 12, { kind: VK.paint, py: -1, color: [0.75, 0.2, 0.08] }, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  cap.decal([0, 2.1, -0.98], [0, 0.45, -1], [0, 1, 0], [0.5, 0.5], 1);
  // the cockpit view from inside the capsule
  cap.bbox([0, 0.6, 0.2], [0.35, 0.05, 0.35], 0.04, { layer: LAYER.cloth, color: [0.7, 0.7, 0.68], kind: VK.plain });
  cap.box([0, 1.35, -0.65], [0.55, 0.22, 0.04], { kind: VK.interior });
  cap.gauge([-0.25, 1.38, -0.6], [0, 0, 1], [0, 1, 0], 0.07, 0, 'speed', 2000); cap.gauge([0, 1.38, -0.6], [0, 0, 1], [0, 1, 0], 0.07, 0, 'alt', 4000); cap.gauge([0.25, 1.38, -0.6], [0, 0, 1], [0, 1, 0], 0.07, 0, 'climb', 300);
  // parachute canopy (hidden until opened)
  const cr = []; for (let i = 0; i <= 4; i++) { const t = i / 4; const ring = []; for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; const r = Math.sin(t * Math.PI * 0.5) * 6 * (1 + (k % 2) * 0.04); ring.push([Math.cos(a) * r, 12 - t * t * 3.5, Math.sin(a) * r]); } cr.push(ring); }
  chute._wrap((mb) => loftRings(mb, cr, { color: [0.9, 0.42, 0.12], open: false }, [false, false]), { kind: VK.canvas });
  for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; chute.tube([[Math.cos(a) * 0.6, 3.2, Math.sin(a) * 0.6], [Math.cos(a) * 5.9, 8.6, Math.sin(a) * 5.9]], 0.012, 3, { color: [0.85, 0.85, 0.8] }); }
  vb.box([0, 0.02, 0], [0.05, 0.02, 0.05], { kind: VK.plain, color: [0.1, 0.1, 0.1] });
  return { vb, gear: [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].map(([x, z]) => ({ x, y: 0.15, z, r: 0.15 })), parts: { stage1: { vb: s1, at: [0, 0, 0] }, stage2: { vb: s2, at: [0, 14.0, 0] }, capsule: { vb: cap, at: [0, 23.0, 0] }, chute: { vb: chute, at: [0, 23.0, 0] } } };
};
function nozzleBell(vb, c, r, len) {
  vb.lathe([[r * 0.45, 0], [r * 0.55, -len * 0.35], [r * 0.85, -len * 0.75], [r, -len], [r * 0.96, -len * 1.01], [r * 0.4, -len * 0.1]], 16, { kind: VK.exhaust }, c, [-Math.PI / 2, 0, 0]);
}

// ---------------------------------------------------------------- lunar lander
VModels.lander = () => {
  const vb = new VB(), gold = { kind: VK.plain, color: [0.88, 0.64, 0.22], metal: 1, rough: 0.3 }, alu = { kind: VK.steel, color: [0.72, 0.72, 0.7] }, P = { kind: VK.paint, py: 0.5, color: [0.92, 0.92, 0.9] };
  // descent stage: an octagonal foil-wrapped box with four legs and footpads
  vb.rings([sect(-1.6, 1.6, 0.0, 0.0, 1.5, 8, 1.15), sect(-1.6, 1.6, 0.0, 0.0, 1.5, 8, 1.15)].map((r, i) => r.map(([x, y, z]) => [x, 0.9 + i * 1.3, y - 1.5 + 0])), gold);
  const oct = (y, r) => { const ring = []; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; ring.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return ring; };
  vb.rings([oct(0.9, 1.6), oct(2.2, 1.6)], gold);
  nozzleBell(vb, [0, 1.0, 0], 0.55, 0.8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
    vb.tube([[c * 1.4, 2.0, s * 1.4], [c * 2.7, 0.35, s * 2.7]], 0.07, 8, alu);
    vb.tube([[c * 1.5, 1.0, s * 1.5], [c * 2.6, 0.45, s * 2.6]], 0.04, 6, alu);
    vb.lathe([[0.001, 0], [0.42, 0.05], [0.42, 0.15], [0.2, 0.3]], 14, alu, [c * 2.75, 0.0, s * 2.75], [-Math.PI / 2, 0, 0]);
  }
  // ascent stage: angular crew cabin with triangular windows, RCS quads, antennas
  { // a faceted cabin: angled cheeks either side of a flat front, a chamfered roof
    const hx = (y, rx, zf, zb, ch) => [[-rx, y, zf + ch], [-rx * 0.55, y, zf], [rx * 0.55, y, zf], [rx, y, zf + ch], [rx, y, zb], [-rx, y, zb]];
    vb.rings([hx(2.25, 1.2, -1.1, 0.95, 0.32), hx(2.6, 1.26, -1.16, 1.0, 0.32), hx(3.7, 1.26, -1.16, 1.0, 0.32), hx(3.98, 0.98, -0.88, 0.76, 0.26)], P);
    vb.box([0, 3.99, -0.05], [0.42, 0.04, 0.42], { kind: VK.steel, color: [0.6, 0.6, 0.58] });                // docking hatch ring
    vb.lathe([[0.36, 0], [0.38, 0.12], [0.3, 0.14]], 16, { kind: VK.steel, color: [0.55, 0.55, 0.52] }, [0, 4.0, -0.05], [-Math.PI / 2, 0, 0]);
  }
  for (const [x, z, w, d] of [[1.49, 0, 0.012, 0.5], [-1.49, 0, 0.012, 0.5], [0, 1.49, 0.5, 0.012], [0, -1.49, 0.5, 0.012]]) vb.box([x, 1.55, z], [w, 0.42, d], { kind: VK.plain, color: [0.12, 0.12, 0.13], metal: 0.6, rough: 0.35 });   // equipment bays
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; vb.tube([[Math.cos(a) * 1.61, 0.9, Math.sin(a) * 1.61], [Math.cos(a) * 1.61, 2.2, Math.sin(a) * 1.61]], 0.025, 5, { kind: VK.plain, color: [0.95, 0.85, 0.5], metal: 1, rough: 0.25, detail: true }); }   // foil seams
  vb.bbox([0, 3.0, 1.1], [0.9, 0.6, 0.45], 0.15, { kind: VK.plain, color: [0.15, 0.13, 0.1], metal: 0.5, rough: 0.45 });
  for (const s of [-1, 1]) vb.glassQuad([[s * 0.15, 3.35, -1.16], [s * 0.75, 3.35, -1.0], [s * 0.6, 3.75, -0.95], [s * 0.2, 3.75, -1.12]].map((p) => s > 0 ? p : p), [0.6, 0.65, 0.7], 0.25);
  vb.box([0, 2.65, -1.16], [0.38, 0.38, 0.02], { kind: VK.paint, py: -1, color: [0.7, 0.7, 0.68] });   // forward hatch
  for (const [x, z] of [[1.3, -1.1], [-1.3, -1.1], [1.3, 0.9], [-1.3, 0.9]]) { vb.box([x, 3.5, z], [0.1, 0.1, 0.1], P); for (const [dx, dy, dz] of [[0.18, 0, 0], [0, 0.18, 0], [0, -0.18, 0], [0, 0, x > 0 ? 0 : 0]]) vb.lathe([[0.05, 0], [0.07, 0.12]], 8, { kind: VK.exhaust }, [x + dx * Math.sign(x), 3.5 + dy, z + dz], [dy ? (dy > 0 ? -Math.PI / 2 : Math.PI / 2) : 0, dx ? Math.sign(x) * Math.PI / 2 : 0, 0]); }
  vb.tube([[0.6, 3.9, 0.3], [0.9, 4.6, 0.6]], 0.03, 5, alu);
  vb.lathe([[0.001, 0], [0.25, 0.08], [0.45, 0.2]], 14, { kind: VK.paint, py: -1, color: [0.95, 0.95, 0.95] }, [0.9, 4.65, 0.6], [-1.0, 0.4, 0]);
  vb.decal([1.26, 3.1, -0.2], [1, 0, 0], [0, 1, 0], [0.7, 0.7], 1); vb.decal([-1.26, 3.1, -0.2], [-1, 0, 0], [0, 1, 0], [0.7, 0.7], 100 + 11);
  vb.box([0, 3.0, -0.75], [0.6, 0.18, 0.04], { kind: VK.interior });
  vb.gauge([-0.3, 3.0, -0.705], [0, 0, 1], [0, 1, 0], 0.06, 0, 'climb', 10); vb.gauge([0, 3.0, -0.705], [0, 0, 1], [0, 1, 0], 0.06, 0, 'fuel', 1); vb.gauge([0.3, 3.0, -0.705], [0, 0, 1], [0, 1, 0], 0.06, 3, 'thr', 1);
  return { vb, gear: [0, 1, 2, 3].map((i) => { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; return { x: Math.cos(a) * 2.75, y: 0.15, z: Math.sin(a) * 2.75, r: 0.15 }; }) };
};

// ---------------------------------------------------------------- the roster
const OLIVE = [[0.33, 0.35, 0.22], [0.24, 0.22, 0.14], [0.14, 0.14, 0.11]];
const SAND = [[0.66, 0.56, 0.4], [0.5, 0.4, 0.27], [0.36, 0.3, 0.2]];
const NAVY = [[0.42, 0.45, 0.48], [0.3, 0.33, 0.36], [0.2, 0.22, 0.24]];
const SKYGREY = [[0.58, 0.6, 0.6], [0.45, 0.48, 0.5], [0.36, 0.38, 0.4]];
const MG = (part, muzzle = [0, 0.07, -0.76], extra = {}) => Object.assign({ name: 'mg', label: 'MG', kind: 'bullet', rate: 11, speed: 850, dmg: 9, spread: 0.012, part, muzzles: [muzzle] }, extra);

VEH.define('jeep', { name: 'Marten utility car', model: VModels.jeep, phys: 'wheeled', mass: 1250, health: 380, susp: 0.34, bouncy: 1, grip: 1.55, com: [0, 0.75, 0], power: 7200, vmax: 27, steer: 0.62, drag: 0.9, antiRoll: 2.2, ram: 1, ramSpeed: 3, sound: 'piston', idleHz: 24, topHz: 95, exhaust: [0.5, 0.45, 1.35], engine: [0, 1.1, -1.2], lampPos: [0, 1.0, -2.6], paint: OLIVE, camo: 0, clearance: 0.5,
  seats: [{ role: 'driver', eye: [-0.35, 1.78, 0.02], figure: [-0.35, 1.08, -0.02] }, { role: 'passenger', eye: [0.35, 1.78, 0.02], figure: [0.35, 1.08, -0.02] }, { role: 'gunner', eye: [0, 2.45, 1.15], figure: [0, 1.62, 1.08], camDist: 6, turret: { yaw: 'gun', pitch: 'gun', rate: 3, minPitch: -0.3, maxPitch: 0.6 }, weapons: [MG('gun')] }],
  cam: { dist: 6.5, height: 2.0 } });
VEH.define('truck', { name: 'Ox cargo truck', model: VModels.truck, phys: 'wheeled', mass: 5400, health: 600, susp: 0.3, power: 21000, vmax: 22, steer: 0.55, drag: 1.6, antiRoll: 2, gears: 5, ram: 2, ramSpeed: 4, sound: 'piston', idleHz: 18, topHz: 70, exhaust: [1.05, 2.6, -1.6], engine: [0, 1.6, -2.3], lampPos: [0, 1.4, -3.6], paint: OLIVE, clearance: 0.75,
  seats: [{ role: 'driver', eye: [-0.5, 2.12, -1.3], figure: [-0.5, 1.6, -1.25] }, { role: 'passenger', eye: [0.5, 2.12, -1.3], figure: [0.5, 1.6, -1.25] }].concat([0, 1, 2, 3].map((i) => ({ role: 'cargo', eye: [(i % 2 ? 0.7 : -0.7), 2.3, 0.2 + Math.floor(i / 2) * 1.2], figure: [(i % 2 ? 0.7 : -0.7), 1.55, 0.2 + Math.floor(i / 2) * 1.2], figureYaw: i % 2 ? Math.PI / 2 : -Math.PI / 2 }))),
  cam: { dist: 9, height: 2.6 } });
VEH.define('armoredcar', { name: 'Badger armored car', model: VModels.armoredcar, phys: 'wheeled', mass: 7600, health: 900, armor: 0.7, susp: 0.32, power: 30000, vmax: 23, steer: 0.5, drag: 1.8, antiRoll: 2.5, ram: 2, ramSpeed: 3, sound: 'piston', idleHz: 20, topHz: 80, exhaust: [0.9, 1.3, 2.3], engine: [0, 1.6, 1.6], lampPos: [0, 1.3, -3.2], paint: OLIVE, camo: 0.9, clearance: 0.9, wreckPower: 3.5, closed: true,
  seats: [{ role: 'commander', eye: [0, 2.6, -0.4], turret: { yaw: 'turret', pitch: 'gun', rate: 1.4, minPitch: -0.12, maxPitch: 0.5, camOnGun: [0.3, 0.35, 0.2] }, weapons: [{ name: 'cannon', label: '20 mm', kind: 'shell', rate: 3.2, speed: 720, dmg: 55, power: 0.45, part: 'gun', muzzles: [[0, 0, -1.55]], spread: 0.004, caliber: 1.6 }] }, { role: 'driver', eye: [0, 1.75, -1.9] }],
  cam: { dist: 9, height: 2.6 } });
VEH.define('tank', { name: 'Warden medium tank', model: VModels.tank, phys: 'tracked', mass: 30000, health: 1600, armor: 0.45, susp: 0.32, power: 150000, vmax: 11.5, steer: 0, turnRate: 0.62, turnTorque: 6, drag: 4, grip: 1.1, ram: 4, ramSpeed: 1.2, crashDamage: 1, sound: 'tank', idleHz: 16, topHz: 52, loud: 1.3, exhaust: [0.55, 2.1, 2.9], engine: [0, 1.8, 2.0], lampPos: [0, 1.7, -3.6], paint: OLIVE, camo: 0.85, clearance: 0.75, wreckPower: 4, closed: true, dusty: 1.2, gears: 5,
  seats: [{ role: 'commander', eye: [0.4, 3.3, 0.1], aimCam: true, turret: { yaw: 'turret', pitch: 'gun', rate: 0.6, minPitch: -0.14, maxPitch: 0.36, camOnGun: [-0.32, 0.38, -0.2] }, weapons: [{ name: 'main', label: '76 mm', kind: 'shell', rate: 0.22, speed: 540, dmg: 300, power: 1.9, part: 'gun', muzzles: [[0, 0, -3.62]], recoil: 1400, ammo: 40, caliber: 3 }, MG('gun', [0.28, 0.02, -0.65], { button: 2, label: 'coax', rate: 9 })] }, { role: 'loader', eye: [-0.45, 3.2, 0.6], figure: [-0.45, 2.15, 0.6] }],
  cam: { dist: 11, height: 3.0 } });
VEH.define('motorcycle', { name: 'Wasp motorcycle combination', model: VModels.motorcycle, phys: 'wheeled', centreDrive: true, mass: 360, health: 180, susp: 0.14, power: 3200, vmax: 31, steer: 0.5, drag: 0.6, antiRoll: 3, ram: 1, ramSpeed: 4, sound: 'bike', idleHz: 30, topHz: 140, exhaust: [0.2, 0.32, 0.8], engine: [0, 0.6, 0], lampPos: [0, 1.0, -1.6], paint: OLIVE, wear: 0.6, clearance: 0.35,
  seats: [{ role: 'rider', eye: [0, 1.75, 0.25], figure: [0, 1.05, 0.28], }, { role: 'sidecar', eye: [-0.75, 1.45, 0.4], figure: [-0.75, 0.75, 0.42] }],
  cam: { dist: 5, height: 1.7 } });
VEH.define('snowmobile', { name: 'Frostrunner snowmobile', model: VModels.snowmobile, phys: 'wheeled', mass: 320, health: 160, susp: 0.18, power: 3300, vmax: 28, steer: 0.55, drag: 0.7, antiRoll: 2, ram: 1, ramSpeed: 4, sound: 'bike', idleHz: 34, topHz: 150, exhaust: [0.25, 0.5, 1.15], engine: [0, 0.6, -0.6], lampPos: [0, 0.9, -1.8], paint: [[0.65, 0.12, 0.08], [0.1, 0.1, 0.1], [0.1, 0.1, 0.1]], wear: 0.3, dirt: 0.2, clearance: 0.3, noMarks: false,
  seats: [{ role: 'rider', eye: [0, 1.65, 0.25], figure: [0, 0.95, 0.3] }, { role: 'passenger', eye: [0, 1.7, 0.75], figure: [0, 1.0, 0.75] }],
  cam: { dist: 5, height: 1.7 } });
VEH.define('rover', { name: 'Selene lunar rover', model: VModels.rover, phys: 'wheeled', cat: 'space', mass: 700, health: 250, susp: 0.42, bouncy: 1.2, grip: 1.4, power: 2600, vmax: 9, steer: 0.5, steerFade: 0.02, drag: 0.3, antiRoll: 1.2, ram: 1, ramSpeed: 3, sound: 'electric', idleHz: 200, topHz: 600, paint: [[0.85, 0.85, 0.83], [0.85, 0.85, 0.83], [0.85, 0.85, 0.83]], wear: 0.2, dirt: 0.5, clearance: 0.6, dusty: 2,
  seats: [{ role: 'driver', eye: [-0.35, 1.85, 0.1], figure: [-0.35, 1.15, 0.05] }, { role: 'passenger', eye: [0.35, 1.85, 0.1], figure: [0.35, 1.15, 0.05] }],
  cam: { dist: 6, height: 2.0 } });

VEH.define('fighter', { name: 'Kite fighter', cockpitLift: -0.07, model: VModels.fighter, phys: 'plane', mass: 2400, health: 420, com: [0, 1.5, -0.7], inertia: [16000, 20000, 9000], wingArea: 25, span: 11.2, cl0: 0.3, cla: 5.2, stall: 0.28, cd0: 0.022, k: 0.05, thrust: 28000, vmax: 165, rates: [3.4, 1.2, 5.0], stab: [8, 3], side: 0.6, sound: 'prop', idleHz: 18, topHz: 62, hearDist: 400, loud: 1.2, engine: [0, 1.6, -3.2], paint: [[0.42, 0.43, 0.3], [0.35, 0.3, 0.2], [0.25, 0.27, 0.18]], camo: 0.8, wear: 0.4, dirt: 0.3, crashDamage: 10, wreckPower: 2.5, closed: true, bellyFriction: 0.4,
  seats: [{ role: 'pilot', eye: [0, 2.32, 0.38], figure: [0, 1.7, 0.42], weapons: [{ name: 'mg', label: '4 × MG', kind: 'bullet', rate: 22, speed: 900, dmg: 10, spread: 0.008, muzzles: [[-2.25, 1.15, -2.35], [2.25, 1.15, -2.35], [-2.6, 1.17, -2.25], [2.6, 1.17, -2.25]] }] }],
  cam: { dist: 13, height: 3.2, pivotY: 1.6 } });
VEH.define('bomber', { name: 'Atlas heavy bomber', model: VModels.bomber, phys: 'plane', mass: 18000, health: 2400, armor: 0.7, com: [0, 2.5, -1.8], inertia: [4.8e5, 6.2e5, 5.5e5], wingArea: 150, span: 31.6, cl0: 0.4, cla: 5.2, stall: 0.25, cd0: 0.026, k: 0.045, thrust: 100000, vmax: 130, rates: [1.1, 0.45, 1.3], stab: [5, 2.5], side: 0.5, sound: 'bomber', idleHz: 16, topHz: 52, hearDist: 700, loud: 1.8, engine: [4.4, 2.3, -4.5], paint: [[0.62, 0.63, 0.6], [0.55, 0.56, 0.54], [0.5, 0.5, 0.48]], wear: 0.35, dirt: 0.25, crashDamage: 6, wreckPower: 4, counterProps: false, closed: true, bellyFriction: 0.4, gearSusp: 0.45,
  seats: [
    { role: 'pilot', eye: [-0.5, 3.85, -7.45], figure: [-0.5, 2.82, -7.4], camDist: 34, weapons: [{ name: 'bombs', label: 'Bombs', kind: 'bomb', button: 2, rate: 3, speed: 0, dmg: 400, power: 3.5, ammo: 16, dropDir: true, muzzles: [[-0.3, 1.2, -2.2], [0.3, 1.2, -1.2], [-0.3, 1.2, -0.2], [0.3, 1.2, 0.6]] }] },
    { role: 'top gunner', eye: [0, 4.75, -5.6], camDist: 30, turret: { yaw: 'topTurret', pitch: 'topGuns', rate: 2.2, minPitch: -0.1, maxPitch: 1.3 }, weapons: [MG('topGuns', [0.16, 0, -1.4], { label: 'twin MG', rate: 14, muzzles: [[-0.16, 0, -1.4], [0.16, 0, -1.4]] })] },
    { role: 'tail gunner', eye: [0, 3.5, 10.6], camDist: 30, turret: { yaw: 'tailTurret', pitch: 'tailGuns', rate: 2.2, minPitch: -0.6, maxPitch: 0.6, yawLimit: 1.0, yawOffset: Math.PI }, weapons: [MG('tailGuns', [0, 0, 1.25], { label: 'twin MG', rate: 14, muzzles: [[-0.14, 0, -1.25], [0.14, 0, -1.25]] })] },
  ],
  cam: { dist: 34, height: 6, pivotY: 2.6 } });
VEH.define('earlyjet', { name: 'Swiftlet jet fighter', model: VModels.earlyjet, phys: 'plane', mass: 4200, health: 520, com: [0, 1.7, -0.3], inertia: [34000, 42000, 19000], wingArea: 41, span: 12.5, cl0: 0.2, cla: 5.0, stall: 0.26, cd0: 0.0115, k: 0.05, thrust: 38000, vmax: 245, rates: [2.8, 0.9, 3.6], stab: [8, 3], sound: 'jet', idleHz: 30, topHz: 90, hearDist: 600, loud: 1.4, nozzle: [2.3, 1.38, 2.2], engine: [2.3, 1.5, 0.5], paint: [[0.62, 0.64, 0.62], [0.58, 0.6, 0.58], [0.55, 0.57, 0.55]], wear: 0.25, dirt: 0.2, crashDamage: 10, wreckPower: 2.5, closed: true, bellyFriction: 0.4,
  seats: [{ role: 'pilot', eye: [0, 2.48, -0.05], figure: [0, 1.85, -0.02], weapons: [{ name: 'cannon', label: '4 × 30 mm', kind: 'shell', rate: 9, speed: 720, dmg: 50, power: 0.3, spread: 0.006, muzzles: [[-0.18, 1.9, -5.3], [0.18, 1.9, -5.3], [-0.18, 1.72, -5.3], [0.18, 1.72, -5.3]], caliber: 1.6 }] }],
  cam: { dist: 15, height: 3.4, pivotY: 1.8 } });
VEH.define('jet', { name: 'Lance multirole jet', model: VModels.jet, phys: 'plane', mass: 9000, health: 700, com: [0, 1.85, -0.2], inertia: [9.4e4, 1.1e5, 2.3e4], wingArea: 72, span: 10, cl0: 0.1, cla: 3.6, stall: 0.42, cd0: 0.0135, k: 0.12, thrust: 95000, afterburner: 0.6, vmax: 420, rates: [3.2, 1.1, 6.0], stab: [7, 3], sound: 'jet', idleHz: 34, topHz: 110, hearDist: 900, loud: 1.8, nozzle: [0, 1.9, 7.0], engine: [0, 2.0, 4.5], paint: [[0.47, 0.5, 0.53], [0.4, 0.43, 0.46], [0.36, 0.38, 0.41]], camo: 0.3, wear: 0.15, dirt: 0.12, crashDamage: 10, wreckPower: 3, closed: true, bellyFriction: 0.35, gearSusp: 0.4,
  seats: [{ role: 'pilot', eye: [0, 2.42, -3.75], figure: [0, 1.8, -3.72], weapons: [{ name: 'gun', label: '20 mm', kind: 'bullet', rate: 30, speed: 1000, dmg: 13, spread: 0.006, muzzles: [[0.6, 2.05, -5.0]] }, { name: 'missile', label: 'Missiles', kind: 'missile', button: 2, rate: 1.4, speed: 40, thrust: 150, dmg: 300, power: 1.8, ammo: 4, muzzles: [[-2.4, 1.42, 0.0], [2.4, 1.42, 0.0], [-3.6, 1.42, 0.0], [3.6, 1.42, 0.0]] }] }],
  cam: { dist: 17, height: 3.6, pivotY: 1.9 } });
VEH.define('heli', { name: 'Heron transport helicopter', model: VModels.heli, phys: 'heli', mass: 7200, health: 1100, com: [0, 1.7, 0.4], rotorR: 8, tilt: 0.36, climb: 7, dragZ: 0.3, sound: 'heli', idleHz: 30, topHz: 60, bladeHz: 17, hearDist: 600, loud: 1.6, engine: [0, 2.9, 0.6], paint: [[0.3, 0.33, 0.27], [0.25, 0.27, 0.22], [0.2, 0.22, 0.18]], wear: 0.35, dirt: 0.3, crashDamage: 8, wreckPower: 3, closed: true, gearSusp: 0.3,
  seats: [{ role: 'pilot', eye: [-0.4, 2.3, -2.3], figure: [-0.4, 1.4, -2.25], camDist: 18 }, { role: 'copilot', eye: [0.4, 2.3, -2.3], figure: [0.4, 1.4, -2.25], camDist: 18 },
    { role: 'left door gunner', eye: [-0.9, 2.45, 0.6], figure: [-0.85, 1.4, 0.6], figureYaw: -Math.PI / 2, camDist: 12, turret: { yaw: 'gunL', pitch: 'gunL', rate: 3, yawLimit: 1.3, yawOffset: Math.PI / 2, minPitch: -0.9, maxPitch: 0.4 }, weapons: [MG('gunL')] },
    { role: 'right door gunner', eye: [0.9, 2.45, 0.6], figure: [0.85, 1.4, 0.6], figureYaw: Math.PI / 2, camDist: 12, turret: { yaw: 'gunR', pitch: 'gunR', rate: 3, yawLimit: 1.3, yawOffset: -Math.PI / 2, minPitch: -0.9, maxPitch: 0.4 }, weapons: [MG('gunR')] },
  ].concat([0, 1, 2].map((i) => ({ role: 'passenger', eye: [0.6 * (i % 2 ? 1 : -1), 2.2, -0.6 + i * 0.6], figure: [0.6 * (i % 2 ? 1 : -1), 1.2, -0.6 + i * 0.6] }))),
  cam: { dist: 18, height: 4, pivotY: 2.2 } });
VEH.define('attackheli', { name: 'Mantis attack helicopter', model: VModels.attackheli, phys: 'heli', mass: 6200, health: 1300, armor: 0.7, com: [0, 1.7, -0.3], rotorR: 7.3, tilt: 0.42, climb: 8, dragZ: 0.28, sound: 'heli', idleHz: 32, topHz: 64, bladeHz: 19, hearDist: 600, loud: 1.5, engine: [0.62, 2.45, 1.0], paint: [[0.24, 0.26, 0.21], [0.2, 0.21, 0.17], [0.15, 0.16, 0.13]], wear: 0.3, dirt: 0.3, crashDamage: 8, wreckPower: 3, closed: true, gearSusp: 0.3,
  seats: [{ role: 'pilot', eye: [0, 2.6, -2.05], figure: [0, 1.75, -2.0], camDist: 16, turret: { yaw: 'chin', pitch: 'chinGun', rate: 2.5, minPitch: -0.9, maxPitch: 0.25, yawLimit: 1.8 },
    weapons: [{ name: 'chin', label: '30 mm', kind: 'shell', rate: 8, speed: 700, dmg: 40, power: 0.35, spread: 0.008, part: 'chinGun', muzzles: [[0, 0, -1.45]], caliber: 1.6 }, { name: 'rockets', label: 'Rockets', kind: 'rocket', button: 2, rate: 6, speed: 60, thrust: 140, dmg: 140, power: 1.2, ammo: 38, spread: 0.01, muzzles: [[-1.25, 1.38, -1.45], [1.25, 1.38, -1.45], [-2.0, 1.32, -1.45], [2.0, 1.32, -1.45]] }] },
    { role: 'gunner', eye: [0, 2.15, -3.45], figure: [0, 1.4, -3.4], camDist: 16 }],
  cam: { dist: 16, height: 3.6, pivotY: 2.0 } });

VEH.define('speedboat', { name: 'Skimmer speedboat', model: VModels.speedboat, phys: 'boat', mass: 1500, health: 300, power: 16000, vmax: 22, turn: 0.55, bank: 0.25, plane: 0.38, keel: 2.2, hullDrag: 0.1, sound: 'boat', idleHz: 26, topHz: 110, exhaust: [0, 0.9, 2.6], engine: [0, 1.0, 2.35], lampPos: [0, 1.2, -3.2], paint: [[0.85, 0.85, 0.82], [0.1, 0.25, 0.45], [0.1, 0.25, 0.45]], wear: 0.15, dirt: 0.15, ram: 1, ramSpeed: 4, com: [0, 0.55, 0.3],
  seats: [{ role: 'helm', eye: [-0.35, 1.85, 0.25], figure: [-0.35, 1.12, 0.22] }, { role: 'passenger', eye: [0.35, 1.85, 0.25], figure: [0.35, 1.12, 0.22] }, { role: 'passenger', eye: [-0.4, 1.85, 1.45], figure: [-0.4, 1.12, 1.42] }, { role: 'passenger', eye: [0.4, 1.85, 1.45], figure: [0.4, 1.12, 1.42] }],
  cam: { dist: 9, height: 2.6 } });
VEH.define('gunboat', { name: 'Picket patrol gunboat', model: VModels.gunboat, phys: 'boat', mass: 32000, health: 1800, armor: 0.8, power: 110000, vmax: 15, turn: 0.32, bank: 0.05, plane: 0.05, keel: 2.4, hullDrag: 0.12, sound: 'boat', idleHz: 18, topHz: 60, loud: 1.4, engine: [0, 2.6, 3.5], lampPos: [0.5, 3.4, -2.5], paint: NAVY, wear: 0.4, dirt: 0.25, ram: 2, ramSpeed: 3, com: [0, 1.2, 0.2], closed: true,
  seats: [{ role: 'helm', eye: [0, 3.95, -1.5], camDist: 20, aimCam: true, turret: { yaw: 'turret', pitch: 'gun', rate: 1.2, minPitch: -0.1, maxPitch: 0.7 }, weapons: [{ name: 'twin', label: 'twin 25 mm', kind: 'shell', rate: 5, speed: 760, dmg: 50, power: 0.5, part: 'gun', muzzles: [[-0.18, 0, -1.55], [0.18, 0, -1.55]], spread: 0.005, caliber: 1.6 }] },
    { role: 'stern gunner', eye: [0, 3.2, 5.6], figure: [0, 2.3, 5.4], camDist: 14, turret: { yaw: 'sternGun', pitch: 'sternGun', rate: 3, minPitch: -0.3, maxPitch: 0.7 }, weapons: [MG('sternGun', [0, 0.077, -0.84])] }, { role: 'deck', eye: [1.0, 2.9, 2.0], figure: [1.0, 2.05, 2.0] }],
  cam: { dist: 20, height: 5 } });
VEH.define('landingcraft', { name: 'Shoreline landing craft', model: VModels.landingcraft, phys: 'boat', mass: 16000, health: 1200, armor: 0.8, power: 48000, vmax: 7, turn: 0.28, keel: 1.6, hullDrag: 0.3, sound: 'boat', idleHz: 16, topHz: 48, loud: 1.3, engine: [0, 1.6, 4.2], paint: NAVY, wear: 0.55, dirt: 0.35, ram: 1, ramSpeed: 3, com: [0, 0.7, 0.8],
  seats: [{ role: 'coxswain', eye: [0.95, 2.75, 3.95], figure: [0.95, 1.85, 3.9], camDist: 16 }, { role: 'gunner', eye: [-0.9, 2.85, 4.65], figure: [-0.9, 1.75, 4.5], camDist: 12, turret: { yaw: 'sternGun', pitch: 'sternGun', rate: 3, minPitch: -0.3, maxPitch: 0.7 }, weapons: [MG('sternGun')] }].concat([0, 1, 2, 3, 4, 5].map((i) => ({ role: 'troops', eye: [(i % 2 ? 0.6 : -0.6), 2.3, -2 + Math.floor(i / 2) * 1.4], figure: [(i % 2 ? 0.6 : -0.6), 1.3, -2 + Math.floor(i / 2) * 1.4] }))),
  cam: { dist: 16, height: 4.5 } });
VEH.define('submarine', { name: 'Narwhal submarine', model: VModels.submarine, phys: 'boat', mass: 60000, health: 2200, armor: 0.7, power: 130000, vmax: 9, turn: 0.18, keel: 2.8, hullDrag: 0.1, sound: 'boat', idleHz: 14, topHz: 40, engine: [0, 2.8, 4], paint: [[0.2, 0.21, 0.22], [0.17, 0.18, 0.19], [0.15, 0.16, 0.17]], wear: 0.4, dirt: 0.15, ram: 1, ramSpeed: 3, com: [0, 1.3, 0], closed: true,
  seats: [{ role: 'captain', eye: [0, 4.6, -0.6], figure: [0, 3.7, -0.6], camDist: 26, aimCam: true, weapons: [{ name: 'torpedo', label: 'Torpedoes', kind: 'torpedo', button: 2, rate: 0.5, speed: 14, dmg: 600, power: 3, ammo: 8, muzzles: [[-0.45, 0.9, -9.6], [0.45, 0.9, -9.6]] }] }],
  cam: { dist: 26, height: 6 } });

VEH.define('rocket', { name: 'Skyward III launcher', model: VModels.rocket, phys: 'rocket', mass: 66000, health: 800, payload: 3200, com: [0, 9, 0], inertia: [2e6, 1e5, 2e6], sound: 'rocket', idleHz: 20, topHz: 40, hearDist: 3000, loud: 3, paint: [[0.92, 0.92, 0.9], [0.92, 0.92, 0.9], [0.92, 0.92, 0.9]], wear: 0.15, dirt: 0.12, crashDamage: 6, wreckPower: 5, closed: true, gravity: 1,
  stages: [{ part: 'stage1', dry: 9000, fuel: 38000, thrust: 1.25e6, burn: 1500, nozzleY: -0.2, sepY: 14, plume: 1.6 }, { part: 'stage2', dry: 3000, fuel: 12800, thrust: 3.2e5, burn: 420, nozzleY: 13.4, sepY: 23, plume: 0.9 }],
  capsuleY: 23, bboxSkip: ['chute'],
  seats: [{ role: 'commander', eye: [0, 24.4, 0.15], aimCam: true, camDist: 40 }],
  cam: { dist: 40, height: 4, pivotY: 14 } });
VEH.define('lander', { name: 'Moth lunar lander', model: VModels.lander, phys: 'lander', mass: 7000, health: 600, fuel: 100, burn: 0.9, thrust: 110000, nozzle: [0, 0.2, 0], com: [0, 2.0, 0], sound: 'rocket', idleHz: 30, topHz: 50, loud: 0.9, paint: [[0.92, 0.92, 0.9], [0.92, 0.92, 0.9], [0.92, 0.92, 0.9]], wear: 0.15, dirt: 0.2, gearSusp: 0.5, closed: true,
  seats: [{ role: 'commander', eye: [-0.35, 3.55, -0.75], aimCam: true, camDist: 14 }, { role: 'pilot', eye: [0.35, 3.55, -0.75], camDist: 14 }],
  cam: { dist: 14, height: 3, pivotY: 2.8 } });
