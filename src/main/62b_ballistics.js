// ================================================================ ballistics: pooled projectiles, tracers, penetration, impacts
/*
  Ballistics API (window.Ballistics)
    Ballistics.fire(o) -> projectile        o = { pos, dir, speed, dmg, kind, src, team, weapon, grav, power, pen, fuse,
                                            muzzle (Vector3 for the tracer start), inherit (velocity), remote }
                                            kinds: bullet, energy, arrow, rocket, shell40, plasma, grenade, smoke, c4
                                            Emits BX 'fire' with { id, kind, pos:[x,y,z], dir:[x,y,z], speed, dmg, team, weapon,
                                            power, fuse, src (the shooter's netId or 'player') } unless o.remote
    Ballistics.detonate(projectile)         set off a C4 charge or grenade now
    Ballistics.raycastTargets(o, d, maxT, ignore)   nearest damageable on a ray (uses the per tick target cache)
    Ballistics.applyDamage(target, dmg, src, kind, info) -> true if it killed (scales to player / creature health)
    Ballistics.impactFx(pos, normal, id)    dust, sparks or splinters for a block hit
  Explosions API (window.Explosions, also BX.explode)
    BX.explode(pos, power, src, opts)       carve voxels (radius scaled by hardness), damage, debris, smoke, fire,
                                            then queue structural collapse. Deterministic given (pos, power, seed).
                                            opts = { seed, noCarve, noDamage, remote }. Emits BX 'explode' with
                                            { pos:[x,y,z], power, seed, team } unless opts.remote.
  Collapse (window.Collapse): budgeted flood fill after edits; loose clusters fall as one body and break on impact.
                                            Emits BX 'collapse' { pos:[x,y,z], blocks }.
  Fire (window.Fire): Fire.ignite(x, y, z) on flammable blocks; spreads, burns away, lights the scene.
*/
const G_TRACER_VERT = /* glsl */`
precision highp float;
in vec4 iA; in vec4 iB; in vec4 iC;
uniform vec3 uCamPos;
out vec2 vUv; out vec3 vCol; out float vViewZ;
void main(){
  vec3 t = iA.xyz, h = iB.xyz;
  vec3 axis = h - t; float L = length(axis); vec3 ax = L > 1e-4 ? axis / L : vec3(0.0, 1.0, 0.0);
  vec3 mid = mix(t, h, position.y);
  vec3 side = normalize(cross(ax, normalize(uCamPos - mid)) + vec3(1e-5));
  vec3 p = mid + side * position.x * iA.w + ax * (position.y * 2.0 - 1.0) * iA.w;
  vUv = position.xy; vCol = iC.rgb * iB.w;
  vec4 mv = viewMatrix * vec4(p, 1.0); vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const G_TRACER_FRAG = /* glsl */`
