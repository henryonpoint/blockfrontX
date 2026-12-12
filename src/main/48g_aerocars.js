// ================================================================ BX: air traffic over Lumen Bay (scenery)
// Little flying cars cruise in lanes between the towers of Lumen Bay: a dark wedge body, white headlights, red tail
// lights and a cool glow underneath, at a few heights, in both directions, along and across the city. They are
// scenery only (no collisions, nothing to hit), drawn on each machine from the clock, so every player sees the same
// traffic. Only built while you are in the Far East's modern half or above it.
const AeroCars = {
  name: 'aerocars', order: 23, N: 34, cars: null, geo: null, mat: null, group: null,
  // lanes in the area's frame: along u at a fixed v, or along v at a fixed u; height; speed; direction
  lanes() {
    const L = [];
    for (const v of [-232, -136, -40, 56, 152, 248]) for (const [y, dir] of [[62, 1], [96, -1], [138, 1]]) L.push({ axis: 'u', c: v + (dir > 0 ? 4 : -4), a0: 110, a1: 560, y: SEA + y + (v & 7), dir });
    for (const u of [176, 288, 400, 500]) for (const [y, dir] of [[78, 1], [118, -1]]) L.push({ axis: 'v', c: u + (dir > 0 ? 4 : -4), a0: -300, a1: 300, y: SEA + y, dir });
    return L;
  },
  _build() {
    const mb = new ModelBuilder(), dark = { color: [0.06, 0.065, 0.075], rough: 0.35, metal: 0.6 };
    // a low wedge body, a smoked canopy, short fins
    mb.box([0, 0, 0], [0.9, 0.32, 2.1], dark);
    mb.box([0, 0.36, 0.2], [0.7, 0.2, 1.0], { color: [0.02, 0.03, 0.05], rough: 0.1, metal: 0.2 });
    for (const s of [-1, 1]) mb.box([s * 1.05, -0.05, 0.9], [0.25, 0.08, 0.6], dark);
    // lights: white ahead (-z), red behind, a cool strip underneath
    for (const s of [-1, 1]) {
      mb.box([s * 0.55, 0.02, -2.12], [0.22, 0.08, 0.04], { color: [1, 0.97, 0.9], emissive: 8 });
      mb.box([s * 0.6, 0.04, 2.12], [0.25, 0.06, 0.04], { color: [1, 0.1, 0.08], emissive: 7 });
    }
    mb.box([0, -0.34, 0], [0.6, 0.02, 1.6], { color: [0.25, 0.75, 1.0], emissive: 5 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(mb.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(mb.nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(mb.uv, 2));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(mb.mat, 4)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(mb.tint, 4)); g.setIndex(mb.idx);
    g.computeBoundingSphere();
    this.geo = g; this.mat = makeModelMaterial();
    this.group = new THREE.Group(); Pipeline.scenes.gbuf.add(this.group);
    const lanes = this.lanes(), r = mulberry32(4711);
    this.cars = [];
    for (let i = 0; i < this.N; i++) {
      const m = new THREE.Mesh(g, this.mat); m.frustumCulled = true; this.group.add(m);
      this.cars.push({ m, lane: lanes[i % lanes.length], ph: r(), sp: 18 + r() * 16 });
    }
  },
  update() {
    const g = Game.world && Game.world.gen, p = Game.player ? Game.player.pos : null;
    let on = !!(g && g.fxFrame && p && window.Areas && !Areas.isMoon && Areas.current() === 'fareast');
    const a = on ? g.fxFrame() : null;
    if (on && a) { const L = g.fxToLocal(p.x, p.z); on = L.u > 60 || p.y > SEA + 80; } else on = false;
    if (!on) { if (this.group) this.group.visible = false; return; }
    if (!this.cars) this._build();
    this.group.visible = true;
    const t = U.uTime.value, sy = U.uSunDir ? U.uSunDir.value.y : 0.5;
    this.mat.uniforms.uEmisBoost.value = lerp(1.2, 3.0, sstep(0.18, -0.08, sy));
    for (const c of this.cars) {
      const ln = c.lane, len = ln.a1 - ln.a0, s = (((c.ph * len + t * c.sp * ln.dir) % len) + len) % len, along = ln.a0 + s;
      const u = ln.axis === 'u' ? along : ln.c, v = ln.axis === 'u' ? ln.c : along;
      const [x, z] = g.fxToWorld(u, v);
      // heading in world space: the lane direction turned into the area's frame
      const du = ln.axis === 'u' ? ln.dir : 0, dv = ln.axis === 'v' ? ln.dir : 0;
      const wx = du * a.dirX - dv * a.dirZ, wz = du * a.dirZ + dv * a.dirX;
      c.m.position.set(x, ln.y + Math.sin(t * 0.7 + c.ph * 9) * 0.8, z);
      c.m.rotation.set(0, Math.atan2(-wx, -wz), Math.sin(t * 0.5 + c.ph * 5) * 0.05);
      c.m.updateMatrixWorld();
    }
  },
};
window.AeroCars = AeroCars;
BX.register(AeroCars);
