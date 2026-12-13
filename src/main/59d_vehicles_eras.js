// ================================================================ vehicles: era and area sets, and the vehicles that fill the gaps
// (a modern utility vehicle, a lunar crawler, a horse-drawn war chariot and a river sailing barge)
/*
  VEH.eraVehicles(areaId, opts)   the vehicle types that belong to an area: 'heartlands', 'harbor', 'ironcoast',
                                  'atoll', 'dynasty', 'frostspire', 'moon'. opts.battle: only the ones a battle base
                                  parks (ground first, one aircraft at most). Unknown ids fall back to the Heartlands.
  VEH.currentArea()               the area the player is in (the session's area, the Moon world, or by position)
  The starter depot uses the set of the area it is in; the H menu and the cheat console still offer everything.
*/
const V_ERAS = {
  heartlands: { all: ['jeep', 'buggy', 'truck', 'motorcycle', 'biplane', 'heli', 'balloon', 'speedboat'], battle: ['jeep', 'truck', 'armoredcar'] },
  harbor: { all: ['suv', 'mbt', 'attackheli', 'jet', 'speedboat'], battle: ['suv', 'mbt', 'attackheli'] },
  ironcoast: { all: ['jeep', 'tank', 'halftrack', 'fighter', 'bomber', 'landingcraft', 'gunboat', 'tanklander', 'ptboat', 'destroyer', 'cruiser', 'battleship', 'carrier', 'submarine'], battle: ['jeep', 'tank', 'halftrack'] },
  atoll: { all: ['jeep', 'tank', 'halftrack', 'fighter', 'divebomber', 'landingcraft', 'gunboat', 'tanklander', 'ptboat', 'destroyer', 'cruiser', 'battleship', 'carrier', 'submarine'], battle: ['jeep', 'tank', 'halftrack'] },
  frostspire: { all: ['snowmobile', 'halftrack', 'earlyjet', 'heli'], battle: ['snowmobile', 'halftrack'] },
  dynasty: { all: ['chariot', 'barge'], battle: ['chariot', 'chariot'] },
  moon: { all: ['rover', 'crawler', 'lander', 'jetpack'], battle: ['rover', 'crawler'] },
  // the Far East: the ancient old town west of the river and the modern Lumen Bay east of it (picked by position, see eraVehicles)
  fareast: { all: ['suv', 'sportscar', 'interceptor', 'mbt', 'attackheli', 'jet', 'speedboat', 'chariot', 'barge'], battle: ['suv', 'mbt', 'attackheli'] },
  fareastOld: { all: ['chariot', 'barge'], battle: ['chariot', 'chariot'] },
  fareastCity: { all: ['suv', 'sportscar', 'interceptor', 'mbt', 'attackheli', 'jet', 'speedboat'], battle: ['suv', 'mbt', 'attackheli'] },
};
Object.assign(VEH, {
  eraVehicles(areaId, opts = {}) {
    // the Far East picks its half by position: chariots and barges in the old town, modern machines in Lumen Bay
    if (areaId === 'fareast') {
      try { const g = Game.world && Game.world.gen, p = opts.pos || (Game.player && Game.player.pos); if (g && g.fxHalf && p) areaId = /ancient/i.test(String(g.fxHalf(p.x, p.z))) ? 'fareastOld' : 'fareastCity'; } catch (e) { /* no position yet: both halves */ }
    }
    const e = V_ERAS[areaId] || V_ERAS.heartlands;
    return (opts.battle ? e.battle : e.all).filter((k) => this.types[k]);
  },
  currentArea() {
    try {
      const g = Game, s = g.session;
      if (s && s.world === 'moon') return 'moon';
      if (s && s.area) return s.area;
      if (this.gravityScale < 0.5) return 'moon';
      if (g.player && typeof areaAt === 'function') return areaAt(g.player.pos.x, g.player.pos.z, g.world ? g.world.seed : undefined).id;
    } catch (e) { /* no area system */ }
    return 'heartlands';
  },
});

