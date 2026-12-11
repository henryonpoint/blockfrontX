// ================================================================ soldier AI: grid A* on voxels, squads, cover, flanking, readable aim
/*
  Nav (window.Nav)
    Nav.find(sx, sy, sz, tx, ty, tz, maxNodes) -> [[x,y,z], ...] walkable cells (feet), best effort when the goal is far
    Nav.request(brain)        queue a path search; Nav.fixed serves a few per tick (budgeted), so 30 soldiers never stall
  Brain (attached as soldier.brain): modes idle, move, fight, cover, retreat, hunt
    brain.objective           Vector3 the squad is heading for (set by Battle or a cheat)
    brain.onHurt(src)         react: turn on the shooter, alert the squad
  Soldiers.difficulty         'easy' | 'normal' | 'hard' | 'veteran' (reaction time, aim error, turn rate, grenades)
*/
const AI_DIFF = {
  easy: { react: 0.95, err: 0.075, turn: 3.2, nade: 0.25, dmg: 0.6, see: 0.75 },
  normal: { react: 0.62, err: 0.048, turn: 5, nade: 0.55, dmg: 0.85, see: 1 },
  hard: { react: 0.42, err: 0.032, turn: 7, nade: 0.85, dmg: 1, see: 1.15 },
  veteran: { react: 0.3, err: 0.022, turn: 9, nade: 1, dmg: 1.1, see: 1.3 },
};
const Nav = {
  name: 'nav', order: 49,
  queue: [], maxNodes: 900, perTick: 3, served: 0,
  _X: new Int32Array(1200), _Y: new Int32Array(1200), _Z: new Int32Array(1200), _G: new Float32Array(1200), _F: new Float32Array(1200), _P: new Int32Array(1200), _heap: new Int32Array(1200),
  init() { window.Nav = this; },
  reset() { this.queue.length = 0; },
  solid(w, x, y, z) { const id = w.getId(x, y, z); return T_SOLID[id] && T_KIND[id] !== KIND.cross; },
  walk(w, x, y, z) {
    if (this.solid(w, x, y, z) || this.solid(w, x, y + 1, z)) return false;
    const below = w.getId(x, y - 1, z);
    if (!(T_SOLID[below] && T_KIND[below] !== KIND.cross)) return false;
    const here = w.getId(x, y, z);
    return here !== B.lava && here !== B.water && below !== B.lava;
  },
  request(br) { if (!br.pathPending) { br.pathPending = true; this.queue.push(br); } },
  fixed() {
    let n = 0;
    const t0 = performance.now(); // BX perf: a time budget too, so three long searches never land in one tick
    while (this.queue.length && n < this.perTick && (n === 0 || performance.now() - t0 < 1.5)) {
      const br = this.queue.shift(); br.pathPending = false;
      if (!br.s || br.s.dead || !br.goal) continue;
      const s = br.s, g = br.goal;
      br.path = this.find(Math.floor(s.pos.x), Math.floor(s.pos.y + 0.05), Math.floor(s.pos.z), Math.floor(g.x), Math.floor(g.y), Math.floor(g.z), this.maxNodes);
      br.pathI = 0; n++; this.served++;
    }
  },
  find(sx, sy, sz, tx, ty, tz, maxNodes = 700) {
    const w = Game.world; if (!w) return [];
    const X = this._X, Y = this._Y, Z = this._Z, G = this._G, F = this._F, P = this._P, H = this._heap;
    const seen = this._seen || (this._seen = new Map()); seen.clear(); // BX perf: reused between searches
    const key = (x, y, z) => ((x + 8192) * 16384 + (z + 8192)) * 256 + y;
    let n = 0, hn = 0;
    const h = (x, y, z) => Math.hypot(x - tx, z - tz) + Math.abs(y - ty) * 0.5;
    const push = (i) => { let k = hn++; H[k] = i; while (k > 0) { const p = (k - 1) >> 1; if (F[H[p]] <= F[H[k]]) break; const t = H[p]; H[p] = H[k]; H[k] = t; k = p; } };
    const pop = () => { const top = H[0]; H[0] = H[--hn]; let k = 0; for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < hn && F[H[l]] < F[H[m]]) m = l; if (r < hn && F[H[r]] < F[H[m]]) m = r; if (m === k) break; const t = H[m]; H[m] = H[k]; H[k] = t; k = m; } return top; };
    X[0] = sx; Y[0] = sy; Z[0] = sz; G[0] = 0; F[0] = h(sx, sy, sz); P[0] = -1; n = 1; push(0); seen.set(key(sx, sy, sz), 0);
    let best = 0, bestH = F[0], it = 0;
    const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
    const cap = Math.min(maxNodes, X.length - 9);
    while (hn > 0 && it++ < cap) {
      const c = pop(), cx = X[c], cy = Y[c], cz = Z[c];
      const hc = h(cx, cy, cz);
      if (hc < bestH) { bestH = hc; best = c; }
      if (hc < 1.1) { best = c; break; }
      if (n >= cap) break;
      for (let k = 0; k < 8; k++) {
        const dx = DX[k], dz = DZ[k], diag = k >= 4;
        const nx = cx + dx, nz = cz + dz;
        if (diag && (this.solid(w, nx, cy, cz) || this.solid(w, cx, cy, nz) || this.solid(w, nx, cy + 1, cz) || this.solid(w, cx, cy + 1, nz))) continue;
        let ny = -999;
        if (this.walk(w, nx, cy, nz)) ny = cy;
        else if (!diag && this.walk(w, nx, cy + 1, nz) && !this.solid(w, cx, cy + 2, cz)) ny = cy + 1;
        else for (let d = 1; d <= 3; d++) { if (this.solid(w, nx, cy - d + 1, nz)) break; if (this.walk(w, nx, cy - d, nz)) { ny = cy - d; break; } }
        if (ny === -999) continue;
        const kk = key(nx, ny, nz), g = G[c] + (diag ? 1.414 : 1) + (ny > cy ? 0.8 : ny < cy ? 0.3 : 0);
        const prev = seen.get(kk);
        if (prev !== undefined && G[prev] <= g) continue;
        const i = n++;
        X[i] = nx; Y[i] = ny; Z[i] = nz; G[i] = g; F[i] = g + h(nx, ny, nz) * 1.15; P[i] = c;
        seen.set(kk, i); push(i);
        if (n >= cap) break;
      }
    }
    const out = [];
    for (let c = best; c > 0; c = P[c]) out.push([X[c], Y[c], Z[c]]);
    out.reverse();
    return out;
  },
};
BX.register(Nav);

