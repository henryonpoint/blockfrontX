// ================================================================ soldiers: block proportioned people, skinned animation, damage, shards
/*
  Soldiers API (window.Soldiers, also window.__ashlar.Soldiers)
    Soldiers.spawn(team, cls, pos, opts) -> soldier    opts = { era, name, squad, remote, yaw, weapon }
    Soldiers.list                         live and dying soldiers
    Soldiers.remove(s), Soldiers.reset()
    Soldiers.count(team)                  alive soldiers on a team
    Soldiers.serialize() -> array         compact snapshot for the network: [id, team, cls, era, x, y, z, yaw, pitch, hp,
                                          state, flags]; flags bit 0 crouch, bit 1 aiming, bit 2 reloading, bit 3 firing
    Soldiers.applySnapshot(arr)           create or move remote soldiers (no AI runs on them; positions are smoothed)
    Soldiers.civilian(pos, opts)          a civilian that can never be harmed (scenery)
  A soldier is also a BX damageable: { kind: 'soldier', team, pos, radius, height, alive(), damage(), name, cls }.
  Soldier events: BX 'kill' (from BX.damage) with the soldier as victim; Battle listens for tickets and score.
*/
const SB = { root: 0, spine: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, legL: 7, shinL: 8, legR: 9, shinR: 10, gun: 11 };
const SOLDIER_RIG = rig([['root', -1, [0, 0.92, 0]], ['spine', 0, [0, 1.0, 0]], ['head', 1, [0, 1.47, 0]], ['armL', 1, [0.27, 1.41, 0]], ['foreL', 3, [0.27, 1.13, 0]], ['armR', 1, [-0.27, 1.41, 0]], ['foreR', 5, [-0.27, 1.13, 0]], ['legL', 0, [0.11, 0.9, 0]], ['shinL', 7, [0.11, 0.48, 0]], ['legR', 0, [-0.11, 0.9, 0]], ['shinR', 9, [-0.11, 0.48, 0]], ['gun', 1, [-0.12, 1.22, 0.3]]]);

