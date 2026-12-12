// ================================================================ networking 2/4: remote players (avatar model, interpolation, name tags)
// Remotes.map: netId -> RemotePlayer. NetSync (76_net_sync.js) feeds states in with RemotePlayer.push and the main loop
// calls Remotes.update(dt) every frame. If the soldiers module offers Soldiers.createRemote(opts) it is used for the body:
//   Soldiers.createRemote({ name, team }) -> { setPose({ x, y, z, yaw, pitch, speed, crouch, aiming, firing, dead, hit }), setVisible(bool), dispose() }
// otherwise a placeholder soldier is built here with ModelBuilder and the skinned model material.
const AV_BONES = [['root', -1, [0, 0.95, 0]], ['torso', 0, [0, 0.95, 0]], ['head', 1, [0, 1.55, 0]], ['armL', 1, [0.34, 1.46, 0]], ['armR', 1, [-0.34, 1.46, 0]], ['legL', 0, [0.12, 0.95, 0]], ['legR', 0, [-0.12, 0.95, 0]]];
const AV_TEAM = { 0: [0.5, 0.52, 0.4], 1: [0.34, 0.5, 0.74], 2: [0.78, 0.4, 0.26], 3: [0.5, 0.5, 0.5] };
const _avGeo = {};
function avatarGeometry(team) {
  const key = team in AV_TEAM ? team : 0;
  if (_avGeo[key]) return _avGeo[key];
  const R = rig(AV_BONES), I = R.ix, m = new ModelBuilder(), tc = AV_TEAM[key];
  const dark = tc.map((c) => c * 0.62), pale = tc.map((c) => Math.min(1, c * 1.15 + 0.05));
  const cloth = (bone, col, extra = {}) => Object.assign({ layer: LAYER.cloth, color: col, rough: 0.85, metal: 0, bone, uvScale: 1.6 }, extra);
  const leather = (bone, extra = {}) => Object.assign({ layer: LAYER.leather, color: [0.36, 0.28, 0.2], rough: 0.7, metal: 0, bone, uvScale: 1.2 }, extra);
  const skin = (bone) => ({ layer: LAYER.skin, color: [0.82, 0.62, 0.5], rough: 0.6, metal: 0, bone, uvScale: 1 });
  const steel = (bone, extra = {}) => Object.assign({ layer: LAYER.iron, color: [0.3, 0.32, 0.3], rough: 0.5, metal: 0.55, bone, uvScale: 1 }, extra);
  // torso, rig, belt, pack
  m.box([0, 1.2, 0], [0.23, 0.3, 0.14], cloth(I.torso, tc));
  m.box([0, 1.28, -0.125], [0.2, 0.14, 0.04], cloth(I.torso, dark));
  m.box([0, 1.12, -0.13], [0.07, 0.07, 0.035], leather(I.torso));
  m.box([0.1, 1.12, -0.13], [0.05, 0.07, 0.035], leather(I.torso));
  m.box([-0.1, 1.12, -0.13], [0.05, 0.07, 0.035], leather(I.torso));
  m.box([0, 0.95, 0], [0.245, 0.05, 0.155], leather(I.torso));
  m.box([0, 1.26, 0.2], [0.17, 0.2, 0.08], cloth(I.torso, dark));
  m.box([0, 1.4, 0.2], [0.14, 0.05, 0.085], cloth(I.torso, pale));
  // head: face and a helmet in the team colour
  m.ellipsoid([0, 1.68, -0.01], [0.115, 0.14, 0.125], 14, 10, skin(I.head));
  m.ellipsoid([0, 1.735, 0.005], [0.15, 0.125, 0.165], 14, 10, steel(I.head, { color: tc.map((c) => c * 0.7) }));
  m.box([0, 1.71, -0.14], [0.12, 0.02, 0.025], steel(I.head, { color: [0.12, 0.12, 0.12] }));
  m.box([0, 1.56, 0], [0.05, 0.05, 0.05], skin(I.head));
  // arms bent forward to hold the rifle, hands in skin
  for (const [sx, bone] of [[1, I.armL], [-1, I.armR]]) {
    m.tube([[0.34 * sx, 1.46, 0], [0.36 * sx, 1.25, -0.1], [0.2 * sx, 1.22, -0.34]], [0.068, 0.057, 0.05], 8, cloth(bone, tc));
    m.ellipsoid([0.19 * sx, 1.22, -0.37], [0.045, 0.045, 0.05], 8, 6, skin(bone));
    m.ellipsoid([0.34 * sx, 1.48, 0], [0.085, 0.07, 0.085], 8, 6, cloth(bone, dark));
  }
  // legs and boots
  for (const [sx, bone] of [[1, I.legL], [-1, I.legR]]) {
    m.tube([[0.12 * sx, 0.95, 0], [0.13 * sx, 0.52, -0.01], [0.13 * sx, 0.12, 0]], [0.095, 0.08, 0.07], 8, cloth(bone, dark));
    m.box([0.13 * sx, 0.055, -0.035], [0.075, 0.055, 0.125], leather(bone, { color: [0.2, 0.16, 0.12] }));
    m.box([0.13 * sx, 0.5, -0.07], [0.085, 0.07, 0.03], cloth(bone, tc.map((c) => c * 0.8)));
  }
  // a rifle across the chest
  m.box([0, 1.22, -0.5], [0.03, 0.045, 0.34], steel(I.torso));
  m.box([0, 1.2, -0.2], [0.032, 0.06, 0.12], leather(I.torso, { color: [0.3, 0.2, 0.12] }));
  m.box([0, 1.27, -0.52], [0.014, 0.025, 0.1], steel(I.torso, { color: [0.15, 0.15, 0.15] }));
  const out = { geo: m.geometry(true), R };
  _avGeo[key] = out;
  return out;
}