const _av1 = V3(), _av2 = V3(), _av3 = V3();
class Brain {
  constructor(s) {
    this.s = s; s.brain = this;
    this.mode = 'idle'; this.objective = null; this.target = null; this.targetVeh = null; this.lastSeen = V3(); this.seenT = -99; this.reactT = 0; this.trackT = 0;
    this.burst = 0; this.pause = 0; this.cover = null; this.coverT = 0; this.path = null; this.pathI = 0; this.goal = null; this.repathT = 0;
    this.stuckT = 0; this.lastPos = s.pos.clone(); this.lookT = Math.random() * 0.3; this.nadeCd = 4 + Math.random() * 6; this.strafe = 0; this.strafeT = 0;
    this.flank = (s.id % 3 === 0) ? (s.id % 2 ? 1 : -1) : 0; this.calmT = 0; this.wander = null; this.healT = 0; this.vehLookT = 0;
  }
  get D() { return AI_DIFF[Soldiers.difficulty] || AI_DIFF.normal; }
  onHurt(src, n, info) {
    if (src && src !== this.s && src.alive && src.alive() && src.team !== this.s.team && !src.civilian) {
      if (!this.target || this.target === src || Math.random() < 0.6) { this.target = src; this.seenT = BX.simTime; this.lastSeen.copy(src.pos); if (this.reactT <= 0) this.reactT = this.D.react * 0.6; }
      // tell the squad
      if (this.s.squad) for (const m of this.s.squad.members) if (m !== this.s && m.brain && !m.dead && !m.brain.target && m.pos.distanceTo(this.s.pos) < 30) { m.brain.target = src; m.brain.seenT = BX.simTime - 1; m.brain.lastSeen.copy(src.pos); m.brain.reactT = m.brain.D.react; }
    }
    this.coverT = 0;
  }
  // ---------------------------------------------------------------- perception
  canSee(t) {
    const s = this.s, e = s.eye(_av1);
    const tp = _av2.set(t.pos.x, t.pos.y + (t.height || 1.6) * 0.7, t.pos.z);
    const d = e.distanceTo(tp);
    if (d > 140 * this.D.see) return false;
    const dir = _av3.subVectors(tp, e).divideScalar(d);
    if (vRay(Game.world, e, dir, d - 0.5)) return false;
    if (Explosions.smokes.length && Explosions.smokeBlocks(e, tp)) return false;
    return true;
  }
  perceive() {
    const s = this.s, now = BX.simTime;
    const range = Math.max(30, Math.min(140, (s.weapon.range || 60) * 1.5)) * this.D.see * (U.uNight.value > 0.7 ? 0.6 : 1);
    if (this.target && (!this.target.alive() || this.target.civilian)) { this.target = null; }
    let best = null, bd = range;
    // nearest few enemies only
    const cand = [];
    Ballistics._refreshTargets();
    for (const t of Ballistics.targets) {
      if (!t.alive() || t.civilian || t.team === s.team || t.team === 0 || t.kind === 'creature' && t.team !== 3) continue;
      if (t.isPlayer && (Game.player.mode !== 'survival' || (window.VEH && VEH.seated))) continue;
      if (t.kind === 'creature' && s.team === 2 && window.HordeMode && HordeMode.active) continue; // BX: the Cinder Pact and the horde do not fight each other
      const d = Math.hypot(t.pos.x - s.pos.x, t.pos.z - s.pos.z);
      if (d < range) cand.push([d, t]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(4, cand.length); i++) {
      const [d, t] = cand[i];
      // a cone of attention ahead, all round when close
      const ang = Math.atan2(t.pos.x - s.pos.x, t.pos.z - s.pos.z) - s.yaw;
      // BX: wider attention while holding or moving, and gunfire nearby gives a shooter away (defenders were blind to attackers)
      const wide = this.mode === 'move' || this.mode === 'idle' ? -0.55 : -0.2;
      const loud = t.firedT !== undefined && now - t.firedT < 1.5 && d < 70;
      const front = Math.cos(ang) > wide || d < 14 || this.target === t || loud;
      if (!front) continue;
      if (this.canSee(t)) { const score = d * (t === this.target ? 0.6 : 1) * (t.isPlayer ? 0.85 : 1); if (score < bd) { bd = score; best = t; } }
    }
    if (best) {
      if (best !== this.target) { this.target = best; this.reactT = this.D.react * (0.8 + Math.random() * 0.5); this.trackT = 0; }
      this.seenT = now; this.lastSeen.copy(best.pos);
    }
    // engineers go after enemy vehicles
    this.targetVeh = null;
    if (window.VEH && (s.cls === 'engineer') && WEAPONS[s.secondary] && WEAPONS[s.secondary].antiVehicle) {
      let bv = null, bvd = 75;
      for (const v of VEH.list) { if (v.dead || !v.team || v.team === s.team) continue; const d = v.pos.distanceTo(s.pos); if (d < bvd) { bvd = d; bv = v; } }
      this.targetVeh = bv;
    }
  }
  // ---------------------------------------------------------------- the decision every tick
  think(dt) {
    const s = this.s, now = BX.simTime, D = this.D;
    if (this._pendingHit && BX.simTime >= this._pendingHit.at) this._landHit();
    this.lookT -= dt; this.coverT -= dt; this.nadeCd -= dt; this.repathT -= dt; this.reactT -= dt; this.pause -= dt; this.strafeT -= dt;
    if (this.lookT <= 0) { this.lookT = 0.25 + Math.random() * 0.12; this.perceive(); }
    // slow regeneration out of contact, faster near a medic
    if (now - s.lastHitT > 7 && s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + dt * 4);
    if (s.cls === 'medic') { this.healT -= dt; if (this.healT <= 0) { this.healT = 1; for (const o of Soldiers.list) if (o !== s && !o.dead && o.team === s.team && o.hp < o.maxHp && o.pos.distanceTo(s.pos) < 7) o.hp = Math.min(o.maxHp, o.hp + 8); if (s.team === 1 && Game.player && !Game.player.dead && Game.player.pos.distanceTo(s.pos) < 7 && Game.player.health < 20) Game.player.health = Math.min(20, Game.player.health + 1); } }
    // engineers patch up friendly vehicles, support soldiers hand out ammunition
    if (s.cls === 'engineer' && window.VEH) for (const v of VEH.list) if (!v.dead && v.team === s.team && v.health < v.maxHealth && v.pos.distanceTo(s.pos) < 6) v.health = Math.min(v.maxHealth, v.health + v.maxHealth * 0.02 * dt);
    if (s.cls === 'support' && s.team === 1) { this.ammoT = (this.ammoT || 0) - dt; if (this.ammoT <= 0) { this.ammoT = 3; const p = Game.player, d = Weapons.held(); if (p && d && !p.dead && p.pos.distanceTo(s.pos) < 6 && d.reserve) { const a = Weapons.ammoOf(d.key); if (a.reserve < d.reserve) { a.reserve = Math.min(d.reserve, a.reserve + Math.max(1, d.mag)); Weapons.popup('Ammo from ' + s.name.split(' ')[0]); } } } }
    const t = this.target && this.target.alive() ? this.target : null;
    const visible = t && now - this.seenT < 0.6;
    const vt = this.targetVeh;
    // choose a mode
    let mode;
    if (s.hp < s.maxHp * 0.3 && (t || now - s.lastHitT < 3)) mode = 'retreat';
    else if (vt && vt.pos.distanceTo(s.pos) < 70) mode = 'antiveh';
    else if (visible) mode = 'fight';
    else if (t && now - this.seenT < 6) mode = 'hunt';
    else mode = this.objective ? 'move' : 'idle';
    if (mode !== this.mode) { this.mode = mode; this.path = null; this.repathT = 0; }
    s.aiming = false;
    let wish = null, speed = 0, jump = false, crouch = false;
    const melee = s.weapon.kind === 'melee';
    // weapon choice: primary normally, rocket against vehicles
    if (mode === 'antiveh') { if (s.weaponKey !== s.secondary) s.setWeapon(s.secondary); }
    else if (s.weaponKey !== s.primary && s.reloadT < 0) s.setWeapon(s.primary);
    if (mode === 'fight') {
      const d = t.pos.distanceTo(s.pos);
      // close to a fighting distance where shots land (they used to trade misses at 60 to 70 m all round); scoped rifles hang back
      const want = melee ? 1.4 : s.weapon.scope ? clamp((s.weapon.range || 50) * 0.5, 20, 55) : clamp((s.weapon.range || 50) * 0.3, 8, 30);
      this.trackT += dt;
      this._face(t.pos, t.height * 0.72, dt, D.turn);
      if (melee) {
        wish = this._toward(t.pos, dt); speed = 5.2;
        if (d < (s.weapon.reach || 2.4) && s.swingT < 0 && s.cd <= 0) { s.swingT = 0; s.cd = 60 / s.weapon.rpm; WAudio.shot(s.pos, s.weapon.sound, false); this._meleeHit(t); }
      } else {
        // cover: look for a spot that hides the body but lets us shoot when we stand
        if (!this.cover && this.coverT <= 0 && d > 10) { this.coverT = 2.5 + Math.random(); this.cover = this._findCover(t); }
        if (this.cover && this.cover.distanceTo(s.pos) > 0.6) { wish = this._toward(this.cover, dt); speed = 4.4; }
        else if (this.cover) { crouch = s.reloadT >= 0 || (this.pause > 0 && Math.sin(now * 1.3 + s.id) > -0.2); if (this.cover.distanceTo(t.pos) > want * 1.6) this.cover = null; }
        else if (d > want * 1.25) { wish = this._toward(this.flank ? this._flankPoint(t, want) : t.pos, dt); speed = 3.8; }
        else if (d < want * 0.4 && !melee) { wish = _av1.set(s.pos.x - t.pos.x, 0, s.pos.z - t.pos.z).normalize(); speed = 3.0; }
        else { if (this.strafeT <= 0) { this.strafeT = 0.8 + Math.random() * 1.5; this.strafe = Math.random() < 0.4 ? 0 : Math.random() < 0.5 ? 1 : -1; if (Math.random() < 0.35) crouch = true; } if (this.strafe) { wish = _av1.set(Math.cos(s.yaw) * this.strafe, 0, -Math.sin(s.yaw) * this.strafe); speed = 2.2; } this._crouchHold = this._crouchHold || Math.random() < 0.02; crouch = crouch || (this._crouchHold && Math.random() < 0.98); }
        s.aiming = true;
        this._shoot(t, d, dt);
        // grenades: lob at targets behind cover or bunched up
        if (s.grenade && this.nadeCd <= 0 && d > 9 && d < 28 && Math.random() < D.nade * 0.5) { this.nadeCd = 9 + Math.random() * 8; s.throwAt(t.pos, s.grenade); }
        else if (this.nadeCd <= 0) this.nadeCd = 2;
      }
    } else if (mode === 'antiveh') {
      const d = vt.pos.distanceTo(s.pos);
      this._face(vt.pos, 1, dt, D.turn);
      if (d > 45) { wish = this._toward(vt.pos, dt); speed = 4; }
      s.aiming = true;
      if (s.cd <= 0 && s.reloadT < 0 && this.reactT <= 0) {
        if (s.mag <= 0) s.reloadT = 0;
        else { const lead = _av2.copy(vt.pos).addScaledVector(vt.vel, d / (s.weapon.speed || 80)); lead.y += 1; s.fireAt(lead, D.err * 1.5); s.mag--; s.cd = 60 / s.weapon.rpm + 1.5; }
      }
      if (this.reactT <= 0 && this.reactT > -dt * 2) this.reactT = D.react;
    } else if (mode === 'hunt') {
      wish = this._toward(this.lastSeen, dt); speed = 4.2;
      this._face(this.lastSeen, 1.4, dt, D.turn * 0.7);
      if (this.lastSeen.distanceTo(s.pos) < 2) this.seenT = -99;
    } else if (mode === 'retreat') {
      const home = this.home || this.objective || s.pos;
      const away = t ? _av3.set(s.pos.x * 2 - t.pos.x, s.pos.y, s.pos.z * 2 - t.pos.z) : home;
      wish = this._toward(home.distanceTo(s.pos) > 6 ? home : away, dt); speed = 5;
      if (t && visible) { this._face(t.pos, 1.2, dt, D.turn); if (Math.random() < 0.3) this._shoot(t, t.pos.distanceTo(s.pos), dt); }
      else this._faceMove(dt);
      if (now - s.lastHitT > 6) s.hp = Math.max(s.hp, s.maxHp * 0.32);
    } else if (mode === 'move') {
      let goal = this._formationGoal();
      // no progress toward the goal for 8 s (a river, a cliff or a wall the path search cannot see round): take a
      // detour to one side for a few seconds, then try again
      const gd = goal.distanceTo(s.pos);
      this.progT = (this.progT || 0) + dt;
      if (this.progD === undefined || gd < this.progD - 2) { this.progD = gd; this.progT = 0; }
      if (this.progT > 8 && gd > 6 && !this.detourT) {
        const side = Math.random() < 0.5 ? 1 : -1, dx = goal.x - s.pos.x, dz = goal.z - s.pos.z, l = Math.hypot(dx, dz) || 1;
        const r = 12 + Math.random() * 10;
        this.detour = V3(s.pos.x + (-dz / l * side + dx / l * 0.3) * r, s.pos.y, s.pos.z + (dx / l * side + dz / l * 0.3) * r);
        this.detourT = 5; this.progT = 0; this.progD = undefined; this.path = null; this.repathT = 0;
      }
      if (this.detourT) { this.detourT = Math.max(0, this.detourT - dt); if (this.detourT > 0 && this.detour.distanceTo(s.pos) > 1.5) goal = this.detour; else this.detourT = 0; }
      if (goal.distanceTo(s.pos) > 3) { wish = this._toward(goal, dt); speed = this.objectiveRun ? 5.2 : 4.4; }
      else { this._holdLook(dt); crouch = this.objectiveHold && Math.sin(now * 0.3 + s.id) > 0.3; }
      if (wish) this._faceMove(dt);
    } else {
      if (!this.wander || this.wander.distanceTo(s.pos) < 1.5 || Math.random() < 0.002) this.wander = V3(s.pos.x + (Math.random() - 0.5) * 14, s.pos.y, s.pos.z + (Math.random() - 0.5) * 14);
      if (Math.random() < 0.6) { wish = this._toward(this.wander, dt); speed = 1.8; this._faceMove(dt); }
    }
    if (s.mag <= 0 && s.reloadT < 0 && s.weapon.kind === 'gun') s.reloadT = 0;
    s.crouching = crouch && !wish;
    if (s.crouching) speed = Math.min(speed, 1.6);
    // unstick: jump over a block, then repath
    let wx = 0, wz = 0;
    if (wish) { const l = Math.hypot(wish.x, wish.z) || 1; wx = wish.x / l; wz = wish.z / l; }
    if (this._jumpNext) { jump = true; this._jumpNext = false; }
    const wall = s.physics(dt, wx, wz, speed, jump);
    if (wish && wall && s.onGround) { this._jumpNext = true; }
    this.stuckT += dt;
    if (this.stuckT > 1.2) {
      const moved = Math.hypot(s.pos.x - this.lastPos.x, s.pos.z - this.lastPos.z);
      if (wish && moved < 0.35) { this.path = null; this.repathT = 0; this._jumpNext = true; this.cover = null; if (Math.random() < 0.5) this.wander = V3(s.pos.x + (Math.random() - 0.5) * 6, s.pos.y, s.pos.z + (Math.random() - 0.5) * 6); }
      this.lastPos.copy(s.pos); this.stuckT = 0;
    }
  }
  // aim with a limited turn rate; the gun points where the body faces
  _face(p, h, dt, rate) {
    const s = this.s;
    const want = Math.atan2(p.x - s.pos.x, p.z - s.pos.z);
    let d = want - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    s.yaw += clamp(d, -rate * dt, rate * dt);
    const e = s.eye(_av1), dist = Math.hypot(p.x - e.x, p.z - e.z);
    const wp = Math.atan2(p.y + h - e.y, dist);
    s.pitch += clamp(wp - s.pitch, -rate * dt, rate * dt);
    this.aimErr = Math.abs(d);
  }
  _faceMove(dt) { const s = this.s; if (s.speedNow > 0.5) { const want = Math.atan2(s.vel.x, s.vel.z); let d = want - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); s.yaw += d * (1 - Math.exp(-dt * 6)); } s.pitch *= 0.9; }
  // BX: a soldier holding ground watches where the enemy comes from (last contact, else the enemy base) and sweeps
  _holdLook(dt) {
    const s = this.s, now = BX.simTime;
    let th = null;
    if (now - this.seenT < 25) th = this.lastSeen;
    else if (window.Battle && Battle.active && Battle.bases) th = Battle.bases[3 - s.team];
    if (window.HordeMode && HordeMode.active && HordeMode.threat) th = HordeMode.threat;
    if (!th) return this._idleLook(dt);
    const want = Math.atan2(th.x - s.pos.x, th.z - s.pos.z) + Math.sin(now * 0.5 + s.id * 1.7) * 0.9;
    let d = want - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    s.yaw += d * (1 - Math.exp(-dt * 2.5)); s.pitch *= 0.95;
  }
  _idleLook(dt) { const s = this.s; s.yaw += Math.sin(BX.simTime * 0.4 + s.id) * dt * 0.4; s.pitch *= 0.95; }
  _shoot(t, d, dt) {
    const s = this.s, D = this.D, w = s.weapon;
    if (this.reactT > 0 || s.reloadT >= 0 || s.cd > 0 || this.pause > 0 || s.mag <= 0) return;
    if ((this.aimErr || 0) > 0.25) return;
    if (d > (w.range || 60) * 1.8) return;
    // error shrinks while tracking, grows with distance, movement and the target's speed
    const tv = t.vel ? Math.hypot(t.vel.x, t.vel.z) : 0;
    s.firedT = BX.simTime; // BX: gunfire gives the shooter away to enemies nearby
    let err = D.err * (1 + 1.6 * Math.exp(-this.trackT / 1.0)) * (s.speedNow > 1 ? 1.8 : 1) * (s.crouching ? 0.8 : 1) + tv * 0.004;
    if (t.isPlayer && Game.player.crouching) err *= 1.25;
    if (w.kind === 'bow') err *= 0.8;
    const aimPt = _av2.set(t.pos.x, t.pos.y + (t.height || 1.7) * (0.55 + Math.random() * 0.25), t.pos.z);
    // lead moving targets for slow projectiles
    if (t.vel && (w.speed || 400) < 200) aimPt.addScaledVector(t.vel, d / w.speed * 0.8);
    if (w.kind === 'bow' || w.grav > 0) aimPt.y += 0.5 * 9.81 * (d / (w.speed || 400)) ** 2 * (w.grav || 1);
    s.fireAt(aimPt, err);
    s.mag--;
    s.cd = 60 / w.rpm * (w.auto ? 1 : 1.6 + Math.random() * 0.6);
    if (w.auto) { if (--this.burst <= 0) { this.burst = 3 + Math.floor(Math.random() * 5); this.pause = 0.35 + Math.random() * 0.7; } }
    else if (Math.random() < 0.3) this.pause = 0.4 + Math.random() * 0.6;
  }
  // the blow lands a moment into the swing, on simulation time (a wall clock timer skipped stepped simulations and
  // ignored slow motion, so ancient battles fought in BX.simulate never scored)
  _meleeHit(t) { this._pendingHit = { t, at: BX.simTime + 0.16 }; }
  _landHit() {
    const s = this.s, t = this._pendingHit.t;
    this._pendingHit = null;
    {
      if (s.dead || !t.alive()) return;
      if (t.pos.distanceTo(s.pos) < (s.weapon.reach || 2.4) + 0.4) {
        Ballistics.applyDamage(t, s.weapon.dmg * Soldiers.dmgScale, s, 'melee', { weapon: s.weapon.name, from: s.pos.clone(), point: V3(t.pos.x, t.pos.y + 1.2, t.pos.z), dir: V3(Math.sin(s.yaw), 0, Math.cos(s.yaw)) });
        Ballistics.fleshPuff(V3(t.pos.x, t.pos.y + 1.2, t.pos.z), V3(Math.sin(s.yaw), 0, Math.cos(s.yaw)), t);
      }
    }
  }
  // ---------------------------------------------------------------- moving along paths
  _toward(goal, dt) {
    const s = this.s;
    const dx = goal.x - s.pos.x, dz = goal.z - s.pos.z, dist = Math.hypot(dx, dz);
    if (dist < 0.4) return null;
    // far goals: aim a path at a waypoint about 26 m along the line, at ground height
    let gx = goal.x, gy = goal.y, gz = goal.z;
    if (dist > 28) { gx = s.pos.x + dx / dist * 26; gz = s.pos.z + dz / dist * 26; gy = this._groundY(gx, gz, s.pos.y); }
    const gchanged = !this.goal || Math.hypot(this.goal.x - gx, this.goal.z - gz) > (dist > 28 ? 8 : 2);
    if ((!this.path || gchanged || this.repathT <= 0) && !this.pathPending) {
      this.goal = (this.goal || V3()).set(gx, gy, gz); this.repathT = 3 + Math.random();
      Nav.request(this);
    }
    if (this.path && this.pathI < this.path.length) {
      let n = this.path[this.pathI];
      while (n && Math.hypot(n[0] + 0.5 - s.pos.x, n[2] + 0.5 - s.pos.z) < 0.55) { this.pathI++; n = this.path[this.pathI]; }
      if (n) {
        if (n[1] > Math.floor(s.pos.y + 0.05) && s.onGround) this._jumpNext = true;
        return _av3.set(n[0] + 0.5 - s.pos.x, 0, n[2] + 0.5 - s.pos.z);
      }
    }
    return _av3.set(dx, 0, dz);
  }
  _groundY(x, z, near) {
    const w = Game.world, bx = Math.floor(x), bz = Math.floor(z);
    for (let y = Math.floor(near) + 6; y > Math.floor(near) - 14; y--) if (Nav.walk(w, bx, y, bz)) return y;
    try { return w.gen.topSolid(bx, bz) + 1; } catch (e) { return near; }
  }
  _formationGoal() {
    const s = this.s, sq = s.squad, o = this.objective;
    if (!sq) return o;
    const i = sq.members.indexOf(s);
    // spread around the objective so a squad does not stand on one block
    const a = (i / Math.max(1, sq.members.length)) * 6.283 + sq.id;
    const r = 2.5 + (i % 2) * 2;
    return (this._fg || (this._fg = V3())).set(o.x + Math.cos(a) * r, o.y, o.z + Math.sin(a) * r);
  }
  _flankPoint(t, want) {
    const s = this.s;
    const dx = s.pos.x - t.pos.x, dz = s.pos.z - t.pos.z, l = Math.hypot(dx, dz) || 1;
    const side = this.flank;
    return (this._fp || (this._fp = V3())).set(t.pos.x + (dx / l * 0.6 - dz / l * side * 0.8) * want, t.pos.y, t.pos.z + (dz / l * 0.6 + dx / l * side * 0.8) * want);
  }
  // sample spots around us: blocked at chest height toward the enemy, open above, standable
  _findCover(t) {
    const s = this.s, w = Game.world;
    let best = null, bs = 1e9;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283 + Math.random() * 0.4, r = 2 + Math.random() * 6;
      const x = Math.floor(s.pos.x + Math.cos(a) * r), z = Math.floor(s.pos.z + Math.sin(a) * r);
      const y = this._groundY(x + 0.5, z + 0.5, s.pos.y);
      if (!Nav.walk(w, x, y, z)) continue;
      const dx = t.pos.x - (x + 0.5), dz = t.pos.z - (z + 0.5), l = Math.hypot(dx, dz) || 1;
      const ux = dx / l, uz = dz / l;
      let blocked = false;
      for (let k = 1; k <= 2; k++) if (Nav.solid(w, Math.floor(x + 0.5 + ux * k), y, Math.floor(z + 0.5 + uz * k))) { blocked = true; break; }
      if (!blocked) continue;
      const score = Math.hypot(x - s.pos.x, z - s.pos.z) + Math.abs(l - 25) * 0.2 + (l < 8 ? 10 : 0);
      if (score < bs) { bs = score; best = V3(x + 0.5, y, z + 0.5); }
    }
    return best;
  }
}
window.Brain = Brain;
Soldiers.difficulty = QS.get('difficulty') || 'normal';
