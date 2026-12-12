// ================================================================ people: skinned figures for soldiers, civilians and remote players
/*
  One skeleton of 18 bones (pelvis, spine, chest, neck, head, both arms with upper arm, forearm and hand, both legs with
  thigh, shin and foot, and a weapon bone). Bodies are lofted tubes and rounded blocks whose vertices blend between two
  bones across every joint, so elbows, knees, hips and shoulders bend without hard seams. A slightly blocky, rounded
  style keeps the people at home in the voxel world while the cloth, leather, skin and metal layers carry ASHLAR's PBR.

  PeopleModels.body(era, team, variant, lod) -> skinned BufferGeometry (cached). era: ancient, ww2, modern, moon, civ
  PeopleModels.gun(weaponKey) -> skinned BufferGeometry of the weapon on the weapon bone (cached)
  PeopleModels.grips(weaponKey) -> { hold, rh, lh } grip points in the weapon frame for the hand IK
  Puppet: procedural animation with foot planting (feet move with the ground, no sliding), two bone IK for legs and arms
  (both hands on the weapon), blended walk, run, sprint, crouch walk, strafe and backpedal, idle breathing and weight
  shifts, aim that bends the spine, recoil, reload, throw, melee, bow draw, jump and land, swim, seated, hit flinch and
  a falling death. puppet.update(state, dt) writes skinning matrices into the given Matrix4 array. No allocation per frame.
*/
const PB = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, uaL: 5, faL: 6, hdL: 7, uaR: 8, faR: 9, hdR: 10, thL: 11, shL: 12, ftL: 13, thR: 14, shR: 15, ftR: 16, gun: 17 };
const PB_N = 18;
const PB_PIV = [[0, 0.98, 0], [0, 1.1, 0], [0, 1.3, 0], [0, 1.5, 0], [0, 1.59, 0], [0.205, 1.44, 0], [0.215, 1.17, 0], [0.222, 0.94, 0], [-0.205, 1.44, 0], [-0.215, 1.17, 0], [-0.222, 0.94, 0], [0.1, 0.95, 0], [0.1, 0.52, 0], [0.1, 0.095, 0], [-0.1, 0.95, 0], [-0.1, 0.52, 0], [-0.1, 0.095, 0], [0, 0, 0]];
const PB_PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, -1];
const PB_LEN = { ua: 0.27, fa: 0.23, th: 0.43, sh: 0.425 };

// ---------------------------------------------------------------- modelling helpers
const PM = {
  // a weight along a segment a..b, smoothed so a joint blends over its middle
  along(a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L2 = dx * dx + dy * dy + dz * dz || 1; return (p) => { const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / L2, 0, 1); return t * t * (3 - 2 * t); }; },
  // a chain of tubes; each segment blends from the bone at its start to the bone at its end
  limb(mb, pts, rad, bones, o, seg, squash = 1) {
    for (let i = 0; i < pts.length - 1; i++) {
      const oo = Object.assign({}, o, { bone: bones[i], bone2: bones[i + 1], weight: bones[i] === bones[i + 1] ? undefined : this.along(pts[i], pts[i + 1]) });
      mb.tube([pts[i], pts[i + 1]], [rad[i], rad[i + 1]], seg, oo, squash);
    }
  },
  // rounded block: an ellipsoid pushed toward a box (p > 2), the house style for gear, boots and heads
  blob(mb, c, r, o, p = 2.8, su = 12, sv = 8, axes) {
    mb.ellipsoid(c, r, su, sv, o, (d) => 1 / Math.pow(Math.pow(Math.abs(d[0]), p) + Math.pow(Math.abs(d[1]), p) + Math.pow(Math.abs(d[2]), p), 1 / p), axes);
  },
  ring(mb, c, r, h, o, squash = 1, seg = 14) { mb.tube([[c[0], c[1] - h, c[2]], [c[0], c[1] + h, c[2]]], [r, r], seg, o, squash); },
};

