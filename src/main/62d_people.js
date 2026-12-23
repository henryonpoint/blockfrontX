// ================================================================ people: skinned figures for soldiers, civilians and remote players
/*
  One skeleton of 18 bones (pelvis, spine, chest, neck, head, both arms with upper arm, forearm and hand, both legs with
  thigh, shin and foot, and a weapon bone). Bodies are lofted tubes and rounded blocks whose vertices blend between two
  bones across every joint, so elbows, knees, hips and shoulders bend without hard seams. The bodies themselves are
  built in 62d_people_body.js: realistic people with sculpted faces, cloth folds, fingers and fitted gear.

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
  body(era, team, variant, lod) {
    const key = era + '|' + team + '|' + variant + '|' + lod;
    let g = this.cache.get(key);
    if (!g) { g = this.build(era, team, variant, lod).geometry(true); g.computeBoundingSphere(); this.cache.set(key, g); }
    return g;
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
  // BX perf: the same weapon with a fraction of the triangles, for people far away
  gunFar(key) { this.farCache = this.farCache || new Map(); let g = this.farCache.get(key); if (!g) { g = this.gun(key); if (g.index && g.index.count > 600) g = clusterLod(g, 0.035); this.farCache.set(key, g); } return g; },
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
    this.idleL = V3(0.155, 0.095, 0.03); this.idleR = V3(-0.155, 0.095, -0.03);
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
    // BX: the palm lies against the grip and the wrist sits behind it; a haft is held across the palm
    const haft = G.hold === 'melee' || G.hold === 'spear' || G.hold === 'item', tilt = haft ? -0.6 : -1.3;
    qEuler(_pq[0], tilt, 0, 0); const rQ = _pq[1].multiplyQuaternions(gq, _pq[0]);
    rT.add(_pv[5].set(-0.02, 0.066, 0).applyQuaternion(rQ));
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
      if (G.hold === 'rifle' && st.reload < 0) {
        // a fore end out of reach: the hand slides back along the weapon to where the arm can hold it
        const sh = wp[PB.uaL], ax = _pv[5].set(0, 0, 1).applyQuaternion(gq); for (let i = 0; i < 14 && lT.distanceTo(sh) > 0.5; i++) lT.addScaledVector(ax, -0.022);
      }
      // BX: the left palm cradles the weapon from below, fingers across to the far side
      const lQ = _pq[2].multiplyQuaternions(gq, _pLH);
      if (G.hold === 'rifle' || G.hold === 'bow') lT.add(_pv[5].set(0.02, 0.07, 0).applyQuaternion(lQ));
      else if (G.hold === 'pistol') lT.add(_pv[5].set(0.02, 0.05, 0).applyQuaternion(lQ));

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
    qEuler(_pq[0], -swing - this.run * 0.3 - this.crouch * 0.3, 0, s * (0.13 + this.run * 0.05));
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
// the left hand's turn on a fore end, from its axes: away from the palm, back along the fingers, toward the thumb
const _pLH = (() => { const d = V3(-0.72, 0.12, 0.68).normalize(), y = d.clone().negate(), u = V3(-0.35, 1, 0), x = u.addScaledVector(d, -u.dot(d)).normalize().negate(), z = V3().crossVectors(x, y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); })();
const _pHinge = V3(), _pKnee = V3(), _pTgt = V3(), _pT2 = V3(), _ikH = V3(), _ikP = V3(), _ikT = V3();
function V3copy(dst, src) { return dst.copy(src); }
window.Puppet = Puppet; window.PeopleModels = PeopleModels;
