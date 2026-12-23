// ================================================================ vehicles: registry, rigid bodies, seats, cameras, damage, weapons, sound
// Public API (window.VEH): spawn(type, pos, yaw, opts), types, list, enter(v, seat), exit(), update(dt, game),
// damageables(), hit(v, amount, point, src), raycast(origin, dir, max), explode(pos, power, src), nearest(pos, r).
// Hooks the integrator can set: onReachOrbit(v), onEnter(v, seat), onExit(v), onDestroyed(v, src), onFire(v, shot).
// Everything is driven from Game.tick through VEH.update (see the "BX:" lines in 60_player.js and 85_game.js).
const VUP = V3(0, 1, 0);
// parts that never take part in collisions or hit boxes: spinning blades, landing gear, the parachute
const V_AIR = { plane: 1, heli: 1, rocket: 1, lander: 1 };
const V_PROBE_SKIP = /^(prop\d|rotor\d?|tail|chute|gear)$/;
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m4 = new THREE.Matrix4();
const _vm4 = new THREE.Matrix4(); // BX perf: wheel instance matrices
// a ring of scratch vectors for the physics sub-steps (no allocation per frame); a step uses far fewer than 128
const _VT = Array.from({ length: 128 }, () => V3()); let _vti = 0;
function vT() { _vti = (_vti + 1) & 127; return _VT[_vti]; }
const _v1 = V3(), _v2 = V3(), _v3 = V3(), _v4 = V3(), _v5 = V3(), _vc = V3(), _vn = V3();
const vDir = (yaw, pitch, out = V3()) => { const cp = Math.cos(pitch); return out.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp); };
const wrapA = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// how hard a block is to drive through: 1 foliage and glass, 2 timber, 3 soil and logs, 4 masonry, 5 rock, 9 never
let V_TOUGH = null;
function blockTough(id) {
  if (!V_TOUGH) {
    V_TOUGH = new Uint8Array(256).fill(5);
    for (let i = 0; i < BLOCKS.length; i++) {
      const b = BLOCKS[i]; if (!b) continue;
      const k = b.key || '';
      let t = 5;
      if (T_KIND[i] === KIND.leaves || T_KIND[i] === KIND.cross || /glass|thatch|torch|lily|reeds|cactus|snow_layer/.test(k)) t = 1;
      else if (/plank|door|ladder|table|chest|fence|lamp|bench|slab|stair|campfire/.test(k)) t = 2;
      else if (/log|bark|dirt|sand|gravel|snow|grass|clay|mud|forest|moss|scree|ice|mushroom|pumpkin|melon/.test(k)) t = 3;
      else if (/cobble|brick|terracotta|furnace/.test(k)) t = 4;
      if (b.hardness === Infinity || k === 'bedrock') t = 9;
      V_TOUGH[i] = t;
    }
  }
  return V_TOUGH[id];
}
// solid-only ray march (ignores water, plants and air); returns {t, x, y, z, nx, ny, nz, id} or null
function vRay(world, o, d, maxDist) {
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z);
  const tdx = sx ? Math.abs(1 / d.x) : 1e9, tdy = sy ? Math.abs(1 / d.y) : 1e9, tdz = sz ? Math.abs(1 / d.z) : 1e9;
  let tx = sx > 0 ? (x + 1 - o.x) * tdx : sx < 0 ? (o.x - x) * tdx : 1e9;
  let ty = sy > 0 ? (y + 1 - o.y) * tdy : sy < 0 ? (o.y - y) * tdy : 1e9;
  let tz = sz > 0 ? (z + 1 - o.z) * tdz : sz < 0 ? (o.z - z) * tdz : 1e9;
  let t = 0, nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < 160 && t <= maxDist; i++) {
    if (y >= 0 && y < WORLD_H) {
      const v = world.getBlock(x, y, z), id = v & 255;
      if (id && T_SOLID[id] && T_KIND[id] !== KIND.cross) {
        const boxes = collisionBoxes(id, v >> 8);
        if (!boxes) return { t, x, y, z, nx, ny, nz, id };
        let best = null;
        for (const b of boxes) { const h = rayBox(o, d, x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]); if (h && (!best || h.t < best.t)) best = h; }
        if (best && best.t <= maxDist) return { t: best.t, x, y, z, nx: best.nx, ny: best.ny, nz: best.nz, id };
      }
    }
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; } else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; } else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
  }
  return null;
}
function solidAt(world, x, y, z) {
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  if (by < 0 || by >= WORLD_H) return 0;
  const v = world.getBlock(bx, by, bz), id = v & 255;
  if (!id || !T_SOLID[id] || T_KIND[id] === KIND.cross) return 0;
  const boxes = collisionBoxes(id, v >> 8);
  if (boxes) { // BX perf: a plain loop (the closure was garbage on every probe)
    const fx = x - bx, fy = y - by, fz = z - bz; let inside = false;
    for (let i = 0; i < boxes.length; i++) { const b = boxes[i]; if (fx >= b[0] && fx <= b[3] && fy >= b[1] && fy <= b[4] && fz >= b[2] && fz <= b[5]) { inside = true; break; } }
    if (!inside) return 0;
  }
  return id;
}
// water surface height at a column near yHint, with the same Gerstner swell the water shader draws (approximate)
function waterSurface(world, x, z, yHint, t) {
  const bx = Math.floor(x), bz = Math.floor(z);
  let y0 = Math.floor(yHint) + 2, top = -1;
  for (let y = y0; y > y0 - 7; y--) { if (world.getId(bx, y, bz) === B.water) { top = y; break; } }
  if (top < 0) return null;
  while (top < WORLD_H - 1 && world.getId(bx, top + 1, bz) === B.water) top++;
  const ocean = world.gen.col(bx, bz).cont < -0.06 ? 1 : 0.16;
  return top + 0.875 + vSwell(x, z, t, ocean * (1 + U.uStorm.value * 0.9));
}
const V_WV = [[0.92, 0.39, 14.0, 0.105], [0.53, 0.85, 8.3, 0.062], [-0.31, 0.95, 4.9, 0.034], [0.99, -0.14, 2.9, 0.018]];
function vSwell(x, z, t, amp) {
  const px = x + (Math.sin(z * 0.093 + 1.7) + Math.sin(z * 0.231 - x * 0.117)) * 1.9, pz = z + (Math.sin(x * 0.079) + Math.sin(x * 0.197 + z * 0.141 + 2.1)) * 1.9;
  let h = 0;
  for (let i = 0; i < 4; i++) {
    const w = V_WV[i], l = Math.hypot(w[0], w[1]), dx = w[0] / l, dz = w[1] / l, L = w[2];
    const grp = 0.62 + 0.52 * Math.sin((-dz * px + dx * pz) * (0.9 / L) + i * 2.3 + t * 0.17) * Math.sin((dx * px + dz * pz) * (0.37 / L) - t * 0.21);
    const k = 6.2831853 / L, om = Math.sqrt(9.81 * k) * 0.78;
    h += w[3] * amp * grp * Math.sin(k * (dx * px + dz * pz) - om * t + i * 1.7);
  }
  return h - 0.02;
}