const PeopleModels = {
  cache: new Map(), gunCache: new Map(), gripCache: new Map(),
  SKIN: [[0.9, 0.8, 0.74], [0.8, 0.67, 0.58], [0.64, 0.51, 0.42], [0.46, 0.36, 0.3], [0.86, 0.75, 0.68], [0.56, 0.44, 0.36]],
  HAIR: [[0.12, 0.09, 0.07], [0.32, 0.21, 0.12], [0.55, 0.42, 0.26], [0.08, 0.07, 0.07], [0.44, 0.24, 0.12], [0.7, 0.66, 0.6]],
  palette(team, era) {
    const t2 = team === 2;
    const P = {
      ww2: { coat: t2 ? [0.62, 0.53, 0.37] : [0.43, 0.5, 0.57], trousers: t2 ? [0.54, 0.46, 0.33] : [0.37, 0.43, 0.5], helmet: t2 ? [0.5, 0.46, 0.33] : [0.36, 0.43, 0.41], gear: [0.46, 0.4, 0.27], leather: [0.36, 0.25, 0.16] },
      modern: { coat: t2 ? [0.68, 0.6, 0.45] : [0.45, 0.5, 0.43], trousers: t2 ? [0.62, 0.54, 0.41] : [0.41, 0.46, 0.4], helmet: t2 ? [0.52, 0.46, 0.34] : [0.31, 0.35, 0.31], gear: t2 ? [0.5, 0.45, 0.34] : [0.29, 0.32, 0.28], leather: [0.3, 0.26, 0.2] },
      ancient: { coat: t2 ? [0.74, 0.42, 0.22] : [0.82, 0.78, 0.66], trousers: t2 ? [0.58, 0.32, 0.17] : [0.66, 0.63, 0.55], helmet: [0.86, 0.6, 0.34], gear: [0.6, 0.42, 0.25], leather: [0.5, 0.34, 0.2] },
      moon: { coat: [0.9, 0.9, 0.88], trousers: [0.86, 0.86, 0.84], helmet: [0.93, 0.93, 0.91], gear: [0.32, 0.34, 0.37], leather: [0.3, 0.32, 0.35] },
      civ: { coat: [0.6, 0.5, 0.4], trousers: [0.3, 0.32, 0.4], helmet: [0.5, 0.4, 0.3], gear: [0.4, 0.3, 0.2], leather: [0.35, 0.24, 0.15] },
    }[era] || {};
    P.band = t2 ? [0.9, 0.44, 0.18] : team === 1 ? [0.38, 0.62, 0.95] : [0.7, 0.7, 0.66];
    return P;
  },
  body(era, team, variant, lod) {
    const key = era + '|' + team + '|' + variant + '|' + lod;
    let g = this.cache.get(key);
    if (!g) { g = this.build(era, team, variant, lod).geometry(true); g.computeBoundingSphere(); this.cache.set(key, g); }
    return g;
  },
  build(era, team, variant, lod) {
    const mb = new ModelBuilder(), I = PB, M = GK.M, P = this.palette(team, era);
    const r = mulberry32(BX.hash(variant * 97 + 13, team * 7 + 3, era.length));
    const seg = lod ? 6 : 12, su = lod ? 7 : 14, sv = lod ? 5 : 10;
    const moon = era === 'moon', ancient = era === 'ancient', modern = era === 'modern', ww2 = era === 'ww2', civ = era === 'civ';
    if (civ) { const C = [[0.72, 0.62, 0.48], [0.42, 0.5, 0.62], [0.62, 0.34, 0.3], [0.86, 0.84, 0.78]], T = [[0.26, 0.28, 0.36], [0.4, 0.34, 0.26], [0.22, 0.22, 0.24], [0.46, 0.42, 0.34]]; P.coat = C[variant % 4]; P.trousers = T[(variant + 1) % 4]; }
    // individual looks: skin, hair, build
    // the skin texture is already a warm skin tone, so the tint takes its warmth back out (else faces turn orange)
    const skinC = this.SKIN[(variant * 5 + team * 3) % this.SKIN.length].map((v, i) => v * [0.88, 1.1, 1.32][i]), hairC = this.HAIR[(variant * 3 + team) % this.HAIR.length];
    const bulk = moon ? 1.28 : modern ? 1.05 : 1, broad = 0.96 + r() * 0.1;
    const cloth = (c, bone, x) => Object.assign({ layer: LAYER.cloth, color: c, rough: 0.95, metal: 0, uvScale: 2.4, bone }, x);
    const leath = (c, bone, x) => Object.assign({ layer: LAYER.leather, color: c, rough: 0.68, metal: 0, uvScale: 3.2, bone }, x);
    const skin = (bone) => ({ layer: LAYER.skin, color: skinC, rough: 0.55, metal: 0, uvScale: 2.2, bone });
    const hair = (bone) => ({ layer: LAYER.cloth, color: hairC, rough: 0.9, metal: 0, uvScale: 9, bone });
    const metal = (c, bone, x) => Object.assign({ layer: LAYER.iron, color: c, rough: 0.45, metal: 0.7, uvScale: 3, bone }, x);
    const suit = (bone) => ({ layer: LAYER.cloth, color: P.coat, rough: 0.82, metal: 0, uvScale: 3, bone });
    const coat = moon ? suit : (b) => cloth(P.coat, b);
    const trou = moon ? suit : (b) => cloth(P.trousers, b);
    const L = PM;
    // ---- legs: thigh, knee, calf, ankle; boots
    for (const s of [1, -1]) {
      const th = s > 0 ? I.thL : I.thR, sh = s > 0 ? I.shL : I.shR, ft = s > 0 ? I.ftL : I.ftR;
      const x = s * 0.1;
      const bag = (ww2 || civ) ? 1.04 : 1;
      L.limb(mb, [[x * 0.9, 1.0, 0], [x, 0.9, 0.005], [x, 0.6, 0.01], [x, 0.5, 0.012], [x, 0.37, -0.008], [x, 0.2, 0], [x, 0.11, 0]],
        [0.102 * bulk, 0.098 * bulk * bag, 0.078 * bulk * bag, 0.07 * bulk, 0.072 * bulk, 0.056 * bulk, 0.05 * bulk], [I.pelvis, th, th, sh, sh, sh, ft], ancient ? skin(th) : trou(th), seg);
      if (ancient) {
        // short tunic hem on the thigh, bronze greaves, sandals
        L.limb(mb, [[x, 0.98, 0], [x, 0.78, 0.005]], [0.11, 0.105], [I.pelvis, th], cloth(P.coat, th), seg);
        L.limb(mb, [[x, 0.46, 0.01], [x, 0.37, 0.0], [x, 0.17, 0.0]], [0.075, 0.077, 0.06], [sh, sh, sh], Object.assign({}, M.bronze, { bone: sh }), seg, 1);
        L.blob(mb, [x, 0.03, 0.04], [0.055, 0.03, 0.115], leath(P.leather, ft), 3, su, sv);
        for (let k = 0; k < 3; k++) L.ring(mb, [x, 0.07 + k * 0.035, 0.01], 0.052, 0.006, leath(P.leather, ft));
      } else {
        // boots: a shaft, a rounded foot and a sole; trousers bloused or gaitered over the top
        const bootC = moon ? [0.35, 0.37, 0.4] : modern ? [0.48, 0.4, 0.28] : civ ? [0.24, 0.17, 0.11] : [0.2, 0.14, 0.1];
        const bm = moon ? { layer: LAYER.hull_panel, color: bootC, rough: 0.5, metal: 0.2, uvScale: 3 } : { layer: LAYER.leather, color: bootC, rough: 0.6, metal: 0, uvScale: 3 };
        L.limb(mb, [[x, 0.06, 0], [x, 0.16, 0], [x, 0.26, -0.004]], [0.06 * bulk, 0.058 * bulk, 0.06 * bulk], [ft, sh, sh], Object.assign({ bone: ft }, bm), seg);
        L.blob(mb, [x, 0.05, 0.05], [0.058 * bulk, 0.05, 0.125 * (moon ? 1.1 : 1)], Object.assign({ bone: ft }, bm), 2.7, su, sv);
        L.blob(mb, [x, 0.012, 0.05], [0.062 * bulk, 0.013, 0.13 * (moon ? 1.1 : 1)], { color: [0.08, 0.07, 0.06], rough: 0.9, metal: 0, bone: ft }, 4, su, 4);
        if (ww2) L.ring(mb, [x, 0.27, 0], 0.064, 0.035, cloth([0.5, 0.46, 0.36], sh));
        if (modern) L.blob(mb, [x, 0.5, 0.07], [0.06, 0.06, 0.03], leath([0.16, 0.16, 0.17], sh), 3, su, sv);
        if (moon) L.ring(mb, [x, 0.5, 0.005], 0.08, 0.02, cloth([0.62, 0.62, 0.6], sh));
        // a fold at the knee
        if (!moon) L.ring(mb, [x, 0.55, 0.012], 0.074 * bag, 0.012, trou(th));
      }
    }
    // ---- hips and torso: lofted oval rings with the spine blending through them
    const sq = 1.55 * broad;
    L.limb(mb, [[0, 0.84, 0], [0, 0.98, 0], [0, 1.1, 0.004], [0, 1.24, 0.012], [0, 1.36, 0.012], [0, 1.45, 0.0], [0, 1.5, -0.004]],
      [0.1 * bulk, 0.107 * bulk, 0.1 * bulk, 0.11 * bulk, 0.115 * bulk, 0.105 * bulk, 0.075 * bulk], [I.pelvis, I.pelvis, I.spine, I.spine, I.chest, I.chest, I.chest], coat(I.spine), seg + 2, sq);
    L.blob(mb, [0, 0.9, 0], [0.15 * bulk * broad, 0.08, 0.1 * bulk], ancient ? cloth(P.coat, I.pelvis) : trou(I.pelvis), 2.6, su, sv);
    // shoulders
    // shoulders: a sloping line from the neck (trapezius) into a rounded, not padded, shoulder cap
    for (const s of [1, -1]) {
      const sho = Object.assign(ancient ? cloth(P.coat, I.chest) : coat(I.chest), { bone: I.chest, bone2: s > 0 ? I.uaL : I.uaR, weight: () => 0.45 });
      L.blob(mb, [s * 0.185 * broad, 1.425, 0], [0.066 * bulk, 0.058 * bulk, 0.074 * bulk], sho, 2.1, su, sv);
      L.blob(mb, [s * 0.1 * broad, 1.47, -0.004], [0.085 * bulk, 0.032, 0.07 * bulk], Object.assign(ancient ? cloth(P.coat, I.chest) : coat(I.chest), { bone: I.chest }), 2.2, su, sv);
    }
    // neck and head
    L.limb(mb, [[0, 1.46, 0.0], [0, 1.53, 0.008], [0, 1.6, 0.012]], [0.062, 0.055, 0.056], [I.chest, I.neck, I.head], moon ? suit(I.neck) : skin(I.neck), seg);
    if (modern) L.ring(mb, [0, 1.495, 0.0], 0.072, 0.03, cloth(P.coat.map((v) => v * 0.85), I.neck));
    this.head(mb, era, team, variant, r, { skin, hair, cloth, leath, metal, P, su, sv, skinC, hairC, lod });
    // ---- arms: shoulder, elbow, wrist with blended joints; mittened hands
    for (const s of [1, -1]) {
      const ua = s > 0 ? I.uaL : I.uaR, fa = s > 0 ? I.faL : I.faR, hd = s > 0 ? I.hdL : I.hdR;
      const x = s * 0.205 * broad;
      const sleeve = ancient ? skin(ua) : coat(ua);
      L.limb(mb, [[x * 0.92, 1.47, 0], [x, 1.4, 0], [s * 0.212, 1.21, 0], [s * 0.215, 1.13, 0], [s * 0.221, 0.97, 0.004], [s * 0.222, 0.93, 0.004]],
        [0.06 * bulk, 0.058 * bulk, 0.05 * bulk, 0.047 * bulk, 0.04 * bulk, 0.036 * bulk], [I.chest, ua, ua, fa, fa, hd], ancient ? skin(ua) : sleeve, seg);
      if (ancient) { L.limb(mb, [[x * 0.92, 1.47, 0], [x, 1.32, 0]], [0.068, 0.064], [I.chest, ua], cloth(P.coat, ua), seg); L.ring(mb, [s * 0.221, 1.02, 0.003], 0.046, 0.04, Object.assign({}, M.bronze, { bone: fa })); }
      else {
        // folds at the elbow, a cuff at the wrist, the team armband high on the arm
        L.ring(mb, [s * 0.213, 1.17, 0], 0.052 * bulk, 0.01, coat(fa));
        L.ring(mb, [s * 0.221, 0.975, 0.004], 0.046 * bulk, 0.016, moon ? cloth([0.6, 0.6, 0.58], fa) : coat(fa));
      }
      if (team) L.ring(mb, [x, 1.33, 0], 0.064 * bulk, 0.032, cloth(P.band, ua, { emissive: 0.08 }));
      // hand: palm, curled fingers, thumb; gloves for modern troops and suits
      const handO = modern ? leath([0.2, 0.19, 0.17], hd) : moon ? cloth([0.82, 0.82, 0.8], hd) : skin(hd);
      const hx = s * 0.224;
      L.blob(mb, [hx, 0.89, 0.006], [0.022 * bulk, 0.046, 0.038 * bulk], handO, 2.6, su, sv);
      L.blob(mb, [hx - s * 0.003, 0.84, 0.016], [0.02 * bulk, 0.03, 0.034 * bulk], handO, 2.6, su, sv);
      mb.tube([[hx - s * 0.006, 0.915, 0.03], [hx - s * 0.014, 0.88, 0.05], [hx - s * 0.016, 0.855, 0.052]], [0.012 * bulk, 0.011 * bulk, 0.009 * bulk], 7, handO);
    }
    // insignia on the left shoulder
    if (team && !lod) SoldierModels.insignia(mb, team, [0.205 * broad + 0.064 * bulk, 1.38, 0], I.uaL, 1, moon ? 1.2 : 1);
    // ---- era kit
    if (ww2 || modern) this.webbing(mb, era, team, variant, r, { cloth, leath, metal, P, su, sv, bulk, lod });
    else if (ancient) {
      L.blob(mb, [0, 1.24, 0.01], [0.175 * broad, 0.16, 0.125], leath([0.6, 0.42, 0.25], I.chest), 2.6, su, sv);
      for (let i = 0; i < 6; i++) for (const s of [1, -1]) mb.ellipsoid([s * 0.05 * (i % 3 + 0.6), 1.14 + Math.floor(i / 3) * 0.14, 0.135], [0.011, 0.011, 0.006], 6, 4, Object.assign({}, M.bronze, { bone: I.chest }));
      L.ring(mb, [0, 0.98, 0], 0.112, 0.022, Object.assign({}, M.bronze, { bone: I.pelvis }), 1.58);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; mb.box([Math.sin(a) * 0.165, 0.88, Math.cos(a) * 0.115], [0.026, 0.08, 0.006], leath([0.52, 0.36, 0.21], I.pelvis), [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]]); }
      L.blob(mb, [0, 1.25, -0.13], [0.15, 0.17, 0.02], cloth(team === 2 ? [0.62, 0.2, 0.1] : [0.2, 0.32, 0.6], I.chest), 3, su, 4);
    } else if (moon) {
      L.blob(mb, [0, 1.24, -0.19], [0.17, 0.21, 0.08], { layer: LAYER.hull_panel, color: [0.88, 0.89, 0.9], rough: 0.38, metal: 0.2, uvScale: 3, bone: I.chest }, 3.2, su, sv);
      L.blob(mb, [0, 1.3, -0.27], [0.11, 0.07, 0.012], { layer: LAYER.hull_panel, color: [0.3, 0.32, 0.35], rough: 0.4, metal: 0.4, uvScale: 3, bone: I.chest }, 4, su, 4);
      L.blob(mb, [0, 1.24, 0.13], [0.11, 0.07, 0.025], { layer: LAYER.hull_panel, color: [0.3, 0.32, 0.35], rough: 0.4, metal: 0.4, uvScale: 3, bone: I.chest }, 4, su, 4);
      for (let i = 0; i < 3; i++) mb.box([-0.05 + i * 0.05, 1.25, 0.157], [0.011, 0.011, 0.004], GK.glow(i === 0 ? [0.4, 1, 0.5] : i === 1 ? [1, 0.7, 0.2] : P.band, 6));
      for (const s of [1, -1]) mb.tube([[s * 0.12, 1.42, -0.17], [s * 0.08, 1.5, -0.05], [s * 0.04, 1.52, 0.02]], [0.018, 0.018, 0.018], 8, { color: [0.3, 0.3, 0.32], rough: 0.5, metal: 0.4, bone: I.chest });
      L.ring(mb, [0, 0.98, 0], 0.11, 0.03, cloth([0.62, 0.62, 0.6], I.pelvis), 1.6);
    } else if (civ) {
      // a shirt collar, a belt, rolled sleeves for some
      L.ring(mb, [0, 0.96, 0], 0.103, 0.018, leath(P.leather, I.pelvis), 1.58);
      L.ring(mb, [0, 1.47, 0.0], 0.07, 0.02, cloth(P.coat.map((v) => v * 1.15), I.chest));
      for (let i = 0; i < 4; i++) mb.ellipsoid([0, 1.42 - i * 0.1, 0.117], [0.006, 0.006, 0.004], 5, 3, { color: [0.85, 0.82, 0.75], rough: 0.4, metal: 0, bone: i < 2 ? I.chest : I.spine });
    }
    return mb;
  },
  head(mb, era, team, variant, r, C) {
    const I = PB, L = PM, { skin, hair, cloth, leath, metal, P, su, sv } = C;
    const moon = era === 'moon';
    if (moon) {
      // a pressure helmet: shell, gold visor, collar ring and a team band
      mb.ellipsoid([0, 1.66, 0.0], [0.17, 0.175, 0.175], su + 6, sv + 4, { layer: LAYER.hull_panel, color: [0.93, 0.93, 0.91], rough: 0.32, metal: 0.15, uvScale: 3, bone: I.head });
      mb.ellipsoid([0, 1.66, 0.04], [0.14, 0.11, 0.15], su + 4, sv + 2, { color: [0.62, 0.46, 0.2], rough: 0.04, metal: 1, bone: I.head });
      L.ring(mb, [0, 1.5, 0], 0.12, 0.025, { layer: LAYER.hull_panel, color: [0.3, 0.32, 0.35], rough: 0.4, metal: 0.4, uvScale: 3, bone: I.neck });
      L.ring(mb, [0, 1.64, -0.005], 0.178, 0.02, cloth(P.band, I.head, { emissive: 0.08 }), 1, su + 6);
      mb.box([0.12, 1.79, -0.02], [0.01, 0.04, 0.01], GK.glow(P.band, 7));
      return;
    }
    // skull and jaw: a rounded block, a touch wider at the cheeks
    const jawW = 0.082 + r() * 0.012, nose = 0.95 + r() * 0.12;
    L.blob(mb, [0, 1.675, 0.005], [0.097, 0.112, 0.106], skin(I.head), 2.25, su, sv);
    L.blob(mb, [0, 1.614, 0.03], [jawW, 0.056, 0.078], skin(I.head), 2.2, su, sv);
    // ears
    for (const s of [1, -1]) L.blob(mb, [s * 0.098, 1.665, -0.005], [0.012, 0.026, 0.02], skin(I.head), 2.2, 8, 6);
    // eyes, brows, nose, mouth: the eyes sit deep under a brow ridge with lids over them, so they read as a face at a
    // distance and never stare like a doll's; the whites are toned down to the grey of a shaded eye
    const eyeY = 1.682, eyeZ = 0.097, shade = (k, w = 1) => Object.assign(skin(I.head), { color: C.skinC.map((v, i) => v * k * (i === 0 ? w : 1)) });
    const iris = [[0.2, 0.13, 0.07], [0.12, 0.2, 0.28], [0.16, 0.18, 0.1], [0.08, 0.06, 0.05]][(variant + team) % 4];
    L.blob(mb, [0, eyeY + 0.018, 0.088], [0.076, 0.013, 0.019], skin(I.head), 2.2, 12, 6);
    if (C.lod) { for (const s of [1, -1]) { mb.ellipsoid([s * 0.036, eyeY, eyeZ + 0.001], [0.013, 0.0075, 0.005], 6, 4, { color: [0.78, 0.76, 0.72], rough: 0.3, metal: 0, bone: I.head }); mb.ellipsoid([s * 0.035, eyeY - 0.0005, eyeZ + 0.0045], [0.0065, 0.0068, 0.002], 6, 4, { color: iris, rough: 0.2, metal: 0, bone: I.head }); } }
    else for (const s of [1, -1]) {
      // socket shading, the white, iris and pupil, a thin upper lid with lashes, a soft lower lid
      mb.ellipsoid([s * 0.036, eyeY + 0.001, eyeZ - 0.003], [0.019, 0.012, 0.007], 10, 6, shade(0.86));
      mb.ellipsoid([s * 0.036, eyeY, eyeZ], [0.0145, 0.0085, 0.005], 12, 8, { color: [0.86, 0.84, 0.8], rough: 0.25, metal: 0, bone: I.head });
      mb.ellipsoid([s * 0.035, eyeY - 0.0004, eyeZ + 0.0036], [0.0066, 0.0072, 0.0025], 10, 6, { color: iris, rough: 0.12, metal: 0, bone: I.head });
      mb.ellipsoid([s * 0.035, eyeY - 0.0004, eyeZ + 0.0053], [0.0029, 0.0031, 0.001], 8, 4, { color: [0.02, 0.02, 0.02], rough: 0.05, metal: 0, bone: I.head });
      mb.ellipsoid([s * 0.036, eyeY + 0.0082, eyeZ + 0.0012], [0.0158, 0.0032, 0.0062], 10, 6, shade(0.82, 0.98));
      mb.box([s * 0.036, eyeY + 0.0058, eyeZ + 0.0052], [0.0128, 0.0009, 0.0012], { color: C.hairC.map((v) => v * 0.6), rough: 0.8, metal: 0, bone: I.head });
      mb.ellipsoid([s * 0.036, eyeY - 0.0088, eyeZ + 0.0004], [0.0135, 0.0022, 0.0052], 8, 4, shade(0.93));
      mb.box([s * 0.037, eyeY + 0.0205, eyeZ + 0.007], [0.019, 0.0036, 0.005], hair(I.head), [[1, 0, 0], [0, Math.cos(s * 0.12), Math.sin(s * 0.12)], [0, -Math.sin(s * 0.12), Math.cos(s * 0.12)]]);
      // cheekbone, a little warmer
      L.blob(mb, [s * 0.05, 1.656, 0.077], [0.022, 0.012, 0.012], shade(1.0, 1.04), 2, 8, 6);
    }
    mb.tube([[0, 1.69, 0.1], [0, 1.658, 0.115 * nose], [0, 1.646, 0.111 * nose]], [0.007, 0.011, 0.0105], C.lod ? 5 : 8, skin(I.head));
    L.blob(mb, [0, 1.648, 0.104 * nose], [0.017, 0.0085, 0.01], skin(I.head), 2, 8, 4);
    mb.box([0, 1.6155, 0.102], [0.0145, 0.0024, 0.004], shade(0.5, 1.1));
    L.blob(mb, [0, 1.6085, 0.099], [0.0165, 0.0048, 0.0062], shade(0.86, 1.08), 2, 8, 4);
    L.blob(mb, [0, 1.622, 0.1005], [0.0165, 0.0035, 0.005], shade(0.9, 1.05), 2, 8, 4);
    L.blob(mb, [0, 1.588, 0.088], [0.026, 0.017, 0.016], skin(I.head), 2.2, 8, 6);
    const fh = (variant + team) % 4;
    if (fh === 1) mb.box([0, 1.627, 0.106], [0.026, 0.006, 0.006], hair(I.head));
    if (fh === 2) L.blob(mb, [0, 1.585, 0.06], [0.07, 0.035, 0.05], hair(I.head), 2.2, 10, 6);
    // hair under the headgear, and the headgear itself
    const cap = (o, c, rr, p = 2.2, deform) => mb.ellipsoid(c, rr, su, sv, o, deform);
    cap(hair(I.head), [0, 1.708, -0.012], [0.104, 0.09, 0.108], 2, (d) => (d[2] > 0.55 && d[1] < 0.45 ? 0.82 : d[1] < -0.35 ? 0.85 : 1.0));
    if (era === 'ww2') {
      const chip = (p) => { const n = rand01(Math.round(p[0] * 60), Math.round(p[1] * 60), Math.round(p[2] * 60), 3); return n > 0.88 ? [0.42, 0.42, 0.4] : P.helmet.map((v) => v * (0.92 + n * 0.12)); };
      const deep = team === 2;
      // Larkspur: a round brimmed bowl; Cinder: a deeper flared shell (both invented shapes)
      mb.ellipsoid([0, 1.725, 0.0], [0.142, deep ? 0.12 : 0.1, 0.152], su + 4, sv, { layer: LAYER.iron, colorFn: chip, rough: 0.55, metal: 0.3, uvScale: 3, bone: I.head }, (d) => (d[1] < -0.02 ? 0.25 : 1));
      if (deep) mb.tube([[0, 1.64, -0.01], [0, 1.69, -0.01]], [0.168, 0.142], su + 4, { layer: LAYER.iron, colorFn: chip, rough: 0.55, metal: 0.3, uvScale: 3, bone: I.head });
      else mb.tube([[0, 1.712, 0.0], [0, 1.73, 0.0]], [0.175, 0.15], su + 4, { layer: LAYER.iron, colorFn: chip, rough: 0.55, metal: 0.3, uvScale: 3, bone: I.head }, 0.95);
      L.ring(mb, [0, deep ? 1.72 : 1.745, 0], deep ? 0.146 : 0.142, 0.014, cloth(P.band, I.head, { emissive: 0.06 }), 1.05, su + 4);
      for (const s of [1, -1]) mb.box([s * 0.096, 1.6, 0.03], [0.004, 0.08, 0.008], leath([0.3, 0.22, 0.14], I.head));
      if (!C.lod) SoldierModels.insignia(mb, team, [0, 1.76, 0.15], I.head, 0, 0.5);
    } else if (era === 'modern') {
      mb.ellipsoid([0, 1.72, -0.005], [0.138, 0.11, 0.15], su + 4, sv, { layer: LAYER.leather, color: P.helmet, rough: 0.7, metal: 0, uvScale: 4, bone: I.head }, (d) => (d[1] < -0.15 ? 0.35 : 1));
      for (const s of [1, -1]) mb.box([s * 0.135, 1.7, 0.0], [0.012, 0.016, 0.055], metal([0.2, 0.2, 0.2], I.head));
      L.blob(mb, [0, 1.772, 0.128], [0.022, 0.016, 0.012], metal([0.2, 0.2, 0.21], I.head), 3, 8, 6);
      L.blob(mb, [0, 1.715, 0.125], [0.1, 0.022, 0.02], { color: [0.08, 0.1, 0.12], rough: 0.06, metal: 0.6, bone: I.head }, 3, 10, 6);
      L.ring(mb, [0, 1.745, -0.005], 0.14, 0.013, cloth(P.band, I.head, { emissive: 0.06 }), 1.06, su + 4);
      for (const s of [1, -1]) mb.box([s * 0.1, 1.6, 0.04], [0.004, 0.07, 0.008], leath([0.15, 0.15, 0.15], I.head));
    } else if (era === 'ancient') {
      mb.ellipsoid([0, 1.715, 0.0], [0.122, 0.12, 0.13], su + 4, sv, Object.assign({}, GK.M.bronze, { bone: I.head }), (d) => (d[1] < -0.2 ? 0.55 : 1));
      for (const s of [1, -1]) L.blob(mb, [s * 0.09, 1.63, 0.05], [0.025, 0.06, 0.05], Object.assign({}, GK.M.bronze, { bone: I.head }), 2.4, 8, 6);
      // a horsehair crest in the team colour
      for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.2; L.blob(mb, [0, 1.79 + Math.cos(a) * 0.05, Math.sin(a) * 0.12], [0.02, 0.05, 0.03], cloth(team === 2 ? [0.7, 0.2, 0.1] : [0.2, 0.36, 0.72], I.head, { rough: 1, uvScale: 8 }), 2, 6, 4); }
    } else {
      // civilians: a flat cap or bare hair
      if (variant % 2 === 0) { L.blob(mb, [0, 1.76, 0.0], [0.11, 0.035, 0.115], cloth(P.coat.map((v) => v * 0.7), I.head), 2.2, su, 6); L.blob(mb, [0, 1.75, 0.105], [0.09, 0.008, 0.05], cloth(P.coat.map((v) => v * 0.7), I.head), 3, su, 4); }
      else cap(hair(I.head), [0, 1.73, -0.015], [0.108, 0.075, 0.112], 2);
    }
  },
  webbing(mb, era, team, variant, r, C) {
    const I = PB, L = PM, { cloth, leath, metal, P, su, sv } = C;
    const modern = era === 'modern';
    const strapC = modern ? [0.3, 0.29, 0.24] : [0.46, 0.4, 0.26];
    // belt with buckle and pouches
    L.ring(mb, [0, 0.975, 0.002], 0.106, 0.024, leath(strapC, I.pelvis), 1.6, 16);
    mb.box([0, 0.975, 0.11], [0.024, 0.02, 0.006], metal([0.6, 0.58, 0.5], I.pelvis));
    const pouches = modern ? [-0.12, 0.12] : [-0.13, -0.065, 0.065, 0.13];
    for (const x of pouches) L.blob(mb, [x, 0.975, 0.105], [0.03, 0.036, 0.022], leath(strapC.map((v) => v * 1.06), I.pelvis), 3, 10, 6);
    // canteen and a tool on the hips
    mb.tube([[0.165, 0.9, -0.06], [0.165, 1.0, -0.06]], [0.042, 0.042], 10, cloth([0.32, 0.31, 0.25], I.pelvis));
    if (variant % 2) L.blob(mb, [-0.16, 0.91, -0.06], [0.03, 0.07, 0.028], leath(strapC, I.pelvis), 3, 8, 6);
    if (modern) {
      // plate carrier with magazine pouches and a radio
      L.blob(mb, [0, 1.25, 0.01], [0.165, 0.15, 0.13], leath(P.gear, I.chest), 3.2, su, sv);
      for (const x of [-0.1, 0, 0.1]) L.blob(mb, [x, 1.17, 0.135], [0.038, 0.055, 0.02], leath(P.gear.map((v) => v * 0.85), I.chest), 3, 8, 6);
      L.blob(mb, [-0.11, 1.36, -0.13], [0.03, 0.05, 0.025], leath([0.14, 0.14, 0.15], I.chest), 3, 8, 6);
      mb.tube([[-0.11, 1.41, -0.13], [-0.11, 1.56, -0.14]], 0.004, 4, { color: [0.1, 0.1, 0.1], rough: 0.5, metal: 0.3, bone: I.chest });
      for (const s of [1, -1]) mb.box([s * 0.11, 1.42, 0.0], [0.035, 0.008, 0.11], leath(P.gear, I.chest));
      if (variant % 3 !== 1) L.blob(mb, [0, 1.25, -0.17], [0.13, 0.15, 0.05], leath(P.gear.map((v) => v * 0.9), I.chest), 3, su, sv);
    } else {
      // braces over the shoulders, chest pockets with flaps, a pack and a rolled blanket
      for (const s of [1, -1]) {
        mb.box([s * 0.09, 1.22, 0.118], [0.02, 0.24, 0.005], leath(strapC, I.chest));
        mb.box([s * 0.09, 1.22, -0.118], [0.02, 0.24, 0.005], leath(strapC, I.chest));
        mb.box([s * 0.095, 1.44, 0.0], [0.02, 0.005, 0.12], leath(strapC, I.chest));
        L.blob(mb, [s * 0.065, 1.32, 0.112], [0.04, 0.042, 0.012], cloth(P.coat.map((v) => v * 0.95), I.chest), 3, 8, 6);
        mb.box([s * 0.065, 1.355, 0.124], [0.042, 0.012, 0.006], cloth(P.coat.map((v) => v * 0.9), I.chest));
      }
      if (!C.lod) for (let i = 0; i < 4; i++) mb.ellipsoid([0, 1.42 - i * 0.11, 0.12], [0.006, 0.006, 0.004], 5, 3, metal([0.5, 0.45, 0.32], I.chest));
      L.blob(mb, [0, 1.22, -0.16], [0.14, 0.14, 0.05], cloth(P.gear.map((v) => v * 0.85), I.chest), 3, su, sv);
      if (variant % 2 === 0) mb.tube([[-0.15, 1.39, -0.17], [0.15, 1.39, -0.17]], [0.038, 0.038], 10, cloth(team === 2 ? [0.4, 0.35, 0.26] : [0.32, 0.34, 0.3], I.chest));
      L.ring(mb, [0, 1.47, 0.0], 0.075, 0.02, cloth(P.coat.map((v) => v * 0.92), I.chest), 1.35);
    }
  },
  // the weapon in the rig's frame: barrel toward +Z (the way people face), grip at the origin
  gunMatrix(d, g) { return gkMatrix(0, 0, 0, 0, Math.PI, 0); },
  gun(key) {
    let g = this.gunCache.get(key);
    if (g) return g;
    const d = WEAPONS[key], mb = new ModelBuilder();
    if (!d && key && key.startsWith('item:')) {
      // a held block, tool or item in the right hand: blocks small and square, tools pointing forward and up
      const it = ITEMS[key.slice(5)], src = new ModelBuilder();
      if (it) {
        let m;
        if (it.type === 'block') { blockModel(src, it.block, 0.24); m = gkMatrix(0, 0.05, 0.1, 0, 0, 0); }
        else if (it.type === 'tool') { toolModel(src, it.tool, it.tierDef); const a = 1.15; m = gkMatrix(0, 0.18 * Math.cos(a), 0.18 * Math.sin(a), a, 0, 0); }
        else { itemModel(src, it.key); m = gkMatrix(0, 0.04, 0.08, 0, 0, 0, 0.26); }
        if (src.n) mbAppend(mb, src, m, PB.gun);
      }
    } else if (d) {
      // the weapons kit's third person build (lighter detail, one merged model in the gun frame)
      const tp = GK.thirdPerson(key), m = this.gunMatrix(d, tp.info);
      if (tp.mb.n) mbAppend(mb, tp.mb, m, PB.gun);
      // the buckler rides on the left forearm
      if (tp.shield) mbAppend(mb, tp.shield, gkMatrix(0.3, 1.04, 0.04, 0, Math.PI / 2 + 0.25, 0, 0.85), PB.faL);
    }
    g = mb.geometry(true); g.computeBoundingSphere();
    this.gunCache.set(key, g);
    return g;
  },
  grips(key) {
    let G = this.gripCache.get(key);
    if (G) return G;
    const d = WEAPONS[key], gk = d ? GK.build(d.model, 1) : null;
    const flip = (p) => V3(-p[0], p[1], -p[2]);
    let hold = 'rifle';
    if (!d && key && key.startsWith('item:')) { G = { hold: 'item', rh: V3(), lh: null, sightY: 0.05, len: 0.3, heavy: false, tool: !!(ITEMS[key.slice(5)] && ITEMS[key.slice(5)].type === 'tool') }; this.gripCache.set(key, G); return G; }
    if (!d) hold = 'none';
    else if (gk.bow) hold = 'bow';
    else if (d.kind === 'melee') hold = gk.rh.axisZ ? 'spear' : 'melee';
    else if (d.kind === 'throw' || d.kind === 'c4') hold = 'throw';
    else if (gk.pistol) hold = 'pistol';
    G = { hold, rh: gk ? flip(gk.rh.p) : V3(), lh: gk && gk.lh ? flip(gk.lh.p) : null, sightY: gk ? gk.sightY : 0.1, len: gk ? gk.len : 1, heavy: !!(d && d.heavy) };
    if (hold === 'spear') G.lh = V3(0, 0, 0.45);
    if (hold === 'bow') G.lh = V3(0, 0, -0.02);
    this.gripCache.set(key, G);
    return G;
  },
};