// ---------------------------------------------------------------- modern utility vehicle
VModels.suv = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.4 };
  const H = 0.58;
  // body: one rounded-square loft from a stubby nose to a squared tail, with a crisp shoulder line
  vb.rings([sect(-2.33, 0.8, 0.22, 0.3, H + 0.36, 18, 3.4), sect(-2.1, 0.88, 0.32, 0.36, H + 0.42, 18, 4), sect(-1.0, 0.92, 0.37, 0.38, H + 0.42, 18, 4.6), sect(2.0, 0.92, 0.37, 0.38, H + 0.42, 18, 4.6), sect(2.27, 0.88, 0.34, 0.36, H + 0.44, 18, 4)], P);
  for (const s of [-1, 1]) vb.box([s * 0.925, H + 0.66, 0.0], [0.012, 0.012, 2.1], { color: [0.06, 0.06, 0.06], detail: true });   // shoulder crease
  // cabin with raked glass all round and a flat roof
  const cab = (z, w, y) => [[-w, H + 0.78, z], [w, H + 0.78, z], [w * 0.9, y, z], [-w * 0.9, y, z]];
  vb.rings([cab(-0.95, 0.9, H + 0.8), cab(-0.35, 0.88, H + 1.42), cab(1.8, 0.88, H + 1.45), cab(2.2, 0.86, H + 0.85)], P);
  vb.glassQuad([[-0.8, H + 0.84, -0.92], [0.8, H + 0.84, -0.92], [0.76, H + 1.38, -0.38], [-0.76, H + 1.38, -0.38]], [0.55, 0.6, 0.62], 0.25);
  for (const s of [-1, 1]) {
    vb.glassQuad([[s * 0.9, H + 0.85, -0.85], [s * 0.9, H + 0.85, 0.65], [s * 0.88, H + 1.36, 0.65], [s * 0.88, H + 1.36, -0.32]], [0.5, 0.55, 0.58], 0.25);
    vb.glassQuad([[s * 0.9, H + 0.85, 0.75], [s * 0.9, H + 0.85, 1.85], [s * 0.88, H + 1.38, 1.8], [s * 0.88, H + 1.38, 0.75]], [0.5, 0.55, 0.58], 0.25);
    vb.box([s * 0.93, H + 0.6, -0.1], [0.02, 0.012, 0.9], { color: [0.08, 0.08, 0.08], detail: true });     // door seam line
    vb.box([s * 0.94, H + 0.6, 0.9], [0.02, 0.06, 0.08], { kind: VK.steel, color: [0.2, 0.2, 0.2], detail: true });
    for (const z of [-1.45, 1.35]) fenderArc(vb, s * 0.9, 0.42, z, 0.52, 0.11, 0.15, 3.0, { color: [0.07, 0.07, 0.07], rough: 0.8 }, 0.035);   // wheel arch flares
    vb.box([s * 0.94, H + 0.02, -0.05], [0.05, 0.05, 0.85], { color: [0.07, 0.07, 0.07], rough: 0.8 });   // sill
    vb.lathe([[0.09, 0], [0.1, 0.02], [0.001, 0.03]], 12, { kind: VK.lamp, color: [1, 0.95, 0.88], emissive: 12 }, [s * 0.6, H + 0.48, -2.31], [0, Math.PI, 0]);
    vb.box([s * 0.65, H + 0.55, 2.26], [0.14, 0.08, 0.02], { kind: VK.lamp, color: [1, 0.1, 0.05], emissive: 3 });
    vb.box([s * 0.98, H + 1.0, -0.8], [0.08, 0.06, 0.1], { color: [0.08, 0.08, 0.08] });                  // mirrors
  }
  vb.box([0, H + 0.36, -2.31], [0.62, 0.14, 0.02], { color: [0.05, 0.05, 0.05], rough: 0.6 });            // grille
  for (let i = -4; i <= 4; i++) vb.box([i * 0.13, H + 0.36, -2.33], [0.02, 0.11, 0.01], { kind: VK.steel, color: [0.4, 0.4, 0.4], detail: true });
  vb.box([0, H + 0.08, -2.3], [0.88, 0.1, 0.06], { color: [0.08, 0.08, 0.08], rough: 0.7 });              // bumpers
  vb.box([0, H + 0.12, 2.3], [0.88, 0.12, 0.06], { color: [0.08, 0.08, 0.08], rough: 0.7 });
  for (const s of [-1, 1]) vb.tube([[s * 0.7, H + 1.5, -0.2], [s * 0.7, H + 1.5, 1.7]], 0.025, 6, { kind: VK.steel, color: [0.15, 0.15, 0.15] });   // roof rails
  vb.decal([0.935, H + 0.45, 0.3], [1, 0, 0], [0, 1, 0], [0.55, 0.55], 1); vb.decal([-0.935, H + 0.45, 0.3], [-1, 0, 0], [0, 1, 0], [0.55, 0.55], 1);
  vb.box([0, H + 0.95, 0.0], [0.85, 0.03, 1.6], { kind: VK.interior });
  for (const s of [-1, 1]) for (const z of [-0.3, 0.9]) vb.bbox([s * 0.42, H + 0.95, z], [0.3, 0.06, 0.28], 0.04, { layer: LAYER.leather, color: [0.18, 0.17, 0.16], kind: VK.plain });
  vb.lathe([[0.17, 0], [0.18, 0.03]], 14, { color: [0.1, 0.1, 0.1] }, [-0.42, H + 1.1, -0.65], [0.5, 0, 0]);     // steering wheel
  vb.box([0, H + 1.1, -0.8], [0.7, 0.08, 0.12], { kind: VK.interior });
  vb.gauge([-0.42, H + 1.12, -0.7], [0, 0.3, 1], [0, 1, 0], 0.05, 0, 'speed', 160); vb.gauge([-0.28, H + 1.12, -0.7], [0, 0.3, 1], [0, 1, 0], 0.04, 3, 'rpm', 1);
  const gun = new VB(); mgModel(gun, 0.9);
  const wheels = [];
  for (const [x, z, steer] of [[-0.88, -1.45, 1], [0.88, -1.45, 1], [-0.88, 1.35, 0], [0.88, 1.35, 0]]) wheels.push({ x, y: 0.42, z, r: 0.42, w: 0.28, steer, drive: 1 });
  return { vb, wheels, wheelR: 0.42, wheelW: 0.28, parts: { gun: { vb: gun, at: [0, H + 1.65, 0.6] } } };
};

