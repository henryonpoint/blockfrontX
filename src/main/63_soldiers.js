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
const SoldierModels = {
  cache: new Map(),
  // team palettes: Larkspur Accord wears slate blue grey, Cinder Pact wears ochre khaki; armbands carry the team colour
  palette(team, era) {
    if (era === 'civ' || !team) return PeopleModels.palette(team, era);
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
  // bodies and guns now come from PeopleModels (62d_people.js): smooth jointed figures on an 18 bone skeleton
  base(kind, a, b, c, lod) { return kind === 'body' ? PeopleModels.body(a, b, c, lod) : PeopleModels.gun(a); },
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
    this.variant = (this.id * 7 + team * 3) % (o.civilian ? 8 : 4); this.bodyEra = this.civilian ? 'civ' : this.era; this.lod = 0;
    this.puppet = new Puppet(this.id);
    this.st = { vx: 0, vz: 0, speed: 0, crouch: false, aim: 0, pitch: 0, onGround: true, inWater: false, seated: false, fire: 0, reload: -1, throwT: -1, swing: -1, draw: 0, hit: 0, hitSide: 0, dead: -1, fallDir: 0, grips: null };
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
    if (this.st) { const f = info && info.dir; this.st.hitSide = f ? Math.sign(Math.cos(this.yaw) * f.x - Math.sin(this.yaw) * f.z) || 1 : Math.random() < 0.5 ? -1 : 1; }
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
    const k = 1 - Math.exp(-dt * (this.onGround ? 7.5 : 1.5));   // people take a moment to get going and to stop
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

  // ---------------------------------------------------------------- animation: the puppet writes the skinning matrices
  animate(dt) {
    const st = this.st, d = this.weapon, c = Math.cos(this.bodyYaw), sn = Math.sin(this.bodyYaw);
    st.vx = c * this.vel.x - sn * this.vel.z; st.vz = sn * this.vel.x + c * this.vel.z;
    st.speed = Math.min(this.speedNow, Math.hypot(this.vel.x, this.vel.z) + 0.3);
    st.crouch = this.crouching; st.aim = this.aiming || this.fireT > 0 ? 1 : 0; st.pitch = this.pitch;
    st.onGround = this.onGround || this.remote; st.seated = !!this.seated;
    st.inWater = !this.remote && Game.world.getId(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.9), Math.floor(this.pos.z)) === B.water;
    st.fire = this.fireT > 0 ? 1 : 0; st.reload = this.reloadT >= 0 ? clamp(this.reloadT / d.reload, 0, 1) : -1;
    st.throwT = this.throwT >= 0 ? clamp(this.throwT / 0.6, 0, 1) : -1; st.swing = this.swingT >= 0 ? clamp(this.swingT / 0.5, 0, 1) : -1;
    st.draw = d.kind === 'bow' ? 1 : 0; st.hit = clamp(this.hitT / 0.22, 0, 1);
    st.dead = this.dead ? this.deadT : -1; st.fallDir = this.fallDir || 0;
    st.grips = this.civilian ? null : PeopleModels.grips(this.weaponKey); st.turn = this._turn || 0;
    this.puppet.update(st, dt, this.mat.uniforms.uBones.value);
  }
}

