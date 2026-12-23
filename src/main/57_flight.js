// ================================================================ vehicles: flight model, rotorcraft, rocket staging, lunar lander
// Local frame for aircraft: nose -Z, up +Y, right +X. Positive local angular velocity x pitches the nose up,
// negative z rolls right, negative y yaws right.

// landing gear, skids and legs: short raycast springs with rolling or sliding friction
function vGear(v, h, world, gear, o = {}) {
  const st = v.state, d = v.def;
  gear = v.gearPts || gear;
  if (!st.gearS || st.gearS.length !== gear.length) st.gearS = gear.map(() => ({ comp: -1, prev: 0, contact: false, pt: V3() }));
  const n = gear.length, susp = d.gearSusp || 0.35;
  if (!st.gearLoad || st.gearLoad.length !== n || st.gearMass !== v.mass) { st.gearLoad = vLoads(gear, v.comL.z); st.gearMass = v.mass; }
  const gk = v.mass * 9.81 * Math.max(VEH.gravityScale, 0.3) / (0.35 * susp);
  const up = vT().copy(v.up(_v1)), fwd = vT().copy(v.fwd(_v2)), right = vT().copy(v.right(_v3)), down = vT().copy(up).negate();
  let contacts = 0;
  for (let i = 0; i < n; i++) {
    const g = gear[i], s = st.gearS[i];
    s.prev = s.comp;
    if (o.retracted) { s.comp = 0; s.contact = false; continue; }
    const len = susp + g.r;
    const mount = v.toWorld(_v4.set(g.x, g.y + susp * 0.6, g.z), vT());
    const hit = vRayG(world, mount, down, len, v);
    if (!hit) { s.comp = 0; s.contact = false; continue; }
    s.contact = true; contacts++;
    const first = s.comp < 0;
    s.comp = len - hit.t;
    if (first) s.prev = s.comp;
    const lf = st.gearLoad[i], k = gk * lf, c = 2 * 0.6 * Math.sqrt(k * v.mass * lf);
    const N = Math.max(0, k * s.comp + c * clamp((s.comp - s.prev) / h, -8, 8)) * (s.comp > susp * 0.95 ? 2 : 1);
    const P = mount.addScaledVector(down, hit.t); s.pt.copy(P);
    // a steerable wheel behind the centre of mass (a tail wheel) turns the other way to steer the same way
    const a = g.steer ? (o.steer || 0) * (d.gearSteer || 0.6) * (g.z > v.comL.z ? -1 : 1) : 0;
    const wf = vT().copy(fwd).multiplyScalar(Math.cos(a)).addScaledVector(right, Math.sin(a));
    const ws = vT().copy(right).multiplyScalar(Math.cos(a)).addScaledVector(fwd, -Math.sin(a));
    const vp = vT().copy(v.pointVel(P, _v5));
    const vlat = vp.dot(ws), vlong = vp.dot(wf);
    const share = v.mass / n, mu = (o.mu || 0.9) * N;
    const Fs = clamp(-vlat * share / h * 0.3, -mu, mu);
    let Fl = -vlong * share * (o.rolling || 0.015);
    if (o.brake || o.skid) Fl = clamp(-vlong * share / h * 0.3, -mu * (o.skid ? 1 : 0.7), mu * (o.skid ? 1 : 0.7));
    v.addForceAt(vT().copy(up).multiplyScalar(N), P);
    v.addForceAt(wf.multiplyScalar(Fl).addScaledVector(ws, Fs), vT().copy(P).addScaledVector(up, 0.15));
    // a hard landing hurts: only a real sink rate at the wheel counts (not the first touch after spawning)
    const sink = -vp.dot(up);
    if (sink > (d.gearTough || 6) && v.age > 0.5 && !(v.landCd > v.age)) v.landCd = v.age + 0.4, VEH.hit(v, (sink - (d.gearTough || 6)) * 12, P.clone(), 'landing');
  }
  return contacts;
}
function vAirDensity(y) { return 1.225 * Math.exp(-Math.max(0, y - SEA) / 8500) * (VEH.gravityScale < 0.5 ? 0 : 1); }
// the plane stick from the keys: W S and the up down arrows, S and Down pull the nose up (Settings.planeStick false
// swaps them); +1 is nose up
function vPlanePull(c) {
  const ws = c.ws !== undefined ? c.ws : c.fw, ud = c.ud !== undefined ? c.ud : 0;
  return clamp(-(ws + ud), -1, 1) * (typeof Settings !== 'undefined' && Settings.planeStick === false ? -1 : 1);
}
function vGroundHeight(world, p, max = 40) { const h = vRay(world, p, _v5.set(0, -1, 0), max); return h ? h.t : max; }