// ---------------------------------------------------------------- lunar crawler: a pressurised six-wheel cabin
VModels.crawler = () => {
  const vb = new VB(), W = { kind: VK.paint, py: 0.9, color: [0.92, 0.92, 0.9] }, alu = { kind: VK.steel, color: [0.72, 0.72, 0.7] }, gold = { kind: VK.plain, color: [0.86, 0.62, 0.22], metal: 1, rough: 0.28 };
  // the cabin: a rounded pressure hull with a big forward dome
  vb.rings([sect(-2.2, 1.0, 0.8, 0.4, 1.7, 16, 2.6), sect(-1.6, 1.25, 1.0, 0.5, 1.75, 16, 3.0), sect(1.6, 1.25, 1.0, 0.5, 1.75, 16, 3.0), sect(2.3, 1.1, 0.85, 0.45, 1.75, 16, 2.8)], W);
  const dome = []; for (let i = 0; i <= 4; i++) { const t = i / 4, z = lerp(-2.25, -2.9, Math.sin(t * Math.PI / 2)), r = Math.cos(t * Math.PI / 2 * 0.95); const ring = []; for (let k = 0; k <= 10; k++) { const a = -0.25 + (k / 10) * (Math.PI + 0.5); ring.push([Math.cos(a) * 0.95 * r, 1.75 + Math.sin(a) * 0.75 * r, z]); } dome.push(ring); }
  vb.glassRings(dome, [0.55, 0.62, 0.7], 0.25, [false, false], true);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) vb.box([s * 1.24, 2.0, -0.9 + i * 0.9], [0.02, 0.2, 0.25], { kind: VK.darkglass, detail: true });
    vb.box([s * 1.3, 1.25, 0], [0.08, 0.1, 2.0], gold);                                  // insulated fuel tanks along the sides
    vb.decal([s * 1.26, 1.6, 1.3], [s, 0, 0], [0, 1, 0], [0.6, 0.6], 1);
    vb.lathe([[0.1, 0], [0.11, 0.02], [0.001, 0.03]], 12, { kind: VK.lamp, color: [0.9, 0.95, 1], emissive: 14 }, [s * 0.75, 1.45, -2.25], [0, Math.PI, 0]);
  }
  vb.lathe([[0.55, 0], [0.55, 0.12]], 18, alu, [0, 1.75, 2.32], [0, 0, 0]);               // rear airlock ring
  vb.box([0, 1.75, 2.42], [0.42, 0.42, 0.02], { kind: VK.paint, py: -1, color: [0.75, 0.75, 0.72] });
  vb.box([0, 2.78, 0.6], [0.9, 0.02, 1.1], { kind: VK.plain, color: [0.08, 0.1, 0.2], metal: 0.4, rough: 0.2 });   // solar panel on the roof
  for (let i = -3; i <= 3; i++) vb.box([i * 0.26, 2.8, 0.6], [0.01, 0.005, 1.1], { color: [0.6, 0.6, 0.6], detail: true });
  vb.tube([[-0.7, 2.6, -1.2], [-0.7, 3.4, -1.2]], 0.02, 5, alu);
  vb.lathe([[0.001, 0], [0.2, 0.05], [0.35, 0.12]], 14, { kind: VK.paint, py: -1, color: [0.95, 0.95, 0.95] }, [-0.7, 3.45, -1.2], [-0.4, 0, 0]);
  // a chassis beam and six swing arms
  for (const s of [-1, 1]) { vb.box([s * 0.9, 0.95, 0], [0.12, 0.12, 2.3], alu); for (const z of [-1.7, 0, 1.7]) vb.tube([[s * 0.9, 0.95, z], [s * 1.35, 0.6, z]], 0.06, 6, alu); }
  vb.box([0, 1.25, -2.5], [0.4, 0.1, 0.3], alu); vb.cyl([0, 0.95, -2.75], 0.1, 0.5, 8, alu, [Math.PI / 2, 0, 0]);   // drill mount at the nose
  cockpitModel(vb, { at: [-0.4, 1.35, -1.6], w: 0.7, panelY: 1.95, panelZ: -2.15, vmax: 60, gauges: [['speed', 60], ['fuel', 1], ['hp', 1]] });
  const wheels = [];
  for (const z of [-1.7, 0, 1.7]) for (const s of [-1, 1]) wheels.push({ x: s * 1.45, y: 0.55, z, r: 0.55, w: 0.36, steer: z < -1 ? 1 : z > 1 ? -1 : 0, drive: 1, mesh: 1 });
  return { vb, wheels, wheelR: 0.55, wheelW: 0.36, meshWheels: true };
};

