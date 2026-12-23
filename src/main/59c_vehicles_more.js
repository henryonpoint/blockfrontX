// ================================================================ vehicles: the wider roster (biplane, twin-boom fighter, dive bomber, transport,
// heavy tank, half-track, self-propelled gun, main battle tank, destroyer, airship, hot air balloon, jetpack)
// All names and markings are invented. Physics types added here: 'airship' (blimp and balloon) and 'jetpack'.

// ---------------------------------------------------------------- shared pieces
// road wheels, sprocket, idler, return rollers and the scrolling track loop for one side; returns physics wheels
function vRunningGear(vb, o) {
  const { tx, H, n, z0, z1, r, half = 0.26, s } = o;
  const wheels = [];
  for (let i = 0; i < n; i++) {
    const z = lerp(z0, z1, i / (n - 1));
    // road wheels spin as separate meshes (see roadWheels), unless the caller wants them drawn into the hull
    if (o.static) vRoadWheel(vb, r, [tx, H + 0.02, z]);
    wheels.push({ x: tx, y: H + 0.02, z, r, w: half * 2, steer: 0, drive: 1, side: s, road: !o.static });
  }
  const zf = z0 - r * 1.6, zr = z1 + r * 1.5;
  vb.lathe([[r, -0.12], [r, 0.12]], 12, { kind: VK.steel, color: [0.2, 0.2, 0.19] }, [tx, H + r * 1.3, zf], [0, Math.PI / 2, 0]);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; vb.box([tx, H + r * 1.3 + Math.cos(a) * (r + 0.03), zf + Math.sin(a) * (r + 0.03)], [0.1, 0.035, 0.035], { kind: VK.steel, color: [0.2, 0.2, 0.19], detail: true }); }
  vb.lathe([[r * 0.85, -0.12], [r * 0.85, 0.12]], 12, { kind: VK.paint, py: -1 }, [tx, H + r * 1.05, zr], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 3; i++) vb.cyl([tx, H + r * 2.25, lerp(z0, z1, 0.15 + i * 0.35)], 0.11, 0.2, 10, { kind: VK.tyre, py: 0 }, [0, Math.PI / 2, 0]);
  const loop = [];
  const pts = [[zf, r * 2.35], [zf - r * 0.95, r * 1.3], [z0 - r * 0.2, -r + 0.02], [z1 + r * 0.2, -r + 0.02], [zr + r * 0.85, r * 1.05], [zr, r * 2.0]];
  const seg = (p0, p1, m) => { for (let i = 0; i < m; i++) { const k = i / m; loop.push([lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k)]); } };
  for (let i = 0; i < pts.length; i++) seg(pts[i], pts[(i + 1) % pts.length], i === 2 || i === 5 ? 12 : 3);
  const kind = s < 0 ? VK.trackL : VK.trackR;
  let acc = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
    const A = (q, side, out) => [tx + side * half, H + q[1] + ny * out, q[0] + nx * out];
    const uvs = [[acc, 0], [acc + len, 0], [acc + len, 1], [acc, 1]], oc = { color: [1, 1, 1] };
    vb._wrap((mb) => { mb.quad([A(a, -1, 0), A(b, -1, 0), A(b, 1, 0), A(a, 1, 0)], uvs, oc); mb.quad([A(a, 1, -0.09), A(b, 1, -0.09), A(b, -1, -0.09), A(a, -1, -0.09)], uvs, oc); mb.quad([A(a, 1, 0), A(b, 1, 0), A(b, 1, -0.09), A(a, 1, -0.09)], uvs, oc); mb.quad([A(a, -1, -0.09), A(b, -1, -0.09), A(b, -1, 0), A(a, -1, 0)], uvs, oc); }, { kind });
    acc += len;
  }
  return wheels;
}
// one rubber-rimmed road wheel with dished hubs, axle along X
function vRoadWheel(vb, r, c = [0, 0, 0]) {
  vb.lathe([[r, -0.13], [r, 0.13]], 16, { kind: VK.tyre, py: 0 }, c, [0, Math.PI / 2, 0]);
  for (const e of [-1, 1]) vb.lathe([[r * 0.84, e * 0.135], [r * 0.34, e * 0.15], [0.001, e * 0.165]], 12, { kind: VK.paint, py: -1 }, c, [0, Math.PI / 2, 0]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; vb.box([0.16, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55], [0.012, 0.025, 0.025], { kind: VK.steel, color: [0.3, 0.3, 0.28], detail: true }); }
}
// a gun tube with a muzzle brake along -Z from the origin
function vGunTube(vb, len, r, o = {}) {
  vb.lathe([[r * 1.25, 0.15], [r * 1.1, -len * 0.45], [r, -len]], 14, { kind: VK.paint, py: -1 });
  if (o.sleeve) for (let i = 1; i < 4; i++) vb.lathe([[r * 1.35, -len * i * 0.22], [r * 1.35, -len * i * 0.22 - 0.25]], 14, { kind: VK.paint, py: -1 });
  if (o.brake !== false) { vb.lathe([[r * 1.5, -len + 0.05], [r * 1.55, -len - 0.25], [r * 1.2, -len - 0.38], [r * 0.7, -len - 0.38]], 14, { kind: VK.steel, color: [0.2, 0.2, 0.19] }); }
  else vb.lathe([[r * 1.12, -len], [r * 1.12, -len - 0.1], [r * 0.75, -len - 0.1]], 14, { kind: VK.steel, color: [0.22, 0.22, 0.21] });
}
// a standing figure (for the jetpack pilot), feet at y 0, facing -Z
function vStandingFigure(vb) {
  const cloth = { layer: LAYER.cloth, color: [0.36, 0.38, 0.3], kind: VK.plain, rough: 0.9 };
  const skin = { layer: LAYER.skin, color: [0.86, 0.68, 0.55], kind: VK.plain };
  for (const s of [-1, 1]) { vb.bbox([s * 0.11, 0.45, 0], [0.075, 0.42, 0.08], 0.03, cloth); vb.box([s * 0.11, 0.04, -0.04], [0.07, 0.04, 0.13], { color: [0.12, 0.1, 0.08], rough: 0.6 }); vb.tube([[s * 0.24, 1.42, 0], [s * 0.3, 1.12, -0.05], [s * 0.26, 0.92, -0.16]], [0.06, 0.055, 0.05], 8, cloth); }
  vb.bbox([0, 1.2, 0], [0.2, 0.3, 0.12], 0.05, cloth);
  vb.box([0, 1.2, -0.125], [0.18, 0.24, 0.012], { layer: LAYER.leather, color: [0.42, 0.33, 0.22], kind: VK.plain });
  vb.bbox([0, 1.66, 0], [0.1, 0.12, 0.11], 0.04, skin);
  vb.ellipsoid([0, 1.76, 0.01], [0.135, 0.1, 0.15], 12, 6, { kind: VK.paint, py: -1, color: [0.85, 0.85, 0.82] }, (d) => (d[1] < -0.1 ? 0.0001 : 1));
  vb.box([0, 1.68, -0.11], [0.08, 0.03, 0.015], { color: [0.15, 0.25, 0.3], rough: 0.15, metal: 0.6 });
}
const V_STRUT = { layer: LAYER.oak_planks, color: [0.62, 0.5, 0.34], kind: VK.plain, rough: 0.7 };

// ---------------------------------------------------------------- biplane
VModels.biplane = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.8 }, C = { kind: VK.canvas, color: [0.78, 0.7, 0.48] };
  fus(vb, [[-3.05, 0.55, 0.55, 0.55, 1.45], [-2.4, 0.56, 0.58, 0.58, 1.45], [-1.2, 0.5, 0.55, 0.55, 1.45], [0.4, 0.44, 0.48, 0.5, 1.48], [2.0, 0.3, 0.36, 0.36, 1.55], [3.3, 0.12, 0.18, 0.16, 1.62], [3.6, 0.05, 0.08, 0.06, 1.64]], P, 14);
  // radial engine: cylinders around a crankcase behind a narrow cowling ring
  vb.lathe([[0.6, -3.05], [0.62, -3.15], [0.5, -3.2]], 18, { kind: VK.paint, py: -1, color: [0.2, 0.2, 0.19] });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; vb.cyl([Math.cos(a) * 0.42, 1.45 + Math.sin(a) * 0.42, -3.12], 0.09, 0.16, 8, { kind: VK.exhaust }, [0, 0, 0]); vb.box([Math.cos(a) * 0.5, 1.45 + Math.sin(a) * 0.5, -3.12], [0.03, 0.03, 0.08], { kind: VK.exhaust, detail: true }); }
  // two wings of doped fabric over a wooden frame, with interplane struts and bracing wires
  for (const s of [-1, 1]) {
    surf(vb, { root: [s * 0.45, 0.95, -1.35], dir: [s * Math.cos(0.04), Math.sin(0.04), 0], span: 4.3, rc: 1.45, tc: 1.3, t: 0.1, n: 4 }, C);
    surf(vb, { root: [s * 0.25, 2.55, -1.6], dir: [s, 0.02, 0], span: 4.65, rc: 1.45, tc: 1.3, sweep: 0.02, t: 0.1, n: 4 }, C);
    for (const x of [1.9, 3.85]) for (const dz of [-1.15, -0.25]) vb.tube([[s * x, 1.0 + x * 0.04, dz], [s * (x + 0.05), 2.55 + x * 0.02, dz - 0.25]], 0.03, 6, V_STRUT);
    vb.tube([[s * 1.9, 1.05, -0.8], [s * 3.9, 2.6, -1.0]], 0.006, 3, { color: [0.6, 0.6, 0.58], metal: 0.8, detail: true });
    vb.tube([[s * 3.9, 1.12, -0.8], [s * 1.9, 2.58, -1.0]], 0.006, 3, { color: [0.6, 0.6, 0.58], metal: 0.8, detail: true });
    vb.tube([[s * 0.3, 1.9, -1.4], [s * 0.35, 2.55, -1.3]], 0.025, 6, V_STRUT);
    surfMark(vb, { root: [s * 0.25, 2.55, -1.6], dir: [s, 0.02, 0], span: 4.65, rc: 1.45, tc: 1.3, sweep: 0.02, t: 0.1, n: 4 }, 3.15, 0.45, 0.95);
    vb.decal([s * 0.47, 1.5, 1.4], [s, 0.05, 0], [0, 1, 0], [0.6, 0.6], 1);
    // fixed main gear: V struts, a spreader bar and spoked wheels
    vb.tube([[s * 0.35, 0.95, -1.8], [s * 0.9, 0.42, -1.65]], 0.028, 6, { kind: VK.steel, color: [0.3, 0.3, 0.28] });
    vb.tube([[s * 0.35, 0.95, -1.1], [s * 0.9, 0.42, -1.6]], 0.028, 6, { kind: VK.steel, color: [0.3, 0.3, 0.28] });
    vb.lathe([[0.26, -0.06], [0.38, -0.05], [0.38, 0.05], [0.26, 0.06]], 16, { kind: VK.tyre, py: 1 }, [s * 0.95, 0.38, -1.6], [0, Math.PI / 2, 0]);
    vb.lathe([[0.001, -0.07], [0.27, -0.03], [0.27, 0.03], [0.001, 0.07]], 14, { kind: VK.paint, py: -1, color: [0.75, 0.72, 0.65] }, [s * 0.95, 0.38, -1.6], [0, Math.PI / 2, 0]);
  }
  vb.tube([[-0.9, 0.42, -1.62], [0.9, 0.42, -1.62]], 0.025, 6, { kind: VK.steel, color: [0.3, 0.3, 0.28] });
  vb.tube([[0, 1.2, 3.3], [0, 0.12, 3.45]], 0.025, 6, V_STRUT);           // tail skid
  for (const s of [-1, 1]) surf(vb, { root: [s * 0.1, 1.62, 2.9], dir: [s, 0, 0], span: 1.5, rc: 0.85, tc: 0.6, t: 0.08, n: 2 }, C);
  surf(vb, { root: [0, 1.75, 2.9], dir: [0, 1, 0], span: 1.0, rc: 0.9, tc: 0.6, sweep: 0.25, t: 0.08, th: [1, 0, 0], n: 2 }, C);
  vb.decal([0.06, 2.15, 3.3], [1, 0, 0], [0, 1, 0], [0.45, 0.5], 4); vb.decal([-0.06, 2.15, 3.3], [-1, 0, 0], [0, 1, 0], [0.45, 0.5], 4);
  vb.decal([0.5, 1.4, -0.3], [1, 0, 0], [0, 1, 0], [0.45, 0.32], 100 + 7); vb.decal([-0.5, 1.4, -0.3], [-1, 0, 0], [0, 1, 0], [0.45, 0.32], 100 + 7);
  // open cockpit: padded coaming, small windscreen, twin guns on the cowling
  vb.lathe([[0.36, 0], [0.38, 0.05]], 14, { layer: LAYER.leather, color: [0.3, 0.22, 0.15], kind: VK.plain }, [0, 1.98, 0.15], [-Math.PI / 2, 0, 0]);
  vb.glassQuad([[-0.22, 2.0, -0.35], [0.22, 2.0, -0.35], [0.2, 2.22, -0.25], [-0.2, 2.22, -0.25]], [0.86, 0.92, 0.95], 0.12);
  for (const s of [-1, 1]) vb.tube([[s * 0.16, 1.98, -0.6], [s * 0.16, 1.98, -2.0]], 0.025, 6, { kind: VK.steel, color: [0.12, 0.12, 0.12] });
  cockpitModel(vb, { at: [0, 1.4, 0.15], w: 0.32, panelY: 1.82, panelZ: -0.32, vmax: 250, gauges: [['speed', 250], ['alt', 600], ['rpm', 1]] });
  const prop = new VB(); propModel(prop, 2, 1.25, 0.2, { color: [0.45, 0.32, 0.2] });
  prop.lathe([[0.12, 0.05], [0.1, -0.12], [0.001, -0.2]], 10, { kind: VK.steel, color: [0.6, 0.58, 0.55] });
  const elev = new VB(); for (const s of [-1, 1]) elev.box([s * 0.85, 0, 0.12], [0.72, 0.025, 0.13], C);
  const rud = new VB(); rud.box([0, 0.45, 0.15], [0.03, 0.45, 0.16], C);
  return { vb, gear: [{ x: -0.95, y: 0.38, z: -1.6, r: 0.38 }, { x: 0.95, y: 0.38, z: -1.6, r: 0.38 }, { x: 0, y: 0.12, z: 3.45, r: 0.12, steer: 1 }], parts: { prop0: { vb: prop, at: [0, 1.45, -3.3] }, elevator: { vb: elev, at: [0, 1.62, 3.75] }, rudder: { vb: rud, at: [0, 1.75, 3.85] } } };
};

