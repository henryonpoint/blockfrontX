// ================================================================ vehicles: raycast-suspension wheels, tracks, buoyancy and wakes
// grip of the surface under a wheel (sand and snow are loose, ice is slick)
function vGrip(id, ski) {
  if (!id) return 1;
  const k = BLOCKS[id].key || '';
  if (/ice/.test(k)) return ski ? 0.6 : 0.18;
  if (/snow/.test(k)) return ski ? 1.0 : 0.5;
  if (/sand/.test(k)) return ski ? 0.5 : 0.72;
  if (/mud|clay/.test(k)) return 0.62;
  if (/grass|dirt|forest|moss/.test(k)) return ski ? 0.35 : 0.88;
  return ski ? 0.3 : 1.0;
}
const SOFT_GROUND = /sand|snow|dirt|mud|grass|forest|gravel|clay|moss|scree/;

// scratch vectors for the ground model (no allocation in the sub-step loop)
const _gw = { up: V3(), fwd: V3(), right: V3(), down: V3(), mount: V3(), front: V3(), P: V3(), wf: V3(), ws: V3(), vp: V3(), f: V3(), app: V3(), t: V3() };
VPhys.wheeled = {
  init(v) {
    const d = v.def;
    // Blockfront pace: half again faster, quicker to accelerate, tanks pivot briskly (applied once per type)
    if (!d._fast) { d._fast = true; d.vmax *= 1.5; d.power *= 1.65; if (d.turnRate) d.turnRate *= 2.4; } // BX: tighter turning (Henry)
    v.state.wheels = d.wheels.map((w) => ({ comp: d.susp * 0.4, prev: d.susp * 0.4, contact: false, spin: 0, steer: 0, pt: V3(), lastMark: null, id: 0, slip: 0 }));
    const n = d.wheels.length;
    d.kSpring = d.kSpring || (d.mass * 9.81 / (n * 0.4 * d.susp));
    // bouncy buggies (Blockfront style) ride on lightly damped springs, so bumps throw them up and they rebound
    d.cDamp = d.cDamp || (2 * (d.phys === 'tracked' ? 0.75 : d.bouncy ? 0.24 : 0.5) * Math.sqrt(d.kSpring * d.mass / n));
    // each wheel's spring is sized for the weight it actually carries, so the hull sits level
    const loads = vLoads(d.wheels, v.comL.z);
    v.state.k = loads.map((f) => d.kSpring * f * n); v.state.c = loads.map((f) => d.cDamp * Math.sqrt(f * n));
    d.nDrive = d.wheels.filter((w) => w.drive).length || 1;
    let zs = 0, zn = 0; for (const w of d.wheels) if (w.steer) { zs += w.z; zn++; }
    const zr = d.wheels.filter((w) => !w.steer).reduce((a, w) => a + w.z, 0) / Math.max(1, d.wheels.filter((w) => !w.steer).length);
    d.wheelBase = d.wheelBase || Math.max(0.8, Math.abs(zr - (zn ? zs / zn : zr)) || 2);
    d.trackW = d.trackW || Math.max(0.8, Math.max(...d.wheels.map((w) => w.x)) - Math.min(...d.wheels.map((w) => w.x)));
  },
  controls(v, c) {
    v.ctl.throttle = c.fw; v.ctl.steer = c.st; v.ctl.brake = c.up; v.ctl.boost = c.boost;
  },
  step(v, h, world) {
    const d = v.def, st = v.state, c = v.ctl, T = _gw;
    const up = v.up(T.up), fwd = v.fwd(T.fwd), right = v.right(T.right), down = T.down.copy(up).negate();
    const speedF = v.vel.dot(fwd);
    const tracked = d.phys === 'tracked';
    const healthK = v.dead ? 0 : clamp(v.health / v.maxHealth / 0.3, 0.35, 1);
    // throttle, braking and reversing like a simple automatic gearbox
    let drive = 0, brake = c.brake ? 1 : 0;
    if (c.throttle > 0) { if (speedF < -1.2 && !tracked) brake = Math.max(brake, c.throttle); else drive = c.throttle; }
    else if (c.throttle < 0) { if (speedF > 1.2 && !tracked) brake = Math.max(brake, -c.throttle); else drive = c.throttle * (d.reverse || 0.5); }
    if (v.dead) { drive = 0; brake = 1; }
    const vmax = d.vmax * (c.boost ? 1.12 : 1);
    const fade = Math.max(0, 1 - Math.pow(Math.abs(speedF) / vmax, 2));
    const engineF = d.power * drive * fade * healthK;
    v.throttleState = lerp(v.throttleState, Math.abs(drive), 1 - Math.exp(-h * 6));
    // steering: less lock at speed
    let lock = d.steer * 1.45 / (1 + Math.abs(speedF) * (d.steerFade !== undefined ? d.steerFade * 0.7 : 0.015)); // BX: more lock, kept longer at speed
    // keep the turn under the lateral pull that would tip a tall vehicle (track over twice the centre height)
    if (!tracked && d.wheelBase && Math.abs(speedF) > 3) { const tipA = (d.trackW || 1.6) / (2 * Math.max(0.4, v.comL.y)) * 9.81 * 1.25; lock = Math.min(lock, Math.atan(tipA * d.wheelBase / (speedF * speedF))); }
    const nW = d.wheels.length, extra = d.stepLook !== undefined ? d.stepLook : Math.min(1.25, vStepH(d) * 0.6);
    const gripK = d.grip || 1.25;
    let rise = 0, dirS = Math.abs(speedF) > 0.3 ? Math.sign(speedF) : (drive ? Math.sign(drive) : 0), contacts = 0, gy = -1e9, sL = 0, nL = 0, sR = 0, nR = 0, steerSum = 0, steerN = 0;
    for (let i = 0; i < nW; i++) {
      const w = d.wheels[i], s = st.wheels[i];
      s.steer += (((w.steer || 0) * c.steer * lock) - s.steer) * (1 - Math.exp(-h * 14));
      if (w.steer) { steerSum += s.steer * Math.sign(w.steer); steerN++; }
      // the ray starts above the axle so a wheel can find the top of a block it is climbing
      const len = d.susp + w.r + extra;
      const mount = v.toWorld(T.mount.set(w.x, w.y + d.susp * 0.6, w.z), T.mount).addScaledVector(up, extra);
      const a = -s.steer;
      const wf = T.wf.copy(fwd).multiplyScalar(Math.cos(a)).addScaledVector(right, -Math.sin(a));
      const ws = T.ws.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a));
      let hit = vRayG(world, mount, down, len, v), t = hit ? hit.t : 1e9;
      // look a little ahead along the direction of travel: a step there lifts the wheel before its axle arrives
      if (dirS) {
        T.front.copy(mount).addScaledVector(wf, dirS * w.r * 0.75);
        const hf = vRayG(world, T.front, down, len, v);
        if (hf && hf.t + w.r * 0.34 < t) { t = hf.t + w.r * 0.34; hit = hf; }
      }
      s.prev = s.comp;
      if (!hit || t > len) { s.comp = 0; s.contact = false; s.id = 0; continue; }
      s.contact = true; contacts++;
      s.comp = len - t;
      s.id = hit.deck ? 0 : world.getId(hit.x, hit.y, hit.z);
      // spring and damper, then a stiff bump stop once the travel is used up
      const kS = st.k[i];
      let N = kS * Math.min(s.comp, d.susp) + st.c[i] * clamp((s.comp - s.prev) / h, -6, 6);
      if (s.comp > d.susp) {
        N += Math.min(kS * 9 * (s.comp - d.susp), v.mass / nW * 9.81 * VEH.gravityScale);
        // a leading wheel pressed up by a block: the hull climbs (see below) rather than pitching over the edge
        if (dirS && (w.z - v.comL.z) * -dirS > 0 && s.comp - d.susp > rise) rise = s.comp - d.susp;
      }
      N = Math.max(0, N);
      const P = T.P.copy(mount).addScaledVector(down, t);
      s.pt.copy(P); if (P.y > gy) gy = P.y;
      const vp = v.pointVel(P, T.vp);
      const vlat = vp.dot(ws), vlong = vp.dot(wf);
      const grip = vGrip(s.id, w.ski) * gripK;
      const muN = grip * N * (tracked ? 1.1 : 1.05);
      const share = v.mass / nW;
      let Fs = clamp(-vlat * share / h * 0.35, -muN, muN);
      let Fl = 0;
      if (tracked) {
        const sideThr = clamp(drive + c.steer * (w.side < 0 ? 1 : -1) * (Math.abs(drive) < 0.1 ? 0.9 : 0.55), -1, 1);
        Fl = d.power * sideThr * fade * healthK / nW;
        if (w.side < 0) { sL += vlong; nL++; } else { sR += vlong; nR++; }
        Fs *= Math.abs(c.steer) > 0.1 ? 0.3 : 1;
      } else if (w.drive) Fl = engineF / d.nDrive;
      if (brake) Fl += clamp(-vlong * share / h * 0.3, -muN * 0.9 * brake, muN * 0.9 * brake);
      Fl -= vlong * share * 0.02;   // rolling resistance
      // friction circle
      const tot = Math.hypot(Fl, Fs);
      if (tot > muN && tot > 0) { const k = muN / tot; Fl *= k; Fs *= k; s.slip = Math.min(1, s.slip + h * 6); } else s.slip = Math.max(0, s.slip - h * 3);
      const app = T.app.copy(P).addScaledVector(up, w.r * (d.rollCentre || 0.7));
      v.addForceAt(T.f.copy(up).multiplyScalar(N), P);
      // an off-centre driven wheel (a sidecar outfit) pushes through the centre line so it runs straight
      if (d.centreDrive) { v.addForceAt(T.f.copy(wf).multiplyScalar(Fl), T.vp.copy(app).addScaledVector(right, v.comL.x - w.x)); v.addForceAt(T.f.copy(ws).multiplyScalar(Fs), app); }
      else v.addForceAt(T.f.copy(wf).multiplyScalar(Fl).addScaledVector(ws, Fs), app);
      s.spin -= (vlong / w.r) * h;
    }
    v.onGround = contacts > 0;
    if (contacts) { st.groundY = gy; st.groundAge = 0; } else st.groundAge = (st.groundAge || 0) + h;
    if (rise > 0.03 && up.y > 0.75 && !v.dead) {
      v.pos.y += Math.min(rise, clamp(Math.abs(speedF) * 1.1, d.climbRate || 2.2, 4.5) * h);
      if (d.bouncy && Math.abs(speedF) > 4) { const kick = clamp(Math.abs(speedF) * 0.42 * d.bouncy, 2, 8); if (v.vel.y < kick) v.vel.y = kick; }
      else if (v.vel.y < 0) v.vel.y *= 0.5;
    }
    const yawRate = v.angVel.dot(up);
    if (tracked) {
      st.trackL = (st.trackL || 0) + (nL ? sL / nL : 0) * h;
      st.trackR = (st.trackR || 0) + (nR ? sR / nR : 0) * h;
      // skid steering yaw: drive toward the commanded turn rate
      if (contacts > 2) {
        const want = -c.steer * (d.turnRate || 0.7) * (speedF < -0.5 ? -1 : 1) * healthK;
        v.addTorque(T.t.copy(up).multiplyScalar((want - yawRate) * v.mass * (d.turnTorque || 5) * 2.2));
      }
    } else if (d.bouncy && contacts === 0 && !v.dead) {
      // airborne buggy: level the wings and hold the nose along the flight path, so it lands on its wheels
      const fh = T.f.set(fwd.x, 0, fwd.z); const fl = fh.length() || 1; fh.multiplyScalar(1 / fl);
      const p = clamp(v.vel.y * 0.04, -0.45, 0.35);
      const want = T.app.set(-fh.x * Math.sin(p), Math.cos(p), -fh.z * Math.sin(p));
      const ax = T.t.crossVectors(up, want);
      v.addTorque(ax.multiplyScalar(7 / v.invI.x));
      v.addTorque(T.vp.copy(v.angVel).multiplyScalar(-2.2 / v.invI.x));
      v.addTorque(T.t.copy(up).multiplyScalar((-c.steer * 1.2 - yawRate) * 1.5 / v.invI.y));   // a little air steering
    } else if (contacts >= Math.min(3, nW) && Math.abs(speedF) > 0.5) {
      // arcade yaw assist toward the turn the front wheels ask for (bicycle model), limited by grip
      const want = -speedF * Math.tan(steerN ? steerSum / steerN : 0) / d.wheelBase;
      const k = (d.yawAssist !== undefined ? d.yawAssist : 3.2) * Math.min(1, Math.abs(speedF) / 3);
      v.addTorque(T.t.copy(up).multiplyScalar(clamp(want - yawRate, -2, 2) * k * v.mass / v.invI.y / v.mass));
    }
    // air drag
    const sp = v.vel.length();
    v.addForce(T.f.copy(v.vel).multiplyScalar(-0.5 * 1.2 * (d.drag || 1.2) * sp));
    // keep upright-ish (anti-roll bars, a low centre of mass), with damping so it settles instead of rocking
    if (d.antiRoll) {
      v.addTorque(T.t.crossVectors(up, VUP).multiplyScalar(d.antiRoll * v.mass));
      if (contacts) { const rr = v.angVel.dot(fwd), pr = v.angVel.dot(right); v.addTorque(T.t.copy(fwd).multiplyScalar(-rr * d.antiRoll * v.mass * 0.35)); v.addTorque(T.t.copy(right).multiplyScalar(-pr * d.antiRoll * v.mass * 0.2)); }
    }
    // rpm for the sound: a four- or five-speed box
    const gears = d.gears || 4, sr = Math.abs(speedF) / d.vmax;
    const gi = Math.min(gears - 1, Math.floor(sr * gears * 0.999));
    const target = v.dead ? 0 : (contacts ? 0.22 + 0.78 * clamp(sr * gears - gi, 0, 1) * (0.6 + gi * 0.1) : 0.4 + Math.abs(drive) * 0.6) + Math.abs(drive) * 0.12;
    v.rpm += ((v.driver || v.rpm > 0.05 ? Math.max(target, v.driver ? 0.18 : 0) : 0) - v.rpm) * (1 - Math.exp(-h * 5));
    v.load = lerp(v.load, Math.abs(drive), 1 - Math.exp(-h * 8));
  },
  visual(v, dt, world) {
    const d = v.def, st = v.state;
    for (let i = 0; i < d.wheels.length; i++) {
      const w = d.wheels[i], s = st.wheels[i], node = v.wheelNodes[i];
      const y = w.y + d.susp * 0.6 - (d.susp + w.r - s.comp) + w.r;
      if (node) {
        for (const k of ['g', 's']) { node[k].position.y = s.contact ? y : w.y - d.susp * 0.4; node[k].rotation.y = s.steer; }
        node.spin[0].rotation.x = node.spin[1].rotation.x = s.spin;
      }
      // marks and dust
      if (s.contact && v.speed > 1.2 && !v.lodFar) {
        const key = BLOCKS[s.id] ? BLOCKS[s.id].key || '' : '';
        const soft = SOFT_GROUND.test(key);
        if ((soft || s.slip > 0.4) && !d.noMarks) {
          if (!s.lastMark || s.lastMark.distanceToSquared(s.pt) > 0.36) { if (s.lastMark && s.lastMark.distanceToSquared(s.pt) < 9) VMarks.add(s.lastMark, s.pt, (w.w || 0.2) * (d.phys === 'tracked' ? 1.1 : 0.45), soft ? 0.55 : 0.4); s.lastMark = s.pt.clone(); }
        } else s.lastMark = null;
        if (soft && Math.random() < dt * v.speed * (d.dusty || 0.5) && !/grass|forest|moss/.test(key) || (s.slip > 0.5 && Math.random() < dt * 8)) {
          const col = Materials.avgLinear[BLOCKS[s.id].layers[0]] || [0.4, 0.35, 0.3];
          Effects.dust(world, s.pt.clone().add(V3(0, 0.2, 0)), col.map((x) => x * 1.4 + 0.02), 2, 0.6);
        }
      } else s.lastMark = null;
    }
    if (d.phys === 'tracked') { v.look.trackL = st.trackL || 0; v.look.trackR = st.trackR || 0; }
    if (v.roadNodes.length) for (const n of v.roadNodes) { const s = n.w.side < 0 ? (st.trackL || v.look.trackL || 0) : (st.trackR || v.look.trackR || 0); n.m.rotation.x = n.sm.rotation.x = -s / n.w.r * (n.w.x < 0 ? -1 : 1); }
    else if (d.halfTrack) { const sp = v.vel.dot(v.fwd(_v2)) * dt; v.look.trackL += sp; v.look.trackR += sp; }
    v.look.dirt = Math.min(0.9, v.look.dirt + (v.speed > 3 ? dt * 0.002 : 0));
    // exhaust puffs at idle and under load
    if (d.exhaust && !v.dead && !v.lodFar && v.rpm > 0.1 && Math.random() < dt * (3 + v.load * 14)) {
      const ep = v.toWorld(_v1.fromArray(d.exhaust)), l = world.getLight(Math.floor(ep.x), ep.y, Math.floor(ep.z));
      Effects.parts.push({ type: 0, p: ep.clone(), v: v.vel.clone().multiplyScalar(0.3).add(V3(0, 0.6, 0)), s: 0.12, grow: 0.5, c: Effects.litColor([0.18, 0.18, 0.18], l), a: 0.25 + v.load * 0.2, life: 1.2, age: 0, rot: Math.random() * 6, g: -0.1 });
    }
    v.shakeEngine = v.driver === 'player' ? (d.phys === 'tracked' ? 0.6 + v.speed * 0.05 : v.speed * 0.02 * (st.wheels.some((s) => s.slip > 0.3) ? 2 : 1)) : 0;
  },
  hudInfo(v) {
    const d = v.def;
    if (d.phys === 'tracked') return 'turret follows aim · LMB gun · RMB coax';
    return v.ctl.brake ? 'handbrake' : '';
  },
};
VPhys.tracked = VPhys.wheeled;