// ---------------------------------------------------------------- horse-drawn war chariot
// spoked wooden wheels with bronze tyres
function chariotWheel(vb, r, w) {
  const wood = { layer: LAYER.oak_planks, color: [0.6, 0.45, 0.28], kind: VK.plain, rough: 0.75 }, bronze = { kind: VK.plain, color: [0.72, 0.5, 0.25], metal: 0.9, rough: 0.35 };
  vb.lathe([[r * 0.9, -w * 0.5], [r, -w * 0.4], [r, w * 0.4], [r * 0.9, w * 0.5]], 22, bronze, [0, 0, 0], [0, Math.PI / 2, 0]);
  vb.lathe([[r * 0.8, -w * 0.45], [r * 0.9, -w * 0.45], [r * 0.9, w * 0.45], [r * 0.8, w * 0.45]], 22, wood, [0, 0, 0], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; vb.tube([[0, Math.cos(a) * 0.1, Math.sin(a) * 0.1], [0, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82]], 0.025, 5, wood); }
  vb.lathe([[0.001, -w * 0.9], [0.1, -w * 0.7], [0.12, w * 0.7], [0.001, w * 0.9]], 10, bronze, [0, 0, 0], [0, Math.PI / 2, 0]);
}
// one horse, facing -Z, hooves on the ground at y 0; the legs are separate parts so they can gallop
function horseBody(vb, x, z) {
  const coat = { layer: LAYER.leather, color: [0.42, 0.26, 0.14], kind: VK.plain, rough: 0.7 }, mane = { layer: LAYER.cloth, color: [0.12, 0.08, 0.06], kind: VK.plain, rough: 0.9 };
  // barrel, deep chest and rounded haunches, so the body is not one egg
  vb.ellipsoid([x, 1.42, z], [0.3, 0.34, 0.82], 14, 8, coat);
  vb.ellipsoid([x, 1.4, z - 0.5], [0.31, 0.4, 0.38], 12, 8, coat);
  vb.ellipsoid([x, 1.5, z + 0.55], [0.32, 0.36, 0.38], 12, 8, coat);
  // an arched neck and a long tapered head with a soft muzzle
  vb.tube([[x, 1.55, z - 0.72], [x, 1.85, z - 0.95], [x, 2.1, z - 1.08], [x, 2.22, z - 1.12]], [0.2, 0.17, 0.13, 0.11], 10, coat);
  vb.tube([[x, 2.22, z - 1.12], [x, 2.05, z - 1.35], [x, 1.88, z - 1.55]], [0.11, 0.085, 0.07], 10, coat);
  vb.ellipsoid([x, 1.86, z - 1.56], [0.075, 0.07, 0.08], 8, 6, { layer: LAYER.leather, color: [0.2, 0.13, 0.08], kind: VK.plain, rough: 0.6 });
  for (const s of [-1, 1]) vb.ellipsoid([x + s * 0.085, 2.12, z - 1.28], [0.015, 0.02, 0.025], 6, 4, { color: [0.03, 0.03, 0.03], rough: 0.2 });   // eyes
  vb.tube([[x, 2.0, z - 1.5], [x + 0.09, 2.0, z - 1.3], [x + 0.1, 2.15, z - 1.15]], 0.01, 3, { layer: LAYER.leather, color: [0.25, 0.15, 0.08], kind: VK.plain, detail: true });   // bridle
  for (const s of [-1, 1]) vb.box([x + s * 0.07, 2.32, z - 1.18], [0.025, 0.07, 0.03], coat);           // ears
  vb.box([x, 2.0, z - 0.95], [0.04, 0.22, 0.25], mane, [[1, 0, 0], [0, 0.8, 0.6], [0, -0.6, 0.8]]);
  vb.tube([[x, 1.55, z + 0.8], [x, 1.2, z + 1.05], [x, 0.85, z + 1.08]], [0.07, 0.06, 0.03], 6, mane);   // tail
  vb.box([x, 1.82, z - 0.1], [0.34, 0.05, 0.3], { layer: LAYER.cloth, color: [0.55, 0.12, 0.08], kind: VK.plain });   // saddle cloth
  vb.lathe([[0.15, 0], [0.17, 0.03]], 10, { kind: VK.plain, color: [0.72, 0.5, 0.25], metal: 0.9, rough: 0.35 }, [x, 1.95, z - 0.75], [0.5, 0, 0]);   // bronze collar
}
function horseLeg(vb) {
  const coat = { layer: LAYER.leather, color: [0.42, 0.26, 0.14], kind: VK.plain, rough: 0.7 };
  // muscled upper leg, a knobbly knee, a slim cannon bone, the fetlock and a flared hoof
  vb.tube([[0, 0.05, 0], [0, -0.3, 0.03], [0, -0.52, 0.04], [0, -0.58, 0.04], [0, -0.95, 0.0], [0, -1.04, -0.02], [0, -1.08, -0.04]], [0.13, 0.09, 0.065, 0.068, 0.045, 0.058, 0.05], 8, coat);
  vb.lathe([[0.05, 0], [0.065, -0.08], [0.07, -0.1], [0.001, -0.1]], 10, { color: [0.12, 0.1, 0.08], rough: 0.6 }, [0, -1.08, -0.04], [-Math.PI / 2, 0, 0]);
}
VModels.chariot = () => {
  const vb = new VB(), wood = { layer: LAYER.oak_planks, color: [0.62, 0.46, 0.28], kind: VK.plain, rough: 0.75 }, bronze = { kind: VK.plain, color: [0.72, 0.5, 0.25], metal: 0.9, rough: 0.35 };
  // the car: a floor over the axle and a curved front screen faced with painted hide and bronze
  vb.box([0, 0.85, 0.35], [0.6, 0.04, 0.45], wood);
  const screen = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI * 0.95 + (i / 8) * Math.PI * 0.9; screen.push([Math.cos(a) * 0.62, Math.sin(a) * 0.5 + 0.35]); }
  for (let i = 0; i < screen.length - 1; i++) { const [x0, z0] = screen[i], [x1, z1] = screen[i + 1]; vb._wrap((mb) => mb.quad([[x0, 0.88, z0], [x1, 0.88, z1], [x1, 1.75, z1], [x0, 1.75, z0]], [[0, 0], [1, 0], [1, 1], [0, 1]], { layer: LAYER.leather, color: [0.62, 0.2, 0.12] }, [[x0, 0, z0 - 0.35], [x1, 0, z1 - 0.35], [x1, 0, z1 - 0.35], [x0, 0, z0 - 0.35]].map((n) => { const l = Math.hypot(n[0], n[2]) || 1; return [n[0] / l, 0, n[2] / l]; })), { kind: VK.plain }); }
  vb.tube(screen.map(([x, z]) => [x, 1.76, z]), 0.03, 6, bronze);
  vb.decal([0, 1.35, -0.17], [0, 0, -1], [0, 1, 0], [0.42, 0.42], 2);
  vb.tube([[-1.0, 0.7, 0.35], [1.0, 0.7, 0.35]], 0.05, 8, wood);                         // axle
  // the draught pole and yoke out to the horses
  vb.tube([[0, 0.85, -0.1], [0, 1.2, -1.2], [0, 1.85, -2.6]], 0.06, 8, wood);
  vb.tube([[-0.85, 1.9, -2.6], [0, 1.95, -2.6], [0.85, 1.9, -2.6]], 0.06, 8, wood);
  for (const s of [-1, 1]) { vb.tube([[s * 0.55, 1.95, -2.6], [s * 0.4, 1.6, -0.2], [s * 0.2, 1.3, 0.0]], 0.012, 3, { layer: LAYER.leather, color: [0.25, 0.15, 0.08], kind: VK.plain, detail: true }); horseBody(vb, s * 0.55, -3.1); }
  vb.box([0.3, 0.92, 0.75], [0.18, 0.06, 0.12], wood);                                   // quiver box
  for (let i = 0; i < 6; i++) vb.tube([[0.22 + (i % 3) * 0.07, 0.95, 0.72 + Math.floor(i / 3) * 0.08], [0.22 + (i % 3) * 0.07, 1.45, 0.72 + Math.floor(i / 3) * 0.08]], 0.01, 3, { color: [0.55, 0.45, 0.3], detail: true });
  const parts = {};
  for (const s of [-1, 1]) for (const [lx, lz, nm] of [[-0.18, -0.6, 'F'], [0.18, -0.6, 'F'], [-0.18, 0.6, 'R'], [0.18, 0.6, 'R']]) { const lb = new VB(); horseLeg(lb); parts['leg' + nm + (s > 0 ? 'R' : 'L') + (lx > 0 ? 1 : 0)] = { vb: lb, at: [s * 0.55 + lx, 1.2, -3.1 + lz] }; }
  // the two big chariot wheels are drawn by the wheel system; the horses' hidden wheels pull and steer
  const wheels = [{ x: -1.0, y: 0.7, z: 0.35, r: 0.7, w: 0.12, steer: 0, drive: 0 }, { x: 1.0, y: 0.7, z: 0.35, r: 0.7, w: 0.12, steer: 0, drive: 0 },
    { x: -0.55, y: 0.35, z: -3.1, r: 0.35, steer: 1, drive: 1, hidden: true }, { x: 0.55, y: 0.35, z: -3.1, r: 0.35, steer: 1, drive: 1, hidden: true }];
  return { vb, wheels, wheelR: 0.7, wheelW: 0.12, wheelFn: (wv) => chariotWheel(wv, 0.7, 0.12), parts };
};
// the horses gallop with the ground speed; legs swing in a diagonal gait
function vHorseGallop(v, dt) {
  const st = v.state, N = v.nodes;
  const sp = v.vel.dot(v.fwd(_v1));
  st.gait = (st.gait || 0) + sp * dt * 1.4;
  const amp = clamp(Math.abs(sp) / 6, 0, 1) * 0.6;
  for (const k in N) {
    if (!k.startsWith('leg')) continue;
    const front = k[3] === 'F', right = k[4] === 'R', inner = k[5] === '1';
    const ph = st.gait + (front ? 0 : Math.PI) + (inner ? 0.6 : 0) + (right ? Math.PI * 0.5 : 0);
    for (const kk of ['g', 's']) N[k][kk].rotation.x = Math.sin(ph) * amp;
  }
}