// ---------------------------------------------------------------- twin-boom fighter
VModels.twinboom = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.9 };
  const cy = 1.65;
  fus(vb, [[-4.0, 0.08, 0.1, 0.1, cy], [-3.5, 0.42, 0.45, 0.4, cy], [-2.0, 0.6, 0.58, 0.55, cy], [0.5, 0.58, 0.5, 0.55, cy], [1.6, 0.4, 0.35, 0.38, cy + 0.05], [2.2, 0.12, 0.12, 0.12, cy + 0.08]], P, 16);
  for (const s of [-1, 1]) {
    const bx = s * 2.3;
    vb.rings([[-3.7, 0.38, 0.38, 0.38, cy - 0.05], [-2.9, 0.5, 0.55, 0.5, cy - 0.05], [-0.5, 0.48, 0.5, 0.48, cy - 0.05], [2.0, 0.28, 0.3, 0.28, cy + 0.05], [5.6, 0.18, 0.2, 0.18, cy + 0.15], [6.2, 0.1, 0.12, 0.1, cy + 0.18]].map((q) => sect(q[0], q[1], q[2], q[3], q[4], 14, 2.2).map(([x, y, z]) => [x + bx, y, z])), P);
    surf(vb, { root: [bx, cy + 0.3, 4.9], dir: [0, 1, 0], span: 1.4, rc: 1.3, tc: 0.7, sweep: 0.25, t: 0.09, th: [1, 0, 0], n: 3 }, P);
    vb.decal([bx + s * 0.25, cy + 0.2, 1.0], [s, 0, 0], [0, 1, 0], [0.7, 0.7], 1);
    for (let k = 0; k < 6; k++) vb.box([bx + s * 0.5, cy + 0.15 - (k % 2) * 0.14, -2.6 + Math.floor(k / 2) * 0.24], [0.03, 0.03, 0.08], { kind: VK.exhaust, detail: true });
  }
  for (const s of [-1, 1]) surf(vb, { root: [s * 0.55, cy - 0.2, -1.6], dir: [s * Math.cos(0.03), Math.sin(0.03), 0], span: 7.4, rc: 2.5, tc: 1.1, sweep: 0.05, t: 0.12, n: 6 }, P);
  vb.box([0, cy + 0.6, 5.4], [2.35, 0.04, 0.45], P);                     // stabiliser between the booms
  const hood = []; for (let i = 0; i <= 5; i++) { const z = lerp(-2.6, -0.3, i / 5); const h = 0.5 - Math.pow(Math.abs(z + 1.4) / 1.25, 2) * 0.32; const ring = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; ring.push([Math.cos(a) * 0.45, cy + 0.42 + Math.sin(a) * Math.max(0.06, h), z]); } hood.push(ring); }
  vb.glassRings(hood, [0.86, 0.92, 0.95], 0.12, [false, false], true);
  for (let i = 0; i < 4; i++) vb.tube([[(i % 2 ? 1 : -1) * 0.14, cy + 0.12 - Math.floor(i / 2) * 0.16, -3.8], [(i % 2 ? 1 : -1) * 0.14, cy + 0.12 - Math.floor(i / 2) * 0.16, -4.3]], 0.022, 6, { kind: VK.steel, color: [0.12, 0.12, 0.12], detail: true });
  vb.tube([[0, cy - 0.12, -3.9], [0, cy - 0.12, -4.5]], 0.04, 8, { kind: VK.steel, color: [0.15, 0.15, 0.14] });
  cockpitModel(vb, { at: [0, cy - 0.05, -1.3], w: 0.4, panelY: cy + 0.35, panelZ: -2.0, vmax: 700, sight: true, horizon: true });
  vb.decal([0.6, cy - 0.1, -2.8], [1, 0, 0], [0, 1, 0], [0.5, 0.34], 100 + 42); vb.decal([-0.6, cy - 0.1, -2.8], [-1, 0, 0], [0, 1, 0], [0.5, 0.34], 100 + 42);
  const gear = new VB();
  for (const s of [-1, 1]) gearLeg(gear, s * 2.3, -0.3, 1.25, 0.36, 0.16);
  gearLeg(gear, 0, -2.9, 1.15, 0.28, 0.13);
  const parts = { gear: { vb: gear, at: [0, 0, 0] } };
  let pi = 0;
  for (const s of [-1, 1]) { const pv = new VB(); propModel(pv, 3, 1.4, 0.24, { spinner: 0.28, spinColor: [0.85, 0.83, 0.78] }); parts['prop' + pi++] = { vb: pv, at: [s * 2.3, cy - 0.05, -3.95] }; }
  return { vb, gear: [{ x: -2.3, y: 0.36, z: -0.3, r: 0.36 }, { x: 2.3, y: 0.36, z: -0.3, r: 0.36 }, { x: 0, y: 0.28, z: -2.9, r: 0.28, steer: 1 }], parts, boomX: 2.3 };
};

// ---------------------------------------------------------------- dive bomber with a rear gunner
VModels.divebomber = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.9 };
  fus(vb, [[-4.4, 0.42, 0.45, 0.45, 1.75], [-3.8, 0.52, 0.55, 0.6, 1.75], [-2.2, 0.58, 0.6, 0.68, 1.75], [0.5, 0.56, 0.55, 0.62, 1.78], [2.4, 0.38, 0.42, 0.42, 1.85], [4.2, 0.16, 0.25, 0.2, 1.92], [4.7, 0.05, 0.1, 0.08, 1.95]], P, 18);
  for (const s of [-1, 1]) {
    // gull wing: steep inner panel, flatter outer panel
    surf(vb, { root: [s * 0.45, 1.3, -1.8], dir: [s * Math.cos(-0.3), Math.sin(-0.3), 0], span: 1.8, rc: 2.4, tc: 2.2, t: 0.14, n: 2 }, P);
    surf(vb, { root: [s * 2.15, 0.78, -1.75], dir: [s * Math.cos(0.15), Math.sin(0.15), 0], span: 5.0, rc: 2.2, tc: 0.9, sweep: 0.08, t: 0.12, n: 5 }, P);
    surfMark(vb, { root: [s * 2.15, 0.78, -1.75], dir: [s * Math.cos(0.15), Math.sin(0.15), 0], span: 5.0, rc: 2.2, tc: 0.9, sweep: 0.08, t: 0.12, n: 5 }, 2.5, 0.42, 1.0);
    vb.decal([s * 0.55, 1.7, 1.8], [s, 0.08, 0], [0, 1, 0], [0.7, 0.7], 1);
    // dive brakes under the outer wing (slatted bars)
    for (let i = 0; i < 2; i++) vb.box([s * (3.2 + i * 1.4), 0.62 + i * 0.2, -1.0], [0.6, 0.04, 0.05], { kind: VK.steel, color: [0.3, 0.3, 0.28], detail: true });
    // fixed gear in teardrop spats at the gull joint
    vb.lathe([[0.001, -0.75], [0.22, -0.45], [0.26, 0.1], [0.18, 0.55], [0.001, 0.75]], 12, P, [s * 2.15, 0.45, -1.5]);
    vb.tube([[s * 2.15, 0.75, -1.5], [s * 2.15, 0.45, -1.5]], 0.1, 8, P);
    vb.lathe([[0.2, -0.05], [0.32, -0.04], [0.32, 0.04], [0.2, 0.05]], 14, { kind: VK.tyre, py: 1 }, [s * 2.15, 0.32, -1.5], [0, Math.PI / 2, 0]);
    vb.tube([[s * 2.25, 1.0, -2.6], [s * 2.25, 1.0, -2.9]], 0.02, 6, { kind: VK.steel, color: [0.12, 0.12, 0.12], detail: true });
  }
  for (const s of [-1, 1]) surf(vb, { root: [s * 0.15, 1.9, 3.55], dir: [s, 0.02, 0], span: 2.1, rc: 1.2, tc: 0.6, t: 0.1, n: 3 }, P);
  surf(vb, { root: [0, 2.15, 3.4], dir: [0, 1, 0], span: 1.4, rc: 1.4, tc: 0.7, sweep: 0.3, t: 0.1, th: [1, 0, 0], n: 3 }, P);
  vb.decal([0.07, 2.6, 4.0], [1, 0, 0], [0, 1, 0], [0.5, 0.55], 4); vb.decal([-0.07, 2.6, 4.0], [-1, 0, 0], [0, 1, 0], [0.5, 0.55], 4);
  // long greenhouse canopy for two
  const hood = []; for (let i = 0; i <= 7; i++) { const z = lerp(-1.4, 1.9, i / 7); const h = 0.5 - Math.pow(Math.max(0, (z - 1.3) / 0.6), 2) * 0.3 - Math.pow(Math.max(0, (-z - 0.9) / 0.5), 2) * 0.3; const ring = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; ring.push([Math.cos(a) * 0.44, 2.2 + Math.sin(a) * Math.max(0.06, h), z]); } hood.push(ring); }
  vb.glassRings(hood, [0.86, 0.92, 0.95], 0.12, [false, false], true);
  for (const z of [-0.9, -0.2, 0.5, 1.2]) vb.tube(hood[0].map((p, k) => [hood[0][k][0], hood[Math.round((z + 1.4) / 3.3 * 7)][k][1], z]), 0.012, 4, P);
  cockpitModel(vb, { at: [0, 1.65, -0.3], w: 0.4, panelY: 2.12, panelZ: -1.0, vmax: 600, sight: true, horizon: true });
  vb.decal([0.6, 1.5, -2.6], [1, 0, 0], [0, 1, 0], [0.5, 0.34], 100 + 63); vb.decal([-0.6, 1.5, -2.6], [-1, 0, 0], [0, 1, 0], [0.5, 0.34], 100 + 63);
  // the bomb on a swinging crutch under the belly
  vb.lathe([[0.001, -0.95], [0.16, -0.75], [0.25, -0.35], [0.25, 0.35], [0.14, 0.75], [0.07, 0.9]], 12, { kind: VK.paint, py: -1, color: [0.38, 0.4, 0.3] }, [0, 0.95, -1.4]);
  const gun = new VB(); mgModel(gun, 0.9);
  const prop = new VB(); propModel(prop, 3, 1.6, 0.27, { spinner: 0.32, spinColor: [0.2, 0.2, 0.2] });
  const elev = new VB(); for (const s of [-1, 1]) elev.box([s * 1.15, 0, 0.16], [1.0, 0.03, 0.17], P);
  return { vb, gear: [{ x: -2.15, y: 0.32, z: -1.5, r: 0.32 }, { x: 2.15, y: 0.32, z: -1.5, r: 0.32 }, { x: 0, y: 0.14, z: 4.3, r: 0.14, steer: 1 }], parts: { prop0: { vb: prop, at: [0, 1.75, -4.6] }, elevator: { vb: elev, at: [0, 1.9, 4.65] }, rgun: { vb: gun, at: [0, 2.35, 1.55] } } };
};