// ---------------------------------------------------------------- fixed-wing aircraft
VPhys.plane = {
  init(v) {
    const d = v.def;
    // take-off speed from the wing: 15 percent over the flaps-down stall; controls reach full bite a little later
    if (!d.vStall) { d.vStall = Math.sqrt(2 * d.mass * 9.81 / (1.225 * d.wingArea * (d.cl0 + d.cla * d.stall + 0.45))); d.vRotate = d.vRotate || d.vStall * 1.15; d.vRef = d.vRef || d.vRotate * 1.5; }
    const st = v.state; st.thr = 0; st.gear = 1; st.gearDown = true; st.flaps = 1; st.flapUser = 0; st.stall = 0; st.aoa = 0; st.agl = 0; st.prop = 0; st.pullUp = 0; },
  onEnter(v) { if (v.onGround) v.state.thr = 0; },
  onKey(v, code) {
    const st = v.state;
    if (code === 'KeyG') { if (!st.gearDown || (st.agl > 3 && !v.onGround)) { st.gearDown = !st.gearDown; UI.toast(st.gearDown ? 'Gear down' : 'Gear up', 1.2); } else UI.toast('Gear stays down on the ground', 1.2); return true; }
    if (code === 'KeyF') { st.flapUser = st.flapUser ? 0 : 1; UI.toast(st.flapUser ? 'Flaps down' : 'Flaps automatic', 1.2); return true; }
    return false;
  },
  // c: the pilot's inputs (fw throttle, st rudder, zx roll, up brake, boost, aimDir where to fly)
  controls(v, c, mode) {
    const st = v.state, d = v.def, ctl = v.ctl;
    const dt = VEH.frameDt || 1 / 60;
    st.arcade = mode === 'arcade' || mode === 'ai';
    if (st.arcade) {
      // Blockfront flying: the mouse puts the aim where you want to go; W S and the arrows nudge the aim up and down,
      // A D and the arrows nudge it left and right; Shift and C (or Ctrl) set the throttle, and on the runway W also
      // throttles up. Let go and the plane levels out on the aim heading.
      if (mode === 'ai') st.thr = clamp(c.fw, 0, 1);
      else {
        const ground = st.arcGround !== false && v.onGround;
        // W and Shift throttle up, S and C throttle down; the arrows are the stick: down pulls the nose up and up
        // pushes it down (Settings.planeStick false swaps them); A D and the side arrows turn; the mouse steers too
        // Blockfront keys: Shift and C throttle; W S and the up down arrows are the stick (S and Down pull the nose up)
        st.thr = clamp(st.thr + ((c.boost ? 1 : 0) - (c.down ? 1 : 0)) * dt * 0.9, 0, 1);
        const A = VEH.aim;
        const pull = vPlanePull(c);
        // the stick: held, it moves the aim; let go and the nose eases back toward level (the mouse aim, once it
        // moves, is left where you put it)
        // BX (Henry): Shift and C are the only throttle; W only pitches the nose down and S only pitches it up, at a
        // steady rate, straight on the nose (not through the aim point), and let go it holds that attitude
        st.keyPull = ground ? 0 : pull;
        if (ground && pull > 0) A.pitch = Math.max(A.pitch, 0.25); // S on the runway lifts off
        const turn = c.ad !== undefined ? clamp(c.ad + c.lr, -1, 1) : c.st;
        A.yaw = wrapA(A.yaw - turn * 2.1 * dt);
        // the aim may lead the nose by at most about 70 degrees: holding A or D used to wind it past 180, and the
        // plane then turned the short way round, the opposite way to the key
        { const lead = wrapA(A.yaw - v.yaw); if (Math.abs(lead) > 1.2) A.yaw = wrapA(v.yaw + Math.sign(lead) * 1.2); }
        st.aimYaw = A.yaw; st.aimPitch = A.pitch;
      }
      if (mode === 'ai') { st.aimYaw = c.aimYaw; st.aimPitch = c.aimPitch; }
      st.rollIn = c.zx || 0; st.steerIn = c.st || 0;
      ctl.boost = c.boost; ctl.brake = c.up ? 1 : 0;
      return;
    }
    _q.copy(v.quat).invert();
    const w = _v4.copy(v.angVel).applyQuaternion(_q);
    const vr = d.vRotate || 30;
    ctl.boost = c.boost;
    if (mode === 'direct') {
      st.thr = clamp(c.fw, 0, 1); ctl.pitch = clamp(c.pitch, -1, 1); ctl.roll = clamp(c.roll, -1, 1); ctl.yaw = clamp(c.yaw || c.st, -1, 1);
    } else if (mode !== 'classic') {
      if (mode === 'ai') st.thr = clamp(c.fw, 0, 1);
      else { st.thr = clamp(st.thr + ((c.boost ? 1 : 0) - (c.down ? 1 : 0)) * dt * 0.6, 0, 1); const pl = vPlanePull(c); if (pl) VEH.aim.pitch = clamp(VEH.aim.pitch + pl * 1.1 * dt, -1.45, 1.45); }
      const ld = _v5.copy(c.aimDir).applyQuaternion(_q);
      let pitchErr = Math.atan2(ld.y, -ld.z), yawErr = Math.atan2(ld.x, -ld.z);
      const off = Math.acos(clamp(-ld.z, -1, 1));
      const upL = _v1.copy(VUP).applyQuaternion(_q);
      const bank = Math.atan2(-upL.x, upL.y);
      if (v.onGround) {
        // on the runway the mouse steers the wheels; the nose comes up by itself once there is flying speed
        ctl.yaw = clamp(yawErr * 3 - (-w.y) * 0.5 + c.st, -1, 1);
        ctl.roll = clamp(-bank * 2 + (c.zx || 0), -1, 1);
        const lift = v.speed > vr && (pitchErr > -0.05 || st.thr > 0.6);
        st.rotate = lift ? 1 : 0;
        ctl.pitch = lift ? clamp(0.12 * 4.5 + (pitchErr > 0 ? pitchErr * 2 : 0) - w.x * 0.7, -1, 1) : clamp(-w.x * 0.7 - 0.05, -1, 0.2);
      } else {
        // ground avoidance: look two seconds ahead and pull up (skipped when slow with the throttle back: landing)
        const landing = st.thr < 0.35 && v.speed < vr * 1.8;
        const ahead = st.agl + v.vel.y * 2.2;
        st.pullUp = 0; void landing; void ahead; // BX: no automatic pull up near the ground (Henry: free low flying and landing)
        if (st.pullUp > 0) { _e.setFromQuaternion(v.quat, 'YXZ'); pitchErr = lerp(pitchErr, 0.3 - _e.x, st.pullUp); yawErr *= 1 - st.pullUp; }
        // roll so the target sits above the nose, or level the wings when it is close to it
        const wAim = sstep(0.04, 0.3, off) * (1 - st.pullUp);
        let aimRoll = Math.atan2(ld.x, Math.abs(ld.y) + 0.05);
        if (ld.y < 0 && off < 1.2) aimRoll = clamp(aimRoll, -0.9, 0.9);
        // bank limit so a long level turn holds its height (steeper only when the target is well above or below)
        const bankMax = 1.15 + clamp(Math.abs(Math.atan2(c.aimDir.y, Math.hypot(c.aimDir.x, c.aimDir.z))) * 2, 0, 0.5) + (v.vel.y > 0 ? 0.15 : 0);
        aimRoll = clamp(bank + aimRoll, -bankMax, bankMax) - bank;
        const rollErr = lerp(-bank, aimRoll, wAim);
        ctl.roll = clamp(rollErr * 2.4 - (-w.z) * 0.45, -1, 1);
        ctl.pitch = clamp(pitchErr * 4.5 - w.x * 0.7, -1, 1);
        // stall protection only near the edge: a slow plane pulled hard still stalls
        if (st.aoa > d.stall * 0.9 && ctl.pitch > 0) ctl.pitch *= 0.4;
        ctl.yaw = clamp(yawErr * 1.2 - (-w.y) * 0.4, -1, 1) * 0.5 + c.st * 0.8;
        if (c.zx) ctl.roll = c.zx;
      }
    } else {
      st.thr = clamp(st.thr + ((c.boost ? 1 : 0) - (c.down ? 1 : 0)) * dt * 0.6, 0, 1);
      ctl.boost = st.thr > 0.98 && c.boost;
      ctl.pitch = vPlanePull(c); ctl.roll = c.st; ctl.yaw = c.zx;
    }
    ctl.brake = c.up || (v.onGround && st.thr < 0.05 && v.speed < 3) ? 1 : 0;
  },
  step(v, h, world) {
    if (v.state.arcade && v.driver && !v.dead) return this.arcStep(v, h, world);
    v.state.arcGround = undefined;
    const d = v.def, st = v.state, c = v.ctl;
    const f = vT().copy(v.fwd(_v2)), u = vT().copy(v.up(_v1)), r = vT().copy(v.right(_v3));
    const V = v.vel.length();
    const rho = vAirDensity(v.pos.y);
    const healthK = v.dead ? 0 : clamp(v.health / v.maxHealth / 0.3, 0.4, 1);
    // ground clearance for ground effect (checked at a lower rate)
    st.aglT = (st.aglT || 0) - h; if (st.aglT <= 0) { st.aglT = 0.1; st.agl = vGroundHeight(world, vT().copy(v.pos).add(vT().set(0, 0.5, 0)), 60) - 0.5; }
    st.gear += ((st.gearDown ? 1 : 0) - st.gear) * (1 - Math.exp(-h * 1.2));
    // flaps run themselves: out for take-off and landing, in once there is speed (F holds them out)
    const flapWant = st.flapUser || (st.gearDown && v.speed < (d.vRotate || 30) * 1.7) ? 1 : 0;
    st.flaps += (flapWant - st.flaps) * (1 - Math.exp(-h * 0.8));
    let alpha = 0, beta = 0;
    if (V > 0.8) {
      const vN = vT().copy(v.vel).multiplyScalar(1 / V);
      alpha = Math.atan2(-v.vel.dot(u), v.vel.dot(f));
      beta = Math.atan2(v.vel.dot(r), v.vel.dot(f));
      // lift curve with a soft stall
      const a = alpha, sa = d.stall;
      let CL = d.cl0 + d.cla * a;
      if (Math.abs(a) > sa) CL = Math.sign(a) * (d.cl0 + d.cla * sa) * Math.max(0.35, 1 - (Math.abs(a) - sa) * 2.2);
      if (Math.abs(a) > 1.2) CL *= Math.max(0, (Math.PI / 2 - Math.abs(a)) / 0.37);
      CL += st.flaps * 0.45;
      const span = d.span || 10;
      const ge = st.agl < span ? 1 + 0.35 * Math.pow(1 - Math.max(0, st.agl) / span, 2) : 1;
      const q = 0.5 * rho * V * V;
      const liftDir = vT().copy(r).cross(vN).normalize();
      const L = q * d.wingArea * CL * ge * healthK;
      const CD = d.cd0 + d.k * CL * CL / ge + st.gear * (d.gearDrag || 0.015) + st.flaps * 0.04 + (Math.abs(a) > sa ? 0.3 * (Math.abs(a) - sa) : 0) + (v.dead ? 0.05 : 0);
      const D = q * d.wingArea * CD;
      const Y = -q * d.wingArea * (d.side || 0.5) * beta;
      v.addForce(liftDir.multiplyScalar(L).addScaledVector(vN, -D).addScaledVector(r, Y));
      st.stall = Math.abs(a) > sa && V > 5 && !v.onGround ? 1 : 0;
    }
    st.aoa = alpha;
    // thrust: propellers lose push at speed, jets hold it and add afterburner
    const thr = v.dead ? 0 : st.thr;
    v.throttleState = thr;
    let T = d.thrust * thr * healthK;
    if (d.sound === 'jet') { if (c.boost && thr > 0.9 && d.afterburner) T *= 1 + d.afterburner; T *= 0.85 + 0.15 * rho / 1.225; }
    else T *= clamp(1.15 - V / (d.vmax * 1.25), 0.25, 1.15) * (rho / 1.225);
    v.addForce(vT().copy(f).multiplyScalar(T));
    // control and stability moments, scaled by dynamic pressure
    const q = 0.5 * rho * V * V, qRef = 0.5 * 1.225 * d.vRef * d.vRef;
    const auth = clamp(q / qRef, 0.04, 1.5) * (v.dead ? 0.2 : 1);
    _q.copy(v.quat).invert();
    const w = vT().copy(v.angVel).applyQuaternion(_q);
    const R = d.rates;
    const acc = vT().set(
      c.pitch * R[0] * auth - w.x * (0.6 + auth * 2.2) - alpha * d.stab[0] * auth,
      -c.yaw * R[1] * auth - w.y * (0.6 + auth * 1.6) - beta * d.stab[1] * auth,
      -c.roll * R[2] * auth - w.z * (0.8 + auth * 2.4),
    );
    if (st.stall) { acc.z += Math.sin(v.age * 7.3 + v.id) * 1.4; acc.x -= 0.6; }
    // rotation on the runway: lift the nose to a take-off attitude briskly once there is flying speed
    if (v.onGround && st.rotate && !v.dead) { _e.setFromQuaternion(v.quat, 'YXZ'); acc.x += clamp((0.2 - _e.x) * 8 - w.x * 3, -3, 3); }
    if (!v.onGround) st.rotate = 0;
    v.angVel.addScaledVector(acc.applyQuaternion(v.quat), h);
    // landing gear (a belly slide when it is up)
    const contacts = vGear(v, h, world, d.gear, { retracted: st.gear < 0.9, steer: c.yaw, brake: c.brake, rolling: 0.012, mu: 0.85 });
    v.onGround = contacts > 0;
    v.rpm += ((v.driver || thr > 0 ? 0.15 + thr * 0.85 + (c.boost && d.afterburner ? 0.15 : 0) : 0) - v.rpm) * (1 - Math.exp(-h * (d.sound === 'jet' ? 0.9 : 2)));
    v.load = lerp(v.load, thr, 1 - Math.exp(-h * 3));
  },
  // arcade flight, after Blockfront's easy flying: speed is a single number that eases toward the throttle, the
  // attitude eases toward the aim (roll into the bank, the bank turns the plane, the nose follows the aim), and the
  // plane moves along its nose. It cannot stall at normal speeds; slow it sinks gently and the throttle comes up by
  // itself unless you are landing. On the ground the wheels carry it, the mouse and A D steer, and pulling back
  // (S, the mouse up, or simply full throttle) lifts it off once it is fast enough. Touching down gently lands.
  arcStep(v, h, world) {
    const d = v.def, st = v.state, c = v.ctl;
    const vr = d.vRotate || 30, cruise = d.arcSpeed || clamp(d.vmax * 0.72, Math.max(40, vr * 2.2), 160);
    if (st.arcGround === undefined) { st.arcGround = v.onGround; st.spd = v.speed; st.rollV = st.yawV = st.pitchV = 0; if (st.aimYaw === undefined) st.aimYaw = v.yaw; }
    if (st.aimYaw === undefined) { st.aimYaw = v.yaw; st.aimPitch = 0; }
    if (st.rollV === undefined) { st.rollV = st.yawV = st.pitchV = 0; if (st.spd === undefined) st.spd = v.speed; }
    _e.setFromQuaternion(v.quat, 'YXZ');
    let yaw = _e.y, pitch = _e.x, roll = _e.z;
    const k = (r) => Math.min(1, h * r);
    const healthK = clamp(v.health / v.maxHealth / 0.3, 0.5, 1);
    const ab = d.afterburner && c.boost && st.thr > 0.97 && !st.arcGround;
    const top = cruise * (ab ? 1.4 : 1) * healthK;
    st.spd += (st.thr * top - st.spd) * h * (ab ? 1.1 : st.arcGround ? 0.9 : 0.75);
    v.throttleState = st.thr;
    const f = v.fwd(_v2);
    if (st.arcGround) {
      // rolling on the wheels: the gear springs carry the weight, we set the speed along the heading
      if (st.thr < 0.05 || c.brake) st.spd = Math.max(0, st.spd - 14 * h);
      vCarrierAssist(v, h);
      const err = wrapA(st.aimYaw - yaw);
      const turn = (clamp(err * 2, -1, 1) * 0.7 - (st.steerIn || 0) * 0.5) * clamp(st.spd / 8, 0.25, 1);
      const contacts = vGear(v, h, world, d.gear, { retracted: false, steer: 0, brake: 0, rolling: 0, mu: 0.9 });
      v.onGround = contacts > 0;
      // BX: rough ground: the wheels ride up over steps and bumps (the springs alone cannot climb a block edge, so the
      // plane stuck or tipped), and the wings stay near level while rolling
      {
        const gear = v.gearPts || d.gear; let need = -1e9;
        for (const g of gear) {
          const q = v.toWorld(_v4.set(g.x, 0, g.z), vT()); q.y = v.pos.y + 2.2;
          const hit = vRay(world, q, _v5.set(0, -1, 0), 6);
          if (hit) need = Math.max(need, q.y - hit.t - (g.y - g.r) + 0.02);
        }
        // a long nose, low wings or a tail can meet rising ground before the wheels do: they ride over it as well
        const bb = v.model.bbox, low = (d.com ? d.com[1] : 1.5) - 0.65, sx = Math.min(bb.mx.x, (d.span || 8) / 2) * 0.92;
        for (const [px, pz] of [[0, bb.mn.z * 0.95], [0, bb.mn.z * 0.55], [-sx, 0.5], [sx, 0.5], [-sx * 0.55, 0.3], [sx * 0.55, 0.3]]) {
          const q = v.toWorld(_v4.set(px, low, pz), vT()), y0 = q.y; q.y += 1.6;
          const hit = vRay(world, q, _v5.set(0, -1, 0), 1.6 + 0.2);
          if (hit && hit.t > 0.05) need = Math.max(need, v.pos.y + (q.y - hit.t) + 0.2 - y0);
        }
        if (need > v.pos.y && need - v.pos.y < 2.2) { v.pos.y += Math.min(need - v.pos.y, h * 5); if (v.vel.y < 0) v.vel.y = 0; v.onGround = true; st.groundAge = 0; }
        _e.setFromQuaternion(v.quat, 'YXZ');
        if (Math.abs(_e.z) > 0.25 || Math.abs(_e.x) > 0.35) { _e.z = clamp(_e.z, -0.25, 0.25); _e.x = clamp(_e.x, -0.35, 0.35); v.quat.setFromEuler(_e); v.angVel.x *= 0.5; v.angVel.z *= 0.5; }
      }
      _v4.set(f.x, 0, f.z).normalize();
      v.vel.x = _v4.x * st.spd; v.vel.z = _v4.z * st.spd;
      v.angVel.y = turn;
      v.force.x = v.force.z = 0;
      if (!v.onGround) { st.groundAge = (st.groundAge || 0) + h; if (st.groundAge > 0.4) st.arcGround = false; } else st.groundAge = 0;
      const pull = st.aimPitch > 0.08; // BX: only S (or the mouse) lifts off; full throttle alone just rolls
      if (st.spd > vr && pull) {
        st.arcGround = false; st.aimPitch = Math.max(st.aimPitch, 0.22); if (v.driver === 'player') VEH.aim.pitch = Math.max(VEH.aim.pitch, 0.22);
        v.pos.y += 0.25; v.vel.y = 2; st.airT = 0;
      }
      v.ctl.pitch = 0; v.ctl.roll = 0; v.ctl.yaw = turn;
    } else {
      const ctrl = clamp(st.spd / (vr * 1.1), 0.3, 1);
      const err = wrapA(st.aimYaw - yaw);
      const wantRoll = st.rollIn ? clamp(roll - st.rollIn * 1.6, -1.5, 1.5) : clamp(err * 2.0, -1.2, 1.2);
      st.rollV += (clamp((wantRoll - roll) * 4.5, -3.6, 3.6) - st.rollV) * k(9);
      roll += st.rollV * h;
      const yawCap = (Math.abs(Math.sin(roll)) * 2.7 + 0.3) * ctrl, wantYawV = clamp(err * 3.6, -yawCap, yawCap); // BX: tighter turns
      st.yawV += (wantYawV - st.yawV) * k(7);
      yaw += st.yawV * h;
      // nose toward the aim; a slow plane cannot climb steeply (no surprise stalls)
      // BX: the climb limit grows smoothly with speed (a hard step at one speed made the nose drop, the plane speed up
      // and the nose rise again, over and over)
      const maxUp = lerp(0.15, 1.2, sstep(vr * 0.95, vr * 1.6, st.spd));
      let wantPitch = clamp(st.aimPitch, -1.2, maxUp);
      // close to the ground the nose will not point steeply down unless you are landing, and a landing flares
      const landingNow = st.thr < 0.35 && st.spd < vr * 1.6 && st.clear !== undefined && st.clear < 35;
      if (landingNow && st.clear !== undefined && st.clear < 7) wantPitch = Math.max(wantPitch, lerp(0.03, -0.08, st.clear / 7));
      // look ahead for the ground and climb away from it, unless the throttle is back and slow: you are landing
      st.aglT = (st.aglT || 0) - h;
      const landing = landingNow;
      if (st.aglT <= 0) {
        st.aglT = 0.15; const fx = -Math.sin(yaw), fz = -Math.cos(yaw); let g = -1e9;
        for (const dd of v.speed > 70 ? [0, 25, 60, 110, 180, 260] : [0, 20, 45, 80, 130]) { const x = Math.floor(v.pos.x + fx * dd), z = Math.floor(v.pos.z + fz * dd); g = Math.max(g, world.isLoaded(x, z) ? world.surfaceY(x, z) + 1 : vGenGround(world, x + 0.5, z + 0.5)); }
        st.clear = g > -1e8 ? v.pos.y - g : 999;
      }
      // the warning distance grows with the sink rate, so a steep dive starts pulling out in time
      const need = 22 + Math.max(0, -v.vel.y) * 2.8;
      st.pullUp = 0; void need; // BX: no automatic pull up: you can fly low, land anywhere, and crash if you misjudge it
      if (st.pullUp) wantPitch = lerp(wantPitch, Math.max(wantPitch, 0.35), st.pullUp);
      if (st.keyPull) {
        // the stick: the nose moves at a steady rate while W or S is held (S slowly when there is little speed)
        const rate = st.keyPull > 0 ? lerp(0.3, 0.75, sstep(vr * 0.95, vr * 1.6, st.spd)) : 0.75;
        st.pitchV += (st.keyPull * rate * ctrl - st.pitchV) * k(8);
        pitch = clamp(pitch + st.pitchV * h, -1.2, 1.2);
        st.aimPitch = pitch; if (v.driver === 'player') VEH.aim.pitch = pitch;
      } else {
        st.pitchV += (clamp((wantPitch - pitch) * 3.4, -1.7, 1.7) * ctrl - st.pitchV) * k(st.pullUp ? 10 : 7);
        pitch += st.pitchV * h;
      }
      // flying speed is kept up unless you are landing: at altitude the plane never sinks out of the sky
      // BX: the throttle is yours: the floor keeps the airspeed up without pushing the throttle back to 85 percent
      if (!landing && st.spd < vr * 1.15) st.spd += (vr * 1.15 - st.spd) * Math.min(1, h * 1.5);
      st.spd -= f.y * 7 * h;
      st.spd = clamp(st.spd, 0, top * 1.35);
      v.quat.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
      v.fwd(_v4);
      v.vel.copy(_v4).multiplyScalar(st.spd);
      v.vel.y -= (1 - clamp(st.spd / vr, 0, 1)) * (landingNow && st.clear < 7 ? 3 : 8);
      // a landing settles onto the wheels at a gentle sink rate instead of floating down the runway
      if (landingNow && st.clear < 7) v.vel.y = clamp(v.vel.y, -3, -1.2 - st.clear * 0.15);
      v.angVel.set(0, 0, 0); v.force.set(0, 0, 0); v.torque.set(0, 0, 0);
      // wheels touching down gently, nose up a little and wings near level: we are landed
      const contacts = st.gearDown ? vGear(v, h, world, d.gear, { retracted: false }) : 0;
      v.force.set(0, 0, 0); v.torque.set(0, 0, 0);
      v.onGround = contacts > 0;
      st.airT = (st.airT || 0) + h;
      if (contacts && st.airT > 1.2 && pitch > -0.3 && Math.abs(roll) < 0.5 && (st.thr < 0.5 || st.spd < vr * 1.3)) { st.arcGround = true; st.spd = Math.min(st.spd, Math.hypot(v.vel.x, v.vel.z)); v.vel.y = Math.max(v.vel.y, -1); if (v.driver === 'player') VEH.aim.pitch = 0; st.aimPitch = 0; }
      v.ctl.pitch = clamp(st.pitchV, -1, 1); v.ctl.roll = clamp(st.rollV, -1, 1); v.ctl.yaw = clamp(st.yawV, -1, 1);
      st.stall = 0;
    }
    st.aoa = 0;
    st.gear += ((st.gearDown ? 1 : 0) - st.gear) * (1 - Math.exp(-h * 1.2));
    const flapWant = st.flapUser || (st.gearDown && st.spd < vr * 1.7) ? 1 : 0;
    st.flaps += (flapWant - st.flaps) * (1 - Math.exp(-h * 0.8));
    v.rpm += ((0.15 + st.thr * 0.85 + (ab ? 0.15 : 0)) - v.rpm) * (1 - Math.exp(-h * (d.sound === 'jet' ? 0.9 : 2)));
    v.load = lerp(v.load, st.thr, 1 - Math.exp(-h * 3));
    st.agl = st.clear !== undefined ? st.clear : 0;
  },
  visual(v, dt, world) {
    const d = v.def, st = v.state, c = v.ctl, N = v.nodes;
    st.prop += v.rpm * dt * 70;
    for (let i = 0; i < 4; i++) { const n = N['prop' + i]; if (n) for (const k of ['g', 's']) n[k].rotation.z = st.prop * (i % 2 && d.counterProps ? -1 : 1) + i; }
    const set = (n, ax, a) => { if (N[n]) for (const k of ['g', 's', 'gl']) N[n][k].rotation[ax] = a; };
    set('elevator', 'x', -c.pitch * 0.35); set('rudder', 'y', c.yaw * 0.35); set('aileronL', 'x', c.roll * 0.3); set('aileronR', 'x', -c.roll * 0.3);
    set('flaps', 'x', st.flaps * 0.6);
    set('canard', 'x', c.pitch * 0.35); set('vector', 'x', -c.pitch * 0.22);
    // swing wings: spread to take off and turn, swept back at speed with the wheels up
    if (N.sweepL) { const want = sstep(90, 190, v.speed); st.sweep = (st.sweep || 0) + clamp(want - (st.sweep || 0), -dt * 0.5, dt * 0.5); set('sweepL', 'y', st.sweep * 0.82); set('sweepR', 'y', -st.sweep * 0.82); }
    // gear legs fold up into the wings or fuselage
    if (N.gear) for (const k of ['g', 's']) { N.gear[k].scale.y = Math.max(0.02, st.gear); N.gear[k].visible = st.gear > 0.05; }
    if (N.bay) set('bay', 'z', v.ctl.fire2 ? 0 : 0);
    if (N.canopy) for (const k of ['g', 's', 'gl']) N.canopy[k].position.z = N.canopy.at[2] + (v.driver ? 0 : 0.45);
    // contrails at altitude, vapour off the wingtips in hard turns
    const V = v.speed;
    if (!v.dead && V > 40 && d.span) {
      const g = Math.abs(v.state.aoa) * V * V / 900;
      if (g > 3.5 || v.pos.y > 300) for (const s of [-1, 1]) { const tip = v.toWorld(_v4.set(s * d.span * 0.5, 0, 0.3)); Effects.parts.push({ type: 0, p: tip.clone(), v: v.vel.clone().multiplyScalar(0.02), s: 0.06, grow: 0.25, c: Effects.litColor([0.95, 0.96, 1], [0, 0, 0, 1]), a: 0.35, life: v.pos.y > 300 ? 4 : 0.6, age: 0, rot: 0, g: 0 }); }
    }
    // BX: jets: the pipes glow with the throttle and a flame stands behind them on afterburner (59i)
    if (d.plumes) vPlumes(v, dt);
    // jet exhaust glow
    else if (d.nozzle && !v.dead) { const np = v.toWorld(_v4.fromArray(d.nozzle)); const ab = c.boost && st.thr > 0.9 && d.afterburner; const k = 0.3 + st.thr * 0.7; for (let i = 0; i < (ab ? 4 : 1); i++) Effects.parts.push({ type: 1, p: np.clone().addScaledVector(v.fwd(_v5), -i * 0.5), v: v.vel.clone(), s: (ab ? 0.45 : 0.18) * k, grow: -0.2, c: ab ? [40, 22, 9] : [8, 4, 2], a: 1, life: 0.05, age: 0, rot: 0, g: 0 }); v.lightList = ab ? [{ x: np.x, y: np.y, z: np.z, color: [1, 0.55, 0.2], power: 3, radius: 10, type: 1, held: true, flicker: 1 }] : null; }
    v.shakeEngine = v.driver === 'player' ? (v.onGround ? v.speed * 0.03 : 0.15) + st.stall * 1.5 : 0;
  },
  hudInfo(v) {
    const st = v.state, parts = [];
    parts.push('throttle <b>' + Math.round((st.thr || 0) * 100) + '%</b> (Shift C)');
    parts.push((VEH.flightMode === 'arcade' ? 'easy flying' : VEH.flightMode === 'mouse' ? 'realistic' : 'classic') + ' (O)');
    parts.push('gear ' + (st.gearDown ? 'down' : 'up') + ' (G)' + (st.flaps ? ' · flaps' : ''));
    if (st.stall) parts.push('<span class="vh-warn">STALL</span>');
    if (v.onGround && st.thr < 0.1) parts.push('Shift throttles up, S lifts off');
    return parts.join(' · ');
  },
};