// ---------------------------------------------------------------- river sailing barge
VModels.barge = () => {
  const vb = new VB(), wood = { layer: LAYER.oak_planks, color: [0.6, 0.44, 0.28], kind: VK.plain, rough: 0.8 };
  const L = 12, B = 1.8, D = 1.3;
  // a long shallow hull rising to a curled stern post and a raised prow
  const st = [];
  for (let i = 0; i <= 10; i++) {
    const k = i / 10, z = lerp(-L / 2, L / 2, k);
    const w = B * Math.sin(Math.min(1, Math.min(k, 1 - k) / 0.18) * Math.PI / 2) * 0.96 + 0.04;
    const rise = Math.pow(Math.abs(k - 0.5) * 2, 3) * 1.1;
    st.push([[-w, D + rise, z], [-w * 0.95, 0.6 + rise * 0.6, z], [-w * 0.55, 0.12 + rise * 0.5, z], [0, rise * 0.45, z], [w * 0.55, 0.12 + rise * 0.5, z], [w * 0.95, 0.6 + rise * 0.6, z], [w, D + rise, z]]);
  }
  vb._wrap((mb) => loftRings(mb, st, Object.assign({}, wood), [false, false]), { kind: VK.plain });
  for (let i = 1; i < 10; i++) { const a = st[i], b = st[i + 1]; vb._wrap((mb) => mb.quad([[a[0][0] * 0.95, 0.75, a[0][2]], [a[6][0] * 0.95, 0.75, a[6][2]], [b[6][0] * 0.95, 0.75, b[6][2]], [b[0][0] * 0.95, 0.75, b[0][2]]], [[0, 0], [1, 0], [1, 1], [0, 1]], { color: [0.55, 0.45, 0.32] }, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]), { kind: VK.deck }); }
  vb.tube([[0, D + 1.0, L / 2 - 0.2], [0, D + 2.0, L / 2 + 0.3], [0, D + 2.3, L / 2 - 0.2]], 0.14, 8, wood);   // curled stern post
  vb.tube([[0, D + 1.0, -L / 2 + 0.2], [0, D + 1.7, -L / 2 - 0.3]], 0.12, 8, wood);
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) vb.box([s * B * 0.98, D - 0.05, -4.5 + i], [0.04, 0.05, 0.42], { layer: LAYER.cloth, color: i % 2 ? [0.15, 0.35, 0.55] : [0.85, 0.75, 0.3], kind: VK.plain, detail: true });   // painted rail
  // a cabin of reeds and cloth amidships, the steering oar at the stern
  vb.bbox([0, 1.45, 1.6], [1.0, 0.7, 1.2], 0.1, { layer: LAYER.cloth, color: [0.82, 0.74, 0.55], kind: VK.plain, rough: 0.9 });
  vb.box([0, 2.2, 1.6], [1.15, 0.06, 1.35], { layer: LAYER.thatch !== undefined ? LAYER.thatch : LAYER.cloth, color: [0.7, 0.6, 0.35], kind: VK.plain, rough: 0.95 });
  vb.tube([[0.8, 2.6, 5.6], [1.1, 0.2, 6.6]], 0.05, 6, wood); vb.box([1.12, 0.35, 6.75], [0.04, 0.3, 0.2], wood);
  vb.decal([B * 0.99, 1.0, -3.5], [1, 0, 0], [0, 1, 0], [0.6, 0.6], 2); vb.decal([-B * 0.99, 1.0, -3.5], [-1, 0, 0], [0, 1, 0], [0.6, 0.6], 2);
  // the mast and a square sail on a yard that swings with the helm; its foot is set high, above the helmsman's eye line
  vb.tube([[0, 0.7, -1.2], [0, 9.6, -1.2]], 0.1, 8, wood);
  const sail = new VB();
  sail.tube([[-2.8, 8.3, 0], [2.8, 8.3, 0]], 0.06, 6, wood); sail.tube([[-2.6, 5.0, 0], [2.6, 5.0, 0]], 0.05, 6, wood);
  const rows = []; for (let i = 0; i <= 4; i++) { const t = i / 4, y = lerp(5.05, 8.25, t), bell = Math.sin(t * Math.PI) * 0.45; rows.push([[-2.7, y, bell * 0.6], [0, y, bell], [2.7, y, bell * 0.6], [2.7, y, bell * 0.6 + 0.01], [0, y, bell + 0.01], [-2.7, y, bell * 0.6 + 0.01]]); }
  sail._wrap((mb) => loftRings(mb, rows, { color: [0.92, 0.88, 0.76] }, [false, false]), { kind: VK.canvas });
  for (let i = 0; i < 3; i++) sail.box([0, 5.7 + i * 0.95, 0.42], [2.5, 0.1, 0.02], { kind: VK.canvas, color: [0.65, 0.2, 0.1], detail: true });
  return { vb, hull: { len: L, beam: B * 2, draft: 0.5, deckY: 0.75, box: false }, parts: { sail: { vb: sail, at: [0, 0, -1.2] } } };
};