// ---------------------------------------------------------------- twin-engine transport
VModels.transport = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.1 };
  const cy = 2.2;
  // the nose is cut at the window sill under the flight deck glazing, so the pilots see out
  fusSill(vb, [[-8.0, 0.25, 0.3, 0.3, cy - 0.2], [-7.4, 0.95, 1.0, 1.0, cy - 0.05], [-6.0, 1.3, 1.35, 1.25, cy]], P, 20, cy + 0.4);
  fus(vb, [[-6.0, 1.3, 1.35, 1.25, cy], [3.0, 1.3, 1.35, 1.25, cy], [6.5, 0.8, 0.9, 0.6, cy + 0.35], [9.5, 0.3, 0.35, 0.25, cy + 0.8], [10.1, 0.12, 0.15, 0.1, cy + 0.9]], P, 20);
  for (const s of [-1, 1]) {
    surf(vb, { root: [s * 0.9, cy + 1.05, -2.4], dir: [s * Math.cos(0.05), Math.sin(0.05), 0], span: 11.2, rc: 3.6, tc: 1.4, sweep: 0.08, t: 0.15, n: 6 }, P);
    surfMark(vb, { root: [s * 0.9, cy + 1.05, -2.4], dir: [s * Math.cos(0.05), Math.sin(0.05), 0], span: 11.2, rc: 3.6, tc: 1.4, sweep: 0.08, t: 0.15, n: 6 }, 7.1, 0.42, 1.6);
    const nx = s * 4.0, ny = cy + 0.9;
    vb.rings([[-3.9, 0.62, 0.62, 0.62, ny], [-3.2, 0.7, 0.72, 0.75, ny], [-0.6, 0.62, 0.62, 0.7, ny - 0.1], [1.4, 0.25, 0.3, 0.3, ny - 0.1]].map((q) => sect(q[0], q[1], q[2], q[3], q[4], 14, 2.2).map(([x, y, z]) => [x + nx, y, z])), P);
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; vb.box([nx + Math.cos(a) * 0.5, ny + Math.sin(a) * 0.5, -3.7], [0.04, 0.04, 0.1], { kind: VK.exhaust, detail: true }); }
    // windows down each side, a cargo door on the left
    for (let i = 0; i < 7; i++) vb.box([s * 1.33, cy + 0.35, -4.4 + i * 1.15], [0.02, 0.2, 0.25], { kind: VK.darkglass, detail: true });
    vb.decal([s * 1.36, cy - 0.15, 4.2], [s, 0, 0], [0, 1, 0], [1.1, 1.1], 1);
    vb.decal([s * 1.37, cy + 0.1, -1.4], [s, 0, 0], [0, 1, 0], [1.1, 0.75], 100 + 57);
    // main gear legs under the nacelles
    vb.tube([[nx, ny - 0.5, -1.6], [nx, 0.62, -1.6]], 0.09, 8, { kind: VK.steel, color: [0.5, 0.5, 0.48] });
    vb.lathe([[0.38, -0.16], [0.62, -0.14], [0.62, 0.14], [0.38, 0.16]], 16, { kind: VK.tyre, py: 1 }, [nx, 0.62, -1.6], [0, Math.PI / 2, 0]);
  }
  vb.box([-1.34, cy - 0.2, 3.6], [0.02, 0.85, 0.75], { kind: VK.paint, py: 0.4 });
  for (const s of [-1, 1]) surf(vb, { root: [s * 0.3, cy + 0.9, 7.6], dir: [s, 0.02, 0], span: 4.4, rc: 2.4, tc: 1.1, sweep: 0.2, t: 0.1, n: 3 }, P);
  surf(vb, { root: [0, cy + 1.1, 6.8], dir: [0, 1, 0], span: 3.4, rc: 3.0, tc: 1.3, sweep: 0.45, t: 0.1, th: [1, 0, 0], n: 3 }, P);
  vb.decal([0.13, cy + 3.0, 8.6], [1, 0, 0], [0, 1, 0], [1.0, 0.7], 100 + 57); vb.decal([-0.13, cy + 3.0, 8.6], [-1, 0, 0], [0, 1, 0], [1.0, 0.7], 100 + 57);
  const deck = []; for (let i = 0; i <= 3; i++) { const z = lerp(-7.45, -6.0, i / 3), k0 = i / 3; const ring = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; ring.push([Math.cos(a) * lerp(0.9, 1.3, Math.sqrt(k0)), cy + 0.4 + Math.sin(a) * lerp(0.55, 0.95, Math.sqrt(k0)), z]); } deck.push(ring); }
  for (const s of [-1, 1]) vb.tube([[s * 0.9, cy + 0.42, -7.45], [s * 1.3, cy + 0.42, -6.0]], 0.035, 6, { kind: VK.paint, py: -1, color: [0.14, 0.15, 0.13] });
  vb.glassRings(deck, [0.8, 0.88, 0.9], 0.2, [false, false], true);
  cockpitModel(vb, { at: [-0.45, cy - 0.2, -6.4], w: 0.9, panelY: cy + 0.35, panelZ: -7.1, vmax: 400, horizon: true });
  vb.box([0, cy - 1.0, -0.5], [1.05, 0.04, 5.0], { kind: VK.interior });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) vb.bbox([s * 0.85, cy - 0.7, -4.0 + i * 1.3], [0.22, 0.05, 0.25], 0.04, { kind: VK.canvas, color: [0.42, 0.4, 0.3] });
  vb.tube([[0, cy - 0.6, 9.0], [0, 0.25, 9.1]], 0.05, 6, { kind: VK.steel, color: [0.5, 0.5, 0.48] });
  vb.lathe([[0.15, -0.06], [0.25, -0.06], [0.25, 0.06], [0.15, 0.06]], 12, { kind: VK.tyre, py: 1 }, [0, 0.25, 9.1], [0, Math.PI / 2, 0]);
  const parts = {}; let pi = 0;
  for (const s of [-1, 1]) { const pv = new VB(); propModel(pv, 3, 1.8, 0.3, { spinner: 0.32, spinColor: [0.75, 0.75, 0.72] }); parts['prop' + pi++] = { vb: pv, at: [s * 4.0, cy + 0.9, -4.15] }; }
  const elev = new VB(); for (const s of [-1, 1]) elev.box([s * 2.0, 0, 0.3], [1.8, 0.03, 0.32], P);
  parts.elevator = { vb: elev, at: [0, cy + 0.95, 9.9] };
  return { vb, gear: [{ x: -4.0, y: 0.62, z: -1.6, r: 0.62 }, { x: 4.0, y: 0.62, z: -1.6, r: 0.62 }, { x: 0, y: 0.25, z: 9.1, r: 0.25, steer: 1 }], parts };
};

// ---------------------------------------------------------------- heavy tank
VModels.heavytank = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.8 };
  const H = 0.6;
  vb.rings([sect(-3.6, 1.2, 0.4, 0.2, H + 0.6, 8, 1.1), sect(-3.3, 1.35, 0.55, 0.3, H + 0.65, 8, 1.1), sect(3.2, 1.35, 0.55, 0.3, H + 0.65, 8, 1.1), sect(3.55, 1.25, 0.5, 0.2, H + 0.65, 8, 1.1)], P);
  // a slab-sided upper hull with a steep stepped glacis
  vb.bbox([0, H + 1.25, 0.2], [1.7, 0.32, 3.2], 0.08, P);
  vb.rings([[[-1.7, H + 0.95, -3.0], [1.7, H + 0.95, -3.0], [1.7, H + 1.57, -2.3], [-1.7, H + 1.57, -2.3]], [[-1.7, H + 0.95, -3.62], [1.7, H + 0.95, -3.62], [1.7, H + 1.57, -2.32], [-1.7, H + 1.57, -2.32]]], P);
  for (const s of [-1, 1]) {
    vb.box([s * 1.75, H + 1.58, 0], [0.32, 0.03, 3.6], { kind: VK.paint, py: 0.6 });
    for (let i = 0; i < 5; i++) vb.box([s * 1.8, H + 1.0, -2.6 + i * 1.3], [0.06, 0.4, 0.55], { kind: VK.paint, py: 0.5 });    // side skirt plates
    vb.decal([s * 1.71, H + 1.3, 1.0], [s, 0, 0], [0, 1, 0], [0.6, 0.6], 1);
    vb.tube([[s * 0.7, H + 1.6, 3.2], [s * 0.7, H + 1.8, 3.4]], 0.09, 8, { kind: VK.exhaust });
    vb.lathe([[0.1, 0], [0.11, 0.03], [0.001, 0.05]], 12, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 14 }, [s * 1.1, H + 1.4, -3.05], [0.6, Math.PI, 0]);
  }
  for (let i = 0; i < 6; i++) vb.box([0, H + 1.58, 1.8 + i * 0.25], [1.0, 0.02, 0.06], { color: [0.05, 0.05, 0.05], detail: true });
  const wheels = [];
  for (const s of [-1, 1]) wheels.push(...vRunningGear(vb, { tx: s * 1.5, H, n: 7, z0: -2.7, z1: 2.7, r: 0.42, half: 0.3, s }));
  const tur = new VB();
  tur.bbox([0, 0.45, 0.2], [1.25, 0.45, 1.55], 0.18, P);
  tur.rings([[[-1.25, 0.05, -1.35], [1.25, 0.05, -1.35], [1.0, 0.85, -1.15], [-1.0, 0.85, -1.15]], [[-1.25, 0.05, -1.6], [1.25, 0.05, -1.6], [1.0, 0.85, -1.4], [-1.0, 0.85, -1.4]]], P);
  tur.lathe([[0.34, 0], [0.34, 0.2], [0.28, 0.28], [0.001, 0.3]], 14, P, [0.5, 0.9, 0.5], [-Math.PI / 2, 0, 0]);
  tur.box([-0.5, 0.92, 0.7], [0.28, 0.04, 0.28], { kind: VK.paint, py: 0.3 });
  tur.box([0, 0.5, 1.9], [0.9, 0.3, 0.2], { kind: VK.paint, py: 0.4 });
  tur.decal([1.26, 0.45, 0.4], [1, 0, 0], [0, 1, 0], [0.55, 0.38], 100 + 9); tur.decal([-1.26, 0.45, 0.4], [-1, 0, 0], [0, 1, 0], [0.55, 0.38], 100 + 9);
  tur.tube([[0.8, 0.9, 1.4], [0.9, 2.0, 1.5]], 0.008, 4, { color: [0.1, 0.1, 0.1], detail: true });
  const gun = new VB(); gun.bbox([0, 0, 0], [0.5, 0.35, 0.25], 0.08, P); vGunTube(gun, 5.0, 0.1);
  gun.cyl([0.32, 0.05, -0.4], 0.025, 0.4, 8, { kind: VK.steel, color: [0.15, 0.15, 0.14] });
  return { vb, wheels, tracked: true, parts: { turret: { vb: tur, at: [0, H + 1.58, -0.3] }, gun: { vb: gun, at: [0, 0.48, -1.65], parent: 'turret' } } };
};