const SoldierModels = {
  cache: new Map(),
  // team palettes: Larkspur Accord wears slate blue grey, Cinder Pact wears ochre khaki; armbands carry the team colour
  palette(team, era) {
    const t2 = team === 2;
    const P = {
      ww2: { coat: t2 ? [0.5, 0.42, 0.29] : [0.32, 0.38, 0.44], trousers: t2 ? [0.44, 0.37, 0.26] : [0.28, 0.33, 0.38], helmet: t2 ? [0.42, 0.38, 0.27] : [0.3, 0.35, 0.33] },
      modern: { coat: t2 ? [0.56, 0.48, 0.36] : [0.34, 0.39, 0.34], trousers: t2 ? [0.5, 0.43, 0.32] : [0.31, 0.36, 0.31], helmet: t2 ? [0.5, 0.44, 0.33] : [0.3, 0.34, 0.3] },
      ancient: { coat: t2 ? [0.72, 0.42, 0.22] : [0.78, 0.74, 0.62], trousers: t2 ? [0.55, 0.3, 0.16] : [0.62, 0.6, 0.52], helmet: [0.86, 0.6, 0.34] },
      moon: { coat: [0.88, 0.88, 0.86], trousers: [0.84, 0.84, 0.82], helmet: [0.92, 0.92, 0.9] },
    }[era] || {};
    P.band = t2 ? [0.86, 0.42, 0.18] : [0.36, 0.6, 0.92];
    return P;
  },
  get(era, team, weaponKey) {
    const key = era + '|' + team + '|' + weaponKey;
    let g = this.cache.get(key);
    if (g) return g;
    const mb = this.build(era, team, weaponKey);
    const base = mb.geometry(true);
    const geo = new THREE.InstancedBufferGeometry();
    for (const k of Object.keys(base.attributes)) geo.setAttribute(k, base.attributes[k]);
    geo.setIndex(base.index);
    geo.setAttribute('iShell', new THREE.InstancedBufferAttribute(new Float32Array([0]), 1));
    geo.instanceCount = 1;
    geo.boundingSphere = new THREE.Sphere(V3(0, 1, 0), 1.6);
    g = { geo };
    this.cache.set(key, g);
    return g;
  },
  build(era, team, weaponKey) {
    const M = GK.M, I = SB, P = this.palette(team, era);
    const mb = new ModelBuilder();
    const cloth = (c, bone, extra) => Object.assign({ layer: LAYER.cloth, color: c, rough: 0.95, metal: 0, uvScale: 2.2, bone }, extra);
    const leather = (bone, c = [0.36, 0.25, 0.16]) => ({ layer: LAYER.leather, color: c, rough: 0.7, metal: 0, uvScale: 3, bone });
    const skinC = team === 2 ? [0.82, 0.66, 0.54] : [0.9, 0.78, 0.7];
    const skin = (bone) => ({ layer: LAYER.skin, color: skinC, rough: 0.56, metal: 0, uvScale: 2, bone });
    const box = (c, h, o) => mb.box(c, h, o);
    const moon = era === 'moon', ancient = era === 'ancient', modern = era === 'modern';
    const bulk = moon ? 1.12 : 1;
    // legs: thighs, shins, boots
    for (const s of [1, -1]) {
      const leg = s > 0 ? I.legL : I.legR, shin = s > 0 ? I.shinL : I.shinR;
      box([s * 0.11, 0.69, 0], [0.087 * bulk, 0.215, 0.096 * bulk], cloth(P.trousers, leg));
      box([s * 0.11, 0.3, 0], [0.081 * bulk, 0.19, 0.09 * bulk], ancient ? skin(shin) : cloth(P.trousers, shin));
      if (ancient) { box([s * 0.11, 0.25, 0.02], [0.083, 0.12, 0.094], leather(shin, [0.55, 0.38, 0.22])); box([s * 0.11, 0.035, 0.03], [0.085, 0.035, 0.125], leather(shin, [0.42, 0.28, 0.17])); }
      else if (moon) { box([s * 0.11, 0.08, 0.03], [0.1, 0.08, 0.14], { layer: LAYER.hull_panel, color: [0.3, 0.32, 0.35], rough: 0.5, metal: 0.3, uvScale: 3, bone: shin }); box([s * 0.11, 0.36, 0.0], [0.092, 0.03, 0.1], cloth([0.6, 0.6, 0.58], shin)); }
      else {
        box([s * 0.11, 0.075, 0.03], [0.09, 0.075, 0.13], leather(shin, modern ? [0.36, 0.3, 0.22] : [0.2, 0.14, 0.1]));
        box([s * 0.11, 0.17, 0.0], [0.086, 0.04, 0.096], modern ? leather(shin, [0.34, 0.29, 0.21]) : cloth([0.52, 0.48, 0.38], shin));
        if (modern) box([s * 0.11, 0.5, 0.075], [0.07, 0.06, 0.035], { layer: LAYER.leather, color: [0.16, 0.16, 0.17], rough: 0.6, metal: 0, uvScale: 4, bone: shin });
      }
    }
    // hips and belt
    box([0, 0.86, 0], [0.215 * bulk, 0.085, 0.118 * bulk], ancient ? cloth(P.coat, I.root) : cloth(P.trousers, I.root));
    // torso
    box([0, 1.18, 0], [0.225 * bulk, 0.26, 0.128 * bulk], cloth(P.coat, I.spine));
    box([0, 1.45, 0.0], [0.1, 0.03, 0.1], cloth(P.coat, I.spine));
    if (ancient) {
      // leather cuirass, bronze studs, a skirt of strips
      box([0, 1.2, 0], [0.235, 0.21, 0.136], leather(I.spine, [0.58, 0.4, 0.24]));
      for (let i = 0; i < 6; i++) for (const s of [1, -1]) mb.ellipsoid([s * 0.06 * (i % 3 + 0.5), 1.08 + Math.floor(i / 3) * 0.16, 0.14], [0.012, 0.012, 0.006], 6, 4, Object.assign({}, M.bronze, { bone: I.spine }));
      for (let i = 0; i < 7; i++) box([(i - 3) * 0.062, 0.86, 0.125], [0.028, 0.09, 0.008], leather(I.root, [0.5, 0.34, 0.2]));
      box([0, 0.95, 0], [0.24, 0.025, 0.14], Object.assign({}, M.bronze, { bone: I.spine }));
    } else if (moon) {
      box([0, 1.2, -0.2], [0.18, 0.22, 0.08], { layer: LAYER.hull_panel, color: [0.86, 0.87, 0.88], rough: 0.4, metal: 0.2, uvScale: 3, bone: I.spine });
      box([0, 1.28, -0.285], [0.12, 0.08, 0.012], { layer: LAYER.hull_panel, color: [0.3, 0.32, 0.35], rough: 0.4, metal: 0.4, uvScale: 3, bone: I.spine });
      box([0, 1.22, 0.14], [0.12, 0.08, 0.02], { layer: LAYER.hull_panel, color: [0.3, 0.32, 0.35], rough: 0.4, metal: 0.4, uvScale: 3, bone: I.spine });
      for (let i = 0; i < 3; i++) box([-0.06 + i * 0.05, 1.24, 0.162], [0.012, 0.012, 0.004], GK.glow(i === 0 ? [0.4, 1, 0.5] : i === 1 ? [1, 0.7, 0.2] : P.band, 6));
      box([0, 0.95, 0], [0.245, 0.03, 0.14], cloth([0.6, 0.6, 0.58], I.spine));
    } else {
      // webbing: belt, braces, pouches, a canteen
      box([0, 0.95, 0], [0.232, 0.032, 0.136], leather(I.spine, modern ? [0.3, 0.28, 0.22] : [0.42, 0.36, 0.22]));
      box([0, 0.95, 0.137], [0.025, 0.022, 0.006], Object.assign({}, M.worn, { bone: I.spine }));
      for (const s of [1, -1]) { box([s * 0.1, 1.2, 0.131], [0.022, 0.25, 0.005], leather(I.spine, modern ? [0.3, 0.28, 0.22] : [0.42, 0.36, 0.22])); box([s * 0.1, 1.2, -0.131], [0.022, 0.25, 0.005], leather(I.spine, modern ? [0.3, 0.28, 0.22] : [0.42, 0.36, 0.22])); }
      for (const x of [-0.15, -0.06, 0.06, 0.15]) box([x, 1.0, 0.15], [0.038, 0.045, 0.024], leather(I.spine, modern ? [0.34, 0.33, 0.27] : [0.44, 0.38, 0.24]));
      mb.tube([[0.2, 0.86, -0.06], [0.2, 0.98, -0.06]], [0.045, 0.045], 10, cloth([0.32, 0.3, 0.24], I.root));
      if (modern) {
        // plate carrier with magazine pouches
        box([0, 1.2, 0.0], [0.235, 0.2, 0.15], { layer: LAYER.leather, color: team === 2 ? [0.5, 0.45, 0.34] : [0.3, 0.33, 0.29], rough: 0.7, metal: 0, uvScale: 4, bone: I.spine });
        for (const x of [-0.12, 0, 0.12]) box([x, 1.1, 0.165], [0.045, 0.06, 0.02], { layer: LAYER.leather, color: [0.26, 0.27, 0.24], rough: 0.7, metal: 0, uvScale: 4, bone: I.spine });
        box([0, 1.35, -0.16], [0.12, 0.06, 0.03], leather(I.spine, [0.22, 0.22, 0.2]));
      } else {
        box([0, 1.15, -0.16], [0.15, 0.14, 0.045], cloth([0.38, 0.36, 0.28], I.spine));
        mb.tube([[-0.15, 1.3, -0.17], [0.15, 1.3, -0.17]], [0.04, 0.04], 10, cloth([0.3, 0.28, 0.22], I.spine));
      }
    }
    // arms: sleeves, armbands with the team colour, hands
    for (const s of [1, -1]) {
      const arm = s > 0 ? I.armL : I.armR, fore = s > 0 ? I.foreL : I.foreR;
      box([s * 0.27, 1.28, 0], [0.074 * bulk, 0.15, 0.08 * bulk], ancient ? skin(arm) : cloth(P.coat, arm));
      if (ancient) box([s * 0.27, 1.37, 0], [0.08, 0.06, 0.085], cloth(P.coat, arm));
      // wide armbands with a faint glow so the team reads at mid range and in shade
      box([s * 0.27, 1.3, 0], [0.08 * bulk, 0.048, 0.086 * bulk], cloth(P.band, arm, { emissive: 0.07 }));
      box([s * 0.27, 0.99, 0], [0.068 * bulk, 0.15, 0.074 * bulk], ancient ? skin(fore) : cloth(P.coat, fore));
      if (ancient) box([s * 0.27, 0.97, 0], [0.072, 0.07, 0.078], Object.assign({}, M.bronze, { bone: fore }));
      box([s * 0.27, 0.8, 0.0], [0.055, 0.058, 0.06], modern ? leather(fore, [0.2, 0.19, 0.17]) : moon ? cloth([0.8, 0.8, 0.78], fore) : skin(fore));
    }
    // insignia on the left shoulder: Larkspur's three petals, Cinder Pact's ember diamond (invented emblems)
    this.insignia(mb, team, [0.27 * bulk + 0.076 * bulk, 1.35, 0], I.armL, 1);
    // head and face
    if (!moon) {
      box([0, 1.6, 0], [0.12, 0.13, 0.12], skin(I.head));
      for (const s of [1, -1]) { box([s * 0.05, 1.62, 0.121], [0.018, 0.012, 0.003], { color: [0.08, 0.07, 0.06], rough: 0.2, metal: 0, bone: I.head }); box([s * 0.05, 1.645, 0.121], [0.026, 0.006, 0.004], { color: [0.24, 0.17, 0.12], rough: 0.8, metal: 0, bone: I.head }); box([s * 0.122, 1.6, 0], [0.006, 0.03, 0.02], skin(I.head)); }
      box([0, 1.58, 0.128], [0.016, 0.03, 0.012], skin(I.head));
      box([0, 1.525, 0.122], [0.035, 0.006, 0.003], { color: [0.45, 0.25, 0.22], rough: 0.6, metal: 0, bone: I.head });
    }
    if (era === 'ww2') {
      // steel helmet with chipped paint and a chin strap
      const chip = (p) => { const n = rand01(Math.round(p[0] * 60), Math.round(p[1] * 60), Math.round(p[2] * 60), 3); return n > 0.86 ? [0.42, 0.42, 0.4] : P.helmet.map((v) => v * (0.92 + n * 0.12)); };
      mb.ellipsoid([0, 1.69, 0.0], [0.165, 0.12, 0.175], 18, 10, { layer: LAYER.iron, colorFn: chip, rough: 0.6, metal: 0.25, uvScale: 3, bone: I.head }, (d) => (d[1] < -0.05 ? 0.4 : 1));
      mb.tube([[0, 1.68, -0.01], [0, 1.69, -0.01]], [0.19, 0.19], 20, { layer: LAYER.iron, colorFn: chip, rough: 0.6, metal: 0.25, bone: I.head }, 0.92);
      for (const s of [1, -1]) box([s * 0.125, 1.56, 0.02], [0.004, 0.09, 0.01], leather(I.head, [0.3, 0.22, 0.14]));
      this.insignia(mb, team, [0, 1.73, 0.17], I.head, 0, 0.55);
      mb.tube([[0, 1.705, -0.01], [0, 1.735, -0.01]], [0.18, 0.178], 20, cloth(P.band, I.head, { emissive: 0.05 })); // team band round the helmet
    } else if (modern) {
      mb.ellipsoid([0, 1.69, 0.0], [0.155, 0.12, 0.165], 18, 10, { layer: LAYER.leather, color: P.helmet, rough: 0.7, metal: 0, uvScale: 4, bone: I.head }, (d) => (d[1] < -0.1 ? 0.3 : 1));
      for (const s of [1, -1]) box([s * 0.15, 1.66, 0.0], [0.012, 0.018, 0.06], { layer: LAYER.iron, color: [0.2, 0.2, 0.2], rough: 0.5, metal: 0.6, uvScale: 3, bone: I.head });
      box([0, 1.73, 0.16], [0.03, 0.025, 0.02], { layer: LAYER.iron, color: [0.18, 0.18, 0.19], rough: 0.5, metal: 0.6, uvScale: 3, bone: I.head });
      box([0, 1.66, 0.13], [0.11, 0.025, 0.012], { color: [0.08, 0.1, 0.12], rough: 0.08, metal: 0.6, bone: I.head });
      box([0, 1.66, 0.0], [0.15, 0.01, 0.15], leather(I.head, [0.15, 0.15, 0.15]));
      mb.tube([[0, 1.7, -0.005], [0, 1.73, -0.005]], [0.169, 0.167], 20, cloth(P.band, I.head, { emissive: 0.05 })); // team band round the helmet
    } else if (ancient) {
      // bronze helmet with cheek guards and a crest in the team colour
      mb.ellipsoid([0, 1.67, 0.0], [0.15, 0.14, 0.16], 18, 10, Object.assign({}, M.bronze, { bone: I.head }), (d) => (d[1] < -0.2 ? 0.5 : 1));
      for (const s of [1, -1]) box([s * 0.11, 1.56, 0.06], [0.03, 0.07, 0.06], Object.assign({}, M.bronze, { bone: I.head }));
      box([0, 1.84, -0.02], [0.022, 0.06, 0.17], cloth(team === 2 ? [0.7, 0.2, 0.1] : [0.2, 0.36, 0.7], I.head, { rough: 1, uvScale: 6 }));
    } else if (moon) {
      mb.ellipsoid([0, 1.62, 0.0], [0.19, 0.19, 0.19], 22, 16, { layer: LAYER.hull_panel, color: [0.92, 0.92, 0.9], rough: 0.35, metal: 0.15, uvScale: 3, bone: I.head });
      mb.ellipsoid([0, 1.62, 0.035], [0.155, 0.12, 0.165], 20, 14, { color: [0.6, 0.45, 0.2], rough: 0.04, metal: 1, bone: I.head });
      box([0, 1.43, 0], [0.13, 0.03, 0.13], { layer: LAYER.hull_panel, color: [0.3, 0.32, 0.35], rough: 0.4, metal: 0.4, uvScale: 3, bone: I.head });
      box([0.12, 1.75, 0], [0.012, 0.04, 0.012], GK.glow(P.band, 7));
      mb.tube([[0, 1.6, -0.005], [0, 1.64, -0.005]], [0.198, 0.198], 22, cloth(P.band, I.head, { emissive: 0.08 })); // white suits: the team colour rings the helmet
    }
    // the weapon rides on its own bone
    if (weaponKey) this.appendWeapon(mb, weaponKey);
    return mb;
  },
  // BX perf: the weapon alone, in the same rig space, so bodies and guns batch separately
  appendWeapon(mb, weaponKey) {
    const d = WEAPONS[weaponKey];
    if (d) {
      const g = GK.build(d.model);
      const pv = SOLDIER_RIG.bones[SB.gun].pivot;
      let m;
      // the gun frame points its barrel down -Z; soldiers face +Z, so turn it around
      if (d.kind === 'melee' || d.kind === 'throw' || d.kind === 'c4') m = gkMatrix(pv[0], pv[1], pv[2], g.rh.axisZ ? 0 : -1.2, Math.PI, 0);
      else if (g.bow) m = gkMatrix(pv[0] + 0.2, pv[1] + 0.05, pv[2] + 0.1, 0, Math.PI, 0.25);
      else m = gkMatrix(pv[0], pv[1], pv[2], 0, Math.PI, 0);
      for (const part of [g.body, g.mag, g.bolt, g.extra]) if (part && part.n && !(part === g.extra && g.shield)) mbAppend(mb, part, m, SB.gun);
      if (g.shield) mbAppend(mb, g.extra, gkMatrix(0.36, 1.05, 0.12, 0, Math.PI / 2 + 0.2, 0, 0.9), SB.foreL);
    }
    return mb;
  },
  baseCache: new Map(),
  // BX perf: plain skinned geometry for the instanced batches: a body per era and team, a gun per weapon
  base(kind, a, b) {
    const key = kind + '|' + a + '|' + b;
    let g = this.baseCache.get(key);
    if (g) return g;
    const mb = kind === 'body' ? this.build(a, b, null) : this.appendWeapon(new ModelBuilder(), a);
    g = mb.geometry(true);
    this.baseCache.set(key, g);
    return g;
  },
  insignia(mb, team, at, bone, side, s = 1) {
    // side 1: on the +X face of the sleeve; side 0: on the front of the helmet
    const k = 0.035 * s;
    const place = (u, v) => side === 1 ? [at[0], at[1] + v, at[2] + u] : [at[0] + u, at[1] + v, at[2]];
    const dark = { color: [0.08, 0.09, 0.1], rough: 0.8, metal: 0, bone };
    const plate = side === 1 ? [0.004, k * 1.3, k * 1.3] : [k * 1.3, k * 1.3, 0.004];
    mb.box(place(0, 0), plate, dark);
    const col = team === 2 ? [0.95, 0.5, 0.15] : [0.62, 0.8, 1.0];
    const o = { color: col, rough: 0.5, metal: 0, bone, emissive: 0.15 };
    if (team === 2) {
      // ember diamond with a notch: Cinder Pact
      const P = [[0, k * 1.1], [k * 0.75, 0], [0, -k * 1.1], [-k * 0.75, 0]];
      const pts = P.map(([u, v]) => place(u, v));
      const off = side === 1 ? [0.006, 0, 0] : [0, 0, 0.006];
      mb.quad(pts.map((p) => v3add(p, off)), [[0, 0], [1, 0], [1, 1], [0, 1]], o);
      mb.box(v3add(place(0, -k * 0.15), v3mul(off, 1.6)), side === 1 ? [0.002, k * 0.35, k * 0.2] : [k * 0.2, k * 0.35, 0.002], dark);
    } else {
      // three petals around a dot: Larkspur Accord
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2 + Math.PI / 2, u = Math.cos(a) * k * 0.55, v = Math.sin(a) * k * 0.55;
        mb.ellipsoid(v3add(place(u, v), side === 1 ? [0.004, 0, 0] : [0, 0, 0.004]), side === 1 ? [0.003, k * 0.42, k * 0.42] : [k * 0.42, k * 0.42, 0.003], 8, 5, o);
      }
      mb.ellipsoid(v3add(place(0, 0), side === 1 ? [0.006, 0, 0] : [0, 0, 0.006]), side === 1 ? [0.003, k * 0.2, k * 0.2] : [k * 0.2, k * 0.2, 0.003], 6, 4, { color: [0.95, 0.92, 0.7], rough: 0.4, metal: 0.3, bone });
    }
  },
};