// ---------------------------------------------------------------- definitions
VEH.define('suv', { clean: true, rims: 'alloy', name: 'Ranger utility vehicle', blurb: 'quick, four seats, roof gun', model: VModels.suv, phys: 'wheeled', mass: 2200, health: 520, armor: 0.85, susp: 0.26, power: 12000, vmax: 36, steer: 0.6, drag: 0.8, antiRoll: 2.6, grip: 1.35, ram: 1, ramSpeed: 3, sound: 'piston', idleHz: 30, topHz: 120, exhaust: [0.5, 0.5, 2.3], engine: [0, 1.2, -1.8], lampPos: [0, 1.1, -2.4], paint: [[0.3, 0.32, 0.3], [0.26, 0.27, 0.26], [0.2, 0.21, 0.2]], wear: 0.15, dirt: 0.25, clearance: 0.55, gears: 6, closed: true,
  seats: [{ role: 'driver', eye: [-0.42, 1.95, -0.25] }, { role: 'passenger', eye: [0.42, 1.95, -0.25] }, { role: 'passenger', eye: [-0.42, 1.95, 0.95] },
    { role: 'roof gunner', eye: [0, 2.85, 0.95], figure: [0, 1.9, 0.9], camDist: 7, turret: { yaw: 'gun', pitch: 'gun', rate: 3, minPitch: -0.3, maxPitch: 0.7 }, weapons: [MG('gun', [0, 0.065, -0.7], { label: 'roof MG', dmg: 10 })] }],
  cam: { dist: 7, height: 2.2 } });
