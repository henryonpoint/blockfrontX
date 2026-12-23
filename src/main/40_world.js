// ================================================================ world streaming, voxel access and edits
const chunkKey = (cx, cz) => cx + ',' + cz;
const DOOR_DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const LADDER_DIR = [[0, -1], [-1, 0], [0, 1], [1, 0]];
const TORCH_DIR = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
const FULL_BOX = [[0, 0, 0, 1, 1, 1]];
const FAR_N = 384, FAR_STEP = 8;
const FALLING = new Set([B.sand, B.red_sand, B.gravel, B.scree]);

function doorBox(meta) {
  const f = meta & 3, open = (meta & 4) !== 0;
  const side = open ? (f + 3) & 3 : f;
  const t = 0.17;
  const d = DOOR_DIR[side];
  if (d[1] === -1) return [0, 0, 0, 1, 1, t];
  if (d[1] === 1) return [0, 0, 1 - t, 1, 1, 1];
  if (d[0] === 1) return [1 - t, 0, 0, 1, 1, 1];
  return [0, 0, 0, t, 1, 1];
}
function collisionBoxes(id, meta) {
  if (!T_SOLID[id]) return null;
  switch (T_KIND[id]) {
    case KIND.slab: return [[0, 0, 0, 1, 0.5, 1]];
    case KIND.chest: return [[0.06, 0, 0.06, 0.94, 0.875, 0.94]];
    case KIND.door: return [doorBox(meta)];
    case KIND.stairs: { // BX
      const d = BED_DIR[meta & 3], up = (meta & 4) !== 0;
      return [up ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1], [d[0] > 0 ? 0.5 : 0, up ? 0 : 0.5, d[1] > 0 ? 0.5 : 0, d[0] < 0 ? 0.5 : 1, up ? 0.5 : 1, d[1] < 0 ? 0.5 : 1]];
    }
    case KIND.pane: return (meta & 1) ? [[0.44, 0, 0, 0.56, 1, 1]] : [[0, 0, 0.44, 1, 1, 0.56]]; // BX
    case KIND.fence: return [[0.375, 0, 0.375, 0.625, 1.5, 0.625]]; // BX: the post (aabbHits adds the rails from the neighbours)
    case KIND.gate: return (meta & 4) ? [] : (meta & 1) ? [[0.4375, 0, 0, 0.5625, 1.5, 1]] : [[0, 0, 0.4375, 1, 1.5, 0.5625]]; // BX: too tall to jump; open, no box
    case KIND.trapdoor: { // BX
      const d = BED_DIR[meta & 3], t = 0.1875;
      if (!(meta & 4)) return (meta & 8) ? [[0, 1 - t, 0, 1, 1, 1]] : [[0, 0, 0, 1, t, 1]];
      return [[d[0] > 0 ? 1 - t : 0, 0, d[1] > 0 ? 1 - t : 0, d[0] < 0 ? t : 1, 1, d[1] < 0 ? t : 1]];
    }
    default: return id === B.cactus ? [[0.06, 0, 0.06, 0.94, 1, 0.94]] : id === B.bed ? [[0, 0, 0, 1, 0.56, 1]] : FULL_BOX;
  }
}
function pickBoxes(id, meta) {
  switch (T_KIND[id]) {
    case KIND.cross: return id === B.lily_pad ? [[0.1, -0.15, 0.1, 0.9, 0.02, 0.9]] : id === B.pebbles ? [[0.1, 0, 0.1, 0.9, 0.22, 0.9]] : [[0.15, 0, 0.15, 0.85, 0.82, 0.85]];
    case KIND.crystal: return [[0.15, 0, 0.15, 0.85, 0.9, 0.85]];
    case KIND.torch: { const d = TORCH_DIR[meta & 7] || [0, 0]; return (meta & 7) ? [[0.35 - d[0] * 0.32, 0.18, 0.35 - d[1] * 0.32, 0.65 - d[0] * 0.32, 0.85, 0.65 - d[1] * 0.32]] : [[0.38, 0, 0.38, 0.62, 0.68, 0.62]]; }
    case KIND.ladder: { const d = LADDER_DIR[meta & 3]; return [[d[0] > 0 ? 0.82 : 0, 0, d[1] > 0 ? 0.82 : 0, d[0] < 0 ? 0.18 : 1, 1, d[1] < 0 ? 0.18 : 1]]; }
    case KIND.campfire: return [[0.05, 0, 0.05, 0.95, 0.45, 0.95]];
    case KIND.gate: case KIND.fence: return [[0, 0, 0, 1, 1, 1]]; // BX: easy to click, open or shut
    default: return collisionBoxes(id, meta) || FULL_BOX;
  }
}