// ---------------------------------------------------------------- modern main battle tank: low wedge hull, angular turret, long smoothbore
VModels.mbt = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.2 };
  const H = 0.55;
  vb.rings([[[-1.3, H + 0.3, -3.9], [1.3, H + 0.3, -3.9], [1.3, H + 0.7, -4.3], [-1.3, H + 0.7, -4.3]], [[-1.3, H + 0.2, -3.2], [1.3, H + 0.2, -3.2], [1.3, H + 1.0, -4.0], [-1.3, H + 1.0, -4.0]]], P);
  vb.bbox([0, H + 0.75, 0.2], [1.75, 0.28, 3.85], 0.06, P);
  vb.rings([[[-1.75, H + 0.5, -3.65], [1.75, H + 0.5, -3.65], [1.75, H + 1.03, -2.0], [-1.75, H + 1.03, -2.0]], [[-1.75, H + 0.5, -3.66], [1.75, H + 0.5, -3.66], [1.75, H + 1.03, -2.01], [-1.75, H + 1.03, -2.01]]], P);
  for (const s of [-1, 1]) {
    vb.box([s * 1.8, H + 0.62, -0.1], [0.06, 0.42, 3.7], { kind: VK.paint, py: 1.0 });    // side skirts
    vb.lathe([[0.1, 0], [0.11, 0.03], [0.001, 0.05]], 12, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 14 }, [s * 1.3, H + 0.95, -3.55], [0.6, Math.PI, 0]);
    vb.decal([s * 1.865, H + 0.7, 1.4], [s, 0, 0], [0, 1, 0], [0.6, 0.6], 1);
  }
  for (let i = 0; i < 7; i++) vb.box([0, H + 1.04, 2.2 + i * 0.22], [1.2, 0.015, 0.05], { color: [0.05, 0.05, 0.05], detail: true });
  const wheels = [];
  for (const s of [-1, 1]) wheels.push(...vRunningGear(vb, { tx: s * 1.45, H, n: 7, z0: -2.8, z1: 2.8, r: 0.38, half: 0.3, s }));
  const tur = new VB();
  // faceted turret: a low wide lozenge with a sharp nose
  const tr = (z, w, h) => [[-w, 0, z], [w, 0, z], [w * 0.92, h, z], [-w * 0.92, h, z]];
  tur.rings([tr(-2.2, 0.6, 0.55), tr(-1.4, 1.55, 0.65), tr(1.4, 1.65, 0.62), tr(2.0, 1.5, 0.55)], P);
  tur.box([0, 0.66, 0.4], [1.2, 0.02, 1.1], { kind: VK.paint, py: 0.8 });
  tur.bbox([0.7, 0.85, 0.3], [0.22, 0.18, 0.28], 0.05, P);                                     // commander sight
  tur.box([0.7, 0.88, 0.0], [0.16, 0.1, 0.02], { kind: VK.darkglass });
  tur.bbox([-0.75, 0.82, -0.6], [0.2, 0.12, 0.2], 0.04, P);
  tur.box([-0.75, 0.83, -0.81], [0.14, 0.06, 0.02], { kind: VK.darkglass });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) tur.cyl([s * 1.45, 0.45, -0.8 + i * 0.18], 0.06, 0.25, 8, { kind: VK.paint, py: -1 }, [0.6, 0, 0]);   // smoke dischargers
  tur.box([0, 0.35, 2.05], [1.3, 0.3, 0.12], { kind: VK.paint, py: 0.5 });
  tur.tube([[-1.0, 0.65, 1.6], [-1.05, 2.4, 1.65]], 0.01, 4, { color: [0.1, 0.1, 0.1], detail: true });
  tur.decal([1.6, 0.35, 0.6], [1, 0, 0], [0, 1, 0], [0.55, 0.38], 100 + 81); tur.decal([-1.6, 0.35, 0.6], [-1, 0, 0], [0, 1, 0], [0.55, 0.38], 100 + 81);
  const gun = new VB(); gun.bbox([0, 0, 0], [0.42, 0.28, 0.25], 0.05, P); vGunTube(gun, 5.6, 0.085, { sleeve: true, brake: false });
  gun.cyl([0.3, 0.05, -0.4], 0.025, 0.4, 8, { kind: VK.steel, color: [0.15, 0.15, 0.14] });
  return { vb, wheels, tracked: true, parts: { turret: { vb: tur, at: [0, H + 1.05, 0.0] }, gun: { vb: gun, at: [0, 0.32, -2.15], parent: 'turret' } } };
};

// ---------------------------------------------------------------- self-propelled gun: an open casemate with a big howitzer
VModels.artillery = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.8 };
  const H = 0.55;
  vb.rings([sect(-3.0, 1.15, 0.35, 0.2, H + 0.55, 8, 1.1), sect(-2.7, 1.25, 0.5, 0.3, H + 0.6, 8, 1.1), sect(2.6, 1.25, 0.5, 0.3, H + 0.6, 8, 1.1), sect(2.95, 1.15, 0.45, 0.2, H + 0.6, 8, 1.1)], P);
  // front superstructure with a sloped glacis, track guards, a recoil spade folded up at the rear
  const rc = (z, y0, y1, w = 1.5) => [[-w, y0, z], [w, y0, z], [w, y1, z], [-w, y1, z]];
  vb.rings([rc(-2.95, H + 0.83, H + 0.96, 1.42), rc(-2.05, H + 0.83, H + 1.27), rc(0.1, H + 0.83, H + 1.27)], P);
  for (const s of [-1, 1]) {
    vb.box([s * 1.45, H + 1.1, 0], [0.28, 0.02, 2.95], { kind: VK.paint, py: 0.5 });
    for (let i = 0; i < 3; i++) vb.bbox([s * 1.6, H + 1.2, -2.2 + i * 0.75], [0.12, 0.08, 0.3], 0.03, { kind: VK.paint, py: 0.3, detail: true });   // stowage bins
  }
  vb.box([0, H + 0.75, 3.05], [0.95, 0.32, 0.04], { kind: VK.steel, color: [0.25, 0.25, 0.23] }, [[1, 0, 0], [0, 0.94, 0.34], [0, -0.34, 0.94]]);
  for (let k = 0; k < 4; k++) vb.box([-0.66 + k * 0.44, H + 0.48, 3.12], [0.03, 0.08, 0.06], { kind: VK.steel, color: [0.2, 0.2, 0.19], detail: true });
  // open-topped fighting compartment at the rear: armour plates leaning in, with rolled top edges
  for (const s of [-1, 1]) { const c = Math.cos(0.1), sn = Math.sin(0.1); vb.box([s * 1.46, H + 1.65, 0.9], [0.04, 0.6, 1.9], { kind: VK.paint, py: 0.6 }, [[c, s * sn, 0], [-s * sn, c, 0], [0, 0, 1]]); vb.tube([[s * 1.4, H + 2.25, -1.0], [s * 1.4, H + 2.25, 2.8]], 0.035, 6, { kind: VK.paint, py: -1 }); vb.decal([s * 1.53, H + 1.6, 0.6], [s, 0, 0], [0, 1, 0], [0.6, 0.6], 1); }
  vb.box([0, H + 1.65, 2.78], [1.5, 0.6, 0.04], { kind: VK.paint, py: 0.6 });
  vb.box([0, H + 1.2, 0.9], [1.45, 0.03, 1.85], { kind: VK.deck, color: [0.55, 0.46, 0.34] });
  for (let i = 0; i < 6; i++) vb.cyl([-1.1 + (i % 3) * 0.12, H + 1.5, 2.4 - Math.floor(i / 3) * 0.3], 0.07, 0.6, 8, { kind: VK.steel, color: [0.62, 0.5, 0.25] }, [-Math.PI / 2, 0, 0]);   // shells in the rack
  for (const s of [-1, 1]) vb.lathe([[0.1, 0], [0.11, 0.03], [0.001, 0.05]], 12, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 14 }, [s * 0.95, H + 1.2, -2.85], [0.6, Math.PI, 0]);
  const wheels = [];
  for (const s of [-1, 1]) wheels.push(...vRunningGear(vb, { tx: s * 1.4, H, n: 6, z0: -2.15, z1: 2.15, r: 0.36, half: 0.24, s }));
  // the gun shield traverses a little; the barrel elevates high
  const mount = new VB();
  for (const s of [-1, 1]) { const c = Math.cos(0.28), sn = Math.sin(0.28); mount.box([s * 0.66, 0.5, 0.08], [0.66, 0.55, 0.05], { kind: VK.paint, py: 0.6 }, [[c, 0, s * sn], [0, 1, 0], [-s * sn, 0, c]]); }   // angled gun shield, wings swept back
  mount.box([0, 1.07, 0.02], [0.3, 0.02, 0.06], { kind: VK.paint, py: -1 });
  mount.box([0, 0.2, 0.4], [0.4, 0.25, 0.4], { kind: VK.paint, py: 0.4 });
  const gun = new VB(); gun.bbox([0, 0, 0.3], [0.32, 0.3, 0.6], 0.06, P); vGunTube(gun, 4.2, 0.13);
  gun.cyl([0, 0.3, 0.2], 0.08, 1.2, 10, { kind: VK.steel, color: [0.3, 0.3, 0.28] });     // recuperator
  return { vb, wheels, tracked: true, parts: { mount: { vb: mount, at: [0, H + 1.2, -0.1] }, gun: { vb: gun, at: [0, 0.6, -0.2], parent: 'mount' } } };
};

