// ================================================================ AI drivers: soldiers board ground vehicles and drive them to objectives
/*
  A soldier takes seat 0 through VEH.enterAI (so VEH shows the crew figure) and every fixed tick writes the
  vehicle's documented AI input, v.ai = { throttle, steer, brake, aimYaw, aimPitch, fire } (see 55_vehicles.js,
  _seatInputs). The driver also lays the vehicle's guns on the nearest enemy in sight. Only wheeled and tracked
  vehicles are driven.
    AIDrive.board(soldier, vehicle) -> bool, AIDrive.leave(soldier), AIDrive.drivable(v)
*/
const AIDrive = {
  name: 'aidrive', order: 51,
  init() { window.AIDrive = this; },
  drivable(v) { return v && !v.dead && (v.def.phys === 'wheeled' || v.def.phys === 'tracked') && !v.seats[0].occupant; },
  board(s, v) {
    if (!this.drivable(v) || s.dead || s.inVehicle) return false;
    if (!VEH.enterAI(v, 0, s)) return false; // BX: VEH's AI input path
    v.ai = { throttle: 0, steer: 0, brake: false };
    s.inVehicle = v; s.vehStuckT = 0; s.vehRevT = 0; s.vehBest = undefined; s.vehLast = undefined; s.vehT = 0;
    BX.unregisterDamageable(s);
    s.mesh.visible = false; s.shadow.visible = false;
    return true;
  },
  leave(s) {
    const v = s.inVehicle; if (!v) return;
    VEH.exitAI(v, s); v.ai = null;
    s.inVehicle = null;
    const r = v.right(V3()), side = v.toWorld(V3(0, 0, 0)).addScaledVector(r, -2.2);
    s.pos.copy(Battle.ground ? Battle.ground(side.x, side.z) : side); s.vel.set(0, 0, 0);
    if (!s.dead) BX.registerDamageable(s);
  },
  // one tick of driving toward the brain's objective; returns true while still driving
  drive(br, dt) {
    const s = br.s, v = s.inVehicle;
    if (!v || v.dead || !VEH.list.includes(v)) { if (v && v.dead) s.die(v.lastHitBy, 'vehicle', {}); s.inVehicle = null; if (!s.dead) BX.registerDamageable(s); return false; }
    s.pos.copy(v.pos); s.yaw = v.yaw;
    const goal = br.objective;
    const c = { fw: 0, st: 0, up: 0 };
    this.aim(s, v, dt);
    if (!goal || v.health < v.maxHealth * 0.25) { this.leave(s); return false; }
    const dx = goal.x - v.pos.x, dz = goal.z - v.pos.z, dist = Math.hypot(dx, dz);
    // give up when the trip stops getting shorter
    s.vehBest = Math.min(s.vehBest === undefined ? 1e9 : s.vehBest, dist); s.vehT = (s.vehT || 0) + dt;
    if (s.vehT > 20) { if (s.vehBest > (s.vehLast || 1e9) - 5) { this.leave(s); s.vehT = 0; s.vehLast = undefined; return false; } s.vehLast = s.vehBest; s.vehT = 0; }
    if (dist < 14) { c.up = 1; this.apply(v, c); if (v.speed < 1) this.leave(s); return true; }
    const f = v.fwd(_adv1), r = v.right(_adv2);
    const ang = Math.atan2((dx * r.x + dz * r.z) / dist, (dx * f.x + dz * f.z) / dist);
    c.st = clamp(ang * 1.8, -1, 1);
    c.fw = Math.abs(ang) < 1.3 ? 1 : 0.45;
    if (dist < 40) c.fw = Math.min(c.fw, 0.6);
    // unstick: back up for a moment, then try again
    if (c.fw > 0 && v.speed < 0.8) s.vehStuckT += dt; else s.vehStuckT = Math.max(0, s.vehStuckT - dt);
    if (s.vehStuckT > 3) { s.vehRevT = 1.6; s.vehStuckT = 0; s.vehTries = (s.vehTries || 0) + 1; if (s.vehTries > 4) { this.leave(s); return false; } }
    if (s.vehRevT > 0) { s.vehRevT -= dt; c.fw = -1; c.st = -c.st; }
    this.apply(v, c);
    return true;
  },
  apply(v, c) { const a = v.ai || (v.ai = {}); a.throttle = c.fw; a.steer = c.st; a.brake = !!c.up; },
  // lay the driver's seat weapons (a tank's main gun, a jeep has none in seat 0) on the nearest enemy in range
  aim(s, v, dt) {
    const a = v.ai || (v.ai = {}), seat = v.seats[0];
    if (!seat.weapons) return;
    s.vehAimT = (s.vehAimT || 0) - dt;
    if (s.vehAimT <= 0) {
      s.vehAimT = 0.5; s.vehTarget = null;
      let best = 140;
      for (const d of BX.damageables()) { if (!d.team || d.team === v.team || d.civilian || d.team === 3) continue; const dd = d.pos.distanceTo(v.pos); if (dd < best) { best = dd; s.vehTarget = d; } }
    }
    const t = s.vehTarget;
    if (!t || !t.alive()) { a.fire = false; a.aimYaw = v.yaw; a.aimPitch = 0; return; }
    const dx = t.pos.x - v.pos.x, dy = t.pos.y + 1 - (v.pos.y + 2.4), dz = t.pos.z - v.pos.z, hd = Math.hypot(dx, dz);
    a.aimYaw = Math.atan2(-dx, -dz); a.aimPitch = Math.atan2(dy, hd) + hd * 0.0006;
    let e = a.aimYaw - (v.yaw + seat.aimYaw); while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
    a.fire = Math.abs(e) < 0.06;
  },
  fixed(dt) {
    if (!window.VEH || !VEH.list.length) return;
    // battle soldiers near a free friendly vehicle with a long way to go climb in
    this._t = (this._t || 0) - dt;
    if (this._t > 0) return;
    this._t = 1;
    for (const v of VEH.list) {
      if (!this.drivable(v) || !v.team) continue;
      for (const s of Soldiers.list) {
        if (s.dead || s.inVehicle || s.team !== v.team || !s.brain || !s.brain.objective || s.brain.mode !== 'move') continue;
        const d = s.pos.distanceTo(v.pos);
        if (d > 14 || s.brain.objective.distanceTo(v.pos) < 50) continue;
        if (d < 4) { this.board(s, v); break; }
        s.brain.boardTarget = v; break;
      }
    }
  },
};
const _adv1 = V3(), _adv2 = V3();
BX.register(AIDrive);
// the brain hands over to the driver while seated, and walks to a vehicle it wants
{
  const think0 = Brain.prototype.think;
  Brain.prototype.think = function (dt) {
    const s = this.s;
    if (s.inVehicle) { if (AIDrive.drive(this, dt)) return; }
    const bt = this.boardTarget;
    if (bt && !s.inVehicle && this.mode === 'move') {
      if (!AIDrive.drivable(bt) || bt.pos.distanceTo(s.pos) > 20) this.boardTarget = null;
      else if (bt.pos.distanceTo(s.pos) < 3.5) { AIDrive.board(s, bt); this.boardTarget = null; return; }
      else { const obj = this.objective; this.objective = bt.pos; think0.call(this, dt); this.objective = obj; return; }
    }
    return think0.call(this, dt);
  };
}