// the default cockpit window (see _camera): reach 2.6 m, a rounded window 0.55 by 0.42 of the screen a little above centre
const V_CLIP = [2.6, 0.55, 0.42, 0.12];
const V_PASS_KEYS = new Set(['Backquote', 'Tab', 'KeyM', 'KeyI', 'Comma', 'KeyB', 'KeyN', 'Enter', 'Slash', 'Escape']);
// vehicles whose Shift and C mean up and down
function vClimbs(def) { const p = def.phys; return p === 'heli' || p === 'jetpack' || p === 'airship' || p === 'lander' || p === 'rocket' || (p === 'boat' && def.hull && def.hull.sub); }
// the ground height from the world generator where chunks have not loaded yet (aircraft fly on over them)
function vGenGround(world, x, z) {
  try { const g = world.gen; if (g && g.column) return Math.max(g.column(x, z, {}).h + 1, SEA + 1); } catch (e) { /* no generator */ }
  return -1e9;
}
// how high a block step a ground vehicle drives over: one block for light wheeled vehicles, two for tanks and big trucks
function vStepH(def) {
  if (def.stepH !== undefined) return def.stepH;
  if (def.phys === 'tracked') return 2.1;
  if (def.phys === 'wheeled') return def.mass > 4000 ? 2.1 : 1.1;
  return 0;
}
// static share of the weight each contact point carries: the points ahead of and behind the centre of mass split it
// by the lever rule, so a tail wheel or a far rear axle is not loaded like a main wheel (returns fractions summing to 1)
function vLoads(pts, comZ) {
  const F = pts.filter((p) => p.z <= comZ), R = pts.filter((p) => p.z > comZ);
  if (!F.length || !R.length) return pts.map(() => 1 / pts.length);
  const zf = F.reduce((a, p) => a + p.z, 0) / F.length, zr = R.reduce((a, p) => a + p.z, 0) / R.length;
  const ff = clamp((zr - comZ) / (zr - zf), 0.08, 0.92);
  return pts.map((p) => (p.z <= comZ ? ff / F.length : (1 - ff) / R.length));
}
class Vehicle {
  constructor(type, def, pos, yaw, opts = {}) {
    this.type = type; this.def = def; this.id = opts.id ? opts.id : ++VEH._id; if (opts.id) VEH._id = Math.max(VEH._id, opts.id); this.team = opts.team || 0;
    this.pos = pos.clone(); this.quat = new THREE.Quaternion().setFromAxisAngle(VUP, yaw || 0);
    this.vel = V3(); this.angVel = V3(); this.force = V3(); this.torque = V3();
    this.mass = def.mass; const I = def.inertia || [def.mass, def.mass, def.mass];
    this.invI = V3(1 / I[0], 1 / I[1], 1 / I[2]);
    this.maxHealth = def.health; this.health = def.health; this.dead = false; this.wreckT = 0; this.burnT = 0;
    this.seats = def.seats.map((s, i) => Object.assign({ index: i, occupant: null, fireCd: 0, aimYaw: 0, aimPitch: 0, weapon: 0, ai: null, inp: { fire1: 0, fire2: 0, aimDir: V3(0, 0, -1), aim: false, player: false } }, s, { weapons: s.weapons ? s.weapons.map((w) => Object.assign({}, w)) : null }));
    this.ctl = { throttle: 0, steer: 0, up: 0, down: 0, boost: 0, brake: 0, roll: 0, pitch: 0, yaw: 0, rudder: 0, fw: 0, st: 0, zx: 0, aimYaw: undefined, aimPitch: 0, aimDir: V3(0, 0, -1) };
    this.ai = null;
    this.sleep = 0; this.asleep = false; this.age = 0; this.lastGroundY = -1e9; this.flown = false; this.lastHitBy = null; this.onGround = false; this.submerged = 0;
    this.rpm = 0; this.load = 0; this.throttleState = 0; this.lamps = 0; this.gear = 1; this.ammo = {};
    this.look = { light: V4(0, 0, 0, 1), paintA: V3(), paintB: V3(), paintC: V3(), wear: def.wear !== undefined ? def.wear : def.clean ? 0 : 0.32, dirt: def.dirt !== undefined ? def.dirt : def.clean ? 0.12 : 0.32, damage: 0, camo: def.clean ? -1 : def.camo || 0, trackL: 0, trackR: 0, seed: (this.id * 7.31) % 10, lamps: 0, hit: 0, exposed: 1, snow: 0 }; // BX: cleaner bodies; civilian cars a clean gloss
    const pal = (opts.paint || def.paint || [[0.32, 0.34, 0.22], [0.24, 0.22, 0.15], [0.12, 0.12, 0.1]]);
    this.look.paintA.fromArray(pal[0]); this.look.paintB.fromArray(pal[1] || pal[0]); this.look.paintC.fromArray(pal[2] || pal[0]);
    this.phys = VPhys[def.phys];
    this.state = {};
    this._build();
    const bb = this.model.bbox;
    // centre of mass: given, or over the middle of the wheels (a long gun barrel must not drag it forward)
    let cx = 0, cz = (bb.mn.z + bb.mx.z) * 0.5;
    if (def.wheels && def.wheels.length && (def.phys === 'wheeled' || def.phys === 'tracked')) { cx = 0; cz = 0; for (const w of def.wheels) { cx += w.x; cz += w.z; } cx /= def.wheels.length; cz /= def.wheels.length; }
    this.comL = V3().fromArray(def.com || [cx, bb.mn.y + (bb.mx.y - bb.mn.y) * 0.35, cz]);
    if (this.phys.init) this.phys.init(this);
    this.syncVisual(0);
  }
  _build() {
    const M = VEH.model(this.type);
    this.model = M;
    const S = Pipeline.scenes;
    this.root = new THREE.Group(); this.sroot = new THREE.Group(); this.groot = new THREE.Group();
    S.gbuf.add(this.root); S.shadow.add(this.sroot); S.glass.add(this.groot);
    this.meshes = []; this.nodes = {};
    const addTo = (built, g, s, gl, off) => {
      if (built.full) {
        const m = new THREE.Mesh(built.full, VMat.mat); m.userData.full = built.full; m.userData.lod = built.lod || built.full; VMat.bindMesh(m, this.look, off); g.add(m); this.meshes.push(m);
        const sm = new THREE.Mesh(built.lod || built.full, VMat.shadowMat); s.add(sm);
        if (s !== this.sroot) (this.partShadows || (this.partShadows = [])).push(sm);
      }
      if (built.glass) { const m = new THREE.Mesh(built.glass, VMat.glassMat); VMat.bindMesh(m, this.look); gl.add(m); m.renderOrder = 2; }
    };
    addTo(M.body, this.root, this.sroot, this.groot);
    // moving parts: pivots in the three parallel hierarchies
    for (const [name, P] of Object.entries(M.parts)) {
      const parent = P.parent ? this.nodes[P.parent] : { g: this.root, s: this.sroot, gl: this.groot };
      const node = { g: new THREE.Group(), s: new THREE.Group(), gl: new THREE.Group(), at: P.at };
      for (const k of ['g', 's', 'gl']) { node[k].position.fromArray(P.at); parent[k].add(node[k]); }
      const off = V3().fromArray(P.at); if (P.parent) off.add(V3().fromArray(M.parts[P.parent].at));
      addTo(P.built, node.g, node.s, node.gl, off);
      this.nodes[name] = node;
    }
    // wheels: a steer pivot with a spinning child
    // BX perf: all wheels of a vehicle are one instanced mesh (and one shadow caster); the steer, suspension and spin
    // pivots stay as empty groups whose matrices feed the instances (syncWheels)
    this.wheelNodes = [];
    if (M.wheel && !this.def.hideWheels) for (const w of this.def.wheels) {
      if (w.hidden) { this.wheelNodes.push(null); continue; }
      const node = { g: new THREE.Group(), s: new THREE.Group(), spin: [new THREE.Group(), new THREE.Group()], local: new THREE.Matrix4().makeRotationY(w.x < 0 ? Math.PI : 0) };
      node.g.add(node.spin[0]); node.s.add(node.spin[1]);
      const sc = (w.r || 1) / (this.def.wheelR || w.r || 1);
      for (const k of ['g', 's']) { node[k].position.set(w.x, w.y, w.z); node[k].scale.setScalar(sc); }
      this.wheelNodes.push(node);
    }
    const nW = this.wheelNodes.filter(Boolean).length;
    if (nW) {
      const m = new THREE.InstancedMesh(M.wheel.full, VMat.mat, nW); m.userData.full = M.wheel.full; m.userData.lod = M.wheel.lod; VMat.bindMesh(m, this.look); this.root.add(m); this.meshes.push(m);
      const sm = new THREE.InstancedMesh(M.wheel.lod, VMat.shadowMat, nW); this.sroot.add(sm);
      this.wheelIM = [m, sm];
    }
    // road wheels of tracked vehicles: one shared unit wheel geometry, scaled per wheel, spun from the track speed
    this.roadNodes = [];
    if (M.roadWheel) for (const w of this.def.wheels) {
      if (!w.road) continue;
      const m = new THREE.Object3D(), sm = new THREE.Object3D();
      for (const o of [m, sm]) { o.position.set(w.x, w.y, w.z); o.scale.setScalar(w.r); if (w.x < 0) o.rotation.y = Math.PI; }
      this.roadNodes.push({ m, sm, w });
    }
    if (this.roadNodes.length) {
      const n = this.roadNodes.length;
      const m = new THREE.InstancedMesh(M.roadWheel.full, VMat.mat, n); m.userData.full = M.roadWheel.full; m.userData.lod = M.roadWheel.lod; VMat.bindMesh(m, this.look); this.root.add(m); this.meshes.push(m);
      const sm = new THREE.InstancedMesh(M.roadWheel.lod, VMat.shadowMat, n); this.sroot.add(sm);
      this.roadIM = [m, sm];
    }
    this.syncWheels(true);
    // instrument needles over every dial the model registered
    this.needles = (M.gauges || []).map((gd) => {
      const m = new THREE.Mesh(VEH._needleFor(gd.r), VMat.mat); VMat.bindMesh(m, this.look);
      const N = V3().fromArray(gd.n).normalize(), Up = V3().fromArray(gd.up), R = Up.clone().cross(N).normalize(); Up.crossVectors(N, R);
      m.userData.base = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, Up, N));
      m.position.fromArray(gd.c).addScaledVector(N, 0.006); m.quaternion.copy(m.userData.base);
      this.root.add(m); this.meshes.push(m); m.userData.full = m.userData.lod = m.geometry;
      return { m, kind: gd.kind, max: gd.max || 1 };
    });
    // crew figures in occupied exposed seats
    this.crew = this.seats.map((s) => {
      if (!s.figure) return null;
      const g = new THREE.Mesh(VEH.crewGeo().full, VMat.mat); VMat.bindMesh(g, this.crewLook || (this.crewLook = Object.assign({}, this.look, { paintA: V3(0.3, 0.33, 0.22), camo: 0, wear: 0.6, damage: 0 })));
      const sh = new THREE.Mesh(VEH.crewGeo().lod, VMat.shadowMat);
      const parent = s.part ? this.nodes[s.part] : null;
      for (const [o, p] of [[g, parent ? parent.g : this.root], [sh, parent ? parent.s : this.sroot]]) { o.position.fromArray(s.figure); if (s.figureYaw) o.rotation.y = s.figureYaw; o.visible = false; p.add(o); }
      return { g, sh };
    });
  }
  dispose() {
    for (const r of [this.root, this.sroot, this.groot].concat(this.extraRoots || [])) r.parent && r.parent.remove(r);
  }
  // world-space transforms
  toWorld(local, out = V3()) { return out.copy(local).applyQuaternion(this.quat).add(this.pos); }
  dirWorld(local, out = V3()) { return out.copy(local).applyQuaternion(this.quat); }
  fwd(out = V3()) { return out.set(0, 0, -1).applyQuaternion(this.quat); }
  up(out = V3()) { return out.set(0, 1, 0).applyQuaternion(this.quat); }
  right(out = V3()) { return out.set(1, 0, 0).applyQuaternion(this.quat); }
  // the body turns about its centre of mass (comL, local); pos is the model origin on the ground
  comW(out = V3()) { return out.copy(this.comL).applyQuaternion(this.quat).add(this.pos); }
  pointVel(p, out = V3()) { return out.copy(this.angVel).cross(_v5.subVectors(p, this.comW(_vc))).add(this.vel); }
  addForce(f) { this.force.add(f); }
  addForceAt(f, p) { this.force.add(f); this.torque.add(_v5.subVectors(p, this.comW(_vc)).cross(f)); }
  addTorque(t) { this.torque.add(t); }
  get speed() { return this.vel.length(); }
  get yaw() { const f = this.fwd(_v4); return Math.atan2(-f.x, -f.z); }
  get driver() { return this.seats[0].occupant; }
  // integrate one sub-step (forces in world space)
  integrate(dt) {
    this.vel.addScaledVector(this.force, dt / this.mass);
    // torque to local, apply inverse inertia, back to world
    _q.copy(this.quat).invert();
    const tl = _v4.copy(this.torque).applyQuaternion(_q);
    tl.x *= this.invI.x; tl.y *= this.invI.y; tl.z *= this.invI.z;
    tl.applyQuaternion(this.quat);
    this.angVel.addScaledVector(tl, dt);
    const am = this.angVel.length(); if (am > 12) this.angVel.multiplyScalar(12 / am);
    const c = this.comW(_vc).addScaledVector(this.vel, dt);
    const w = this.angVel;
    _q2.set(w.x * dt * 0.5, w.y * dt * 0.5, w.z * dt * 0.5, 0).multiply(this.quat);
    this.quat.x += _q2.x; this.quat.y += _q2.y; this.quat.z += _q2.z; this.quat.w += _q2.w; this.quat.normalize();
    this.pos.copy(c).sub(_v5.copy(this.comL).applyQuaternion(this.quat));
    this.force.set(0, 0, 0); this.torque.set(0, 0, 0);
    if (!isFinite(this.pos.x + this.pos.y + this.pos.z + this.vel.x + this.vel.y + this.vel.z + this.quat.w)) { this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0); this.quat.set(0, 0, 0, 1); this.pos.copy(this._lastGood || this.pos); if (!isFinite(this.pos.x)) this.pos.set(0, 120, 0); }
    else if (this.age % 1 < dt) this._lastGood = this.pos.clone();
  }
  // impulse at a world point along normal n (vn = closing speed, negative when approaching)
  impulseAt(p, n, j) {
    this.vel.addScaledVector(n, j / this.mass);
    const r = _v5.subVectors(p, this.comW(_vc));
    const t = _v4.copy(r).cross(n).multiplyScalar(j);
    _q.copy(this.quat).invert(); t.applyQuaternion(_q); t.x *= this.invI.x; t.y *= this.invI.y; t.z *= this.invI.z; t.applyQuaternion(this.quat);
    this.angVel.add(t);
  }
  effMass(p, n) {
    const r = _v5.subVectors(p, this.comW(_vc));
    const rn = _v4.copy(r).cross(n);
    _q.copy(this.quat).invert(); rn.applyQuaternion(_q); rn.x *= this.invI.x; rn.y *= this.invI.y; rn.z *= this.invI.z; rn.applyQuaternion(this.quat);
    return 1 / (1 / this.mass + rn.cross(r).dot(n));
  }
  syncVisual(dt) {
    this.syncWheels(false);
    for (const r of [this.root, this.sroot, this.groot]) { r.position.copy(this.pos); r.quaternion.copy(this.quat); r.updateMatrixWorld(true); }
  }
  // BX perf: write the wheel pivots into the instanced wheel meshes (vehicle root space)
  syncWheels(first) {
    if (this.wheelIM) {
      let i = 0;
      for (const node of this.wheelNodes) {
        if (!node) continue;
        node.g.updateMatrix(); node.spin[0].updateMatrix();
        _vm4.multiplyMatrices(node.g.matrix, node.spin[0].matrix).multiply(node.local);
        this.wheelIM[0].setMatrixAt(i, _vm4); this.wheelIM[1].setMatrixAt(i, _vm4); i++;
      }
      for (const m of this.wheelIM) { m.instanceMatrix.needsUpdate = true; if (first) { m.computeBoundingSphere(); m.boundingSphere.radius += 0.5; } }
    }
    if (this.roadIM) {
      for (let i = 0; i < this.roadNodes.length; i++) { const o = this.roadNodes[i].m; o.updateMatrix(); this.roadIM[0].setMatrixAt(i, o.matrix); this.roadIM[1].setMatrixAt(i, o.matrix); }
      for (const m of this.roadIM) { m.instanceMatrix.needsUpdate = true; if (first) { m.computeBoundingSphere(); m.boundingSphere.radius += 0.5; } }
    }
  }
}