// BX perf: instanced soldier drawing. Every visible soldier gets a row in a float texture (12 bone matrices in world
// space, light, hit and wetness). One geometry per era holds the bodies of every team, one holds every gun in use;
// each instance names its part, so all soldiers draw in two calls (bodies, guns) plus one per shadow cascade.
const _crewFlip = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI), _sbOne = V3(1, 1, 1), _sbSphere = new THREE.Sphere(), _sbM = new THREE.Matrix4(), _sbW = new THREE.Matrix4(), _sbFr = new THREE.Frustum(), _sbPV = new THREE.Matrix4();
// everyone blinks now and then, each on their own clock; the eyes close in death
const blink = (s) => { if (s.dead) return s.deadT > 0.5 ? 1 : 0; const t = (Game.clock + s.id * 1.37) % (2.6 + (s.id % 5) * 0.7); return t < 0.14 ? Math.sin(t / 0.14 * Math.PI) : 0; };
// eyes dart to a new spot every second or two and rest there: -1 to 1, sent in 8 steps on top of the blink
const gaze = (s) => { if (s.dead || s.aiming) return 4; const t = Math.floor((Game.clock + s.id * 0.73) / (1.1 + (s.id % 4) * 0.45)), r = rand01(t, s.id, 5, 31); return r < 0.45 ? 4 : Math.round(r * 8); };
// how far the mouth is open: a shout when hit, gritted teeth when shooting, panting on the run
const mouth = (s) => { const w = s.dead ? (s.deadT < 0.5 ? 0.8 : 0.15) : s.hitT > 0 ? 1 : s.fireT > 0 ? 0.45 : s.speedNow > 4 ? 0.3 + 0.12 * Math.sin(Game.clock * 9 + s.id) : 0; return (s._mouth = lerp(s._mouth || 0, w, w > (s._mouth || 0) ? 0.4 : 0.12)); };
const SoldierBatch = {
  cap: 0, tex: null, data: null, mat: null, shadowMat: null, groups: new Map(), W: PB_N * 3 + 2,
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
      this.mat = makeModelMaterial({ skinned: true, instSkin: true, people: true, matClass: 0, skLightCol: PB_N * 3 });
      this.mat.uniforms.uBoneTex = { value: this.tex };
      this.shadowMat = makeModelShadowMaterial({ skinned: true, instSkin: true, skLightCol: PB_N * 3 }, this.mat.uniforms);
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
      g = { variants: [], index: new Map(), geo: null, shadowGeo: null, cap: 0, n: 0, sn: 0, mesh: null, shadow: null, gun: gk.startsWith('gun|') };
      this.groups.set(gk, g);
    }
    let i = g.index.get(variant);
    if (i !== undefined) { this._pg = g; return i; }
    i = g.variants.length; g.variants.push(make()); g.index.set(variant, i);
    this._rebuild(g);
    this._pg = g; return i;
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
    const D = this.data, W = this.W, bones = PB_N;
    let row = 0;
    for (const s of list) {
      if (!s.mesh || !(s.mesh.visible || s.shadow.visible)) continue;
      const u = s.mat.uniforms, M = u.uBones.value;
      if (s.worldQ) _sbW.compose(s.pos, s.worldQ, _sbOne); else _sbW.makeRotationY(s.bodyYaw).setPosition(s.pos.x, s.pos.y + (s._yOff || 0), s.pos.z);
      let o = row * W * 4;
      for (let i = 0; i < bones; i++, o += 12) {
        const e = _sbM.multiplyMatrices(_sbW, M[i]).elements;
        D[o] = e[0]; D[o + 1] = e[4]; D[o + 2] = e[8]; D[o + 3] = e[12];
        D[o + 4] = e[1]; D[o + 5] = e[5]; D[o + 6] = e[9]; D[o + 7] = e[13];
        D[o + 8] = e[2]; D[o + 9] = e[6]; D[o + 10] = e[10]; D[o + 11] = e[14];
      }
      o = (row * W + PB_N * 3) * 4;
      const L = u.uLight.value; D[o] = L.x; D[o + 1] = L.y; D[o + 2] = L.z; D[o + 3] = L.w;
      D[o + 4] = u.uHit.value; D[o + 5] = u.uWetness.value; D[o + 6] = blink(s) + gaze(s) * 2; D[o + 7] = mouth(s);
      // BX perf: one batch per body and per gun type. (Variants and guns used to share a batch, and then every soldier paid
      // for the vertices of every gun and body in it: 60 soldiers with 10 kinds of gun cost half a million triangles.)
      // Shadows always use the lightest detail level.
      const era = s.bodyEra || s.era, team = s.team, v = s.variant || 0, lod = s.lod || 0;
      if (s.mesh.visible) { const pi = this._part('body|' + era + '|' + team + '|' + lod + '|' + v, v, () => PeopleModels.body(era, team, v, lod)), g = this._pg; g.rows[g.n] = row; g.parts[g.n] = pi; g.n++; }
      if (s.shadow.visible) { const pi = this._part('body|' + era + '|' + team + '|2|' + v, v, () => PeopleModels.body(era, team, v, 2)), g = this._pg; g.srows[g.sn] = row; g.sparts[g.sn] = pi; g.sn++; }
      if (s.gunKey && (WEAPONS[s.gunKey] || s.gunKey.startsWith('item:')) && !s.civilian) {
        const k = s.gunKey, lite = (s.lod || 0) === 2, mkg = lite ? () => PeopleModels.gunFar(k) : () => PeopleModels.gun(k), pi = this._part('gun|' + k + (lite ? '|far' : ''), k, mkg), g = this._pg;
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
        if (s.deadT > 1.15 && !s.shattered) s.shatter();
        if (s.deadT > 3.2 && !s.keepCorpse) { this.remove(s); continue; }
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
  // remote players drawn with the same people, skeleton and animation as the soldiers (used by 76_net_avatars.js)
  figures: [], _all: [],
  _makeFigure(team, era, variant, id) {
    const lo = LOADOUTS[era] && LOADOUTS[era].assault ? LOADOUTS[era].assault : LOADOUTS.ww2.assault;
    const f = Object.create(Soldier.prototype);
    Object.assign(f, { kind: 'figure', id, team: team || 0, era, bodyEra: era, variant, lod: 0, pos: V3(), vel: V3(), yaw: 0, bodyYaw: 0, pitch: 0, speedNow: 0, crouching: false, aiming: false, fireT: 0, reloadT: -1, throwT: -1, swingT: -1, hitT: 0, dead: false, deadT: 0, onGround: true, remote: false, civilian: false, shown: true, shattered: false, weaponKey: lo[0], gunKey: lo[0], light: V4(0, 0, 0, 1), puppet: new Puppet(id), _lp: null });
    f.weapon = WEAPONS[f.weaponKey];
    f.st = { vx: 0, vz: 0, speed: 0, crouch: false, aim: 0, pitch: 0, onGround: true, inWater: false, seated: false, fire: 0, reload: -1, throwT: -1, swing: -1, draw: 0, hit: 0, hitSide: 1, dead: -1, fallDir: 0, grips: null };
    f.mat = { uniforms: { uBones: { value: Array.from({ length: 24 }, () => new THREE.Matrix4()) }, uLight: { value: V4(0, 0, 0, 1) }, uHit: { value: 0 }, uWetness: { value: 0 } } };
    f.mesh = new THREE.Object3D(); f.shadow = new THREE.Object3D();
    return f;
  },
  // remote players: the same figures, posed from the network state. They hold exactly what the other player holds
  // (weapon, tool, block or bare hands), and reload, swing, throw, draw a bow, fire with a muzzle flash, crouch,
  // sprint, jump, swim and die as that player does. Walking speed and direction come from the smoothed movement.
  createRemote(o = {}) {
    const era = Weapons.currentEra(), nid = o.nid || 0;
    const f = this._makeFigure(o.team, era, nid % 4, 100000 + nid);
    f.remotePlayer = true; f.net = { item: null, act: 0, draw: 0, swim: false, cook: false };
    f.animate = Soldiers._figureAnimate; f.muzzle = Soldiers._figureMuzzle;
    this.figures.push(f);
    const S = this;
    return {
      figure: f,
      setPose(P) {
        const dt = clamp(P.dt || 1 / 60, 1e-3, 0.1);
        // velocity from the interpolated path (what the eye sees), blended with the sent velocity, so the stride
        // matches the ground covered and nothing slides
        if (f._lp) {
          const mx = (P.x - f._lp.x) / dt, mz = (P.z - f._lp.z) / dt, ok = Math.hypot(mx, mz) < 14;
          const tx = ok ? lerp(mx, P.vx || 0, 0.35) : P.vx || 0, tz = ok ? lerp(mz, P.vz || 0, 0.35) : P.vz || 0, k = 1 - Math.exp(-dt * 9);
          f.vel.x = lerp(f.vel.x, tx, k); f.vel.z = lerp(f.vel.z, tz, k);
        } else f._lp = V3();
        f._lp.set(P.x, P.y, P.z);
        f.pos.set(P.x, P.y, P.z); f.yaw = P.yaw + Math.PI; f.pitch = P.pitch || 0; f.speedNow = Math.hypot(f.vel.x, f.vel.z) + 0.2;
        f.crouching = !!P.crouch; f.hitT = (P.hit || 0) * 0.22; f.onGround = !P.air; f.net.swim = !!P.swim;
        // what is in the hands
        const it = P.item ? ITEMS[P.item] : null;
        const wk = it && it.type === 'weapon' && WEAPONS[it.weapon] ? it.weapon : null;
        const gk = wk || (it ? 'item:' + it.key : null);
        if (gk !== f.gunKey) { f.gunKey = gk; f.weaponKey = wk; f.weapon = wk ? WEAPONS[wk] : null; f.reloadT = -1; f.swingT = -1; f.throwT = -1; }
        // actions: timers start on the rising edge of each bit and run on here
        const act = P.act | 0, was = f.net.act, d = f.weapon;
        if (act & 1) { if (!(was & 1)) f.reloadT = 0; else f.reloadT = Math.min(f.reloadT + dt, (d ? d.reload : 1) * 0.97); } else f.reloadT = -1;
        if (act & 2) { if (f.swingT < 0) f.swingT = 0; } if (f.swingT >= 0) { f.swingT += dt; if (f.swingT > 0.5) f.swingT = act & 2 ? 0 : -1; }
        if (act & 4) { f.throwT = Math.min(0.4, Math.max(0, f.throwT) + dt); f.net.cook = true; }
        else if (f.net.cook || (act & 16 && !(was & 16))) { f.net.cook = false; f.throwT = Math.max(f.throwT, 0.45); }
        if (!(act & 4) && f.throwT >= 0.45) { f.throwT += dt; if (f.throwT > 0.6) f.throwT = -1; }
        f.net.draw = lerp(f.net.draw, act & 8 ? 1 : 0, 1 - Math.exp(-dt * 8));
        f.net.act = act;
        f.aiming = !!P.aiming || (act & 8) !== 0;
        if (P.shot && !f._shot && d && d.kind !== 'melee') { f.fireT = 0.07; if (f.mesh.visible && f._posed) S.flash(f.muzzle(), d); }
        f._shot = !!P.shot;
        const dead = (P.dead || 0) > 0;
        if (dead && !f.dead) { f.dead = true; f.fallDir = Math.PI; f.shattered = false; } else if (!dead && f.dead) { f.dead = false; f.shattered = false; f._posed = false; }
        f.deadT = P.dead || 0;
        if (f.dead && f.deadT > 1.15 && !f.shattered) f.shatter();
      },
      setVisible(v) { f.shown = !!v; },
      dispose() { const i = S.figures.indexOf(f); if (i >= 0) S.figures.splice(i, 1); },
    };
  },
  // where a remote figure's muzzle really is: the gun bone of the posed puppet
  _figureMuzzle(out = V3()) {
    const d = this.weapon; if (!d) return out.set(this.pos.x, this.pos.y + 1.3, this.pos.z);
    const m = GK.build(d.model, 1).muzzle, pu = this.puppet;
    out.set(-m[0], m[1], -m[2]).applyQuaternion(pu.gunQ).add(pu.gunP);
    const c = Math.cos(this.bodyYaw), sn = Math.sin(this.bodyYaw);
    return out.set(this.pos.x + c * out.x + sn * out.z, this.pos.y + out.y, this.pos.z - sn * out.x + c * out.z);
  },
  // the animation state of a remote figure (it has no brain and no physics of its own)
  _figureAnimate(dt) {
    const st = this.st, d = this.weapon, c = Math.cos(this.bodyYaw), sn = Math.sin(this.bodyYaw), N = this.net;
    st.vx = c * this.vel.x - sn * this.vel.z; st.vz = sn * this.vel.x + c * this.vel.z;
    st.speed = Math.hypot(this.vel.x, this.vel.z);
    st.crouch = this.crouching; st.aim = this.aiming || this.fireT > 0 ? 1 : 0; st.pitch = this.pitch;
    st.onGround = this.onGround; st.seated = !!this.seated; st.inWater = N.swim;
    st.fire = this.fireT > 0 ? 1 : 0;
    st.reload = this.reloadT >= 0 && d ? clamp(this.reloadT / d.reload, 0, 1) : -1;
    st.throwT = this.throwT >= 0 ? clamp(this.throwT / 0.6, 0, 1) : -1; st.swing = this.swingT >= 0 ? clamp(this.swingT / 0.5, 0, 1) : -1;
    st.draw = d && d.kind === 'bow' ? Math.max(N.draw, 0.2) : 0; st.hit = clamp(this.hitT / 0.22, 0, 1);
    st.dead = this.dead ? this.deadT : -1; st.fallDir = this.fallDir || 0;
    st.grips = this.gunKey ? PeopleModels.grips(this.gunKey) : null;
    st.turn = this._turn || 0;
    this.puppet.update(st, dt, this.mat.uniforms.uBones.value);
  },
  // vehicle crews: people in the seated pose replace the vehicles' simple crew figures in every exposed seat
  crewMap: new Map(), _crewTick: 0,
  _crewPass(all) {
    if (!window.VEH || !VEH.list.length) { if (this.crewMap.size) this.crewMap.clear(); return; }
    const tick = ++this._crewTick, era = Weapons.currentEra();
    for (const v of VEH.list) {
      if (!v.crew) continue;
      for (let i = 0; i < v.seats.length; i++) {
        const c = v.crew[i], seat = v.seats[i];
        if (!c || !seat.figure || (!c.g.visible && !c.sh.visible)) continue;
        const occ = typeof seat.occupant === 'string' && seat.occupant.startsWith('net:') && window.Remotes ? Remotes.get(+seat.occupant.slice(4)) : null;
        const team = occ ? occ.team : v.team, variant = occ ? occ.nid % 4 : (v.id + i) % 4;
        const key = v.id * 64 + i;
        let f = this.crewMap.get(key);
        if (f && (f.team !== team || f.variant !== variant)) { this.crewMap.delete(key); f = null; }
        if (!f) { f = this._makeFigure(team, era, variant, 200000 + key); f.seated = true; f.worldQ = new THREE.Quaternion(); f.weaponKey = f.gunKey = null; f.civilian = false; this.crewMap.set(key, f); }
        f.seen = tick; f.shown = true; f.shadowOnly = !c.g.visible;
        c.g.visible = false; c.sh.visible = false;
        c.g.updateWorldMatrix(true, false);
        c.g.matrixWorld.decompose(_sv1, f.worldQ, _sv3);
        f.worldQ.multiply(_crewFlip);
        f.pos.copy(_sv2.set(0, -0.56, 0).applyQuaternion(f.worldQ).add(_sv1));
        f.bodyYaw = f.yaw = Math.atan2(_sv3.set(0, 0, 1).applyQuaternion(f.worldQ).x, _sv3.z);
        f.vel.set(0, 0, 0); f.speedNow = 0;
        all.push(f);
      }
    }
    for (const [k, f] of this.crewMap) if (f.seen !== tick) this.crewMap.delete(k);
  },
  update(dt) {
    const cam = Pipeline.camera.position, t = Game.clock, w = Game.world;
    if (!w) return;
    this.animN++; const zoom = Math.tan(Pipeline.camera.fov * Math.PI / 360) / 0.7536;
    const fr = SoldierBatch.frustum();
    const all = this._all; all.length = 0;
    for (const s of this.list) all.push(s);
    for (const f of this.figures) { f.fireT = Math.max(0, f.fireT - dt); all.push(f); }
    this._crewPass(all);
    for (const s of all) {
      const d = Math.hypot(s.pos.x - cam.x, s.pos.z - cam.z);
      const vis = d < Q.viewDist * 16 && !s.shattered && !s.inVehicle && s.shown !== false;
      // BX perf: on screen decides the colour pass; near (48 m) soldiers also cast shadows from off screen
      _sv1.set(s.pos.x, s.pos.y + 0.9, s.pos.z);
      const onScreen = vis && fr.intersectsSphere(_sbSphere.set(_sv1, 1.7));
      s.mesh.visible = onScreen && !s.shadowOnly; s.shadow.visible = vis && d < 48;
      if (!onScreen && !s.shadow.visible) continue;
      // smooth facing
      let dy = s.yaw - s.bodyYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); 
      // a critically damped turn: it eases in as well as out
      { const w0 = 13, y0 = s.bodyYaw, x = -dy, e = Math.exp(-w0 * dt), tv = s._yawV || 0, tmp = (tv + w0 * x) * dt; s._yawV = (tv - w0 * tmp) * e; const turn = (x + tmp) * e - x; s.bodyYaw = y0 + turn; s._turn = lerp(s._turn || 0, turn / Math.max(dt, 1e-3), 1 - Math.exp(-dt * 10)); }
      // stepping up or down a block glides instead of jumping
      const rise = s.pos.y - (s._visY === undefined ? s.pos.y : s._visY); s._visY = s.pos.y; s._yOff = (s._yOff || 0) * Math.exp(-dt * 13); if (Math.abs(rise) > 0.1 + dt * 2 && Math.abs(rise) < 1.1 && s.onGround && !s.worldQ && !s.seated) s._yOff = clamp(s._yOff - rise, -0.7, 0.7);
      // animation level of detail: full rate near, half and quarter further out, a frozen pose very far; dying always runs
      // body detail follows the size on screen, so a scope brings the detail back
      const dz = d * zoom; s.lod = dz > 24 ? 2 : dz > 8 ? 1 : 0;
      const every = s.dead ? 1 : !onScreen ? 4 : d * zoom > 130 ? 0 : d * zoom > 90 ? 3 : d * zoom > 55 ? 2 : 1;
      s._animAcc = (s._animAcc || 0) + dt;
      if (!s._posed || (every && (this.animN + s.id) % every === 0)) { s.animate(Math.min(0.2, s._animAcc)); s._animAcc = 0; s._posed = true; }
      const l = w.getLight(Math.floor(s.pos.x), s.pos.y + 1.2, Math.floor(s.pos.z)), k = 1 - Math.exp(-dt * 6);
      s.light.x = lerp(s.light.x, l[0], k); s.light.y = lerp(s.light.y, l[1], k); s.light.z = lerp(s.light.z, l[2], k); s.light.w = lerp(s.light.w, l[3], k);
      const u = s.mat.uniforms;
      u.uLight.value.copy(s.light); if (s.fireT > 0.02) { u.uLight.value.x = Math.min(1, u.uLight.value.x + 0.4); u.uLight.value.y = Math.min(1, u.uLight.value.y + 0.25); }
      u.uHit.value = clamp(s.hitT / 0.22, 0, 1) * 0.55; u.uWetness.value = U.uRain.value * 0.6 * s.light.w;
    }
    SoldierBatch.draw(all);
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