// ---------------------------------------------------------------- half-track: wheels in front, tracks behind, an open armoured body
VModels.halftrack = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.7 };
  const H = 0.55;
  vb.bbox([0, H + 0.55, -2.15], [0.72, 0.32, 0.75], 0.05, P);                 // bonnet
  vb.box([0, H + 0.45, -2.92], [0.72, 0.35, 0.04], { kind: VK.paint, py: 0.3 });
  for (let i = -4; i <= 4; i++) vb.box([i * 0.15, H + 0.45, -2.97], [0.04, 0.28, 0.012], { color: [0.05, 0.05, 0.05], detail: true });
  vb.tube([[-0.95, H + 0.15, -3.05], [0.95, H + 0.15, -3.05]], 0.08, 8, { kind: VK.steel, color: [0.25, 0.25, 0.24] });   // bumper roller
  for (const s of [-1, 1]) {
    fenderArc(vb, s * 0.92, 0.45, -2.0, 0.56, 0.17, 0.2, 2.75, { kind: VK.paint, py: 0.4 }, 0.03);   // curved mudguards
    vb.box([s * 0.9, H + 0.42, -1.05], [0.15, 0.02, 0.55], { kind: VK.steel, color: [0.22, 0.22, 0.2] });   // running board
    vb.lathe([[0.1, 0], [0.11, 0.03], [0.001, 0.05]], 12, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 14 }, [s * 0.55, H + 0.9, -2.9], [0, Math.PI, 0]);
  }
  // the open body with sloped armour sides
  // the open body: armour plates sloping in, a rear door, benches inside and a floor you can see into
  const tilt = (sx) => [[Math.cos(0.08), sx * Math.sin(0.08), 0], [-sx * Math.sin(0.08), Math.cos(0.08), 0], [0, 0, 1]];
  for (const s of [-1, 1]) {
    vb.box([s * 1.0, H + 0.9, 0.5], [0.035, 0.56, 1.92], P, tilt(-s));
    vb.box([s * 0.98, H + 1.47, 0.5], [0.06, 0.025, 1.92], { kind: VK.paint, py: -1 });                 // rolled top edge
    vb.box([s * 0.7, H + 0.72, 0.6], [0.2, 0.04, 1.6], { kind: VK.interior });                          // benches
    vb.box([s * 0.88, H + 0.95, 0.6], [0.03, 0.22, 1.6], { layer: LAYER.leather, color: [0.3, 0.25, 0.18], kind: VK.plain });
    for (let i = 0; i < 5; i++) vb.box([s * 1.04, H + 0.9, -0.9 + i * 0.7], [0.012, 0.5, 0.012], { kind: VK.paint, py: -1, detail: true });   // plate joints
  }
  vb.box([0, H + 0.9, -1.4], [1.0, 0.56, 0.035], P);                                                       // front bulkhead
  vb.box([0, H + 0.9, 2.42], [1.0, 0.56, 0.035], P);                                                       // rear plate with a door
  vb.box([0, H + 0.85, 2.46], [0.4, 0.45, 0.012], { kind: VK.paint, py: -1 });
  vb.box([0.3, H + 0.85, 2.48], [0.03, 0.06, 0.02], { kind: VK.steel, color: [0.25, 0.25, 0.24], detail: true });
  vb.box([0, H + 0.36, 0.5], [0.98, 0.03, 1.92], { kind: VK.interior });                                   // the floor inside
  vb.box([0, H + 0.33, 0.5], [1.02, 0.04, 1.95], P);                                                       // the hull bottom
  for (let i = 0; i < 3; i++) vb.bbox([-0.6 + i * 0.6, H + 0.5, 2.15], [0.18, 0.12, 0.15], 0.03, { kind: VK.paint, py: -1, color: [0.38, 0.4, 0.3] });   // ammo boxes
  vb.glassQuad([[-0.7, H + 1.45, -1.42], [0.7, H + 1.45, -1.42], [0.65, H + 1.85, -1.5], [-0.65, H + 1.85, -1.5]], [0.82, 0.88, 0.9], 0.2);
  for (const s of [-1, 1]) { vb.decal([s * 1.04, H + 0.95, 0.8], [s, 0.05, 0], [0, 1, 0], [0.6, 0.6], 1); vb.decal([s * 1.03, H + 0.95, -0.6], [s, 0.05, 0], [0, 1, 0], [0.45, 0.32], 100 + 33); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) vb.bbox([s * 0.65, H + 1.75, 0.0 + i * 0.75], [0.22, 0.05, 0.25], 0.04, { kind: VK.canvas, color: [0.42, 0.4, 0.3] });
  vb.lathe([[0.5, 0], [0.55, 0.06]], 16, { kind: VK.steel, color: [0.25, 0.25, 0.24] }, [0, H + 1.95, 1.7], [-Math.PI / 2, 0, 0]);   // gun ring
  // the rear track units (visual) and hidden physics wheels under them
  const wheels = [{ x: -0.9, y: 0.45, z: -2.0, r: 0.45, steer: 1, drive: 0 }, { x: 0.9, y: 0.45, z: -2.0, r: 0.45, steer: 1, drive: 0 }];
  for (const s of [-1, 1]) for (const w of vRunningGear(vb, { tx: s * 0.95, H: 0.28, n: 4, z0: 0.0, z1: 2.0, r: 0.3, half: 0.17, s })) wheels.push(Object.assign(w, { hidden: true, drive: 1, side: s }));
  const gun = new VB(); mgModel(gun, 1.0);
  return { vb, wheels, wheelR: 0.45, wheelW: 0.26, parts: { gun: { vb: gun, at: [0, H + 2.05, 1.7] } } };
};

// ---------------------------------------------------------------- destroyer
VModels.destroyer = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.6 };
  const L = 48, B = 3.1, D = 2.6;    // half beam, hull depth above the keel line
  // hull: rings from bow to stern, a sharp raked bow and a transom stern
  const st = [];
  for (let i = 0; i <= 12; i++) {
    const k = i / 12, z = lerp(-L / 2, L / 2, k);
    const bowK = Math.min(1, k / 0.22), w = B * (k < 0.22 ? Math.sin(bowK * Math.PI / 2) * 0.96 + 0.04 : k > 0.92 ? 1 - (k - 0.92) * 1.5 : 1);
    const sheer = k < 0.25 ? (0.25 - k) * 4 * 1.1 : 0;
    const ring = [[-w, D + sheer, z], [-w * 0.98, 1.2, z], [-w * 0.75, 0.25, z], [0, 0, z], [w * 0.75, 0.25, z], [w * 0.98, 1.2, z], [w, D + sheer, z]];
    if (i === 0) for (const p of ring) { p[0] *= 0.02; p[2] -= (D + sheer - p[1]) * 0.35; }
    st.push(ring);
  }
  vb._wrap((mb) => loftRings(mb, st, { color: [1, 1, 1] }, [false, true]), P);
  // deck
  const deckR = st.map((r) => [r[0], r[6], [r[6][0], r[6][1] + 0.01, r[6][2]], [r[0][0], r[0][1] + 0.01, r[0][2]]]);
  void deckR;
  for (let i = 0; i < 12; i++) { const a = st[i], b = st[i + 1]; vb._wrap((mb) => mb.quad([[a[0][0], a[0][1] + 0.02, a[0][2]], [b[0][0], b[0][1] + 0.02, b[0][2]], [b[6][0], b[6][1] + 0.02, b[6][2]], [a[6][0], a[6][1] + 0.02, a[6][2]]], [[0, 0], [0, 1], [1, 1], [1, 0]], { color: [0.55, 0.47, 0.36] }, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]), { kind: VK.deck }); }
  // superstructure: bridge, funnels, masts, lifeboats, rails
  vb.bbox([0, D + 1.4, -6.5], [2.2, 1.4, 3.0], 0.12, P);
  vb.bbox([0, D + 3.4, -7.3], [1.7, 0.6, 1.6], 0.1, P);
  for (let i = 0; i < 6; i++) vb.box([-1.3 + i * 0.52, D + 3.55, -8.92], [0.2, 0.2, 0.02], { kind: VK.darkglass, detail: true });
  vb.bbox([0, D + 1.1, 4.5], [1.8, 1.1, 4.5], 0.1, P);
  for (const z of [0.5, 6.0]) { vb.lathe([[1.0, 0], [1.0, 3.6], [0.95, 3.75]], 16, { kind: VK.paint, py: -1 }, [0, D + 2.0, z], [-Math.PI / 2, 0, 0]); vb.lathe([[0.95, 3.75], [0.7, 3.8]], 16, { color: [0.05, 0.05, 0.05] }, [0, D + 2.0, z], [-Math.PI / 2, 0, 0]); }
  vb.tube([[0, D + 4.0, -5.8], [0, D + 11.5, -5.4]], 0.14, 8, { kind: VK.paint, py: -1 });
  vb.tube([[-1.8, D + 9.0, -5.5], [1.8, D + 9.0, -5.5]], 0.07, 6, { kind: VK.paint, py: -1 });
  vb.tube([[0, D + 2.2, 11.5], [0, D + 7.5, 11.8]], 0.1, 8, { kind: VK.paint, py: -1 });
  for (const s of [-1, 1]) { vb.lathe([[0.001, -2.2], [0.45, -1.6], [0.5, 0], [0.45, 1.6], [0.001, 2.2]], 10, { kind: VK.paint, py: -1, color: [0.9, 0.9, 0.86] }, [s * 2.6, D + 1.8, 3.5]); vb.decal([s * 3.12, D - 0.6, -18], [s, 0, 0], [0, 1, 0], [2.0, 1.4], 100 + 47); }
  for (const s of [-1, 1]) vb.tube([[s * 3.0, D + 0.55, -20], [s * 3.0, D + 0.55, 22]], 0.025, 4, { kind: VK.steel, color: [0.6, 0.6, 0.58], detail: true });
  vb.decal([0, D + 1.4, 23.98], [0, 0, 1], [0, 1, 0], [1.6, 1.6], 1);
  // gun turrets fore and aft, an anti-aircraft mount amidships
  const mkTurret = () => { const t = new VB(); t.bbox([0, 0.7, 0.3], [1.4, 0.7, 1.7], 0.3, P); t.lathe([[1.6, 0], [1.6, 0.15]], 20, { kind: VK.paint, py: -1 }, [0, 0, 0], [-Math.PI / 2, 0, 0]); return t; };
  const mkGuns = () => { const g = new VB(); for (const s of [-1, 1]) { g.cyl([s * 0.45, 0, -0.2], 0.22, 0.6, 10, { kind: VK.paint, py: -1 }); g.lathe([[0.12, -0.3], [0.1, -4.3], [0.12, -4.4], [0.08, -4.45]], 10, { kind: VK.paint, py: -1 }, [s * 0.45, 0, 0]); } return g; };
  const aa = new VB(); aa.box([0, 0.35, 0], [0.5, 0.35, 0.5], { kind: VK.paint, py: 0.3 }); aa.box([0, 0.6, 0.45], [0.6, 0.25, 0.04], { kind: VK.paint, py: 0.3 });
  const aaGuns = new VB(); for (const s of [-1, 1]) aaGuns.cyl([s * 0.18, 0, -0.9], 0.04, 1.8, 8, { kind: VK.steel, color: [0.15, 0.15, 0.14] });
  return {
    vb, hull: { len: L, beam: B * 2, draft: 1.5, deckY: D },
    parts: { turretF: { vb: mkTurret(), at: [0, D + 0.1, -14] }, gunsF: { vb: mkGuns(), at: [0, 0.75, -1.4], parent: 'turretF' }, turretR: { vb: mkTurret(), at: [0, D + 0.1, 15.5] }, gunsR: { vb: mkGuns(), at: [0, 0.75, -1.4], parent: 'turretR' }, aa: { vb: aa, at: [0, D + 2.25, 2.8] }, aaGuns: { vb: aaGuns, at: [0, 0.6, 0], parent: 'aa' } },
  };
};

// ---------------------------------------------------------------- airship
VModels.blimp = () => {
  const vb = new VB();
  const E = { kind: VK.canvas, color: [0.78, 0.76, 0.7] };
  // envelope: a long ellipsoid of revolution along Z
  const prof = []; for (let i = 0; i <= 14; i++) { const t = i / 14, z = lerp(-15, 15, t); const r = 5.0 * Math.pow(Math.max(0, 1 - Math.pow((z + 1.5) / (z < -1.5 ? 13.5 : 16.5), 2)), 0.5); prof.push([Math.max(0.05, r), z]); }
  vb.lathe(prof, 24, E, [0, 9.5, 0]);
  for (const z of [-8, -2, 4, 10]) { const r = 5.0 * Math.sqrt(Math.max(0, 1 - Math.pow((z + 1.5) / (z < -1.5 ? 13.5 : 16.5), 2))); vb.lathe([[r + 0.02, z - 0.08], [r + 0.02, z + 0.08]], 24, { kind: VK.paint, py: -1, color: [0.6, 0.15, 0.1] }, [0, 9.5, 0]); }
  // cruciform tail fins
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; surf(vb, { root: [Math.cos(a) * 2.3, 9.5 + Math.sin(a) * 2.3, 9.5], dir: [Math.cos(a), Math.sin(a), 0], span: 3.0, rc: 4.2, tc: 2.4, sweep: 0.5, t: 0.08, th: [-Math.sin(a), Math.cos(a), 0], n: 2 }, { kind: VK.paint, py: 0.8, color: [0.62, 0.17, 0.12] }); }
  vb.decal([5.02, 9.8, -4], [1, 0, 0], [0, 1, 0], [3.2, 3.2], 1); vb.decal([-5.02, 9.8, -4], [-1, 0, 0], [0, 1, 0], [3.2, 3.2], 1);
  // gondola with windows and two engine pods on outriggers
  vb.bbox([0, 3.2, -2.0], [1.0, 0.8, 3.2], 0.25, { kind: VK.paint, py: 0.6, color: [0.85, 0.84, 0.8] });
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) vb.box([s * 1.0, 3.4, -4.4 + i * 1.1], [0.02, 0.28, 0.32], { kind: VK.darkglass, detail: true });
  vb.glassQuad([[-0.8, 3.0, -5.21], [0.8, 3.0, -5.21], [0.7, 3.8, -5.0], [-0.7, 3.8, -5.0]], [0.82, 0.88, 0.9], 0.2);
  for (const s of [-1, 1]) {
    vb.tube([[s * 0.9, 3.6, -0.5], [s * 3.0, 3.8, -0.5]], 0.07, 6, { kind: VK.steel, color: [0.4, 0.4, 0.38] });
    vb.lathe([[0.001, -1.1], [0.35, -0.8], [0.4, 0.4], [0.2, 1.0]], 12, { kind: VK.paint, py: -1, color: [0.3, 0.3, 0.3] }, [s * 3.2, 3.8, -0.5]);
    for (const z of [-4.0, 0]) vb.tube([[s * 0.8, 4.0, z - 2], [s * 2.5, 5.5, z - 2]], 0.012, 3, { color: [0.3, 0.3, 0.28], detail: true });
  }
  cockpitModel(vb, { at: [0, 2.6, -4.3], w: 0.6, panelY: 3.2, panelZ: -4.95, vmax: 150, gauges: [['speed', 150], ['alt', 1000], ['rpm', 1]] });
  vb.box([0, 2.45, -2.0], [0.9, 0.03, 3.0], { kind: VK.interior });
  const parts = {};
  let pi = 0; for (const s of [-1, 1]) { const pv = new VB(); propModel(pv, 3, 0.9, 0.18, {}); parts['prop' + pi++] = { vb: pv, at: [s * 3.2, 3.8, 0.55] }; }
  const rud = new VB(); rud.box([0, 1.2, 0.5], [0.04, 1.2, 0.55], { kind: VK.paint, py: 0.6, color: [0.62, 0.17, 0.12] });
  parts.rudder = { vb: rud, at: [0, 11.6, 14.0] };
  return { vb, gear: [{ x: 0, y: 0.15, z: -3.8, r: 0.15 }, { x: -0.7, y: 0.15, z: 0.6, r: 0.15 }, { x: 0.7, y: 0.15, z: 0.6, r: 0.15 }], parts, skids: true };
};