class World {
  constructor(pool, seed, features) {
    this.pool = pool; this.seed = seed >>> 0; this.features = features || {};
    this.gen = new WorldGen(this.seed, this.features);
    pool.init(this.seed, this.features);
    this.chunks = new Map(); this.edits = new Map(); this.results = []; this._cv = 0; this._lcx = 1e9; this._lcz = 1e9; this._lcv = -1; this._lc = undefined;
    this.genInflight = 0; this.meshInflight = 0; this.lodInflight = 0;
    this.lod = [new Map(), new Map(), new Map()]; // BX: near, middle and far rings
    this.ring = []; this.ringKey = '';
    this.centerX = 1e9; this.centerZ = 1e9;
    this.fluid = new Map(); this.fluidTimer = 0;
    this.listeners = [];
    this.maskData = new Uint8Array(64 * 64);
    this.maskTex = new THREE.DataTexture(this.maskData, 64, 64, THREE.RedFormat, THREE.UnsignedByteType);
    this.maskTex.magFilter = this.maskTex.minFilter = THREE.NearestFilter; this.maskTex.needsUpdate = true;
    this.rainData = new Float32Array(256 * 256);
    this.rainTex = new THREE.DataTexture(this.rainData, 256, 256, THREE.RedFormat, THREE.FloatType);
    this.rainTex.magFilter = this.rainTex.minFilter = THREE.NearestFilter; this.rainTex.needsUpdate = true;
    U.uRainMap.value = this.rainTex;
    this.maskDirty = true; this.rainDirty = true; this.disposed = false;
    this.farData = new Float32Array(FAR_N * FAR_N);
    this.farTex = new THREE.DataTexture(this.farData, FAR_N, FAR_N, THREE.RedFormat, THREE.FloatType);
    this.farTex.magFilter = this.farTex.minFilter = renderer.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter; this.farTex.needsUpdate = true;
    this.farOrigin = null; this.farPending = false;
    U.uFarHeight.value = this.farTex; U.uFarInfo.value.set(0, 0, 1, 0);
    this.lodMats = [WorldMats.lod.clone(), WorldMats.lod.clone(), WorldMats.lod.clone()]; this.lodMats.forEach((m, i) => { m.name = 'lod' + i; });
    for (const [i, m] of this.lodMats.entries()) {
      // the far ring sits a few metres lower, so wherever it overlaps a finer ring the finer surface wins
      m.uniforms = surfUniforms({ uLoadedMask: { value: this.maskTex }, uMaskInfo: { value: V4(0, 0, 64, 1) }, uHole: { value: V4() }, uHoleC: { value: V4() }, uNight: U.uNight, uFade: { value: 1 }, uFarShift: { value: i === 0 ? -0.06 : i === 1 ? -1.6 : -4.5 } });
    }
    this.lodWaterMats = this.lodMats.map((m, i) => {
      const w = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, defines: { LOD_WATER: 1 }, vertexShader: G_WATER_VERT, fragmentShader: G_WATER_FRAG, side: THREE.DoubleSide, uniforms: Object.assign({}, Pipeline.waterMat.uniforms, { uLoadedMask: m.uniforms.uLoadedMask, uMaskInfo: m.uniforms.uMaskInfo, uHole: m.uniforms.uHole, uHoleC: m.uniforms.uHoleC }) });
      if (i >= 1) { w.polygonOffset = true; w.polygonOffsetFactor = 2 * i; w.polygonOffsetUnits = 2 * i; }
      w.name = 'lodWater' + i;
      return w;
    });
    this.sreg = new Map(); // BX perf: render regions (see _buildRegion)
    this.clump = grassClumpGeometry(Q.name === 'ultra' ? 12 : Q.name === 'high' ? 10 : Q.name === 'medium' ? 8 : 6);
  }
  dispose() {
    this.disposed = true;
    for (const c of this.chunks.values()) this._freeMeshes(c);
    this._dropJob();
    for (const reg of this.sreg.values()) this._clearRegion(reg);
    this.sreg.clear();
    for (const m of this.lod) { for (const t of m.values()) this._freeLod(t); m.clear(); }
    this.chunks.clear(); this._cv = (this._cv || 0) + 1; this.maskTex.dispose(); this.rainTex.dispose();
    if (this.bdMesh) { Pipeline.scenes.lod.remove(this.bdMesh); this.bdMesh.geometry.dispose(); this.bdMesh = null; }
  }

  chunk(cx, cz) {
    // BX perf: a one entry cache; voxel queries come in runs within one chunk, and the key string was garbage
    if (cx === this._lcx && cz === this._lcz && this._lcv === this._cv) return this._lc;
    const c = this.chunks.get(chunkKey(cx, cz));
    this._lcx = cx; this._lcz = cz; this._lcv = this._cv; this._lc = c;
    return c;
  }
  getBlock(x, y, z) {
    if (y < 0) return B.bedrock;
    if (y >= WORLD_H) return 0;
    const c = this.chunk(x >> 4, z >> 4);
    if (!c || !c.blocks) return 0;
    return c.blocks[bidx(x & 15, y, z & 15)];
  }
  getId(x, y, z) { return this.getBlock(x, y, z) & 255; }
  isLoaded(x, z) { const c = this.chunk(x >> 4, z >> 4); return !!(c && c.blocks); }
  getLight(x, y, z, out = [0, 0, 0, 1]) {
    const c = this.chunk(x >> 4, z >> 4);
    y = Math.floor(y);
    if (!c || !c.lightVol || y >= c.lightH) { out[0] = 0; out[1] = 0; out[2] = 0; out[3] = c && c.lightVol ? 1 : (y > SEA ? 1 : 0); return out; }
    const o = ((x & 15) + (z & 15) * 16 + Math.max(0, y) * 256) * 4;
    out[0] = c.lightVol[o] / 255; out[1] = c.lightVol[o + 1] / 255; out[2] = c.lightVol[o + 2] / 255; out[3] = c.lightVol[o + 3] / 255;
    return out;
  }
  surfaceY(x, z) {
    for (let y = WORLD_H - 1; y > 0; y--) { const id = this.getId(x, y, z); if (T_SOLID[id] && T_KIND[id] !== KIND.leaves) return y; }
    return SEA;
  }

  setBlock(x, y, z, value, opts = {}) {
    if (y <= 0 || y >= WORLD_H) return false;
    const cx = x >> 4, cz = z >> 4, c = this.chunk(cx, cz);
    if (!c || !c.blocks) return false;
    const i = bidx(x & 15, y, z & 15), old = c.blocks[i];
    if (old === value) return false;
    c.blocks[i] = value;
    if (!opts.transient) {
      let e = this.edits.get(c.key);
      if (!e) this.edits.set(c.key, e = new Map());
      e.set(i, value);
    }
    this._markDirty(cx, cz, true);
    c.editT = performance.now(); // BX perf: recently edited chunks keep their own meshes (see _buildRegion)
    const lx = x & 15, lz = z & 15, a = old & 255, b = value & 255;
    const lightChange = T_OPAQUE[a] !== T_OPAQUE[b] || T_EMIT_ANY(a) || T_EMIT_ANY(b) || T_LIGHT[a] !== T_LIGHT[b];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const touches = (dx === 0 || (dx < 0 ? lx === 0 : lx === 15)) && (dz === 0 || (dz < 0 ? lz === 0 : lz === 15));
      if (touches) this._markDirty(cx + dx, cz + dz, true);
      else if (lightChange) {
        const reach = (dx === 0 ? 0 : dx < 0 ? lx : 15 - lx) + (dz === 0 ? 0 : dz < 0 ? lz : 15 - lz);
        if (reach < 14) this._markDirty(cx + dx, cz + dz, false);
      }
    }
    if (!opts.noPhysics) this._wake(x, y, z);
    return true;
  }
  _markDirty(cx, cz, urgent) {
    const c = this.chunk(cx, cz);
    if (c) { c.dirty = true; if (urgent) c.urgent = true; }
  }
  _wake(x, y, z) {
    for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) this.fluid.set((x + dx) + ',' + (y + dy) + ',' + (z + dz), [x + dx, y + dy, z + dz]);
  }
  // water spreading, falling sand, and plants that lose their footing
  tickPhysics(dt, onFall, onPop) {
    this.fluidTimer += dt;
    if (this.fluidTimer < 0.22 || !this.fluid.size) return;
    this.fluidTimer = 0;
    const batch = [...this.fluid.values()].slice(0, 160);
    for (const [x, y, z] of batch) this.fluid.delete(x + ',' + y + ',' + z);
    for (const [x, y, z] of batch) {
      const v = this.getBlock(x, y, z), id = v & 255;
      if (!this.isLoaded(x, z)) continue;
      const below = this.getId(x, y - 1, z);
      if (FALLING.has(id)) {
        if (below === 0 || below === B.water || T_KIND[below] === KIND.cross) { this.setBlock(x, y, z, 0); onFall(x, y, z, id); }
        continue;
      }
      const kind = T_KIND[id];
      if ((kind === KIND.cross && id !== B.lily_pad && id !== B.kelp && !(id === B.reeds && below === B.reeds)) || kind === KIND.campfire || (kind === KIND.crystal && !((v >> 8) & 1))) {
        if (!T_SOLID[below] && !(id === B.reeds && below === B.water)) { this.setBlock(x, y, z, 0); onPop(x, y, z, id); continue; }
      }
      if (kind === KIND.torch) {
        const d = TORCH_DIR[(v >> 8) & 7] || [0, 0];
        const support = (v >> 8) & 7 ? this.getId(x - d[0], y, z - d[1]) : below;
        if (!T_SOLID[support]) { this.setBlock(x, y, z, 0); onPop(x, y, z, id); continue; }
      }
      if (id === B.lily_pad && below !== B.water) { this.setBlock(x, y, z, 0); onPop(x, y, z, id); continue; }
      if (id === B.water && (v >> 8) > 0) {
        // drain flowing water that lost its feed
        const lvl = v >> 8;
        let fed = this.getId(x, y + 1, z) === B.water;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = this.getBlock(x + dx, y, z + dz); if ((n & 255) === B.water && (n >> 8) < lvl) fed = true; }
        if (!fed) { this.setBlock(x, y, z, 0); continue; }
      }
      if (id === 0 || kind === KIND.cross && id !== B.seagrass && id !== B.kelp && id !== B.reeds && id !== B.lily_pad) {
        let level = 99;
        if (this.getId(x, y + 1, z) === B.water) level = 1;
        let sources = 0;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = this.getBlock(x + dx, y, z + dz);
          if ((n & 255) !== B.water) continue;
          const nl = n >> 8;
          if (nl === 0) sources++;
          const under = this.getId(x + dx, y - 1, z + dz);
          if (under !== 0 || nl === 0) level = Math.min(level, nl + 1);
        }
        if (sources >= 2 && (T_SOLID[below] || below === B.water)) level = 0;
        if (level <= 6) { if (id !== 0) onPop(x, y, z, id); this.setBlock(x, y, z, B.water | (level << 8)); }
      }
    }
  }

  raycast(origin, dir, maxDist, hitFluid = false) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const sx = Math.sign(dir.x), sy = Math.sign(dir.y), sz = Math.sign(dir.z);
    const tdx = sx ? Math.abs(1 / dir.x) : 1e9, tdy = sy ? Math.abs(1 / dir.y) : 1e9, tdz = sz ? Math.abs(1 / dir.z) : 1e9;
    let tx = sx > 0 ? (x + 1 - origin.x) * tdx : sx < 0 ? (origin.x - x) * tdx : 1e9;
    let ty = sy > 0 ? (y + 1 - origin.y) * tdy : sy < 0 ? (origin.y - y) * tdy : 1e9;
    let tz = sz > 0 ? (z + 1 - origin.z) * tdz : sz < 0 ? (origin.z - z) * tdz : 1e9;
    let t = 0;
    for (let i = 0; i < 128 && t <= maxDist; i++) {
      const v = this.getBlock(x, y, z), id = v & 255;
      if (id !== 0 && (hitFluid || (id !== B.water && id !== B.lava))) {
        let best = null;
        for (const b of pickBoxes(id, v >> 8)) {
          const h = rayBox(origin, dir, x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]);
          if (h && h.t <= maxDist && (!best || h.t < best.t)) best = h;
        }
        if (best) return { x, y, z, id, meta: v >> 8, t: best.t, nx: best.nx, ny: best.ny, nz: best.nz, px: origin.x + dir.x * best.t, py: origin.y + dir.y * best.t, pz: origin.z + dir.z * best.t };
      }
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; } else if (ty < tz) { y += sy; t = ty; ty += tdy; } else { z += sz; t = tz; tz += tdz; }
    }
    return null;
  }

  // ---------------------------------------------------------------- streaming
  update(px, pz, viewDist, dirx = 0, dirz = 1) {
    // BX: ground speed over the last half second; in fast flight the distant rings come before voxel chunks
    const now = performance.now();
    if (!this._spT || now - this._spT > 500) {
      if (this._spT) { const dt = (now - this._spT) / 1000; this._vx = (px - this._spX) / dt; this._vz = (pz - this._spZ) / dt; this.fastSpeed = Math.hypot(this._vx, this._vz); }
      this._spT = now; this._spX = px; this._spZ = pz;
    }
    const ccx = Math.floor(px / 16), ccz = Math.floor(pz / 16);
    const key = ccx + ',' + ccz + ',' + viewDist;
    if (key !== this.ringKey) {
      this.ringKey = key; this.centerX = ccx; this.centerZ = ccz; this.viewDist = viewDist;
      this.ring = [];
      const R = viewDist + 1;
      for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) {
        const d = Math.hypot(dx, dz);
        if (d <= R + 1.45) this.ring.push({ dx, dz, d, k: chunkKey(ccx + dx, ccz + dz) }); // BX: key cached while the centre holds
      }
      this.ring.sort((a, b) => a.d - b.d);
      this._unload();
      this.maskDirty = true; this.rainDirty = true;
    }
    const maxGen = this.pool.workers.length + 2, maxMesh = this.pool.workers.length + 1;
    let missing = 0;
    for (const r of this.ring) {
      const cx = ccx + r.dx, cz = ccz + r.dz, k = r.k;
      let c = this.chunks.get(k);
      const behind = r.d > 2 && (r.dx * dirx + r.dz * dirz) / r.d < -0.2 ? r.d * 0.8 : 0;
      if (!c) {
        if (this.genInflight >= maxGen) continue;
        c = { cx, cz, key: k, blocks: null, meshed: false, dirty: false, urgent: false, pending: false, meshes: [], lights: [], entities: [], heightmap: null, lightVol: null, lightH: 0, version: 0, grass: null };
        this.chunks.set(k, c); this._cv++;
        this._requestGen(c, r.d + behind);
      }
    }
    // meshing: urgent rebuilds first, then nearest
    let tries = 0; // BX perf: chunks still waiting for a neighbour are only looked at near the front of the queue
    for (const r of this.ring) {
      if (r.d > viewDist + 0.5) continue;
      const c = this.chunks.get(r.k);
      if (!c || !c.blocks) { missing++; continue; }
      if (c.meshed && !c.dirty) continue;
      if (!c.meshed) missing++;
      if (c.pending) continue;
      if ((this.meshInflight >= maxMesh || this.results.length > 24) && !c.urgent) continue;
      if (tries > 40 && !c.urgent) continue;
      const nb = this._neighbors(c);
      if (!nb) { tries++; continue; }
      const behind = r.d > 2 && (r.dx * dirx + r.dz * dirz) / r.d < -0.2 ? r.d * 0.8 : 0;
      this._requestMesh(c, nb, c.urgent ? -100 + r.d : 100 + r.d + behind);
    }
    this.missing = missing;
    this._ldx = dirx; this._ldz = dirz; // BX: far rings ahead of the view load first
    this._updateLOD(px, pz, viewDist);
    this._updateFar(px, pz);
    this._updateBackdrop(px, pz);
  }
  _neighbors(c) {
    const nb = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const n = this.chunk(c.cx + dx, c.cz + dz);
      if (!n || !n.blocks) return null;
      nb.push(n.blocks);
    }
    return nb;
  }
  _requestGen(c, priority) {
    this.genInflight++;
    this.pool.run({ type: 'gen', cx: c.cx, cz: c.cz }, 200 + priority).then((r) => {
      this.genInflight--;
      if (this.disposed || this.chunks.get(c.key) !== c) return;
      c.blocks = r.blocks; c.biomes = r.biomes;
      const e = this.edits.get(c.key);
      if (e) for (const [i, v] of e) c.blocks[i] = v;
    }).catch(() => { this.genInflight--; });
  }
  _requestMesh(c, nb, priority) {
    c.pending = true; c.dirty = false; const urgent = c.urgent; c.urgent = false;
    this.meshInflight++;
    this.pool.run({ type: 'mesh', cx: c.cx, cz: c.cz, nb, opts: { grass: Q.grass, leafCards: Q.leafCards } }, priority).then((r) => {
      this.meshInflight--;
      if (this.disposed || this.chunks.get(c.key) !== c) return;
      // a chunk stays pending until its mesh is actually uploaded, so it is not requested twice
      if (urgent) { c.pending = false; this._applyMesh(c, r); } else this.results.push([c, r]);
    }).catch(() => { this.meshInflight--; c.pending = false; });
  }
  applyPending(budget) {
    // BX perf: about 40 thousand vertices of new chunks per frame at most (always at least one chunk), so a run of heavy
    // forest or city chunks does not arrive in one long frame
    let n = 0, v = 0;
    while (this.results.length && n < budget && (n === 0 || v < 40000 || budget > 8)) {
      const [c, r] = this.results.shift();
      if (this.chunks.get(c.key) === c) { c.pending = false; this._applyMesh(c, r); n++; for (const k of ['opaque', 'deep', 'cutout', 'water', 'glass']) if (r[k]) v += r[k].n; }
    }
    if (this.maskDirty) this._updateMask();
    if (this.rainDirty) this._updateRain();
  }
  _freeMeshes(c) {
    for (const m of c.meshes) { m.parent && m.parent.remove(m); if (m.geometry && !m.userData.shared) { m.geometry.index = null; m.geometry.dispose(); } }
    if (c.region) this._leaveRegion(c);
    c.meshes = []; c.grass = null; c.deep = null; c.parts = null;
    if (this.onEntities) this.onEntities(c, []);
  }
  _applyMesh(c, r) {
    this._freeMeshes(c);
    const S = Pipeline.scenes, ox = c.cx * 16, oz = c.cz * 16;
    const add = (geo, mat, scene, shared) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(ox, 0, oz); m.matrixAutoUpdate = false; m.updateMatrix(); m.matrixWorld.copy(m.matrix); m.matrixWorldAutoUpdate = false;
      if (shared) m.userData.shared = true;
      scene.add(m); c.meshes.push(m);
      return m;
    };
    const setBounds = (geo, minY, maxY, pad = 1.2) => {
      geo.boundingBox = new THREE.Box3(V3(-pad, minY - pad, -pad), V3(16 + pad, maxY + pad, 16 + pad));
      geo.boundingSphere = new THREE.Sphere(); geo.boundingBox.getBoundingSphere(geo.boundingSphere);
    };
    const P = c.parts = {};
    if (r.opaque) { const g = voxelGeometry(r.opaque); setBounds(g, r.opaque.minY, r.opaque.maxY); const m = add(g, WorldMats.terrain, S.gbuf); m.renderOrder = 1; P.opaque = { g, meshes: [m, add(g, WorldMats.shadowOpaque, S.shadow, true)] }; }
    // BX perf: cave interiors no sky light reaches: no sun shadow, drawn only when the camera can see them (updateGrass)
    if (r.deep) { const g = voxelGeometry(r.deep); setBounds(g, r.deep.minY, r.deep.maxY); const m = add(g, WorldMats.terrain, S.gbuf); m.renderOrder = 1; m.visible = false; c.deep = { mesh: m, maxY: r.deep.maxY }; }
    if (r.cutout) { const g = voxelGeometry(r.cutout); setBounds(g, r.cutout.minY, r.cutout.maxY); const m = add(g, WorldMats.cutout, S.gbuf); m.renderOrder = 2; P.cutout = { g, meshes: [m, add(g, WorldMats.shadowCutout, S.shadow, true)] }; }
    if (r.water) { const g = voxelGeometry(r.water); setBounds(g, r.water.minY, r.water.maxY); P.water = { g, meshes: [add(g, Pipeline.waterMat, S.water)] }; }
    if (r.glass) { const g = voxelGeometry(r.glass); setBounds(g, r.glass.minY, r.glass.maxY); P.glass = { g, meshes: [add(g, Pipeline.glassMat, S.glass)] }; }
    if (r.grass) {
      const g = new THREE.InstancedBufferGeometry();
      const k = this.clump;
      g.setAttribute('position', k.pos); g.setAttribute('aBlade', k.blade); g.setAttribute('aSide', k.side); g.setIndex(k.index);
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(this._localise(r.grass.ipos, ox, oz), 4));
      g.setAttribute('iTint', new THREE.InstancedBufferAttribute(r.grass.itint, 4, true));
      g.setAttribute('iLight', new THREE.InstancedBufferAttribute(r.grass.ilight, 4, true));
      g.instanceCount = r.grass.n;
      setBounds(g, r.grass.minY, r.grass.maxY);
      const m = add(g, WorldMats.grass, S.gbuf); m.renderOrder = 3;
      const sm = add(g, WorldMats.shadowGrass, S.shadowNear, true);
      c.grass = { geo: g, n: r.grass.n, mesh: m, shadow: sm };
    }
    c.lights = r.lights; c.entities = r.entities; c.heightmap = r.heightmap; c.lightVol = r.lightVol; c.lightH = r.lightH;
    c.meshed = true; c.version++;
    this._regionTouch(c);
    this.maskDirty = true; this.rainDirty = true;
    if (this.onEntities) this.onEntities(c, r.entities);
  }
  _localise(ipos, ox, oz) {
    // grass instances arrive in chunk space already; copy so the transferable can be released
    return ipos;
  }
  updateGrass(camPos) {
    // BX perf: grass and cave visibility change slowly: every third frame is plenty
    this._gf = (this._gf || 0) + 1; if (!DEMO && this._gf % 3 && this._gf > 3) { this.updateRegions(); return; }
    // thin distant chunks by drawing a prefix of the shuffled instance list
    const D = Q.grassDist;
    for (const c of this.chunks.values()) {
      if (!c.grass) continue;
      const dx = Math.max(c.cx * 16 - camPos.x, 0, camPos.x - c.cx * 16 - 16), dz = Math.max(c.cz * 16 - camPos.z, 0, camPos.z - c.cz * 16 - 16);
      const d = Math.hypot(dx, dz);
      const vis = d < D * 1.02;
      c.grass.mesh.visible = vis; c.grass.shadow.visible = d < 20;
      if (vis) c.grass.geo.instanceCount = Math.ceil(c.grass.n * clamp(1.25 - d / D, 0.18, 1));
    }
    this.updateDeep(camPos);
    this.updateRegions();
  }
  // ---------------------------------------------------------------- BX perf: render regions
  // Every chunk would cost a draw call per pass (opaque, leaves, water, glass, and each shadow cascade). Settled chunks
  // are merged, 4 by 4, into one mesh per region and kind, so a 64 m square costs one call where it cost up to 16.
  // A merged chunk frees its own GPU buffers. When a member changes (an edit, a remesh, leaving the view radius) its
  // range is cut out of the region at once (draw groups, no copying) and it draws on its own until the region is
  // rebuilt; chunks edited in the last 15 s stay on their own, so fights do not keep rebuilding regions.
  _regionTouch(c) {
    if (DEMO) return;
    const k = (c.cx >> 2) + ',' + (c.cz >> 2);
    let reg = this.sreg.get(k);
    if (!reg) this.sreg.set(k, reg = { k, rx: c.cx >> 2, rz: c.cz >> 2, kinds: {}, members: [], dirtyT: 0 });
    reg.dirtyT = reg.dirtyT || performance.now();
  }
  updateRegions() {
    if (DEMO || !this.sreg.size) return;
    const now = performance.now();
    // a build in progress copies a slice per frame, so no single frame pays for a whole region
    if (this._job) { this._stepJob(now); return; }
    let pick = null, pickAge = 1100;
    for (const reg of this.sreg.values()) if (reg.dirtyT && now - reg.dirtyT > pickAge && (now - reg.dirtyT > 6000 || this._regionReady(reg))) { pickAge = now - reg.dirtyT; pick = reg; }
    if (pick) { this._startJob(pick, now); if (this._job) this._stepJob(now); }
  }
  // a region is built once every chunk of it inside the view radius is meshed, so streaming does not rebuild it
  // (and upload it again) for every chunk that arrives
  _regionReady(reg) {
    for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) {
      const cx = reg.rx * 4 + dx, cz = reg.rz * 4 + dz, ddx = cx - this.centerX, ddz = cz - this.centerZ;
      if (ddx * ddx + ddz * ddz > (this.viewDist + 0.5) ** 2) continue;
      const c = this.chunk(cx, cz);
      if (!c || !c.meshed || c.pending || c.dirty) return false;
    }
    return true;
  }
  _regionOk(c, now) { return c.meshed && c.parts && !c.dirty && !c.pending && this._inView(c) && !(c.editT && now - c.editT < 15000); }
  _leaveRegion(c) {
    const reg = c.region; c.region = null;
    if (!reg) return;
    for (const K of Object.values(reg.kinds)) {
      const e = K.members.get(c);
      if (e && !e.hidden) { e.hidden = true; this._regionGroups(K); }
    }
    reg.dirtyT = reg.dirtyT || performance.now();
  }
  _regionGroups(K) {
    const g = K.geo; g.clearGroups();
    let run = -1, end = 0, any = false;
    for (const e of K.order) {
      if (e.hidden) { if (run >= 0) { g.addGroup(run, end - run, 0); run = -1; } continue; }
      if (run < 0) run = e.start; end = e.start + e.count; any = true;
    }
    if (run >= 0) g.addGroup(run, end - run, 0);
    for (const m of K.meshes) m.visible = any;
  }
  _clearRegion(reg) {
    for (const K of Object.values(reg.kinds)) { for (const m of K.meshes) m.parent && m.parent.remove(m); K.geo.index = null; K.geo.dispose(); }
    reg.kinds = {};
    for (const c of reg.members) if (c.region === reg) { c.region = null; this._soloShow(c); }
    reg.members = [];
  }
  _soloShow(c) {
    if (!c.parts) return;
    const vis = this._inView(c);
    for (const P of Object.values(c.parts)) for (const m of P.meshes) m.visible = vis;
  }
  _buildRegion(reg, now) { this._startJob(reg, now); while (this._job) this._stepJob(now, 1e9); } // whole build at once (tests)
  _startJob(reg, now) {
    reg.dirtyT = 0;
    const list = [];
    for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) { const c = this.chunk(reg.rx * 4 + dx, reg.rz * 4 + dz); if (c && this._regionOk(c, now)) list.push(c); }
    if (list.length < 2) { this._clearRegion(reg); if (!this._regionHasChunks(reg)) this.sreg.delete(reg.k); return; }
    const kinds = [];
    for (const kind of ['opaque', 'cutout', 'water', 'glass']) {
      let verts = 0, minY = 1e9, maxY = -1e9;
      const mem = [];
      for (const c of list) { const P = c.parts[kind]; if (!P) continue; mem.push([c, P]); verts += P.g.attributes.position.count; minY = Math.min(minY, P.g.boundingBox.min.y); maxY = Math.max(maxY, P.g.boundingBox.max.y); }
      if (!mem.length) continue;
      kinds.push({ kind, mem, verts, minY, maxY, arrs: REGION_ATTR.map(([, T, n]) => new T(verts * n)), mi: 0, v0: 0, entries: [] });
    }
    this._job = { reg, list: list.map((c) => [c, c.parts]), kinds, ki: 0 };
  }
  _stepJob(now, budget = 48000) {
    const J = this._job, reg = J.reg;
    // a member that changed since the job started (remesh, edit, left the view) restarts the region later
    for (const [c, parts] of J.list) if (c.parts !== parts || !this._regionOk(c, now) || this.chunks.get(c.key) !== c) { this._dropJob(); reg.dirtyT = now; return; }
    let left = budget;
    while (J.ki < J.kinds.length && left > 0) {
      const K = J.kinds[J.ki];
      while (K.mi < K.mem.length && left > 0) {
        const [c, P] = K.mem[K.mi], src = P.g, n = src.attributes.position.count, ox = (c.cx - reg.rx * 4) * 16, oz = (c.cz - reg.rz * 4) * 16;
        for (let a = 0; a < REGION_ATTR.length; a++) {
          const [name, , w] = REGION_ATTR[a], sa = src.attributes[name].array, da = K.arrs[a];
          if (a === 0) { for (let i = 0, o = K.v0 * 3; i < n * 3; i += 3, o += 3) { da[o] = sa[i] + ox; da[o + 1] = sa[i + 1]; da[o + 2] = sa[i + 2] + oz; } }
          else da.set(sa.subarray(0, n * w), K.v0 * w);
        }
        const bb = src.boundingBox; K.entries.push({ c, start: K.v0 / 4 * 6, count: n / 4 * 6, hidden: false, box: new THREE.Box3(V3(c.cx * 16 - 1.2, bb.min.y, c.cz * 16 - 1.2), V3(c.cx * 16 + 17.2, bb.max.y, c.cz * 16 + 17.2)) });
        K.v0 += n; K.mi++; left -= n;
      }
      if (K.mi >= K.mem.length) J.ki++;
    }
    if (J.ki < J.kinds.length) return;
    // BX perf: send the new buffers to the GPU one vertex attribute per frame, through a mesh that draws nothing, so the
    // swap below has nothing left to upload (a dense city block is 20 MB: a visible hitch in one frame)
    if (budget < 1e9 && J.kinds.length) {
      J.wi = J.wi || 0;
      while (J.wi < J.kinds.length) {
        const KJ = J.kinds[J.wi];
        if (!KJ.geo) {
          KJ.geo = this._regionGeo(KJ); KJ.rest = REGION_ATTR.map(([name]) => [name, KJ.geo.attributes[name]]); for (const [name] of KJ.rest) KJ.geo.deleteAttribute(name);
          if (J.warm && J.warm.parent) J.warm.parent.remove(J.warm);
          J.warm = new THREE.Mesh(KJ.geo, [WorldMats.terrain]); J.warm.frustumCulled = false; J.warm.matrixAutoUpdate = false; J.warm.matrixWorldAutoUpdate = false; Pipeline.scenes.gbuf.add(J.warm);
        }
        let sent = 0; while (KJ.rest.length && (sent === 0 || sent + KJ.rest[0][1].array.byteLength < 1.5e6)) { const [name, a] = KJ.rest.shift(); KJ.geo.setAttribute(name, a); sent += a.array.byteLength; }
        if (sent) return;
        J.wi++;
      }
      if (J.warm) { J.warm.parent && J.warm.parent.remove(J.warm); J.warm = null; }
    }
    // every slice copied: swap the region over in one go
    this._job = null;
    this._clearRegion(reg);
    if (!World.regionMat) World.regionMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: G_SHADOW_FRAG, side: THREE.DoubleSide, colorWrite: false, name: 'shadowRegion' });
    const S = Pipeline.scenes;
    const PASSES = {
      opaque: [[WorldMats.terrain, S.gbuf, 1], [World.regionMat, S.shadow, 0]],
      cutout: [[WorldMats.cutout, S.gbuf, 2], [WorldMats.shadowCutout, S.shadow, 0]],
      water: [[Pipeline.waterMat, S.water, 0]],
      glass: [[Pipeline.glassMat, S.glass, 0]],
    };
    for (const KJ of J.kinds) {
      const g = KJ.geo || this._regionGeo(KJ);
      const K = { geo: g, meshes: [], members: new Map(), order: KJ.entries, box: new THREE.Box3(V3(reg.rx * 64 - 1.2, KJ.minY, reg.rz * 64 - 1.2), V3(reg.rx * 64 + 65.2, KJ.maxY, reg.rz * 64 + 65.2)) };
      for (const e of KJ.entries) K.members.set(e.c, e);
      for (const [mat, scene, order] of PASSES[KJ.kind]) {
        const m = new THREE.Mesh(g, [mat]);
        m.position.set(reg.rx * 64, 0, reg.rz * 64); m.matrixAutoUpdate = false; m.updateMatrix(); m.matrixWorld.copy(m.matrix); m.matrixWorldAutoUpdate = false; m.renderOrder = order;
        scene.add(m); K.meshes.push(m);
      }
      this._regionGroups(K);
      reg.kinds[KJ.kind] = K;
      // the members' own meshes hide and give back their GPU buffers (the arrays stay for a later solo draw)
      for (const [, P] of KJ.mem) { for (const m of P.meshes) m.visible = false; const idx = P.g.index; P.g.index = null; P.g.dispose(); P.g.index = idx; }
    }
    for (const [c] of J.list) {
      // a chunk is a member when every one of its kinds went into the region; otherwise it stays solo
      const all = Object.keys(c.parts).every((k) => reg.kinds[k] && reg.kinds[k].members.has(c));
      if (all) { c.region = reg; reg.members.push(c); }
      else { for (const K of Object.values(reg.kinds)) { const e = K.members.get(c); if (e) { e.hidden = true; this._regionGroups(K); } } this._soloShow(c); }
    }
  }
  _regionGeo(KJ) {
    const g = new THREE.BufferGeometry();
    REGION_ATTR.forEach(([name, , n], a) => g.setAttribute(name, new THREE.BufferAttribute(KJ.arrs[a], n, name === 'aNrm' || name === 'aLight' || name === 'aTint')));
    g.setIndex(quadIndex(KJ.verts / 4)); g.setDrawRange(0, KJ.verts / 4 * 6);
    g.boundingBox = new THREE.Box3(V3(-1.2, KJ.minY, -1.2), V3(65.2, KJ.maxY, 65.2)); g.boundingSphere = new THREE.Sphere(); g.boundingBox.getBoundingSphere(g.boundingSphere);
    return g;
  }
  _dropJob() { const J = this._job; this._job = null; if (!J) return; if (J.warm && J.warm.parent) J.warm.parent.remove(J.warm); for (const K of J.kinds) if (K.geo) { K.geo.index = null; K.geo.dispose(); } }
  // ---------------------------------------------------------------- BX perf: skip what a view cannot see
  // Regions and distant tiles are big, so parts of them lie off screen, and most of a region lies outside a small shadow
  // cascade. Before each pass the draw ranges are cut down to the chunks (or 32 to 256 m blocks) the view touches.
  // Close to the camera the chunks also draw nearest first, so the costly ground shading behind them is skipped.
  cullRegions(fr, kinds, cam) {
    if (DEMO) return;
    for (const reg of this.sreg.values()) for (const kind of kinds) {
      const K = reg.kinds[kind]; if (!K || !fr.intersectsBox(K.box)) continue;
      const g = K.geo; g.clearGroups();
      const near = cam && K.box.distanceToPoint(cam) < 24;
      if (near) {
        const L = this._cl || (this._cl = []); L.length = 0;
        for (const e of K.order) if (!e.hidden && fr.intersectsBox(e.box)) { e.d = e.box.distanceToPoint(cam); L.push(e); }
        L.sort((a, b) => a.d - b.d);
        for (const e of L) g.addGroup(e.start, e.count, 0);
        continue;
      }
      let run = -1, end = 0;
      for (const e of K.order) {
        if (!e.hidden && fr.intersectsBox(e.box)) { if (run < 0) run = e.start; end = e.start + e.count; }
        else if (run >= 0) { g.addGroup(run, end - run, 0); run = -1; }
      }
      if (run >= 0) g.addGroup(run, end - run, 0);
    }
  }
  cullLod(fr) {
    for (let li = 0; li < 3; li++) for (const t of this.lod[li].values()) {
      const m = t.mesh; if (!m || !m.visible || !t.blocks) continue;
      const g = m.geometry; if (!fr.intersectsSphere(_cullS.copy(g.boundingSphere).applyMatrix4(m.matrixWorld))) continue;
      g.clearGroups();
      const bl = t.blocks, bs = t.blockSize, nb = Math.round(t.size / bs), ox = t.ax * t.size, oz = t.az * t.size; let run = -1, end = 0;
      for (let b = 0; b < nb * nb; b++) {
        const n = bl[b * 4 + 1]; if (!n) continue;
        const s = bl[b * 4]; let vis = !(t.hid && t.hid[b]);
        if (vis) { const x = ox + (b % nb) * bs, z = oz + Math.floor(b / nb) * bs; _cullB.min.set(x - 8, bl[b * 4 + 2] - 1, z - 8); _cullB.max.set(x + bs + 8, bl[b * 4 + 3] + 1, z + bs + 8); vis = fr.intersectsBox(_cullB); }
        // a short gap costs less to draw than another draw call
        if (vis) { if (run >= 0 && s - end > 300) { g.addGroup(run * 6, (end - run) * 6, 0); run = -1; } if (run < 0) run = s; end = s + n; }
      }
      if (run >= 0) g.addGroup(run * 6, (end - run) * 6, 0);
    }
  }
  _regionHasChunks(reg) {
    for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) if (this.chunk(reg.rx * 4 + dx, reg.rz * 4 + dz)) return true;
    return false;
  }
  // BX perf: cave interior meshes show when the camera is underground or in a dark interior, when it is within 44 m
  // of the chunk, or when it is not well above the deepest-reaching faces. Seen from the street or the sky they are
  // hidden behind the ground anyway, so the GPU skips them.
  updateDeep(camPos) {
    const L = this.getLight(Math.floor(camPos.x), camPos.y, Math.floor(camPos.z), this._dl || (this._dl = [0, 0, 0, 1]));
    const under = DEMO || L[3] < 0.86 || camPos.y < this.roofAt(camPos.x, camPos.z) - 1.5;
    const R2 = (this.viewDist + 0.5) ** 2;
    let shown = 0;
    for (const c of this.chunks.values()) {
      if (!c.deep) continue;
      const dx = c.cx - this.centerX, dz = c.cz - this.centerZ;
      let vis = dx * dx + dz * dz <= R2;
      if (vis) {
        const ex = Math.max(c.cx * 16 - camPos.x, 0, camPos.x - c.cx * 16 - 16), ez = Math.max(c.cz * 16 - camPos.z, 0, camPos.z - c.cz * 16 - 16), e2 = ex * ex + ez * ez;
        // underground or indoors the view is closed in: 96 m of caves around the camera is plenty
        vis = under && !DEMO ? e2 < 96 * 96 : under || e2 < 44 * 44 || camPos.y < c.deep.maxY + 6;
      }
      c.deep.mesh.visible = vis; if (vis) shown++;
    }
    this.deepShown = shown;
  }
  _unload() {
    const R = (this.viewDist || 8) + 3.5;
    for (const [k, c] of this.chunks) {
      const dx = c.cx - this.centerX, dz = c.cz - this.centerZ;
      if (dx * dx + dz * dz > R * R) { this._freeMeshes(c); this.chunks.delete(k); this._cv++; }
    }
  }
  _updateMask() {
    this.maskDirty = false;
    const ox = this.centerX - 32, oz = this.centerZ - 32;
    this.maskData.fill(0);
    const R2 = (this.viewDist + 0.5) ** 2;
    for (const c of this.chunks.values()) {
      const i = c.cx - ox, j = c.cz - oz, dx = c.cx - this.centerX, dz = c.cz - this.centerZ;
      if (c.meshed && i >= 0 && j >= 0 && i < 64 && j < 64 && dx * dx + dz * dz <= R2) this.maskData[j * 64 + i] = 255;
    }
    // draw voxel chunks only inside the radius so the film is independent of what happens to be cached
    for (const c of this.chunks.values()) {
      if (!c.meshed) continue;
      const dx = c.cx - this.centerX, dz = c.cz - this.centerZ, vis = dx * dx + dz * dz <= R2;
      for (const m of c.meshes) if ((!c.grass || (m !== c.grass.mesh && m !== c.grass.shadow)) && !(c.deep && m === c.deep.mesh)) m.visible = vis;
      if (c.region) { if (vis) { for (const P of Object.values(c.parts)) for (const m of P.meshes) m.visible = false; } else this._leaveRegion(c); }
      else if (c.parts && vis && !c.dirty && !c.pending && (!c.editT || performance.now() - c.editT > 15000)) this._regionTouch(c);
      if (c.grass && !vis) { c.grass.mesh.visible = false; c.grass.shadow.visible = false; }
    }
    this.maskTex.needsUpdate = true;
    for (const m of this.lodMats) m.uniforms.uMaskInfo.value.set(ox, oz, 64, 1);
    this._lodCull();
  }
  // BX perf: a distant terrain tile whose every fragment the shader would discard (all of it lies over loaded voxel
  // chunks, or inside the finer ring) is not drawn at all. One cell of margin covers the shader's normal offset.
  _lodCull() {
    if (!this.lod) return;
    const ox = this.centerX - 32, oz = this.centerZ - 32, M = this.maskData;
    const hole = this.lodMats[1].uniforms.uHole.value, hc = this.lodMats[2].uniforms.uHoleC.value;
    const sizes = [128, 512, 2048];
    for (let li = 0; li < 3; li++) {
      const size = sizes[li];
      for (const [key, t] of this.lod[li]) {
        if (!t.mesh && !t.water) continue;
        const [ax, az] = key.split(',').map(Number);
        const x0 = ax * size - 1, z0 = az * size - 1, x1 = (ax + 1) * size + 1, z1 = (az + 1) * size + 1;
        let covered = li === 1 && hole.z > hole.x && x0 > hole.x && z0 > hole.y && x1 < hole.z && z1 < hole.w;
        if (li === 2 && hc.w > 0.5) { const r2 = hc.z * hc.z; covered = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].every(([x, z]) => (x - hc.x) ** 2 + (z - hc.y) ** 2 < r2); }
        if (!covered && size <= 256) {
          covered = true;
          const c0x = Math.floor(x0 / 16) - ox, c1x = Math.floor(x1 / 16) - ox, c0z = Math.floor(z0 / 16) - oz, c1z = Math.floor(z1 / 16) - oz;
          if (c0x < 0 || c0z < 0 || c1x > 63 || c1z > 63) covered = false;
          for (let j = c0z; j <= c1z && covered; j++) for (let i = c0x; i <= c1x; i++) if (!M[j * 64 + i]) { covered = false; break; }
        }
        if (t.mesh) t.mesh.visible = !covered;
        if (t.blocks && !covered) {
          // the same test per block, with a margin for trees that reach over the block's edge
          const bs = t.blockSize, nb = Math.round(size / bs), hid = t.hid || (t.hid = new Uint8Array(nb * nb));
          for (let b = 0; b < nb * nb; b++) {
            const bx0 = ax * size + (b % nb) * bs - 7, bz0 = az * size + Math.floor(b / nb) * bs - 7, bx1 = bx0 + bs + 14, bz1 = bz0 + bs + 14;
            let h = li === 1 && hole.z > hole.x && bx0 > hole.x && bz0 > hole.y && bx1 < hole.z && bz1 < hole.w;
            if (li === 2 && hc.w > 0.5) { const r2 = hc.z * hc.z, q = (x, z) => (x - hc.x) ** 2 + (z - hc.y) ** 2 < r2; h = q(bx0, bz0) && q(bx1, bz0) && q(bx0, bz1) && q(bx1, bz1); }
            if (!h && li < 2) { const i0 = Math.floor(bx0 / 16) - ox, i1 = Math.floor(bx1 / 16) - ox, j0 = Math.floor(bz0 / 16) - oz, j1 = Math.floor(bz1 / 16) - oz; h = i0 >= 0 && j0 >= 0 && i1 < 64 && j1 < 64; for (let j = j0; j <= j1 && h; j++) for (let i = i0; i <= i1; i++) if (!M[j * 64 + i]) { h = false; break; } }
            hid[b] = h ? 1 : 0;
          }
        }
        if (t.water) t.water.visible = !covered;
      }
    }
  }
  _updateRain() {
    this.rainDirty = false;
    const ox = (this.centerX - 8) * 16, oz = (this.centerZ - 8) * 16;
    this.rainData.fill(0);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      const c = this.chunk(this.centerX - 8 + i, this.centerZ - 8 + j);
      if (!c || !c.heightmap) continue;
      const hm = c.heightmap, rd = this.rainData; // BX perf: plain copy, no subarray views (they were garbage)
      for (let z = 0; z < 16; z++) { const o = (j * 16 + z) * 256 + i * 16, h0 = z * 16; for (let x = 0; x < 16; x++) rd[o + x] = hm[h0 + x]; }
    }
    this.rainTex.needsUpdate = true;
    U.uRainMapInfo.value.set(ox, oz, 256, 0);
  }
  roofAt(x, z) {
    const c = this.chunk(Math.floor(x) >> 4, Math.floor(z) >> 4);
    if (!c || !c.heightmap) return 0;
    return c.heightmap[(Math.floor(z) & 15) * 16 + (Math.floor(x) & 15)];
  }

  // coarse height field for mountain-scale sun shadows
  _updateFar(px, pz) {
    if (this.farPending) return;
    const snap = 256, ext = FAR_N * FAR_STEP;
    const x0 = Math.round(px / snap) * snap - ext / 2, z0 = Math.round(pz / snap) * snap - ext / 2;
    if (this.farOrigin && this.farOrigin[0] === x0 && this.farOrigin[1] === z0) return;
    this.farPending = true;
    const strips = 8, jobs = [];
    for (let s = 0; s < strips; s++) {
      const row0 = Math.floor((s * FAR_N) / strips), row1 = Math.floor(((s + 1) * FAR_N) / strips);
      jobs.push(this.pool.run({ type: 'heights', x0, z0, step: FAR_STEP, n: FAR_N, row0, row1 }, 120).then((r) => [row0, r.data]));
    }
    Promise.all(jobs).then((parts) => {
      this.farPending = false;
      if (this.disposed) return;
      for (const [row0, d] of parts) this.farData.set(d, row0 * FAR_N);
      this.farTex.needsUpdate = true; this.farOrigin = [x0, z0];
      U.uFarInfo.value.set(x0, z0, ext, 1);
    }).catch(() => { this.farPending = false; });
  }

  // ---------------------------------------------------------------- BX: backdrop
  // A coarse coloured height field, 4 km square at 32 m, built from the world map samples. It sits a few metres
  // below the real ground, so wherever a ring tile or chunk is not built yet (fast flight, a fresh teleport) the
  // view shows terrain and water at the right height and colour instead of an empty void. It is cut away over
  // loaded voxel chunks, so it never shows in caves.
  _updateBackdrop(px, pz) {
    if (this.bdPending || !Materials.avg.length) return;
    // 32 m samples are plenty for a fallback that the rings cover a moment later, and keep the worker cost small
    const step = 32, n = 128, ext = step * n, snap = 512;
    const cx = Math.round(px / snap) * snap, cz = Math.round(pz / snap) * snap;
    if (this.bdCenter && Math.abs(cx - this.bdCenter[0]) <= 1280 && Math.abs(cz - this.bdCenter[1]) <= 1280) return;
    this.bdPending = true;
    const x0 = cx - ext / 2, z0 = cz - ext / 2, T = 64, jobs = [];
    for (let tj = 0; tj < n / T; tj++) for (let ti = 0; ti < n / T; ti++) {
      // nearer tiles first, ahead of the voxel chunks when flying fast
      const d = Math.hypot((ti + 0.5) * T * step + x0 - px, (tj + 0.5) * T * step + z0 - pz);
      jobs.push(this.pool.run({ type: 'map', x0: x0 + ti * T * step, z0: z0 + tj * T * step, step, n: T, colors: Materials.avg }, (!this.bdMesh ? 55 : this.fastSpeed > 35 ? 100 : 140) + d / 60).then((r) => [ti, tj, r]));
    }
    Promise.all(jobs).then((parts) => {
      this.bdPending = false;
      if (this.disposed) return;
      const H = new Float32Array(n * n), C = new Uint8Array(n * n * 3);
      for (const [ti, tj, r] of parts) for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const src = j * T + i, dst = (tj * T + j) * n + ti * T + i;
        H[dst] = r.g ? r.g[src] : r.h[src]; /* BX: ground only, no buildings */ C[dst * 3] = r.rgb[src * 3]; C[dst * 3 + 1] = r.rgb[src * 3 + 1]; C[dst * 3 + 2] = r.rgb[src * 3 + 2];
      }
      this._buildBackdrop(x0, z0, step, n, H, C);
      this.bdCenter = [cx, cz];
    }).catch(() => { this.bdPending = false; });
  }
  _buildBackdrop(x0, z0, step, n, H, C) {
    const pos = new Float32Array(n * n * 3), nrm = new Float32Array(n * n * 3);
    let minY = 1e9, maxY = -1e9;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, h = H[k];
      pos[k * 3] = (i + 0.5) * step; pos[k * 3 + 1] = h; pos[k * 3 + 2] = (j + 0.5) * step;
      const gx = (H[j * n + Math.min(n - 1, i + 1)] - H[j * n + Math.max(0, i - 1)]) / (2 * step), gz = (H[Math.min(n - 1, j + 1) * n + i] - H[Math.max(0, j - 1) * n + i]) / (2 * step);
      const il = 1 / Math.hypot(gx, 1, gz); nrm[k * 3] = -gx * il; nrm[k * 3 + 1] = il; nrm[k * 3 + 2] = -gz * il;
      if (h < minY) minY = h; if (h > maxY) maxY = h;
    }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6);
    let o = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(C, 3, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingBox = new THREE.Box3(V3(0, minY - 8, 0), V3(n * step, maxY + 2, n * step)); g.boundingSphere = new THREE.Sphere(); g.boundingBox.getBoundingSphere(g.boundingSphere);
    if (!this.bdMat) {
      this.bdMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, name: 'backdrop', side: THREE.FrontSide,
        uniforms: surfUniforms({ uLoadedMask: this.lodMats[0].uniforms.uLoadedMask, uMaskInfo: this.lodMats[0].uniforms.uMaskInfo }),
        vertexShader: G_BACKDROP_VERT, fragmentShader: G_BACKDROP_FRAG });
    }
    if (this.bdMesh) { Pipeline.scenes.lod.remove(this.bdMesh); this.bdMesh.geometry.dispose(); }
    const m = new THREE.Mesh(g, this.bdMat);
    m.position.set(x0, 0, z0); m.matrixAutoUpdate = false; m.updateMatrix(); m.matrixWorld.copy(m.matrix); m.matrixWorldAutoUpdate = false;
    m.renderOrder = 5; // after the rings, so the finer surfaces win the depth test where both exist
    Pipeline.scenes.lod.add(m);
    this.bdMesh = m;
  }

  // ---------------------------------------------------------------- distant terrain
  _updateLOD(px, pz, viewDist) {
    if (!Materials.avg.length) return;
    // BX: in fast flight the rings centre on where the camera will be in 2.5 s (at most 400 m ahead), so the tiles
    // ahead are requested before they come into view
    if (this.fastSpeed > 35 && this._vx !== undefined) { const k = Math.min(3.5, 650 / this.fastSpeed); px += this._vx * k; pz += this._vz * k; } // BX: further ahead
    // BX perf: nothing to do while the camera stays in the same tiles and every tile is built
    const lk = Math.floor(px / 128) + ',' + Math.floor(pz / 128) + ',' + Math.floor(px / 512) + ',' + Math.floor(pz / 512) + ',' + Math.floor(px / 2048) + ',' + Math.floor(pz / 2048) + ',' + viewDist + ',' + Q.lodDist + ',' + Q.lodNear + ',' + Q.farDist;
    if (lk === this._lodKey && !this.lodPending && !this.lodInflight) return;
    // while tiles stream in, look again when one arrives or 8 times a second, not every frame (it sorts hundreds of tiles)
    const lnow = performance.now(); if (lk === this._lodKey && !this._lodWake && lnow - (this._lodT || 0) < 120 && this.lodInflight) return;
    this._lodT = lnow; this._lodWake = false; this._lodKey = lk;
    const levels = [
      { size: 128, cell: 2, k: Math.ceil((viewDist * 16 + Q.lodNear) / 128) },
      { size: 512, cell: 6.4, k: Math.ceil(Q.lodDist / 512) },
      // BX: the far ring: whole valleys, mountains and city skylines out to several kilometres, 32 m cells, no
      // tree cards. Built early (it is cheap and covers everything), so there is always land under the finer rings.
      { size: 2048, cell: 32, k: Math.ceil((Q.farDist || 3000) / 2048) },
    ];
    let rectA = null, discB = null, pending = 0;
    // BX: one queue for all three rings, ordered by distance in metres (ahead of the view first), so the middle ring
    // is never starved by the near one in fast flight; far ring tiles count as nearer (each covers so much ground)
    const fast = this.fastSpeed > 35, cap = fast ? Math.max(4, this.pool.workers.length + 1) : Math.max(3, this.pool.workers.length - 1);
    const scale = [1, 1, 0.45], st = [];
    const queue = [];
    for (let li = 0; li < 3; li++) {
      const L = levels[li];
      const tx = Math.floor(px / L.size), tz = Math.floor(pz / L.size);
      const S = { tx, tz, wanted: new Set(), complete: true };
      st.push(S);
      for (let dz = -L.k; dz <= L.k; dz++) for (let dx = -L.k; dx <= L.k; dx++) {
        if (li >= 1 && dx * dx + dz * dz > (L.k + 0.6) ** 2) continue;
        // tiles behind the view direction count as farther, so fast flight fills the rings ahead first
        const d = Math.hypot(dx, dz), dot = d > 0 ? (dx * (this._ldx || 0) + dz * (this._ldz || 0)) / d : 1;
        const e = Math.max(0, d - 0.7) * L.size * (1 + 1.6 * Math.max(0, -dot) + 0.4 * Math.max(0, 0.5 - dot)) * scale[li]; // BX: behind you waits
        queue.push([e, li, tx + dx, tz + dz]);
        S.wanted.add((tx + dx) + ',' + (tz + dz));
      }
    }
    queue.sort((a, b) => a[0] - b[0]);
    for (const [e, li, ax, az] of queue) {
      const L = levels[li], store = this.lod[li], key = ax + ',' + az;
      let t = store.get(key);
      if (!t) {
        if (this.lodInflight >= cap) { st[li].complete = false; continue; }
        t = { ready: false, mesh: null };
        store.set(key, t);
        this.lodInflight++; if (li === 2) this.farInflight = (this.farInflight || 0) + 1;
        this.pool.run({ type: 'lod', tx: ax, tz: az, size: L.size, cell: L.cell, colors: Materials.avg }, (fast ? 60 : 150) + e / 20).then((r) => {
          this.lodInflight--; this._lodWake = true; if (li === 2) this.farInflight--;
          if (this.disposed || store.get(key) !== t) return;
          t.ready = true;
          const m = r.mesh;
          if (!m) return;
          if (m.water) {
            const wg = voxelGeometry(m.water);
            wg.boundingBox = new THREE.Box3(V3(0, SEA - 2, 0), V3(L.size, SEA + 3, L.size)); wg.boundingSphere = new THREE.Sphere(); wg.boundingBox.getBoundingSphere(wg.boundingSphere);
            const wm = new THREE.Mesh(wg, this.lodWaterMats[li]);
            wm.position.set(ax * L.size, 0, az * L.size); wm.matrixAutoUpdate = false; wm.updateMatrix(); wm.matrixWorld.copy(wm.matrix); wm.matrixWorldAutoUpdate = false;
            wm.renderOrder = 1 + li;
            Pipeline.scenes.water.add(wm);
            t.water = wm;
          }
          if (!m.n) return;
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
          g.setAttribute('aNrm', new THREE.BufferAttribute(m.nrm, 4, true));
          g.setAttribute('aCol', new THREE.BufferAttribute(m.col, 4, true));
          g.setAttribute('aUv', new THREE.BufferAttribute(m.uv, 2, true));
          g.setIndex(quadIndex(m.n / 4)); g.setDrawRange(0, m.n / 4 * 6);
          g.boundingBox = new THREE.Box3(V3(0, m.minY - 1, 0), V3(L.size, m.maxY + 1, L.size));
          g.boundingSphere = new THREE.Sphere(); g.boundingBox.getBoundingSphere(g.boundingSphere);
          const mesh = new THREE.Mesh(g, m.blocks ? [this.lodMats[li]] : this.lodMats[li]);
          if (m.blocks) { t.blocks = m.blocks; t.blockSize = m.blockSize; t.size = L.size; t.ax = ax; t.az = az; t.hid = null; g.addGroup(0, m.n / 4 * 6, 0); this._lodCount = -1; }
          mesh.position.set(ax * L.size, 0, az * L.size); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.matrixWorld.copy(mesh.matrix); mesh.matrixWorldAutoUpdate = false;
          mesh.renderOrder = li;
          // BX: dissolve in (the coarser ring beneath still shows through until it is in)
          const born = performance.now();
          mesh.onBeforeRender = (r, s, c, g, mat) => { const f = Math.min(1, (performance.now() - born) / 550); mat.uniforms.uFade.value = f; mat.uniformsNeedUpdate = true; if (f >= 1) mesh.onBeforeRender = (r2, s2, c2, g2, m2) => { if (m2.uniforms.uFade.value !== 1) { m2.uniforms.uFade.value = 1; m2.uniformsNeedUpdate = true; } }; };
          Pipeline.scenes.lod.add(mesh);
          t.mesh = mesh;
        }).catch(() => { this.lodInflight--; this._lodWake = true; if (li === 2) this.farInflight--; });
      }
      if (!t.ready) { st[li].complete = false; if (li < 2) pending++; } // the far ring never holds up loading
    }
    for (let li = 0; li < 3; li++) {
      const L = levels[li], store = this.lod[li], { tx, tz, wanted, complete } = st[li];
      for (const [key, t] of store) {
        if (wanted.has(key)) continue;
        // BX: a tile that just left the ring stays until it is two tiles outside, so turning or the moving ring
        // centre never opens a gap while the replacement is still being built
        const [ax, az] = key.split(',').map(Number);
        if (Math.max(Math.abs(ax - tx), Math.abs(az - tz)) > L.k + 2 || !t.ready) { this._freeLod(t); store.delete(key); }
      }
      if (li === 0) rectA = complete ? [(tx - L.k) * L.size, (tz - L.k) * L.size, (tx + L.k + 1) * L.size, (tz + L.k + 1) * L.size] : null;
      // every point this close to the middle ring's centre tile lies in a tile of that (round) ring
      if (li === 1) discB = complete ? [(tx + 0.5) * L.size, (tz + 0.5) * L.size, (L.k + 0.6 - 0.72) * L.size] : null;
    }
    const hole = this.lodMats[1].uniforms.uHole.value, hc = this.lodMats[2].uniforms.uHoleC.value;
    const hk = (rectA ? rectA.join(',') : '') + '|' + (discB ? discB.join(',') : '');
    if (rectA) hole.set(rectA[0] + 2, rectA[1] + 2, rectA[2] - 2, rectA[3] - 2); else hole.set(0, 0, 0, 0);
    if (discB) hc.set(discB[0], discB[1], discB[2], 1); else hc.set(0, 0, 0, 0);
    const cnt = this.lod[0].size + this.lod[1].size * 1000 + this.lod[2].size * 1e6 + this.lodInflight;
    if (hk !== this._holeKey || this._lodCount !== cnt) { this._holeKey = hk; this._lodCount = cnt; this._lodCull(); }
    this.lodPending = pending;
  }
  _freeLod(t) {
    if (t.water) { Pipeline.scenes.water.remove(t.water); t.water.geometry.index = null; t.water.geometry.dispose(); t.water = null; }
    if (t.mesh) { Pipeline.scenes.lod.remove(t.mesh); t.mesh.geometry.index = null; t.mesh.geometry.dispose(); t.mesh = null; }
  }

  // true once everything visible from here has been built
  get settled() { return this.missing === 0 && this.genInflight === 0 && this.meshInflight === 0 && this.results.length === 0 && !this.lodPending && this.lodInflight - (this.farInflight || 0) === 0 && !this.farPending; } // the far ring never holds up loading
  async settle(px, pz, viewDist, onProgress) {
    let spins = 0;
    for (;;) {
      this.update(px, pz, viewDist, 0, 0);
      this.applyPending(1000);
      if (this.settled && ![...this.chunks.values()].some((c) => c.dirty && c.meshed && this._inView(c))) break;
      if (onProgress && (spins & 7) === 0) onProgress(this.missing);
      spins++;
      await sleep(4);
    }
  }
  _inView(c) { const dx = c.cx - this.centerX, dz = c.cz - this.centerZ; return dx * dx + dz * dz <= (this.viewDist + 0.5) ** 2; }

  collectLights(px, py, pz, out) {
    const ccx = Math.floor(px / 16), ccz = Math.floor(pz / 16);
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const c = this.chunk(ccx + dx, ccz + dz);
      if (!c) continue;
      for (const l of c.lights) if (Math.abs(l.y - py) < 40) out.push(l);
    }
    return out;
  }

  serializeEdits() {
    const o = {};
    for (const [k, m] of this.edits) { const a = []; for (const [i, v] of m) a.push(i, v); o[k] = a; }
    return o;
  }
  loadEdits(o) {
    this.edits.clear();
    for (const k in o) { const m = new Map(), a = o[k]; for (let i = 0; i < a.length; i += 2) m.set(a[i], a[i + 1]); this.edits.set(k, m); }
  }
}
const _cullB = new THREE.Box3(), _cullS = new THREE.Sphere();
const T_EMIT_ANY = (id) => !!BLOCKS[id].emit;
// BX: the backdrop height field (see World._updateBackdrop): sunk 3 m, cut away over loaded chunks
const G_BACKDROP_VERT = /* glsl */`
precision highp float;
in vec3 aCol;
out vec3 vWorld; out vec3 vNormal; out vec3 vCol;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz; vNormal = normal; vCol = aCol;
  wp.y -= 3.0;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const G_BACKDROP_FRAG = /* glsl */`