const NAMES_A = ['Ash', 'Bram', 'Cole', 'Dov', 'Ezra', 'Finn', 'Gale', 'Hale', 'Ivo', 'Jory', 'Kit', 'Lark', 'Milo', 'Nash', 'Orrin', 'Pell', 'Quill', 'Rook', 'Sorrel', 'Tamsin', 'Uma', 'Vale', 'Wren', 'Yara', 'Zed', 'Ren', 'Juno', 'Teo', 'Iris', 'Noor'];
const NAMES_B = ['Ardent', 'Birch', 'Calder', 'Dunmore', 'Ellery', 'Fallow', 'Garrow', 'Holt', 'Ingram', 'Jessop', 'Kerrow', 'Lowell', 'Marsh', 'Northey', 'Oakes', 'Penn', 'Quarry', 'Rowe', 'Stroud', 'Thorne', 'Upton', 'Varley', 'Weir', 'Yeo'];
let _soldierId = 1;
const _sm4a = new THREE.Matrix4(), _sm4b = new THREE.Matrix4(), _seu = new THREE.Euler(), _sv1 = V3(), _sv2 = V3(), _sv3 = V3();

class Soldier {
  constructor(team, cls, pos, o = {}) {
    this.id = o.id || _soldierId++; this.netId = this.id; this.kind = 'soldier';
    this.team = team; this.cls = cls; this.era = o.era || Weapons.currentEra(); this.squad = o.squad || null;
    const lo = LOADOUTS[this.era][cls] || LOADOUTS.ww2.assault;
    this.primary = o.weapon || lo[0]; this.secondary = lo[1]; this.grenade = lo.find((k) => WEAPONS[k] && WEAPONS[k].kind === 'throw') || null;
    this.weaponKey = this.primary; this.weapon = WEAPONS[this.primary];
    this.name = o.name || (NAMES_A[(this.id * 7 + team) % NAMES_A.length] + ' ' + NAMES_B[(this.id * 13 + team * 5) % NAMES_B.length]);
    this.pos = pos.clone(); this.vel = V3(); this.yaw = o.yaw || 0; this.pitch = 0; this.bodyYaw = this.yaw;
    this.maxHp = (CLASSES[cls] || CLASSES.assault).hp; this.hp = this.maxHp; this.dead = false; this.deadT = 0; this.shattered = false;
    this.radius = 0.3; this.crouch = 0; this.crouching = false; this.onGround = false; this.civilian = !!o.civilian;
    this.mag = this.weapon.mag; this.reserve = this.weapon.reserve * 2; this.cd = 0; this.reloadT = -1; this.fireT = 0; this.throwT = -1; this.swingT = -1;
    this.gait = Math.random() * 6; this.speedNow = 0; this.aim = 0; this.hitT = 0; this.remote = !!o.remote;
    this.kills = 0; this.deaths = 0; this.score = 0;
    this.light = V4(0, 0, 0, 1);
    this.brain = null;
    this.lastHitBy = null; this.lastHitT = -99;
    this._buildMesh();
    BX.registerDamageable(this);
  }
  get height() { return this.crouching ? 1.32 : 1.8; }
  alive() { return !this.dead; }
  eye(out = V3()) { return out.set(this.pos.x, this.pos.y + (this.crouching ? 1.15 : 1.6), this.pos.z); }
  _buildMesh() {
    // BX perf: soldiers are drawn by SoldierBatch (one instanced call per body type and per gun). mesh and shadow
    // stay as plain objects whose visible flags the systems set; mat.uniforms holds the pose and shading inputs.
    if (!this.mat) {
      this.mat = { uniforms: { uBones: { value: Array.from({ length: 24 }, () => new THREE.Matrix4()) }, uLight: { value: V4(0, 0, 0, 1) }, uHit: { value: 0 }, uWetness: { value: 0 }, uDissolve: { value: 0 } }, dispose() {} };
      this.shadowMat = { dispose() {} };
      this.mesh = new THREE.Object3D(); this.shadow = new THREE.Object3D();
      const n = SOLDIER_RIG.bones.length;
      this.pose = { rot: Array.from({ length: n }, () => [0, 0, 0]), pos: Array.from({ length: n }, () => [0, 0, 0]) };
    }
    this.bodyKey = this.era + '|' + this.team; this.gunKey = this.weaponKey;
  }
  setWeapon(key) {
    if (!WEAPONS[key] || key === this.weaponKey) return;
    this.weaponKey = key; this.weapon = WEAPONS[key]; this.mag = this.weapon.mag; this.reloadT = -1;
    this._buildMesh();
  }
  dispose() {
    BX.unregisterDamageable(this);
    if (this.inVehicle && this.inVehicle.seats[0].occupant === this) this.inVehicle.seats[0].occupant = null;
    if (this.mesh) { this.mesh.visible = false; this.shadow.visible = false; }
  }
  // ---------------------------------------------------------------- damage and death
  damage(n, source, kind, info) {
    if (this.dead || this.civilian) return false;
    this.hp -= n; this.hitT = 0.22; this.lastHitBy = source; this.lastHitT = BX.simTime;
    if (this.brain) this.brain.onHurt(source, n, info);
    if (this.hp <= 0) { this.die(source, kind, info); return true; }
    return false;
  }
  die(source, kind, info) {
    this.dead = true; this.hp = 0; this.deadT = 0; this.deaths++;
    this.fallDir = info && info.dir ? Math.atan2(info.dir.x, info.dir.z) - this.yaw : Math.PI;
    if (source && source.kind === 'soldier' && source !== this) { source.kills++; source.score += 100; }
    if (window.Audio && Audio.ready) { const d = this.pos.distanceTo(Audio.listener.pos); if (d < 30) Audio.material('cloth', Math.min(1, 6 / (d + 1))); }
  }
  // break into small voxel shards of their own materials that fade away
  shatter() {
    if (this.shattered) return;
    this.shattered = true;
    const w = Game.world, P = SoldierModels.palette(this.team, this.era);
    const l = w.getLight(Math.floor(this.pos.x), this.pos.y + 0.6, Math.floor(this.pos.z));
    const n = Q.name === 'low' ? 22 : 40;
    const fall = this.fallDir || 0, fx = Math.sin(this.yaw + fall), fz = Math.cos(this.yaw + fall);
    for (let i = 0; i < n; i++) {
      const h = rand01(this.id, i, 3, 11), h2 = rand01(this.id, i, 4, 11), h3 = rand01(this.id, i, 5, 11);
      const along = h * 1.6;
      const p = V3(this.pos.x + fx * along + (h2 - 0.5) * 0.5, this.pos.y + 0.12 + h3 * 0.3, this.pos.z + fz * along + (h3 - 0.5) * 0.5);
      const mat = i % 5 === 0 ? [LAYER.leather, [0.42, 0.32, 0.22]] : i % 7 === 0 ? [LAYER.cloth, P.band] : i % 3 === 0 ? [LAYER.cloth, P.trousers] : [LAYER.cloth, P.coat];
      Entities.debris.push({ p, v: V3((h2 - 0.5) * 2.4, 1.2 + h * 2.2, (h3 - 0.5) * 2.4), r: V3(h * 6, h2 * 6, h3 * 6), w: V3((h - 0.5) * 12, (h2 - 0.5) * 12, (h3 - 0.5) * 12), s: 0.07 + h3 * 0.07, life: 1.4 + h * 1.4, age: 0, layer: mat[0], tint: mat[1].map((v) => v * 1.6), light: l.slice(), leafy: false });
    }
    while (Entities.debris.length > Entities.maxDebris) Entities.debris.shift();
    const c = Effects.litColor([0.5, 0.48, 0.44], l);
    for (let i = 0; i < 10; i++) Effects.parts.push({ type: 0, p: V3(this.pos.x + fx * 0.8 + (Math.random() - 0.5) * 0.8, this.pos.y + 0.3, this.pos.z + fz * 0.8 + (Math.random() - 0.5) * 0.8), v: V3((Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.4, (Math.random() - 0.5) * 0.6), s: 0.25, grow: 0.6, c, a: 0.4, life: 1 + Math.random(), age: 0, rot: Math.random() * 6, g: -0.1 });
    this.mesh.visible = false; this.shadow.visible = false;
  }

  // ---------------------------------------------------------------- movement: an AABB walker with no allocation
  physics(dt, wishX, wishZ, speed, jump) {
    const w = Game.world, gs = window.VEH ? VEH.gravityScale : 1;
    const k = 1 - Math.exp(-dt * (this.onGround ? 10 : 1.5));
    this.vel.x += (wishX * speed - this.vel.x) * k; this.vel.z += (wishZ * speed - this.vel.z) * k;
    const inWater = w.getId(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.4), Math.floor(this.pos.z)) === B.water;
    if (inWater) { this.vel.y = Math.max(this.vel.y - 6 * dt, -2) + 10 * dt; this.vel.x *= 0.92; this.vel.z *= 0.92; }
    else this.vel.y -= 26 * gs * dt;
    if (jump && (this.onGround || inWater)) { this.vel.y = inWater ? 5 : 7.6; this.onGround = false; }
    const hw = this.radius, h = this.height;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(this.vel.x), Math.abs(this.vel.y), Math.abs(this.vel.z)) * dt / 0.3));
    const sdt = dt / steps;
    let ground = false, wall = false;
    for (let s = 0; s < steps; s++) {
      // y
      let ny = this.pos.y + this.vel.y * sdt;
      let hit = aabbHits(w, this.pos.x, ny, this.pos.z, hw, h);
      if (hit) { if (this.vel.y < 0) { this.pos.y = hit.top + 0.0001; ground = true; } else this.pos.y = hit.bottom - h - 0.0001; this.vel.y = 0; } else this.pos.y = ny;
      // x then z, with a small step up for slabs and paths
      for (let ax = 0; ax < 2; ax++) {
        const v = ax === 0 ? this.vel.x : this.vel.z;
        if (!v) continue;
        const nx = this.pos.x + (ax === 0 ? v * sdt : 0), nz = this.pos.z + (ax === 1 ? v * sdt : 0);
        hit = aabbHits(w, nx, this.pos.y, nz, hw, h);
        if (!hit) { this.pos.x = nx; this.pos.z = nz; continue; }
        const rise = hit.top - this.pos.y;
        if ((this.onGround || ground) && rise > 0 && rise <= 0.55 && !aabbHits(w, nx, hit.top + 0.001, nz, hw, h)) { this.pos.x = nx; this.pos.z = nz; this.pos.y = hit.top + 0.001; continue; }
        wall = true;
        if (ax === 0) this.vel.x = 0; else this.vel.z = 0;
      }
    }
    this.onGround = ground || (this.onGround && this.vel.y <= 0 && !!aabbHits(w, this.pos.x, this.pos.y - 0.04, this.pos.z, hw, 0.04));
    if (window.VEH && VEH.ships && (VEH.ships.length || this._deck)) VEH.ride(this, dt, hw); // BX: ship decks carry and hold soldiers
    this.speedNow = lerp(this.speedNow, Math.hypot(this.vel.x, this.vel.z), 1 - Math.exp(-dt * 8));
    return wall;
  }

  // ---------------------------------------------------------------- weapons
  muzzle(out = V3()) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const fx = -0.12, fy = (this.crouching ? 1.0 : 1.3), fz = 0.3 + (this.weapon.kind === 'gun' ? 0.75 : 0.2);
    return out.set(this.pos.x + c * fx + s * fz, this.pos.y + fy + Math.sin(this.pitch) * 0.5, this.pos.z - s * fx + c * fz);
  }
  // fire the held weapon toward a world point with the given aim error (radians)
  fireAt(target, err) {
    const d = this.weapon;
    const eye = this.eye(_sv1), m = this.muzzle(_sv2);
    const dir = _sv3.subVectors(target, eye).normalize();
    if (err > 0) {
      const u = Math.random() * 6.283, r = err * Math.sqrt(Math.random());
      const side = V3(dir.z, 0, -dir.x).normalize(), up = V3().crossVectors(side, dir);
      dir.addScaledVector(side, Math.cos(u) * r).addScaledVector(up, Math.sin(u) * r).normalize();
    }
    if (d.kind === 'gun' || d.kind === 'bow') {
      const dmgK = Soldiers.dmgScale;
      for (let i = 0; i < d.pellets; i++) {
        let dd = dir;
        if (d.pellets > 1) { dd = dir.clone().add(V3((Math.random() - 0.5) * d.spread[0], (Math.random() - 0.5) * d.spread[0], (Math.random() - 0.5) * d.spread[0])).normalize(); }
        Ballistics.fire({ pos: eye, dir: dd, speed: d.kind === 'bow' ? d.speed * 0.9 : d.speed, dmg: (d.kind === 'bow' ? d.dmg * 0.8 : d.dmg) * dmgK, kind: d.proj, src: this, team: this.team, weapon: d.key, grav: d.grav, power: d.power, pen: d.pen, muzzle: m, tracer: d.pellets === 1 || i < 2 });
      }
      this.fireT = 0.06;
      if (d.kind === 'gun') { Soldiers.flash(m, d); }
      WAudio.shot(m, d.sound, false);
      return true;
    }
    return false;
  }
  throwAt(target, key) {
    const d = WEAPONS[key]; if (!d) return;
    const eye = this.eye(_sv1).clone().add(V3(0, 0.25, 0));
    const dx = target.x - eye.x, dz = target.z - eye.z, dist = Math.hypot(dx, dz), dy = target.y - eye.y;
    // 40 degree lob that lands near the target
    const ang = 0.7, g = 9.81 * (window.VEH ? VEH.gravityScale : 1);
    const v2 = g * dist * dist / (2 * Math.cos(ang) ** 2 * Math.max(0.5, dist * Math.tan(ang) - dy));
    const sp = clamp(Math.sqrt(Math.max(1, v2)), 4, 22);
    const dir = V3(dx / (dist || 1) * Math.cos(ang), Math.sin(ang), dz / (dist || 1) * Math.cos(ang));
    Ballistics.fire({ pos: eye, dir, speed: sp, dmg: 0, kind: d.proj, src: this, team: this.team, weapon: key, power: d.power, fuse: d.fuse, grav: 1 });
    WAudio.shot(eye, 'throw', false);
    this.throwT = 0;
  }

  // ---------------------------------------------------------------- animation into the skinning uniforms
  animate(dt, t) {
    const P = this.pose, I = SB;
    for (let i = 0; i < P.rot.length; i++) { const r = P.rot[i], o = P.pos[i]; r[0] = r[1] = r[2] = 0; o[0] = o[1] = o[2] = 0; }
    const amp = clamp(this.speedNow / 2.2, 0, 1), run = clamp((this.speedNow - 3.2) / 2, 0, 1);
    this.gait += dt * this.speedNow * 2.6;
    const g = this.gait;
    this.crouch = lerp(this.crouch, this.crouching ? 1 : 0, 1 - Math.exp(-dt * 10));
    this.aim = lerp(this.aim, this.aiming ? 1 : 0, 1 - Math.exp(-dt * 8));
    const c = this.crouch, a = this.aim;
    // legs
    const swing = Math.sin(g) * (0.55 + run * 0.35) * amp;
    P.rot[I.legL][0] = -swing - c * 1.25; P.rot[I.legR][0] = swing - c * (this.speedNow > 0.5 ? 1.25 : 0.4);
    P.rot[I.shinL][0] = Math.max(0, Math.sin(g + 1.2)) * 0.9 * amp + c * 1.7; P.rot[I.shinR][0] = Math.max(0, Math.sin(g + Math.PI + 1.2)) * 0.9 * amp + c * (this.speedNow > 0.5 ? 1.7 : 1.9);
    if (c > 0.5 && this.speedNow < 0.5) { P.rot[I.legR][0] = -0.2 * c; P.rot[I.shinR][0] = 1.75 * c; P.pos[I.legR][2] = -0.05; }
    P.pos[I.root][1] = -c * 0.36 + Math.abs(Math.cos(g)) * 0.035 * amp - 0.012;
    P.rot[I.root][1] = Math.sin(g) * 0.08 * amp;
    // torso leans into a run and follows the aim
    P.rot[I.spine][0] = run * 0.22 + c * 0.25 - this.pitch * 0.45 * a;
    P.rot[I.spine][1] = -P.rot[I.root][1];
    P.rot[I.head][0] = -this.pitch * (0.55 - 0.45 * a * 0.5) - c * 0.2 - run * 0.15;
    // arms hold the weapon: low ready while moving, shouldered when aiming
    const d = this.weapon, melee = d.kind === 'melee', bow = d.kind === 'bow';
    const ready = 1 - a;
    const aimP = -this.pitch * 0.55 * a;
    P.rot[I.armR][0] = lerp(-0.55, -1.25, a) + aimP; P.rot[I.armR][2] = lerp(0.05, -0.1, a); P.rot[I.armR][1] = lerp(0.3, 0.5, a);
    P.rot[I.foreR][0] = lerp(-0.7, -0.5, a);
    P.rot[I.armL][0] = lerp(-0.9, -1.45, a) + aimP; P.rot[I.armL][2] = lerp(-0.3, -0.25, a); P.rot[I.armL][1] = lerp(-0.6, -0.75, a);
    P.rot[I.foreL][0] = lerp(-0.85, -0.3, a);
    P.rot[I.gun][0] = lerp(0.35, 0, a) + (-this.pitch) * a * 0.55; P.rot[I.gun][1] = lerp(0.35, 0.0, a);
    P.pos[I.gun][1] = lerp(-0.08, 0.1, a); P.pos[I.gun][2] = lerp(0.0, 0.0, a); P.pos[I.gun][0] = lerp(0.04, 0.02, a);
    if (melee || bow) {
      P.rot[I.armR][0] = -0.4 + (bow ? -1.2 * a : 0); P.rot[I.foreR][0] = -0.9; P.rot[I.armL][0] = -0.3 - (bow ? 1.3 * a : 0); P.rot[I.foreL][0] = -0.6; P.rot[I.armL][1] = 0; P.rot[I.armR][1] = 0;
      P.rot[I.gun][0] = 0; P.rot[I.gun][1] = 0; P.pos[I.gun][1] = -0.2;
    }
    if (this.swingT >= 0) { const s = Math.sin(clamp(this.swingT / 0.45, 0, 1) * Math.PI); P.rot[I.armR][0] -= s * 1.8; P.rot[I.armR][2] += s * 0.4; P.rot[I.gun][0] -= s * 1.4; P.pos[I.gun][2] += s * 0.3; P.pos[I.gun][1] += s * 0.35; }
    // reload: the left hand drops to the pouches and back, the weapon tilts
    if (this.reloadT >= 0) {
      const r = clamp(this.reloadT / d.reload, 0, 1), k = Math.sin(r * Math.PI);
      P.rot[I.armL][0] = lerp(P.rot[I.armL][0], -0.2, k); P.rot[I.foreL][0] = lerp(P.rot[I.foreL][0], -1.4, k);
      P.rot[I.gun][2] = k * 0.5; P.rot[I.gun][0] += k * 0.3;
    }
    // throw: arm over the top
    if (this.throwT >= 0) {
      const r = clamp(this.throwT / 0.6, 0, 1);
      P.rot[I.armR][0] = r < 0.5 ? lerp(-0.5, -2.9, r * 2) : lerp(-2.9, -0.8, (r - 0.5) * 2); P.rot[I.armR][2] = 0.2;
      P.pos[I.gun][1] -= 0.15; P.rot[I.gun][2] = 0.6;
    }
    // walking arm swing when not aiming
    P.rot[I.armL][0] += Math.sin(g + Math.PI) * 0.15 * amp * ready;
    // recoil
    if (this.fireT > 0) { P.pos[I.gun][2] -= this.fireT * 0.6; P.rot[I.gun][0] -= this.fireT * 1.5; }
    // death: drop to the knees then fall forward or back
    if (this.dead) {
      const f = smooth01(clamp(this.deadT / 0.7, 0, 1));
      const back = Math.cos(this.fallDir || 0) < 0 ? -1 : 1;
      P.rot[I.root][0] = f * 1.45 * back; P.pos[I.root][1] = -f * 0.78; P.pos[I.root][2] = f * 0.2 * back;
      P.rot[I.legL][0] = -f * 0.6; P.rot[I.legR][0] = -f * 0.3; P.rot[I.armL][0] = -f * 2.4; P.rot[I.armR][0] = -f * 2.2; P.rot[I.head][0] = f * 0.4 * back;
    }
    const M = this.mat.uniforms.uBones.value, bones = SOLDIER_RIG.bones;
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i], pv = b.pivot, r = P.rot[i], o = P.pos[i];
      _sm4a.makeRotationFromEuler(_seu.set(r[0], r[1], r[2], 'YXZ'));
      _sm4a.setPosition(pv[0] + o[0], pv[1] + o[1], pv[2] + o[2]);
      _sm4a.multiply(_sm4b.makeTranslation(-pv[0], -pv[1], -pv[2]));
      if (b.parent >= 0) M[i].multiplyMatrices(M[b.parent], _sm4a); else M[i].copy(_sm4a);
    }
  }
}

