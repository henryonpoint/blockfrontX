// ================================================================ vehicles: spawn menu (H), safe placement, depot, cheat spawning, snapshots, control hints
/*
  Public API added here (all on window.VEH):
    VEH.spawnNear(type, opts)     place a vehicle safely in front of the player: ground vehicles on clear level ground,
                                  aircraft on a flat strip or in the air (then the player is put in the cockpit), boats on
                                  nearby water. opts: { enter, team, id }. Returns { v, msg } (v null when it failed).
    VEH.cheatSpawn(name)          for the cheat console: accepts a type key, a name word or an alias (plane, tank, boat,
                                  heli, sub, biplane...). Returns a status string.
    VEH.resolveType(name)         alias lookup, or null
    VEH.openMenu() / closeMenu()  the H vehicle menu (creative mode or cheats on)
    VEH.canSpawnMenu()            true when the menu is allowed
    VEH.serialize(v)              compact state for the network (pose, velocity, controls, health, seats, turret aims)
    VEH.applySnapshot(v, data)    mirror a host vehicle: the vehicle becomes remote (no local physics, smoothed pose)
    VEH.spawnFromSnapshot(data)   create the mirror of a host vehicle with the same id
    VEH.byId(id)                  find a vehicle by id
    VEH.depot(center)             drop the starter depot near a point (used once per new sandbox world)
*/

// categories for the menu; rover and lander count as space vehicles
const V_CATS = [['ground', 'Cars and trucks'], ['armor', 'Armor'], ['air', 'Aircraft'], ['sea', 'Boats'], ['space', 'Space'], ['ancient', 'Ancient'], ['special', 'Odd and fun']];
function vCat(def) {
  if (def.cat) return def.cat;
  if (def.phys === 'tracked') return 'armor';
  if (def.phys === 'plane' || def.phys === 'heli') return 'air';
  if (def.phys === 'boat') return 'sea';
  if (def.phys === 'rocket' || def.phys === 'lander') return 'space';
  return 'ground';
}
const V_ALIAS = {
  car: 'jeep', jeep: 'jeep', buggy: 'buggy', dunebuggy: 'buggy', sandhopper: 'buggy', truck: 'truck', lorry: 'truck', apc: 'armoredcar', armored: 'armoredcar', armoured: 'armoredcar',
  tank: 'tank', bike: 'motorcycle', motorbike: 'motorcycle', sidecar: 'motorcycle', snowmobile: 'snowmobile', sled: 'snowmobile', rover: 'rover', moonbuggy: 'rover',
  plane: 'fighter', fighter: 'fighter', warplane: 'fighter', bomber: 'bomber', jet: 'jet', jetfighter: 'argent', stealthfighter: 'stealth', stealthbomber: 'umbra', swingwing: 'tern', attackjet: 'thresher', canard: 'gale', earlyjet: 'earlyjet',
  heli: 'heli', helicopter: 'heli', chopper: 'heli', gunship: 'attackheli', attackheli: 'attackheli',
  boat: 'speedboat', speedboat: 'speedboat', gunboat: 'gunboat', patrol: 'gunboat', landingcraft: 'landingcraft', landing: 'landingcraft',
  sub: 'submarine', submarine: 'submarine', rocket: 'rocket', lander: 'lander',
  biplane: 'biplane', twinboom: 'twinboom', divebomber: 'divebomber', stuka: 'divebomber', transport: 'transport', cargo: 'transport',
  heavytank: 'heavytank', halftrack: 'halftrack', artillery: 'artillery', spg: 'artillery', mbt: 'mbt', moderntank: 'mbt',
  destroyer: 'destroyer', ship: 'destroyer', battleship: 'battleship', dreadnought: 'battleship', carrier: 'carrier', aircraftcarrier: 'carrier', flattop: 'carrier',
  cruiser: 'cruiser', frigate: 'cruiser', pt: 'ptboat', ptboat: 'ptboat', torpedoboat: 'ptboat', lct: 'tanklander', tanklander: 'tanklander', tanklandingcraft: 'tanklander', blimp: 'blimp', airship: 'blimp', balloon: 'balloon', jetpack: 'jetpack', minecart: 'minecart', cart: 'minecart',
};

