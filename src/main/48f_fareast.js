// ================================================================ BX: The Far East at run time: neon signs over Lumen Bay
/*
  Neon (window.Neon)
    Signs are lit models, not blocks: vertical banners of invented glyphs, rooftop boards, giant screens round the
    scramble crossing, shop signs, and the alley quarter's tangle of small signs. Placements come from the shared
    generator (WorldGen.fxSignsLot), so every client sees the same signs. Lots within Neon.R of the camera are built
    once, cached, and merged into one mesh (one draw call); the glow rises after dusk.
    Neon.rebuild()   force a rebuild of the merged mesh
*/
const NEON_COLS = [[1.0, 0.18, 0.55], [0.1, 0.85, 1.0], [1.0, 0.62, 0.12], [0.95, 0.12, 0.1], [0.3, 1.0, 0.45], [0.35, 0.4, 1.0], [0.98, 0.95, 0.85], [0.78, 0.3, 1.0]];
const Neon = {
  name: 'neon', order: 22, R: 230,
  _cache: new Map(), _keys: '', _mesh: null, _mat: null, _t: 0,
  init() { window.Neon = this; if (window.__ashlar) window.__ashlar.Neon = this; },
  rebuild() { this._keys = ''; },
  // one sign into a builder: a dark backing panel and emissive strokes on its face
  _sign(mb, s) {
    const col = NEON_COLS[s.col], r = mulberry32(s.seed);
    const t = [s.t[0], 0, s.t[1]], n = [s.n[0], 0, s.n[1]], up = [0, 1, 0];
    const at = (a, b, c) => [s.p[0] + t[0] * a + n[0] * c, s.p[1] + b, s.p[2] + t[2] * a + n[2] * c];
    const back = { color: [0.05, 0.05, 0.06], rough: 0.5 };
    mb.box(at(0, 0, 0.15), [s.w / 2, s.h / 2, 0.15], back, [t, up, n]);
    const lit = (o) => ({ color: o || col, emissive: 6, rough: 0.3 });
    const face = (a0, b0, a1, b1, o) => mb.quad([at(a0, b0, 0.32), at(a1, b0, 0.32), at(a1, b1, 0.32), at(a0, b1, 0.32)], [[0, 0], [1, 0], [1, 1], [0, 1]], lit(o), [n, n, n, n]);
    // an outline tube of light round the panel
    const e = 0.09, hw = s.w / 2, hh = s.h / 2;
    face(-hw, hh - e, hw, hh); face(-hw, -hh, hw, -hh + e); face(-hw, -hh, -hw + e, hh); face(hw - e, -hh, hw, hh);
    // glyphs: invented characters built from strokes on a three by three grid
    const glyphs = (cx, cy, size) => {
      const g = size / 3, strokes = 2 + Math.floor(r() * 3);
      for (let k = 0; k < strokes; k++) {
        const horiz = r() < 0.55, i = Math.floor(r() * 3), j0 = Math.floor(r() * 2), j1 = j0 + 1 + Math.floor(r() * (2 - j0));
        if (horiz) face(cx - size / 2 + j0 * g, cy - size / 2 + i * g + g * 0.38, cx - size / 2 + j1 * g + g * 0.2, cy - size / 2 + i * g + g * 0.62);
        else face(cx - size / 2 + i * g + g * 0.38, cy - size / 2 + j0 * g, cx - size / 2 + i * g + g * 0.62, cy - size / 2 + j1 * g + g * 0.2);
      }
    };
    if (s.kind === 'v' || s.kind === 'small') {
      const vert = s.kind === 'v', size = (vert ? s.w : s.h) * 0.62, n2 = Math.max(1, Math.floor((vert ? s.h : s.w) / (size * 1.25)));
      for (let k = 0; k < n2; k++) { const o = (k - (n2 - 1) / 2) * size * 1.25; if (vert) glyphs(0, o, size); else glyphs(o, 0, size); }
    } else if (s.kind === 'board') {
      // a two tone board with a line of glyphs, on two legs
      const c2 = NEON_COLS[(s.col + 3) % 8];
      face(-hw + 0.3, -hh + 0.3, hw - 0.3, -hh + 1.4, c2);
      const size = s.h * 0.45, n2 = Math.floor((s.w - 1) / (size * 1.2));
      for (let k = 0; k < n2; k++) glyphs((k - (n2 - 1) / 2) * size * 1.2, hh * 0.25, size);
      for (const a of [-hw * 0.6, hw * 0.6]) mb.box(at(a, -hh - 2.2, 0.1), [0.12, 2.2, 0.12], { color: [0.2, 0.2, 0.22], metal: 0.8, rough: 0.4 }, [t, up, n]);
    } else if (s.kind === 'screen') {
      // a giant LED screen showing a bold colour field in soft bands
      const cols = 8, rows = 5, c2 = NEON_COLS[(s.col + 2) % 8];
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const k = (Math.sin(i * 0.7 + s.seed % 7) + Math.cos(j * 0.9 + (s.seed % 5))) * 0.25 + 0.5;
        const c = [lerp(col[0], c2[0], k), lerp(col[1], c2[1], k), lerp(col[2], c2[2], k)];
        const a0 = -hw + 0.4 + i * (s.w - 0.8) / cols, b0 = -hh + 0.4 + j * (s.h - 0.8) / rows;
        face(a0, b0, a0 + (s.w - 0.8) / cols - 0.05, b0 + (s.h - 0.8) / rows - 0.05, c);
      }
    }
  },
  // a distant lot: one glowing face per sign, enough to light the skyline seen from the Peak or the air
  _signLite(mb, s) {
    const col = NEON_COLS[s.col], t = [s.t[0], 0, s.t[1]], n = [s.n[0], 0, s.n[1]], hw = s.w / 2, hh = s.h / 2;
    const at = (a, b) => [s.p[0] + t[0] * a + n[0] * 0.3, s.p[1] + b, s.p[2] + t[2] * a + n[2] * 0.3];
    mb.quad([at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)], [[0, 0], [1, 0], [1, 1], [0, 1]], { color: col, emissive: 5, rough: 0.3 }, [n, n, n, n]);
  },
  _lot(gen, i, j, lite) {
    const key = i + ',' + j + (lite ? 'L' : '');
    let c = this._cache.get(key);
    if (c) return c;
    const mb = new ModelBuilder();
    for (const s of gen.fxSignsLot(i, j)) if (lite) this._signLite(mb, s); else this._sign(mb, s);
    c = { pos: new Float32Array(mb.pos), nrm: new Float32Array(mb.nrm), uv: new Float32Array(mb.uv), mat: new Float32Array(mb.mat), tint: new Float32Array(mb.tint), idx: new Uint32Array(mb.idx), n: mb.n };
    this._cache.set(key, c);
    if (this._cache.size > 1600) this._cache.delete(this._cache.keys().next().value);
    return c;
  },
  // the skyline's lit floors, drawn only after dusk and only from up high
  _glow(gen, lots) {
    const key = lots.map((l) => l.key).join(';');
    if (key === this._gkeys) return;
    this._gkeys = key;
    if (this._gmesh) { Pipeline.scenes.gbuf.remove(this._gmesh); this._gmesh.geometry.dispose(); this._gmesh = null; }
    const mb = new ModelBuilder();
    for (const l of lots) for (const g of gen.fxGlowLot(l.i, l.j)) {
      const t = [g.t[0], 0, g.t[1]], n = [g.n[0], 0, g.n[1]], hw = g.w / 2, hh = g.h / 2;
      const at = (a, b) => [g.p[0] + t[0] * a, g.p[1] + b, g.p[2] + t[2] * a];
      mb.quad([at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)], [[0, 0], [1, 0], [1, 1], [0, 1]], { color: g.warm ? [1.0, 0.78, 0.5] : [0.7, 0.85, 1.0], emissive: 1.6, rough: 0.6 }, [n, n, n, n]);
    }
    if (!mb.n) return;
    if (!this._gmat) this._gmat = makeModelMaterial();
    this._gmesh = new THREE.Mesh(mb.geometry(), this._gmat);
    Pipeline.scenes.gbuf.add(this._gmesh);
    this.glowTris = mb.idx.length / 3;
  },
  update(dt) {
    const w = Game.world;
    const here = w && w.gen && w.gen.fxSignLots && window.Areas && !Areas.isMoon && Areas.current() === 'fareast';
    if (!here) { if (this._mesh) this._mesh.visible = false; if (this._gmesh) this._gmesh.visible = false; return; }
    const p = Game.player ? Game.player.pos : null; if (!p) return;
    if (!this._mat) this._mat = makeModelMaterial();
    // the glow rises after dusk
    const sy = U.uSunDir ? U.uSunDir.value.y : 0.5;
    this._mat.uniforms.uEmisBoost.value = lerp(1.1, 3.4, sstep(0.18, -0.08, sy)); // BX: neon reads by day too
    this._t -= dt;
    if (this._t > 0 && this._mesh) { this._mesh.visible = true; return; }
    this._t = 0.5;
    // up high (the Peak, a rooftop, the air) the whole skyline lights up: near lots in full, far ones as glowing faces
    const high = p.y > SEA + 60, R = high ? 640 : this.R;
    const lots = w.gen.fxSignLots(p.x, p.z, R);
    // lit floors across the whole skyline once night falls and the camera is up high
    const night = sstep(0.12, -0.06, sy);
    if (high && night > 0.01) { this._glow(w.gen, lots); if (this._gmesh) { this._gmesh.visible = true; this._gmat.uniforms.uEmisBoost.value = night * 2.4; } }
    else if (this._gmesh) this._gmesh.visible = false;
    const near = new Set(w.gen.fxSignLots(p.x, p.z, this.R).map((l) => l.key));
    const keys = lots.map((l) => l.key + (near.has(l.key) ? '' : 'L')).join(';');
    if (keys === this._keys) { if (this._mesh) this._mesh.visible = true; return; }
    // BX perf: new lots are built a few milliseconds at a time; the old signs stay up until the whole set is ready
    const t0 = performance.now(); for (const l of lots) { if (performance.now() - t0 > 2.5) { this._t = 0; if (this._mesh) this._mesh.visible = true; return; } this._lot(w.gen, l.i, l.j, !near.has(l.key)); }
    this._keys = keys;
    const parts = lots.map((l) => this._lot(w.gen, l.i, l.j, !near.has(l.key))).filter((c) => c.n);
    let nv = 0, ni = 0; for (const c of parts) { nv += c.n; ni += c.idx.length; }
    if (this._mesh) { Pipeline.scenes.gbuf.remove(this._mesh); this._mesh.geometry.dispose(); this._mesh = null; }
    if (!nv) return;
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), mat = new Float32Array(nv * 4), tint = new Float32Array(nv * 4), idx = new Uint32Array(ni);
    let ov = 0, oi = 0;
    for (const c of parts) {
      pos.set(c.pos, ov * 3); nrm.set(c.nrm, ov * 3); uv.set(c.uv, ov * 2); mat.set(c.mat, ov * 4); tint.set(c.tint, ov * 4);
      for (let k = 0; k < c.idx.length; k++) idx[oi + k] = c.idx[k] + ov;
      ov += c.n; oi += c.idx.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    this._mesh = new THREE.Mesh(g, this._mat); this._mesh.frustumCulled = true;
    Pipeline.scenes.gbuf.add(this._mesh);
    this.tris = ni / 3;
  },
};
BX.register(Neon);
