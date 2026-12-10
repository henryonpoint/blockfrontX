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

VPhys.wheeled = {
  init(v) {
    const d = v.def;
    v.state.wheels = d.wheels.map((w) => ({ comp: d.susp * 0.4, prev: d.susp * 0.4, contact: false, spin: 0, steer: 0, pt: V3(), lastMark: null, id: 0, slip: 0 }));
    const n = d.wheels.length;
    d.kSpring = d.kSpring || (d.mass * 9.81 / (n * 0.4 * d.susp));
    d.cDamp = d.cDamp || (2 * 0.45 * Math.sqrt(d.kSpring * d.mass / n));
  },
  controls(v, c) {
    v.ctl.throttle = c.fw; v.ctl.steer = c.st; v.ctl.brake = c.up; v.ctl.boost = c.boost;
  },
  step(v, h, world) {
    const d = v.def, st = v.state, c = v.ctl;
    const gs = VEH.gravityScale;
    const up = v.up(_v1).clone(), fwd = v.fwd(_v2).clone(), right = v.right(_v3).clone();
    const speedF = v.vel.dot(fwd);
    const tracked = d.phys === 'tracked';
    const healthK = v.dead ? 0 : clamp(v.health / v.maxHealth / 0.3, 0.35, 1);
    // throttle, braking and reversing like a simple automatic gearbox
    let drive = 0, brake = c.brake ? 1 : 0;
    if (c.throttle > 0) drive = c.throttle; else if (c.throttle < 0) { if (speedF > 1.2 && !tracked) brake = Math.max(brake, -c.throttle); else drive = c.throttle * 0.45; }
    if (v.dead) { drive = 0; brake = 1; }
    const vmax = d.vmax * (c.boost ? 1.12 : 1);
    const fade = Math.max(0, 1 - Math.pow(Math.abs(speedF) / vmax, 2));
    const engineF = d.power * drive * fade * healthK;
    v.throttleState = lerp(v.throttleState, Math.abs(drive), 1 - Math.exp(-h * 6));
    // steering: less lock at speed
    const lock = d.steer * (1 / (1 + Math.abs(speedF) * (d.steerFade || 0.06)));
    const nW = d.wheels.length;
    const nDrive = d.wheels.filter((w) => w.drive).length || 1;
    let contacts = 0, sideSpeed = [0, 0], sideN = [0, 0];
    for (let i = 0; i < nW; i++) {
      const w = d.wheels[i], s = st.wheels[i];
      s.steer += (((w.steer || 0) * c.steer * lock) - s.steer) * (1 - Math.exp(-h * 8));
      const len = d.susp + w.r;
      const mount = v.toWorld(_v4.set(w.x, w.y + d.susp * 0.6, w.z)).clone();
      const down = up.clone().negate();
      const hit = vRay(world, mount, down, len);
      s.prev = s.comp;
      if (!hit) { s.comp = 0; s.contact = false; s.id = 0; continue; }
      s.contact = true; contacts++;
      s.comp = len - hit.t;
      s.id = world.getId(hit.x, hit.y, hit.z);
      const spring = d.kSpring * s.comp + d.cDamp * (s.comp - s.prev) / h;
      const N = Math.max(0, spring) * (s.comp > d.susp * 0.97 ? 1.6 : 1);
      const P = mount.clone().addScaledVector(down, hit.t);
      s.pt.copy(P);
      // wheel heading
      const a = -s.steer;
      const wf = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(right, -Math.sin(a));
      const ws = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a));
      const vp = v.pointVel(P, _v5).clone();
      const vlat = vp.dot(ws), vlong = vp.dot(wf);
      const grip = vGrip(s.id, w.ski) * (d.grip || 1);
      const muN = grip * N * (tracked ? 1.1 : 1.05);
      const share = v.mass / nW;
      let Fs = clamp(-vlat * share / h * 0.35, -muN, muN);
      let Fl = 0;
      if (tracked) {
        const side = w.side < 0 ? 0 : 1;
        const sideThr = clamp(drive + c.steer * (w.side < 0 ? 1 : -1) * (Math.abs(drive) < 0.1 ? 0.9 : 0.55), -1, 1);
        Fl = d.power * sideThr * fade * healthK / nW;
        sideSpeed[side] += vlong; sideN[side]++;
        Fs *= Math.abs(c.steer) > 0.1 ? 0.45 : 1;
      } else if (w.drive) Fl = engineF / nDrive;
      if (brake) Fl += clamp(-vlong * share / h * 0.3, -muN * 0.9 * brake, muN * 0.9 * brake);
      Fl -= vlong * share * 0.02;   // rolling resistance
      // friction circle
      const tot = Math.hypot(Fl, Fs);
      if (tot > muN && tot > 0) { const k = muN / tot; Fl *= k; Fs *= k; s.slip = Math.min(1, s.slip + h * 6); } else s.slip = Math.max(0, s.slip - h * 3);
      const app = P.clone().addScaledVector(up, w.r * (d.rollCentre || 0.7));
      v.addForceAt(up.clone().multiplyScalar(N), P);
      v.addForceAt(wf.clone().multiplyScalar(Fl).addScaledVector(ws, Fs), app);
      s.spin -= (vlong / w.r) * h;
      if (!w.drive && !tracked && Math.abs(vlong) < 0.05) s.spin += 0;
    }
    v.onGround = contacts > 0;
    if (tracked) {
      st.trackL = (st.trackL || 0) + (sideN[0] ? sideSpeed[0] / sideN[0] : 0) * h;
      st.trackR = (st.trackR || 0) + (sideN[1] ? sideSpeed[1] / sideN[1] : 0) * h;
      // skid steering yaw: drive toward the commanded turn rate
      if (contacts > 2) {
        const yawRate = v.angVel.dot(up);
        const want = -c.steer * (d.turnRate || 0.7) * (speedF < -0.5 ? -1 : 1);
        v.addTorque(up.clone().multiplyScalar((want - yawRate) * v.mass * (d.turnTorque || 5)));
      }
    }
    // air drag
    const sp = v.vel.length();
    v.addForce(v.vel.clone().multiplyScalar(-0.5 * 1.2 * (d.drag || 1.2) * sp));
    // keep upright-ish (anti-roll bars, a low centre of mass)
    if (d.antiRoll) { const tilt = up.clone().cross(VUP); v.addTorque(tilt.multiplyScalar(d.antiRoll * v.mass)); }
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
      if (s.contact && v.speed > 1.2) {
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
    v.look.dirt = Math.min(0.9, v.look.dirt + (v.speed > 3 ? dt * 0.002 : 0));
    // exhaust puffs at idle and under load
    if (d.exhaust && !v.dead && v.rpm > 0.1 && Math.random() < dt * (3 + v.load * 14)) {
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
    const up = v.up(_v1).clone(), fwd = v.fwd(_v2).clone(), right = v.right(_v3).clone();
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
      const vp = v.pointVel(P, _v5).clone();
      const lv = vp.clone().applyQuaternion(_q);
      const m = v.mass / st.pts.length;
      const cs = d.keel || 2.2, cv = 2.6, cl = d.hullDrag || 0.18;
      const f = V3(-lv.x * cs * (1 + Math.abs(lv.x) * 0.3), -lv.y * cv, -lv.z * cl * (1 + Math.abs(lv.z) * 0.04)).multiplyScalar(m * frac).applyQuaternion(v.quat);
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
      const fh = fwd.clone(); if (!hl.sub) { fh.y = 0; fh.normalize(); }
      const prop = v.toWorld(_v4.set(0, hl.sub ? 0.5 : 0.1, hl.len * 0.45)).clone();
      v.addForceAt(fh.multiplyScalar(d.power * v.throttleState * Math.sign(thr || 1) * healthK), prop);
      // rudder: turns harder at speed, still bites a little at rest from prop wash
      const bite = (0.25 + Math.min(Math.abs(speedF), 14) * 0.12) * (speedF < -0.5 ? -1 : 1);
      v.addTorque(up.clone().multiplyScalar(-c.steer * d.turn * bite / v.invI.y));
      if (d.bank) v.addTorque(fwd.clone().multiplyScalar(-c.steer * d.bank / v.invI.z * Math.min(1, Math.abs(speedF) / 10)));
      // hull resistance grows with the square of speed and sets the top speed
      const vh = v.vel.clone(); vh.y = 0; v.addForce(vh.multiplyScalar(-vh.length() * (d.power / (d.vmax * d.vmax)) * Math.min(1, v.submerged * 3)));
      // planing lift raises the hull at speed
      if (d.plane) { const k = clamp((speedF - 4) / 14, 0, 1); v.addForceAt(V3(0, v.mass * g * d.plane * k * Math.min(1, v.submerged * 4), 0), v.toWorld(_v4.set(0, 0, -hl.len * 0.08))); }
    }
    if (hl.sub) {
      // depth keeping: trim the ballast toward the commanded depth and keep the boat level
      const topY = v.toWorld(_v4.set(0, hl.deckY, 0)).y;
      const surf = st.surf[Math.floor(st.surf.length / 2)];
      v.depth = surf !== null ? Math.max(0, surf - topY) : 0;
      const err = (st.depthTarget > 0.3 ? st.depthTarget : -1.2) - v.depth;
      st.ballast = clamp(0.8 - err * 0.06 - v.vel.y * 0.15, 0.5, 1.6);
      if (v.submerged > 0.5) { const tilt = up.clone().cross(VUP); v.addTorque(tilt.multiplyScalar(v.mass * 6)); v.addTorque(v.angVel.clone().multiplyScalar(-v.mass * 2)); }
    } else if (v.submerged > 0.05) {
      // a little roll and pitch damping from the hull form
      v.addTorque(v.angVel.clone().multiplyScalar(-v.mass * 0.6));
    }
    v.onGround = false;
    v.vel.addScaledVector(v.vel, -h * 0.02);
    if (!st.inWater) v.addForce(v.vel.clone().multiplyScalar(-0.5 * 1.2 * 1.2 * v.vel.length()));
    v.rpm += ((v.driver ? 0.18 + v.throttleState * 0.85 : v.rpm > 0.05 ? 0 : 0) - v.rpm) * (1 - Math.exp(-h * 3));
    v.load = lerp(v.load, v.throttleState, 1 - Math.exp(-h * 5));
  },
  visual(v, dt, world) {
    const d = v.def, hl = d.hull, st = v.state;
    if (v.nodes.ramp) { st.rampT += (st.ramp - st.rampT) * (1 - Math.exp(-dt * 1.6)); for (const k of ['g', 's', 'gl']) v.nodes.ramp[k].rotation.x = -st.rampT * 1.35; }
    if (v.nodes.prop) { st.propA = (st.propA || 0) + v.throttleState * dt * 30 * Math.sign(v.ctl.throttle || 1); for (const k of ['g', 's']) v.nodes.prop[k].rotation.z = st.propA; }
    if (!st.inWater) return;
    const sp = v.speed;
    const fwd = v.fwd(_v2).clone();
    // wake: churned foam at the stern, curling spray at the bow, a widening white V
    if (sp > 1.5 && v.submerged > 0.02 && !(hl.sub && v.depth > 1.5)) {
      const l = v.look.light;
      const foam = Effects.litColor([0.85, 0.88, 0.9], [l.x, l.y, l.z, l.w]);
      const k = Math.min(1, sp / 16);
      const stern = v.toWorld(_v4.set(0, 0, hl.len * 0.48)).clone();
      const wl = waterSurface(world, stern.x, stern.z, stern.y + 1, U.uTime.value);
      if (wl !== null) {
        for (let i = 0; i < 1 + k * 4; i++) Effects.parts.push({ type: 0, p: V3(stern.x + (Math.random() - 0.5) * hl.beam * 0.5, wl + 0.05, stern.z + (Math.random() - 0.5) * hl.beam * 0.5), v: fwd.clone().multiplyScalar(-sp * 0.15).add(V3((Math.random() - 0.5) * 0.8, 0.3 + k, (Math.random() - 0.5) * 0.8)), s: 0.25 + k * 0.5, grow: 0.9 + k, c: foam, a: 0.55, life: 1.6 + k * 2.4, age: 0, rot: Math.random() * 6, g: 1.4 });
        for (const side of [-1, 1]) {
          const bow = v.toWorld(_v4.set(side * hl.beam * 0.3, 0.2, -hl.len * 0.38)).clone();
          if (Math.random() < 0.4 + k) Effects.parts.push({ type: 0, p: V3(bow.x, wl + 0.1, bow.z), v: v.right(V3()).multiplyScalar(side * (1 + sp * 0.2)).add(V3(0, 0.6 + k * 2.4, 0)), s: 0.12 + k * 0.25, grow: 0.6, c: foam, a: 0.65, life: 0.6 + k * 0.6, age: 0, rot: Math.random() * 6, g: 7 });
          // the spreading V trail
          if (Math.random() < 0.6) { const tail = v.toWorld(_v4.set(side * hl.beam * 0.5, 0.2, hl.len * 0.3)).clone(); Effects.parts.push({ type: 0, p: V3(tail.x, wl + 0.03, tail.z), v: v.right(V3()).multiplyScalar(side * sp * 0.12), s: 0.35 + k * 0.4, grow: 0.5, c: foam, a: 0.35, life: 4 + k * 3, age: 0, rot: Math.random() * 6, g: 0 }); }
        }
      }
    }
    v.look.dirt = 0.25;
    v.shakeEngine = v.driver === 'player' ? Math.min(1, v.speed * 0.04) * (d.plane ? 1.5 : 0.6) : 0;
  },
  hudInfo(v) {
    const hl = v.def.hull;
    if (hl.sub) return 'depth ' + Math.round(v.depth || 0) + ' m · target ' + Math.round(v.state.depthTarget) + ' · Space up · C dive · F surface';
    if (v.nodes.ramp) return 'R ramp ' + (v.state.ramp ? 'down' : 'up');
    return '';
  },
};