const VEH = {
  _id: 0, types: {}, list: [], projectiles: [], models: {}, inited: false, gravityScale: 1, wrecksMax: 16,
  seated: null, camMode: 'chase', flightMode: 'arcade', aim: { yaw: 0, pitch: 0 }, freeLook: { yaw: 0, pitch: 0, t: 9 }, mdx: 0, mdy: 0,
  blend: null, shakeAmt: 0, hudEl: null, voices: [], lights: [], marks: null, time: 0, orbitAlt: 2600,
  onReachOrbit: null, onEnter: null, onExit: null, onDestroyed: null, onFire: null, onHit: null,

  // ---------------------------------------------------------------- registry
  define(key, def) { def.key = key; this.types[key] = def; return def; },
  get typeList() { return Object.keys(this.types); },
  model(type) {
    if (this.models[type]) return this.models[type];
    const def = this.types[type];
    const src = def.model();
    const out = { body: src.vb.build(), parts: {}, wheel: null, src };
    for (const [k, p] of Object.entries(src.parts || {})) out.parts[k] = { built: p.vb.build(), at: p.at, parent: p.parent };
    if (src.wheels && !def.wheels) def.wheels = src.wheels;
    if (src.wheels && src.wheels.some((w) => w.road)) { const rv = new VB(); vRoadWheel(rv, 1); out.roadWheel = rv.build(); }
    if (src.wheels && src.wheels.length) {
      const wv = new VB();
      if (src.wheelFn) src.wheelFn(wv); else if (src.meshWheels) meshWheelModel(wv, src.wheelR, src.wheelW); else if (!src.tracked) wheelModel(wv, src.wheelR || 0.4, src.wheelW || 0.25, { style: def.rims || src.rims }); // BX: alloy rims on civilian cars
      out.wheel = wv.full.n ? wv.build() : null;
      def.wheelR = src.wheelR;
    }
    if (src.hull && !def.hull) def.hull = src.hull;
    if (src.decks && !def.decks) def.decks = src.decks;   // walkable ship decks (moving platforms, see 59f)
    out.gauges = src.vb.gauges || [];
    if (src.gear && !def.gear) def.gear = src.gear;
    // bounding box of the body for hits, probes and entering: spinning blades, gear and chutes do not count
    const skip = (k) => V_PROBE_SKIP.test(k) || (def.bboxSkip && def.bboxSkip.includes(k));
    const mn = V3(1e9, 1e9, 1e9), mx = V3(-1e9, -1e9, -1e9);
    const pts = [];
    const grow = (geo, off) => { if (!geo) return; const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + off[0], y = pos.getY(i) + off[1], z = pos.getZ(i) + off[2]; mn.min(_v1.set(x, y, z)); mx.max(_v1); pts.push(x, y, z); } };
    grow(out.body.lod, [0, 0, 0]);
    for (const [k, p] of Object.entries(out.parts)) { if (skip(k)) continue; const at = p.at.slice(); if (p.parent) { const pa = out.parts[p.parent].at; at[0] += pa[0]; at[1] += pa[1]; at[2] += pa[2]; } grow(p.built.lod, at); }
    out.bbox = { mn, mx };
    // how high the origin sits above the ground when spawned
    let low = mn.y;
    for (const w of (def.wheels || []).concat(def.gear || [])) low = Math.min(low, w.y - w.r);
    def.spawnY = Math.max(0, -low) + 0.05;
    if (!def.inertia) { const L = mx.z - mn.z, W = mx.x - mn.x, H = mx.y - mn.y, m = def.mass; def.inertia = [m / 12 * (H * H + L * L), m / 12 * (W * W + L * L), m / 12 * (W * W + H * H)]; }
    if (!def.probes) def.probes = this._probes(pts, mn, mx, def);
    this.models[type] = out;
    return out;
  },
  // hull contact points: the outermost vertex of the body in each cell of a coarse grid, so the cloud follows the
  // real shape (wings, hulls, turrets) instead of a box. Wheeled and tracked vehicles drop points below clearance.
  _probes(pts, mn, mx, def) {
    const cx = (mn.x + mx.x) / 2, cy = (mn.y + mx.y) / 2, cz = (mn.z + mx.z) / 2;
    const ground = def.phys === 'wheeled' || def.phys === 'tracked';
    const minY = ground ? Math.max(mn.y, def.clearance !== undefined ? def.clearance : mn.y) : -1e9;
    const want = def.probeCount || 64;
    let cell = Math.max(0.5, Math.cbrt((mx.x - mn.x) * (mx.y - mn.y) * (mx.z - mn.z)) / 4.5), out = [];
    for (let iter = 0; iter < 8; iter++) {
      const best = new Map();
      for (let i = 0; i < pts.length; i += 3) {
        const x = pts[i], y = Math.max(pts[i + 1], minY), z = pts[i + 2];
        const k = Math.floor((x - mn.x) / cell) + ',' + Math.floor((y - mn.y) / cell) + ',' + Math.floor((z - mn.z) / cell);
        const d = ((x - cx) / (mx.x - mn.x + 0.1)) ** 2 + ((y - cy) / (mx.y - mn.y + 0.1)) ** 2 + ((z - cz) / (mx.z - mn.z + 0.1)) ** 2;
        const b = best.get(k);
        if (!b || d > b[3]) best.set(k, [x, y, z, d]);
      }
      out = [...best.values()].map((b) => [b[0] * 0.98 + cx * 0.02, b[1] * 0.98 + cy * 0.02, b[2] * 0.98 + cz * 0.02]);
      if (out.length <= want * 1.3) break;
      cell *= 1.25;
    }
    // the lowest points of a ground vehicle sit at the clearance height, under the whole footprint
    if (ground) for (const x of [mn.x * 0.9, 0, mx.x * 0.9]) for (const z of [mn.z * 0.92, mx.z * 0.92]) out.push([x, minY, z]);
    return out;
  },
  _needleFor(r) { this._needles = this._needles || {}; const k = r.toFixed(3); return this._needles[k] || (this._needles[k] = needleGeo(r * 0.85)); },
  crewGeo() { if (!this._crew) { const vb = new VB(); crewModel(vb); this._crew = vb.build(); } return this._crew; },
  ensureInit() {
    if (this.inited) return;
    this.inited = true;
    VMat.init();
    this._needle = needleGeo(0.04);
    // the sky darkens toward space as a rocket climbs: map camera height to a much higher atmospheric altitude
    if (!Sky._vehWrapped) { const orig = Sky.render.bind(Sky); Sky.render = (alt) => orig(alt > 420 ? alt + Math.pow((alt - 420) / 1000, 2.2) * 26000 : alt); Sky._vehWrapped = true; }
    addEventListener('mousemove', (e) => { const g = window.__ashlar && window.__ashlar.Game; if (this.seated && g && g.state === 'playing' && (document.pointerLockElement || g.testMode)) { this.mdx += e.movementX || 0; this.mdy += e.movementY || 0; } });
    VMarks.init();
    this._hud();
  },
  reset() {
    for (const v of this.list) v.dispose();
    this.list.length = 0; this.projectiles.length = 0; this.seated = null; this.blend = null;
    for (const p of this.projectiles) if (p.mesh) p.mesh.parent && p.mesh.parent.remove(p.mesh);
    if (this.hudEl) this.hudEl.style.display = 'none';
    if (VMarks.mesh) VMarks.clear();
    this.voices.forEach((vo) => vo && vo.stop());
    this.voices = [];
  },

  // ---------------------------------------------------------------- spawning
  spawn(type, pos, yaw = 0, opts = {}) {
    this.ensureInit();
    const def = this.types[type];
    if (!def) throw new Error('unknown vehicle type ' + type + '; known: ' + Object.keys(this.types).join(', '));
    this.model(type);
    const p = pos ? (pos.isVector3 ? pos.clone() : V3(pos[0], pos[1], pos[2])) : this._spawnPoint(type).add(V3(0, def.spawnY || 0, 0));
    const v = new Vehicle(type, def, p, yaw, opts);
    this.list.push(v);
    return v;
  },
  _spawnPoint() {
    const g = window.__ashlar && window.__ashlar.Game, p = g && g.player;
    if (!p) return V3(0, 120, 0);
    const d = p.lookDir(); d.y = 0; d.normalize();
    const x = p.pos.x + d.x * 7, z = p.pos.z + d.z * 7;
    return V3(x, g.world.surfaceY(Math.floor(x), Math.floor(z)) + 1.0, z);
  },
  remove(v) { if (this.seated && this.seated.v === v) this.exit(); v.dispose(); const i = this.list.indexOf(v); if (i >= 0) this.list.splice(i, 1); },
  nearest(pos, maxDist = 5) {
    let best = null, bd = maxDist;
    for (const v of this.list) {
      if (v.dead) continue;
      // distance to the hull box, not just the centre
      const l = _v1.copy(pos).sub(v.pos).applyQuaternion(_q.copy(v.quat).invert());
      const bb = v.model.bbox;
      const dx = Math.max(bb.mn.x - l.x, 0, l.x - bb.mx.x), dy = Math.max(bb.mn.y - l.y, 0, l.y - bb.mx.y - 0.5), dz = Math.max(bb.mn.z - l.z, 0, l.z - bb.mx.z);
      const d = Math.hypot(dx, dy, dz);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  },

  // ---------------------------------------------------------------- seats
  enter(v, seatIndex) {
    const g = window.__ashlar.Game, p = g.player;
    if (!p || v.dead) return false;
    let i = seatIndex !== undefined ? seatIndex : v.seats.findIndex((s) => !s.occupant);
    if (i < 0 || v.seats[i].occupant) return false;
    if (this.seated) this._leaveSeat();
    const cam = Pipeline.camera;
    this.blend = { t: 0, dur: 0.55, pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov, exit: false };
    v.seats[i].occupant = 'player';
    this.seated = { v, seat: v.seats[i] };
    v.asleep = false; v.sleep = 0;
    this.aim.yaw = v.yaw; this.aim.pitch = v.def.phys === 'plane' ? 0 : -0.12;
    this.freeLook.yaw = 0; this.freeLook.pitch = 0; this.freeLook.t = 9;
    this.camDist = null;
    Effects.setOutline(null); U.uBreak.value.w = 0; p.mining = null; p.flying = false;
    if (v.phys.onEnter) v.phys.onEnter(v, v.seats[i]);
    if (this.onEnter) this.onEnter(v, v.seats[i]);
    if (this.hudEl) this.hudEl.style.display = '';
    UI.toast(v.def.name + (i ? ' · ' + v.seats[i].role : ''), 2.2);
    this.showHints(v, v.seats[i]);
    Audio.init();
    return true;
  },
  _leaveSeat() { if (!this.seated) return; if (this.seated.v.look.clip) this.seated.v.look.clip.x = 0; this.seated.seat.occupant = null; this.seated = null; },
  exit(force) {
    if (!this.seated) return false;
    const { v, seat } = this.seated, g = window.__ashlar.Game, p = g.player;
    const cam = Pipeline.camera;
    // look for a clear spot beside the vehicle, then behind, then on top
    const bb = v.model.bbox;
    const tries = [[bb.mx.x + 0.9, 0.2, 0], [bb.mn.x - 0.9, 0.2, 0], [0, 0.2, bb.mx.z + 1.1], [0, 0.2, bb.mn.z - 1.1], [bb.mx.x + 0.9, 0.2, bb.mn.z * 0.5], [0, bb.mx.y + 0.3, 0]];
    let spot = null;
    for (const t of tries) {
      const w = v.toWorld(V3(t[0], t[1], t[2]));
      for (let dy = 0; dy < 4 && !spot; dy++) { const y = Math.floor(w.y) + dy; if (!aabbHits(g.world, w.x, y + 0.01, w.z, 0.3, 1.8)) spot = V3(w.x, y + 0.01, w.z); }
      if (spot) break;
    }
    if (!spot && !force) { UI.toast('No room to get out here'); return false; }
    if (!spot) spot = v.toWorld(V3(0, bb.mx.y + 0.5, 0));
    // hand the camera back with a short blend
    this.blend = { t: 0, dur: 0.45, pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov, exit: true };
    p.pos.copy(spot); p.vel.copy(v.vel).multiplyScalar(0.6); p.onGround = false; p.peakY = p.pos.y;
    _e.setFromQuaternion(cam.quaternion, 'YXZ');
    p.yaw = p.camYaw = _e.y; p.pitch = p.camPitch = clamp(_e.x, -1.4, 1.4);
    seat.occupant = null; this.seated = null; if (v.look.clip) v.look.clip.x = 0;
    if (v.phys.onExit) v.phys.onExit(v);
    if (this.onExit) this.onExit(v);
    if (this.hudEl) this.hudEl.style.display = 'none';
    VAudio.cockpit(null);
    return true;
  },
  switchSeat(i) {
    if (!this.seated) return;
    const v = this.seated.v;
    if (i >= v.seats.length || v.seats[i].occupant) return;
    this.seated.seat.occupant = null;
    v.seats[i].occupant = 'player'; this.seated.seat = v.seats[i];
    this.blend = { t: 0, dur: 0.3, pos: Pipeline.camera.position.clone(), quat: Pipeline.camera.quaternion.clone(), fov: Pipeline.camera.fov };
    UI.toast(v.def.name + ' · ' + v.seats[i].role, 1.6);
    this.showHints(v, v.seats[i]);
  },
  // V cycles the outside chase view, the cockpit (the vehicle's own interior, no tinted glass) and the open view
  // (first person with the vehicle hidden, only the HUD and crosshair, as in Blockfront)
  cycleView() { this.camMode = this.camMode === 'chase' ? 'cockpit' : this.camMode === 'cockpit' ? 'open' : 'chase'; },
  _viewVisibility() {
    const s = this.seated, want = s ? this.camMode : 'chase', v = s ? s.v : null;
    if (this._viewV && (this._viewV !== v || this._viewMode !== want)) { const o = this._viewV; o.root.visible = true; o.groot.visible = true; this._viewV = null; }
    if (v && want !== 'chase') { v.root.visible = want !== 'open'; v.groot.visible = false; this._viewV = v; this._viewMode = want; }
  },
  seatOf(p) { return this.seated ? this.seated.seat : null; },
  // called from Player.update: the rider's body rides along with the seat
  riderUpdate(p, dt) {
    const { v, seat } = this.seated;
    const eye = v.toWorld(_v1.fromArray(seat.eye || [0, 1.5, 0]));
    p.pos.set(eye.x, eye.y - 1.62, eye.z); p.vel.copy(v.vel); p.onGround = true; p.peakY = null; p.inWater = false; p.headWater = false;
    p.target = null; p.mining = null;
  },
  // keys while playing; returns true when the key was used by the vehicle layer
  onKey(code, p) {
    this.ensureInit();
    if (!this.seated) {
      if (code === 'KeyH') return this.openMenu();
      if (code !== 'KeyE') return false;
      if (p.target && BLOCKS[p.target.id].use) return false;
      const v = this.nearest(p.pos.clone().add(V3(0, 0.9, 0)), 3.2);
      if (!v) return false;
      return this.enter(v);
    }
    const v = this.seated.v;
    if (code === 'Escape' || code === 'F1' || code === 'F3') return false;
    if (code === 'KeyE') { this.exit(); return true; }
    if (code === 'KeyV') { this.cycleView(); this.blend = { t: 0, dur: 0.3, pos: Pipeline.camera.position.clone(), quat: Pipeline.camera.quaternion.clone(), fov: Pipeline.camera.fov }; UI.toast(this.camMode === 'cockpit' ? 'Cockpit view' : this.camMode === 'open' ? 'Open view' : 'Outside view', 1.4); if (this.hintEl && !this.hintEl.classList.contains('off')) this.showHints(v, this.seated.seat); return true; }
    if (code === 'KeyH') { if (this.hintEl && !this.hintEl.classList.contains('off')) { this.hintT = 0; this.hintEl.classList.add('off'); } else this.showHints(v, this.seated.seat, true); return true; }
    if (code === 'KeyO' && (v.def.phys === 'plane')) { this.flightMode = this.flightMode === 'arcade' ? 'mouse' : 'arcade'; v.state.arcGround = undefined; UI.toast(this.flightMode === 'arcade' ? 'Easy flying: the plane flies where the mouse points' : 'Realistic flying: real lift, drag and stalls (M for easy flying)', 3); return true; }
    if (code === 'KeyL') { v.lamps = v.lamps ? 0 : 1; return true; }
    if (/^Digit[1-9]$/.test(code)) { this.switchSeat(Number(code.slice(5)) - 1); return true; }
    if (v.phys.onKey && v.phys.onKey(v, code, this.seated.seat)) return true;
    // every other key stays with the vehicle (no weather, dropping items or flying toggles while seated); the game's
    // own screens still open: the console, the map, the minimap, scores, the shop, chat and the mode skip
    return !V_PASS_KEYS.has(code);
  },

  // ---------------------------------------------------------------- per frame
  update(dt, game) {
    if (!this.list.length && !this.blend && !this.projectiles.length && !VDebris.list.length) return;
    this.ensureInit();
    this.time += dt;
    // the area system owns gravity (the Moon is light): vehicles follow it
    if (typeof Areas !== 'undefined' && Areas.gravity > 0) this.gravityScale = Areas.gravity > 2 ? Areas.gravity / 9.81 : Areas.gravity;
    const world = game.world, cam = Pipeline.camera;
    const p = game.player;
    // aim from the mouse while seated
    if (this.seated) {
      const s = 0.0022 * Settings.sensitivity;
      this.aim.yaw = wrapA(this.aim.yaw - this.mdx * s); this.aim.pitch = clamp(this.aim.pitch - this.mdy * s, -1.45, 1.45);
      if (this.mdx || this.mdy) { this.freeLook.yaw = clamp(this.freeLook.yaw - this.mdx * s, -2.6, 2.6); this.freeLook.pitch = clamp(this.freeLook.pitch - this.mdy * s, -0.9, 0.8); this.freeLook.t = 0; }
      this.freeLook.t += dt;
      this.mdx = this.mdy = 0;
      this.frameDt = dt;
      this._readControls(p);
    }
    // fixed sub-steps keep stiff springs stable at any frame rate
    const steps = Math.min(8, Math.max(1, Math.ceil(dt / (1 / 120))));
    const h = dt / steps;
    // ships with walkable decks this frame (moving platforms, see 59f)
    this.ships.length = 0; for (const v of this.list) if (v.def.decks) this.ships.push(v);
    for (const v of this.list) {
      v.age += dt;
      // standing on a ship's deck: move with it first, then the vehicle's own physics
      if (v._deck) this._deckCarry(v);
      v._deckHit = null;
      const cx = Math.floor(v.pos.x), cz = Math.floor(v.pos.z);
      // parked vehicles wait for their chunk; anything in the air keeps flying over terrain still streaming in
      if (!world.isLoaded(cx, cz)) {
        // an aircraft in flight never freezes over terrain still streaming in: it flies on over the generated ground
        // (it used to hang in mid air, or fly into a ridge it could not see and crash when the chunks arrived)
        const flying = V_AIR[v.def.phys] && !v.asleep && (v.onGround ? v.driver && v.speed > 15 : v.flown || v.speed > 8);   // a take off run counts too
        if (!flying) { v._skip = 'chunk'; if (this.seated && this.seated.v === v) this._visual(v, dt, world, cam); continue; }
        const gg = vGenGround(world, v.pos.x, v.pos.z) + 2;
        if (v.pos.y < gg) { v.pos.y = gg; if (v.vel.y < 0) v.vel.y = 0; }
      }
      else { if (!v.onGround && v.speed > 8) v.flown = true; if ((v.age * 4 | 0) !== ((v.age - dt) * 4 | 0)) v.lastGroundY = world.surfaceY(cx, cz); }
      if (v.asleep) { if (v.driver || v.vel.lengthSq() > 0.01) v.asleep = false; else { v._skip = 'asleep'; if (v._deck) this._deckRecord(v); this._visual(v, dt, world, cam); continue; } }
      v._skip = v.remote ? 'remote' : '';   // diagnostics: why a vehicle did not simulate this frame
      if (v.remote) { this._remoteStep(v, dt); this._damageState(v, dt, world); this._weapons(v, dt); this._visual(v, dt, world, cam); continue; }
      this._seatInputs(v, dt);
      for (let k = 0; k < steps; k++) {
        v.addForce(_v1.set(0, -9.81 * v.mass * this.gravityScale * (v.def.gravity !== undefined ? v.def.gravity : 1), 0));
        v.phys.step(v, h, world);
        v.integrate(h);
        this._collideWorld(v, h, world);
      }
      // sleep when parked and settled
      if (!v.driver && v.vel.lengthSq() < 0.02 && v.angVel.lengthSq() < 0.01 && (v.onGround || v.submerged > 0.2)) { v.sleep += dt; if (v.sleep > 1.5 && !v.burnT) { v.asleep = true; v.vel.set(0, 0, 0); v.angVel.set(0, 0, 0); } } else v.sleep = 0;
      if (v.pos.y < -40) { this.remove(v); continue; }
      if (v._deckHit || v._deck) this._deckRecord(v);
      this._vehicleContacts(v);
      this._damageState(v, dt, world);
      this._weapons(v, dt);
      this._visual(v, dt, world, cam);
    }
    this._projectiles(dt, world);
    VDebris.update(dt, world);
    this._camera(dt, cam, world, game);
    VMarks.update(dt);
    VAudio.update(dt, this.list, cam);
    this._updateHud(dt);
    this._hintsTick(dt);
    this._viewVisibility();
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5);
  },
  // the player's keys and mouse become raw inputs for their seat; the driver's seat also steers the vehicle
  _readControls(p) {
    const { v, seat } = this.seated, K = p.keys, c = this._raw || (this._raw = { aimDir: V3() });
    c.fw = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
    // the keys apart, for aircraft: W S throttle, the arrows are the stick
    c.ws = (K.has('KeyW') ? 1 : 0) - (K.has('KeyS') ? 1 : 0); c.ud = (K.has('ArrowUp') ? 1 : 0) - (K.has('ArrowDown') ? 1 : 0);
    c.ad = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0); c.lr = (K.has('ArrowRight') ? 1 : 0) - (K.has('ArrowLeft') ? 1 : 0);
    c.st = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0);
    c.up = K.has('Space') ? 1 : 0; c.down = K.has('KeyC') ? 1 : 0;   // not Ctrl: Ctrl with W closes the browser tab
    c.boost = K.has('ShiftLeft') || K.has('ShiftRight') ? 1 : 0;
    // one meaning per key in each class of vehicle (see VEH.keyMap): things that climb (helicopters, the jetpack,
    // airships, balloons, landers, rockets, submarines) go up on Shift (or Space) and down on C (or Ctrl); planes
    // throttle on Shift and C; cars and boats keep Shift for boost and Space for the brake
    if (vClimbs(v.def)) { c.up = c.up || c.boost; c.boost = 0; }
    c.zx = (K.has('KeyX') ? 1 : 0) - (K.has('KeyZ') ? 1 : 0);
    c.aimYaw = this.aim.yaw; c.aimPitch = this.aim.pitch;
    vDir(c.aimYaw, c.aimPitch, c.aimDir);
    // creative time skip (T) does nothing while seated
    K.delete('KeyT');
    const inp = seat.inp;
    inp.fire1 = p.mouse.left ? 1 : 0; inp.fire2 = p.mouse.right ? 1 : 0; inp.aimDir.copy(c.aimDir); inp.player = true;
    if (seat.index === 0) this._drive(v, c, this.flightMode);
  },
  _drive(v, c, mode) {
    const ctl = v.ctl;
    ctl.fw = c.fw; ctl.st = c.st; ctl.zx = c.zx || 0; ctl.up = c.up; ctl.down = c.down; ctl.boost = c.boost;
    ctl.aimYaw = c.aimYaw; ctl.aimPitch = c.aimPitch; ctl.aimDir.copy(c.aimDir);
    if (v.phys.controls) v.phys.controls(v, c, mode);
  },
  /*
    AI driving. A seat taken with VEH.enterAI(v, seatIndex, occupant) is driven by v.ai (the driver's seat) or by
    seat.ai (any other seat, falling back to v.ai.fire for gunners). Fields, all optional:
      throttle  -1..1   ground: drive and reverse; boats: propeller; planes: 0..1 absolute throttle;
                        helicopters and the lander: forward (+) or back (-) tilt
      steer     -1..1   ground and boats: wheel or rudder, right positive; planes: rudder;
                        helicopters and the lander: sideways tilt, right positive
      brake     bool    wheel brakes (ground and planes)
      collective -1..1  helicopters and the lander: climb (+) or sink (-); submarine: surface (+) or dive (-)
      pitch, roll, yaw  -1..1 direct plane surfaces, used when direct is true (otherwise planes fly toward the aim)
      direct    bool    planes: fly with pitch, roll, yaw instead of the aim point
      aimYaw, aimPitch  radians, world frame: where turrets and guns point; planes fly toward it; helicopters face it
      fire, fire2  bool  primary and secondary weapons of that seat
      boost     bool    afterburner or boost
  */
  _seatInputs(v, dt) {
    const drv = v.seats[0].occupant, ctl = v.ctl;
    if (drv && drv !== 'player' && v.ai && !v.dead) {
      const a = v.ai, c = this._aiRaw || (this._aiRaw = { aimDir: V3() });
      c.fw = a.throttle || 0; c.st = a.steer || 0; c.zx = a.roll || 0; c.boost = a.boost ? 1 : 0;
      const col = a.collective || 0;
      c.up = Math.max(a.brake ? 1 : 0, col > 0 ? col : 0); c.down = col < 0 ? -col : 0;
      c.aimYaw = a.aimYaw !== undefined ? a.aimYaw : v.yaw; c.aimPitch = a.aimPitch !== undefined ? a.aimPitch : 0;
      vDir(c.aimYaw, c.aimPitch, c.aimDir);
      c.pitch = a.pitch || 0; c.roll = a.roll || 0; c.yaw = a.yaw || 0;
      this.frameDt = this.frameDt || dt;
      this._drive(v, c, a.direct ? 'direct' : 'ai');
    } else if (drv !== 'player') {
      ctl.throttle = 0; ctl.steer = 0; ctl.fw = 0; ctl.st = 0; ctl.zx = 0; ctl.up = 0; ctl.down = 0; ctl.boost = 0; ctl.brake = v.dead ? 1 : 0.6; ctl.pitch = ctl.roll = ctl.yaw = ctl.rudder = 0; ctl.aimYaw = undefined;
      if (v.state.thr !== undefined && !drv && v.def.phys === 'plane') v.state.thr = Math.max(0, v.state.thr - dt * 0.3);
    }
    for (const s of v.seats) {
      const o = s.occupant, inp = s.inp;
      if (o === 'player') continue;
      inp.player = false;
      const a = o ? (s.index === 0 ? v.ai : s.ai || null) : null;
      if (!a || v.dead) { inp.fire1 = inp.fire2 = 0; inp.aim = false; continue; }
      inp.fire1 = a.fire ? 1 : 0; inp.fire2 = a.fire2 ? 1 : 0;
      if (a.aimYaw !== undefined) { vDir(a.aimYaw, a.aimPitch || 0, inp.aimDir); inp.aim = true; } else inp.aim = false;
    }
  },
  // hand a seat to a non-player occupant (a soldier, a script); returns false if the seat is taken
  enterAI(v, seatIndex = 0, occupant = 'ai') {
    if (!v || v.dead) return false;
    const s = v.seats[seatIndex];
    if (!s || s.occupant) return false;
    s.occupant = occupant || 'ai';
    v.asleep = false; v.sleep = 0;
    if (seatIndex === 0 && !v.ai) v.ai = {};
    if (v.phys.onEnter) v.phys.onEnter(v, s);
    if (this.onEnter) this.onEnter(v, s, occupant);
    return true;
  },
  exitAI(v, occupant) {
    if (!v) return false;
    let done = false;
    for (const s of v.seats) if (s.occupant && s.occupant !== 'player' && (occupant === undefined || s.occupant === occupant)) { s.occupant = null; s.ai = null; done = true; }
    if (done && this.onExit) this.onExit(v, occupant);
    return done;
  },

  // ---------------------------------------------------------------- collision against blocks
  _collideWorld(v, dt, world) {
    const def = v.def, probes = v.probes || def.probes;
    let contacts = 0;
    const ram = def.ram || 1, ramSpeed = def.ramSpeed || 5;
    // ground vehicles climb single blocks: a low probe inside a block whose top is within a step of the wheels
    // pushes the hull up instead of back, as long as there is headroom above that block
    const stepH = vStepH(def);
    if (def._wheelBase === undefined) def._wheelBase = def.wheels && def.wheels.length ? Math.min(...def.wheels.map((w) => w.y - w.r)) : 0;
    const stepLocalY = def.stepProbeY !== undefined ? def.stepProbeY : def._wheelBase + stepH * 0.95 + 0.1;
    // only while upright with wheels recently on the ground, measured from the highest wheel contact
    const canStep = stepH && v.state.groundAge !== undefined && v.state.groundAge < 0.3 && v.up(_v4).y > 0.75;
    const gY = canStep ? v.state.groundY : 0;
    const hvx = v.vel.x, hvz = v.vel.z, hsp = Math.hypot(hvx, hvz), com = v.comW(_v5);
    const cxw = com.x, czw = com.z;
    const n = _vn;
    let stepRise = 0, stepN = 0, stepZ = 0;
    for (let i = 0; i < probes.length; i++) {
      const lp = probes[i];
      const wp = v.toWorld(_v1.set(lp[0], lp[1], lp[2]), _v2);
      const id = solidAt(world, wp.x, wp.y, wp.z);
      if (!id) continue;
      const pv = v.pointVel(wp, _v3);
      const bx = Math.floor(wp.x), by = Math.floor(wp.y), bz = Math.floor(wp.z);
      const fx = wp.x - bx, fy = wp.y - by, fz = wp.z - bz;
      const boxes = collisionBoxes(id, world.getBlock(bx, by, bz) >> 8);
      let topY = 1; if (boxes) { topY = 0; for (let k = 0; k < boxes.length; k++) if (boxes[k][4] > topY) topY = boxes[k][4]; }
      const tough = blockTough(id);
      let depth = 0, step = false;
      n.set(0, 1, 0);
      // the top of the whole column within step reach (a staircase or a two block wall), not just this block
      let colTop = by + topY;
      if (canStep && lp[1] < stepLocalY) for (let yy = by + 1; yy - gY < stepH + 0.05 && solidAt(world, wp.x, yy + 0.5, wp.z); yy++) colTop = yy + 1;
      if (canStep && lp[1] < stepLocalY && colTop - gY <= stepH && colTop - gY > -stepH - 0.5 && (colTop - gY <= 0.6 || (wp.x - cxw) * hvx + (wp.z - czw) * hvz > 0 || hsp < 0.5) && !solidAt(world, wp.x, colTop + 0.5, wp.z) && !solidAt(world, wp.x, colTop + 1.5, wp.z) && !(tough <= Math.min(ram, 2))) { depth = colTop - wp.y; step = true; }
      else {
        // push out along the shallowest open face, preferring the one the probe came through
        let bestS = 1e9;
        for (let f = 0; f < 6; f++) {
          const ax = f < 2 ? (f === 0 ? 1 : -1) : 0, ay = f === 2 ? 1 : f === 3 ? -1 : 0, az = f === 4 ? 1 : f === 5 ? -1 : 0;
          const d = f === 0 ? 1 - fx : f === 1 ? fx : f === 2 ? topY - fy : f === 3 ? fy : f === 4 ? 1 - fz : fz;
          if (solidAt(world, bx + ax + 0.5, by + ay + 0.5, bz + az + 0.5) && !(f === 2 && boxes)) continue;
          const along = pv.x * ax + pv.y * ay + pv.z * az;
          const sc = d - (along < 0 ? Math.min(0.25, -along * dt * 2) : 0) + (f === 2 ? -0.05 : 0);
          if (sc < bestS) { bestS = sc; depth = d; n.set(ax, ay, az); }
        }
        if (bestS === 1e9) { depth = topY - fy; n.set(0, 1, 0); }
      }
      // BX: a plane rolling on its wheels rides up over low bumps instead of slamming into them (wing tips and the
      // nose caught every one-block lump at take off speed and wrecked the plane)
      if (def.phys === 'plane' && v.state.arcGround && !step) {
        let top = by + topY; for (let yy = by + 1; yy < by + 3 && solidAt(world, wp.x, yy + 0.5, wp.z); yy++) top = yy + 1;
        if (top - v.pos.y < 1.6) { n.set(0, 1, 0); depth = Math.max(0, top - wp.y); }
      }
      const vn = pv.dot(n);
      const impact = -vn;
      // drive straight through weak blocks at speed
      if (!step && tough <= ram && impact > ramSpeed * (tough / Math.max(ram, 1)) && n.y < 0.7) {
        this._breakBlock(world, bx, by, bz, id, v);
        v.vel.addScaledVector(n, Math.min(impact, 2.5) * (tough * 0.12) * (3000 / Math.max(v.mass, 1500)));
        continue;
      }
      contacts++;
      if (step) { if (depth > stepRise) stepRise = depth; stepN++; stepZ += lp[2]; continue; }
      const em = v.effMass(wp, n);
      if (vn < 0) {
        v.impulseAt(wp, n, -(1.12) * vn * em * 0.5);
        // friction along the surface
        const tv = _v3.addScaledVector(n, -vn);
        const tl = tv.length();
        if (tl > 1e-4) { const mu = n.y > 0.5 ? (stepH && lp[1] < stepLocalY ? 0.12 : (def.bellyFriction || 0.6)) : 0.35; const jt = Math.min(tl * em * 0.5, mu * -vn * em * 0.5); v.impulseAt(wp, tv.multiplyScalar(-1 / tl), jt); }
        if (impact > 9) this._crash(v, impact, wp, world, bx, by, bz, id);
      }
      v.pos.addScaledVector(n, Math.min(depth, 0.35) * 0.6);
      if (n.y > 0.5) v.onGround = true;
    }
    // climbing a block: lift the whole hull kinematically (no point impulses and no leftover upward speed, so it
    // neither flips nor hops), faster when driving faster, then the suspension takes the weight again
    if (stepN) {
      const rate = clamp(hsp * 1.1, def.climbRate || 2.2, 4.5);
      v.pos.y += Math.min(stepRise + 0.02, rate * dt);
      // a bouncy buggy hops off a block edge it hits at speed (Blockfront), others are lifted onto it
      if (def.bouncy && hsp > 4) { const kick = clamp(hsp * 0.42 * def.bouncy, 2, 8); if (v.vel.y < kick) v.vel.y = kick; }
      else if (v.vel.y < 0) v.vel.y = 0;
      v.onGround = true;
      v.state.groundAge = 0;   // resting on the step: keep climbing even while the wheels are briefly off the ground
    }
    return contacts;
  },
  _crash(v, impact, wp, world, bx, by, bz, id) {
    if (v.crashCd > v.age) return;
    v.crashCd = v.age + 0.35;
    const dmg = (impact - 8) * (v.def.crashDamage || 4);
    wp = wp.clone();
    this.hit(v, dmg, wp, 'crash');
    Effects.dust(world, wp, Materials.avgLinear[BLOCKS[id].layers[0]], 10, 1.2);
    VAudio.thud(wp, Math.min(1, impact / 25));
    this.shake(Math.min(1, impact / 20), v);
    // big crashes break nearby weak blocks
    if (impact > 16) for (let dx = -1; dx <= 1; dx++) for (let dy = 0; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const i2 = world.getId(bx + dx, by + dy, bz + dz); if (i2 && T_SOLID[i2] && blockTough(i2) <= 3 && Math.random() < 0.5) this._breakBlock(world, bx + dx, by + dy, bz + dz, i2, v); }
  },
  _breakBlock(world, x, y, z, id, v) {
    if (window.BX && BX.breakBlock) { BX.breakBlock(x, y, z, v); return; }
    const c = V3(x + 0.5, y + 0.5, z + 0.5);
    Entities.burst(world, c, id, T_KIND[id] === KIND.leaves ? 10 : 18, 1);
    world.setBlock(x, y, z, 0);
    Audio.breakBlock(BLOCKS[id].sound);
  },
  // vehicles shove each other with a simple sphere test on their hull boxes
  _vehicleContacts(v) {
    const rv = v.model.bbox, ra = Math.max(rv.mx.x - rv.mn.x, rv.mx.z - rv.mn.z) * 0.38;
    for (const o of this.list) {
      if (o === v || o.id < v.id) continue;
      if (v.def.decks || o.def.decks) { if (v.def.decks && (!o.def.decks || v.mass >= o.mass)) this._shipContact(v, o); else this._shipContact(o, v); continue; }
      const ro = o.model.bbox, rb = Math.max(ro.mx.x - ro.mn.x, ro.mx.z - ro.mn.z) * 0.38;
      const d = _v1.subVectors(o.pos, v.pos); const dl = d.length();
      if (dl > ra + rb || dl < 1e-3) continue;
      d.multiplyScalar(1 / dl);
      const pen = ra + rb - dl, rel = _v2.subVectors(o.vel, v.vel).dot(d);
      const wa = o.mass / (v.mass + o.mass), wb = 1 - wa;
      v.pos.addScaledVector(d, -pen * wa * 0.5); o.pos.addScaledVector(d, pen * wb * 0.5);
      if (rel < 0) { v.vel.addScaledVector(d, rel * wa * 1.2); o.vel.addScaledVector(d, -rel * wb * 1.2); if (-rel > 7) { this.hit(v, -rel * 3, v.pos, o); this.hit(o, -rel * 3, o.pos, v); } }
      v.asleep = o.asleep = false;
    }
  },

  // ---------------------------------------------------------------- damage
  hit(v, amount, point, src) {
    if (!v || amount <= 0) return;
    if (v.remote && window.NetSync && NetSync.active && !NetSync.isHost) { NetSync.vehHit(v, amount, point, src); return; } // BX: the host applies vehicle damage
    if (v.dead) { v.health -= amount; return; }
    v.asleep = false;
    v.health -= amount * (v.def.armor || 1);
    v.look.hit = Math.min(1, v.look.hit + amount / 120);
    v.lastHitBy = src;
    if (this.onHit) this.onHit(v, amount, point, src);
    if (v.health <= 0) this.destroy(v, src);
  },
  destroy(v, src) {
    if (v.dead) return;
    v.dead = true; v.health = 0; v.wreckT = 0; v.burnT = 22; v.look.damage = 0.15;
    const c = v.toWorld(V3(0, (v.model.bbox.mn.y + v.model.bbox.mx.y) * 0.5, 0));
    this.explode(c, v.def.wreckPower || 3, v);
    v.vel.y += 4 + Math.random() * 3; v.angVel.add(V3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 2));
    if (this.seated && this.seated.v === v) {
      const p = window.__ashlar.Game.player;
      this.exit(true);
      p.damage(8, window.__ashlar.Game, null, 'explosion');
    }
    for (const s of v.seats) s.occupant = s.occupant === 'player' ? null : s.occupant;
    if (v.phys.onDestroy) v.phys.onDestroy(v);
    if (this.onDestroyed) this.onDestroyed(v, src);
    // keep a bounded number of wrecks around
    const wrecks = this.list.filter((o) => o.dead);
    if (wrecks.length > this.wrecksMax) this.remove(wrecks[0]);
  },
  // the fallback blast when no combat core (BX) is installed: fireball, smoke, a few broken blocks, splash damage
  explode(pos, power = 1, src) {
    if (window.BX && BX.explode && !this._inBX) { this._inBX = true; try { BX.explode(pos, power, src); } finally { this._inBX = false; } this._splash(pos, power, src); return; }
    const g = window.__ashlar.Game, world = g.world;
    const r = 1.2 + power * 0.9;
    // fireball, sparks and a rising smoke column
    for (let i = 0; i < 18 + power * 6; i++) { const d = V3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize(); Effects.parts.push({ type: 1, p: pos.clone().addScaledVector(d, Math.random() * r * 0.4), v: d.multiplyScalar(3 + Math.random() * 6 * Math.sqrt(power)), s: 0.5 + Math.random() * power * 0.4, grow: 1.2, c: [40, 16, 4], a: 1, life: 0.25 + Math.random() * 0.35, age: 0, rot: 0, g: -2 }); }
    for (let i = 0; i < 14 + power * 3; i++) { const d = V3(Math.random() - 0.5, Math.random() * 0.6 + 0.2, Math.random() - 0.5); Effects.parts.push({ type: 1, p: pos.clone(), v: d.multiplyScalar(14 + Math.random() * 10), s: 0.03, grow: -0.02, c: [30, 14, 3], a: 1, life: 0.5 + Math.random() * 0.8, age: 0, rot: 0, g: 9 }); }
    const l = world.getLight(Math.floor(pos.x), pos.y + 1, Math.floor(pos.z));
    for (let i = 0; i < 10 + power * 4; i++) { const c = Effects.litColor([0.16, 0.15, 0.14], l); Effects.parts.push({ type: 0, p: pos.clone().add(V3((Math.random() - 0.5) * r, Math.random() * r * 0.6, (Math.random() - 0.5) * r)), v: V3((Math.random() - 0.5) * 2, 1.5 + Math.random() * 2.5, (Math.random() - 0.5) * 2), s: 0.8 + Math.random() * power * 0.4, grow: 1.1 + power * 0.2, c, a: 0.65, life: 3 + Math.random() * 4, age: 0, rot: Math.random() * 6, g: -0.15 }); }
    this.flashes = this.flashes || []; this.flashes.push({ x: pos.x, y: pos.y + 0.5, z: pos.z, t: 0, power });
    // crater: break blocks inside a small, noisy sphere
    const br = Math.min(3.5, 0.6 + power * 0.55);
    for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) for (let dz = -3; dz <= 3; dz++) {
      const d = Math.hypot(dx, dy, dz); if (d > br + Math.random() * 0.6) continue;
      const x = Math.floor(pos.x) + dx, y = Math.floor(pos.y) + dy, z = Math.floor(pos.z) + dz;
      const id = world.getId(x, y, z); if (!id || id === B.water || id === B.lava) continue;
      const t = blockTough(id); if (t >= 9 || t > 2 + power * 0.8) continue;
      if (Math.random() < 0.35) Entities.burst(world, V3(x + 0.5, y + 0.5, z + 0.5), id, 4, 1); world.setBlock(x, y, z, 0);
    }
    VAudio.boom(pos, power);
    this.shake(Math.min(1.2, power * 0.6 / Math.max(1, pos.distanceTo(Pipeline.camera.position) / 12)));
    this._splash(pos, power, src);
  },
  _splash(pos, power, src) {
    const r = 2 + power * 1.6;
    for (const v of this.list) { const d = v.pos.distanceTo(pos); if (v !== src && d < r + 2) this.hit(v, power * 60 * (1 - d / (r + 2)), pos, src); }
    const g = window.__ashlar.Game, p = g.player;
    if (p && !this.seated && !(window.BX && BX.explode)) { const d = p.pos.distanceTo(pos); if (d < r) p.damage(Math.ceil(power * 6 * (1 - d / r)), g, pos, 'explosion'); }
    if (typeof Creatures !== 'undefined' && !(window.BX && BX.explode)) for (const c of Creatures.list) { const d = c.pos.distanceTo(pos); if (d < r) Creatures.damage(c, power * 8 * (1 - d / r), pos); }
  },
  shake(a, v) { if (!this.seated || !v || this.seated.v === v) this.shakeAmt = Math.min(1.5, Math.max(this.shakeAmt, a)); },
  _damageState(v, dt, world) {
    const f = v.health / v.maxHealth;
    v.look.hit = Math.max(0, v.look.hit - dt * 3);
    const ep = v.def.engine ? v.toWorld(_v1.fromArray(v.def.engine)) : v.toWorld(_v1.set(0, v.model.bbox.mx.y * 0.7, 0));
    if (v.dead) {
      v.wreckT += dt; v.look.damage = Math.min(1, v.look.damage + dt * 0.25);
      if (v.burnT > 0) v.burnT -= dt;
    }
    const smoking = v.dead ? v.wreckT < 120 : f < 0.6;
    if (smoking) {
      v.smokeT = (v.smokeT || 0) - dt;
      if (v.smokeT <= 0) {
        v.smokeT = v.dead ? 0.12 : f < 0.3 ? 0.08 : 0.2;
        const l = world.getLight(Math.floor(ep.x), ep.y + 1, Math.floor(ep.z));
        const dark = v.dead || f < 0.3 ? 0.05 : 0.22;
        Effects.parts.push({ type: 0, p: ep.clone().add(V3((Math.random() - 0.5) * 0.5, 0.2, (Math.random() - 0.5) * 0.5)), v: V3((Math.random() - 0.5) * 0.6 - v.vel.x * 0.1, 1.4 + Math.random(), (Math.random() - 0.5) * 0.6 - v.vel.z * 0.1), s: 0.4 + Math.random() * 0.3, grow: v.dead ? 0.9 : 0.6, c: Effects.litColor([dark, dark, dark * 0.95], l), a: v.dead ? 0.55 : 0.4, life: v.dead ? 5 : 3, age: 0, rot: Math.random() * 6, g: -0.25 });
      }
    }
    v.burning = (v.dead && v.burnT > 0) || (!v.dead && f < 0.3);
    if (v.burning) v.firePos = ep.clone();
    // slow burn damage below a third of health
    if (!v.dead && f < 0.3 && f > 0) { v.health -= dt * v.maxHealth * 0.012; if (v.health <= 0) this.destroy(v, v.lastHitBy); }
  },
  addLights(out) {
    if (!this.list.length && !this.flashes) return;
    const t = this.time;
    for (const v of this.list) {
      if (v.burning && v.firePos) out.push({ x: v.firePos.x, y: v.firePos.y + 0.3, z: v.firePos.z, color: [1, 0.42, 0.1], power: v.dead ? 4 : 2.4, radius: 14, type: 5, flicker: 0.85 + Math.sin(t * 13 + v.id) * 0.08 + Math.sin(t * 29 + v.id * 3) * 0.07 });
      if (v.lamps && !v.dead && v.def.lampPos) { const lp = v.toWorld(_v1.fromArray(v.def.lampPos)); out.push({ x: lp.x, y: lp.y, z: lp.z, color: [1, 0.92, 0.78], power: 2.2, radius: 16, type: 1, held: true, flicker: 1 }); }
      if (v.lightList) for (const l of v.lightList) out.push(l);
    }
    if (this.flashes) {
      for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; f.t += 1 / 60; const k = Math.max(0, 1 - f.t / 0.35); if (k <= 0) { this.flashes.splice(i, 1); continue; } out.push({ x: f.x, y: f.y, z: f.z, color: [1, 0.55, 0.2], power: 14 * k * Math.sqrt(f.power), radius: 10 + f.power * 4, type: 1, flicker: 1 }); }
      if (!this.flashes.length) this.flashes = null;
    }
    for (const p of this.projectiles) if (p.light) out.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z, color: p.light, power: p.lightPower || 1.5, radius: 8, type: 1, held: true, flicker: 1 });
  },
  // things weapons can hit: one entry per vehicle with a centre, a radius and a hit callback
  damageables() {
    return this.list.map((v) => { const bb = v.model.bbox; const c = v.toWorld(V3((bb.mn.x + bb.mx.x) / 2, (bb.mn.y + bb.mx.y) / 2, (bb.mn.z + bb.mx.z) / 2)); return { vehicle: v, center: c, radius: Math.max(bb.mx.x - bb.mn.x, bb.mx.y - bb.mn.y, bb.mx.z - bb.mn.z) * 0.55, team: v.team, dead: v.dead, hit: (amount, point, src) => this.hit(v, amount, point, src) }; });
  },
  // ray against vehicle hull boxes (oriented); returns {vehicle, t, point} or null
  raycast(o, d, maxDist = 500, ignore) {
    let best = null;
    for (const v of this.list) {
      if (v === ignore) continue;
      const bb = v.model.bbox;
      const rr = Math.max(bb.mx.x - bb.mn.x, bb.mx.y - bb.mn.y, bb.mx.z - bb.mn.z);
      const oc = _v1.subVectors(v.pos, o); const tc = oc.dot(d);
      if (tc < -rr || tc > maxDist + rr || oc.lengthSq() - tc * tc > rr * rr) continue;
      _q.copy(v.quat).invert();
      const lo = _v2.subVectors(o, v.pos).applyQuaternion(_q), ld = _v3.copy(d).applyQuaternion(_q);
      const h = rayBox(lo, ld, bb.mn.x, bb.mn.y, bb.mn.z, bb.mx.x, bb.mx.y, bb.mx.z);
      if (h && h.t <= maxDist && (!best || h.t < best.t)) best = { vehicle: v, t: h.t, point: o.clone().addScaledVector(d, h.t) };
    }
    return best;
  },

  // ---------------------------------------------------------------- weapons and projectiles
  _weapons(v, dt) {
    for (const s of v.seats) {
      s.fireCd -= dt;
      if (!s.weapons || v.dead) continue;
      const inp = s.inp;
      // turrets and gun mounts follow the aim of whoever sits in this seat
      if (s.turret) this._aimTurret(v, s, dt, s.occupant && (inp.player || inp.aim) ? inp.aimDir : null);
      if (!s.occupant) continue;
      const ctl = inp;
      for (let wi = 0; wi < s.weapons.length; wi++) {
        const w = s.weapons[wi];
        const pressed = w.button === 2 ? ctl.fire2 : ctl.fire1;
        w.cd = (w.cd || 0) - dt;
        if (!pressed || w.cd > 0) continue;
        if (w.ammo !== undefined) { v.ammo[w.name] = v.ammo[w.name] === undefined ? w.ammo : v.ammo[w.name]; if (v.ammo[w.name] <= 0) continue; v.ammo[w.name]--; }
        w.cd = 1 / w.rate;
        // a salvo fires every muzzle at once (a ship's main battery); a muzzle may name its own part (a turret's guns)
        const shots = w.salvo ? w.muzzles.length : 1;
        for (let si = 0; si < shots; si++) {
        w.barrel = ((w.barrel || 0) + 1) % (w.muzzles.length);
        const m = w.muzzles[w.barrel];
        const node = (typeof m[3] === 'string' && v.nodes[m[3]]) || (w.part ? v.nodes[w.part] : null);
        const mp = V3(m[0], m[1], m[2]);
        let dir = w.dir ? V3(w.dir[0], w.dir[1], w.dir[2]).normalize() : V3(0, 0, -1);
        if (node) { node.g.updateMatrixWorld(true); mp.applyMatrix4(node.g.matrixWorld); dir.transformDirection(node.g.matrixWorld); }
        else { v.toWorld(mp, mp); v.dirWorld(dir, dir); }
        // fixed side guns (gunship) swing toward the aim point inside a cone
        if (w.aimCone && (inp.player || inp.aim) && dir.dot(inp.aimDir) > Math.cos(w.aimCone)) dir.copy(inp.aimDir);
        if (w.dropDir) dir = v.dirWorld(V3(0, -1, 0)).multiplyScalar(0.2).add(v.fwd(V3()).multiplyScalar(0.01)).normalize();
        if (w.spread) dir.add(V3((Math.random() - 0.5) * w.spread, (Math.random() - 0.5) * w.spread, (Math.random() - 0.5) * w.spread)).normalize();
        const vel = dir.clone().multiplyScalar(w.speed).add(v.vel);
        this.fire(w.kind, mp, vel, v, w);
        if (w.recoil) v.addForceAt(dir.clone().multiplyScalar(-w.recoil * 60), mp);
        if (w.kind !== 'bomb' && w.kind !== 'torpedo') this._muzzleFlash(mp, dir, w);
        if (si === 0) VAudio.gun(mp, w.kind, w.caliber || 1);
        }
        if (s.occupant === 'player') this.shake(w.kind === 'shell' ? 0.5 : 0.05, v);
      }
    }
  },
  _aimTurret(v, s, dt, aimDir) {
    const t = s.turret;
    let ld = null;
    // aim point far along the view ray, expressed in the vehicle frame
    if (aimDir) { _q.copy(v.quat).invert(); ld = _v1.copy(aimDir).applyQuaternion(_q); }
    this._aimOne(v, t, s, dt, ld, null);
    // linked turrets (a ship's main battery) follow the same aim, each with its own facing and limits
    if (t.links) { const lk = s._lk || (s._lk = t.links.map(() => ({ aimYaw: 0, aimPitch: 0 }))); for (let i = 0; i < t.links.length; i++) this._aimOne(v, t.links[i], lk[i], dt, ld, t); }
  },
  _aimOne(v, t, st, dt, ld, base) {
    const yawNode = v.nodes[t.yaw], pitchNode = t.pitch ? v.nodes[t.pitch] : null;
    if (!yawNode) return;
    const yawOffset = t.yawOffset || 0, yawLimit = t.yawLimit !== undefined ? t.yawLimit : base ? base.yawLimit : undefined;
    const minP = t.minPitch !== undefined ? t.minPitch : base && base.minPitch !== undefined ? base.minPitch : -0.15;
    const maxP = t.maxPitch !== undefined ? t.maxPitch : base && base.maxPitch !== undefined ? base.maxPitch : 0.35;
    let wantYaw = st.aimYaw, wantPitch = st.aimPitch;
    if (ld) {
      wantYaw = Math.atan2(-ld.x, -ld.z) - yawOffset;
      wantPitch = Math.atan2(ld.y, Math.hypot(ld.x, ld.z));
      if (yawLimit) wantYaw = clamp(wrapA(wantYaw), -yawLimit, yawLimit);
      wantPitch = clamp(wantPitch, minP, maxP);
    }
    const dy = wrapA(wantYaw - st.aimYaw), rate = (t.rate || (base && base.rate) || 1.2) * dt;
    st.aimYaw = wrapA(st.aimYaw + clamp(dy, -rate, rate));
    st.aimPitch += clamp(wantPitch - st.aimPitch, -rate * 0.8, rate * 0.8);
    for (const k of ['g', 's', 'gl']) {
      if (!yawNode[k]) continue;
      if (!pitchNode || pitchNode === yawNode) yawNode[k].rotation.set(pitchNode ? st.aimPitch : 0, st.aimYaw + yawOffset, 0, 'YXZ');
      else { yawNode[k].rotation.set(0, st.aimYaw + yawOffset, 0); if (pitchNode[k]) pitchNode[k].rotation.set(st.aimPitch, 0, 0); }
    }
  },
  _muzzleFlash(p, dir, w) {
    const big = w.kind === 'shell' ? 1 : w.kind === 'rocket' || w.kind === 'missile' ? 0.5 : 0.25;
    for (let i = 0; i < 3 + big * 6; i++) Effects.parts.push({ type: 1, p: p.clone().addScaledVector(dir, Math.random() * big * 1.5), v: dir.clone().multiplyScalar(4 + Math.random() * 6).add(V3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)), s: 0.08 + big * 0.5 * Math.random(), grow: 0.5, c: [30, 18, 6], a: 1, life: 0.05 + Math.random() * 0.06, age: 0, rot: 0, g: 0 });
    if (big >= 1) for (let i = 0; i < 12; i++) Effects.parts.push({ type: 0, p: p.clone(), v: dir.clone().multiplyScalar(2 + Math.random() * 5).add(V3((Math.random() - 0.5) * 3, Math.random(), (Math.random() - 0.5) * 3)), s: 0.5, grow: 1.4, c: Effects.litColor([0.4, 0.38, 0.35], [0, 0, 0, 1]), a: 0.5, life: 1.5 + Math.random() * 1.5, age: 0, rot: Math.random() * 6, g: -0.1 });
    this.flashes = this.flashes || []; this.flashes.push({ x: p.x, y: p.y, z: p.z, t: 0.2, power: big });
  },
  // projectile kinds: bullet (tracer), shell, rocket, missile, bomb, torpedo
  fire(kind, pos, vel, src, w = {}) {
    const p = { kind, pos: pos.clone(), vel: vel.clone(), src, age: 0, life: kind === 'bomb' ? 40 : kind === 'torpedo' ? 30 : kind === 'bullet' ? 2.5 : 12, dmg: w.dmg || (kind === 'bullet' ? 9 : 120), power: w.power || (kind === 'shell' ? 1.6 : kind === 'bomb' ? 3.5 : kind === 'torpedo' ? 3 : kind === 'rocket' || kind === 'missile' ? 1.4 : 0) };
    if (kind === 'rocket' || kind === 'missile' || kind === 'bomb' || kind === 'torpedo') { p.mesh = new THREE.Mesh(VEH.ordnance(kind).full, VMat.mat); VMat.bindMesh(p.mesh, src.look); Pipeline.scenes.gbuf.add(p.mesh); }
    if (kind === 'rocket' || kind === 'missile') { p.light = [1, 0.5, 0.15]; p.lightPower = 2; p.thrust = w.thrust || 60; }
    if (kind === 'shell') { p.light = [1, 0.6, 0.25]; p.lightPower = 0.8; }
    if (this.onFire) this.onFire(src, p);
    this.projectiles.push(p);
    return p;
  },
  ordnance(kind) {
    this._ord = this._ord || {};
    if (this._ord[kind]) return this._ord[kind];
    const vb = new VB();
    if (kind === 'bomb') { vb.lathe([[0.001, -0.75], [0.12, -0.6], [0.2, -0.3], [0.2, 0.25], [0.12, 0.55], [0.06, 0.7]], 12, { kind: VK.paint, py: -1, color: [0.6, 0.6, 0.55] }); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; vb.box([Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.72], [Math.abs(Math.cos(a)) * 0.13 + 0.01, Math.abs(Math.sin(a)) * 0.13 + 0.01, 0.12], { kind: VK.paint, py: -1, color: [0.6, 0.6, 0.55] }); } vb.box([0, 0, -0.1], [0.205, 0.02, 0.02], { color: [0.7, 0.6, 0.1] }); }
    else if (kind === 'torpedo') { vb.lathe([[0.001, -1.6], [0.15, -1.45], [0.22, -1.1], [0.22, 1.1], [0.1, 1.5], [0.001, 1.55]], 12, { kind: VK.steel, color: [0.4, 0.4, 0.38] }); }
    else { vb.lathe([[0.001, -0.6], [0.05, -0.45], [0.06, 0.5], [0.04, 0.6]], 10, { kind: VK.paint, py: -1, color: [0.75, 0.75, 0.72] }); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; vb.box([Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.5], [Math.abs(Math.cos(a)) * 0.06 + 0.005, Math.abs(Math.sin(a)) * 0.06 + 0.005, 0.08], { kind: VK.paint, py: -1 }); } }
    return (this._ord[kind] = vb.build());
  },
  _projectiles(dt, world) {
    const g = window.__ashlar.Game;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      const prev = p.pos.clone();
      const inWater = world.getId(Math.floor(p.pos.x), Math.floor(p.pos.y), Math.floor(p.pos.z)) === B.water;
      if (p.kind === 'torpedo') {
        const h = waterSurface(world, p.pos.x, p.pos.z, p.pos.y, U.uTime.value);
        if (h !== null && p.pos.y < h) { p.vel.y *= 0.9; p.vel.y += (h - 1.6 - p.pos.y) * dt * 3; const hv = Math.hypot(p.vel.x, p.vel.z) || 1; p.vel.x += p.vel.x / hv * 18 * dt; p.vel.z += p.vel.z / hv * 18 * dt; if (hv > 24) { p.vel.x *= 24 / hv; p.vel.z *= 24 / hv; } if (Math.random() < 0.6) Effects.parts.push({ type: 0, p: p.pos.clone().add(V3(0, 0.3, 0)), v: V3(0, 1.2, 0), s: 0.06, grow: 0.15, c: [0.6, 0.65, 0.7], a: 0.5, life: 1.2, age: 0, rot: 0, g: -0.5 }); }
        else p.vel.y -= 9.81 * dt;
      } else {
        p.vel.y -= 9.81 * dt * this.gravityScale * (p.kind === 'bullet' ? 0.5 : 1);
        if (p.thrust && p.age < 2.5) { const d = p.vel.clone().normalize(); p.vel.addScaledVector(d, p.thrust * dt); }
        if (inWater) p.vel.multiplyScalar(1 - dt * 6);
      }
      p.pos.addScaledVector(p.vel, dt);
      const seg = p.pos.clone().sub(prev), len = seg.length();
      if (len > 1e-5) {
        seg.multiplyScalar(1 / len);
        const hb = vRay(world, prev, seg, len);
        // BX: a missile flies beside its own aircraft for a moment and must not blow it up
        const hv = this.raycast(prev, seg, len, p.age < (p.src && p.src.def && V_AIR[p.src.def.phys] ? 1.2 : 0.15) ? p.src : null);
        let hitP = null, hitV = null;
        if (hv && (!hb || hv.t < hb.t)) { hitP = hv.point; hitV = hv.vehicle; } else if (hb) hitP = prev.clone().addScaledVector(seg, hb.t);
        // creatures and the integrator's soldiers
        if (!hitP && typeof Creatures !== 'undefined' && p.kind === 'bullet') { const c = Creatures.raycast(prev, seg, len); if (c) { Creatures.damage(c.creature, p.dmg * 0.4, prev); hitP = prev.clone().addScaledVector(seg, c.t); } }
        if (window.BX && BX.projectileHit && !hitP) { const r = BX.projectileHit(prev, seg, len, p); if (r) hitP = r.point || p.pos.clone(); }
        if (hitP) { this._impact(p, hitP, hitV, hb, world, g); this._killProj(i); continue; }
        if (p.kind === 'bomb' || p.kind === 'shell') { const wl = waterSurface(world, p.pos.x, p.pos.z, p.pos.y, U.uTime.value); if (wl !== null && p.pos.y < wl && prev.y >= wl) { Effects.splash(world, V3(p.pos.x, wl, p.pos.z)); if (p.kind === 'bomb') { this.explode(V3(p.pos.x, wl - 0.5, p.pos.z), p.power * 0.7, p.src); this._killProj(i); continue; } } }
      }
      // visuals: tracer glows, rocket plume, smoke trails
      // BX: tracers big enough to see from the chase camera: the glow grows with distance from the camera and is
      // strung along the path the round travelled this frame; bombs leave a thin smoke trail
      if (p.kind === 'bullet') {
        const cd = Pipeline.camera.position.distanceTo(p.pos), sz = clamp(0.05 + cd * 0.0035, 0.05, 0.9), n = clamp(Math.ceil(prev.distanceTo(p.pos) / Math.max(0.6, sz * 3)), 3, 14);
        for (let k = 0; k < n; k++) Effects.parts.push({ type: 1, p: prev.clone().lerp(p.pos, k / n), v: V3(), s: sz, grow: 0, c: [30, 17, 6], a: 1, life: 0.05, age: 0, rot: 0, g: 0 });
      }
      else if (p.kind === 'bomb' && p.age > 0.15) { const cd = Pipeline.camera.position.distanceTo(p.pos); Effects.parts.push({ type: 0, p: p.pos.clone(), v: V3(), s: clamp(0.25 + cd * 0.004, 0.25, 1.4), grow: 0.9, c: Effects.litColor([0.5, 0.5, 0.5], [0, 0, 0, 1]), a: 0.45, life: 1.4, age: 0, rot: Math.random() * 6, g: 0 }); }
      else if (p.kind === 'shell') { Effects.parts.push({ type: 1, p: p.pos.clone(), v: V3(), s: 0.12, grow: 0, c: [30, 18, 6], a: 1, life: 0.04, age: 0, rot: 0, g: 0 }); }
      else if (p.kind === 'rocket' || p.kind === 'missile') { const back = p.vel.clone().normalize().multiplyScalar(-0.7); Effects.parts.push({ type: 1, p: p.pos.clone().add(back), v: V3(), s: 0.25, grow: 0.4, c: [40, 20, 6], a: 1, life: 0.06, age: 0, rot: 0, g: 0 }); Effects.parts.push({ type: 0, p: p.pos.clone().add(back), v: V3((Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4), s: 0.2, grow: 0.7, c: Effects.litColor([0.55, 0.53, 0.5], [0, 0, 0, 1]), a: 0.35, life: 2.5, age: 0, rot: Math.random() * 6, g: -0.1 }); }
      if (p.mesh) { p.mesh.position.copy(p.pos); const d = p.vel.clone().normalize(); p.mesh.quaternion.setFromUnitVectors(V3(0, 0, -1), d); p.mesh.updateMatrixWorld(); }
      if (p.age > p.life || p.pos.y < -10) this._killProj(i);
    }
  },
  _killProj(i) { const p = this.projectiles[i]; if (p.mesh) p.mesh.parent && p.mesh.parent.remove(p.mesh); this.projectiles.splice(i, 1); },
  _impact(p, at, vehicle, block, world, g) {
    if (p.kind === 'bullet') {
      if (vehicle) { this.hit(vehicle, p.dmg, at, p.src); for (let k = 0; k < 5; k++) Effects.parts.push({ type: 1, p: at.clone(), v: V3((Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6), s: 0.02, grow: -0.01, c: [30, 20, 8], a: 1, life: 0.2 + Math.random() * 0.2, age: 0, rot: 0, g: 9 }); VAudio.ping(at); }
      else if (block) { Effects.dust(world, at, Materials.avgLinear[BLOCKS[block.id].layers[0]], 4, 0.25); if (blockTough(block.id) <= 1 && Math.random() < 0.3) this._breakBlock(world, block.x, block.y, block.z, block.id, p.src); }
      return;
    }
    if (vehicle) this.hit(vehicle, p.dmg, at, p.src);
    const pos = block ? at.clone().add(V3(block.nx * 0.3, block.ny * 0.3, block.nz * 0.3)) : at;
    this.explode(pos, p.power, p.src);
  },

  // ---------------------------------------------------------------- visuals: transforms, wheels, parts, LOD, light
  _visual(v, dt, world, cam) {
    const d2 = v.pos.distanceToSquared(cam.position);
    v.lodFar = d2 > 75 * 75;
    // far away: no shadow caster (the cascade barely shows it) and no small effects (see the phys visuals)
    const shadowOn = d2 < 150 * 150; if (v.sroot.visible !== shadowOn) v.sroot.visible = shadowOn;
    // BX perf: wheel shadows mostly fall inside the hull's own shadow; they are cast only within 30 m
    const wheelSh = d2 < 30 * 30; if (v.wheelIM) v.wheelIM[1].visible = wheelSh; if (v.roadIM) v.roadIM[1].visible = wheelSh;
    // past the far LOD distance (75 m) only the hull casts a shadow; turrets and other moving parts do not
    if (v.partShadows && v._partShWas !== v.lodFar) { v._partShWas = v.lodFar; for (const m of v.partShadows) m.visible = !v.lodFar; }
    if (v.lodFar !== v._lodWas) { for (const m of v.meshes) m.geometry = v.lodFar ? m.userData.lod : m.userData.full; v._lodWas = v.lodFar; }
    if (v.def.naval) vNavalLod(v, d2);   // small guns on big ships vanish far away (59f)
    if (v.phys.visual) v.phys.visual(v, dt, world);
    if (v.def.anim) v.def.anim(v, dt);
    v.syncVisual(dt);
    // light from the voxel grid at the vehicle's centre, refreshed a few times a second
    v.lightT = (v.lightT || 0) - dt;
    if (v.lightT <= 0) {
      v.lightT = 0.2 + Math.random() * 0.1;
      const c = v.toWorld(_v1.set(0, v.model.bbox.mx.y * 0.6 + 0.3, 0));
      const l = world.getLight(Math.floor(c.x), c.y, Math.floor(c.z));
      v.look.light.set(l[0], l[1], l[2], Math.max(l[3], 0.05));
      v.look.exposed = l[3] > 0.6 ? 1 : 0;
      v.look.snow = lerp(v.look.snow, U.uSnowCover.value, 0.2);
      v.look.lamps = v.lamps;
    }
    // BX perf: dial needles are only drawn up close (they sit inside cockpits)
    const near = d2 < 14 * 14;
    if (v.needles.length && v._needlesOn !== near) { v._needlesOn = near; for (const n of v.needles) n.m.visible = near; }
    if (v.needles.length && near) {
      const g = window.__ashlar.Game;
      for (const n of v.needles) {
        let f = 0;
        if (n.kind === 'speed') f = v.speed * 3.6 / n.max; else if (n.kind === 'rpm') f = v.rpm / 1.25; else if (n.kind === 'alt') f = ((v.pos.y - SEA) / n.max) % 1; else if (n.kind === 'fuel') f = v.state.fuel !== undefined ? (Array.isArray(v.state.fuel) ? 0.8 : v.state.fuel / (v.def.fuel || 1)) : 0.75; else if (n.kind === 'hp') f = v.health / v.maxHealth; else if (n.kind === 'climb') f = 0.5 + clamp(v.vel.y / n.max, -1, 1) * 0.5; else if (n.kind === 'thr') f = v.throttleState;
        n.m.quaternion.copy(n.m.userData.base).multiply(_q.setFromAxisAngle(_v1.set(0, 0, 1), 2.356 - clamp(f, 0, 1) * 4.712));
      }
    }
    // crew figures show in exposed seats with someone in them (not the player's own seat in first person)
    for (let i = 0; i < v.seats.length; i++) {
      const c = v.crew[i]; if (!c) continue;
      const s = v.seats[i];
      const show = !!s.occupant && !(s.occupant === 'player' && this.camMode !== 'chase') && !v.lodFar;
      c.g.visible = show; c.sh.visible = !!s.occupant;
    }
  },

  // ---------------------------------------------------------------- camera
  _camera(dt, cam, world, game) {
    const b = this.blend;
    if (!this.seated) {
      if (b && b.exit) {
        b.t += dt; const k = smooth01(Math.min(1, b.t / b.dur));
        cam.position.lerpVectors(b.pos, cam.position, k); cam.quaternion.slerpQuaternions(b.quat, cam.quaternion, k); cam.fov = lerp(b.fov, cam.fov, k);
        cam.updateMatrixWorld();
        if (b.t >= b.dur) this.blend = null;
      }
      return;
    }
    const { v, seat } = this.seated;
    const def = v.def;
    const camDef = def.cam || {};
    if (v.look.clip) v.look.clip.x = 0;
    const chase = this.camMode === 'chase' || !seat.eye;
    const tPos = V3(), tQuat = new THREE.Quaternion();
    let fov = camDef.fov || Settings.fov;
    const aimView = seat.turret || seat.aimCam || (def.phys === 'plane' && this.flightMode !== 'classic') || def.phys === 'heli' || def.phys === 'lander';
    if (chase) {
      const dist = (seat.camDist || camDef.dist || 7) * (this.zoom || 1), height = camDef.height || 2.2;
      const pivot = v.toWorld(_v1.set(0, camDef.pivotY !== undefined ? camDef.pivotY : v.model.bbox.mx.y * 0.8, camDef.pivotZ || 0)).clone();
      let yaw, pitch;
      if (aimView) { yaw = this.aim.yaw; pitch = this.aim.pitch; }
      else if (def.phys === 'plane' || def.phys === 'rocket') {
        // classic: sit behind the aircraft's own axes, lifted a little
        const f = v.fwd(_v2), u = v.up(_v3);
        tPos.copy(pivot).addScaledVector(f, -dist).addScaledVector(u, height * 0.6).addScaledVector(VUP, height * 0.4);
        if (this.freeLook.t < 1.5) { const o = vDir(Math.atan2(-f.x, -f.z) + this.freeLook.yaw, this.freeLook.pitch - 0.1, _v4); tPos.copy(pivot).addScaledVector(o, -dist); }
        _m4.lookAt(tPos, pivot.clone().addScaledVector(f, 12), u.clone().lerp(VUP, 0.6).normalize());
        tQuat.setFromRotationMatrix(_m4);
      } else {
        // driving: swing behind the direction of travel; the mouse looks around and the view drifts back
        const f = v.fwd(_v2);
        const heading = Math.atan2(-f.x, -f.z);
        if (this.freeLook.t > 1.4) { this.freeLook.yaw *= Math.exp(-dt * 2.2); this.freeLook.pitch *= Math.exp(-dt * 2.2); }
        this._camYaw = this._camYaw === undefined ? heading : this._camYaw + wrapA(heading - this._camYaw) * (1 - Math.exp(-dt * 3.5));
        yaw = this._camYaw + this.freeLook.yaw; pitch = -0.2 + this.freeLook.pitch + (camDef.pitch || 0);
      }
      if (yaw !== undefined) {
        const d = vDir(yaw, pitch, _v4);
        tPos.copy(pivot).addScaledVector(d, -dist).addScaledVector(VUP, height * 0.35);
        _m4.lookAt(tPos, pivot.clone().addScaledVector(d, 30).addScaledVector(VUP, height * 0.2), VUP);
        tQuat.setFromRotationMatrix(_m4);
      }
      // keep the camera out of the ground and walls
      const toCam = _v2.subVectors(tPos, pivot); const tl = toCam.length(); toCam.multiplyScalar(1 / tl);
      const hit = vRay(world, pivot, toCam, tl);
      const want = hit ? Math.max(0.8, hit.t - 0.35) : tl;
      this.camDist = this.camDist === null || this.camDist === undefined ? want : want < this.camDist ? want : lerp(this.camDist, want, 1 - Math.exp(-dt * 2.5));
      tPos.copy(pivot).addScaledVector(toCam, this.camDist);
      const wl = waterSurface(world, tPos.x, tPos.z, tPos.y, U.uTime.value);
      if (wl !== null && tPos.y < wl + 0.4 && def.phys !== 'boat') tPos.y = wl + 0.4;
      // smooth follow (stiffer for fast aircraft so they do not drift out of frame)
      const stiff = def.phys === 'plane' || def.phys === 'rocket' ? 14 : 9;
      if (!this._camPos || b) this._camPos = tPos.clone(); else this._camPos.lerp(tPos, 1 - Math.exp(-dt * stiff));
      tPos.copy(this._camPos);
      fov += Math.min(10, v.speed * 0.08);
    } else {
      // cockpit or driver's eye
      // the eye sits a little higher than the seat's nominal eye so the view clears the dashboard and the nose
      v.toWorld(_v1.fromArray(seat.eye).add(_v2.set(0, def.cockpitLift !== undefined ? def.cockpitLift : 0.1, 0)), tPos);
      if (seat.turret && seat.turret.camOnGun) { const n = v.nodes[seat.turret.pitch || seat.turret.yaw]; n.g.updateMatrixWorld(true); tPos.fromArray(seat.turret.camOnGun).applyMatrix4(n.g.matrixWorld); }
      if (aimView && def.phys !== 'plane') { _e.set(this.aim.pitch, this.aim.yaw, 0, 'YXZ'); tQuat.setFromEuler(_e); }
      else {
        if (this.freeLook.t > 1.6) { this.freeLook.yaw *= Math.exp(-dt * 3); this.freeLook.pitch *= Math.exp(-dt * 3); }
        let ly = this.freeLook.yaw, lp = this.freeLook.pitch;
        if (def.phys === 'plane' && this.flightMode !== 'classic') { _q.copy(v.quat).invert(); const ld = vDir(this.aim.yaw, this.aim.pitch, _v2).applyQuaternion(_q); ly = clamp(Math.atan2(-ld.x, -ld.z), -1.2, 1.2) * 0.6; lp = clamp(Math.atan2(ld.y, Math.hypot(ld.x, ld.z)), -0.6, 0.8) * 0.6; }
        _e.set(lp, ly, 0, 'YXZ'); tQuat.copy(v.quat).multiply(_q.setFromEuler(_e));
      }
      // a wide view out: cockpits use at least 85 degrees
      fov = camDef.cockpitFov || Math.max(fov, 85);
      // a clear window: the vehicle's own frames, sights and dash near the eye fade out of the middle of the view
      // (seat.clip or def.cam.clip = [reach m, half width, half height, centre height] on screen; 0 turns it off)
      const cl = seat.clip !== undefined ? seat.clip : camDef.clip !== undefined ? camDef.clip : V_CLIP;
      if (cl) (v.look.clip || (v.look.clip = V4())).fromArray(cl); else if (v.look.clip) v.look.clip.set(0, 0, 0, 0);
      this._camPos = null;
    }
    // shake from guns, crashes, rough ground and the engine
    if (this.shakeAmt > 0.001 || v.shakeEngine) {
      const a = this.shakeAmt * 0.012 + (v.shakeEngine || 0) * 0.003, t = this.time;
      tPos.x += Math.sin(t * 71) * a; tPos.y += Math.sin(t * 53 + 1) * a; tPos.z += Math.sin(t * 61 + 2) * a;
      tQuat.multiply(_q.setFromEuler(_e.set(Math.sin(t * 47) * a * 0.8, Math.sin(t * 41) * a * 0.5, Math.sin(t * 37) * a * 0.6)));
    }
    if (b && !b.exit) {
      b.t += dt; const k = smooth01(Math.min(1, b.t / b.dur));
      cam.position.lerpVectors(b.pos, tPos, k); cam.quaternion.slerpQuaternions(b.quat, tQuat, k); cam.fov = lerp(b.fov, fov, k);
      if (b.t >= b.dur) this.blend = null;
    } else { cam.position.copy(tPos); cam.quaternion.copy(tQuat); cam.fov = fov; }
    cam.updateMatrixWorld();
    // the rider follows the vehicle for streaming and creatures
    const p = game.player; if (p) { p.camYaw = p.yaw = this.aim.yaw; }
  },

  // ---------------------------------------------------------------- HUD
  _hud() {
    const ui = document.getElementById('ui'); if (!ui) return;
    const st = document.createElement('style');
    st.textContent = `#veh-hud{position:absolute;left:0;right:0;bottom:92px;display:flex;justify-content:center;pointer-events:none;font:500 14px/1.25 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f3f1ea;text-shadow:0 1px 3px rgba(0,0,0,.65)}
#veh-hud .vh-box{display:flex;gap:22px;align-items:flex-end;background:rgba(14,16,18,.38);backdrop-filter:blur(6px);padding:10px 18px;border-radius:12px;border:1px solid rgba(255,255,255,.08)}
#veh-hud .vh-name{font-weight:650;font-size:15px;letter-spacing:.01em}
#veh-hud .vh-big{font-size:26px;font-weight:650;font-variant-numeric:tabular-nums}
#veh-hud .vh-sub{font-size:11.5px;opacity:.72;text-transform:uppercase;letter-spacing:.08em}
#veh-hud .vh-bar{width:120px;height:6px;background:rgba(255,255,255,.16);border-radius:3px;overflow:hidden;margin-top:4px}
#veh-hud .vh-bar i{display:block;height:100%;background:#e9e4d6;border-radius:3px}
#veh-hud .vh-warn{color:#ffb070;font-weight:650}
#veh-aim{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border:2px solid rgba(255,255,255,.85);border-radius:50%;pointer-events:none;box-shadow:0 0 3px rgba(0,0,0,.6);display:none}
#veh-pip{position:absolute;width:8px;height:8px;margin:-4px 0 0 -4px;background:rgba(255,255,255,.9);border-radius:50%;pointer-events:none;box-shadow:0 0 3px rgba(0,0,0,.7);display:none}`;
    document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'veh-hud'; el.style.display = 'none';
    el.innerHTML = '<div class="vh-box"><div><div class="vh-name"></div><div class="vh-sub vh-role"></div></div><div><div class="vh-big vh-spd">0</div><div class="vh-sub vh-spdl">km/h</div></div><div class="vh-altw"><div class="vh-big vh-alt">0</div><div class="vh-sub">alt m</div></div><div><div class="vh-big vh-hdg">0</div><div class="vh-sub vh-hdgl">heading</div></div><div><div class="vh-sub vh-thrl">throttle</div><div class="vh-bar"><i class="vh-thr"></i></div><div class="vh-sub" style="margin-top:6px">hull</div><div class="vh-bar"><i class="vh-hp"></i></div></div><div class="vh-info vh-sub"></div></div>';
    ui.appendChild(el);
    this.hudEl = el;
    this.hudQ = (s) => el.querySelector(s);
    this.aimEl = document.createElement('div'); this.aimEl.id = 'veh-aim'; ui.appendChild(this.aimEl);
    this.pipEl = document.createElement('div'); this.pipEl.id = 'veh-pip'; ui.appendChild(this.pipEl);
  },
  // per frame HUD: cached nodes, and every write skips an unchanged value (no style or layout work for nothing)
  _hs(n, k, v) { const c = n._bxs || (n._bxs = {}); if (c[k] !== v) { c[k] = v; n.style[k] = v; } },
  _ht(n, v, html) { v = String(v); if (n._bxt !== v) { n._bxt = v; if (html) n.innerHTML = v; else n.textContent = v; } },
  _updateHud(dt) {
    if (!this.hudEl) return;
    const S = this._hs, T = this._ht;
    const show = !!this.seated && !window.__ashlar.Game.hideHud;
    S(this.hudEl, 'display', show ? '' : 'none');
    let aimAt = null, pipAt = null;
    if (show) {
      const { v, seat } = this.seated;
      const N = this._hn || (this._hn = Object.fromEntries(['.vh-name', '.vh-role', '.vh-spd', '.vh-altw', '.vh-alt', '.vh-hdg', '.vh-hdgl', '.vh-thr', '.vh-hp', '.vh-info'].map((k) => [k, this.hudQ(k)])));
      T(N['.vh-name'], v.def.name); T(N['.vh-role'], seat.role + (v.seats.length > 1 ? '  ' + (seat.index + 1) + '/' + v.seats.length : ''));
      const air = V_AIR[v.def.phys] === 1;
      const spd = v.speed * 3.6;
      T(N['.vh-spd'], Math.round(spd));
      S(N['.vh-altw'], 'display', air || v.def.phys === 'boat' ? '' : 'none');
      const g = window.__ashlar.Game;
      const ground = v.def.phys === 'boat' ? (v.def.hull && v.def.hull.sub ? -(v.depth || 0) : 0) : v.pos.y - (g.world.surfaceY(Math.floor(v.pos.x), Math.floor(v.pos.z)) + 1);
      T(N['.vh-alt'], Math.round(v.def.phys === 'rocket' ? v.pos.y : ground));
      const hd = ((-v.yaw * 180 / Math.PI) % 360 + 360) % 360;
      T(N['.vh-hdg'], String(Math.round(hd) % 360).padStart(3, '0')); T(N['.vh-hdgl'], 'heading ' + ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(hd / 45) % 8]);
      S(N['.vh-thr'], 'width', Math.round(clamp(Math.abs(v.throttleState), 0, 1) * 100) + '%');
      S(N['.vh-hp'], 'width', Math.round(clamp(v.health / v.maxHealth, 0, 1) * 100) + '%');
      S(N['.vh-hp'], 'background', v.health / v.maxHealth < 0.3 ? '#ff8a5a' : '#e9e4d6');
      const info = v.phys.hudInfo ? v.phys.hudInfo(v, seat) : '';
      const wi = seat.weapons ? seat.weapons.map((w) => w.label + (w.ammo !== undefined ? ' ' + (v.ammo[w.name] !== undefined ? v.ammo[w.name] : w.ammo) : '')).join(' · ') : '';
      T(N['.vh-info'], (info && wi) ? info + '<br>' + wi : info || wi, true);
      // aim circle where the view points, pipper where the guns point
      const cam = Pipeline.camera;
      const proj = (p) => { const s = p.project(cam); return s.z < 1 ? [Math.round((s.x * 0.5 + 0.5) * innerWidth), Math.round((-s.y * 0.5 + 0.5) * innerHeight)] : null; };
      const aimMode = seat.turret || (v.def.phys === 'plane' && this.flightMode !== 'classic') || v.def.phys === 'heli';
      if (aimMode) aimAt = proj(_v2.copy(cam.position).addScaledVector(vDir(this.aim.yaw, this.aim.pitch, _v1), 400));
      const w = seat.weapons && seat.weapons[0];
      if (w && !w.dropDir) {
        const node = w.part ? v.nodes[w.part] : null;
        const m = w.muzzles[0]; const mp = _v3.set(m[0], m[1], m[2]), dir = _v4.set(0, 0, -1);
        if (node) { node.g.updateMatrixWorld(true); mp.applyMatrix4(node.g.matrixWorld); dir.transformDirection(node.g.matrixWorld); } else { v.toWorld(mp, mp); v.dirWorld(dir, dir); }
        pipAt = proj(mp.addScaledVector(dir, w.kind === 'shell' ? 300 : 250));
      }
      // in the cockpit there is always a marker: a small dot where the view points when nothing else shows
      if (!aimAt && !pipAt && this.camMode === 'cockpit') pipAt = [Math.round(innerWidth / 2), Math.round(innerHeight / 2)];
    }
    S(this.aimEl, 'display', aimAt ? '' : 'none'); if (aimAt) { S(this.aimEl, 'left', aimAt[0] + 'px'); S(this.aimEl, 'top', aimAt[1] + 'px'); }
    S(this.pipEl, 'display', pipAt ? '' : 'none'); if (pipAt) { S(this.pipEl, 'left', pipAt[0] + 'px'); S(this.pipEl, 'top', pipAt[1] + 'px'); }
  },
};
window.VEH = VEH;
const VPhys = {};