// ---------------------------------------------------------------- helicopters: easy on keyboard and mouse
VPhys.heli = {
  init(v) { v.state.rotor = 0; v.state.rotA = 0; v.state.tailA = 0; },
  // Space climbs, Shift (or C) sinks, W S A D tilt, the mouse turns; with the stick let go it brakes to a hover
  controls(v, c) { const ctl = v.ctl; ctl.fw = c.fw; ctl.st = c.st; ctl.up = c.up; ctl.down = Math.max(c.down, c.boost); ctl.boost = 0; ctl.zx = c.zx; },
  step(v, h, world) {
    const d = v.def, st = v.state, c = v.ctl;
    const live = !!v.driver && !v.dead;
    st.rotor += ((live ? 1 : 0) - st.rotor) * (1 - Math.exp(-h * (live ? 0.6 : 0.15)));
    const up = vT().copy(v.up(_v1));
    // attitude: tilt toward the stick, heading toward the view
    _e.setFromQuaternion(v.quat, 'YXZ');
    const yaw = _e.y, pitch = _e.x, roll = _e.z;
    const tilt = (d.tilt || 0.38) * 1.2;
    let wantPitch = -(c.fw || 0) * tilt, wantRoll = -(c.st || 0) * tilt * 0.85;
    if (!v.onGround) {
      const vf = v.vel.x * -Math.sin(yaw) + v.vel.z * -Math.cos(yaw), vr = v.vel.x * Math.cos(yaw) - v.vel.z * Math.sin(yaw);
      if (Math.abs(c.fw || 0) < 0.1) wantPitch = clamp(vf * 0.035, -tilt * 0.8, tilt * 0.8);
      if (Math.abs(c.st || 0) < 0.1) wantRoll = clamp(vr * 0.035, -tilt * 0.6, tilt * 0.6);
    }
    const wantYaw = c.aimYaw !== undefined ? c.aimYaw : yaw;
    const k = st.rotor * (v.onGround && st.rotor < 0.9 ? 0.2 : 1);
    const yawRate = clamp(wrapA(wantYaw - yaw) * 3.6, -2.8, 2.8);
    const target = vT().set((wantPitch - pitch) * 3.2, yawRate, (wantRoll - roll) * 3.2);
    // build target angular velocity in world space from Euler rates (good enough at modest tilts)
    const qy = _q.setFromAxisAngle(VUP, yaw);
    const wx = vT().set(1, 0, 0).applyQuaternion(qy).multiplyScalar(target.x);
    const wz = vT().copy(v.fwd(_v4)).multiplyScalar(-target.z);
    const wT = vT().copy(VUP).multiplyScalar(target.y).add(wx).add(wz);
    if (!v.onGround || st.rotor > 0.8) v.angVel.lerp(wT.multiplyScalar(k), 1 - Math.exp(-h * 4 * k));
    // collective holds altitude unless asked to climb or sink
    const g = 9.81 * VEH.gravityScale;
    const vc = (c.up || 0) - (c.down || 0);
    const hover = v.mass * g / Math.max(0.6, up.y);
    st.aglT = (st.aglT || 0) - h; if (st.aglT <= 0) { st.aglT = 0.12; st.agl = vGroundHeight(world, vT().copy(v.pos).add(vT().set(0, 0.3, 0)), 40) - 0.3; }
    const ge = st.agl < d.rotorR * 2 ? 1 + 0.12 * (1 - st.agl / (d.rotorR * 2)) : 1;
    const wantVy = vc * (d.climb || 7);
    let T = hover + (wantVy - v.vel.y) * v.mass * 1.8;
    T = clamp(T, 0, v.mass * g * 2.2) * st.rotor * st.rotor * ge * (v.dead ? 0.2 : clamp(v.health / v.maxHealth / 0.3, 0.5, 1));
    if (!live && v.onGround) T = 0;
    v.addForce(vT().copy(up).multiplyScalar(T));
    // body drag (more sideways and vertical than forward)
    _q.copy(v.quat).invert();
    const lv = vT().copy(v.vel).applyQuaternion(_q);
    const dr = vT().set(-lv.x * Math.abs(lv.x) * 0.9, -lv.y * Math.abs(lv.y) * 1.2, -lv.z * Math.abs(lv.z) * (d.dragZ || 0.35) * 0.45).multiplyScalar(v.mass / 1000).applyQuaternion(v.quat);
    v.addForce(dr.add(vT().copy(v.vel).multiplyScalar(-v.mass * 0.035)));
    const contacts = vGear(v, h, world, d.gear, { skid: !(c.fw || c.st) || st.rotor < 0.5, mu: 0.9 });
    v.onGround = contacts > 0;
    v.throttleState = clamp(T / Math.max(1, v.mass * g * 1.4), 0, 1);
    v.rpm = st.rotor; v.load = lerp(v.load, 0.4 + Math.abs(vc) * 0.4 + Math.abs(c.fw || 0) * 0.2, 1 - Math.exp(-h * 3));
  },
  visual(v, dt, world) {
    const d = v.def, st = v.state, N = v.nodes;
    st.rotA += st.rotor * dt * 28; st.tailA += st.rotor * dt * 120;
    for (const k of ['g', 's']) { if (N.rotor) N.rotor[k].rotation.y = -st.rotA; if (N.rotor2) N.rotor2[k].rotation.y = st.rotA + 0.4; if (N.tail) N.tail[k].rotation.x = st.tailA; }
    // rotor wash kicks up dust and spray
    if (st.rotor > 0.6 && st.agl < 14 && Math.random() < dt * 30) {
      const a = Math.random() * 6.283, r = d.rotorR * (0.6 + Math.random() * 0.8);
      const gp = V3(v.pos.x + Math.cos(a) * r, v.pos.y - st.agl, v.pos.z + Math.sin(a) * r);
      const wl = waterSurface(world, gp.x, gp.z, gp.y + 1, U.uTime.value);
      const id = world.getId(Math.floor(gp.x), Math.floor(gp.y - 0.5), Math.floor(gp.z));
      const col = wl !== null ? [0.75, 0.8, 0.85] : id ? (Materials.avgLinear[BLOCKS[id].layers[0]] || [0.4, 0.35, 0.3]).map((x) => x * 1.3 + 0.03) : null;
      if (col) { const l = world.getLight(Math.floor(gp.x), gp.y + 1, Math.floor(gp.z)); Effects.parts.push({ type: 0, p: V3(gp.x, (wl !== null ? wl : gp.y) + 0.3, gp.z), v: V3(Math.cos(a) * 6, 0.8, Math.sin(a) * 6), s: 0.4, grow: 1.2, c: Effects.litColor(col, l), a: 0.35 * (1 - st.agl / 14), life: 1.6, age: 0, rot: Math.random() * 6, g: -0.1 }); }
    }
    v.shakeEngine = v.driver === 'player' ? st.rotor * 0.35 : 0;
  },
  hudInfo(v) { return 'W S A D fly · mouse turns · Shift up · C down' + (v.state.rotor < 0.95 && v.driver ? ' · rotor ' + Math.round(v.state.rotor * 100) + '%' : ''); },
};