const _avM = new THREE.Matrix4(), _avM2 = new THREE.Matrix4(), _avE = new THREE.Euler(), _avV = new THREE.Vector3();
class Avatar {
  constructor(team) {
    const sm = avatarGeometry(team); this.R = sm.R;
    const g = new THREE.InstancedBufferGeometry();
    for (const k of Object.keys(sm.geo.attributes)) g.setAttribute(k, sm.geo.attributes[k]);
    g.setIndex(sm.geo.index);
    g.setAttribute('iShell', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(V3(0, 1, 0), 2.2);
    this.geo = g;
    this.mat = makeModelMaterial({ skinned: true, matClass: 0 });
    this.shadowMat = makeModelShadowMaterial({ skinned: true }, this.mat.uniforms);
    this.mesh = new THREE.Mesh(g, this.mat); this.shadow = new THREE.Mesh(g, this.shadowMat);
    for (const m of [this.mesh, this.shadow]) m.frustumCulled = false;
    Pipeline.scenes.gbuf.add(this.mesh); Pipeline.scenes.shadow.add(this.shadow);
    this.phase = 0; this.lightT = 0; this.dead = 0; this.visible = true;
    const n = this.R.bones.length;
    this.rot = Array.from({ length: n }, () => [0, 0, 0]); this.off = Array.from({ length: n }, () => [0, 0, 0]);
  }
  setVisible(v) { if (v === this.visible) return; this.visible = v; this.mesh.visible = this.shadow.visible = v; }
  // pose: world position (feet), yaw, pitch, horizontal speed, crouch, aiming, firing, dead 0..1, hit 0..1
  setPose(P, dt, world) {
    const I = this.R.ix, rot = this.rot, off = this.off;
    for (let i = 0; i < rot.length; i++) { rot[i][0] = rot[i][1] = rot[i][2] = 0; off[i][0] = off[i][1] = off[i][2] = 0; }
    const k = clamp(P.speed / 4, 0, 1.5);
    this.phase += dt * (3.2 + P.speed * 1.5) * (P.speed > 0.2 ? 1 : 0);
    const s = Math.sin(this.phase), idle = Math.sin(performance.now() * 0.0015) * 0.012;
    const air = P.air ? 0.7 : 1;
    rot[I.legL][0] = s * 0.75 * k * air; rot[I.legR][0] = -s * 0.75 * k * air;
    if (P.air) { rot[I.legL][0] = -0.5; rot[I.legR][0] = 0.3; }
    if (P.crouch) { off[I.root][1] = -0.32; rot[I.torso][0] = -0.22; rot[I.legL][0] -= 0.5; rot[I.legR][0] -= 0.5; }
    off[I.root][1] += Math.abs(Math.cos(this.phase)) * 0.035 * k + idle;
    rot[I.torso][0] += P.pitch * 0.45 + (P.aiming ? 0.05 : 0);
    rot[I.torso][1] = Math.sin(this.phase) * 0.08 * k;
    rot[I.head][0] = P.pitch * 0.55; rot[I.head][1] = -rot[I.torso][1];
    const kick = P.firing ? 0.06 : 0;
    rot[I.armL][0] = kick; rot[I.armR][0] = kick;
    // writes the bone matrices
    const M = this.mat.uniforms.uBones.value, bones = this.R.bones;
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i], pv = b.pivot, r = rot[i], o = off[i];
      _avM.makeRotationFromEuler(_avE.set(r[0], r[1], r[2], 'YXZ'));
      _avM.setPosition(pv[0] + o[0], pv[1] + o[1], pv[2] + o[2]);
      _avM.multiply(_avM2.makeTranslation(-pv[0], -pv[1], -pv[2]));
      if (b.parent >= 0) M[i].multiplyMatrices(M[b.parent], _avM); else M[i].copy(_avM);
    }
    const fall = P.dead ? smooth01(clamp(P.dead / 0.5, 0, 1)) : 0;
    for (const m of [this.mesh, this.shadow]) {
      m.position.set(P.x, P.y, P.z); m.rotation.set(0, P.yaw, 0, 'YXZ');
      if (fall) { m.rotateX(-fall * 1.45); }
      m.updateMatrixWorld();
    }
    const u = this.mat.uniforms;
    u.uHit.value = P.hit || 0; u.uDissolve.value = P.dead ? clamp((P.dead - 0.6) / 1.2, 0, 1) : 0;
    this.lightT -= dt;
    if (this.lightT <= 0 && world) { this.lightT = 0.3; const l = world.getLight(Math.floor(P.x), P.y + 1.2, Math.floor(P.z)); u.uLight.value.set(l[0], l[1], l[2], l[3]); u.uWetness.value = U.uRain.value; }
  }
  dispose() {
    Pipeline.scenes.gbuf.remove(this.mesh); Pipeline.scenes.shadow.remove(this.shadow);
    this.mat.dispose(); this.shadowMat.dispose(); this.geo.dispose();
  }
}