// ---------------------------------------------------------------- tyre and track marks: a ring buffer of dithered dark quads on the ground
const VMarks = {
  max: 1400, n: 0, head: 0,
  init() {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.max * 4 * 3); this.age = new Float32Array(this.max);
    const nrm = new Float32Array(this.max * 4 * 3), uv = new Float32Array(this.max * 4 * 2), mat = new Float32Array(this.max * 4 * 4), tint = new Float32Array(this.max * 4 * 4);
    const idx = [];
    for (let i = 0; i < this.max; i++) { for (let k = 0; k < 4; k++) { nrm.set([0, 1, 0], (i * 4 + k) * 3); mat.set([-1, 0.75, 0, 0], (i * 4 + k) * 4); tint.set([0.12, 0.1, 0.08, 1], (i * 4 + k) * 4); } uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4));
    g.setAttribute('aPaint', new THREE.BufferAttribute(new Float32Array(this.max * 4 * 4), 4));
    g.setIndex(idx);
    this.alpha = new Float32Array(this.max * 4);
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat2 = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uFrame: U.uFrame },
      vertexShader: 'in float aAlpha; in vec4 aTint; out float vA; out vec3 vC; void main(){ vA = aAlpha; vC = aTint.rgb; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `precision highp float; uniform float uFrame; in float vA; in vec3 vC; ${G_COMMON} ${G_GBUF} void main(){ if (ign(gl_FragCoord.xy, uFrame) > vA) discard; writeG(vC, 0.6, vec3(0.0, 1.0, 0.0), 0.9, 0.0, vec4(0.0, 0.0, 0.0, 1.0), 0.0, 0.0, 6.0, 1.0, 0.0); }`,
    });
    // ground marks take their light from the lit G-buffer like the terrain
    this.mesh = new THREE.Mesh(g, mat2); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    Pipeline.scenes.gbuf.add(this.mesh);
    this.geo = g;
  },
  clear() { this.pos.fill(0); this.alpha.fill(0); this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aAlpha.needsUpdate = true; },
  // add a segment from a to b (world points on the ground) with half width w
  add(a, b, w, strength, light) {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); if (l < 0.05) return;
    const px = (-dz / l) * w, pz = (dx / l) * w;
    const i = this.head; this.head = (this.head + 1) % this.max;
    const P = this.pos, o = i * 12;
    P.set([a.x - px, a.y + 0.025, a.z - pz, a.x + px, a.y + 0.025, a.z + pz, b.x + px, b.y + 0.025, b.z + pz, b.x - px, b.y + 0.025, b.z - pz], o);
    this.age[i] = 0; this.str = this.str || new Float32Array(this.max); this.str[i] = strength;
    for (let k = 0; k < 4; k++) this.alpha[i * 4 + k] = strength;
    this.dirty = true;
  },
  update(dt) {
    if (!this.mesh) return;
    this.fadeT = (this.fadeT || 0) + dt;
    if (this.fadeT > 1) {
      this.fadeT = 0;
      for (let i = 0; i < this.max; i++) { if (!this.str || !this.str[i]) continue; this.age[i] += 1; const a = this.str[i] * Math.max(0, 1 - this.age[i] / 240); for (let k = 0; k < 4; k++) this.alpha[i * 4 + k] = a; }
      this.dirty = true;
    }
    if (this.dirty) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aAlpha.needsUpdate = true; this.dirty = false; }
  },
};