// ---------------------------------------------------------------- multi-stage rocket
const VDebris = {
  list: [],
  add(nodes, v, vel) {
    const g = new THREE.Group(), s = new THREE.Group();
    for (const n of nodes) { n.g.updateMatrixWorld(true); const wm = n.g.matrixWorld.clone(); for (const [src, dst] of [[n.g, g], [n.s, s]]) for (const ch of [...src.children]) { const m = ch.clone(); m.matrix.copy(wm).multiply(ch.matrix); m.matrix.decompose(m.position, m.quaternion, m.scale); dst.add(m); } n.g.visible = n.s.visible = false; if (n.gl) n.gl.visible = false; }
    Pipeline.scenes.gbuf.add(g); Pipeline.scenes.shadow.add(s);
    this.list.push({ g, s, vel: vel.clone(), w: V3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4), age: 0, center: v.pos.clone() });
  },
  update(dt, world) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i];
      d.age += dt;
      d.vel.y -= 9.81 * VEH.gravityScale * dt; d.vel.multiplyScalar(1 - dt * 0.05 * vAirDensity(d.center.y));
      const step = d.vel.clone().multiplyScalar(dt);
      d.center.add(step);
      for (const o of [d.g, d.s]) { for (const m of o.children) { m.position.add(step); m.position.sub(d.center); m.position.applyAxisAngle(V3(1, 0, 0), d.w.x * dt).applyAxisAngle(V3(0, 0, 1), d.w.z * dt); m.position.add(d.center); m.rotateOnWorldAxis(V3(1, 0, 0), d.w.x * dt); m.rotateOnWorldAxis(V3(0, 0, 1), d.w.z * dt); } }
      if (solidAt(world, d.center.x, d.center.y, d.center.z) || d.center.y < SEA - 4 || d.age > 90) {
        if (d.age < 90 && d.center.y > SEA - 4) VEH.explode(d.center.clone(), 2.5, null);
        d.g.parent && d.g.parent.remove(d.g); d.s.parent && d.s.parent.remove(d.s); this.list.splice(i, 1);
      }
    }
  },
};
VPhys.rocket = {
  init(v) {
    const d = v.def, st = v.state;
    st.stage = 0; st.fuel = d.stages.map((s) => s.fuel); st.ignite = -1; st.lit = false; st.held = true; st.orbit = false; st.capsule = false; st.chute = 0;
    st.padY = v.pos.y; st.heading = v.yaw; st.nudge = V3();
    this._mass(v);
    // the launch stand stays on the ground
    const stand = new VB();
    const P = { kind: VK.steel, color: [0.42, 0.42, 0.4] };
    stand.lathe([[2.1, 0], [2.1, 0.5], [1.6, 0.6], [1.6, 0.0]], 24, { kind: VK.paint, py: -1, color: [0.55, 0.55, 0.52] });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.785; stand.tube([[Math.cos(a) * 1.9, 0.5, Math.sin(a) * 1.9], [Math.cos(a) * 1.2, 2.6, Math.sin(a) * 1.2]], 0.09, 6, P); stand.box([Math.cos(a) * 1.15, 2.7, Math.sin(a) * 1.15], [0.18, 0.18, 0.18], P); }
    stand.decal([2.11, 0.28, 0], [1, 0, 0], [0, 1, 0], [1.2, 0.3], 3); stand.decal([-2.11, 0.28, 0], [-1, 0, 0], [0, 1, 0], [1.2, 0.3], 3);
    // service tower beside the pad
    for (const [x, z] of [[4.2, -0.8], [5.8, -0.8], [4.2, 0.8], [5.8, 0.8]]) stand.box([x, 13, z], [0.12, 13, 0.12], { kind: VK.paint, py: -1, color: [0.7, 0.26, 0.12] });
    for (let y = 1; y < 26; y += 2.2) { stand.box([5.0, y, -0.8], [0.8, 0.06, 0.06], { kind: VK.paint, py: -1, color: [0.7, 0.26, 0.12], detail: true }); stand.box([5.0, y, 0.8], [0.8, 0.06, 0.06], { kind: VK.paint, py: -1, color: [0.7, 0.26, 0.12], detail: true }); stand.tube([[4.2, y, -0.8], [5.8, y + 2.2, -0.8]], 0.04, 4, { kind: VK.paint, py: -1, color: [0.7, 0.26, 0.12], detail: true }); stand.tube([[4.2, y, 0.8], [5.8, y + 2.2, 0.8]], 0.04, 4, { kind: VK.paint, py: -1, color: [0.7, 0.26, 0.12], detail: true }); }
    for (const y of [9, 17, 23]) stand.box([3.1, y, 0], [1.1, 0.08, 0.5], { kind: VK.steel, color: [0.4, 0.4, 0.38] });
    const b = stand.build();
    const g = new THREE.Group(), s = new THREE.Group();
    const m = new THREE.Mesh(b.full, VMat.mat); VMat.bindMesh(m, Object.assign({}, v.look, { paintA: V3(0.6, 0.6, 0.58), camo: 0, wear: 0.5 })); g.add(m);
    s.add(new THREE.Mesh(b.lod, VMat.shadowMat));
    for (const o of [g, s]) { o.position.copy(v.pos); o.quaternion.copy(v.quat); o.updateMatrixWorld(true); }
    Pipeline.scenes.gbuf.add(g); Pipeline.scenes.shadow.add(s);
    v.extraRoots = [g, s];
    st.standLook = m.userData.look;
  },
  _mass(v) {
    const d = v.def, st = v.state;
    let m = d.payload;
    for (let i = st.stage; i < d.stages.length; i++) m += d.stages[i].dry + st.fuel[i];
    if (st.capsule) m = d.payload;
    v.mass = m; const I = m * (st.capsule ? 2 : 40); v.invI.set(1 / I, 1 / (m * (st.capsule ? 2 : 3)), 1 / I);
  },
  onKey(v, code) {
    const st = v.state;
    if (code === 'Space') {
      if (st.ignite < 0 && !st.lit) { st.ignite = 3.2; UI.toast('Ignition sequence: 3', 1); VAudio.beep && VAudio.beep(); return true; }
      if (st.lit && !st.capsule && st.stage < v.def.stages.length - 1) { this._separate(v); return true; }
      if (st.capsule && !st.chute) { st.chute = 0.01; return true; }
      return true;
    }
    return false;
  },
  controls(v, c) { v.state.nudge.set(c.st, 0, c.fw); },
  _separate(v) {
    const d = v.def, st = v.state;
    const part = d.stages[st.stage].part;
    if (v.nodes[part]) VDebris.add([v.nodes[part]], v, v.vel.clone().add(v.up(V3()).multiplyScalar(-3)));
    st.stage++;
    this._mass(v);
    UI.toast(st.stage < d.stages.length ? 'Stage ' + (st.stage + 1) + ' ignition' : 'Engines off', 1.6);
    VAudio.boom(v.pos, 0.4);
    for (let i = 0; i < 20; i++) Effects.parts.push({ type: 0, p: v.toWorld(V3((Math.random() - 0.5) * 2, d.stages[st.stage - 1].sepY || 0, (Math.random() - 0.5) * 2)), v: V3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 6), s: 0.6, grow: 1.6, c: Effects.litColor([0.85, 0.85, 0.85], [0, 0, 0, 1]), a: 0.5, life: 3, age: 0, rot: 0, g: 0 });
  },
  step(v, h, world) {
    const d = v.def, st = v.state;
    const up = vT().copy(v.up(_v1));
    if (st.ignite > 0) { const before = Math.ceil(st.ignite); st.ignite -= h; const after = Math.ceil(st.ignite); if (after !== before && after > 0) UI.toast('Ignition sequence: ' + after, 1); if (st.ignite <= 0) { st.lit = true; st.ignite = 0; UI.toast('Liftoff', 1.6); } }
    let T = 0;
    if (st.lit && !st.capsule && st.stage < d.stages.length && !v.dead) {
      const sg = d.stages[st.stage];
      if (st.fuel[st.stage] > 0) { T = sg.thrust; st.fuel[st.stage] = Math.max(0, st.fuel[st.stage] - sg.burn * h); this._mass(v); }
      else if (st.stage < d.stages.length - 1) this._separate(v);
      else if (!st.orbit) { st.capsuleT = (st.capsuleT || 0) + h; if (st.capsuleT > 4) this._toCapsule(v); }
    }
    v.addForce(vT().copy(up).multiplyScalar(T));
    v.throttleState = T > 0 ? 1 : 0;
    // held on the pad by clamps until thrust beats weight
    const g = 9.81 * VEH.gravityScale;
    if (st.held) { if (T > v.mass * g * 1.05) st.held = false; else { v.vel.set(0, 0, 0); v.angVel.set(0, 0, 0); v.force.set(0, 0, 0); v.torque.set(0, 0, 0); return; } }
    // guidance: a gentle gravity turn toward the launch heading, nudged by the pilot
    const alt = v.pos.y - st.padY;
    if (!st.capsule) {
      const pitchOver = clamp((alt - 150) / 2400, 0, 1) * 0.75 + st.nudge.z * 0.25;
      const want = vT().set(-Math.sin(st.heading), 0, -Math.cos(st.heading)).multiplyScalar(Math.sin(pitchOver)).add(vT().set(0, Math.cos(pitchOver), 0));
      want.addScaledVector(vT().set(Math.cos(st.heading), 0, -Math.sin(st.heading)), st.nudge.x * 0.2).normalize();
      const err = vT().copy(up).cross(want);
      v.angVel.lerp(err.multiplyScalar(1.2), 1 - Math.exp(-h * 2));
    } else {
      // the capsule turns heat shield down and falls; the parachute opens low
      const err = vT().copy(up).cross(VUP);
      v.angVel.lerp(err.multiplyScalar(1.5), 1 - Math.exp(-h * 1.5));
      const agl = v.pos.y - (world.surfaceY(Math.floor(v.pos.x), Math.floor(v.pos.z)) + 1);
      if (!st.chute && agl < 320 && v.vel.y < -5) { st.chute = 0.01; UI.toast('Parachute deployed', 1.6); }
      if (st.chute) { st.chute = Math.min(1, st.chute + h * 0.5); v.addForce(vT().copy(v.vel).multiplyScalar(-v.mass * 0.9 * st.chute * Math.min(1, v.vel.length() / 6))); }
    }
    // drag
    const rho = vAirDensity(v.pos.y), sp = v.vel.length();
    v.addForce(vT().copy(v.vel).multiplyScalar(-0.5 * rho * (st.capsule ? 3 : 0.8) * (st.capsule ? 8 : 4) * sp));
    if (!st.orbit && v.pos.y > VEH.orbitAlt) {
      st.orbit = true;
      UI.toast('Orbit reached', 3);
      // the integrator may take over (fly to the Moon) by returning true; otherwise the capsule comes home
      const taken = VEH.onReachOrbit ? VEH.onReachOrbit(v) : false;
      if (!taken && !v.removed) { st.capsuleT = 0; this._toCapsule(v); }
    }
    const contacts = vGear(v, h, world, d.gear, { skid: true, mu: 1 });
    v.onGround = contacts > 0;
    if (v.onGround && st.capsule) { v.vel.multiplyScalar(0.9); v.angVel.multiplyScalar(0.8); }
    v.rpm = T > 0 ? 1 : st.ignite > 0 ? 0.15 : 0; v.load = T > 0 ? 1 : 0;
  },
  _toCapsule(v) {
    const d = v.def, st = v.state;
    if (st.capsule) return;
    const nodes = [];
    for (let i = st.stage; i < d.stages.length; i++) if (v.nodes[d.stages[i].part]) nodes.push(v.nodes[d.stages[i].part]);
    if (nodes.length) VDebris.add(nodes, v, v.vel.clone().add(v.up(V3()).multiplyScalar(-2)));
    st.capsule = true; st.lit = false; st.stage = d.stages.length;
    // the capsule becomes the whole vehicle: its own centre of mass, contact points and hull probes
    const cy = d.capsuleY;
    v.comL.set(0, cy + 1.1, 0);
    v.gearPts = [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]].map(([x, z]) => ({ x, y: cy + 0.15, z, r: 0.15 }));
    v.probes = []; for (const y of [cy + 0.1, cy + 1.5, cy + 3.2]) for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, r = y > cy + 3 ? 0.4 : 1.35; v.probes.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    this._mass(v);
    UI.toast('Capsule separated: returning to the surface', 3);
  },
  visual(v, dt, world) {
    const d = v.def, st = v.state;
    v.lightList = null;
    if (v.nodes.chute) for (const k of ['g', 's']) { v.nodes.chute[k].visible = st.chute > 0; v.nodes.chute[k].scale.setScalar(Math.max(0.01, st.chute)); }
    const burning = st.lit && !st.capsule && st.stage < d.stages.length && st.fuel[st.stage] > 0;
    if (st.ignite > 0 && st.ignite < 1.5) { const n = v.toWorld(_v4.set(0, d.stages[0].nozzleY, 0)); for (let i = 0; i < 4; i++) Effects.parts.push({ type: 0, p: n.clone().add(V3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)), v: V3((Math.random() - 0.5) * 8, 1, (Math.random() - 0.5) * 8), s: 0.8, grow: 2, c: Effects.litColor([0.85, 0.85, 0.85], [0.3, 0.2, 0.1, 1]), a: 0.4, life: 3, age: 0, rot: Math.random() * 6, g: -0.1 }); }
    if (!burning) return;
    // the plume: a white-hot core, an orange envelope, shock diamonds and a billowing smoke column
    const sg = d.stages[st.stage];
    const n = v.toWorld(_v4.set(0, sg.nozzleY, 0)).clone();
    const down = v.up(_v5).clone().negate();
    const rho = vAirDensity(v.pos.y) / 1.225;
    const spread = 1 + (1 - rho) * 3;
    for (let i = 0; i < 10; i++) {
      const k = i / 10;
      Effects.parts.push({ type: 1, p: n.clone().addScaledVector(down, k * 9 * spread), v: v.vel.clone().addScaledVector(down, 30), s: (sg.plume || 1) * (0.9 + k * 2.2 * spread), grow: 1.5, c: k < 0.25 ? [80, 70, 55] : [60, 26, 7].map((x) => x * (1 - k * 0.6)), a: 1, life: 0.05, age: 0, rot: 0, g: 0 });
    }
    for (let i = 0; i < 3; i++) Effects.parts.push({ type: 1, p: n.clone().addScaledVector(down, 1.2 + i * 1.6), v: v.vel.clone(), s: (sg.plume || 1) * 0.5, grow: 0, c: [90, 85, 70], a: 1, life: 0.04, age: 0, rot: 0, g: 0 });
    const l = [0.25, 0.18, 0.12, 1];
    const smokeN = rho > 0.3 ? 4 : 1;
    for (let i = 0; i < smokeN; i++) Effects.parts.push({ type: 0, p: n.clone().addScaledVector(down, 6 + Math.random() * 6).add(V3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)), v: v.vel.clone().multiplyScalar(0.25).addScaledVector(down, 8).add(V3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3)), s: 1.4 * spread, grow: 2.6 * spread, c: Effects.litColor([0.9, 0.88, 0.85], l), a: 0.5 * Math.max(rho, 0.25), life: 9, age: 0, rot: Math.random() * 6, g: -0.05 });
    // ground blast while close to the pad
    const agl = v.pos.y - st.padY;
    if (agl < 40) for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283; Effects.parts.push({ type: 0, p: V3(v.pos.x + Math.cos(a) * 3, st.padY + 0.5, v.pos.z + Math.sin(a) * 3), v: V3(Math.cos(a) * (14 + Math.random() * 10), 1 + Math.random() * 2, Math.sin(a) * (14 + Math.random() * 10)), s: 1.5, grow: 2.5, c: Effects.litColor([0.85, 0.83, 0.8], [0.6, 0.35, 0.15, 1]), a: 0.55, life: 7, age: 0, rot: Math.random() * 6, g: -0.05 }); }
    v.lightList = [{ x: n.x + down.x * 3, y: n.y + down.y * 3, z: n.z + down.z * 3, color: [1, 0.62, 0.3], power: 26, radius: 60, type: 1, flicker: 0.9 + Math.random() * 0.15 }];
    v.shakeEngine = v.driver === 'player' ? 2.5 * Math.max(0.3, rho) : 0;
    if (VEH.seated && VEH.seated.v === v) VEH.shake(0.15 * rho, v);
  },
  hudInfo(v) {
    const st = v.state, d = v.def;
    if (st.held && st.ignite < 0) return 'Space to ignite · W S A D steer the climb';
    if (st.capsule) return st.chute ? 'parachute open' : 'capsule falling · Space opens the parachute';
    const f = st.stage < d.stages.length ? st.fuel[st.stage] / d.stages[st.stage].fuel : 0;
    return 'stage ' + (st.stage + 1) + '/' + d.stages.length + ' · fuel ' + Math.round(f * 100) + '% · Space stages · orbit at ' + VEH.orbitAlt + ' m';
  },
};