VEH.define('crawler', { name: 'Regolith crawler', blurb: 'pressurised six-wheel cabin', cat: 'space', model: VModels.crawler, phys: 'wheeled', mass: 3600, health: 700, susp: 0.4, power: 9000, vmax: 11, steer: 0.45, steerFade: 0.02, drag: 0.4, antiRoll: 1.8, grip: 1.2, ram: 2, ramSpeed: 3, sound: 'electric', idleHz: 160, topHz: 420, lampPos: [0, 1.5, -2.4], paint: [[0.92, 0.92, 0.9], [0.92, 0.92, 0.9], [0.92, 0.92, 0.9]], wear: 0.2, dirt: 0.5, clearance: 0.9, dusty: 2, closed: true, stepH: 2.1,
  seats: [{ role: 'driver', eye: [-0.4, 2.15, -1.6] }, { role: 'passenger', eye: [0.4, 2.15, -1.6] }, { role: 'passenger', eye: [0, 2.15, 0.6] }],
  cam: { dist: 9, height: 2.6 } });
VEH.define('chariot', { name: 'Sun war chariot', blurb: 'two horses, a driver and an archer', cat: 'ancient', model: VModels.chariot, phys: 'wheeled', mass: 900, health: 260, susp: 0.22, power: 5200, vmax: 15, steer: 0.55, drag: 0.6, antiRoll: 3, grip: 1.3, ram: 1, ramSpeed: 4, sound: 'hooves', paint: [[0.62, 0.2, 0.12], [0.62, 0.2, 0.12], [0.62, 0.2, 0.12]], wear: 0.4, dirt: 0.35, clearance: 0.75, com: [0, 1.0, -1.4], noMarks: false, anim: vHorseGallop, crashDamage: 2,
  seats: [{ role: 'charioteer', eye: [-0.2, 2.45, 0.3], figure: [-0.2, 1.65, 0.3] }, { role: 'archer', eye: [0.25, 2.45, 0.55], figure: [0.25, 1.65, 0.55], camDist: 7, aimCam: true, weapons: [{ name: 'bow', label: 'Bow', kind: 'bullet', rate: 1.4, speed: 70, dmg: 35, spread: 0.01, muzzles: [[0.25, 2.2, -0.3]] }] }],
  cam: { dist: 8, height: 2.4 } });
VEH.define('barge', { name: 'Reed river barge', blurb: 'a sail and a steering oar', cat: 'ancient', model: VModels.barge, phys: 'boat', mass: 7000, health: 600, power: 11000, vmax: 6, turn: 0.22, bank: 0.03, keel: 2.2, hullDrag: 0.14, sound: 'hooves', paint: [[0.6, 0.44, 0.28], [0.6, 0.44, 0.28], [0.6, 0.44, 0.28]], wear: 0.4, dirt: 0.25, ram: 1, ramSpeed: 3, com: [0, 0.7, 0.3],
  seats: [{ role: 'helmsman', eye: [0.6, 2.9, 5.2], figure: [0.6, 1.0, 5.2], camDist: 16 }].concat([0, 1, 2, 3].map((i) => ({ role: 'passenger', eye: [(i % 2 ? 0.6 : -0.6), 2.4, -3.5 + Math.floor(i / 2) * 1.6], figure: [(i % 2 ? 0.6 : -0.6), 1.0, -3.5 + Math.floor(i / 2) * 1.6] }))),
  cam: { dist: 16, height: 5 } });