// ---------------------------------------------------------------- engine sound: synthesised voices tied to rpm and load, with Doppler
const VAudio = {
  max: 6,
  voice(v) {
    const A = Audio; if (!A.ready) return null;
    const c = A.ctx, kind = v.def.sound || 'piston';
    const out = c.createGain(); out.gain.value = 0;
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.7;
    lp.connect(out); if (pan) { out.connect(pan); pan.connect(A.sfx); } else out.connect(A.sfx);
    const vo = { kind, out, pan, lp, oscs: [], srcs: [], v };
    const osc = (type, f, g) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; const gg = c.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(lp); o.start(); vo.oscs.push({ o, g: gg, base: f, gain: g }); return o; };
    const noise = (buf, type, f, q, g) => { const s = c.createBufferSource(); s.buffer = A.noise[buf]; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gg = c.createGain(); gg.gain.value = g; s.connect(fl); fl.connect(gg); gg.connect(out); s.start(0, Math.random()); vo.srcs.push({ s, f: fl, g: gg, base: f, gain: g }); return s; };
    if (kind === 'piston' || kind === 'boat' || kind === 'tank' || kind === 'bike') {
      // firing pulses: a sawtooth and its sub-octave through a lowpass, with rough exhaust noise
      osc('sawtooth', 40, 0.5); osc('square', 20, 0.35); osc('sawtooth', 80.5, 0.18);
      noise('brown', 'bandpass', 180, 0.9, kind === 'tank' ? 0.7 : 0.35);
      if (kind === 'tank') noise('pink', 'bandpass', 1400, 2.5, 0.08);   // track clatter
      if (kind === 'boat') noise('pink', 'lowpass', 600, 0.5, 0.25);
    } else if (kind === 'prop' || kind === 'bomber') {
      osc('sawtooth', 30, 0.45); osc('square', 15, 0.3); osc('sawtooth', 61, 0.2);
      noise('pink', 'bandpass', 420, 0.8, 0.35); noise('brown', 'lowpass', 160, 0.7, 0.45);
    } else if (kind === 'jet') {
      osc('sine', 900, 0.08); osc('sine', 2400, 0.03);
      noise('white', 'bandpass', 1800, 0.6, 0.35); noise('brown', 'lowpass', 260, 0.7, 0.9);
    } else if (kind === 'heli') {
      osc('sawtooth', 60, 0.25); noise('brown', 'lowpass', 300, 0.7, 0.8); noise('pink', 'bandpass', 900, 1.2, 0.15);
      // blade slap: amplitude modulation at the blade-pass rate
      const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 18; const lg = c.createGain(); lg.gain.value = 0.45; lfo.connect(lg); lg.connect(out.gain); lfo.start(); vo.lfo = lfo;
    } else if (kind === 'rocket') {
      noise('brown', 'lowpass', 180, 0.6, 1.2); noise('white', 'bandpass', 900, 0.4, 0.5); noise('pink', 'lowpass', 2600, 0.4, 0.25);
    } else if (kind === 'electric') {
      osc('sine', 300, 0.08); osc('triangle', 610, 0.03); noise('pink', 'bandpass', 2000, 2, 0.04);
    }
    vo.stop = () => { try { for (const o of vo.oscs) o.o.stop(); for (const s of vo.srcs) s.s.stop(); if (vo.lfo) vo.lfo.stop(); out.disconnect(); } catch (e) { /* already stopped */ } };
    return vo;
  },
  update(dt, list, cam) {
    if (!Audio.ready) return;
    const c = Audio.ctx, now = c.currentTime;
    // the nearest running vehicles get voices
    const live = list.filter((v) => !v.dead && (v.rpm > 0.02 || v.driver)).map((v) => ({ v, d: v.pos.distanceTo(cam.position) })).filter((o) => o.d < (o.v.def.hearDist || 260)).sort((a, b) => a.d - b.d).slice(0, this.max);
    const keep = new Set(live.map((o) => o.v));
    const voices = VEH.voices;
    for (let i = voices.length - 1; i >= 0; i--) if (!keep.has(voices[i].v)) { const vo = voices[i]; vo.out.gain.setTargetAtTime(0, now, 0.15); setTimeout(() => vo.stop(), 600); voices.splice(i, 1); }
    const camVel = VEH.seated ? VEH.seated.v.vel : V3();
    const fwd = V3(0, 0, -1).applyQuaternion(cam.quaternion), right = V3(1, 0, 0).applyQuaternion(cam.quaternion);
    for (const { v, d } of live) {
      let vo = voices.find((x) => x.v === v);
      if (!vo) { vo = this.voice(v); if (!vo) continue; voices.push(vo); }
      const inside = VEH.seated && VEH.seated.v === v;
      // Doppler from the closing speed along the line of sight (speed of sound 343 m/s)
      const to = _v1.subVectors(v.pos, cam.position); const dl = Math.max(0.5, to.length()); to.multiplyScalar(1 / dl);
      const vs = v.vel.dot(to), vl = camVel.dot(to);
      const dop = inside ? 1 : clamp((343 + vl) / (343 + vs), 0.55, 1.8);
      const rpm = clamp(v.rpm, 0, 1.3), load = clamp(v.load, 0, 1);
      const base = v.def.idleHz || 22, top = v.def.topHz || 90;
      const f = (base + (top - base) * rpm) * dop;
      for (const o of vo.oscs) o.o.frequency.setTargetAtTime(Math.max(8, o.base / 40 * f * (vo.kind === 'jet' ? 1 + rpm * 0.6 : 1)), now, 0.05);
      for (const s of vo.srcs) s.f.frequency.setTargetAtTime(Math.max(30, s.base * (0.6 + rpm * 0.8) * dop), now, 0.08);
      if (vo.lfo) vo.lfo.frequency.setTargetAtTime((v.def.bladeHz || 18) * clamp(v.rpm, 0.05, 1.1) * dop, now, 0.1);
      vo.lp.frequency.setTargetAtTime(500 + 2500 * (0.3 + load * 0.7) * (inside && VEH.camMode !== 'chase' && v.def.closed ? 0.45 : 1), now, 0.06);
      const loud = (v.def.loud || 1) * (0.25 + 0.55 * load + 0.25 * rpm) * clamp(v.rpm * 3, 0, 1);
      const att = inside ? 0.5 : Math.min(1, 18 / (dl + 6)) * 1.2;
      vo.out.gain.setTargetAtTime(loud * att * 0.35, now, 0.06);
      if (vo.pan) vo.pan.pan.setTargetAtTime(inside ? 0 : clamp(to.dot(right), -0.9, 0.9), now, 0.05);
    }
  },
  _pos(p) { const cam = Pipeline.camera; const to = _v1.subVectors(p, cam.position); const d = to.length(); return { d, pan: clamp(to.normalize().dot(V3(1, 0, 0).applyQuaternion(cam.quaternion)), -0.9, 0.9) }; },
  gun(p, kind, cal) {
    if (!Audio.ready) return;
    const { d, pan } = this._pos(p); const g = Math.min(1, 30 / (d + 8));
    if (kind === 'bullet') { Audio.burst({ buf: 'white', type: 'bandpass', freq: 1500 / cal, q: 0.8, gain: 0.35 * g, decay: 0.07, pan }); Audio.burst({ buf: 'brown', type: 'lowpass', freq: 300, gain: 0.4 * g, decay: 0.09, pan }); }
    else if (kind === 'shell') { Audio.burst({ buf: 'brown', type: 'lowpass', freq: 220, gain: 1.2 * g, decay: 0.6, pan }); Audio.burst({ buf: 'white', type: 'bandpass', freq: 900, q: 0.6, gain: 0.6 * g, decay: 0.15, pan }); Audio.tone({ freq: 70, end: 35, gain: 0.5 * g, decay: 0.5, pan }); }
    else if (kind === 'rocket' || kind === 'missile') { Audio.burst({ buf: 'pink', type: 'bandpass', freq: 700, q: 0.5, gain: 0.5 * g, attack: 0.01, decay: 0.7, sweep: 0.4, pan }); }
    else if (kind === 'bomb' || kind === 'torpedo') { Audio.burst({ buf: 'brown', type: 'lowpass', freq: 400, gain: 0.25 * g, decay: 0.2, pan }); }
  },
  boom(p, power) {
    if (!Audio.ready) return;
    const { d, pan } = this._pos(p); const delay = d / 343; const g = Math.min(1.4, 50 / (d + 10)) * Math.sqrt(power);
    Audio.burst({ buf: 'brown', type: 'lowpass', freq: 260, gain: 1.1 * g, attack: 0.005, decay: 1.4, delay, pan });
    Audio.burst({ buf: 'white', type: 'bandpass', freq: 1200, q: 0.5, gain: 0.5 * g * Math.min(1, 40 / (d + 1)), decay: 0.25, delay, pan });
    Audio.tone({ freq: 55, end: 28, gain: 0.7 * g, decay: 1.0, delay, pan });
  },
  thud(p, k) { if (!Audio.ready) return; const { d, pan } = this._pos(p); Audio.burst({ buf: 'brown', type: 'lowpass', freq: 300, gain: 0.8 * k * Math.min(1, 20 / (d + 5)), decay: 0.3, pan }); Audio.burst({ buf: 'pink', type: 'bandpass', freq: 2200, q: 1.5, gain: 0.25 * k, decay: 0.2, pan }); },
  ping(p) { if (!Audio.ready) return; const { d, pan } = this._pos(p); Audio.tone({ freq: 2400 + Math.random() * 1200, end: 1800, gain: 0.08 * Math.min(1, 20 / (d + 4)), decay: 0.12, pan }); },
  cockpit() {},
};