// BX perf: instanced soldier drawing. Every visible soldier gets a row in a float texture (12 bone matrices in world
// space, light, hit and wetness). One geometry per era holds the bodies of every team, one holds every gun in use;
// each instance names its part, so all soldiers draw in two calls (bodies, guns) plus one per shadow cascade.
const _sbSphere = new THREE.Sphere(), _sbM = new THREE.Matrix4(), _sbW = new THREE.Matrix4(), _sbFr = new THREE.Frustum(), _sbPV = new THREE.Matrix4();
const SoldierBatch = {
  cap: 0, tex: null, data: null, mat: null, shadowMat: null, groups: new Map(), W: 38,
  frustum() {
    const cam = Pipeline.camera; cam.updateMatrixWorld();
    _sbPV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    return _sbFr.setFromProjectionMatrix(_sbPV);
  },
  _ensure(n) {
    if (n <= this.cap) return;
    const cap = Math.max(64, 1 << Math.ceil(Math.log2(n)));
    this.cap = cap; this.data = new Float32Array(this.W * cap * 4);
    if (this.tex) this.tex.dispose();
    this.tex = new THREE.DataTexture(this.data, this.W, cap, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    if (!this.mat) {
      this.mat = makeModelMaterial({ skinned: true, instSkin: true, matClass: 0 });
      this.mat.uniforms.uBoneTex = { value: this.tex };
      this.shadowMat = makeModelShadowMaterial({ skinned: true, instSkin: true }, this.mat.uniforms);
      this.mat.name = 'soldiers'; this.shadowMat.name = 'soldierShadow';
    }
    this.mat.uniforms.uBoneTex.value = this.tex;
    for (const g of this.groups.values()) this._attrs(g);
  },
  _attrs(g) {
    const cap = this.cap;
    if (g.cap === cap && g.geo.attributes.iRow) return;
    const keep = (a) => { const b = new Float32Array(cap); if (a) b.set(a.subarray(0, Math.min(a.length, cap))); return b; };
    g.cap = cap; g.rows = keep(g.rows); g.parts = keep(g.parts); g.srows = keep(g.srows); g.sparts = keep(g.sparts);
    const shell = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    g.geo.setAttribute('iRow', new THREE.InstancedBufferAttribute(g.rows, 1)); g.geo.setAttribute('iPart', new THREE.InstancedBufferAttribute(g.parts, 1)); g.geo.setAttribute('iShell', shell);
    g.shadowGeo.setAttribute('iRow', new THREE.InstancedBufferAttribute(g.srows, 1)); g.shadowGeo.setAttribute('iPart', new THREE.InstancedBufferAttribute(g.sparts, 1)); g.shadowGeo.setAttribute('iShell', shell);
  },
  // the part index of a variant in its group; a new variant rebuilds the group's combined geometry (rare)
  _part(gk, variant, make) {
    let g = this.groups.get(gk);
    if (!g) {
      g = { variants: [], index: new Map(), geo: null, shadowGeo: null, cap: 0, n: 0, sn: 0, mesh: null, shadow: null, gun: gk === 'gun' };
      this.groups.set(gk, g);
    }
    let i = g.index.get(variant);
    if (i !== undefined) return [g, i];
    i = g.variants.length; g.variants.push(make()); g.index.set(variant, i);
    this._rebuild(g);
    return [g, i];
  },
  _rebuild(g) {
    const names = ['position', 'normal', 'uv', 'aMat', 'aTint', 'aBone'];
    let nv = 0, ni = 0;
    for (const v of g.variants) { nv += v.attributes.position.count; ni += v.index.count; }
    const arrs = names.map((k) => new Float32Array(nv * g.variants[0].attributes[k].itemSize)), part = new Float32Array(nv), idx = new Uint32Array(ni);
    let ov = 0, oi = 0;
    g.variants.forEach((v, pi) => {
      names.forEach((k, a) => arrs[a].set(v.attributes[k].array, ov * v.attributes[k].itemSize));
      part.fill(pi, ov, ov + v.attributes.position.count);
      const src = v.index.array; for (let i = 0; i < src.length; i++) idx[oi + i] = src[i] + ov;
      ov += v.attributes.position.count; oi += src.length;
    });
    const mk = () => { const geo = new THREE.InstancedBufferGeometry(); names.forEach((k, a) => geo.setAttribute(k, new THREE.BufferAttribute(arrs[a], g.variants[0].attributes[k].itemSize))); geo.setAttribute('aPart', new THREE.BufferAttribute(part, 1)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.instanceCount = 0; return geo; };
    if (g.geo) { g.geo.dispose(); g.shadowGeo.dispose(); }
    g.geo = mk(); g.shadowGeo = mk(); g.cap = 0; this._attrs(g);
    if (!g.mesh) {
      g.mesh = new THREE.Mesh(g.geo, this.mat); g.mesh.frustumCulled = false; g.mesh.matrixAutoUpdate = false;
      g.shadow = new THREE.Mesh(g.shadowGeo, this.shadowMat); g.shadow.frustumCulled = false; g.shadow.matrixAutoUpdate = false;
      Pipeline.scenes.gbuf.add(g.mesh);
      // guns are small: their shadows go to the near cascade only
      (g.gun ? Pipeline.scenes.shadowNear : Pipeline.scenes.shadow).add(g.shadow);
    } else { g.mesh.geometry = g.geo; g.shadow.geometry = g.shadowGeo; }
  },
  draw(list) {
    let n = 0;
    for (const s of list) if (s.mesh && (s.mesh.visible || s.shadow.visible)) n++;
    this._ensure(n);
    for (const g of this.groups.values()) { g.n = 0; g.sn = 0; }
    const D = this.data, W = this.W, bones = SOLDIER_RIG.bones.length;
    let row = 0;
    for (const s of list) {
      if (!s.mesh || !(s.mesh.visible || s.shadow.visible)) continue;
      const u = s.mat.uniforms, M = u.uBones.value;
      _sbW.makeRotationY(s.bodyYaw).setPosition(s.pos.x, s.pos.y, s.pos.z);
      let o = row * W * 4;
      for (let i = 0; i < bones; i++, o += 12) {
        const e = _sbM.multiplyMatrices(_sbW, M[i]).elements;
        D[o] = e[0]; D[o + 1] = e[4]; D[o + 2] = e[8]; D[o + 3] = e[12];
        D[o + 4] = e[1]; D[o + 5] = e[5]; D[o + 6] = e[9]; D[o + 7] = e[13];
        D[o + 8] = e[2]; D[o + 9] = e[6]; D[o + 10] = e[10]; D[o + 11] = e[14];
      }
      o = (row * W + 36) * 4;
      const L = u.uLight.value; D[o] = L.x; D[o + 1] = L.y; D[o + 2] = L.z; D[o + 3] = L.w;
      D[o + 4] = u.uHit.value; D[o + 5] = u.uWetness.value; D[o + 6] = 0; D[o + 7] = 0;
      const era = s.era, team = s.team;
      const parts = [this._part('body|' + era, team, () => SoldierModels.base('body', era, team))];
      if (s.gunKey && WEAPONS[s.gunKey]) { const k = s.gunKey; parts.push(this._part('gun', k, () => SoldierModels.base('gun', k, 0))); }
      for (const [g, pi] of parts) {
        if (s.mesh.visible) { g.rows[g.n] = row; g.parts[g.n] = pi; g.n++; }
        if (s.shadow.visible) { g.srows[g.sn] = row; g.sparts[g.sn] = pi; g.sn++; }
      }
      row++;
    }
    if (row) this.tex.needsUpdate = true;
    for (const g of this.groups.values()) {
      if (!g.geo) continue;
      g.geo.instanceCount = g.n; g.mesh.visible = g.n > 0;
      if (g.n) { g.geo.attributes.iRow.needsUpdate = true; g.geo.attributes.iPart.needsUpdate = true; }
      g.shadowGeo.instanceCount = g.sn; g.shadow.visible = g.sn > 0;
      if (g.sn) { g.shadowGeo.attributes.iRow.needsUpdate = true; g.shadowGeo.attributes.iPart.needsUpdate = true; }
    }
  },
  reset() { for (const g of this.groups.values()) { if (!g.geo) continue; g.mesh.visible = false; g.shadow.visible = false; g.geo.instanceCount = 0; g.shadowGeo.instanceCount = 0; } },
};

const Soldiers = {
  name: 'soldiers', order: 50,
  list: [], dmgScale: 1, flashes: [], animN: 0,
  init() { window.Soldiers = this; window.Soldier = Soldier; if (window.__ashlar) window.__ashlar.Soldiers = this; },
  spawn(team, cls, pos, o = {}) { const s = new Soldier(team, cls, pos, o); this.list.push(s); return s; },
  civilian(pos, o = {}) { const s = new Soldier(0, 'assault', pos, Object.assign({ civilian: true, weapon: 'reedspear' }, o)); s.name = o.name || 'Civilian'; this.list.push(s); return s; },
  remove(s) { s.dispose(); const i = this.list.indexOf(s); if (i >= 0) this.list.splice(i, 1); },
  reset() { for (const s of this.list) s.dispose(); this.list.length = 0; this.flashes.length = 0; SoldierBatch.reset(); },
  count(team) { let n = 0; for (const s of this.list) if (!s.dead && s.team === team) n++; return n; },
  flash(p, d) { this.flashes.push({ x: p.x, y: p.y, z: p.z, t: 0 }); if (this.flashes.length > 24) this.flashes.shift(); Effects.parts.push({ type: 1, p: p.clone(), v: V3(), s: d.heavy ? 0.32 : 0.22, grow: -1.5, c: [40, 22, 8], a: 1, life: 0.05, age: 0, rot: 0, g: 0 }); },
  fixed(dt) {
    const w = Game.world; if (!w) return;
    this.dmgScale = (AI_DIFF[this.difficulty] || AI_DIFF.normal).dmg;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      s.hitT = Math.max(0, s.hitT - dt); s.fireT = Math.max(0, s.fireT - dt); s.cd -= dt;
      if (s.throwT >= 0) { s.throwT += dt; if (s.throwT > 0.6) s.throwT = -1; }
      if (s.swingT >= 0) { s.swingT += dt; if (s.swingT > 0.6) s.swingT = -1; }
      if (s.reloadT >= 0) { s.reloadT += dt; if (s.reloadT >= s.weapon.reload) { s.reloadT = -1; const take = Math.min(s.weapon.mag - s.mag, s.reserve); s.mag += take; s.reserve -= take; if (s.reserve <= 0) s.reserve = s.weapon.reserve; } }
      if (s.dead) {
        s.deadT += dt;
        if (s.deadT > 0.85 && !s.shattered) s.shatter();
        if (s.deadT > 3 && !s.keepCorpse) { this.remove(s); continue; }
        if (!s.shattered) { s.vel.x *= 0.9; s.vel.z *= 0.9; s.physics(dt, 0, 0, 0, false); }
        continue;
      }
      if (!w.isLoaded(Math.floor(s.pos.x), Math.floor(s.pos.z))) continue;
      if (s.remote) { this._remoteStep(s, dt); continue; }
      if (s.brain) s.brain.think(dt);
      else s.physics(dt, 0, 0, 0, false);
      if (s.pos.y < -10) { s.die(null, 'fall', {}); }
    }
  },
  _remoteStep(s, dt) {
    if (!s.net) return;
    const k = 1 - Math.exp(-dt * 12);
    s.pos.x += (s.net.x - s.pos.x) * k; s.pos.y += (s.net.y - s.pos.y) * k; s.pos.z += (s.net.z - s.pos.z) * k;
    let dy = s.net.yaw - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw += dy * k; s.pitch += (s.net.pitch - s.pitch) * k;
    s.speedNow = lerp(s.speedNow, Math.hypot(s.net.x - s.pos.x, s.net.z - s.pos.z) * 10, k);
  },
  update(dt) {
    const cam = Pipeline.camera.position, t = Game.clock, w = Game.world;
    if (!w) return;
    this.animN++;
    const fr = SoldierBatch.frustum();
    for (const s of this.list) {
      const d = Math.hypot(s.pos.x - cam.x, s.pos.z - cam.z);
      const vis = d < Q.viewDist * 16 && !s.shattered && !s.inVehicle;
      // BX perf: on screen decides the colour pass; near (48 m) soldiers also cast shadows from off screen
      _sv1.set(s.pos.x, s.pos.y + 0.9, s.pos.z);
      const onScreen = vis && fr.intersectsSphere(_sbSphere.set(_sv1, 1.7));
      s.mesh.visible = onScreen; s.shadow.visible = vis && d < 48;
      if (!onScreen && !s.shadow.visible) continue;
      // far soldiers animate at a lower rate, off screen ones (only their shadow shows) at a third
      const every = !onScreen ? 3 : d > 70 ? 3 : d > 35 ? 2 : 1;
      if ((this.animN + s.id) % every === 0) s.animate(dt * every, t);
      // smooth facing
      let dy = s.yaw - s.bodyYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.bodyYaw += dy * (1 - Math.exp(-dt * 10));
      const l = w.getLight(Math.floor(s.pos.x), s.pos.y + 1.2, Math.floor(s.pos.z)), k = 1 - Math.exp(-dt * 6);
      s.light.x = lerp(s.light.x, l[0], k); s.light.y = lerp(s.light.y, l[1], k); s.light.z = lerp(s.light.z, l[2], k); s.light.w = lerp(s.light.w, l[3], k);
      const u = s.mat.uniforms;
      u.uLight.value.copy(s.light); if (s.fireT > 0.02) { u.uLight.value.x = Math.min(1, u.uLight.value.x + 0.4); u.uLight.value.y = Math.min(1, u.uLight.value.y + 0.25); }
      u.uHit.value = clamp(s.hitT / 0.22, 0, 1) * 0.55; u.uWetness.value = U.uRain.value * 0.6 * s.light.w;
    }
    SoldierBatch.draw(this.list);
    for (let i = this.flashes.length - 1; i >= 0; i--) { this.flashes[i].t += dt; if (this.flashes[i].t > 0.06) this.flashes.splice(i, 1); }
  },
  lights(list) {
    const cam = Pipeline.camera.position; let n = 0;
    for (const f of this.flashes) { if (n >= 4) break; if (Math.abs(f.x - cam.x) + Math.abs(f.z - cam.z) > 70) continue; list.push({ x: f.x, y: f.y, z: f.z, color: [1, 0.66, 0.32], power: 5, radius: 7, type: 1, held: true }); n++; }
  },
  // ---------------------------------------------------------------- network snapshots
  serialize() {
    const ST = { idle: 0, move: 1, fight: 2, cover: 3, retreat: 4, dead: 9 };
    return this.list.filter((s) => !s.remote && !s.civilian).map((s) => [s.id, s.team, s.cls, s.era, +s.pos.x.toFixed(2), +s.pos.y.toFixed(2), +s.pos.z.toFixed(2), +s.yaw.toFixed(3), +s.pitch.toFixed(3), Math.ceil(s.hp), s.dead ? 9 : ST[s.brain ? s.brain.mode : 'idle'] || 0, (s.crouching ? 1 : 0) | (s.aiming ? 2 : 0) | (s.reloadT >= 0 ? 4 : 0) | (s.fireT > 0 ? 8 : 0)]);
  },
  applySnapshot(arr) {
    const seen = new Set();
    for (const r of arr) {
      const [id, team, cls, era, x, y, z, yaw, pitch, hp, state, flags] = r;
      seen.add(id);
      let s = this.list.find((o) => o.remote && o.id === id);
      if (!s) { s = this.spawn(team, cls, V3(x, y, z), { id, era, remote: true, yaw }); }
      s.net = { x, y, z, yaw, pitch };
      s.hp = hp; s.crouching = !!(flags & 1); s.aiming = !!(flags & 2);
      if (flags & 8) s.fireT = 0.06;
      if (state === 9 && !s.dead) s.die(null, 'net', {});
    }
    for (const s of [...this.list]) if (s.remote && !seen.has(s.id) && !s.dead) this.remove(s);
  },
};
BX.register(Soldiers);