${G_FX_COMMON}
in vec2 vUv; in vec3 vCol; in float vViewZ;
layout(location=0) out vec4 o;
void main(){
  float a = 1.0 - abs(vUv.x);
  float g = a * a * (0.2 + 0.8 * vUv.y * vUv.y) * depthFade(vViewZ, 0.2) * smoothstep(0.3, 1.2, vViewZ);
  o = vec4(vCol * g, 0.0);
}`;

const PROJ = {
  bullet: { life: 2.4, tracer: [1.0, 0.6, 0.28], width: 0.016, len: 0.035, glow: 9 },
  energy: { life: 1.6, tracer: [0.35, 0.85, 1.0], width: 0.035, len: 0.05, glow: 16, light: [0.35, 0.8, 1.0] },
  arrow: { life: 8, mesh: 'arrow', stick: true },
  rocket: { life: 6, mesh: 'rocket', explode: true, trail: true, light: [1, 0.55, 0.2] },
  shell40: { life: 6, mesh: 'grenade', explode: true },
  plasma: { life: 5, tracer: [1.0, 0.4, 0.85], width: 0.16, len: 0.012, glow: 14, explode: true, light: [1, 0.4, 0.85] },
  grenade: { life: 12, mesh: 'grenade', bounce: true },
  smoke: { life: 30, mesh: 'smoke', bounce: true },
  c4: { life: 600, mesh: 'c4', stick: true },
};

const Ballistics = {
  name: 'ballistics', order: 45,
  pool: [], active: [], nextId: 1, maxTracers: 384, targets: [], targetsTick: -1, fxBudget: 0, meshPool: {},
  init() {
    window.Ballistics = this; if (window.__ashlar) window.__ashlar.Ballistics = this;
    for (let i = 0; i < 512; i++) this.pool.push({ id: 0, active: false, pos: V3(), prev: V3(), vel: V3(), vis: V3(), dir: V3() });
    // tracers: camera facing ribbons in the effects pass
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.tr = {};
    for (const n of ['iA', 'iB', 'iC']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.maxTracers * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); this.tr[n] = a; }
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G_TRACER_VERT, fragmentShader: G_TRACER_FRAG, uniforms: Object.assign({}, Effects.base, uni('uCamPos')), transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide });
    this.trGeo = g; this.trMesh = new THREE.Mesh(g, mat); this.trMesh.frustumCulled = false; this.trMesh.renderOrder = 3;
    Pipeline.scenes.fx.add(this.trMesh);
    this.mat = makeModelMaterial();
    this.geos = {};
    const arrow = new ModelBuilder(); GK.arrowInto(arrow, 0.35); this.geos.arrow = arrow.geometry();
    this.geos.grenade = GK.build('frag').body.geometry();
    this.geos.smoke = GK.build('smoke').body.geometry();
    this.geos.c4 = GK.build('c4').body.geometry();
    const rk = new ModelBuilder(); mbAppend(rk, GK.build('rocket').mag, gkMatrix(0, -0.07, 0.68)); this.geos.rocket = rk.geometry();
    MAT_CLASS();
  },
  reset() { for (const p of this.active) this._release(p); this.active.length = 0; },
  _mesh(kind) {
    const list = this.meshPool[kind] || (this.meshPool[kind] = []);
    let m = list.find((x) => !x.visible);
    if (!m) { if (list.length > 60) return null; m = new THREE.Mesh(this.geos[kind], this.mat); m.frustumCulled = false; m.userData.light = V4(0, 0, 0, 1); perObjectLight(m); Pipeline.scenes.gbuf.add(m); list.push(m); }
    m.visible = true;
    return m;
  },
  fire(o) {
    let p = null;
    for (const q of this.pool) if (!q.active) { p = q; break; }
    if (!p) { p = this.active.shift(); this._release(p); }
    const K = PROJ[o.kind] || PROJ.bullet;
    p.active = true; p.id = o.id || this.nextId++; p.kind = o.kind || 'bullet'; p.K = K;
    p.pos.copy(o.pos); p.prev.copy(o.pos); p.dir.copy(o.dir).normalize();
    p.vel.copy(p.dir).multiplyScalar(o.speed || 0);
    if (o.inherit) p.vel.addScaledVector(o.inherit, 0.7);
    p.dmg = o.dmg || 0; p.src = o.src || null; p.team = o.team !== undefined ? o.team : (o.src && o.src.team) || 0; p.weapon = o.weapon || '';
    p.grav = o.grav === undefined ? 1 : o.grav; p.power = o.power || 0; p.pen = o.pen === undefined ? 1 : o.pen;
    p.age = 0; p.life = K.life; p.fuse = o.fuse === undefined ? -1 : o.fuse; p.stuck = false; p.stuckTo = null; p.bounces = 0; p.tracer = o.tracer !== false && !!K.tracer;
    p.travel = 0; p.smokeT = 0; p.armed = false; p.visual = !!o.visual; p.wet = false;
    if (o.muzzle) p.vis.subVectors(o.muzzle, o.pos); else p.vis.set(0, 0, 0);
    p.mesh = K.mesh ? this._mesh(K.mesh) : null;
    p.spin = V3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18); p.rot = V3();
    this.active.push(p);
    if (!o.remote) BX.emit('fire', { id: p.id, kind: p.kind, pos: [o.pos.x, o.pos.y, o.pos.z], dir: [p.dir.x, p.dir.y, p.dir.z], speed: o.speed || 0, dmg: p.dmg, team: p.team, weapon: p.weapon, power: p.power, fuse: p.fuse, src: o.src ? (o.src.isPlayer ? 'player' : o.src.netId || o.src.id || null) : null });
    return p;
  },
  _release(p) { p.active = false; if (p.mesh) { p.mesh.visible = false; p.mesh = null; } p.src = null; p.stuckTo = null; },
  detonate(p) { if (p && p.active) p.fuse = 0.001; },

  // ---------------------------------------------------------------- targets
  _refreshTargets() {
    if (this.targetsTick === BX.tickN) return;
    this.targetsTick = BX.tickN;
    this.targets = BX.damageables();
  },
  raycastTargets(o, d, maxT, ignore, skipTeam) {
    this._refreshTargets();
    let best = null, bt = maxT;
    for (const t of this.targets) {
      if (t === ignore || t.civilian || !t.alive()) continue;
      if (skipTeam && t.team === skipTeam && t.team !== 0 && !BX.friendlyFire) continue;
      const p = t.pos, r = t.radius, y0 = p.y + (t.lift || 0);
      if (Math.abs(p.x - o.x) > bt + r + 1 || Math.abs(p.z - o.z) > bt + r + 1) continue;
      const h = rayBox(o, d, p.x - r, y0, p.z - r, p.x + r, p.y + t.height, p.z + r);
      if (h && h.t >= 0 && h.t < bt) { bt = h.t; best = t; }
    }
    return best ? { target: best, t: bt } : null;
  },
  applyDamage(target, dmg, src, kind, info = {}) {
    if (!target || !target.alive() || target.civilian) return false;
    let n = dmg;
    if (info.point && target.kind === 'soldier' && kind !== 'blast') {
      const h = info.point.y - target.pos.y;
      if (h > target.height * 0.8) { n *= 2; info.head = true; }
      else if (h < target.height * 0.45) n *= 0.8;
    }
    if (target.isPlayer) n *= 0.2; else if (target.kind === 'creature') n *= 0.22;
    BX.damage(target, n, src, kind, info);
    const killed = !target.alive();
    if (src && src.isPlayer && target.team !== 1) { if (window.Weapons) Weapons.hitMarker(killed, info.head); }
    return killed;
  },

  // ---------------------------------------------------------------- simulation at the fixed tick
  fixed(dt) {
    this.fxBudget = Q.name === 'low' ? 10 : 18;
    this._refreshTargets();
    if (!this.active.length) return;
    const w = Game.world;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      if (!p.active) { this.active.splice(i, 1); continue; }
      p.age += dt;
      if (p.age > p.life || p.pos.y < -20) { this._end(p, i); continue; }
      if (p.fuse >= 0) { p.fuse -= dt; if (p.fuse <= 0) { this._fuse(p); this._end(p, i); continue; } }
      if (p.stuck) { if (p.stuckTo && p.stuckTo.pos) { p.pos.copy(p.stuckTo.pos).add(p.stuckOff); if (!p.stuckTo.alive || !p.stuckTo.alive()) { p.stuckTo = null; p.stuck = false; } } continue; }
      p.prev.copy(p.pos);
      p.vel.y -= 9.81 * p.grav * (window.VEH ? VEH.gravityScale : 1) * dt;
      if (p.kind === 'rocket') p.vel.addScaledVector(p.dir, 30 * dt);
      const sp = p.vel.length();
      if (sp < 1e-4) { if (p.K.bounce) continue; }
      if (!this._step(p, dt, w, sp)) { this._end(p, i); continue; }
      p.travel += sp * dt;
    }
  },
  _end(p, i) { this._release(p); const k = this.active.indexOf(p); if (k >= 0) this.active.splice(k, 1); },
  // one tick of flight; returns false when the projectile is spent
  _step(p, dt, w, sp) {
    const d = _bv1.copy(p.vel).divideScalar(sp), L = sp * dt;
    const o = p.pos;
    // creatures, soldiers, the player
    let tHit = L, target = null;
    if (!p.K.bounce && p.kind !== 'c4') {
      const h = this.raycastTargets(o, d, L, p.src, p.team);
      if (h) { tHit = h.t; target = h.target; }
    }
    let veh = null;
    if (window.VEH && VEH.list.length && p.kind !== 'smoke') { const vh = VEH.raycast(o, d, tHit, p.src && p.src.vehicle); if (vh && !(p.src && p.src.vehicle === vh.vehicle)) { veh = vh; tHit = vh.t; target = null; } }
    // voxels along the segment
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z);
    const tdx = sx ? Math.abs(1 / d.x) : 1e9, tdy = sy ? Math.abs(1 / d.y) : 1e9, tdz = sz ? Math.abs(1 / d.z) : 1e9;
    let tx = sx > 0 ? (x + 1 - o.x) * tdx : sx < 0 ? (o.x - x) * tdx : 1e9;
    let ty = sy > 0 ? (y + 1 - o.y) * tdy : sy < 0 ? (o.y - y) * tdy : 1e9;
    let tz = sz > 0 ? (z + 1 - o.z) * tdz : sz < 0 ? (o.z - z) * tdz : 1e9;
    let t = 0, nx = 0, ny = 0, nz = 0;
    const MC = MAT_CLASS();
    for (let n = 0; n < 96 && t <= tHit; n++) {
      if (y >= 0 && y < WORLD_H) {
        const v = w.getBlock(x, y, z), id = v & 255;
        if (id) {
          const mc = MC[id];
          if (id === B.water) {
            if (!p.wet) { p.wet = true; if (p.kind === 'bullet' || p.kind === 'energy') { Effects.splash(w, _bv2.copy(o).addScaledVector(d, t)); p.vel.multiplyScalar(0.12); p.dmg *= 0.3; return true; } if (p.K.explode) { this._explodeAt(p, _bv2.copy(o).addScaledVector(d, t)); return false; } p.vel.multiplyScalar(0.3); }
          } else if (mc > 0) {
            // exact entry point for partial blocks
            let te = t, hnx = nx, hny = ny, hnz = nz, inside = true;
            const boxes = T_SOLID[id] ? collisionBoxes(id, v >> 8) : null;
            if (boxes && boxes.length && !(boxes.length === 1 && boxes[0][0] === 0 && boxes[0][4] === 1 && boxes[0][3] === 1)) {
              inside = false;
              for (const bb of boxes) { const hb = rayBox(o, d, x + bb[0], y + bb[1], z + bb[2], x + bb[3], y + bb[4], z + bb[5]); if (hb && hb.t <= tHit && (!inside || hb.t < te)) { inside = true; te = hb.t; hnx = hb.nx; hny = hb.ny; hnz = hb.nz; } }
            }
            if (inside && te <= tHit) {
              const at = _bv2.copy(o).addScaledVector(d, Math.max(0, te - 0.01));
              const res = this._hitBlock(p, at, x, y, z, id, mc, hnx, hny, hnz, d, sp);
              if (res === 0) return false; // stopped
              if (res === 2) return true; // bounced: position already set
            }
          }
        }
      }
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; } else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; } else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
    }
    if (target || veh) {
      const at = _bv2.copy(o).addScaledVector(d, tHit);
      if (p.K.explode) { if (veh) VEH.hit(veh.vehicle, p.dmg, at.clone(), p.src); else if (target) this.applyDamage(target, p.dmg * 0.5, p.src, 'shot', { weapon: this._wname(p), from: p.prev.clone(), point: at.clone(), dir: d.clone() }); this._explodeAt(p, at); return false; }
      if (veh) {
        const v = veh.vehicle, armored = (v.def.armor || 1) < 0.8;
        VEH.hit(v, p.dmg * (p.kind === 'arrow' ? 0.2 : armored ? 0.15 : 0.7), at.clone(), p.src);
        this._sparks(at, d.clone().negate(), 5);
        if (Audio.ready && VAudio && VAudio.ping) VAudio.ping(at);
        return false;
      }
      this.applyDamage(target, p.dmg, p.src, p.kind === 'arrow' ? 'arrow' : 'shot', { weapon: this._wname(p), from: p.prev.clone(), point: at.clone(), dir: d.clone() });
      this.fleshPuff(at, d, target);
      if (p.kind === 'arrow' && target.alive()) { p.stuck = true; p.stuckTo = target; p.stuckOff = at.clone().sub(target.pos); p.pos.copy(at); p.life = Math.min(p.life, p.age + 3); return true; }
      return false;
    }
    o.addScaledVector(p.vel, dt);
    return true;
  },
  _wname(p) { const d = WEAPONS[p.weapon]; return d ? d.name : p.weapon || 'shot'; },
  // material response: 0 stop, 1 pass through, 2 bounced
  _hitBlock(p, at, x, y, z, id, mc, nx, ny, nz, d, sp) {
    const w = Game.world;
    if (p.K.bounce || (p.kind === 'c4')) {
      if (mc === 1 && T_KIND[id] !== KIND.glass) return 1;
      if (p.kind === 'c4') { p.stuck = true; p.pos.copy(at); p.vel.set(0, 0, 0); Audio.ready && Audio.material('cloth', 0.4); return 2; }
      // bounce off the face
      const n = _bv3.set(nx, ny, nz);
      if (n.lengthSq() < 0.5) n.set(0, 1, 0);
      const vn = p.vel.dot(n);
      p.vel.addScaledVector(n, -1.55 * vn).multiplyScalar(0.55);
      if (ny > 0 && Math.abs(p.vel.y) < 1.2) p.vel.y = 0;
      p.pos.copy(at).addScaledVector(n, 0.04);
      p.bounces++;
      if (Math.abs(vn) > 2 && Audio.ready) { const dd = at.distanceTo(Audio.listener.pos); if (dd < 30) Audio.material(BLOCKS[id].sound === 'wood' ? 'wood' : 'metal', 0.45 * Math.min(1, 8 / (dd + 1))); }
      return 2;
    }
    if (p.K.explode) {
      if (mc === 1 && T_KIND[id] !== KIND.glass) return 1;
      this._explodeAt(p, at.addScaledVector(_bv3.set(nx, ny, nz), 0.2));
      return 0;
    }
    if (mc === 1) {
      // foliage, glass, thatch: glass shatters, leaves rustle
      if (T_KIND[id] === KIND.glass || /glass|lit_window/.test(BLOCKS[id].key)) { this._breakGlass(x, y, z, id); p.vel.multiplyScalar(0.85); p.dmg *= 0.9; return 1; }
      if (this.fxBudget-- > 0 && Math.random() < 0.3) Entities.burst(w, at, id, 2, 0.2, null);
      p.vel.multiplyScalar(0.94);
      return 1;
    }
    if (p.kind === 'arrow') {
      p.stuck = true; p.pos.copy(at); p.vel.set(0, 0, 0); p.life = Math.min(p.life, p.age + 8);
      this.impactFx(at, _bv3.set(nx, ny, nz), id, 0.6);
      return 2;
    }
    if (mc === 2 && p.pen > 0 && sp > 120) {
      // planks and timber: rounds punch through and lose energy
      this.impactFx(at, _bv3.set(nx, ny, nz), id, 0.8);
      p.vel.multiplyScalar(0.55); p.dmg *= 0.55; p.pen -= 1;
      return 1;
    }
    if (mc === 4 && p.pen >= 2 && sp > 300) { this.impactFx(at, _bv3.set(nx, ny, nz), id, 0.9); p.vel.multiplyScalar(0.5); p.dmg *= 0.5; p.pen -= 2; return 1; }
    // ricochet off stone and steel at a grazing angle
    const cosI = -(d.x * nx + d.y * ny + d.z * nz);
    if (mc >= 3 && cosI < 0.26 && p.bounces < 1 && (p.kind === 'bullet') && rand01(x, y, z, p.id) < 0.6) {
      this._sparks(at, _bv3.set(nx, ny, nz), 3);
      const n = _bv3.set(nx, ny, nz), vn = p.vel.dot(n);
      p.vel.addScaledVector(n, -2 * vn).multiplyScalar(0.55); p.dmg *= 0.4; p.bounces++;
      p.pos.copy(at).addScaledVector(n, 0.02);
      if (Audio.ready) { const dd = at.distanceTo(Audio.listener.pos); if (dd < 25) Audio.tone({ freq: 2200 + Math.random() * 1500, end: 900, gain: 0.05 * Math.min(1, 6 / (dd + 1)), decay: 0.2 }); }
      return 2;
    }
    this.impactFx(at, _bv3.set(nx, ny, nz), id, 1);
    return 0;
  },
  _explodeAt(p, at) {
    if (p.kind === 'plasma') { for (let i = 0; i < 16; i++) Effects.parts.push({ type: 1, p: at.clone(), v: V3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(9), s: 0.06, grow: -0.05, c: [30, 9, 24], a: 1, life: 0.3 + Math.random() * 0.4, age: 0, rot: 0, g: 3 }); }
    Explosions.explode(at.clone(), p.power || 1, p.src, { weapon: this._wname(p), noCarve: p.visual, noDamage: p.visual, remote: p.visual });
  },
  _fuse(p) {
    if (p.kind === 'smoke') { Explosions.smokeScreen(p.pos.clone()); return; }
    if (p.kind === 'grenade' || p.kind === 'c4' || p.K.explode) Explosions.explode(p.pos.clone().add(V3(0, 0.15, 0)), p.power || 1, p.src, { weapon: this._wname(p), noCarve: p.visual, noDamage: p.visual, remote: p.visual });
  },
  _breakGlass(x, y, z, id) {
    const w = Game.world, c = V3(x + 0.5, y + 0.5, z + 0.5);
    BX.edit.set(x, y, z, 0, 'shot');
    Entities.burst(w, c, id, 10, 1.1);
    if (Audio.ready) { const dd = c.distanceTo(Audio.listener.pos); if (dd < 40) { const k = Math.min(1, 10 / (dd + 2)); Audio.material('glass', 1.4 * k); for (let i = 0; i < 4; i++) Audio.tone({ freq: 2600 + Math.random() * 2600, gain: 0.03 * k, decay: 0.12 + Math.random() * 0.2, delay: Math.random() * 0.15 }); } }
  },

  // ---------------------------------------------------------------- impact effects
  impactFx(at, n, id, k = 1) {
    if (this.fxBudget-- <= 0) return;
    const w = Game.world, def = BLOCKS[id], snd = def.sound;
    const col = Materials.avgLinear[def.layers[2]] || [0.4, 0.4, 0.4];
    const scale = Q.name === 'low' ? 0.6 : Q.name === 'medium' ? 0.8 : 1;
    const dust = col.map((v) => v * 1.2 + 0.03);
    const p0 = _bv4.copy(at).addScaledVector(n, 0.04);
    if (snd === 'metal' || /iron|steel|hull|container|corrugated/.test(def.key)) this._sparks(p0, n, Math.round(6 * k * scale));
    else if (snd === 'stone') { this._sparks(p0, n, Math.round(2 * k * scale)); Effects.dust(w, p0, dust, Math.round(4 * k * scale), 0.15); Entities.burst(w, p0.clone(), id, 2, 0.12, n.clone()); }
    else if (snd === 'wood') { Entities.burst(w, p0.clone(), id, Math.round(4 * k * scale), 0.15, n.clone()); Effects.dust(w, p0, dust, 2, 0.12); }
    else { Effects.dust(w, p0, dust, Math.round(6 * k * scale), 0.2); if (Math.random() < 0.5) Entities.burst(w, p0.clone(), id, 2, 0.15, n.clone()); }
    if (Audio.ready) { const dd = at.distanceTo(Audio.listener.pos); if (dd < 30) Audio.material(snd, 0.5 * k * Math.min(1, 6 / (dd + 1))); }
  },
  _sparks(at, n, count) {
    for (let i = 0; i < count; i++) {
      const v = V3(n.x + (Math.random() - 0.5) * 1.4, n.y + (Math.random() - 0.3) * 1.2, n.z + (Math.random() - 0.5) * 1.4).multiplyScalar(3 + Math.random() * 5);
      Effects.parts.push({ type: 1, p: at.clone(), v, s: 0.012 + Math.random() * 0.012, grow: -0.02, c: [34, 20, 7], a: 1, life: 0.12 + Math.random() * 0.22, age: 0, rot: 0, g: 9 });
    }
    Effects.parts.push({ type: 1, p: at.clone(), v: V3(), s: 0.12, grow: -0.3, c: [14, 8, 3], a: 1, life: 0.06, age: 0, rot: 0, g: 0 });
  },
  // cloth and dust puffs where a round strikes a body: no blood
  fleshPuff(at, d, target) {
    if (this.fxBudget-- <= 0) return;
    const w = Game.world;
    const col = target.kind === 'creature' ? (target.team === 3 ? [0.3, 0.12, 0.05] : [0.45, 0.38, 0.28]) : [0.42, 0.4, 0.34];
    const l = w.getLight(Math.floor(at.x), at.y, Math.floor(at.z)), c = Effects.litColor(col, l);
    for (let i = 0; i < 6; i++) Effects.parts.push({ type: 0, p: at.clone().addScaledVector(d, -0.05), v: V3(-d.x * 0.8 + (Math.random() - 0.5) * 0.9, (Math.random()) * 0.7, -d.z * 0.8 + (Math.random() - 0.5) * 0.9), s: 0.05 + Math.random() * 0.06, grow: 0.45, c, a: 0.5, life: 0.35 + Math.random() * 0.3, age: 0, rot: Math.random() * 6, g: -0.1 });
    if (Audio.ready) { const dd = at.distanceTo(Audio.listener.pos); if (dd < 30) Audio.material('cloth', 0.7 * Math.min(1, 6 / (dd + 1))); }
  },

  // ---------------------------------------------------------------- per frame visuals: tracers, projectile meshes, trails
  update(dt) {
    const A = this.tr, cam = Pipeline.camera.position, ext = BX.alpha * BX.STEP;
    let n = 0;
    for (const p of this.active) {
      if (!p.active) continue;
      const K = p.K;
      // muzzle offset melts into the true path over the first few metres
      const vf = Math.max(0, 1 - p.travel / 14);
      const hx = p.pos.x + (p.stuck ? 0 : p.vel.x * ext) + p.vis.x * vf, hy = p.pos.y + (p.stuck ? 0 : p.vel.y * ext) + p.vis.y * vf, hz = p.pos.z + (p.stuck ? 0 : p.vel.z * ext) + p.vis.z * vf;
      if (p.tracer && n < this.maxTracers) {
        const sp = p.vel.length() || 1, len = Math.min(sp * K.len, p.travel + 0.5) + K.width * 2;
        const dx = p.vel.x / sp, dy = p.vel.y / sp, dz = p.vel.z / sp;
        const dist = Math.hypot(hx - cam.x, hy - cam.y, hz - cam.z);
        const wdt = K.width * (1 + dist * 0.012);
        A.iA.setXYZW(n, hx - dx * len, hy - dy * len, hz - dz * len, wdt);
        A.iB.setXYZW(n, hx, hy, hz, K.glow * (p.wet ? 0.2 : 1));
        A.iC.setXYZW(n, K.tracer[0], K.tracer[1], K.tracer[2], 1);
        n++;
      }
      if (p.mesh) {
        const m = p.mesh;
        m.position.set(hx, hy, hz);
        if (p.kind === 'arrow' || p.kind === 'rocket') { if (!p.stuck && p.vel.lengthSq() > 0.01) { _bv5.copy(p.vel).normalize(); m.quaternion.setFromUnitVectors(_bvZ, _bv5); } }
        else if (!p.stuck && p.vel.lengthSq() > 0.5) { p.rot.addScaledVector(p.spin, dt); m.rotation.set(p.rot.x, p.rot.y, p.rot.z); }
        else if (p.kind === 'c4') m.rotation.set(0, p.id, 0);
        m.updateMatrixWorld();
        const l = Game.world.getLight(Math.floor(hx), hy, Math.floor(hz)), L = m.userData.light;
        L.set(l[0], l[1], l[2], l[3]);
        if (p.kind === 'c4' && Math.sin(Game.clock * 9 + p.id) > 0.8) L.x = Math.min(1, L.x + 0.6);
      }
      if (K.trail && !p.stuck) {
        p.smokeT -= dt;
        if (p.smokeT <= 0) {
          p.smokeT = Q.name === 'low' ? 0.05 : 0.025;
          const l = Game.world.getLight(Math.floor(hx), hy, Math.floor(hz)), c = Effects.litColor([0.55, 0.53, 0.5], l);
          Effects.parts.push({ type: 0, p: V3(hx, hy, hz), v: V3((Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.5), s: 0.18, grow: 0.9, c, a: 0.5, life: 1.8 + Math.random(), age: 0, rot: Math.random() * 6, g: -0.15 });
          Effects.parts.push({ type: 1, p: V3(hx, hy, hz), v: V3(), s: 0.22, grow: -0.6, c: [30, 12, 3], a: 1, life: 0.08, age: 0, rot: 0, g: 0 });
        }
      }
    }
    this.trGeo.instanceCount = n;
    // upload only the live tracers (nothing at all when none were drawn this frame and none the frame before)
    if (n || this._trN) for (const at of [A.iA, A.iB, A.iC]) { if (at.clearUpdateRanges) { at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(1, n) * 4); } at.needsUpdate = true; }
    this._trN = n;
  },
  lights(list) {
    let k = 0;
    for (const p of this.active) {
      if (!p.active || !p.K.light || k > 5) continue;
      list.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z, color: p.K.light, power: p.kind === 'energy' ? 0.9 : 2.4, radius: p.kind === 'energy' ? 4 : 9, type: 1, held: true, boost: 2 });
      k++;
    }
  },
  // ---------------------------------------------------------------- network
  serialize() { return this.active.filter((p) => p.active && (p.K.bounce || p.kind === 'c4' || p.K.explode)).map((p) => ({ id: p.id, kind: p.kind, pos: p.pos.toArray(), vel: p.vel.toArray(), fuse: p.fuse, team: p.team, power: p.power, stuck: p.stuck })); },
  // replay a shot record from the network; visual = true draws it without damage (when the host owns hits)
  applyShot(s, visual) { return this.fire({ id: s.id, kind: s.kind, pos: V3().fromArray(s.pos), dir: V3().fromArray(s.dir), speed: s.speed, dmg: visual ? 0 : s.dmg, team: s.team, weapon: s.weapon, power: s.power, fuse: s.fuse >= 0 ? s.fuse : undefined, src: null, remote: true, visual: !!visual }); },
};
const _bv1 = V3(), _bv2 = V3(), _bv3 = V3(), _bv4 = V3(), _bv5 = V3(), _bvZ = V3(0, 0, -1);
// how blocks answer a round: 0 nothing, 1 foliage and glass (pass), 2 timber (punch through), 3 stops, 4 dense but thin (sandbags, dirt)
let _MATC = null;
function MAT_CLASS() {
  if (_MATC) return _MATC;
  _MATC = new Uint8Array(256);
  for (let i = 1; i < BLOCKS.length; i++) {
    const b = BLOCKS[i], k = b.key, kind = T_KIND[i];
    let c = T_SOLID[i] ? 3 : 0;
    if (kind === KIND.leaves || kind === KIND.cross || kind === KIND.glass || /glass|thatch|reeds|lily|torch|barbed|lit_window|cactus/.test(k)) c = 1;
    else if (/plank|door|ladder|table|chest|slab$|campfire|wood/.test(k) && !/stone/.test(k)) c = 2;
    else if (/sand$|dirt|snow|grass|mud|clay|forest|moss|sandbags|thatch|mudbrick|plaster/.test(k)) c = T_SOLID[i] ? 4 : 0;
    if (k === 'water' || k === 'lava') c = 0;
    if (kind === KIND.torch || kind === KIND.crystal) c = T_SOLID[i] ? 1 : 0;
    _MATC[i] = c;
  }
  return _MATC;
}
BX.register(Ballistics);

// ================================================================ explosions
const Explosions = {
  name: 'explosions', order: 46,
  columns: [], flashes: [], smokes: [],
  init() { window.Explosions = this; if (window.__ashlar) window.__ashlar.Explosions = this; BX.explode = (pos, power, src, opts) => this.explode(pos, power, src, opts); },
  reset() { this.columns.length = 0; this.flashes.length = 0; this.smokes.length = 0; },
  explode(pos, power = 1, src = null, opts = {}) {
    const w = Game.world; if (!w) return;
    if (!pos.isVector3) pos = V3(pos[0], pos[1], pos[2]);
    if (BX.cheatFlag('bigboom')) power *= 2.5;
    const seed = opts.seed !== undefined ? opts.seed >>> 0 : BX.hash(Math.round(pos.x * 8), Math.round(pos.y * 8), Math.round(pos.z * 8), BX.tickN);
    if (!opts.remote) BX.emit('explode', { pos: [pos.x, pos.y, pos.z], power, seed, team: src && src.team || 0, weapon: opts.weapon || '' });
    const removed = opts.noCarve ? [] : this.carve(pos, power, seed);
    if (!opts.noDamage) this.damage(pos, power, src, opts.weapon);
    this.fx(pos, power, removed, seed);
    // timber catches fire
    const r = 1 + power;
    for (let i = 0; i < 6 + power * 4; i++) {
      const h = ihash(seed, i, 7, 1);
      const x = Math.floor(pos.x + ((h & 255) / 255 - 0.5) * 2 * r), y = Math.floor(pos.y + (((h >> 8) & 255) / 255 - 0.4) * 2 * r), z = Math.floor(pos.z + (((h >> 16) & 255) / 255 - 0.5) * 2 * r);
      if (((h >>> 24) & 255) < 110) Fire.ignite(x, y, z);
    }
    // anything now hanging free comes down
    for (let i = 0; i < removed.length && i < 600; i++) { const c = removed[i]; for (const [dx, dy, dz] of N6) Collapse.seed(c[0] + dx, c[1] + dy, c[2] + dz); }
  },
  carve(pos, power, seed) {
    const w = Game.world, r = 0.9 + power * 1.05, R = Math.ceil(r * 1.3) + 1;
    const cx = Math.floor(pos.x), cy = Math.floor(pos.y), cz = Math.floor(pos.z);
    const removed = [];
    BX.edit.batch('explode', () => {
      for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const x = cx + dx, y = cy + dy, z = cz + dz;
        if (y <= 1 || y >= WORLD_H - 1) continue;
        const id = w.getId(x, y, z);
        if (!id || id === B.water || id === B.lava) continue;
        const hd = BLOCKS[id].hardness;
        if (!(hd < 50)) continue;
        const d = Math.hypot(x + 0.5 - pos.x, (y + 0.5 - pos.y) * 1.15, z + 0.5 - pos.z);
        const re = r * clamp(1.6 / (0.6 + hd), 0.34, 1.25) * (0.82 + 0.36 * rand01(x, y, z, seed & 0xffff));
        if (d > re) {
          // scorch: bare the ground at the rim of the crater
          if (d < re + 1.2 && (id === B.grass || id === B.forest_floor || id === B.snowy_grass || id === B.moss_block) && !T_SOLID[w.getId(x, y + 1, z)]) BX.edit.set(x, y, z, rand01(x, y, z, seed + 3) < 0.3 ? B.gravel : B.dirt, 'explode');
          continue;
        }
        if (id === B.chest || id === B.furnace) Game.removeContainer(x + ',' + y + ',' + z, V3(x + 0.5, y + 0.5, z + 0.5));
        if (BX.edit.set(x, y, z, 0, 'explode')) removed.push([x, y, z, id]);
      }
    });
    return removed;
  },
  damage(pos, power, src, weapon) {
    const R = 1.8 + power * 2.3, w = Game.world;
    for (const t of BX.damageables()) {
      if (t.civilian) continue;
      const c = _ev1.set(t.pos.x, t.pos.y + t.height * 0.5, t.pos.z);
      const d = c.distanceTo(pos);
      if (d >= R) continue;
      const f = 1 - d / R;
      let dmg = power * 115 * Math.pow(f, 1.15);
      if (d > 0.6) { const dir = _ev2.subVectors(c, pos).divideScalar(d); const hit = vRay(w, pos, dir, d - 0.4); if (hit) dmg *= 0.35; }
      Ballistics.applyDamage(t, dmg, src, 'blast', { from: pos.clone(), push: 0.6 + f, weapon: weapon || 'explosion' });
      // knock soldiers about
      if (t.kind === 'soldier' && t.vel) { const k = f * 7; t.vel.x += (c.x - pos.x) / (d + 0.3) * k; t.vel.z += (c.z - pos.z) / (d + 0.3) * k; t.vel.y += f * 5; }
    }
    if (window.VEH && !VEH._inBX) {
      const r2 = 2 + power * 1.6;
      for (const v of VEH.list) { const d = v.pos.distanceTo(pos); if (d < r2 + 2) VEH.hit(v, power * 60 * (1 - d / (r2 + 2)), pos, src); }
    }
  },
  fx(pos, power, removed, seed) {
    const w = Game.world, cam = Pipeline.camera.position;
    const S = Q.name === 'low' ? 0.55 : Q.name === 'medium' ? 0.8 : 1;
    const l = w.getLight(Math.floor(pos.x), pos.y + 1, Math.floor(pos.z));
    // fireball
    for (let i = 0; i < (14 + power * 10) * S; i++) { const d = V3(Math.random() - 0.5, Math.random() * 0.9 - 0.15, Math.random() - 0.5).normalize(); Effects.parts.push({ type: 1, p: pos.clone().addScaledVector(d, Math.random() * power * 0.5), v: d.multiplyScalar(2.5 + Math.random() * 5 * Math.sqrt(power)), s: 0.4 + Math.random() * power * 0.45, grow: 1.4, c: [44, 17, 4], a: 1, life: 0.22 + Math.random() * 0.32, age: 0, rot: 0, g: -2.5 }); }
    // hot sparks and embers thrown wide
    for (let i = 0; i < (16 + power * 8) * S; i++) { const d = V3(Math.random() - 0.5, Math.random() * 0.8 + 0.15, Math.random() - 0.5); Effects.parts.push({ type: 1, p: pos.clone(), v: d.multiplyScalar(10 + Math.random() * 14), s: 0.025, grow: -0.015, c: [34, 15, 3], a: 1, life: 0.6 + Math.random() * 1.1, age: 0, rot: 0, g: 9 }); }
    // dust ring along the ground
    const ground = w.getId(Math.floor(pos.x), Math.floor(pos.y) - 1, Math.floor(pos.z));
    const gcol = ground ? (Materials.avgLinear[BLOCKS[ground].layers[0]] || [0.35, 0.3, 0.25]) : [0.3, 0.28, 0.26];
    const dc = Effects.litColor(gcol.map((v) => v * 0.9 + 0.05), l);
    for (let i = 0; i < (18 + power * 8) * S; i++) { const a = Math.random() * 6.283; Effects.parts.push({ type: 0, p: pos.clone().add(V3(Math.cos(a) * 0.5, -0.3, Math.sin(a) * 0.5)), v: V3(Math.cos(a) * (4 + Math.random() * 4) * Math.sqrt(power), 0.6 + Math.random(), Math.sin(a) * (4 + Math.random() * 4) * Math.sqrt(power)), s: 0.5 + Math.random() * 0.5, grow: 1.2 + power * 0.3, c: dc, a: 0.55, life: 1.6 + Math.random() * 1.8, age: 0, rot: Math.random() * 6, g: -0.05 }); }
    // chunks of the blasted blocks, thrown out and lit where they flew from
    const start = Entities.debris.length;
    const nb = Math.min(removed.length, Math.round((10 + power * 12) * S));
    for (let i = 0; i < nb; i++) { const c = removed[Math.floor(rand01(i, seed & 0xfff, 3, 5) * removed.length)]; Entities.burst(w, V3(c[0] + 0.5, c[1] + 0.5, c[2] + 0.5), c[3], 3, 1); }
    for (let i = start; i < Entities.debris.length; i++) { const d = Entities.debris[i]; const out = _ev1.subVectors(d.p, pos); const L = out.length() + 0.3; d.v.addScaledVector(out, (6 + Math.random() * 6) * Math.sqrt(power) / L); d.v.y += 3 + Math.random() * 4; d.light = [Math.max(d.light[0], 0.6), Math.max(d.light[1], 0.35), Math.max(d.light[2], 0.15), d.light[3]]; d.life += 1.5; }
    if (removed.length) Effects.dust(w, pos, dc.map((v) => v * 2), Math.round(10 * S), 1.5);
    // rising smoke column and a flash of light
    this.columns.push({ x: pos.x, y: pos.y, z: pos.z, t0: Game.clock, life: 7 + power * 6, power, seed });
    if (this.columns.length > 14) this.columns.shift();
    this.flashes.push({ x: pos.x, y: pos.y + 0.6, z: pos.z, t: 0, power });
    // shake falls off with distance, sound arrives at the speed of sound
    const d = pos.distanceTo(cam);
    if (window.Weapons) Weapons.shake(Math.min(1.5, power * 1.1 / Math.max(1, d / 7)));
    if (window.VEH && VEH.shake) VEH.shake(Math.min(1.2, power * 0.6 / Math.max(1, d / 12)));
    if (typeof VAudio !== 'undefined' && VAudio.boom) VAudio.boom(pos, power);
    if (Audio.ready && d < 60) { const k = Math.min(1, 12 / (d + 3)); Audio.burst({ type: 'highpass', freq: 1800, gain: 0.6 * k, decay: 0.12 }); for (let i = 0; i < 5; i++) Audio.burst({ buf: 'pink', type: 'bandpass', freq: 600 + Math.random() * 1600, q: 1, gain: 0.08 * k, decay: 0.1, delay: 0.2 + Math.random() * 0.6 }); }
  },
  smokeScreen(pos) {
    this.smokes.push({ x: pos.x, y: pos.y, z: pos.z, t0: Game.clock, life: 22, r: 0 });
    if (this.smokes.length > 8) this.smokes.shift();
    if (Audio.ready) { const dd = pos.distanceTo(Audio.listener.pos); Audio.burst({ type: 'highpass', freq: 2500, gain: 0.25 * Math.min(1, 8 / (dd + 1)), attack: 0.1, decay: 1.5 }); }
  },
  // does smoke hide b from a? (line of sight for the AI)
  smokeBlocks(a, b) {
    for (const s of this.smokes) {
      if (s.r < 1) continue;
      const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, L2 = abx * abx + aby * aby + abz * abz;
      const t = clamp(((s.x - a.x) * abx + (s.y + 1.2 - a.y) * aby + (s.z - a.z) * abz) / (L2 || 1), 0, 1);
      const dx = a.x + abx * t - s.x, dy = a.y + aby * t - s.y - 1.2, dz = a.z + abz * t - s.z;
      if (dx * dx + dy * dy + dz * dz < s.r * s.r) return true;
    }
    return false;
  },
  fixed(dt) {
    const now = Game.clock;
    for (let i = this.smokes.length - 1; i >= 0; i--) { const s = this.smokes[i], age = now - s.t0; s.r = Math.min(5, age * 2.2) * (age > s.life - 4 ? Math.max(0, (s.life - age) / 4) : 1); if (age > s.life) this.smokes.splice(i, 1); }
  },
  particles(push, dt, t, cam) {
    const w = Game.world; if (!w) return;
    for (let i = this.columns.length - 1; i >= 0; i--) {
      const c = this.columns[i], age = t - c.t0;
      if (age > c.life || age < 0) { if (age > c.life) this.columns.splice(i, 1); continue; }
      const dcam = Math.hypot(c.x - cam.x, c.z - cam.z); if (dcam > 160) continue;
      const fade = Math.min(1, (c.life - age) / 3) * Math.min(1, age * 3);
      const l = w.getLight(Math.floor(c.x), c.y + 2, Math.floor(c.z));
      const n = Math.round((Q.name === 'low' ? 10 : 18) * Math.min(1.6, 0.6 + c.power * 0.4));
      for (let k = 0; k < n; k++) {
        const h = rand01(k, c.seed & 0xffff, 1, 41), rate = 0.12 + 0.08 * h;
        const ph = (age * rate + k / n) % 1;
        const hgt = ph * (6 + c.power * 5), spread = 0.4 + ph * (1.2 + c.power * 0.8);
        const a = h * 40 + ph * 2;
        const dark = 0.07 + 0.12 * ph + 0.05 * h;
        const col = Effects.litColor([dark, dark * 0.97, dark * 0.94], l);
        push(0, c.x + Math.cos(a) * spread * 0.6 + U.uWind.value.x * ph * ph * 4, c.y + 0.5 + hgt, c.z + Math.sin(a) * spread * 0.6 + U.uWind.value.y * ph * ph * 4, 0.6 + ph * (1.6 + c.power * 0.9), col[0], col[1], col[2], 0.5 * fade * (1 - ph) * Math.min(1, ph * 6), h * 6 + age * 0.15, 1, h * 10);
      }
      if (age < 2.5) { const ember = Math.max(0, 1 - age / 2.5); push(1, c.x, c.y + 0.3, c.z, 0.8 + c.power * 0.6, 20 * ember, 7 * ember, 1.5 * ember, ember, 0, 1, 0); }
    }
    for (const s of this.smokes) {
      const age = t - s.t0; if (age < 0) continue;
      const l = w.getLight(Math.floor(s.x), s.y + 1, Math.floor(s.z));
      const fade = Math.min(1, (s.life - age) / 4) * Math.min(1, age * 1.5);
      const col = Effects.litColor([0.62, 0.62, 0.6], l);
      const n = Q.name === 'low' ? 16 : 28;
      for (let k = 0; k < n; k++) {
        const h = rand01(k, 3, Math.floor(s.x), 51), h2 = rand01(k, 4, Math.floor(s.z), 51);
        const ph = (age * (0.05 + 0.04 * h) + h2) % 1;
        const r = Math.min(4.8, age * 2) * (0.35 + 0.65 * h);
        const a = h2 * 6.283 + age * 0.05;
        push(0, s.x + Math.cos(a) * r + U.uWind.value.x * ph * 2, s.y + 0.4 + ph * 3.2 + h * 1.2, s.z + Math.sin(a) * r + U.uWind.value.y * ph * 2, 1.4 + ph * 1.5 + h, col[0], col[1], col[2], 0.62 * fade * Math.min(1, (1 - ph) * 3), h * 6 + age * 0.1, 1, h * 10);
      }
    }
  },
  lights(list) {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.t += 1 / 60;
      const k = Math.max(0, 1 - f.t / 0.4);
      if (k <= 0) { this.flashes.splice(i, 1); continue; }
      list.push({ x: f.x, y: f.y, z: f.z, color: [1, 0.55, 0.2], power: 18 * k * Math.sqrt(f.power), radius: 12 + f.power * 5, type: 1, boost: 20 });
    }
  },
};
const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const _ev1 = V3(), _ev2 = V3();
BX.register(Explosions);

// ================================================================ fire on timber, thatch and leaves
const Fire = {
  name: 'fire', order: 47,
  spots: new Map(), max: 48, rng: null,
  init() { window.Fire = this; this.rng = BX.rng(1234); },
  reset() { this.spots.clear(); },
  flammable(id) { if (!id) return 0; const k = BLOCKS[id].key; if (T_KIND[id] === KIND.leaves) return 4; if (/thatch|reeds|dead_bush/.test(k)) return 5; if (/plank|door|ladder|table|chest|wood_slab|crafting|bench/.test(k)) return 14; if (/_log$|bark|palm/.test(k)) return 22; return 0; },
  ignite(x, y, z) {
    const w = Game.world; if (!w || this.spots.size >= this.max) return false;
    if (U.uRain.value > 0.5) return false;
    const id = w.getId(x, y, z), life = this.flammable(id);
    if (!life) return false;
    const key = x + ',' + y + ',' + z;
    if (this.spots.has(key)) return false;
    this.spots.set(key, { x, y, z, id, t: 0, life: life * (0.7 + 0.6 * rand01(x, y, z, 77)), next: 1 + rand01(x, y, z, 78) * 2 });
    return true;
  },
  fixed(dt) {
    if (!this.spots.size) return;
    const w = Game.world;
    for (const [key, f] of this.spots) {
      f.t += dt; f.next -= dt;
      if (w.getId(f.x, f.y, f.z) !== f.id) { this.spots.delete(key); continue; }
      if (f.next <= 0) {
        f.next = 1.2 + this.rng() * 1.6;
        const [dx, dy, dz] = N6[Math.floor(this.rng() * 6)];
        if (this.rng() < (dy > 0 ? 0.55 : 0.3)) this.ignite(f.x + dx, f.y + dy, f.z + dz);
        // anyone standing in the flames is singed
        for (const t of Ballistics.targets) { if (!t.alive() || t.civilian) continue; const p = t.pos; if (Math.abs(p.x - f.x - 0.5) < 1 && Math.abs(p.z - f.z - 0.5) < 1 && p.y > f.y - 1.5 && p.y < f.y + 1.6) BX.damage(t, t.isPlayer ? 1 : 6, null, 'fire', { weapon: 'fire' }); }
      }
      if (f.t >= f.life) { BX.edit.set(f.x, f.y, f.z, 0, 'fire'); this.spots.delete(key); if (this.rng() < 0.6) Collapse.seed(f.x, f.y + 1, f.z); Effects.dust(w, V3(f.x + 0.5, f.y + 0.5, f.z + 0.5), [0.12, 0.11, 0.1], 4, 0.6); }
    }
  },
  lights(list) {
    if (!this.spots.size) return;
    const cam = Pipeline.camera.position, arr = [];
    for (const f of this.spots.values()) arr.push([(f.x - cam.x) ** 2 + (f.y - cam.y) ** 2 + (f.z - cam.z) ** 2, f]);
    arr.sort((a, b) => a[0] - b[0]);
    const t = Game.clock;
    for (let i = 0; i < Math.min(8, arr.length); i++) {
      const f = arr[i][1], k = Math.min(1, f.t * 2) * Math.min(1, (f.life - f.t) / 2);
      const l = { x: f.x + 0.5, y: f.y + 0.75, z: f.z + 0.5, color: [1, 0.45, 0.12], power: 3.2 * k, radius: 13, type: 5, flicker: 0.85 + Math.sin(t * 13 + f.x) * 0.08 + Math.sin(t * 29 + f.z) * 0.07 };
      list.push(l);
      if (Game.lights !== list) Game.lights.push(l); // so the effects pass draws flames and smoke for it
    }
  },
};
BX.register(Fire);

// ================================================================ structural collapse: budgeted flood fill, falling clusters
const Collapse = {
  name: 'collapse', order: 48,
  queue: [], bodies: [], maxCluster: 1400, budget: 2600, job: null, grounded: new Set(), groundTick: 0,
  init() {
    window.Collapse = this;
    this.mat = makeModelMaterial(); this.shadowMat = makeModelShadowMaterial();
    // mining can cut a structure free too
    BX.on('edit', (e) => { if (e.c === 'world' && (e.v & 255) === 0 && (e.o & 255) && T_SOLID[e.o & 255]) for (const [dx, dy, dz] of N6) this.seed(e.x + dx, e.y + dy, e.z + dz); });
  },
  reset() { for (const b of this.bodies) this._dispose(b); this.bodies.length = 0; this.queue.length = 0; this.job = null; },
  key(x, y, z) { return ((x + 8192) * 16384 + (z + 8192)) * 256 + y; },
  structural(id) { return id && T_SOLID[id] && T_KIND[id] !== KIND.leaves && T_KIND[id] !== KIND.cross && BLOCKS[id].hardness < 50 && id !== B.water && id !== B.lava; },
  ground(x, z) { const w = Game.world; try { return w.gen.col(x, z).h; } catch (e) { return 0; } },
  seed(x, y, z) {
    const w = Game.world; if (!w || this.queue.length > 500) return;
    if (y <= this.ground(x, z) || !this.structural(w.getId(x, y, z))) return;
    this.queue.push(x, y, z);
  },
  fixed(dt) {
    const w = Game.world; if (!w) return;
    let budget = this.budget;
    if (!this.queue.length && !this.job) this.grounded.clear();
    while (budget > 0 && (this.job || this.queue.length)) {
      if (!this.job) {
        const x = this.queue.shift(), y = this.queue.shift(), z = this.queue.shift();
        const k = this.key(x, y, z);
        if (this.grounded.has(k) || !this.structural(w.getId(x, y, z))) continue;
        this.job = { open: [x, y, z], seen: new Set([k]), cells: [] };
      }
      const J = this.job;
      let done = false, grounded = false;
      while (budget-- > 0) {
        if (!J.open.length) { done = true; break; }
        const z = J.open.pop(), y = J.open.pop(), x = J.open.pop();
        const id = w.getId(x, y, z);
        J.cells.push(x, y, z, id);
        if (y <= this.ground(x, z) + 0 || !w.isLoaded(x, z)) { grounded = true; done = true; break; }
        if (J.cells.length / 4 > this.maxCluster) { grounded = true; done = true; break; }
        for (let i = 0; i < 6; i++) {
          const n = N6[i], nx = x + n[0], ny = y + n[1], nz = z + n[2];
          const k = this.key(nx, ny, nz);
          if (J.seen.has(k)) continue;
          if (this.grounded.has(k)) { grounded = true; done = true; break; }
          if (!this.structural(w.getId(nx, ny, nz))) continue;
          J.seen.add(k); J.open.push(nx, ny, nz);
        }
        if (done) break;
      }
      if (done) {
        if (grounded) for (const k of J.seen) this.grounded.add(k);
        else if (J.cells.length) this.detach(J.cells);
        this.job = null;
      }
    }
    // falling bodies
    for (let i = this.bodies.length - 1; i >= 0; i--) { const b = this.bodies[i]; if (this._stepBody(b, dt, w)) { this._dispose(b); this.bodies.splice(i, 1); } }
  },
  // BX: a cut tree is felled, not dropped on your head: a loose cluster made only of logs breaks into wood you can
  // pick up (and the leaves it held rustle away), with no falling body and no damage. Buildings still collapse.
  isLog(id) { const d = BLOCKS[id]; return !!d && (/_log/.test(d.key) || /_log$/.test(d.drop || '')); },
  fell(cells) {
    const w = Game.world, counts = new Map(), done = new Set();
    let sx = 0, sy = 0, sz = 0, top = -1e9;
    for (let i = 0; i < cells.length; i += 4) { const k = BLOCKS[cells[i + 3]].drop || BLOCKS[cells[i + 3]].key; counts.set(k, (counts.get(k) || 0) + 1); sx += cells[i]; sy += cells[i + 1]; sz += cells[i + 2]; top = Math.max(top, cells[i + 1]); }
    const n = cells.length / 4, c = V3(sx / n + 0.5, sy / n, sz / n + 0.5);
    const gone = new Set(); for (let i = 0; i < cells.length; i += 4) gone.add(cells[i] + ',' + cells[i + 1] + ',' + cells[i + 2]);
    BX.edit.batch('collapse', () => {
      for (let i = 0; i < cells.length; i += 4) {
        BX.edit.set(cells[i], cells[i + 1], cells[i + 2], 0, 'collapse');
        if (i % 8 === 0) Entities.burst(w, V3(cells[i] + 0.5, cells[i + 1] + 0.5, cells[i + 2] + 0.5), cells[i + 3], 3, 0.8);
        // the crown: leaves within reach of this log and no longer near any other log go too
        for (let dy = -1; dy <= 3; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
          const x = cells[i] + dx, y = cells[i + 1] + dy, z = cells[i + 2] + dz, key = x + ',' + y + ',' + z;
          if (done.has(key)) continue; done.add(key);
          const id = w.getId(x, y, z);
          if (T_KIND[id] !== KIND.leaves) continue;
          let near = false;
          for (let qy = -2; qy <= 2 && !near; qy++) for (let qz = -2; qz <= 2 && !near; qz++) for (let qx = -2; qx <= 2 && !near; qx++) { const q = w.getId(x + qx, y + qy, z + qz); if (this.isLog(q) && !gone.has((x + qx) + ',' + (y + qy) + ',' + (z + qz))) near = true; }
          if (near) continue;
          BX.edit.set(x, y, z, 0, 'collapse');
          if (Math.random() < 0.08) Entities.burst(w, V3(x + 0.5, y + 0.5, z + 0.5), id, 2, 0.6);
          if (id === B.oak_leaves && Math.random() < 0.04) Entities.spawnDrop('apple', 1, V3(x + 0.5, y + 0.5, z + 0.5));
          else if (Math.random() < 0.03) Entities.spawnDrop('stick', 1, V3(x + 0.5, y + 0.5, z + 0.5));
        }
      }
    });
    const at = V3(c.x, Math.max(c.y - 1, (cells[1] || c.y)) + 0.5, c.z);
    for (const [k, m] of counts) if (ITEMS[k]) Entities.spawnDrop(k, m, at.clone().add(V3((Math.random() - 0.5) * 1.5, 0.3, (Math.random() - 0.5) * 1.5)));
    if (Audio.ready) Audio.material('leaves', 1.2);
    if (typeof VAudio !== 'undefined' && VAudio.thud) VAudio.thud(at, 0.5);
    BX.emit('collapse', { pos: [at.x, at.y, at.z], blocks: n, tree: true });
    return null;
  },
  detach(cells) {
    if (cells.length && cells.every((v, i) => i % 4 !== 3 || this.isLog(v))) return this.fell(cells);
    const w = Game.world, n = cells.length / 4;
    let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9, mxz = -1e9;
    for (let i = 0; i < cells.length; i += 4) { mnx = Math.min(mnx, cells[i]); mny = Math.min(mny, cells[i + 1]); mnz = Math.min(mnz, cells[i + 2]); mxx = Math.max(mxx, cells[i]); mxy = Math.max(mxy, cells[i + 1]); mxz = Math.max(mxz, cells[i + 2]); }
    const c = V3((mnx + mxx + 1) / 2, mny, (mnz + mxz + 1) / 2);
    const occ = new Set(); for (let i = 0; i < cells.length; i += 4) occ.add(this.key(cells[i], cells[i + 1], cells[i + 2]));
    const mb = new ModelBuilder(), blocks = [];
    for (let i = 0; i < cells.length; i += 4) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2], id = cells[i + 3];
      blocks.push([x - c.x + 0.5, y - c.y + 0.5, z - c.z + 0.5, id, x, y, z]);
      // only blocks with an open face need drawing
      let open = false; for (const [dx, dy, dz] of N6) if (!occ.has(this.key(x + dx, y + dy, z + dz))) { open = true; break; }
      if (!open || mb.n > 60000) continue;
      const tmp = new ModelBuilder(); blockModel(tmp, id, 1);
      mbAppend(mb, tmp, new THREE.Matrix4().makeTranslation(x - c.x + 0.5, y - c.y + 0.5, z - c.z + 0.5));
    }
    BX.edit.batch('collapse', () => { for (let i = 0; i < cells.length; i += 4) BX.edit.set(cells[i], cells[i + 1], cells[i + 2], 0, 'collapse'); });
    const geo = mb.geometry();
    const m = new THREE.Mesh(geo, this.mat), s = new THREE.Mesh(geo, this.shadowMat);
    m.frustumCulled = s.frustumCulled = false; m.userData.light = V4(0, 0, 0, 1); perObjectLight(m);
    Pipeline.scenes.gbuf.add(m); Pipeline.scenes.shadow.add(s);
    const seed = BX.hash(mnx, mny, mnz, n);
    const r = BX.rng(seed);
    const body = { m, s, geo, pos: c, vel: V3(0, 0, 0), rot: V3(), ang: V3((r() - 0.5) * 0.6, (r() - 0.5) * 0.3, (r() - 0.5) * 0.6), blocks, t: 0, seed, n, low: mny };
    // lowest block of every column is what touches down first
    const lowest = new Map();
    for (const b of blocks) { const k = b[4] + ',' + b[6]; const cur = lowest.get(k); if (!cur || b[5] < cur[5]) lowest.set(k, b); }
    body.feet = [...lowest.values()];
    this.bodies.push(body);
    if (Audio.ready) { const d = c.distanceTo(Audio.listener.pos); if (d < 80) { const k = Math.min(1, 20 / (d + 5)); for (let i = 0; i < 6; i++) Audio.burst({ buf: 'brown', type: 'lowpass', freq: 200 + Math.random() * 300, gain: 0.25 * k, attack: 0.05, decay: 0.4, delay: i * 0.12 }); Audio.material('wood', 0.8 * k); } }
    return body;
  },
  _stepBody(b, dt, w) {
    b.t += dt;
    b.vel.y -= 22 * dt;
    b.pos.addScaledVector(b.vel, dt);
    b.rot.addScaledVector(b.ang, dt * Math.min(1, b.t * 2));
    b.m.position.copy(b.pos); b.m.rotation.set(b.rot.x, b.rot.y, b.rot.z); b.m.updateMatrixWorld();
    b.s.position.copy(b.pos); b.s.rotation.copy(b.m.rotation); b.s.updateMatrixWorld();
    const l = w.getLight(Math.floor(b.pos.x), b.pos.y + 1, Math.floor(b.pos.z)); b.m.userData.light.set(l[0], l[1], l[2], l[3]);
    let hit = b.t > 8 || b.pos.y < 2;
    if (!hit) for (const f of b.feet) { if (T_SOLID[w.getId(Math.floor(b.pos.x + f[0]), Math.floor(b.pos.y + f[1] - 0.55), Math.floor(b.pos.z + f[2]))]) { hit = true; break; } }
    if (!hit) return false;
    this._shatter(b, w);
    return true;
  },
  _shatter(b, w) {
    const r = BX.rng(b.seed ^ 0x9e3779b9);
    const S = Q.name === 'low' ? 0.5 : 1;
    let bursts = 0;
    BX.edit.batch('collapse', () => {
      for (const bl of b.blocks) {
        const x = Math.floor(b.pos.x + bl[0]), y = Math.floor(b.pos.y + bl[1]), z = Math.floor(b.pos.z + bl[2]);
        const keep = r() < 0.32;
        if (keep && y > 1 && !T_SOLID[w.getId(x, y, z)] && w.getId(x, y, z) !== B.water) BX.edit.set(x, y, z, B.rubble !== undefined && r() < 0.5 ? B.rubble : bl[3], 'collapse');
        else if (bursts < 140 * S && r() < 0.6) { bursts++; Entities.burst(w, V3(x + 0.5, y + 0.5, z + 0.5), bl[3], 2, 1); }
      }
    });
    const c = b.pos.clone().add(V3(0, 0.5, 0));
    const l = w.getLight(Math.floor(c.x), c.y + 1, Math.floor(c.z));
    const dc = Effects.litColor([0.42, 0.38, 0.33], l);
    for (let i = 0; i < Math.min(60, 12 + b.n * 0.3) * S; i++) { const a = Math.random() * 6.283, rr = Math.sqrt(b.n) * 0.3; Effects.parts.push({ type: 0, p: c.clone().add(V3(Math.cos(a) * rr * Math.random(), Math.random(), Math.sin(a) * rr * Math.random())), v: V3(Math.cos(a) * 2.5, 0.5 + Math.random(), Math.sin(a) * 2.5), s: 0.6 + Math.random() * 0.6, grow: 0.9, c: dc, a: 0.5, life: 2 + Math.random() * 2, age: 0, rot: Math.random() * 6, g: -0.05 }); }
    // anyone underneath is crushed
    const R = Math.sqrt(b.n) * 0.6 + 1;
    for (const t of BX.damageables()) { if (t.civilian) continue; const dx = t.pos.x - b.pos.x, dz = t.pos.z - b.pos.z; if (dx * dx + dz * dz < R * R && Math.abs(t.pos.y - b.pos.y) < 3) BX.damage(t, t.isPlayer ? 8 : 70, null, 'collapse', { weapon: 'collapse', from: b.pos.clone() }); }
    if (typeof VAudio !== 'undefined' && VAudio.thud) VAudio.thud(c, Math.min(2, 0.5 + b.n / 60));
    if (window.Weapons) Weapons.shake(Math.min(1, b.n / 150 / Math.max(1, c.distanceTo(Pipeline.camera.position) / 10)));
    BX.emit('collapse', { pos: [c.x, c.y, c.z], blocks: b.n });
  },
  _dispose(b) { Pipeline.scenes.gbuf.remove(b.m); Pipeline.scenes.shadow.remove(b.s); b.geo.dispose(); },
};
BX.register(Collapse);

// a world reset clears everything combat owns (wrapped at init, when Game exists)
BX.register({ name: 'combat-reset', init() {
  const dispose0 = Game.disposeWorld;
  Game.disposeWorld = function () { for (const s of [Ballistics, Explosions, Fire, Collapse]) { try { s.reset(); } catch (e) { /* not ready yet */ } } if (window.Soldiers) try { Soldiers.reset(); } catch (e) { /* not ready */ } if (window.Battle) try { Battle.stop(true); } catch (e) { /* not ready */ } return dispose0.call(this); };
} });