${G_SURFACE_COMMON}
in vec3 vWorld; in vec3 vNormal; in vec3 vCol;
uniform sampler2D uLoadedMask;
uniform vec4 uMaskInfo;
void main(){
  vec2 cc = floor(vWorld.xz / 16.0) - uMaskInfo.xy;
  if (uMaskInfo.w > 0.5 && cc.x >= 0.0 && cc.y >= 0.0 && cc.x < uMaskInfo.z && cc.y < uMaskInfo.z && texelFetch(uLoadedMask, ivec2(cc), 0).r > 0.5) discard;
  vec3 N = normalize(vNormal);
  float n1 = texture(uNoiseTex, vWorld.xz / 23.0).a, n2 = texture(uNoiseTex, vWorld.xz / 97.0).b;
  vec3 albedo = srgbToLin(vCol) * (0.8 + n1 * 0.24 + n2 * 0.2);
  writeG(albedo, 1.0, N, 0.9, 0.0, vec4(0.0, 0.0, 0.0, 1.0), 0.0, 0.0, 6.0, 1.0, 0.0);
}`;
// BX perf: the voxel vertex layout merged by render regions
const REGION_ATTR = [['position', Float32Array, 3], ['aNrm', Int8Array, 4], ['aInfo', Uint8Array, 4], ['aLight', Uint8Array, 4], ['aTint', Uint8Array, 4], ['aUv', Float32Array, 2]];

function rayBox(o, d, x0, y0, z0, x1, y1, z1) {
  let tmin = -1e9, tmax = 1e9, nx = 0, ny = 0, nz = 0;
  // BX perf: the three slabs without building arrays per call
  for (let a = 0; a < 3; a++) {
    const p = a === 0 ? o.x : a === 1 ? o.y : o.z, v = a === 0 ? d.x : a === 1 ? d.y : d.z, lo = a === 0 ? x0 : a === 1 ? y0 : z0, hi = a === 0 ? x1 : a === 1 ? y1 : z1;
    if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return null; continue; }
    let t0 = (lo - p) / v, t1 = (hi - p) / v, s = -1;
    if (t0 > t1) { const t = t0; t0 = t1; t1 = t; s = 1; }
    if (t0 > tmin) { tmin = t0; nx = a === 0 ? s : 0; ny = a === 1 ? s : 0; nz = a === 2 ? s : 0; }
    if (t1 < tmax) tmax = t1;
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return { t: Math.max(tmin, 0), nx, ny, nz };
}