// ---------------------------------------------------------------- boats and the submarine
VPhys.boat = {
  init(v) {
    const d = v.def, hl = d.hull;
    if (!d._fast) { d._fast = true; d.vmax *= 1.5; d.power *= 1.7; d.turn *= 2.5; } // BX: boats turn tighter
    const pts = [];
    const nl = hl.sub ? 7 : 5, nb = 3;
    for (let i = 0; i < nl; i++) for (let j = 0; j < nb; j++) {
      const z = lerp(-hl.len * 0.42, hl.len * 0.42, i / (nl - 1));
      const taper = hl.box ? 1 : 1 - Math.pow(Math.max(0, -z / (hl.len * 0.5)), 2) * 0.6;
      const x = lerp(-hl.beam * 0.36, hl.beam * 0.36, j / (nb - 1)) * taper;
      pts.push([x, hl.sub ? 0.3 : 0.05, z]);
    }
    v.state.pts = pts; v.state.depthTarget = 0; v.state.surf = new Array(pts.length).fill(null); v.state.surfT = 0;
    v.state.area = (hl.len * hl.beam * (hl.box ? 0.95 : 0.7)) / pts.length;
    v.state.hdepth = hl.sub ? 2.6 : Math.max(0.6, hl.draft * 2.6);
    v.state.rho = d.mass / (hl.len * hl.beam * (hl.box ? 0.95 : 0.7) * hl.draft);
    v.state.ramp = 0; v.state.rampT = 0;
  },
  controls(v, c) {
    v.ctl.throttle = c.fw; v.ctl.steer = c.st; v.ctl.boost = c.boost;
    if (v.def.hull.sub) { const st = v.state; st.depthTarget = clamp(st.depthTarget + (c.down - c.up) * 4 * (1 / 60), 0, 32); }
  },
  onKey(v, code) {
    if (code === 'KeyR' && v.nodes.ramp) { v.state.ramp = v.state.ramp ? 0 : 1; UI.toast(v.state.ramp ? 'Ramp down' : 'Ramp up', 1.4); return true; }
    if (code === 'KeyF' && v.def.hull.sub) { v.state.depthTarget = 0; UI.toast('Blow ballast: surfacing', 1.6); return true; }
    return false;
  },
  step(v, h, world) {
    const d = v.def, hl = d.hull, st = v.state, c = v.ctl;
    const up = vT().copy(v.up(_v1)), fwd = vT().copy(v.fwd(_v2)), right = vT().copy(v.right(_v3));
    const t = U.uTime.value;
    // refresh water heights a few times per frame (they change slowly)
    st.surfT -= h;
    const refresh = st.surfT <= 0; if (refresh) st.surfT = 1 / 40;
    let sub = 0, sternWet = 0, wetN = 0;
    const g = 9.81 * VEH.gravityScale;
    _q.copy(v.quat).invert();
    for (let i = 0; i < st.pts.length; i++) {
      const lp = st.pts[i];
      const P = v.toWorld(_v4.set(lp[0], lp[1], lp[2])).clone();
      if (refresh || st.surf[i] === null) st.surf[i] = waterSurface(world, P.x, P.z, P.y + 1, t);
      const s = st.surf[i];
      if (s === null) continue;
      let depth = s - P.y;
      if (depth <= 0) continue;
      const frac = Math.min(1, depth / st.hdepth);
      sub += frac; wetN++;
      if (lp[2] > hl.len * 0.3) sternWet += frac;
      let buoy = st.rho * g * st.area * Math.min(depth, st.hdepth);
      if (hl.sub) buoy *= st.ballast === undefined ? 1 : st.ballast;
      v.addForceAt(_v5.set(0, buoy, 0), P);
      // water drag at the point, much stronger sideways (keel) than along the hull
      const vp = vT().copy(v.pointVel(P, _v5));
      const lv = vT().copy(vp).applyQuaternion(_q);
      const m = v.mass / st.pts.length;
      const cs = d.keel || 2.2, cv = 2.6, cl = d.hullDrag || 0.18;
      const f = vT().set(-lv.x * cs * (1 + Math.abs(lv.x) * 0.3), -lv.y * cv, -lv.z * cl * (1 + Math.abs(lv.z) * 0.04)).multiplyScalar(m * frac).applyQuaternion(v.quat);
      // BX: the keel's grip acts at the height of the centre of mass, so hard turns do not heel the boat over
      if (!hl.sub) { const cy = v.toWorld(_v5.set(lp[0], v.comL.y, lp[2])); P.copy(cy); }
      v.addForceAt(f, P);
    }
    v.submerged = st.pts.length ? sub / st.pts.length : 0;
    st.inWater = wetN > 0;
    const speedF = v.vel.dot(fwd);
    const healthK = v.dead ? 0 : clamp(v.health / v.maxHealth / 0.3, 0.3, 1);
    // propeller thrust only works when the stern is in the water
    const thr = v.dead ? 0 : c.throttle >= 0 ? c.throttle * (c.boost ? 1.15 : 1) : c.throttle * 0.4;
    v.throttleState = lerp(v.throttleState, Math.abs(thr), 1 - Math.exp(-h * 3));
    if (sternWet > 0.05 || hl.sub && v.submerged > 0.2) {
      const fh = vT().copy(fwd); if (!hl.sub) { fh.y = 0; fh.normalize(); }
      const prop = v.toWorld(_v4.set(0, v.comL.y, hl.len * 0.45)).clone();
      v.addForceAt(fh.multiplyScalar(d.power * v.throttleState * Math.sign(thr || 1) * healthK), prop);
      // rudder: turns harder at speed, still bites a little at rest from prop wash
      const bite = (0.25 + Math.min(Math.abs(speedF), 14) * 0.12) * (speedF < -0.5 ? -1 : 1);
      v.addTorque(vT().copy(up).multiplyScalar(-c.steer * d.turn * bite / v.invI.y));

      // hull resistance grows with the square of speed and sets the top speed
      const vh = vT().copy(v.vel); vh.y = 0; v.addForce(vh.multiplyScalar(-vh.length() * (d.power / (d.vmax * d.vmax)) * Math.min(1, v.submerged * 3)));
      // planing lift raises the hull at speed
      // planing lift raises the hull at speed (through the centre of mass: trim is set below)
      let trim = 0.015;
      if (d.plane) { const k = clamp((speedF - 4) / 14, 0, 1); v.addForce(_v4.set(0, v.mass * g * d.plane * k * Math.min(1, v.submerged * 4), 0)); trim += 0.06 * k; }
      // hull form keeps the bow at its running trim and the deck level (a stabiliser, so nothing stands on its stern)
      if (!hl.sub && v.submerged > 0.05) {
        _e.setFromQuaternion(v.quat, 'YXZ');
        const kk = Math.min(1, v.submerged * 3);
        const pr = v.angVel.dot(right);
        v.addTorque(_v4.copy(right).multiplyScalar((((trim + c.throttle * 0.02) - _e.x) * 12 - pr * 4) * kk / v.invI.x));
        const rr = v.angVel.dot(fwd);
        v.addTorque(_v4.copy(fwd).multiplyScalar(((-_e.z - c.steer * (d.bank || 0) * Math.min(1, Math.abs(speedF) / 10) * 0.6) * -8 - rr * 3) * kk / v.invI.z));
      }
    }
    if (hl.sub) {
      // depth keeping: trim the ballast toward the commanded depth and keep the boat level
      const topY = v.toWorld(_v4.set(0, hl.deckY, 0)).y;
      const surf = st.surf[Math.floor(st.surf.length / 2)];
      v.depth = surf !== null ? Math.max(0, surf - topY) : 0;
      const err = (st.depthTarget > 0.3 ? st.depthTarget : -1.2) - v.depth;
      st.ballast = clamp(0.8 - err * 0.06 - v.vel.y * 0.15, 0.5, 1.6);
      if (v.submerged > 0.5) { const tilt = vT().copy(up).cross(VUP); v.addTorque(tilt.multiplyScalar(v.mass * 6)); v.addTorque(vT().copy(v.angVel).multiplyScalar(-v.mass * 2)); }
    } else if (v.submerged > 0.05) {
      // a little roll and pitch damping from the hull form
      v.addTorque(vT().copy(v.angVel).multiplyScalar(-v.mass * 0.6));
      // BX: the hull rights itself (a wide flat hull is stable): pull the deck level whether or not the prop bites,
      // and steady the yaw so turns do not spin the boat
      // (scaled by the hull's inertia, so a light plank boat and a heavy launch settle alike, without rocking)
      const kk = Math.min(1, v.submerged * 4), tilt = vT().copy(up).cross(VUP), wr = vT().copy(v.angVel); wr.y = 0;
      v.addTorque(tilt.multiplyScalar(10 * kk / v.invI.x).addScaledVector(wr, -5 * kk / v.invI.x));
      v.addTorque(vT().copy(VUP).multiplyScalar(-v.angVel.y * v.mass * 0.4));
    }
    // BX: a boat that still ends up on its side or upside down in the water rolls back upright after a moment
    const wsC = !hl.sub && !st.inWater && up.y < 0.35 ? waterSurface(world, v.pos.x, v.pos.z, v.pos.y + 4, t) : null;
    if (!hl.sub && (st.inWater || (wsC !== null && wsC > v.pos.y - 1.5))) {
      if (!st.inWater && wsC !== null && v.pos.y < wsC - 0.3) v.vel.y = Math.max(v.vel.y, 0.8); // an upturned hull floats back up
      st.flipT = up.y < 0.35 ? (st.flipT || 0) + h : 0;
      if (st.flipT > 1.2) {
        const yaw = Math.atan2(-fwd.x, -fwd.z), target = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, 'YXZ'));
        v.quat.slerp(target, Math.min(1, h * 2.5)); v.angVel.multiplyScalar(0.8);
        if (up.y > 0.9) st.flipT = 0;
      }
    }
    v.onGround = false;
    v.vel.addScaledVector(v.vel, -h * 0.02);
    if (!st.inWater) v.addForce(vT().copy(v.vel).multiplyScalar(-0.5 * 1.2 * 1.2 * v.vel.length()));
    v.rpm += ((v.driver ? 0.18 + v.throttleState * 0.85 : v.rpm > 0.05 ? 0 : 0) - v.rpm) * (1 - Math.exp(-h * 3));
    v.load = lerp(v.load, v.throttleState, 1 - Math.exp(-h * 5));
  },
  visual(v, dt, world) {
    const d = v.def, hl = d.hull, st = v.state;
    if (v.nodes.ramp) { st.rampT += (st.ramp - st.rampT) * (1 - Math.exp(-dt * 1.6)); for (const k of ['g', 's', 'gl']) v.nodes.ramp[k].rotation.x = -st.rampT * 1.35; }
    if (v.nodes.sail) { st.sailA = (st.sailA || 0) + ((v.ctl.steer || 0) * -0.5 - (st.sailA || 0)) * (1 - Math.exp(-dt * 1.5)); for (const k of ['g', 's']) v.nodes.sail[k].rotation.y = st.sailA; }
    if (v.nodes.prop) { st.propA = (st.propA || 0) + v.throttleState * dt * 30 * Math.sign(v.ctl.throttle || 1); for (const k of ['g', 's']) v.nodes.prop[k].rotation.z = st.propA; }
    if (!st.inWater) return;
    const sp = v.speed;
    const fwd = v.fwd(_v2).clone();
    // wake: churned foam at the stern, curling spray at the bow, a widening white V
    if (sp > 1.5 && v.submerged > 0.02 && !(hl.sub && v.depth > 1.5)) {
      const l = v.look.light;
      const foam = Effects.litColor([0.85, 0.88, 0.9], [l.x, l.y, l.z, l.w]);
      const k = Math.min(1, sp / 16), S = Math.max(1, hl.beam / 5);   // big ships throw bigger wakes and bow waves
      const stern = v.toWorld(_v4.set(0, 0, hl.len * 0.48)).clone();
      const wl = waterSurface(world, stern.x, stern.z, stern.y + 1, U.uTime.value);
      if (wl !== null) {
        for (let i = 0; i < 1 + k * 4; i++) Effects.parts.push({ type: 0, p: V3(stern.x + (Math.random() - 0.5) * hl.beam * 0.5, wl + 0.05, stern.z + (Math.random() - 0.5) * hl.beam * 0.5), v: fwd.clone().multiplyScalar(-sp * 0.15).add(V3((Math.random() - 0.5) * 0.8, 0.3 + k, (Math.random() - 0.5) * 0.8)), s: (0.25 + k * 0.5) * S, grow: 0.9 + k, c: foam, a: 0.55, life: 1.6 + k * 2.4, age: 0, rot: Math.random() * 6, g: 1.4 });
        for (const side of [-1, 1]) {
          const bow = v.toWorld(_v4.set(side * hl.beam * 0.3, 0.2, -hl.len * 0.38)).clone();
          if (Math.random() < 0.4 + k) Effects.parts.push({ type: 0, p: V3(bow.x, wl + 0.1, bow.z), v: v.right(V3()).multiplyScalar(side * (1 + sp * 0.2)).add(V3(0, 0.6 + k * 2.4, 0)), s: (0.12 + k * 0.25) * S, grow: 0.6, c: foam, a: 0.65, life: 0.6 + k * 0.6, age: 0, rot: Math.random() * 6, g: 7 });
          // the spreading V trail
          if (Math.random() < 0.6) { const tail = v.toWorld(_v4.set(side * hl.beam * 0.5, 0.2, hl.len * 0.3)).clone(); Effects.parts.push({ type: 0, p: V3(tail.x, wl + 0.03, tail.z), v: v.right(V3()).multiplyScalar(side * sp * 0.12), s: (0.35 + k * 0.4) * S, grow: 0.5, c: foam, a: 0.35, life: 4 + k * 3, age: 0, rot: Math.random() * 6, g: 0 }); }
        }
      }
    }
    v.look.dirt = 0.25;
    v.shakeEngine = v.driver === 'player' ? Math.min(1, v.speed * 0.04) * (d.plane ? 1.5 : 0.6) : 0;
  },
  hudInfo(v) {
    const hl = v.def.hull;
    if (hl.sub) return 'depth ' + Math.round(v.depth || 0) + ' m · target ' + Math.round(v.state.depthTarget) + ' · Shift up · C dive · F surface';
    if (v.nodes.ramp) return 'R ramp ' + (v.state.ramp ? 'down' : 'up');
    return '';
  },
};