// ---------------------------------------------------------------- lunar lander: a main engine and attitude thrusters, any gravity
VPhys.lander = {
  init(v) { v.state.fuel = v.def.fuel; v.state.thr = 0; },
  controls(v, c) { const ctl = v.ctl; ctl.fw = c.fw; ctl.st = c.st; ctl.up = c.up; ctl.down = c.down; ctl.boost = c.boost; },
  step(v, h, world) {
    const d = v.def, st = v.state, c = v.ctl;
    const up = vT().copy(v.up(_v1));
    const live = !!v.driver && !v.dead && st.fuel > 0;
    const g = 9.81 * VEH.gravityScale;
    _e.setFromQuaternion(v.quat, 'YXZ');
    const yaw = _e.y, pitch = _e.x, roll = _e.z;
    if (live) {
      const tilt = 0.32;
      const wantYaw = c.aimYaw !== undefined ? c.aimYaw : yaw;
      const target = vT().set((-(c.fw || 0) * tilt - pitch) * 2.4, clamp(wrapA(wantYaw - yaw) * 1.5, -1, 1), (-(c.st || 0) * tilt - roll) * 2.4);
      const qy = _q.setFromAxisAngle(VUP, yaw);
      const wT = vT().copy(VUP).multiplyScalar(target.y).add(vT().set(1, 0, 0).applyQuaternion(qy).multiplyScalar(target.x)).add(vT().copy(v.fwd(_v4)).multiplyScalar(-target.z));
      if (!v.onGround || c.up) v.angVel.lerp(wT, 1 - Math.exp(-h * 3));
    }
    // vertical speed hold: Space climbs, C sinks, nothing hovers
    const vc = (c.up || 0) - (c.down || 0);
    const wantVy = vc * 4 - (v.onGround && !c.up ? 3 : 0);
    let T = live ? (v.mass * g / Math.max(0.6, up.y) + (wantVy - v.vel.y) * v.mass * 1.4) : 0;
    if (v.onGround && !c.up) T = 0;
    T = clamp(T, 0, d.thrust);
    st.thr = T / d.thrust;
    st.fuel = Math.max(0, st.fuel - st.thr * h * d.burn);
    v.addForce(vT().copy(up).multiplyScalar(T));
    const rho = vAirDensity(v.pos.y);
    v.addForce(vT().copy(v.vel).multiplyScalar(-rho * 3 * v.vel.length()));
    v.throttleState = st.thr;
    const contacts = vGear(v, h, world, d.gear, { skid: true, mu: 0.9 });
    v.onGround = contacts > 0;
    v.rpm = live ? 0.2 + st.thr * 0.8 : 0; v.load = st.thr;
  },
  visual(v, dt, world) {
    const d = v.def, st = v.state;
    v.lightList = null;
    if (st.thr < 0.02) return;
    const n = v.toWorld(_v4.fromArray(d.nozzle)).clone(), down = v.up(_v5).clone().negate();
    for (let i = 0; i < 5; i++) Effects.parts.push({ type: 1, p: n.clone().addScaledVector(down, i * 0.5 * st.thr), v: v.vel.clone(), s: 0.35 + i * 0.12, grow: 0.5, c: [30, 24, 40].map((x) => x * st.thr * (1 - i * 0.15)), a: 1, life: 0.05, age: 0, rot: 0, g: 0 });
    const agl = vGroundHeight(world, n, 12);
    if (agl < 12) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283; const gp = n.clone().addScaledVector(down, agl); const id = world.getId(Math.floor(gp.x), Math.floor(gp.y - 0.5), Math.floor(gp.z)); const col = id ? (Materials.avgLinear[BLOCKS[id].layers[0]] || [0.4, 0.4, 0.4]).map((x) => x * 1.4) : [0.5, 0.5, 0.5]; Effects.parts.push({ type: 0, p: gp.add(V3(0, 0.2, 0)), v: V3(Math.cos(a) * 9, 0.4, Math.sin(a) * 9), s: 0.3, grow: 1, c: Effects.litColor(col, [0, 0, 0, 1]), a: 0.4 * st.thr * (1 - agl / 12), life: 1.5, age: 0, rot: 0, g: VEH.gravityScale < 0.5 ? 1.5 : -0.1 }); }
    v.lightList = [{ x: n.x + down.x, y: n.y + down.y, z: n.z + down.z, color: [0.8, 0.75, 1], power: 4 * st.thr, radius: 18, type: 1, held: true, flicker: 0.95 + Math.random() * 0.1 }];
    v.shakeEngine = v.driver === 'player' ? st.thr * 0.6 : 0;
  },
  hudInfo(v) { return 'fuel ' + Math.round(v.state.fuel / v.def.fuel * 100) + '% · Shift up · C down · W S A D tilt · gravity ' + (VEH.gravityScale * 9.81).toFixed(2) + ' m/s²'; },
};