// ---------------------------------------------------------------- hot air balloon
VModels.balloon = () => {
  const vb = new VB();
  // envelope in vertical gores of bright colours
  const cols = [[0.85, 0.25, 0.12], [0.95, 0.75, 0.15], [0.15, 0.42, 0.75], [0.95, 0.92, 0.85]];
  const R = 6.6, base = 6.2, top = 21.5, seg = 24;
  const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12; const y = lerp(base, top, t); const r = t < 0.25 ? lerp(1.4, R * 0.9, Math.sin(t / 0.25 * Math.PI / 2)) : R * Math.sqrt(Math.max(0.0001, 1 - Math.pow((t - 0.62) / 0.4, 2))); prof.push([Math.max(0.05, r), y]); }
  for (let g = 0; g < seg; g++) {
    const a0 = (g / seg) * Math.PI * 2, a1 = ((g + 1) / seg) * Math.PI * 2;
    const rings = prof.map(([r, y]) => { const ring = []; for (let k = 0; k <= 2; k++) { const a = lerp(a0, a1, k / 2); ring.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return ring; });
    vb._wrap((mb) => loftRings(mb, rings, { color: cols[g % 4], open: true }, [false, false]), { kind: VK.canvas });
  }
  vb.lathe([[0.4, top - 0.05], [0.001, top + 0.05]], 12, { kind: VK.canvas, color: cols[3] }, [0, 0, 0], [-Math.PI / 2, 0, 0].map((x) => x));
  // the burner frame and wicker basket
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; vb.tube([[Math.cos(a) * 0.65, 1.15, Math.sin(a) * 0.65], [Math.cos(a) * 0.5, 3.1, Math.sin(a) * 0.5], [Math.cos(a) * 1.3, base, Math.sin(a) * 1.3]], 0.025, 4, { color: [0.35, 0.3, 0.25], rough: 0.8 }); }
  vb.cyl([0, 3.1, 0], 0.32, 0.4, 12, { kind: VK.steel, color: [0.6, 0.6, 0.58] }, [Math.PI / 2, 0, 0]);
  vb.cyl([0, 3.3, 0], 0.15, 0.2, 10, { kind: VK.exhaust }, [Math.PI / 2, 0, 0]);
  vb.bbox([0, 0.6, 0], [0.7, 0.6, 0.7], 0.1, { layer: LAYER.oak_planks, color: [0.72, 0.58, 0.38], kind: VK.plain, rough: 0.9 });
  vb.box([0, 1.2, 0], [0.74, 0.04, 0.74], { layer: LAYER.leather, color: [0.35, 0.25, 0.17], kind: VK.plain });
  vb.box([0, 0.62, 0], [0.66, 0.02, 0.66], { kind: VK.deck, color: [0.5, 0.42, 0.3] });
  for (const s of [-1, 1]) vb.cyl([s * 0.45, 0.85, 0.45], 0.14, 0.45, 10, { kind: VK.steel, color: [0.75, 0.75, 0.72] }, [Math.PI / 2, 0, 0]);
  return { vb, gear: [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]].map(([x, z]) => ({ x, y: 0.1, z, r: 0.1 })), burner: [0, 3.5, 0] };
};

// ---------------------------------------------------------------- jetpack (the pack on its stand; the pilot shows when someone flies it)
VModels.jetpack = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.4 };
  // no stand or base: the pack is worn on the pilot's back, and set down upright on its nozzles when nobody wears it
  // (the body keeps only a 2 cm stub, hidden under the pack, so the vehicle has a body to bind to)
  vb.box([0, 0.01, 0.25], [0.02, 0.01, 0.02], { kind: VK.steel, color: [0.2, 0.2, 0.2] });
  const pilot = new VB(); vStandingFigure(pilot);
  const pack = new VB();
  for (const s of [-1, 1]) { pack.lathe([[0.13, -0.32], [0.14, 0.3], [0.08, 0.42]], 12, P, [s * 0.15, 0, 0], [-Math.PI / 2, 0, 0]); pack.lathe([[0.1, 0], [0.12, -0.16], [0.07, -0.18]], 12, { kind: VK.exhaust }, [s * 0.15, -0.32, 0], [-Math.PI / 2, 0, 0]); }
  pack.bbox([0, 0.05, -0.06], [0.2, 0.28, 0.06], 0.03, P);
  for (const s of [-1, 1]) pack.tube([[s * 0.17, 0.3, -0.12], [s * 0.2, 0.25, -0.3]], 0.025, 6, { layer: LAYER.leather, color: [0.3, 0.22, 0.15], kind: VK.plain });
  pack.decal([0, 0.1, 0.13], [0, 0, 1], [0, 1, 0], [0.2, 0.2], 1);
  return { vb, gear: [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]].map(([x, z]) => ({ x, y: 0.06, z, r: 0.06 })), parts: { pilot: { vb: pilot, at: [0, 0.06, 0] }, pack: { vb: pack, at: [0, 1.25, 0.25] } } };
};

// ---------------------------------------------------------------- physics: airships and balloons
VPhys.airship = {
  init(v) { const st = v.state; st.heat = v.def.balloon ? 0.35 : 0; st.burner = 0; st.prop = 0; },
  controls(v, c) { const ctl = v.ctl; ctl.fw = c.fw; ctl.st = c.st; ctl.up = c.up; ctl.down = Math.max(c.down, c.boost); },
  step(v, h, world) {
    const d = v.def, st = v.state, c = v.ctl, g = 9.81 * VEH.gravityScale;
    const live = !!v.driver && !v.dead;
    const up = v.up(_v1), fwd = v.fwd(_v2);
    let wantVy;
    if (d.balloon) {
      // the burner heats the envelope; hot air rises, cooling air sinks slowly
      st.burner = live && c.up ? 1 : 0;
      st.heat = clamp(st.heat + (st.burner ? 0.16 : -0.035) * h - (c.down ? 0.25 * h : 0), 0, 1);
      wantVy = (st.heat - 0.45) * 9;
    } else wantVy = live ? ((c.up || 0) - (c.down || 0)) * (d.climb || 3.5) : (v.onGround ? -1 : 0);
    if (v.dead) wantVy = -6;
    // buoyancy carries the weight; a vertical speed hold trims it
    let L = v.mass * g + (wantVy - v.vel.y) * v.mass * 0.6;
    L = clamp(L, 0, v.mass * g * 1.6);
    if (v.onGround && wantVy <= 0) L = Math.min(L, v.mass * g * 0.98);
    v.addForce(_v3.set(0, L, 0));
    // engines push along the horizontal heading; the rudder bites with airspeed (balloons drift with the wind)
    const fh = _v4.set(fwd.x, 0, fwd.z); const fl = fh.length() || 1; fh.multiplyScalar(1 / fl);
    if (!d.balloon && live) v.addForce(_v5.copy(fh).multiplyScalar(d.power * (c.fw || 0) * (c.fw < 0 ? 0.5 : 1)));
    const speedF = v.vel.dot(fh);
    if (!d.balloon) v.addTorque(_v5.set(0, -(c.st || 0) * (0.25 + Math.min(1, Math.abs(speedF) / 8)) * (d.turn || 0.6) / v.invI.y, 0));
    // heavy air drag (big envelope), a steady wind for balloons
    const wind = _v5.set(2.2, 0, 1.0);
    const rel = _v3.copy(v.vel); if (d.balloon) rel.sub(wind);
    v.addForce(rel.multiplyScalar(-v.mass * (d.balloon ? 0.25 : 0.12) * (1 + rel.length() * 0.02)));
    v.addTorque(_v5.copy(v.angVel).multiplyScalar(-1.8 / v.invI.y));
    // a strong pendulum keeps the gondola under the envelope
    v.addTorque(_v5.crossVectors(up, VUP).multiplyScalar(6 / v.invI.x));
    const contacts = vGear(v, h, world, d.gear, { skid: true, mu: 0.8 });
    v.onGround = contacts > 0;
    v.throttleState = d.balloon ? st.heat : Math.abs(c.fw || 0);
    v.rpm = d.balloon ? st.burner : live ? 0.2 + Math.abs(c.fw || 0) * 0.8 : 0; v.load = d.balloon ? st.burner : Math.abs(c.fw || 0);
  },
  visual(v, dt) {
    const d = v.def, st = v.state, N = v.nodes;
    st.prop += v.rpm * dt * 40;
    for (let i = 0; i < 2; i++) if (N['prop' + i]) for (const k of ['g', 's']) N['prop' + i][k].rotation.z = st.prop * (i ? -1 : 1);
    if (N.rudder) for (const k of ['g', 's']) N.rudder[k].rotation.y = (v.ctl.st || 0) * 0.4;
    v.lightList = null;
    if (d.balloon && st.burner && !v.dead) {
      const b = v.toWorld(_v4.fromArray(d.burnerAt || [0, 3.5, 0]));
      for (let i = 0; i < 4; i++) Effects.parts.push({ type: 1, p: b.clone().add(V3(0, i * 0.35, 0)), v: v.vel.clone().add(V3(0, 5, 0)), s: 0.3 + i * 0.12, grow: 0.6, c: [40, 20, 6].map((x) => x * (1 - i * 0.18)), a: 1, life: 0.06, age: 0, rot: 0, g: 0 });
      v.lightList = [{ x: b.x, y: b.y + 1, z: b.z, color: [1, 0.6, 0.25], power: 6, radius: 18, type: 1, held: true, flicker: 0.85 + Math.random() * 0.2 }];
    }
  },
  hudInfo(v) { return v.def.balloon ? 'envelope ' + Math.round(v.state.heat * 100) + '% hot · hold Shift for the burner · C vents' : 'W S engines · A D rudder · Shift up · C down'; },
  hints(v) { return v.def.balloon ? [['Shift', 'burner (climb, Space too)'], ['C', 'vent (sink)'], ['', 'the wind carries you']] : [['W S', 'engines'], ['A D', 'rudder'], ['Shift', 'climb (Space too)'], ['C', 'descend']]; },
};