// ---------------------------------------------------------------- one remote player: interpolation buffer, avatar, damageable proxy, tag
const RP_N = 10, RP_F = 13;   // buffer slots, floats per slot: t x y z yaw pitch vx vy vz flags health item act
const RP_DELAY = 0.11;        // seconds of interpolation delay
class RemotePlayer {
  constructor(id, nid, name, team) {
    this.id = id; this.nid = nid; this.name = name; this.team = team;
    this.buf = new Float32Array(RP_N * RP_F); this.count = 0; this.head = 0; this.t0 = 0;
    this.pos = V3(); this.vel = V3(); this.yaw = 0; this.pitch = 0; this.flags = 0; this.health = 20; this.seen = false;
    this.alive = true; this.deadT = 0; this.hitT = 0; this.avatar = null; this.avatarTeam = -1; this.speed = 0; this.lastPos = V3(); this.shown = true;
    this.tag = null; this.seatNid = 0; this.fireT = 0; this.item = 0; this.act = 0;
    const me = this;
    this.damageable = BX.registerDamageable({
      kind: 'player', remote: true, nid, team, name, radius: 0.32, height: 1.8,
      get pos() { return me.pos; }, get team() { return me.team; }, set team(v) { /* team comes from the roster */ }, get name() { return me.name; }, get height() { return me.flags & 2 ? 1.4 : 1.8; },
      alive() { return me.alive && me.seen && !me.seatNid; },
      damage(n, source, kind, info) { NetSync.sendHit(me, n, source, kind, info); me.hitT = 0.25; return false; },
    });
  }
  // a state arrived at local time t (seconds)
  push(t, x, y, z, yaw, pitch, vx, vy, vz, flags, health, item = 0, act = 0) {
    const b = this.buf, i = this.head * RP_F;
    // the arrival rhythm (mean gap and its spread) sets how far behind live this player is drawn
    if (this._lastT) { const g = Math.min(0.5, t - this._lastT); this.gap = lerp(this.gap || g, g, 0.08); this.jit = lerp(this.jit || 0, Math.abs(g - this.gap), 0.08); }
    this._lastT = t;
    b[i + 11] = item; b[i + 12] = act; b[i] = t; b[i + 1] = x; b[i + 2] = y; b[i + 3] = z; b[i + 4] = yaw; b[i + 5] = pitch; b[i + 6] = vx; b[i + 7] = vy; b[i + 8] = vz; b[i + 9] = flags; b[i + 10] = health;
    this.head = (this.head + 1) % RP_N; if (this.count < RP_N) this.count++;
    if (!this.seen) { this.seen = true; this.pos.set(x, y, z); }
  }
  // fill pos, yaw, pitch, vel, flags for render time t
  sample(t) {
    const n = this.count; if (!n) return;
    const b = this.buf;
    let a = -1, c = -1;
    for (let k = 0; k < n; k++) {      // newest first
      const idx = ((this.head - 1 - k + RP_N * 2) % RP_N) * RP_F;
      if (b[idx] <= t) { a = idx; break; }
      c = idx;
    }
    if (a < 0) a = c;          // before the oldest: hold it
    const hi = this.head * RP_F;
    if (c < 0 || a === c) {    // after the newest: extrapolate a little with the velocity
      const dt = Math.min(0.15, Math.max(0, t - b[a]));
      this.pos.set(b[a + 1] + b[a + 6] * dt, b[a + 2] + b[a + 7] * dt, b[a + 3] + b[a + 8] * dt);
      this.yaw = b[a + 4]; this.pitch = b[a + 5]; this.vel.set(b[a + 6], b[a + 7], b[a + 8]); this.flags = b[a + 9] | 0; this.health = b[a + 10]; this.item = b[a + 11]; this.act = b[a + 12];
      return;
    }
    const span = b[c] - b[a], f = span > 1e-4 ? clamp((t - b[a]) / span, 0, 1) : 1;
    this.pos.set(lerp(b[a + 1], b[c + 1], f), lerp(b[a + 2], b[c + 2], f), lerp(b[a + 3], b[c + 3], f));
    let dy = b[c + 4] - b[a + 4]; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw = b[a + 4] + dy * f; this.pitch = lerp(b[a + 5], b[c + 5], f);
    this.vel.set(b[c + 6], b[c + 7], b[c + 8]); this.flags = b[c + 9] | 0; this.health = b[c + 10]; this.item = b[c + 11]; this.act = b[c + 12];
  }
  dispose() {
    BX.unregisterDamageable(this.damageable);
    if (this.avatar) { this.avatar.dispose(); this.avatar = null; }
    if (this.tag) { this.tag.remove(); this.tag = null; }
  }
}