// ---------------------------------------------------------------- placement helpers
// top of the ground column near y (the first solid block with two free blocks above it), or null
const vPassable = (id) => !id || !T_SOLID[id] || T_KIND[id] === KIND.cross || T_KIND[id] === KIND.leaves;
function vGroundAt(world, x, z, yHint, down = 14, up = 8) {
  const bx = Math.floor(x), bz = Math.floor(z);
  if (!world.isLoaded(bx, bz)) return null;
  for (let y = Math.floor(yHint) + up; y > Math.floor(yHint) - down; y--) {
    const id = world.getId(bx, y, bz);
    // leaves are not ground (vehicles crush them), and grass, flowers and leaves above the ground do not block it
    if (id && T_SOLID[id] && T_KIND[id] !== KIND.cross && T_KIND[id] !== KIND.leaves && vPassable(world.getId(bx, y + 1, bz)) && vPassable(world.getId(bx, y + 2, bz))) return y + 1;
    if (id === B.water) return null;
  }
  return null;
}
function vClearBox(world, cx, y0, cz, yaw, hw, hl, h) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let a = -hw; a <= hw + 0.01; a += Math.max(0.8, hw / 2)) for (let b = -hl; b <= hl + 0.01; b += Math.max(0.8, hl / 3)) {
    const x = cx + a * c + b * s, z = cz - a * s + b * c;
    for (let y = 0.2; y < h; y += 1) { const id = world.getId(Math.floor(x), Math.floor(y0 + y), Math.floor(z)); if (id && T_SOLID[id] && T_KIND[id] !== KIND.leaves) return false; }
  }
  return true;
}
// no other vehicle within the footprint circle of this one
function vNoVehicle(x, y, z, r) {
  for (const o of VEH.list) { const b = o.model.bbox, ro = Math.max(-b.mn.x, b.mx.x, -b.mn.z, b.mx.z) * 0.85; if (Math.hypot(o.pos.x - x, o.pos.z - z) < r + ro && Math.abs(o.pos.y - y) < 8) return false; }
  return true;
}
// level footprint: returns the highest ground top under it, or null when too rough or blocked
function vFootprint(world, cx, cz, yHint, yaw, hw, hl, h, rough = 1.1) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let lo = 1e9, hi = -1e9;
  for (const [a, b] of [[0, 0], [-hw, -hl], [hw, -hl], [-hw, hl], [hw, hl], [0, -hl], [0, hl]]) {
    const g = vGroundAt(world, cx + a * c + b * s, cz - a * s + b * c, yHint);
    if (g === null) return null;
    lo = Math.min(lo, g); hi = Math.max(hi, g);
  }
  if (hi - lo > rough) return null;
  return vClearBox(world, cx, hi, cz, yaw, hw, hl, h) ? hi : null;
}
// the nearest open water with room for a hull of this size
function vFindWater(world, p, hw, hl, maxR = 48, rad = 0) {
  for (let r = 3; r <= maxR; r += 2) {
    const n = Math.max(8, Math.round(r * 1.5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      const bx = Math.floor(x), bz = Math.floor(z);
      if (!world.isLoaded(bx, bz)) continue;
      let top = -1;
      for (let y = Math.floor(p.y) + 4; y > Math.floor(p.y) - 24; y--) { const id = world.getId(bx, y, bz); if (id === B.water && !world.getId(bx, y + 1, bz)) { top = y; break; } if (id && id !== B.water && T_SOLID[id]) break; }
      if (top < 0) continue;
      let ok = true;
      for (const [dx, dz] of [[-hw, -hl], [hw, -hl], [-hw, hl], [hw, hl], [0, 0]]) { const id = world.getId(Math.floor(x + dx), top, Math.floor(z + dz)), above = world.getId(Math.floor(x + dx), top + 1, Math.floor(z + dz)); if (id !== B.water || above) { ok = false; break; } }
      if (ok && (!rad || vNoVehicle(x, top, z, rad))) return V3(x, top, z);
    }
  }
  return null;
}

Object.assign(VEH, {
  byId(id) { for (const v of this.list) if (v.id === id) return v; return null; },
  resolveType(name) {
    if (!name) return null;
    const k = String(name).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (this.types[k]) return k;
    if (V_ALIAS[k] && this.types[V_ALIAS[k]]) return V_ALIAS[k];
    for (const [key, d] of Object.entries(this.types)) if (d.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(k) && k.length > 2) return key;
    return null;
  },
  canSpawnMenu() {
    const g = window.__ashlar && window.__ashlar.Game;
    return !!(g && g.player && (g.mode === 'creative' || g.player.mode === 'creative' || window.CHEAT || (window.BX && BX.cheats && (BX.cheats.enabled || BX.cheats.on || BX.cheatFlag('vehicles')))));
  },

  // ---------------------------------------------------------------- safe placement in front of the player
  spawnNear(type, opts = {}) {
    this.ensureInit();
    const key = this.resolveType(type);
    if (!key) return { v: null, msg: 'Unknown vehicle "' + type + '"' };
    const g = window.__ashlar.Game, p = g.player, world = g.world;
    if (!p || !world) return { v: null, msg: 'No world to spawn into' };
    const def = this.types[key], M = this.model(key), bb = M.bbox;
    const hl = Math.max(Math.abs(bb.mn.z), Math.abs(bb.mx.z)) + 0.3, hw = Math.max(Math.abs(bb.mn.x), Math.abs(bb.mx.x)) + 0.3, ht = bb.mx.y + 0.5;
    const yaw = p.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const base = p.pos;
    let pos = null, air = false, airVel = null;
    if (def.phys === 'boat' && def.naval && def.hull.len > 20) {
      // big ships need deep water under the whole hull
      const w = vFindDeepWater(world, base, hw, hl, def.hull.draft * 1.6 + 1, 200, yaw);
      if (!w) return { v: null, msg: 'No water deep and wide enough nearby for the ' + def.name };
      pos = V3(w.x, w.y, w.z);
    } else if (def.phys === 'boat') {
      const w = vFindWater(world, base, Math.min(hw, 6), Math.min(hl, 12), def.hull && def.hull.len > 30 ? 80 : 48, Math.max(hw, hl) * 0.85);
      if (!w) return { v: null, msg: 'No open water nearby for the ' + def.name };
      pos = V3(w.x, w.y, w.z);
    } else if (def.phys === 'plane' && !def.vtol) {
      // a flat strip ahead long enough to take off, else an air start over the highest ground ahead
      const run = Math.max(40, Math.min(140, (def.vRotate || 30) * (def.vRotate || 30) / (2 * Math.max(3, def.thrust / def.mass * 0.75)) + 25));
      const sx = base.x + fx * (hl + 4), sz = base.z + fz * (hl + 4);
      const g0 = vFootprint(world, sx, sz, base.y, yaw, Math.min(hw, 7), hl, ht, 1.1);
      let ok = g0 !== null && vNoVehicle(sx, base.y, sz, Math.max(hw, hl) * 0.85);
      if (ok) for (let d = 4; d < run && ok; d += 4) { const gx = sx + fx * d, gz = sz + fz * d, gy = vGroundAt(world, gx, gz, g0); if (gy === null || Math.abs(gy - g0) > 1 || !vClearBox(world, gx, gy, gz, yaw, Math.min(hw, 6), 1, 3)) ok = false; }
      if (ok) pos = V3(sx, g0 + def.spawnY, sz);
      else {
        let top = base.y;
        for (let d = 0; d < 260; d += 8) { const x = base.x + fx * d, z = base.z + fz * d; if (world.isLoaded(Math.floor(x), Math.floor(z))) top = Math.max(top, world.surfaceY(Math.floor(x), Math.floor(z)) + 1); }
        pos = V3(base.x + fx * 20, top + 45, base.z + fz * 20); air = true;
        if (def.vRotate === undefined) VPhys.plane.init({ def, state: {} });
        airVel = V3(fx, 0, fz).multiplyScalar((def.vRotate || 35) * 1.7);
      }
    } else if (def.airStart) {
      // things that only make sense flying (a balloon may start on the ground too)
      const gy = vGroundAt(world, base.x + fx * (hl + 3), base.z + fz * (hl + 3), base.y);
      pos = V3(base.x + fx * (hl + 3), (gy === null ? base.y : gy) + def.spawnY, base.z + fz * (hl + 3));
    } else {
      const tall = def.phys === 'rocket' ? 34 : ht;
      const d0 = hl + 2.5;
      const tries = [];
      for (let ring = 0; ring < 5; ring++) for (const s of [0, 1, -1, 2, -2]) tries.push([d0 + ring * Math.max(4, hl), s * (hw * 2 + 1.5)]);
      tries.push([-d0, 0], [-d0 - hl * 2, 0]);
      const rad = Math.max(hw, hl) * 0.85;
      for (const [d, s] of tries) {
        const x = base.x + fx * d + rx * s, z = base.z + fz * d + rz * s;
        if (!vNoVehicle(x, base.y, z, rad)) continue;
        const gy = vFootprint(world, x, z, base.y, yaw, hw, hl, tall, def.phys === 'wheeled' || def.phys === 'tracked' ? 1.1 : 0.6);
        if (gy !== null) { pos = V3(x, gy + def.spawnY, z); break; }
      }
      // a helicopter needs a wide clearing for its rotor: without one it starts in a hover above the trees
      if (!pos && def.phys === 'heli') {
        let top = base.y;
        for (let d = 0; d < 40; d += 4) { const x = base.x + fx * d, z = base.z + fz * d; if (world.isLoaded(Math.floor(x), Math.floor(z))) top = Math.max(top, world.surfaceY(Math.floor(x), Math.floor(z)) + 1); }
        pos = V3(base.x + fx * (hl + 6), top + 22, base.z + fz * (hl + 6)); air = true; airVel = V3(0, 0, 0);
      }
      if (!pos) return { v: null, msg: 'No clear level ground here for the ' + def.name };
    }
    const v = this.spawn(key, pos, yaw, { team: opts.team !== undefined ? opts.team : 1, id: opts.id });
    if (air) {
      v.vel.copy(airVel); v.flown = true; v.onGround = false;
      if (v.def.phys === 'plane') { v.state.thr = 0.8; v.state.gearDown = false; v.state.gear = 0; v.state.flaps = 0; }
    }
    let entered = false;
    if (opts.enter || air) entered = this.enter(v);
    if (window.BX) BX.emit('vehicleSpawn', v);
    return { v, msg: (air ? 'Air start: ' : 'Spawned ') + def.name + (entered ? '' : ' · E to get in') };
  },
  cheatSpawn(name) {
    const key = this.resolveType(name);
    if (!key) return 'Unknown vehicle "' + (name || '') + '". Try: ' + this.typeList.join(', ');
    try { const r = this.spawnNear(key); return r.msg; } catch (e) { console.error(e); return 'Could not spawn ' + key + ': ' + e.message; }
  },

  // ---------------------------------------------------------------- the starter depot near a new sandbox spawn
  depot(center) {
    const g = window.__ashlar.Game, world = g.world;
    const placed = [];
    const area = this.currentArea(), set = this.eraVehicles(area);
    const moon = area === 'moon';
    // the area's own vehicles: up to four on land or in the air, and one boat if the set has one and water is near
    const want = set.filter((k) => this.types[k].phys !== 'boat').slice(0, 4);
    const boatType = set.find((k) => this.types[k].phys === 'boat');
    const p = center || g.player.pos;
    // a ring of candidate spots 10 to 40 m from the spawn, away from the view direction's first few metres
    const used = [];
    for (const key of want) {
      const def = this.types[key]; if (!def) continue;
      const M = this.model(key), bb = M.bbox;
      const hl = Math.max(-bb.mn.z, bb.mx.z) + 0.6, hw = Math.max(-bb.mn.x, bb.mx.x) + 0.6, ht = bb.mx.y + 0.5;
      let best = null;
      for (let r = 10; r <= 42 && !best; r += 4) for (let i = 0; i < 16 && !best; i++) {
        const a = (i / 16) * Math.PI * 2 + r * 0.37, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (used.some((u) => Math.hypot(u[0] - x, u[1] - z) < u[2] + Math.max(hl, hw) + 2) || !vNoVehicle(x, p.y, z, Math.max(hl, hw))) continue;
        const yaw = Math.atan2(-(p.x - x), -(p.z - z)) + Math.PI / 2;
        const plane = def.phys === 'plane';
        const gy = vFootprint(world, x, z, p.y, yaw, hw, hl, ht, plane ? 0.6 : 1.1);
        if (gy === null) continue;
        if (plane) { let ok = true; for (let d = 4; d < 60 && ok; d += 4) { const gx = x - Math.sin(yaw) * d, gz = z - Math.cos(yaw) * d, gg = vGroundAt(world, gx, gz, gy); if (gg === null || Math.abs(gg - gy) > 1 || !vClearBox(world, gx, gg, gz, yaw, 5.5, 1, 3)) ok = false; } if (!ok) continue; }
        best = [x, gy, z, yaw];
      }
      if (!best) continue;
      const v = this.spawn(key, V3(best[0], best[1] + def.spawnY, best[2]), best[3], { team: 1 });
      used.push([best[0], best[2], Math.max(hl, hw)]);
      placed.push(v);
    }
    // a boat at the nearest water, if there is any close by
    if (!moon && boatType) { const bb = this.model(boatType).bbox; const w = vFindWater(world, p, Math.min(4, Math.max(-bb.mn.x, bb.mx.x)), Math.min(10, Math.max(-bb.mn.z, bb.mx.z)), 70); if (w) placed.push(this.spawn(boatType, V3(w.x, w.y, w.z), 0, { team: 1 })); }
    return placed;
  },

  // ---------------------------------------------------------------- the H menu
  openMenu() {
    if (this.seated) return false;
    if (!this.canSpawnMenu()) { UI.toast('The vehicle menu needs creative mode or cheats', 2.4); return false; }
    this.ensureInit();
    if (!this._menuCss) {
      const st = document.createElement('style');
      st.textContent = `.veh-menu{width:min(980px,92vw);max-height:82vh;overflow:auto;padding:20px 24px;border-radius:14px;background:rgba(14,17,20,.86);border:1px solid rgba(255,255,255,.1);font:14px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:#f1efe8;pointer-events:auto}
.veh-menu h2{margin:0 0 4px;font-size:21px;font-weight:650;letter-spacing:.01em}
.veh-menu .vm-sub{opacity:.66;font-size:13px;margin-bottom:14px}
.veh-menu h3{margin:16px 0 8px;font-size:12.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;opacity:.7}
.veh-menu .vm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:8px}
.veh-menu button{all:unset;cursor:pointer;display:block;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);transition:background .12s,border-color .12s}
.veh-menu button:hover{background:rgba(255,255,255,.13);border-color:rgba(243,223,176,.5)}
.veh-menu button b{display:block;font-weight:600;font-size:14px}
.veh-menu button span{display:block;font-size:12px;opacity:.62;margin-top:2px}`;
      document.head.appendChild(st); this._menuCss = true;
    }
    const panel = UI._openScreen('vehicles');
    panel.className = 'veh-menu';
    const h = document.createElement('h2'); h.textContent = 'Vehicles'; panel.appendChild(h);
    const sub = document.createElement('div'); sub.className = 'vm-sub'; sub.textContent = 'Pick one to drop it in front of you. Aircraft without a runway start in the air. H or Esc closes.'; panel.appendChild(sub);
    for (const [cat, title] of V_CATS) {
      const keys = this.typeList.filter((k) => vCat(this.types[k]) === cat && !this.types[k].hidden);
      if (!keys.length) continue;
      const t = document.createElement('h3'); t.textContent = title; panel.appendChild(t);
      const grid = document.createElement('div'); grid.className = 'vm-grid'; panel.appendChild(grid);
      for (const k of keys) {
        const d = this.types[k], b = document.createElement('button');
        const n = document.createElement('b'); n.textContent = d.name; b.appendChild(n);
        const s = document.createElement('span');
        const guns = [...new Set(d.seats.flatMap((x) => (x.weapons || []).map((w) => w.label)))];
        s.textContent = d.seats.length + (d.seats.length > 1 ? ' seats' : ' seat') + (guns.length ? ' · ' + guns.slice(0, 2).join(', ') : '') + (d.blurb ? ' · ' + d.blurb : '');
        b.appendChild(s);
        b.addEventListener('click', () => { Audio.play && Audio.play('click', 0.5); Game.closeScreen(); const r = this.spawnNear(k); UI.toast(r.msg, 2.6); });
        grid.appendChild(b);
      }
    }
    return true;
  },
  closeMenu() { if (UI.screen === 'vehicles') Game.closeScreen(); },

  // ---------------------------------------------------------------- network snapshots
  serialize(v) {
    const r3 = (x) => Math.round(x * 1000) / 1000, r4 = (x) => Math.round(x * 10000) / 10000, r2 = (x) => Math.round(x * 100) / 100;
    const st = v.state, c = v.ctl;
    const out = {
      id: v.id, t: v.type, tm: v.team,
      p: [r3(v.pos.x), r3(v.pos.y), r3(v.pos.z)], q: [r4(v.quat.x), r4(v.quat.y), r4(v.quat.z), r4(v.quat.w)],
      lv: [r2(v.vel.x), r2(v.vel.y), r2(v.vel.z)], av: [r2(v.angVel.x), r2(v.angVel.y), r2(v.angVel.z)],
      h: Math.round(v.health), d: v.dead ? 1 : 0,
      c: [r2(c.throttle || c.fw || 0), r2(c.steer || c.st || 0), r2(c.pitch || 0), r2(c.roll || 0), r2(c.yaw || 0), c.up ? 1 : 0, c.down ? 1 : 0, c.boost ? 1 : 0, r2(v.throttleState), r2(v.rpm)],
      s: v.seats.map((s) => (s.occupant ? (s.occupant === 'player' ? (typeof NET !== 'undefined' && NET.myId) || 'p' : typeof s.occupant === 'object' ? s.occupant.netId || s.occupant.id || 'ai' : s.occupant) : 0)),
      a: v.seats.map((s) => (s.turret ? [r3(s.aimYaw), r3(s.aimPitch)] : 0)),
      x: {},
    };
    for (const k of ['thr', 'gearDown', 'flaps', 'rotor', 'stage', 'ramp', 'depthTarget', 'lit', 'capsule', 'chute', 'fuel', 'burner', 'gas']) if (st[k] !== undefined) out.x[k] = typeof st[k] === 'number' ? r3(st[k]) : Array.isArray(st[k]) ? st[k].map(r2) : st[k];
    out.am = v.ammo;
    return out;
  },
  applySnapshot(v, d) {
    if (!v || !d) return;
    v.remote = true; v.asleep = false;
    const n = v.net || (v.net = { p: V3(), q: new THREE.Quaternion(), lv: V3(), av: V3(), t: 0, first: true });
    n.p.fromArray(d.p); n.q.fromArray(d.q); n.lv.fromArray(d.lv); n.av.fromArray(d.av); n.t = 0;
    if (n.first) { v.pos.copy(n.p); v.quat.copy(n.q); n.first = false; }
    v.vel.copy(n.lv); v.angVel.copy(n.av);
    if (d.tm !== undefined) v.team = d.tm;
    if (d.d && !v.dead) this.destroy(v, null); else v.health = d.h;
    const c = v.ctl, a = d.c || [];
    c.throttle = c.fw = a[0] || 0; c.steer = c.st = a[1] || 0; c.pitch = a[2] || 0; c.roll = a[3] || 0; c.yaw = a[4] || 0; c.up = a[5] || 0; c.down = a[6] || 0; c.boost = a[7] || 0;
    v.throttleState = a[8] || 0; v.rpm = a[9] || 0;
    if (d.a) d.a.forEach((t, i) => { if (t && v.seats[i]) { v.seats[i].aimYaw = t[0]; v.seats[i].aimPitch = t[1]; v.seats[i].netAim = true; } });
    if (d.s) d.s.forEach((o, i) => { const s = v.seats[i]; if (!s || s.occupant === 'player') return; s.occupant = o ? (s.occupant && s.occupant !== 'player' ? s.occupant : 'remote:' + o) : null; });
    if (d.x) for (const [k, val] of Object.entries(d.x)) v.state[k] = val;
    if (d.am) v.ammo = Object.assign({}, d.am);
  },
  spawnFromSnapshot(d) {
    let v = this.byId(d.id);
    if (!v) v = this.spawn(d.t, V3().fromArray(d.p), 0, { id: d.id, team: d.tm });
    this.applySnapshot(v, d);
    return v;
  },
  // smoothing for remote vehicles: extrapolate along the last velocity and ease toward the snapshot
  _remoteStep(v, dt) {
    const n = v.net; if (!n) return;
    n.t += dt;
    const k = 1 - Math.exp(-dt * 10);
    _v1.copy(n.p).addScaledVector(n.lv, Math.min(n.t, 0.25));
    v.pos.lerp(_v1, k);
    v.quat.slerp(n.q, k);
    for (const s of v.seats) if (s.netAim && s.turret) this._aimTurret(v, s, dt, null);
    if (v.state.wheels) for (const w of v.state.wheels) { w.contact = true; w.spin -= (v.vel.dot(v.fwd(_v2)) / 0.4) * dt; }
  },

  // ---------------------------------------------------------------- control hints shown on entering
  // the keys of each class of vehicle (one place: the hints, the Controls screen and the touch layout follow it)
  keyMap(v) {
    const d = v.def, ph = d.phys, stick = Settings.planeStick === false;
    if (ph === 'wheeled' || ph === 'tracked') return [['W S', 'drive, brake and reverse'], ['A D', ph === 'tracked' ? 'turn the hull' : 'steer'], ['Shift', 'boost'], ['Space', 'handbrake'], ['L', 'lights']];
    if (ph === 'plane') return [['Mouse', VEH.flightMode === 'arcade' ? 'point where to fly' : 'steer toward the aim'], ['Shift / C', 'throttle up / down (hold)'], [stick ? 'W / S' : 'S / W', 'nose up / down (arrows too)'], ['A D', 'turn (side arrows too)'], ['Z X', 'roll'], [stick ? 'W' : 'S', 'on the runway at speed: take off'], ['Shift at full', 'afterburner (jets)'], ['Space', 'brakes'], ['G F', 'gear, flaps'], ['O', VEH.flightMode === 'arcade' ? 'realistic flying' : 'easy flying']];
    if (ph === 'heli') return [['Mouse', 'turn and aim'], ['W S', 'forward and back'], ['A D', 'slide sideways'], ['Shift', 'climb (Space too)'], ['C', 'descend']];
    if (ph === 'boat') return d.hull && d.hull.sub ? [['W S', 'throttle and reverse'], ['A D', 'rudder'], ['Shift', 'rise (Space too)'], ['C', 'dive'], ['F', 'surface']] : [['W S', 'throttle and reverse'], ['A D', 'rudder'], ['Shift', 'boost']];
    if (ph === 'rocket') return [['Space', 'ignite, then stage'], ['W S A D', 'steer the climb']];
    if (ph === 'lander') return [['Shift', 'thrust up (Space too)'], ['C', 'down'], ['W S A D', 'tilt'], ['Mouse', 'turn']];
    return v.phys.hints ? v.phys.hints(v) : [];
  },
  // one row per class for the Controls screen
  keyClasses() {
    return [
      ['Cars, trucks, tanks', 'W S drive and reverse · A D steer · Shift boost · Space handbrake · L lights · mouse aims the gun'],
      ['Planes', 'Shift C throttle · W S nose down and up (arrows too) · A D turn · Z X roll · mouse points where to fly · Space brakes · G gear · F flaps · M easy or realistic'],
      ['Helicopters', 'Shift climb · C descend · W S forward and back · A D slide · mouse turns and aims'],
      ['Jetpack, airship, balloon, lander', 'Shift up · C down · W S A D move · mouse turns'],
      ['Boats and ships', 'W S throttle and reverse · A D rudder · Shift boost · R ramp or elevator · P launch a fighter (carrier)'],
      ['Every vehicle', 'E get in and out · V view · 1 to 9 seats · H hints · mouse buttons fire'],
    ];
  },
  hintsFor(v, seat) {
    const ph = v.def.phys, gun = seat.weapons && seat.weapons.length;
    const L = [];
    if (seat.index === 0 || !gun) {
      L.push(...this.keyMap(v));
      if (v.def.hull && !v.def.hull.sub && v.nodes.ramp) L.push(['R', 'ramp']);
      if (v.def.carrier) L.push(['P', 'a fighter to the catapult'], ['R', 'elevator down or up']);
    }
    if (gun && seat.weapons[0].salvo) L.push(['', 'every turret fires together; shells arc, so aim above far targets']);
    if (gun) { L.push(['Left mouse', seat.weapons[0].label]); if (seat.weapons[1]) L.push(['Right mouse', seat.weapons[1].label]); }
    if (seat.turret) L.push(['Mouse', 'aim']);
    L.push(['V', 'view: outside, cockpit, open (now ' + (VEH.camMode === 'chase' ? 'outside' : VEH.camMode) + ')'], ['E', 'get out']);
    if (v.seats.length > 1) L.push(['1 to ' + Math.min(9, v.seats.length), 'change seat']);
    L.push(['H', 'hide these hints']);
    return L;
  },
  showHints(v, seat, force) {
    if (!this.hintEl) {
      const ui = document.getElementById('ui'); if (!ui) return;
      const st = document.createElement('style');
      st.textContent = `#veh-hints{position:absolute;right:18px;bottom:196px;pointer-events:none;font:13px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f1efe8;background:rgba(14,16,18,.42);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:10px 14px;transition:opacity .6s;text-shadow:0 1px 2px rgba(0,0,0,.6)}
#veh-hints div{display:flex;gap:12px;justify-content:space-between}#veh-hints b{font-weight:600;min-width:84px}#veh-hints span{opacity:.82}#veh-hints.off{opacity:0}`;
      document.head.appendChild(st);
      this.hintEl = document.createElement('div'); this.hintEl.id = 'veh-hints'; this.hintEl.className = 'off'; ui.appendChild(this.hintEl);
    }
    const el = this.hintEl;
    el.textContent = '';
    for (const [k, t] of this.hintsFor(v, seat)) { const row = document.createElement('div'); const b = document.createElement('b'); b.textContent = k; const s = document.createElement('span'); s.textContent = t; row.append(b, s); el.appendChild(row); }
    el.classList.remove('off');
    this.hintT = force ? 1e9 : 6;   // short, so it never sits over the view for long
  },
  _hintsTick(dt) {
    if (!this.hintEl) return;
    if (!this.seated) { this.hintEl.classList.add('off'); return; }
    this.hintT -= dt;
    if (this.hintT <= 0) this.hintEl.classList.add('off');
  },
});

// a BX system: the starter depot on the first ticks of a new sandbox world, the H key, remote vehicle smoothing
BX.register({
  name: 'vehicles', order: 40,
  init() {
    window.VEH = VEH;
    if (window.__ashlar) window.__ashlar.VEH = VEH;
    // headless tests: BX.simulate steps vehicles too (normal play steps them once per frame from Game.tick)
    if (!BX._vehSim) { const sim0 = BX.simulate.bind(BX); BX._vehSim = true; BX.simulate = (seconds) => { const n = Math.round(seconds / BX.STEP); for (let i = 0; i < n; i++) { sim0(BX.STEP); if (Game.world && VEH.list.length) VEH.update(BX.STEP, Game); } }; }
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyH' && !e.repeat && UI.screen === 'vehicles') { e.preventDefault(); VEH.closeMenu(); }
    });
  },
  fixed() {
    const g = Game;
    if (!g.world || !g.player) return;
    if (g.world !== this._world) { this._world = g.world; this._depotT = 0; this._depotDone = false; this._fresh = !!(g.stats && !g.stats.placed && !g.stats.broken && g.day === 1); }
    if (this._depotDone) return;
    this._depotT += BX.STEP;
    const p = g.player;
    if (!this._fresh || (typeof NET !== 'undefined' && NET.active && !NET.isHost) || (g.session && (g.session.noDepot || (g.session.match && g.session.match !== 'sandbox'))) || (window.Battle && Battle.active) || (window.HordeMode && HordeMode.active) || VEH.noDepot) { this._depotDone = true; return; }
    // wait for the ground around the spawn to stream in
    const r = 40; let ok = true;
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r], [0, 0]]) if (!g.world.isLoaded(Math.floor(p.pos.x + dx), Math.floor(p.pos.z + dz))) ok = false;
    if (!ok && this._depotT < 20) return;
    this._depotDone = true;
    try { const placed = VEH.depot(p.spawn && p.spawn.lengthSq() ? p.spawn : p.pos); if (placed.length) BX.hud.message('A vehicle depot is parked nearby: ' + placed.map((v) => v.def.name).join(', ') + '. E gets in.', { time: 7 }); } catch (e) { console.error('vehicle depot', e); }
  },
});