// ---------------------------------------------------------------- physics: jetpack
VPhys.jetpack = {
  init(v) { v.state.fuel = v.def.fuel; v.state.thr = 0; },
  controls(v, c) { const ctl = v.ctl; ctl.fw = c.fw; ctl.st = c.st; ctl.up = c.up; ctl.down = c.down; ctl.boost = c.boost; },
  step(v, h, world) {
    const d = v.def, st = v.state, c = v.ctl, g = 9.81 * VEH.gravityScale;
    const live = !!v.driver && !v.dead;
    _e.setFromQuaternion(v.quat, 'YXZ');
    const yaw = _e.y, pitch = _e.x, roll = _e.z;
    // the body leans toward the stick and faces where the mouse looks
    const lean = 0.35;
    const wantYaw = c.aimYaw !== undefined ? c.aimYaw : yaw;
    const tx = (-(c.fw || 0) * lean - pitch) * 5, ty = clamp(wrapA(wantYaw - yaw) * 4, -3, 3), tz = (-(c.st || 0) * lean - roll) * 5;
    const qy = _q.setFromAxisAngle(VUP, yaw);
    const wT = _v3.set(0, ty, 0).add(_v4.set(1, 0, 0).applyQuaternion(qy).multiplyScalar(tx)).add(v.fwd(_v5).multiplyScalar(-tz));
    if (live || !v.onGround) v.angVel.lerp(wT, 1 - Math.exp(-h * 8));
    // Space burns fuel for thrust along the body's up axis; fuel trickles back when standing on the ground
    const burning = live && c.up && st.fuel > 0;
    st.thr += ((burning ? 1 : 0) - st.thr) * (1 - Math.exp(-h * 10));
    if (burning) st.fuel = Math.max(0, st.fuel - h);
    else if (v.onGround) st.fuel = Math.min(d.fuel, st.fuel + h * 0.5);
    const up = v.up(_v1);
    v.addForce(_v3.copy(up).multiplyScalar(v.mass * g * d.twr * st.thr));
    // with no thrust: hold still in the air a moment (hover assist) only while thrusting, then fall
    if (live && c.fw === 0 && c.st === 0 && st.thr > 0.5) { v.vel.x *= Math.exp(-h * 1.2); v.vel.z *= Math.exp(-h * 1.2); }
    v.addForce(_v3.copy(v.vel).multiplyScalar(-v.mass * 0.12));
    const contacts = vGear(v, h, world, d.gear, { skid: !(c.fw || c.st), mu: 0.9 });
    v.onGround = contacts > 0;
    if (v.onGround && !burning) { v.angVel.multiplyScalar(0.8); v.vel.x *= 0.85; v.vel.z *= 0.85; v.addTorque(_v3.crossVectors(up, VUP).multiplyScalar(30 / v.invI.x)); }
    v.throttleState = st.fuel / d.fuel;
    v.rpm = st.thr; v.load = st.thr;
  },
  visual(v, dt) {
    const st = v.state, N = v.nodes, occ = !!v.driver;
    if (N.pilot) for (const k of ['g', 's']) N.pilot[k].visible = occ && !(v.driver === 'player' && VEH.camMode !== 'chase');
    if (N.pack) for (const k of ['g', 's']) { N.pack[k].position.y = occ ? 1.25 : 0.42; N.pack[k].rotation.x = occ ? 0 : -0.15; }
    v.lightList = null;
    if (st.thr > 0.05 && !v.dead) {
      const down = v.up(_v5).clone().negate();
      for (const s of [-1, 1]) {
        const n = v.toWorld(_v4.set(s * 0.15, 0.85, 0.25));
        for (let i = 0; i < 3; i++) Effects.parts.push({ type: 1, p: n.clone().addScaledVector(down, i * 0.25), v: v.vel.clone().addScaledVector(down, 6), s: (0.12 + i * 0.07) * st.thr, grow: 0.5, c: [40, 24, 10].map((x) => x * (1 - i * 0.25)), a: 1, life: 0.05, age: 0, rot: 0, g: 0 });
      }
      if (Math.random() < dt * 20) { const n = v.toWorld(_v4.set(0, 0.5, 0.25)); Effects.parts.push({ type: 0, p: n.clone(), v: down.clone().multiplyScalar(3).add(V3((Math.random() - 0.5), 0, (Math.random() - 0.5))), s: 0.2, grow: 0.9, c: Effects.litColor([0.7, 0.7, 0.7], [0.2, 0.2, 0.2, 1]), a: 0.3, life: 1.5, age: 0, rot: Math.random() * 6, g: -0.2 }); }
      const n = v.toWorld(_v4.set(0, 0.7, 0.25));
      v.lightList = [{ x: n.x, y: n.y - 0.4, z: n.z, color: [1, 0.6, 0.3], power: 2.5 * st.thr, radius: 10, type: 1, held: true, flicker: 0.9 + Math.random() * 0.15 }];
    }
    v.shakeEngine = v.driver === 'player' ? st.thr * 0.4 : 0;
  },
  hudInfo(v) { const f = v.state.fuel / v.def.fuel; return 'fuel ' + Math.round(f * 100) + '%' + (f < 0.2 ? ' <span class="vh-warn">LOW</span>' : '') + ' · hold Shift to fly · W S A D lean · refuels on the ground'; },
  hints() { return [['Shift', 'thrust (hold, Space too)'], ['W S A D', 'lean and fly'], ['Mouse', 'turn'], ['', 'fuel refills on the ground']]; },
};

// ---------------------------------------------------------------- the new roster entries
const GREY_BLUE = [[0.5, 0.55, 0.6], [0.42, 0.46, 0.5], [0.36, 0.38, 0.42]];
VEH.define('biplane', { name: 'Wren biplane', blurb: 'easy to fly, lands anywhere', model: VModels.biplane, phys: 'plane', mass: 850, health: 260, com: [0, 1.1, -0.9], inertia: [2600, 3400, 2000], wingArea: 30, span: 9.6, cl0: 0.35, cla: 5.0, stall: 0.3, cd0: 0.045, k: 0.07, thrust: 8200, vmax: 62, rates: [3.0, 1.3, 3.6], stab: [6, 3], side: 0.6, sound: 'prop', idleHz: 22, topHz: 70, hearDist: 300, engine: [0, 1.45, -2.9], paint: [[0.62, 0.12, 0.08], [0.55, 0.1, 0.07], [0.5, 0.1, 0.07]], wear: 0.45, dirt: 0.3, crashDamage: 8, wreckPower: 1.5, bellyFriction: 0.5, gearTough: 7,
  seats: [{ role: 'pilot', eye: [0, 2.12, 0.42], figure: [0, 1.5, 0.45], weapons: [{ name: 'mg', label: 'twin MG', kind: 'bullet', rate: 12, speed: 800, dmg: 8, spread: 0.012, muzzles: [[-0.16, 1.98, -2.05], [0.16, 1.98, -2.05]] }] }],
  cam: { dist: 11, height: 3, pivotY: 1.6 } });
VEH.define('twinboom', { name: 'Gemini twin-boom fighter', blurb: 'fast, heavy nose guns', model: VModels.twinboom, phys: 'plane', mass: 5200, health: 620, com: [0, 1.55, -0.9], inertia: [42000, 60000, 30000], wingArea: 44, span: 16, cl0: 0.25, cla: 5.0, stall: 0.27, cd0: 0.016, k: 0.05, thrust: 54000, vmax: 185, rates: [2.8, 1.0, 3.8], stab: [8, 3], side: 0.6, counterProps: true, sound: 'prop', idleHz: 18, topHz: 64, hearDist: 450, loud: 1.4, engine: [2.3, 1.6, -2.8], paint: [[0.6, 0.62, 0.62], [0.55, 0.57, 0.57], [0.5, 0.52, 0.52]], wear: 0.3, dirt: 0.2, crashDamage: 10, wreckPower: 2.6, closed: true, bellyFriction: 0.4,
  seats: [{ role: 'pilot', eye: [0, 2.3, -1.15], figure: [0, 1.7, -1.1], weapons: [{ name: 'guns', label: 'cannon and 4 MG', kind: 'bullet', rate: 26, speed: 900, dmg: 11, spread: 0.007, muzzles: [[-0.14, 1.77, -4.35], [0.14, 1.77, -4.35], [-0.14, 1.61, -4.35], [0.14, 1.61, -4.35], [0, 1.53, -4.55]] }, { name: 'rockets', label: 'Rockets', kind: 'rocket', button: 2, rate: 4, speed: 70, thrust: 120, dmg: 160, power: 1.3, ammo: 10, muzzles: [[-4.5, 1.2, -1.4], [4.5, 1.2, -1.4], [-5.2, 1.22, -1.4], [5.2, 1.22, -1.4]] }] }],
  cam: { dist: 15, height: 3.4, pivotY: 1.7 } });
VEH.define('divebomber', { name: 'Shrike dive bomber', blurb: 'one big bomb, rear gunner', model: VModels.divebomber, phys: 'plane', mass: 3100, health: 520, com: [0, 1.6, -1.1], inertia: [22000, 30000, 14000], wingArea: 42, span: 14, cl0: 0.3, cla: 5.0, stall: 0.27, cd0: 0.022, k: 0.055, thrust: 31000, vmax: 125, rates: [3.0, 1.1, 3.6], stab: [8, 3], side: 0.6, sound: 'prop', idleHz: 18, topHz: 60, hearDist: 400, loud: 1.3, engine: [0, 1.75, -3.6], paint: [[0.42, 0.46, 0.38], [0.34, 0.37, 0.3], [0.28, 0.3, 0.24]], camo: 0.7, wear: 0.4, dirt: 0.3, crashDamage: 10, wreckPower: 2.5, closed: true, bellyFriction: 0.45, gearTough: 7,
  seats: [{ role: 'pilot', eye: [0, 2.48, -0.25], figure: [0, 1.85, -0.2], weapons: [{ name: 'mg', label: 'wing MG', kind: 'bullet', rate: 14, speed: 850, dmg: 9, spread: 0.01, muzzles: [[-2.25, 1.0, -2.95], [2.25, 1.0, -2.95]] }, { name: 'bomb', label: 'Heavy bomb', kind: 'bomb', button: 2, rate: 0.5, speed: 0, dmg: 600, power: 4.2, ammo: 1, dropDir: true, muzzles: [[0, 0.6, -1.4]] }] },
    { role: 'rear gunner', eye: [0, 2.5, 1.2], figure: [0, 1.85, 1.2], figureYaw: Math.PI, camDist: 9, turret: { yaw: 'rgun', pitch: 'rgun', rate: 3, yawOffset: Math.PI, yawLimit: 1.2, minPitch: -0.3, maxPitch: 0.8 }, weapons: [MG('rgun', [0, 0.06, -0.7], { label: 'rear MG' })] }],
  cam: { dist: 14, height: 3.3, pivotY: 1.8 } });
VEH.define('transport', { name: 'Pelican transport', blurb: 'carries ten', model: VModels.transport, phys: 'plane', mass: 9500, health: 1400, armor: 0.85, com: [0, 2.3, -1.1], inertia: [1.6e5, 2.2e5, 1.5e5], wingArea: 125, span: 24, cl0: 0.4, cla: 5.0, stall: 0.26, cd0: 0.024, k: 0.045, thrust: 78000, vmax: 105, rates: [1.6, 0.6, 1.8], stab: [6, 3], side: 0.5, counterProps: true, sound: 'bomber', idleHz: 17, topHz: 54, hearDist: 600, loud: 1.5, engine: [4.0, 3.1, -3.0], paint: [[0.45, 0.47, 0.38], [0.4, 0.42, 0.33], [0.36, 0.37, 0.3]], wear: 0.4, dirt: 0.3, crashDamage: 6, wreckPower: 3, closed: true, bellyFriction: 0.4, gearSusp: 0.45,
  seats: [{ role: 'pilot', eye: [-0.45, 2.85, -6.6], figure: [-0.45, 2.2, -6.55], camDist: 26 }, { role: 'copilot', eye: [0.45, 2.85, -6.6], figure: [0.45, 2.2, -6.55], camDist: 26 }].concat([0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ role: 'passenger', eye: [(i % 2 ? 0.85 : -0.85), 2.4, -4.0 + Math.floor(i / 2) * 1.3], figure: [(i % 2 ? 0.85 : -0.85), 1.75, -4.0 + Math.floor(i / 2) * 1.3], figureYaw: i % 2 ? Math.PI / 2 : -Math.PI / 2, camDist: 26 }))),
  cam: { dist: 26, height: 5, pivotY: 2.4 } });