const Remotes = {
  map: new Map(), tagLayer: null, soldierPath: false,
  init() {
    const css = document.createElement('style');
    css.textContent = `.bx-tags { position: absolute; inset: 0; overflow: hidden; } .bx-tag { position: absolute; left: 0; top: 0; transform: translate(-50%, -100%); font: 600 13px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #fff; text-shadow: 0 1px 3px #000, 0 0 6px #000a; white-space: nowrap; will-change: transform; padding: 0 2px; } .bx-tag i { display: block; height: 3px; border-radius: 2px; margin-top: 2px; background: rgba(255,255,255,.25); overflow: hidden; } .bx-tag i b { display: block; height: 100%; background: #7fe69a; }`;
    document.head.appendChild(css);
    this.tagLayer = BX.hud.panel('bx-tags'); this.tagLayer.className = 'bx-tags';
  },
  get(nid) { return this.map.get(nid); },
  ensure(nid, id, name, team) {
    let r = this.map.get(nid);
    if (!r) { r = new RemotePlayer(id, nid, name, team); this.map.set(nid, r); }
    else { r.id = id; r.name = name; if (r.team !== team) { r.team = team; r.damageable.team = team; } }
    return r;
  },
  remove(nid) { const r = this.map.get(nid); if (r) { r.dispose(); this.map.delete(nid); } },
  clear() { for (const r of this.map.values()) r.dispose(); this.map.clear(); },
  update(dt, now) {
    if (!Game.world || !this.map.size) return;
    const world = Game.world, cam = Pipeline.camera;
    const maxD = Math.min(Q.viewDist * 16, 320);
    for (const r of this.map.values()) {
      if (!r.seen) continue;
      // smooth render delay: about one and a half gaps plus the jitter, eased so it never jumps
      const want = clamp((r.gap || 0.066) * 1.5 + (r.jit || 0) * 2 + 0.02, RP_DELAY, 0.3);
      r.delay = r.delay ? lerp(r.delay, want, 1 - Math.exp(-dt * 0.8)) : want;
      r.sample(now - r.delay);
      const fl = r.flags;
      const wasAlive = r.alive; r.alive = !(fl & 16);
      if (wasAlive && !r.alive) { r.deadT = 0.001; Entities.burst(world, V3(r.pos.x, r.pos.y + 1, r.pos.z), B.gravel, 14, 1.2); }
      if (!r.alive) r.deadT += dt; else r.deadT = 0;
      r.hitT = Math.max(0, r.hitT - dt); r.fireT = Math.max(0, r.fireT - dt);
      r.seatNid = 0; // set by NetSync from the seat table
      if (NetSync.seatOf) r.seatNid = NetSync.seatOf(r.nid);
      const dx = r.pos.x - cam.position.x, dz = r.pos.z - cam.position.z, d2 = dx * dx + dz * dz;
      const show = d2 < maxD * maxD && world.isLoaded(Math.floor(r.pos.x), Math.floor(r.pos.z)) && !r.seatNid && (r.alive || r.deadT < 1.9) && !NetSync.hideRemote;
      // the body
      if (show) {
        if (!r.avatar || r.avatarTeam !== r.team) {
          if (r.avatar) r.avatar.dispose();
          const S = window.Soldiers;
          r.avatar = S && typeof S.createRemote === 'function' ? S.createRemote({ name: r.name, team: r.team, nid: r.nid }) : new Avatar(r.team);
          r.avatarTeam = r.team; r.custom = !(r.avatar instanceof Avatar);
        }
        const sp = Math.hypot(r.vel.x, r.vel.z);
        const P = this._pose || (this._pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0, crouch: false, aiming: false, firing: false, dead: 0, hit: 0, air: false });
        P.vx = r.vel.x; P.vy = r.vel.y; P.vz = r.vel.z; P.sprint = !!(fl & 4); P.swim = !!(fl & 128); P.fly = !!(fl & 8); P.trigger = !!(fl & 64);
        P.item = NetSync.itemKey ? NetSync.itemKey(r.item | 0) : null; P.act = r.act | 0; P.shot = r.fireT > 0; P.dt = dt;
        P.x = r.pos.x; P.y = r.pos.y; P.z = r.pos.z; P.yaw = r.yaw; P.pitch = r.pitch; P.speed = sp; P.crouch = !!(fl & 2); P.aiming = !!(fl & 32); P.firing = r.fireT > 0; P.dead = r.deadT; P.hit = clamp(r.hitT / 0.25, 0, 1); P.air = !(fl & 1) && !(fl & 8) && !(fl & 128);
        r.avatar.setVisible(true);
        if (r.custom) r.avatar.setPose(P); else r.avatar.setPose(P, dt, world);
      } else if (r.avatar) r.avatar.setVisible(false);
      // the name tag
      let tag = r.tag;
      if (show && r.alive && d2 < 150 * 150) {
        if (!tag) { tag = r.tag = document.createElement('div'); tag.className = 'bx-tag'; tag.appendChild(document.createTextNode(r.name)); const bar = document.createElement('i'); bar.appendChild(document.createElement('b')); tag.appendChild(bar); this.tagLayer.appendChild(tag); tag.style.color = BX.teams[r.team] ? BX.teams[r.team].color : '#fff'; }
        _avV.set(r.pos.x, r.pos.y + (fl & 2 ? 1.75 : 2.05), r.pos.z).project(cam);
        if (_avV.z < 1 && _avV.z > -1 && Math.abs(_avV.x) < 1.1 && Math.abs(_avV.y) < 1.1) {
          tag.style.display = '';
          tag.style.transform = 'translate(' + ((_avV.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px,' + ((-_avV.y * 0.5 + 0.5) * innerHeight).toFixed(1) + 'px) translate(-50%,-100%)';
          const hp = Math.round(clamp(r.health / 20, 0, 1) * 20); if (tag._hp !== hp) { tag._hp = hp; tag.lastChild.firstChild.style.width = (hp * 5) + '%'; }
          if (tag._nm !== r.name) { tag._nm = r.name; tag.firstChild.nodeValue = r.name; tag.style.color = BX.teams[r.team] ? BX.teams[r.team].color : '#fff'; }
        } else tag.style.display = 'none';
      } else if (tag) tag.style.display = 'none';
    }
  },
};