// ---------------------------------------------------------------- procedural animation with IK
const _pq = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
const _pv = [V3(), V3(), V3(), V3(), V3(), V3(), V3(), V3()];
const _pe = new THREE.Euler(), _pm = new THREE.Matrix4(), _pm2 = new THREE.Matrix4(), _pS = V3(1, 1, 1);
const _pX = V3(1, 0, 0), _pY = V3(0, 1, 0), _pZ = V3(0, 0, 1);
const qEuler = (q, x, y, z) => q.setFromEuler(_pe.set(x, y, z, 'YXZ'));
class Puppet {
  constructor(seed) {
    this.wp = Array.from({ length: PB_N }, () => V3()); this.wq = Array.from({ length: PB_N }, () => new THREE.Quaternion());
    this.lq = Array.from({ length: PB_N }, () => new THREE.Quaternion()); this.lt = Array.from({ length: PB_N }, () => V3());
    this.phase = (seed % 100) / 100; this.seed = seed; this.t = seed * 0.37;
    this.move = 0; this.run = 0; this.crouch = 0; this.aim = 0; this.sprint = 0; this.air = 0; this.land = 0; this.landV = 0; this.swim = 0; this.seat = 0;
    this.dirX = 0; this.dirZ = 1; this.flinch = 0; this.flinchX = 0; this.kick = 0; this.lean = 0;
    this.gunP = V3(); this.gunQ = new THREE.Quaternion(); this.footL = V3(0.1, 0.095, 0); this.footR = V3(-0.1, 0.095, 0);
    this.idleL = V3(0.11, 0.095, 0.02); this.idleR = V3(-0.11, 0.095, -0.03);
  }
  // st: { vx, vz (model space m/s), speed, crouch, aim, pitch, onGround, inWater, seated, fire (0..1), reload (-1 or 0..1),
  //       throwT (-1 or 0..1), swing (-1 or 0..1), draw (0..1), hit (0..1), hitSide, dead (-1 or seconds), fallDir, grips }
  update(st, dt, out) {
    const k = (rate) => 1 - Math.exp(-dt * rate);
    this.t += dt;
    const sp = st.speed;
    this.move = lerp(this.move, clamp(sp / 1.4, 0, 1), k(8));
    this.run = lerp(this.run, clamp((sp - 2.6) / 2.2, 0, 1), k(6));
    this.sprint = lerp(this.sprint, st.aim < 0.5 && sp > 4.8 ? 1 : 0, k(5));
    this.crouch = lerp(this.crouch, st.crouch ? 1 : 0, k(9));
    this.aim = lerp(this.aim, st.aim, k(9));
    this.air = lerp(this.air, st.onGround || st.inWater ? 0 : 1, k(10));
    this.swim = lerp(this.swim, st.inWater && !st.onGround ? 1 : 0, k(4));
    this.seat = lerp(this.seat, st.seated ? 1 : 0, k(8));
    this.kick = lerp(this.kick, st.fire, k(30)); this.flinch = Math.max(this.flinch - dt * 4, st.hit || 0);
    if (st.hit > 0.9) this.flinchX = st.hitSide || 0;
    // land: a spring that dips the pelvis
    if (this._wasAir && st.onGround) this.landV -= 0.9 * Math.min(1, this._airT || 0);
    this._wasAir = !st.onGround && !st.inWater; this._airT = this._wasAir ? (this._airT || 0) + dt : 0;
    this.landV += (-this.land * 160 - this.landV * 18) * dt; this.land += this.landV * dt;
    if (sp > 0.15) { const l = Math.hypot(st.vx, st.vz); this.dirX = lerp(this.dirX, st.vx / l, k(10)); this.dirZ = lerp(this.dirZ, st.vz / l, k(10)); }
    if (st.dead >= 0) { this._death(st, dt); this._skin(out); return; }
    // stride: one cycle is two steps; the phase follows distance so feet do not slide
    const stride = lerp(1.15, 2.1, this.run) * (1 - this.crouch * 0.3) * (1 - Math.abs(this.dirX) * 0.5);
    if (sp > 0.05) this.phase = (this.phase + sp * dt / stride) % 1;
    // turning on the spot: small steps in place while the hips come round
    this.turnW = lerp(this.turnW || 0, clamp((Math.abs(st.turn || 0) - 0.5) / 2, 0, 1) * (1 - this.move) * (st.seated ? 0 : 1), k(6));
    if (sp <= 0.05 && this.turnW > 0.02) this.phase = (this.phase + dt * 1.7 * this.turnW) % 1;
    const W = Math.min(1, this.move);
    // ---- pelvis and spine
    const two = Math.PI * 2, ph = this.phase * two;
    const breath = Math.sin(this.t * 1.7 + this.seed) * (1 - W);
    const shift = Math.sin(this.t * 0.35 + this.seed * 3) * (1 - W) * (1 - this.aim * 0.6);
    const lq = this.lq, lt = this.lt;
    for (let i = 0; i < PB_N; i++) { lq[i].identity(); lt[i].set(0, 0, 0); }
    const bob = (0.028 + this.run * 0.035) * W, drop = this.crouch * 0.4 + this.run * 0.05 + this.seat * 0;
    lt[PB.pelvis].set(Math.sin(ph) * 0.028 * W * (1 - this.run * 0.5) + shift * 0.035, -drop - bob * (0.5 + 0.5 * Math.cos(ph * 2)) + this.land * 0.35 + breath * 0.003, 0);
    const fwdLean = this.run * 0.22 + this.sprint * 0.12 + this.crouch * 0.28 - (this.dirZ < -0.3 ? 0.08 * W : 0);
    qEuler(lq[PB.pelvis], fwdLean * 0.3, Math.sin(ph) * 0.12 * W, -Math.sin(ph) * 0.04 * W + shift * 0.03);
    const pitch = st.pitch || 0, aim = this.aim;
    // aiming bends the spine toward the target; a flinch twists away from the hit
    qEuler(lq[PB.spine], fwdLean * 0.45 - pitch * 0.38 * (0.3 + aim * 0.7) - breath * 0.012 - this.flinch * 0.12, -Math.sin(ph) * 0.13 * W + this.flinch * this.flinchX * 0.3, 0);
    qEuler(lq[PB.chest], fwdLean * 0.25 - pitch * 0.36 * (0.3 + aim * 0.7) - breath * 0.02, -0.12 * aim, 0);
    const headComp = -(fwdLean * 1.0) + pitch * 0.74 * (0.3 + aim * 0.7);
    qEuler(lq[PB.neck], -pitch * 0.2 - headComp * 0.45, 0.06 * aim, 0);
    // idle: the head drifts and looks about now and then; turning leads with the head and chest
    const look = (1 - W) * (1 - aim) * (Math.sin(this.t * 0.23 + this.seed) * 0.22 + Math.sin(this.t * 0.61 + this.seed * 2) * 0.08);
    const lead = clamp((st.turn || 0) * 0.08, -0.25, 0.25);
    qEuler(lq[PB.head], -pitch * 0.25 - headComp * 0.55 + this.flinch * 0.2, 0.08 * aim + look + lead, 0.1 * aim);
    // swimming lays the body out and seated folds the hips
    if (this.swim > 0.01) { _pq[0].copy(lq[PB.pelvis]); qEuler(_pq[1], 1.25 * this.swim, 0, 0); lq[PB.pelvis].copy(_pq[0]).slerp(_pq[1], this.swim); lt[PB.pelvis].y -= this.swim * 0.6; }
    if (this.seat > 0.01) lt[PB.pelvis].y -= this.seat * 0.42;
    this._fk();
    // ---- legs: foot targets from the gait, then two bone IK
    this._legs(st, dt, W, ph, shift);
    // ---- the weapon pose and both arms
    this._arms(st, dt, ph, W, breath);
    this._skin(out);
  }
  // forward kinematics from local rotations and offsets
  _fk() {
    const wp = this.wp, wq = this.wq, lq = this.lq, lt = this.lt;
    for (let i = 0; i < PB_N; i++) {
      const p = PB_PAR[i], piv = PB_PIV[i];
      if (p < 0) { wp[i].set(piv[0] + lt[i].x, piv[1] + lt[i].y, piv[2] + lt[i].z); wq[i].copy(lq[i]); continue; }
      const pp = PB_PIV[p];
      wp[i].set(piv[0] - pp[0] + lt[i].x, piv[1] - pp[1] + lt[i].y, piv[2] - pp[2] + lt[i].z).applyQuaternion(wq[p]).add(wp[p]);
      wq[i].multiplyQuaternions(wq[p], lq[i]);
    }
  }
  // two bone IK: root a, target t, lengths la lb, hinge hint h (world); writes both bone transforms
  _ik(ia, ib, ic, t, la, lb, hint, poleHint, endQ) {
    const wp = this.wp, wq = this.wq;
    hint = _ikH.copy(hint); poleHint = _ikP.copy(poleHint); t = _ikT.copy(t);
    const a = wp[ia], d = _pv[0].subVectors(t, a);
    let dist = d.length();
    const maxD = (la + lb) * 0.999;
    if (dist > maxD) { d.multiplyScalar(maxD / dist); dist = maxD; }
    if (dist < 0.05) { d.set(0, -0.05, 0); dist = 0.05; }
    const dir = _pv[1].copy(d).divideScalar(dist);
    const x = (la * la - lb * lb + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, la * la - x * x));
    // bend toward the pole hint, perpendicular to the reach
    const pole = _pv[2].copy(poleHint).addScaledVector(dir, -poleHint.dot(dir));
    if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1).addScaledVector(dir, -dir.z);
    pole.normalize();
    const elbow = _pv[3].copy(a).addScaledVector(dir, x).addScaledVector(pole, h);
    const end = _pv[4].copy(a).add(d);
    wp[ib].copy(elbow); wp[ic].copy(end);
    // hinge axis is the same for both bones, so the limb never twists at the joint
    const d1 = _pv[5].subVectors(elbow, a).normalize(), d2 = _pv[6].subVectors(end, elbow).normalize();
    const ax = _pv[7].crossVectors(d1, d2);
    if (ax.lengthSq() < 1e-6) ax.copy(hint).addScaledVector(d1, -hint.dot(d1));
    ax.normalize(); if (ax.dot(hint) < 0) ax.negate();
    this._basis(wq[ia], ax, d1); this._basis(wq[ib], ax, d2);
    if (endQ) wq[ic].copy(endQ);
  }
  // rotation whose local X is ax and whose local -Y runs along the bone
  _basis(q, ax, bone) {
    const y = _pv[0].copy(bone).negate(), z = _pv[2].crossVectors(ax, y).normalize(), x = _pv[1].crossVectors(y, z);
    _pm.makeBasis(x, y, z); q.setFromRotationMatrix(_pm);
  }
  _legs(st, dt, W, ph, shift) {
    const wp = this.wp, wq = this.wq;
    const pelvisQ = wq[PB.pelvis];
    // yaw of the hips only, for foot and knee directions
    const fy = _pv[0].set(0, 0, 1).applyQuaternion(pelvisQ); const hipYaw = Math.atan2(fy.x, fy.z);
    qEuler(_pq[2], 0, hipYaw * 0.5, 0);
    const stance = lerp(0.62, 0.38, this.run), stride = lerp(1.15, 2.1, this.run) * (1 - this.crouch * 0.3) * (1 - Math.abs(this.dirX) * 0.5);
    const lift = lerp(0.1, 0.22, this.run) * (1 - this.crouch * 0.4);
    const wide = 0.1 + this.crouch * 0.05;
    for (const side of [0, 1]) {
      const th = side ? PB.thR : PB.thL, sh = side ? PB.shR : PB.shL, ft = side ? PB.ftR : PB.ftL, sx = side ? -1 : 1;
      let u = (this.phase + side * 0.5) % 1;
      // travel along the move direction: back through the stance, forward and up through the swing
      let along, up = 0, toe = 0;
      if (u < stance) { along = (0.5 - u / stance) * stance * stride; toe = u > stance * 0.75 ? (u / stance - 0.75) * 1.6 : 0; }
      else { const s = (u - stance) / (1 - stance); along = (-0.5 + s) * stance * stride; up = Math.sin(s * Math.PI) * lift; toe = -Math.sin(s * Math.PI) * 0.35 + (s > 0.8 ? -0.2 : 0); }
      const tgt = _pv[4];
      const idle = side ? this.idleR : this.idleL;
      const Wt = Math.max(W, this.turnW * 0.7);
      // sideways steps open the stance and shorten, so the feet never scissor through each other
      const side2 = Math.abs(this.dirX), wideS = wide + side2 * 0.1 * W;
      tgt.set(sx * wideS + this.dirX * along * W, 0.095 + up * Wt, this.dirZ * along * W + idle.z * (1 - W) + along * this.turnW * 0.08);
      tgt.x += (1 - W) * (idle.x - sx * wide) + shift * 0.02 * (1 - W);
      // feet tuck in the air, kick when swimming, rest forward when seated
      if (this.air > 0.01) tgt.lerp(_pv[5].set(sx * 0.12, 0.42 - side * 0.1, side ? -0.05 : 0.12), this.air * 0.8);
      if (this.swim > 0.01) tgt.lerp(_pv[5].set(sx * 0.12, 0.62 + Math.sin(this.t * 6 + side * 3) * 0.12, -0.75), this.swim);
      if (this.seat > 0.01) tgt.lerp(_pv[5].set(sx * 0.15, 0.12, 0.42), this.seat);
      if (this.crouch > 0.5 && W < 0.3 && side === 1) tgt.lerp(_pv[5].set(-0.14, 0.095, -0.22), (this.crouch - 0.5) * 2 * (1 - W));
      const footQ = qEuler(_pq[3], toe * W - this.seat * 0.2, hipYaw, 0);
      const knee = _pv[6].set(Math.sin(hipYaw) + sx * 0.12, 0, Math.cos(hipYaw));
      const hinge = _pv[7].set(1, 0, 0).applyQuaternion(_pq[2]);
      const hingeCopy = V3copy(_pHinge, hinge), kneeCopy = V3copy(_pKnee, knee), tgtCopy = V3copy(_pTgt, tgt);
      this._ik(th, sh, ft, tgtCopy, PB_LEN.th, PB_LEN.sh, hingeCopy, kneeCopy, footQ);
    }
  }
  // where the weapon sits for each stance, in the chest frame (offsets from the chest joint)
  _gunPose(st, ph, W, breath) {
    const G = st.grips, wq = this.wq, wp = this.wp;
    const chQ = wq[PB.chest], chP = wp[PB.chest];
    const aim = this.aim, spr = this.sprint * (1 - aim), low = (1 - aim) * (1 - spr);
    const pitch = st.pitch || 0;
    const P = _pv[4].set(0, 0, 0), q = this.gunQ;
    if (G.hold === 'melee') {
      P.set(-0.2, -0.28, 0.24); qEuler(q, 1.05, -0.2, 0.2);
      if (st.swing >= 0) { const s = st.swing, a = Math.sin(Math.min(1, s * 1.6) * Math.PI); const w = smooth01(clamp(s * 1.8, 0, 1)); P.set(lerp(-0.28, 0.12, w), lerp(0.18, -0.18, w), lerp(0.05, 0.42, w)); qEuler(q, lerp(-0.4, 1.7, w), lerp(-0.6, 0.6, w), lerp(-0.9, 0.9, w)); P.z += a * 0.06; }
    } else if (G.hold === 'spear') {
      P.set(-0.16, -0.24, 0.05 + (st.swing >= 0 ? Math.sin(Math.min(1, st.swing * 1.6) * Math.PI) * 0.45 : 0)); qEuler(q, -0.08 + aim * 0.05, 0.05, 0);
    } else if (G.hold === 'bow') {
      P.set(0.08 + aim * 0.06, -0.08 + aim * 0.2, 0.3 + aim * 0.2); qEuler(q, -pitch * 0.3 * aim, -0.1, 0.25 + low * 0.5);
    } else if (G.hold === 'throw') {
      P.set(-0.18, -0.2, 0.2); qEuler(q, 0.4, 0.2, 0);
    } else if (G.hold === 'item') {
      // a block or tool held out in front; swinging chops it down (mining, placing, hitting)
      P.set(-0.17, -0.25 + Math.sin(ph * 2) * 0.008 * W, 0.3); qEuler(q, G.tool ? 0.15 : 0.05, 0.12, 0);
      if (st.swing >= 0) { const a = Math.sin(st.swing * Math.PI); P.y += a * 0.12 - 0.02; P.z += a * 0.08; qEuler(_pq[3], -a * (G.tool ? 1.5 : 0.7) + (1 - a) * 0, 0, 0); q.multiply(_pq[3]); }
    } else if (G.hold === 'pistol') {
      const pA = _pv[5].set(-0.03, 0.22 - G.sightY, 0.46), pL = _pv[6].set(-0.12, -0.18, 0.3);
      P.lerpVectors(pL, pA, aim);
      qEuler(q, lerp(0.75, -pitch * 0.25, aim), lerp(0.3, 0.02, aim), 0);
    } else {
      // rifles: shouldered when aiming, low ready while moving, carried across the chest when sprinting
      const heavy = G.heavy ? 0.04 : 0;
      const pA = _pv[5].set(-0.07, 0.235 - G.sightY - heavy, 0.36), pL = _pv[6].set(-0.11, -0.05, 0.34), pS = _pv[7].set(-0.02, -0.02, 0.22);
      P.copy(pL).multiplyScalar(low).addScaledVector(pA, aim).addScaledVector(pS, spr);
      qEuler(_pq[0], -pitch * 0.26, 0.02, 0); qEuler(_pq[1], 0.28, 0.42, 0.12); qEuler(_pq[2], -0.45, 0.95, -0.35);
      q.copy(_pq[1]).slerp(_pq[2], spr / Math.max(1e-3, spr + low)).slerp(_pq[0], aim);
      // walking sway at low ready
      P.y += Math.sin(ph * 2) * 0.01 * W * low; P.x += Math.sin(ph) * 0.012 * W * low;
    }
    // recoil and reload tilt
    if (this.kick > 0.01) { P.z -= this.kick * 0.06; P.y += this.kick * 0.012; _pq[3].setFromAxisAngle(_pX, -this.kick * 0.12); q.multiply(_pq[3]); }
    if (st.reload >= 0 && (G.hold === 'rifle' || G.hold === 'pistol')) { const r = Math.sin(st.reload * Math.PI); P.y -= r * 0.06; P.z -= r * 0.05; qEuler(_pq[3], r * 0.25, r * 0.15, r * 0.55); q.multiply(_pq[3]); }
    if (st.throwT >= 0 && G.hold !== 'throw') { P.set(-0.05, -0.18, 0.25); qEuler(q, 0.7, 0.6, 0); }
    P.y += breath * 0.004;
    // into model space through the chest
    this.gunP.copy(P).applyQuaternion(chQ).add(chP);
    this.gunQ.premultiply(chQ);
  }
  _arms(st, dt, ph, W, breath) {
    const G = st.grips, wp = this.wp, wq = this.wq;
    if (!G || G.hold === 'none') {
      if (this.seat > 0.5) {
        // seated: both hands forward on the wheel, stick or controls
        const chQ = wq[PB.chest], chP = wp[PB.chest];
        for (const s of [1, -1]) {
          const t = _pT2.set(s * 0.16, -0.14, 0.36).applyQuaternion(chQ).add(chP);
          qEuler(_pq[0], -1.4, 0, -s * 0.6); const hq = _pq[1].multiplyQuaternions(chQ, _pq[0]);
          this._ik(s > 0 ? PB.uaL : PB.uaR, s > 0 ? PB.faL : PB.faR, s > 0 ? PB.hdL : PB.hdR, t, PB_LEN.ua, PB_LEN.fa, _pv[0].set(1, 0, 0).applyQuaternion(chQ), _pv[1].set(s * 0.7, -1, -0.4).applyQuaternion(chQ), hq);
        }
        this.gunP.copy(wp[PB.hdR]); this.gunQ.copy(wq[PB.hdR]);
      } else this._armsFree(ph, W, breath);
      return;
    }
    this._gunPose(st, ph, W, breath);
    const gq = this.gunQ, gp = this.gunP;
    // the right hand on the grip, palm wrapped, fingers forward
    const rT = _pTgt.copy(G.rh).applyQuaternion(gq).add(gp);
    qEuler(_pq[0], -1.45, 0, 0); const rQ = _pq[1].multiplyQuaternions(gq, _pq[0]);
    // throwing: the right arm comes over the top instead
    if (st.throwT >= 0) {
      const r = st.throwT, chQ = wq[PB.chest], chP = wp[PB.chest];
      const back = _pv[5].set(-0.26, 0.38, -0.2), fwd = _pv[6].set(-0.1, 0.25, 0.55);
      rT.copy(r < 0.45 ? back : _pv[7].lerpVectors(back, fwd, smooth01((r - 0.45) / 0.55))).applyQuaternion(chQ).add(chP);
      qEuler(rQ, -2.2 + r * 1.5, 0, 0); rQ.premultiply(chQ);
    }
    if (G.hold === 'bow') {
      // the bow hand is the left; the right draws the string back toward the cheek
      const chQ = wq[PB.chest], chP = wp[PB.chest];
      const string = _pv[5].set(0, 0, -0.02).applyQuaternion(gq).add(gp);
      const anchor = _pv[6].set(-0.06, 0.26, 0.06).applyQuaternion(chQ).add(chP);
      rT.lerpVectors(string, anchor, clamp(st.draw * this.aim, 0, 1));
    }
    this._ik(PB.uaR, PB.faR, PB.hdR, V3copy(_pT2, rT), PB_LEN.ua, PB_LEN.fa, _pv[0].set(1, 0, 0).applyQuaternion(wq[PB.chest]), _pv[1].set(-0.7, -1, -0.4).applyQuaternion(wq[PB.chest]), rQ);
    // the left hand supports the weapon (or the bow grip), or reaches for a fresh magazine
    let lT;
    if (G.hold === 'bow') lT = _pT2.copy(gp);
    else if (G.lh) lT = _pT2.copy(G.lh).applyQuaternion(gq).add(gp);
    else if (G.hold === 'pistol' || G.hold === 'throw') lT = _pT2.copy(G.rh).add(_pv[5].set(0.03, -0.04, 0.02)).applyQuaternion(gq).add(gp);
    else lT = null;
    if (G.hold === 'melee' || (G.hold === 'throw' && st.throwT < 0) || (G.hold === 'pistol' && this.aim < 0.4)) lT = null;
    if (st.reload >= 0 && lT) {
      const r = st.reload, chQ = wq[PB.chest], chP = wp[PB.chest];
      const mag = _pv[5].set(0, -0.12, 0.15).applyQuaternion(gq).add(gp), pouch = _pv[6].set(0.12, -0.34, 0.14).applyQuaternion(chQ).add(chP);
      if (r < 0.25) lT.lerp(mag, smooth01(r / 0.25)); else if (r < 0.5) lT.copy(mag).lerp(pouch, smooth01((r - 0.25) / 0.25)); else if (r < 0.75) lT.copy(pouch).lerp(mag, smooth01((r - 0.5) / 0.25)); else lT.copy(mag).lerp(_pv[7].copy(G.lh || G.rh).applyQuaternion(gq).add(gp), smooth01((r - 0.75) / 0.25));
    }
    if (lT) {
      qEuler(_pq[0], -1.3, 0, -1.2); const lQ = _pq[2].multiplyQuaternions(gq, _pq[0]);
      this._ik(PB.uaL, PB.faL, PB.hdL, lT, PB_LEN.ua, PB_LEN.fa, _pv[0].set(1, 0, 0).applyQuaternion(wq[PB.chest]), _pv[1].set(0.7, -1, -0.4).applyQuaternion(wq[PB.chest]), lQ);
    } else this._armFK(PB.uaL, PB.faL, PB.hdL, 1, ph, W);
    // the weapon bone
    const shieldArm = G.hold === 'melee';
    if (shieldArm) { /* the buckler follows the left forearm through skinning */ }
  }
  // a free arm hanging and swinging with the stride
  _armFK(ua, fa, hd, s, ph, W) {
    const wp = this.wp, wq = this.wq, chQ = wq[PB.chest], chP = wp[PB.chest];
    const swing = Math.sin(ph + (s > 0 ? Math.PI : 0)) * (0.35 + this.run * 0.5) * W;
    qEuler(_pq[0], -swing - this.run * 0.3 - this.crouch * 0.3, 0, s * (0.1 + this.run * 0.05));
    wq[ua].multiplyQuaternions(chQ, _pq[0]);
    wp[ua].set(PB_PIV[ua][0] - PB_PIV[PB.chest][0], PB_PIV[ua][1] - PB_PIV[PB.chest][1], 0).applyQuaternion(chQ).add(chP);
    qEuler(_pq[1], -0.25 - this.run * 0.9 - Math.max(0, swing) * 0.4, 0, 0);
    wq[fa].multiplyQuaternions(wq[ua], _pq[1]);
    wp[fa].set(0, -PB_LEN.ua, 0).applyQuaternion(wq[ua]).add(wp[ua]);
    qEuler(_pq[2], -0.1, 0, 0);
    wq[hd].multiplyQuaternions(wq[fa], _pq[2]);
    wp[hd].set(0, -PB_LEN.fa, 0).applyQuaternion(wq[fa]).add(wp[fa]);
  }
  _armsFree(ph, W) { this._armFK(PB.uaL, PB.faL, PB.hdL, 1, ph, W); this._armFK(PB.uaR, PB.faR, PB.hdR, -1, ph, W); this.gunP.copy(this.wp[PB.hdR]); this.gunQ.copy(this.wq[PB.hdR]); }
  // a death that buckles at the knees and topples, with limp arms and a late head
  _death(st, dt) {
    const T = st.dead, lq = this.lq, lt = this.lt;
    const fwd = Math.cos(st.fallDir || Math.PI) >= 0 ? 1 : -1;
    const k1 = smooth01(clamp(T / 0.35, 0, 1)), k2r = clamp((T - 0.12) / 0.62, 0, 1), k2 = k2r * k2r;
    const bounce = T > 0.74 ? Math.sin(Math.min(1, (T - 0.74) / 0.25) * Math.PI) * 0.06 : 0;
    for (let i = 0; i < PB_N; i++) { lq[i].identity(); lt[i].set(0, 0, 0); }
    lt[PB.pelvis].set(0, -k1 * 0.32 - k2 * 0.5 + bounce, fwd * k2 * 0.55);
    qEuler(lq[PB.pelvis], fwd * (k2 * 1.38 - bounce), (this.seed % 7 - 3) * 0.05 * k2, (this.seed % 5 - 2) * 0.06 * k2);
    qEuler(lq[PB.spine], fwd * k2 * 0.15 - k1 * 0.1, 0, 0);
    qEuler(lq[PB.chest], fwd * k2 * 0.1, 0, 0);
    qEuler(lq[PB.neck], -fwd * k2 * 0.2 + k1 * 0.25, 0, 0);
    qEuler(lq[PB.head], -fwd * (k2r < 1 ? k2 * 0.4 : 0.15) + 0.1, 0.2 * k2, 0);
    for (const s of [1, -1]) {
      const ua = s > 0 ? PB.uaL : PB.uaR, fa = s > 0 ? PB.faL : PB.faR, th = s > 0 ? PB.thL : PB.thR, sh = s > 0 ? PB.shL : PB.shR;
      qEuler(lq[ua], -fwd * k2 * 1.6 - k1 * 0.4, 0, s * k2 * 0.7);
      qEuler(lq[fa], -0.6 * k2 - 0.3 * k1, 0, 0);
      // the knees buckle first, then the legs lie out nearly straight with soft knees as the body lands
      qEuler(lq[th], -k1 * (s > 0 ? 1.0 : 0.6) * (1 - k2) - k2 * (s > 0 ? 0.25 : 0.1), 0, s * (0.08 + k2 * 0.1));
      qEuler(lq[sh], k1 * (s > 0 ? 1.5 : 1.1) * (1 - k2) + k2 * (s > 0 ? 0.45 : 0.2), 0, 0);
    }
    this._fk();
    this.gunP.copy(this.wp[PB.hdR]); qEuler(_pq[0], 1.45, 0, 0); this.gunQ.multiplyQuaternions(this.wq[PB.hdR], _pq[0]);
    this.gunP.sub(_pv[0].copy(st.grips ? st.grips.rh : _pv[1].set(0, 0, 0)).applyQuaternion(this.gunQ));
  }
  // skin matrices: world transform times the inverse rest pivot
  _skin(out) {
    for (let i = 0; i < PB_N; i++) {
      const p = i === PB.gun ? this.gunP : this.wp[i], q = i === PB.gun ? this.gunQ : this.wq[i], piv = PB_PIV[i];
      out[i].compose(p, q, _pS);
      if (piv[0] || piv[1] || piv[2]) out[i].multiply(_pm2.makeTranslation(-piv[0], -piv[1], -piv[2]));
    }
  }
}
const _pHinge = V3(), _pKnee = V3(), _pTgt = V3(), _pT2 = V3(), _ikH = V3(), _ikP = V3(), _ikT = V3();
function V3copy(dst, src) { return dst.copy(src); }
window.Puppet = Puppet; window.PeopleModels = PeopleModels;