VEH.define('heavytank', { name: 'Bastion heavy tank', blurb: 'slow, very tough, huge gun', model: VModels.heavytank, phys: 'tracked', mass: 52000, health: 2800, armor: 0.32, susp: 0.32, power: 240000, vmax: 8.5, steer: 0, turnRate: 0.45, turnTorque: 6, drag: 4, grip: 1.1, ram: 4, ramSpeed: 1.0, crashDamage: 0.8, sound: 'tank', idleHz: 14, topHz: 44, loud: 1.5, exhaust: [0.7, 2.4, 3.4], engine: [0, 2.0, 2.4], lampPos: [0, 2.0, -3.8], paint: [[0.36, 0.36, 0.3], [0.28, 0.27, 0.22], [0.2, 0.2, 0.17]], camo: 0.8, clearance: 0.8, wreckPower: 5, closed: true, dusty: 1.4, gears: 5, com: [0, 1.2, 0],
  seats: [{ role: 'commander', eye: [0.5, 3.7, 0.3], aimCam: true, turret: { yaw: 'turret', pitch: 'gun', rate: 0.42, minPitch: -0.12, maxPitch: 0.3, camOnGun: [-0.4, 0.45, -0.2] }, weapons: [{ name: 'main', label: '128 mm', kind: 'shell', rate: 0.14, speed: 560, dmg: 520, power: 2.8, part: 'gun', muzzles: [[0, 0, -5.4]], recoil: 2600, ammo: 30, caliber: 4 }, MG('gun', [0.32, 0.05, -0.65], { button: 2, label: 'coax', rate: 9 })] }, { role: 'loader', eye: [-0.5, 3.6, 0.6], figure: [-0.5, 2.55, 0.6] }],
  cam: { dist: 13, height: 3.4 } });
VEH.define('mbt', { name: 'Aegis main battle tank', blurb: 'fast, stabilised gun', model: VModels.mbt, phys: 'tracked', mass: 55000, health: 2400, armor: 0.3, susp: 0.38, power: 520000, vmax: 18, steer: 0, turnRate: 0.85, turnTorque: 7, drag: 3.5, grip: 1.2, ram: 4, ramSpeed: 1.0, crashDamage: 0.8, sound: 'jet', idleHz: 40, topHz: 90, loud: 1.2, exhaust: [0.9, 1.7, 4.0], engine: [0, 1.6, 3.0], lampPos: [0, 1.6, -4.2], paint: SAND, camo: 0.6, wear: 0.25, dirt: 0.4, clearance: 0.6, wreckPower: 5, closed: true, dusty: 1.6, gears: 4, com: [0, 1.0, 0],
  seats: [{ role: 'commander', eye: [0.7, 2.9, 0.3], aimCam: true, turret: { yaw: 'turret', pitch: 'gun', rate: 1.2, minPitch: -0.15, maxPitch: 0.35, camOnGun: [-0.75, 0.95, 0.6] }, weapons: [{ name: 'main', label: '120 mm', kind: 'shell', rate: 0.22, speed: 900, dmg: 460, power: 2.4, part: 'gun', muzzles: [[0, 0, -5.75]], recoil: 2000, ammo: 40, caliber: 3.5 }, MG('gun', [0.3, 0.05, -0.65], { button: 2, label: 'coax', rate: 12 })] }, { role: 'gunner', eye: [-0.7, 2.8, -0.6], figure: [-0.7, 1.75, -0.6] }],
  cam: { dist: 12, height: 3.0 } });
VEH.define('artillery', { name: 'Thunderhead self-propelled gun', blurb: 'long range arcing shells', model: VModels.artillery, phys: 'tracked', mass: 26000, health: 1300, armor: 0.6, susp: 0.32, power: 140000, vmax: 10, steer: 0, turnRate: 0.6, turnTorque: 6, drag: 4, grip: 1.1, ram: 3, ramSpeed: 1.4, crashDamage: 1, sound: 'tank', idleHz: 16, topHz: 50, loud: 1.3, exhaust: [0.55, 1.6, -2.4], engine: [0, 1.6, -1.6], lampPos: [0, 1.7, -3.2], paint: OLIVE, camo: 0.8, clearance: 0.75, wreckPower: 4.5, dusty: 1.2, gears: 5,
  seats: [{ role: 'gun layer', eye: [0.5, 3.3, 1.5], aimCam: true, camDist: 13, turret: { yaw: 'mount', pitch: 'gun', rate: 0.5, yawLimit: 0.45, minPitch: -0.05, maxPitch: 0.95 }, weapons: [{ name: 'howitzer', label: '150 mm howitzer', kind: 'shell', rate: 0.12, speed: 230, dmg: 600, power: 3.8, part: 'gun', muzzles: [[0, 0, -4.65]], recoil: 3000, ammo: 24, caliber: 5 }] }, { role: 'driver', eye: [0, 2.0, -2.2] }, { role: 'loader', eye: [-0.6, 2.9, 1.8], figure: [-0.6, 1.95, 1.8] }],
  cam: { dist: 12, height: 3.2 } });
VEH.define('halftrack', { name: 'Mule half-track', blurb: 'troop carrier with an MG', model: VModels.halftrack, phys: 'wheeled', halfTrack: true, mass: 7800, health: 800, armor: 0.75, susp: 0.3, power: 36000, vmax: 17, steer: 0.5, drag: 2, antiRoll: 2.4, grip: 1.35, ram: 2, ramSpeed: 3, sound: 'piston', idleHz: 20, topHz: 76, exhaust: [0.8, 1.0, -1.6], engine: [0, 1.2, -2.2], lampPos: [0, 1.4, -3.0], paint: OLIVE, camo: 0.5, clearance: 0.7, wreckPower: 3, gears: 4,
  seats: [{ role: 'driver', eye: [-0.45, 2.45, -0.9], figure: [-0.45, 1.35, -1.0] }, { role: 'gunner', eye: [0, 3.1, 2.2], figure: [0, 2.15, 2.1], camDist: 8, turret: { yaw: 'gun', pitch: 'gun', rate: 3, minPitch: -0.3, maxPitch: 0.7 }, weapons: [MG('gun', [0, 0.07, -0.76], { label: 'heavy MG', dmg: 12, rate: 9 })] }].concat([0, 1, 2, 3, 4, 5].map((i) => ({ role: 'troops', eye: [(i % 2 ? 0.65 : -0.65), 2.1, -0.1 + Math.floor(i / 2) * 0.75], figure: [(i % 2 ? 0.65 : -0.65), 1.35, -0.1 + Math.floor(i / 2) * 0.75], figureYaw: i % 2 ? Math.PI / 2 : -Math.PI / 2 }))),
  cam: { dist: 9, height: 2.7 } });

VEH.define('destroyer', { name: 'Tidewarden destroyer', blurb: 'two gun turrets and an AA mount', model: VModels.destroyer, phys: 'boat', mass: 260000, health: 6000, armor: 0.5, power: 1.5e6, vmax: 15, turn: 0.1, bank: 0.04, keel: 2.6, hullDrag: 0.1, sound: 'boat', idleHz: 12, topHz: 34, loud: 2, hearDist: 700, engine: [0, 4.5, 3], lampPos: [0, 7.5, -8.9], paint: GREY_BLUE, wear: 0.4, dirt: 0.2, ram: 3, ramSpeed: 2, com: [0, 1.6, 0], closed: true, wreckPower: 6, probeCount: 70,
  seats: [{ role: 'captain', eye: [0, 7.4, -8.0], camDist: 55, aimCam: true, turret: { yaw: 'turretF', pitch: 'gunsF', rate: 0.6, minPitch: -0.08, maxPitch: 0.6, yawLimit: 2.4 }, weapons: [{ name: 'guns', label: 'twin 120 mm', kind: 'shell', rate: 0.5, speed: 620, dmg: 380, power: 2.4, part: 'gunsF', muzzles: [[-0.45, 0, -4.5], [0.45, 0, -4.5]], caliber: 3.5 }] },
    { role: 'aft turret', eye: [0, 7.0, 17.5], camDist: 40, turret: { yaw: 'turretR', pitch: 'gunsR', rate: 0.6, minPitch: -0.08, maxPitch: 0.6, yawLimit: 2.4, yawOffset: Math.PI }, weapons: [{ name: 'guns', label: 'twin 120 mm', kind: 'shell', rate: 0.5, speed: 620, dmg: 380, power: 2.4, part: 'gunsR', muzzles: [[-0.45, 0, -4.5], [0.45, 0, -4.5]], caliber: 3.5 }] },
    { role: 'AA gunner', eye: [0, 7.2, 3.6], camDist: 30, turret: { yaw: 'aa', pitch: 'aaGuns', rate: 2.4, minPitch: -0.1, maxPitch: 1.4 }, weapons: [MG('aaGuns', [0.18, 0, -1.8], { label: 'twin 40 mm', kind: 'shell', rate: 4, speed: 800, dmg: 40, power: 0.5, muzzles: [[-0.18, 0, -1.8], [0.18, 0, -1.8]] })] }],
  cam: { dist: 55, height: 12 } });

VEH.define('blimp', { name: 'Drifter airship', blurb: 'slow and steady, great views', cat: 'special', model: VModels.blimp, phys: 'airship', mass: 3000, health: 700, power: 9000, climb: 3.5, turn: 0.5, com: [0, 4.5, -1], inertia: [3e5, 2.6e5, 1.2e5], sound: 'prop', idleHz: 26, topHz: 60, hearDist: 300, paint: [[0.85, 0.84, 0.8], [0.85, 0.84, 0.8], [0.85, 0.84, 0.8]], wear: 0.2, dirt: 0.1, crashDamage: 3, wreckPower: 2.5, closed: true, gearSusp: 0.25,
  seats: [{ role: 'pilot', eye: [0, 3.55, -4.0], figure: [0, 2.85, -4.0], camDist: 34 }, { role: 'passenger', eye: [0.5, 3.5, -2.0], figure: [0.5, 2.8, -2.0], camDist: 34 }, { role: 'passenger', eye: [-0.5, 3.5, -1.0], figure: [-0.5, 2.8, -1.0], camDist: 34 }],
  cam: { dist: 34, height: 6, pivotY: 6 } });
VEH.define('balloon', { name: 'Sunrise hot air balloon', blurb: 'burner up, wind does the rest', cat: 'special', balloon: true, burnerAt: [0, 3.5, 0], model: VModels.balloon, phys: 'airship', mass: 600, health: 260, com: [0, 2.5, 0], inertia: [9000, 6000, 9000], sound: 'rocket', idleHz: 40, topHz: 60, loud: 0.5, hearDist: 200, paint: [[0.8, 0.8, 0.78], [0.8, 0.8, 0.78], [0.8, 0.8, 0.78]], wear: 0.2, dirt: 0.2, crashDamage: 2, wreckPower: 1.2, gearSusp: 0.2,
  seats: [{ role: 'pilot', eye: [0.3, 2.3, 0.2], figure: [0.3, 1.55, 0.2], camDist: 22 }, { role: 'passenger', eye: [-0.3, 2.3, -0.2], figure: [-0.3, 1.55, -0.2], camDist: 22 }],
  cam: { dist: 22, height: 3, pivotY: 6 } });
VEH.define('jetpack', { name: 'Skylark jetpack', blurb: 'hold Space to fly, mind the fuel', cat: 'special', model: VModels.jetpack, phys: 'jetpack', mass: 110, health: 120, fuel: 9, twr: 1.55, com: [0, 1.0, 0.05], inertia: [14, 6, 14], sound: 'jet', idleHz: 60, topHz: 120, loud: 0.6, hearDist: 160, paint: [[0.7, 0.7, 0.68], [0.6, 0.6, 0.58], [0.5, 0.5, 0.48]], wear: 0.3, dirt: 0.2, crashDamage: 2, wreckPower: 0.8, gearSusp: 0.12, gearTough: 9, bboxSkip: ['pilot'],
  seats: [{ role: 'pilot', eye: [0, 1.7, -0.05], camDist: 5 }],
  cam: { dist: 5, height: 1.4, pivotY: 1.3 } });
