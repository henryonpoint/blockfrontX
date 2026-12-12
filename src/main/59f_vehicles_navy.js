// ================================================================ vehicles: the navy (battleship, cruiser, aircraft carrier, PT boat,
// tank landing craft) and ship decks as moving platforms for the player, soldiers and parked vehicles.
// All names, hull numbers and insignia are invented.

// ---------------------------------------------------------------- ship decks: moving platforms
// def.decks lists walkable boxes in the ship's own frame: { x0, x1, z0, z1, y } with optional y1 (the top at z1, a
// sloped ramp), when(v) (only while true, such as a lowered ramp), yFn(v) (a moving top, such as an elevator),
// wall (a solid block: walkers are pushed out sideways, its top is walkable) and clampX (vehicles stay inside it).
const _dkL = V3(), _dkW = V3(), _dkQ = new THREE.Quaternion(), _dkQ2 = new THREE.Quaternion();
const _dkHit = { ship: null, y: 0, box: null };
const _dkRays = Array.from({ length: 4 }, () => ({ t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, id: 0, deck: null })); let _dkRi = 0;
function vDeckTop(b, s, lz) {
  let y = b.y1 === undefined ? b.y : lerp(b.y, b.y1, clamp((lz - b.z0) / (b.z1 - b.z0), 0, 1));
  if (b.yFn) y += b.yFn(s);
  return y;
}
function vDeckR2(def) {
  if (def._deckR2 === undefined) { let r = 0; for (const b of def.decks) r = Math.max(r, Math.hypot(Math.max(-b.x0, b.x1), Math.max(-b.z0, b.z1))); def._deckR2 = (r + 2) * (r + 2); }
  return def._deckR2;
}
// a downward ray that also finds ship decks (wheels, landing gear); returns the nearer of the block hit and the deck
function vRayG(world, o, d, len, v) {
  const hit = vRay(world, o, d, len);
  if (!VEH.ships.length || d.y > -0.6) return hit;
  const h = VEH.deckAt(o.x, o.y, o.z, len, 0.05, v);
  if (!h) return hit;
  const t = (o.y - h.y) / -d.y;
  if (t > len || (hit && hit.t <= t)) return hit;
  const r = _dkRays[_dkRi = (_dkRi + 1) & 3];
  r.t = t; r.x = Math.floor(o.x + d.x * t); r.y = Math.floor(o.y + d.y * t) - 1; r.z = Math.floor(o.z + d.z * t); r.deck = h.ship;
  if (v) { v._deckHit = h.ship; v._deckBox = h.box; }
  return r;
}
Object.assign(VEH, {
  ships: [],
  // the highest deck top under a world point, for a point between `down` below and `up` above that top
  deckAt(x, y, z, up, down, self) {
    let best = null;
    for (let i = 0; i < this.ships.length; i++) {
      const s = this.ships[i];
      if (s === self) continue;
      const dx = x - s.pos.x, dz = z - s.pos.z;
      if (dx * dx + dz * dz > vDeckR2(s.def)) continue;
      _dkQ.copy(s.quat).invert();
      const l = _dkL.set(dx, y - s.pos.y, dz).applyQuaternion(_dkQ);
      const decks = s.def.decks;
      for (let k = 0; k < decks.length; k++) {
        const b = decks[k];
        if (l.x < b.x0 || l.x > b.x1 || l.z < b.z0 || l.z > b.z1 || (b.when && !b.when(s))) continue;
        const ty = vDeckTop(b, s, l.z);
        if (l.y > ty + up || l.y < ty - down) continue;
        const wy = s.toWorld(_dkW.set(l.x, ty, l.z), _dkW).y;
        if (!best || wy > best.y) { best = _dkHit; best.ship = s; best.y = wy; best.box = b; }
      }
    }
    return best;
  },
  // a walker (the player or a soldier) after its own move: carried by the deck it is over, stood on it, kept out of
  // superstructure walls. Called once per frame; works whatever order the ship and the walker update in.
  ride(r, dt, hw = 0.3) {
    if (!this.ships.length) { r._deck = null; return false; }
    if (r._deck) {
      const s = r._deck;
      if (this.list.indexOf(s) >= 0) {
        const p = s.toWorld(_dkW.copy(r._deckL), _dkW);
        r.pos.x += p.x - r._deckP.x; r.pos.y += p.y - r._deckP.y; r.pos.z += p.z - r._deckP.z;
        if (r.yaw !== undefined && r._deckYaw !== undefined) r.yaw += wrapA(s.yaw - r._deckYaw);
      } else r._deck = null;
    }
    const h = this.deckAt(r.pos.x, r.pos.y, r.pos.z, 8, 0.6, null);
    if (!h) { r._deck = null; return false; }
    const s = h.ship;
    let stood = false;
    if (r.pos.y <= h.y + 0.04 && r.vel.y <= 0.5) { r.pos.y = h.y; if (r.vel.y < 0) r.vel.y = 0; r.onGround = true; stood = true; }
    this._deckWalls(s, r, hw);
    r._deck = s;
    _dkQ.copy(s.quat).invert();
    r._deckL = (r._deckL || V3()).set(r.pos.x - s.pos.x, r.pos.y - s.pos.y, r.pos.z - s.pos.z).applyQuaternion(_dkQ);
    r._deckP = (r._deckP || V3()).copy(r.pos); r._deckYaw = s.yaw;
    return stood;
  },
  // superstructure blocks push a walker out through the nearest side
  _deckWalls(s, r, hw) {
    _dkQ.copy(s.quat).invert();
    const l = _dkL.set(r.pos.x - s.pos.x, r.pos.y - s.pos.y, r.pos.z - s.pos.z).applyQuaternion(_dkQ);
    let moved = false;
    for (const b of s.def.decks) {
      if (!b.wall) continue;
      const top = vDeckTop(b, s, l.z);
      if (l.y > top - 0.4 || l.y < (b.yb !== undefined ? b.yb : top - 12)) continue;
      const x0 = b.x0 - hw, x1 = b.x1 + hw, z0 = b.z0 - hw, z1 = b.z1 + hw;
      if (l.x <= x0 || l.x >= x1 || l.z <= z0 || l.z >= z1) continue;
      const dx0 = l.x - x0, dx1 = x1 - l.x, dz0 = l.z - z0, dz1 = z1 - l.z, m = Math.min(dx0, dx1, dz0, dz1);
      if (m === dx0) l.x = x0; else if (m === dx1) l.x = x1; else if (m === dz0) l.z = z0; else l.z = z1;
      moved = true;
    }
    if (moved) { const p = s.toWorld(_dkW.copy(l), _dkW); r.pos.x = p.x; r.pos.z = p.z; }
  },
  // a vehicle that stood on a deck last frame moves with it before its own physics
  _deckCarry(v) {
    const s = v._deck;
    if (this.list.indexOf(s) < 0) { v._deck = null; return; }
    const p = s.toWorld(_dkW.copy(v._deckL), _dkW);
    v.pos.x += p.x - v._deckP.x; v.pos.y += p.y - v._deckP.y; v.pos.z += p.z - v._deckP.z;
    _dkQ2.copy(v._deckSQ).invert(); _dkQ.copy(s.quat).multiply(_dkQ2);
    v.quat.premultiply(_dkQ).normalize();
    v._deckP.copy(v.pos); v._deckSQ.copy(s.quat);
  },
  // after the vehicle's physics: still on the deck (or parked asleep on it)? remember where, in the ship's frame
  _deckRecord(v) {
    const s = v._deckHit || (v.asleep ? v._deck : null);
    if (!s) { v._deck = null; return; }
    v._deck = s;
    _dkQ.copy(s.quat).invert();
    const L = (v._deckL || (v._deckL = V3())).set(v.pos.x - s.pos.x, v.pos.y - s.pos.y, v.pos.z - s.pos.z).applyQuaternion(_dkQ);
    const b = v._deckBox;
    if (b && b.clampX && v.model) {
      const hwv = (v.model.bbox.mx.x - v.model.bbox.mn.x) * 0.5, lo = b.x0 + hwv, hi = b.x1 - hwv;
      const cx = lo < hi ? clamp(L.x, lo, hi) : (b.x0 + b.x1) / 2;
      if (cx !== L.x) { L.x = cx; s.toWorld(_dkW.copy(L), v.pos); }
    }
    (v._deckP || (v._deckP = V3())).copy(v.pos);
    (v._deckSQ || (v._deckSQ = new THREE.Quaternion())).copy(s.quat);
  },
  // a ship against another vehicle: a box test on the ship's hull instead of a sphere (a long hull would shove
  // everything within half its length)
  _shipContact(S, X) {
    if (X._deck === S || S._deck === X) return;
    const bb = S.model.bbox, rx = X.model.bbox, r = Math.max(rx.mx.x - rx.mn.x, rx.mx.z - rx.mn.z) * 0.38;
    _dkQ.copy(S.quat).invert();
    const l = _dkL.subVectors(X.pos, S.pos).applyQuaternion(_dkQ);
    if (l.y < bb.mn.y - 3 || l.y > bb.mx.y) return;
    const x0 = bb.mn.x - r, x1 = bb.mx.x + r, z0 = bb.mn.z - r, z1 = bb.mx.z + r;
    if (l.x <= x0 || l.x >= x1 || l.z <= z0 || l.z >= z1) return;
    // is it standing on top? then the deck carries it and this is no collision
    if (S.def.decks && this.deckAt(X.pos.x, X.pos.y + 0.5, X.pos.z, 3, 1.5, X)) return;
    const dx0 = l.x - x0, dx1 = x1 - l.x, dz0 = l.z - z0, dz1 = z1 - l.z, m = Math.min(dx0, dx1, dz0, dz1);
    const n = _dkW.set(m === dx0 ? -1 : m === dx1 ? 1 : 0, 0, m === dz0 ? -1 : m === dz1 ? 1 : 0).applyQuaternion(S.quat);
    const wa = X.mass / (S.mass + X.mass), wb = 1 - wa;
    X.pos.addScaledVector(n, m * wb * 0.6); S.pos.addScaledVector(n, -m * wa * 0.6);
    const rel = _v2.subVectors(X.vel, S.vel).dot(n);
    if (rel < 0) { X.vel.addScaledVector(n, -rel * wb * 1.1); S.vel.addScaledVector(n, rel * wa * 1.1); if (-rel > 6) { this.hit(X, -rel * 4, X.pos, S); this.hit(S, -rel * 2, X.pos, X); } }
    X.asleep = S.asleep = false;
  },
});

// open water at least `depth` deep under a whole hull (half width hw, half length hl) laid along `yaw`, searched in
// rings out from p; returns the water surface point or null. Columns are read once each and cached per call.

function vFindDeepWater(world, p, hw, hl, depth, maxR = 200, yaw = 0) {
  const cache = new Map();
  const col = (bx, bz) => {
    const k = bx * 73856093 ^ bz * 19349663; let c = cache.get(k); if (c !== undefined) return c;
    c = -1;
    if (world.isLoaded(bx, bz)) {
      let top = -1;
      for (let y = Math.min(WORLD_H - 2, Math.floor(p.y) + 12); y > Math.floor(p.y) - 30; y--) { const id = world.getId(bx, y, bz); if (id === B.water) { if (!world.getId(bx, y + 1, bz)) top = y; break; } if (id && T_SOLID[id]) break; }
      if (top >= 0) { let d = 0; while (d < depth + 1 && world.getId(bx, top - d - 1, bz) === B.water) d++; c = d >= depth ? top : -2; }
    }
    cache.set(k, c); return c;
  };
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  for (let r = 0; r <= maxR; r += 6) {
    const n = r ? Math.max(8, Math.round(r * 0.8)) : 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      const top = col(Math.floor(x), Math.floor(z)); if (top < 0) continue;
      let ok = true;
      for (let u = -1; u <= 1 && ok; u += 0.5) for (let w = -1; w <= 1 && ok; w += 1) { const t = col(Math.floor(x + fx * hl * u + rx * hw * w), Math.floor(z + fz * hl * u + rz * hw * w)); if (t !== top) ok = false; }
      if (ok && vNoVehicle(x, top, z, Math.max(hw, hl))) return V3(x, top, z);   // same convention as vFindWater
    }
  }
  return null;
}

// far away, a big ship's secondaries and AA mounts are a few pixels: hide them (their draw calls with them)
function vNavalLod(v, d2) {
  const far = d2 > 220 * 220;
  if (v._navFar === far) return;
  v._navFar = far;
  if (!v.def._smallParts) v.def._smallParts = Object.keys(v.nodes).filter((k) => /^(A|AG|S|SG)\d+$/.test(k));
  for (const k of v.def._smallParts) { const n = v.nodes[k]; if (n && n.g) n.g.visible = !far; if (n && n.s) n.s.visible = !far; }
}

// ---------------------------------------------------------------- warship kit
const NAVY_GREY = [[0.47, 0.5, 0.53], [0.41, 0.44, 0.47], [0.36, 0.38, 0.41]];
const NAVY_DARK = [[0.36, 0.38, 0.41], [0.31, 0.33, 0.36], [0.27, 0.29, 0.31]];
// a steel hull from bow to stern: a raked, flared bow with sheer, parallel midbody, a rounded cruiser stern; red
// antifouling below the waterline with a black boot top. o.box makes a flat bottomed barge hull.
function vShipHull(vb, L, B, D, o = {}) {
  const P = { kind: VK.paint, py: 1.6 }, wl = o.wl || D * 0.42, n = o.n || 16;
  const st = [], low = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, z = lerp(-L / 2, L / 2, k);
    const bow = o.box ? 1 : k < 0.24 ? Math.sin(Math.min(1, k / 0.24) * Math.PI / 2) * 0.95 + 0.05 : 1;
    const stern = o.box ? 1 : k > 0.88 ? 1 - Math.pow((k - 0.88) / 0.12, 2) * 0.35 : 1;
    const w = B * bow * stern;
    const sheer = o.box ? 0 : k < 0.3 ? Math.pow((0.3 - k) / 0.3, 2) * (o.sheer || D * 0.45) : 0;
    const flare = k < 0.3 && !o.box ? 1 + (0.3 - k) * 0.25 : 1;
    const keel = o.box ? 0.1 : k < 0.08 ? (0.08 - k) * D * 4 : k > 0.92 ? (k - 0.92) * D * 3 : 0;
    const top = D + sheer;
    const ring = o.box
      ? [[-w, top, z], [-w, wl, z], [-w, 0.25, z], [-w * 0.92, 0, z], [w * 0.92, 0, z], [w, 0.25, z], [w, wl, z], [w, top, z]]
      : [[-w * flare, top, z], [-w, wl, z], [-w * 0.92, D * 0.2 + keel, z], [-w * 0.55, keel, z], [0, keel * 0.9, z], [w * 0.55, keel, z], [w * 0.92, D * 0.2 + keel, z], [w, wl, z], [w * flare, top, z]];
    // the stem: the bow ring squeezes to a raked edge
    if (i === 0 && !o.box) for (const p of ring) { p[0] *= 0.03; p[2] -= (top - p[1]) * 0.42; }
    st.push(ring);
    const lw = 1.006;
    low.push(o.box
      ? [[-w * lw, wl - 0.15, z], [-w * lw, 0.25, z], [-w * 0.92 * lw, -0.01, z], [w * 0.92 * lw, -0.01, z], [w * lw, 0.25, z], [w * lw, wl - 0.15, z]]
      : [[-w * lw, wl - 0.15, z], [-w * 0.92 * lw, D * 0.2 + keel, z], [-w * 0.55 * lw, keel - 0.01, z], [0, keel * 0.9 - 0.01, z], [w * 0.55 * lw, keel - 0.01, z], [w * 0.92 * lw, D * 0.2 + keel, z], [w * lw, wl - 0.15, z]]);
    if (i === 0 && !o.box) for (const p of low[i]) { p[0] *= 0.03; p[2] -= (D - p[1]) * 0.42 + 0.02; }
  }
  vb._wrap((mb) => loftRings(mb, st, { color: [1, 1, 1] }, [false, true]), P);
  vb.rings(low, { color: [0.42, 0.12, 0.08], rough: 0.7 }, [false, true]);
  // a black boot top band at the waterline
  for (const s of [-1, 1]) {
    const band = []; for (let i = 2; i <= n; i++) { const r = st[i]; const p = r[o.box ? (s < 0 ? 1 : 6) : (s < 0 ? 1 : 7)]; band.push([p[0] * 1.008, p[1] - 0.06, p[2]]); }
    vb.tube(band, 0.09, 4, { color: [0.06, 0.06, 0.06], rough: 0.6, detail: true });
  }
  // wooden or steel deck planking over the main deck, sheer included
  for (let i = 0; i < n; i++) {
    const a = st[i], b = st[i + 1], e = a.length - 1;
    vb._wrap((mb) => mb.quad([[a[0][0] * 0.99, a[0][1] + 0.02, a[0][2]], [b[0][0] * 0.99, b[0][1] + 0.02, b[0][2]], [b[e][0] * 0.99, b[e][1] + 0.02, b[e][2]], [a[e][0] * 0.99, a[e][1] + 0.02, a[e][2]]], [[0, 0], [0, 1], [1, 1], [1, 0]], { color: o.deckColor || [0.62, 0.55, 0.44] }, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]), { kind: VK.deck });
  }
  // guard rails and stanchions along the deck edge
  for (const s of [-1, 1]) {
    const rail = []; for (let i = 1; i <= n; i++) { const p = st[i][s < 0 ? 0 : st[i].length - 1]; rail.push([p[0] * 0.985, p[1] + 1.0, p[2]]); }
    vb.tube(rail, 0.035, 4, { kind: VK.steel, color: [0.6, 0.6, 0.58], detail: true });
    for (let i = 1; i <= n; i++) { const p = st[i][s < 0 ? 0 : st[i].length - 1]; vb.box([p[0] * 0.985, p[1] + 0.5, p[2]], [0.03, 0.5, 0.03], { kind: VK.steel, color: [0.6, 0.6, 0.58], detail: true }); }
  }
  return st;
}
// a deck mounted gun turret: a sloped armoured house on a barbette ring, o.n barrels on a separate pitching part
function vNavalTurret(w, d, h, r) {
  const P = { kind: VK.paint, py: 1.2 };
  const t = new VB();
  t.lathe([[r, -0.6], [r, 0.05], [r * 0.96, 0.12]], 22, { kind: VK.paint, py: -1 }, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  const tr = (z, ww, hh) => [[-ww, 0.05, z], [ww, 0.05, z], [ww * 0.86, hh, z], [-ww * 0.86, hh, z]];
  t.rings([tr(-d * 0.62, w * 0.72, h * 0.72), tr(-d * 0.35, w, h), tr(d * 0.55, w, h), tr(d * 0.62, w * 0.94, h * 0.95)], P);
  t.box([0, h + 0.03, d * 0.1], [w * 0.8, 0.04, d * 0.4], { kind: VK.steel, color: [0.3, 0.3, 0.29], detail: true });
  for (const s of [-1, 1]) t.cyl([s * w * 0.75, h * 0.85, d * 0.3], 0.18, 0.5, 8, { kind: VK.steel, color: [0.2, 0.2, 0.2] }, [0, Math.PI / 2, 0]);   // rangefinder ears
  t.box([0, h * 0.5, -d * 0.6], [w * 0.65, h * 0.38, 0.05], { kind: VK.steel, color: [0.22, 0.22, 0.22] });   // gun port shield
  return t;
}
function vNavalGuns(n, len, r, gap) {
  const g = new VB();
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * gap;
    g.cyl([x, 0, 0.1], r * 1.9, 1.0, 12, { kind: VK.paint, py: -1 });                                                     // breech sleeve
    g.lathe([[r * 1.55, 0], [r * 1.3, -len * 0.35], [r * 1.05, -len * 0.8], [r, -len], [r * 1.18, -len - 0.05], [r * 1.18, -len - 0.3], [r * 0.7, -len - 0.3]], 12, { kind: VK.paint, py: -1 }, [x, 0, -0.4]);
    g.lathe([[r * 1.6, -0.3], [r * 1.6, -1.2]], 12, { color: [0.1, 0.1, 0.1], rough: 0.7 }, [x, 0, -0.4]);              // canvas blast bag
  }
  return g;
}
// a quad anti-aircraft mount: a round tub, a seat and four barrels on a pitching cradle
function vAAMount() {
  const t = new VB(), P = { kind: VK.paint, py: -1 };
  t.lathe([[0.95, 0], [0.95, 0.75], [0.88, 0.78]], 16, P, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  t.box([0, 0.5, 0.2], [0.35, 0.35, 0.3], P);
  const g = new VB();
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.22; g.lathe([[0.06, 0], [0.045, -2.0], [0.07, -2.05], [0.07, -2.3], [0.04, -2.3]], 8, { kind: VK.steel, color: [0.16, 0.16, 0.15] }, [x, 0, -0.2]); }
  g.box([0, 0, 0.1], [0.5, 0.18, 0.4], P);
  return { t, g };
}
// a ship's mast with yards, a crow's nest and a radar screen
function vShipMast(vb, x, y, z, h) {
  const P = { kind: VK.paint, py: -1 };
  vb.tube([[x, y, z], [x, y + h, z + 0.3]], 0.22, 8, P);
  for (const s of [-1, 1]) vb.tube([[x + s * 1.6, y, z + 1.2], [x, y + h * 0.7, z + 0.2]], 0.1, 6, P);
  vb.tube([[x - 2.4, y + h * 0.75, z + 0.25], [x + 2.4, y + h * 0.75, z + 0.25]], 0.07, 6, P);
  vb.lathe([[0.7, 0], [0.75, 0.6], [0.7, 0.62]], 12, P, [x, y + h * 0.6, z + 0.15], [-Math.PI / 2, 0, 0]);
  vb.box([x, y + h + 0.4, z + 0.3], [1.1, 0.5, 0.05], { kind: VK.steel, color: [0.25, 0.25, 0.25], detail: true });
}

// ---------------------------------------------------------------- warships from one recipe: battleship and cruiser
// o: L, B, D (deck height), turrets [{ z, y, aft, superfire }], secondaries, aa, tower height, funnels
function vWarship(o) {
  const vb = new VB(), P = { kind: VK.paint, py: 1.6 };
  const { L, B, D } = o;
  vShipHull(vb, L, B, D, { sheer: o.sheer, wl: o.draft + 0.15 });
  // the citadel: a long armoured deckhouse amidships, then the tower bridge, the funnels and the after control
  const c0 = o.citadel[0], c1 = o.citadel[1], cw = B * 0.62, ch = o.houseH || 2.4;
  vb.bbox([0, D + ch / 2, (c0 + c1) / 2], [cw, ch / 2, (c1 - c0) / 2], 0.2, P);
  for (const s of [-1, 1]) for (let z = c0 + 2; z < c1 - 1; z += 2.4) vb.lathe([[0.16, 0], [0.16, 0.03]], 10, { kind: VK.darkglass, detail: true }, [s * cw * 1.002, D + ch * 0.6, z], [0, s * Math.PI / 2, 0]);
  const tz = o.towerZ, th = o.towerH;
  // the tower: stacked levels that step back, with bridge windows wrapping the front
  for (let i = 0; i < 4; i++) {
    const y0 = D + ch + i * th / 4, w = cw * (0.78 - i * 0.12), dz = 3.2 - i * 0.45;
    vb.bbox([0, y0 + th / 8, tz + i * 0.2], [w, th / 8, dz], 0.12, P);
    if (i === 2 || i === 3) for (let k = -4; k <= 4; k++) vb.box([k * w * 0.21, y0 + th / 8 + 0.15, tz + i * 0.2 - dz - 0.01], [w * 0.09, th / 26, 0.02], { kind: VK.darkglass, detail: true });
  }
  const topY = D + ch + th;
  vb.bbox([0, topY + 0.6, tz + 0.9], [1.6, 0.6, 1.6], 0.15, P);                                                   // main director
  for (const s of [-1, 1]) vb.cyl([s * 1.9, topY + 0.7, tz + 0.9], 0.22, 1.4, 8, { kind: VK.steel, color: [0.2, 0.2, 0.2] }, [0, Math.PI / 2, 0]);
  vShipMast(vb, 0, topY + 1.2, tz + 1.8, o.mastH || 8);
  // bridge wings
  for (const s of [-1, 1]) vb.box([s * (cw * 0.66 + 1.0), D + ch + th * 0.6, tz - 1.2], [1.1, 0.08, 0.9], P);
  // funnels with caps and a searchlight platform
  for (const fz of o.funnels) {
    vb.lathe([[1.5, 0], [1.55, o.funnelH * 0.6], [1.45, o.funnelH]], 18, { kind: VK.paint, py: -1 }, [0, D + ch, fz], [-Math.PI / 2, 0, 0], [1, 1.4, 1]);
    vb.lathe([[1.45, o.funnelH], [1.5, o.funnelH + 0.25], [1.1, o.funnelH + 0.3]], 18, { color: [0.07, 0.07, 0.07], rough: 0.8 }, [0, D + ch, fz], [-Math.PI / 2, 0, 0]);
    vb.lathe([[1.6, 0], [1.6, 0.2]], 18, { kind: VK.paint, py: -1 }, [0, D + ch + o.funnelH * 0.45, fz], [-Math.PI / 2, 0, 0]);
  }
  // the after control position and mainmast
  vb.bbox([0, D + ch + 1.2, c1 - 2.5], [cw * 0.55, 1.2, 2.0], 0.12, P);
  vShipMast(vb, 0, D + ch + 2.4, c1 - 2.0, (o.mastH || 8) * 0.7);
  // boats on chocks and a crane amidships
  for (const s of [-1, 1]) vb.lathe([[0.001, -2.2], [0.5, -1.6], [0.55, 0], [0.5, 1.6], [0.001, 2.2]], 10, { kind: VK.paint, py: -1, color: [0.88, 0.88, 0.84] }, [s * cw * 0.7, D + ch + 0.6, (c0 + c1) / 2 + 3]);
  vb.tube([[cw * 0.5, D + ch, (c0 + c1) / 2 + 6], [cw * 0.5, D + ch + 4.5, (c0 + c1) / 2 + 6], [cw * 1.4, D + ch + 3.2, (c0 + c1) / 2 + 6]], 0.12, 6, { kind: VK.paint, py: -1 });
  // hull number and the ensign roundel at the stern
  for (const s of [-1, 1]) vb.decal([s * B * 1.03, D * 0.75 + (o.sheer || D * 0.45) * 0.45, -L * 0.4], [s, 0, 0], [0, 1, 0], [3.2, 2.2], 100 + o.hullNo);
  vb.decal([0, D * 0.75, L / 2 * 0.985], [0, 0, 1], [0, 1, 0], [1.8, 1.8], 1);
  // anchors and hawse pipes at the bow
  for (const s of [-1, 1]) { vb.cyl([s * B * 0.62, D * 1.1, -L * 0.42], 0.28, 0.3, 10, { color: [0.08, 0.08, 0.08] }, [0, Math.PI / 2, 0]); vb.box([s * B * 0.66, D * 0.95, -L * 0.42], [0.06, 0.55, 0.35], { kind: VK.steel, color: [0.15, 0.15, 0.15] }); }
  // turrets and their guns as separate moving parts
  const parts = {}, decks = [];
  o.turrets.forEach((t, i) => {
    const id = 'T' + i;
    const by = D + (t.superfire ? 1.8 : 0);
    if (t.superfire) vb.lathe([[o.tR * 1.05, 0], [o.tR * 1.05, 1.8]], 22, P, [0, D, t.z], [-Math.PI / 2, 0, 0]);
    parts[id] = { vb: vNavalTurret(o.tW, o.tD, o.tH, o.tR), at: [0, by + 0.6, t.z] };
    parts['G' + i] = { vb: vNavalGuns(o.guns, o.gunLen, o.gunR, o.gunGap), at: [0, o.tH * 0.55, -o.tD * 0.45], parent: id };
    decks.push({ x0: -o.tW, x1: o.tW, z0: t.z - o.tD * 0.62, z1: t.z + o.tD * 0.62, y: by + 0.6 + o.tH, wall: true });
  });
  (o.secondaries || []).forEach((s, i) => {
    parts['S' + i] = { vb: vNavalTurret(0.95, 1.5, 1.0, 1.1), at: [s[0], D + ch + 0.05, s[1]] };
    parts['SG' + i] = { vb: vNavalGuns(2, 3.2, 0.09, 0.42), at: [0, 0.55, -0.7], parent: 'S' + i };
  });
  (o.aa || []).forEach((a, i) => { const m = vAAMount(); parts['A' + i] = { vb: m.t, at: [a[0], a[2], a[1]] }; parts['AG' + i] = { vb: m.g, at: [0, 0.75, 0], parent: 'A' + i }; });
  // walkable decks: the main deck and the deckhouse roof; the tower is a wall
  decks.push({ x0: -B * 0.95, x1: B * 0.95, z0: -L * 0.36, z1: L * 0.47, y: D + 0.02 });
  decks.push({ x0: -cw, x1: cw, z0: c0, z1: c1, y: D + ch, wall: true });
  decks.push({ x0: -cw * 0.78, x1: cw * 0.78, z0: tz - 3.2, z1: tz + 3.2, y: D + ch + th, wall: true });
  return { vb, hull: { len: L, beam: B * 2, draft: o.draft, deckY: D }, parts, decks };
}
const BS_P = {
  L: 84, B: 6.0, D: 6.2, draft: 2.8, sheer: 2.4, citadel: [-10, 14], houseH: 2.6, towerZ: -6.5, towerH: 9, mastH: 9,
  funnels: [3.5, 8.5], funnelH: 6, hullNo: 61,
  turrets: [{ z: -28 }, { z: -19, superfire: true }, { z: 26 }], tW: 3.6, tD: 5.0, tH: 2.4, tR: 3.8, guns: 3, gunLen: 11, gunR: 0.3, gunGap: 1.25,
  secondaries: [[-4.4, -4], [4.4, -4], [-4.4, 6], [4.4, 6]],
  aa: [[-3.2, 11.5, 9.1], [3.2, 11.5, 9.1], [-2.6, -12, 9.1], [2.6, -12, 9.1]],
};
const CR_P = {
  L: 58, B: 4.0, D: 4.6, draft: 1.9, sheer: 1.8, citadel: [-6, 9], houseH: 2.0, towerZ: -3.8, towerH: 6.5, mastH: 7,
  funnels: [2.5, 6.0], funnelH: 4.5, hullNo: 38,
  turrets: [{ z: -18 }, { z: -12.5, superfire: true }, { z: 17 }], tW: 2.1, tD: 3.0, tH: 1.5, tR: 2.3, guns: 2, gunLen: 6.5, gunR: 0.17, gunGap: 0.8,
  aa: [[-2.2, 7.5, 6.7], [2.2, 7.5, 6.7]],
};
// the captain's eye stands just forward of the tower top, over the bow and the forward turrets
const WARSHIP_EYE = (o) => [0, o.D + o.houseH + o.towerH + 3.0, o.towerZ - 3.1];
VModels.battleship = () => vWarship(BS_P);
VModels.cruiser = () => vWarship(CR_P);

// ---------------------------------------------------------------- aircraft carrier
// the flight deck runs bow to stern on a hangar over the hull, the island sits to starboard; an elevator sinks to
// the hangar, arrestor wires cross the after deck and a catapult track runs up the bow
const CARRIER_FD = 11.2;   // flight deck top, in the ship's frame
VModels.carrier = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.6 };
  const L = 104, B = 7.2, D = 5.0, FD = CARRIER_FD;
  vShipHull(vb, L, B, D, { sheer: 1.6, wl: 2.95 });
  // the hangar: an enclosed box over the hull, open roller doors at the sides
  vb.bbox([0, D + (FD - D) / 2 - 0.2, 4], [B * 0.95, (FD - D) / 2 - 0.2, 44], 0.2, P);
  for (const s of [-1, 1]) for (let z = -34; z <= 38; z += 12) vb.box([s * B * 0.952, D + 2.6, z], [0.03, 1.9, 4.4], { color: [0.18, 0.19, 0.2], rough: 0.7 });
  // the flight deck slab overhanging the hull, with sponsons underneath
  const fx0 = -12.5, fx1 = 11, fz0 = -60, fz1 = 54;
  vb.box([(fx0 + fx1) / 2, FD - 0.25, (fz0 + fz1) / 2], [(fx1 - fx0) / 2, 0.25, (fz1 - fz0) / 2], { kind: VK.deck, color: [0.32, 0.33, 0.33] });
  // a rounded bow ramp down and the round down at the stern
  vb.box([(fx0 + fx1) / 2, FD - 0.75, fz0 + 0.5], [(fx1 - fx0) / 2 * 0.9, 0.5, 0.5], P);
  for (const z of [-52, -38, -22, -6, 10, 26, 42]) for (const s of [-1, 1]) vb.tube([[s * B * 0.9, D, z], [s < 0 ? fx0 + 1 : fx1 - 1, FD - 0.5, z]], 0.18, 6, { kind: VK.paint, py: -1 });
  // deck markings: centreline, edge lines, landing aim, hull number at the bow
  const W = { color: [0.88, 0.86, 0.8], rough: 0.6, detail: true }, Y = { color: [0.9, 0.75, 0.15], rough: 0.6, detail: true };
  for (let z = fz0 + 4; z < fz1 - 2; z += 6) vb.box([-0.75, FD + 0.01, z], [0.18, 0.01, 2.0], W);
  for (const x of [fx0 + 0.5, fx1 - 0.5]) vb.box([x, FD + 0.01, (fz0 + fz1) / 2], [0.12, 0.01, (fz1 - fz0) / 2 - 1], W);
  for (const z of [36, 40, 44]) vb.box([-0.75, FD + 0.01, z], [6.5, 0.01, 0.1], Y);
  vb.decal([-0.75, FD + 0.02, fz0 + 12], [0, 1, 0], [0, 0, 1], [7, 5.5], 100 + 9);
  // arrestor wires on little sheaves
  for (const z of [34, 38, 42, 46]) { vb.tube([[-8, FD + 0.08, z], [6.5, FD + 0.08, z]], 0.04, 4, { kind: VK.steel, color: [0.2, 0.2, 0.2], detail: true }); for (const x of [-8, 6.5]) vb.box([x, FD + 0.1, z], [0.12, 0.1, 0.12], { kind: VK.steel, color: [0.4, 0.4, 0.4], detail: true }); }
  // catapult track up the bow
  vb.box([-3.5, FD + 0.01, fz0 + 22], [0.12, 0.01, 18], { kind: VK.steel, color: [0.18, 0.18, 0.18], detail: true });
  // the island: a tall narrow block to starboard with an enclosed bridge, a big funnel and a lattice mast
  const ix = 8.6, iz0 = -8, iz1 = 12;
  vb.bbox([ix, FD + 3.6, (iz0 + iz1) / 2], [1.6, 3.6, (iz1 - iz0) / 2], 0.15, P);
  for (const sx of [-1, 1]) for (let lv = 0; lv < 3; lv++) for (let k = 0; k < 6; k++) vb.box([ix + sx * 1.61, FD + 1.6 + lv * 2.1, iz0 + 2 + k * 3], [0.02, 0.28, 0.45], { kind: VK.darkglass, detail: true });
  // the navigating bridge: a wider block with windows all round, a bridge wing each side
  vb.bbox([ix, FD + 8.2, iz0 + 6], [2.0, 1.0, 5.5], 0.12, P);
  for (const sx of [-1, 1]) for (let k = -6; k <= 6; k++) vb.box([ix + sx * 2.01, FD + 8.35, iz0 + 6 + k * 0.8], [0.02, 0.35, 0.32], { kind: VK.darkglass, detail: true });
  for (let k = -2; k <= 2; k++) vb.box([ix + k * 0.7, FD + 8.35, iz0 + 0.49], [0.3, 0.35, 0.02], { kind: VK.darkglass, detail: true });
  vb.box([ix - 2.6, FD + 7.3, iz0 + 1.2], [0.7, 0.06, 0.9], P);
  vb.bbox([ix, FD + 9.6, iz0 + 6.5], [1.5, 0.4, 3.8], 0.1, P);
  vb.box([ix, FD + 10.1, iz0 + 5], [1.7, 0.06, 2.2], P);                                                        // flag deck
  vb.lathe([[1.7, 0], [1.8, 3.6], [1.6, 6.6]], 16, { kind: VK.paint, py: -1 }, [ix + 0.2, FD + 7.2, iz1 - 3.5], [-Math.PI / 2 + 0.12, 0, 0]);
  vb.lathe([[1.6, 6.6], [1.2, 6.8]], 16, { color: [0.06, 0.06, 0.06] }, [ix + 0.2, FD + 7.2, iz1 - 3.5], [-Math.PI / 2 + 0.12, 0, 0]);
  vShipMast(vb, ix, FD + 10.0, iz0 + 7, 10);
  vb.box([ix, FD + 17.5, iz0 + 7.3], [1.8, 0.9, 0.06], { kind: VK.steel, color: [0.24, 0.24, 0.24], detail: true });   // search radar screen
  vb.box([ix, FD + 13.6, iz0 + 7.2], [1.0, 0.06, 1.0], P);                                                       // mast platform
  vb.decal([ix - 1.62, FD + 4.4, (iz0 + iz1) / 2], [-1, 0, 0], [0, 1, 0], [3.4, 2.4], 100 + 9);
  vb.decal([0, D * 0.75, L / 2 * 0.985], [0, 0, 1], [0, 1, 0], [2.2, 2.2], 1);
  for (const s of [-1, 1]) vb.decal([s * B * 1.03, D * 0.8 + 0.6, -L * 0.42], [s, 0, 0], [0, 1, 0], [3.6, 2.4], 100 + 9);
  // the elevator platform (a part, so it can sink) and its well
  const elev = new VB();
  elev.box([0, -0.25, 0], [5.2, 0.25, 5.2], { kind: VK.deck, color: [0.29, 0.3, 0.3] });
  for (const s of [-1, 1]) elev.box([s * 5.1, 0.01, 0], [0.1, 0.01, 5.0], Y);
  // anti-aircraft galleries along both edges: quad mounts on sponsons
  const parts = { elev: { vb: elev, at: [-3.5, FD, 22] } };
  const aaPos = [[-12.2, -40], [-12.2, -14], [-12.2, 30], [10.8, -40], [10.8, 32]];
  aaPos.forEach(([x, z], i) => {
    vb.box([x, FD - 0.9, z], [1.4, 0.2, 1.6], P);
    const m = vAAMount(); parts['A' + i] = { vb: m.t, at: [x, FD - 0.7, z] }; parts['AG' + i] = { vb: m.g, at: [0, 0.75, 0], parent: 'A' + i };
  });
  // the flight deck in four pieces round the elevator well, the elevator itself (its top drops with the platform)
  // and the island as a wall
  const ex0 = -8.7, ex1 = 1.7, ez0 = 16.8, ez1 = 27.2;
  const decks = [
    { x0: fx0, x1: fx1, z0: fz0, z1: ez0, y: FD }, { x0: fx0, x1: fx1, z0: ez1, z1: fz1, y: FD },
    { x0: fx0, x1: ex0, z0: ez0, z1: ez1, y: FD }, { x0: ex1, x1: fx1, z0: ez0, z1: ez1, y: FD },
    { x0: ex0, x1: ex1, z0: ez0, z1: ez1, y: FD, yFn: (s) => -(s.state.elevT || 0) * (FD - D - 1.0) },
    { x0: ix - 1.6, x1: ix + 1.6, z0: iz0, z1: iz1, y: FD + 7.2, wall: true, yb: FD - 0.5 },
    { x0: -B * 0.9, x1: B * 0.9, z0: ez0, z1: ez1, y: D + 1.0 + 0.02 },
  ];
  return { vb, hull: { len: L, beam: B * 2, draft: 2.8, deckY: D }, parts, decks };
};

// ---------------------------------------------------------------- motor torpedo boat
VModels.ptboat = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.8 };
  const L = 16, B = 1.9, D = 1.9;
  vShipHull(vb, L, B, D, { sheer: 0.4, wl: 0.7, n: 12, deckColor: [0.45, 0.43, 0.4] });
  vb.bbox([0, D + 0.7, -1.5], [1.1, 0.7, 2.0], 0.12, P);                                                   // chart house
  vb.glassQuad([[-0.95, D + 0.95, -3.52], [0.95, D + 0.95, -3.52], [0.85, D + 1.35, -3.3], [-0.85, D + 1.35, -3.3]], [0.5, 0.55, 0.58], 0.25);
  vb.bbox([0, D + 1.65, -0.8], [0.7, 0.25, 0.7], 0.08, P);
  vb.tube([[0, D + 1.9, -0.6], [0, D + 4.6, -0.4]], 0.06, 6, { kind: VK.paint, py: -1 });
  vb.box([0, D + 4.2, -0.45], [0.6, 0.04, 0.04], { kind: VK.paint, py: -1 });
  // four torpedo tubes on the deck edges
  for (const s of [-1, 1]) for (const z of [0.5, 4.0]) { vb.cyl([s * 1.45, D + 0.35, z], 0.28, 4.6, 12, { kind: VK.paint, py: -1 }); vb.cyl([s * 1.45, D + 0.35, z - 2.35], 0.3, 0.12, 12, { color: [0.1, 0.1, 0.1] }); }
  for (const s of [-1, 1]) vb.decal([s * B * 1.02, D * 0.7, -5.5], [s, 0, 0], [0, 1, 0], [1.6, 1.1], 100 + 23);
  // twin gun tubs aft and a cannon on the foredeck (moving parts)
  const tub = () => { const t = new VB(); t.lathe([[0.6, 0], [0.6, 0.8], [0.55, 0.82]], 14, P, [0, 0, 0], [-Math.PI / 2, 0, 0]); return t; };
  const twin = () => { const g = new VB(); for (const s of [-1, 1]) g.lathe([[0.05, 0], [0.04, -1.5], [0.06, -1.55]], 8, { kind: VK.steel, color: [0.15, 0.15, 0.14] }, [s * 0.15, 0, 0]); g.box([0, 0, 0.15], [0.25, 0.15, 0.25], P); return g; };
  const fwd = new VB(); fwd.lathe([[0.45, 0], [0.45, 0.3]], 12, P, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  const fg = new VB(); fg.lathe([[0.08, 0], [0.065, -2.2], [0.09, -2.25]], 10, { kind: VK.steel, color: [0.15, 0.15, 0.14] }); fg.box([0, 0, 0.15], [0.2, 0.2, 0.35], P); fg.box([0, 0.15, -0.1], [0.45, 0.3, 0.03], P);
  return {
    vb, hull: { len: L, beam: B * 2, draft: 0.6, deckY: D },
    parts: { tubL: { vb: tub(), at: [-0.9, D, 1.6] }, gunL: { vb: twin(), at: [0, 0.7, 0], parent: 'tubL' }, tubR: { vb: tub(), at: [0.9, D, 1.6] }, gunR: { vb: twin(), at: [0, 0.7, 0], parent: 'tubR' }, fwdT: { vb: fwd, at: [0, D, -5.2] }, fwdG: { vb: fg, at: [0, 0.55, 0], parent: 'fwdT' } },
    decks: [{ x0: -B * 0.9, x1: B * 0.9, z0: -L * 0.42, z1: L * 0.46, y: D + 0.02 }, { x0: -1.1, x1: 1.1, z0: -3.5, z1: 0.5, y: D + 1.4, wall: true }],
  };
};

// ---------------------------------------------------------------- tank landing craft: a well deck, a bow ramp and a wheelhouse aft
VModels.tanklander = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.0 };
  const L = 26, B = 4.4, D = 2.2, W = 3.4;
  vShipHull(vb, L, B, D, { box: true, wl: 1.0, n: 10, deckColor: [0.42, 0.41, 0.38] });
  // high side walls round the well deck and the wheelhouse aft
  for (const s of [-1, 1]) { vb.box([s * (W + 0.5), D + 1.1, -2], [0.5, 1.1, 10.5], P); for (let z = -11; z <= 8; z += 2.5) vb.box([s * (W + 1.02), D + 1.1, z], [0.03, 1.05, 0.1], { kind: VK.paint, py: -1, detail: true }); }
  vb.bbox([0, D + 1.6, 10.6], [B * 0.95, 1.6, 2.2], 0.15, P);
  vb.bbox([1.6, D + 4.0, 10.8], [1.6, 0.8, 1.4], 0.1, P);
  for (let k = -2; k <= 2; k++) vb.box([1.6 + k * 0.55, D + 4.1, 9.39], [0.22, 0.3, 0.02], { kind: VK.darkglass, detail: true });
  vb.tube([[1.6, D + 4.8, 11], [1.6, D + 8.5, 11.2]], 0.08, 6, { kind: VK.paint, py: -1 });
  { // bridge wings with rails, a crosstree and lamp on the mast, a funnel, ventilators, rafts, a coaming along the walls
    const st = { kind: VK.steel, color: [0.3, 0.31, 0.3] };
    vb.box([1.6, D + 3.22, 9.9], [3.2, 0.05, 0.5], P);
    for (const s2 of [-1, 1]) vb.tube([[1.6 + s2 * 3.2, D + 3.25, 9.45], [1.6 + s2 * 3.2, D + 3.75, 9.45], [1.6 + s2 * 3.2, D + 3.75, 10.35]], 0.03, 5, st);
    vb.tube([[-1.6, D + 3.75, 9.45], [4.8, D + 3.75, 9.45]], 0.03, 5, st);
    vb.box([1.6, D + 7.4, 11.15], [0.9, 0.04, 0.06], P);
    vb.lathe([[0.001, 0], [0.09, 0.03], [0.07, 0.16], [0.001, 0.18]], 8, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 3 }, [1.6, D + 8.5, 11.2], [-Math.PI / 2, 0, 0]);
    vb.lathe([[0.55, 0], [0.55, 1.5], [0.5, 1.6], [0.001, 1.6]], 14, P, [-1.7, D + 3.2, 11.4], [-Math.PI / 2, 0, 0]);
    vb.lathe([[0.4, 1.6], [0.42, 1.68]], 14, { kind: VK.exhaust }, [-1.7, D + 3.2, 11.4], [-Math.PI / 2, 0, 0]);
    for (const x of [-3.2, 3.6]) { vb.cyl([x, D + 3.6, 12.3], 0.14, 0.8, 10, st, [Math.PI / 2, 0, 0]); vb.lathe([[0.14, 0], [0.3, 0.2], [0.32, 0.45], [0.001, 0.5]], 12, st, [x, D + 4.0, 12.3], [0, Math.PI, 0]); }
    for (const s2 of [-1, 1]) {
      vb.tube([[s2 * (W + 0.5), D + 2.24, -12.4], [s2 * (W + 0.5), D + 2.24, 8.4]], 0.07, 6, P);
      for (const z of [-6, 2]) { vb.bbox([s2 * (W + 1.12), D + 1.4, z], [0.12, 0.35, 1.1], 0.06, { kind: VK.plain, color: [0.28, 0.3, 0.26], rough: 0.8 }); vb.tube([[s2 * (W + 1.24), D + 1.4, z - 1.0], [s2 * (W + 1.24), D + 1.4, z + 1.0]], 0.03, 5, { kind: VK.plain, color: [0.9, 0.45, 0.15], rough: 0.6 }); }
    }
  }
  for (const s of [-1, 1]) vb.decal([s * B * 1.01, D * 0.6, 0], [s, 0, 0], [0, 1, 0], [2.4, 1.6], 100 + 14);
  // the ramp: a part hinged at the bow, ribbed so tracks grip
  const ramp = new VB();
  ramp.box([0, 1.2, 0.06], [W * 0.98, 1.2, 0.08], P);
  for (let i = 0; i < 7; i++) ramp.box([0, 0.2 + i * 0.32, -0.04], [W * 0.95, 0.03, 0.05], { kind: VK.steel, color: [0.3, 0.3, 0.29], detail: true });
  const mg = new VB(); mg.box([0, 0, 0], [0.15, 0.12, 0.5], { kind: VK.steel, color: [0.15, 0.15, 0.14] }); mg.lathe([[0.03, 0], [0.025, -1.2]], 8, { kind: VK.steel, color: [0.12, 0.12, 0.11] }, [0, 0.03, -0.4]);
  const rampLen = 2.4;
  return {
    vb, hull: { len: L, beam: B * 2, draft: 0.9, deckY: D, box: true },
    parts: { ramp: { vb: ramp, at: [0, D * 0.15, -12.6] }, sternGun: { vb: mg, at: [-1.6, D + 3.4, 9.0] } },
    decks: [
      { x0: -W, x1: W, z0: -12.5, z1: 8.4, y: D * 0.15 + 0.12, clampX: true },
      // the lowered ramp slopes from the bow down to the beach (or the water)
      { x0: -W, x1: W, z0: -12.6 - rampLen - 0.2, z1: -12.5, y: D * 0.15 - 1.6, y1: D * 0.15 + 0.12, when: (s) => s.state.rampT > 0.85, clampX: true },
      { x0: -B * 0.95, x1: B * 0.95, z0: 8.4, z1: 12.8, y: D + 3.2, wall: true },
    ],
  };
};

// ---------------------------------------------------------------- definitions
const NAVAL_SHELL = (part, label, extra) => Object.assign({ name: 'main', label, kind: 'shell', part }, extra);
// the main battery: one gunner traverses all turrets together, a salvo fires every barrel; shells arc and dig craters
function vMainBattery(nT, nG, gap, len, opt) {
  const muzzles = [];
  for (let i = 0; i < nT; i++) for (let g = 0; g < nG; g++) muzzles.push([(g - (nG - 1) / 2) * gap, 0, -0.4 - len - 0.3, 'G' + i]);
  return { name: 'main', label: opt.label, kind: 'shell', salvo: true, rate: opt.rate, speed: opt.speed, dmg: opt.dmg, power: opt.power, spread: 0.006, muzzles, recoil: opt.recoil || 0, caliber: 5 };
}
const TURRET_LINKS = (n, from, aftFrom) => Array.from({ length: n - 1 }, (_, k) => { const i = k + 1; return { yaw: 'T' + i, pitch: 'G' + i, yawOffset: i >= aftFrom ? Math.PI : 0, yawLimit: 2.5 }; });
VEH.define('battleship', { name: 'Ironhold battleship', blurb: 'nine big guns, secondaries, AA', cat: 'sea', model: VModels.battleship, phys: 'boat', mass: 1.8e6, health: 26000, armor: 0.3, power: 6.5e6, vmax: 9.5, turn: 0.07, bank: 0.02, keel: 2.8, hullDrag: 0.08, sound: 'boat', idleHz: 9, topHz: 26, loud: 2.6, hearDist: 1100, engine: [0, 6, 6], lampPos: [0, 18, -9], paint: NAVY_GREY, wear: 0.35, dirt: 0.15, ram: 5, ramSpeed: 1.5, com: [0, 3.2, 0], closed: true, wreckPower: 9, probeCount: 90, naval: true,
  seats: [
    { role: 'captain and main battery', eye: WARSHIP_EYE(BS_P), camDist: 95, aimCam: true, turret: { yaw: 'T0', pitch: 'G0', rate: 0.35, minPitch: -0.05, maxPitch: 0.75, yawLimit: 2.5, links: TURRET_LINKS(3, 0, 2) },
      weapons: [vMainBattery(3, 3, BS_P.gunGap, BS_P.gunLen, { label: '9 heavy guns, salvo', rate: 0.14, speed: 300, dmg: 900, power: 4.5, recoil: 4000 })] },
    { role: 'secondary battery', eye: WARSHIP_EYE(BS_P), camDist: 60, aimCam: true, turret: { yaw: 'S0', pitch: 'SG0', rate: 0.8, minPitch: -0.08, maxPitch: 0.7, links: [{ yaw: 'S1', pitch: 'SG1' }, { yaw: 'S2', pitch: 'SG2' }, { yaw: 'S3', pitch: 'SG3' }] },
      weapons: [{ name: 'sec', label: 'twin 130 mm', kind: 'shell', rate: 1.2, speed: 520, dmg: 260, power: 2.2, muzzles: [[-0.21, 0, -3.8, 'SG0'], [0.21, 0, -3.8, 'SG1'], [-0.21, 0, -3.8, 'SG2'], [0.21, 0, -3.8, 'SG3']], caliber: 3 }] },
    { role: 'AA gunner fore', eye: [2.6, 10.7, -10.6], camDist: 40, aimCam: true, turret: { yaw: 'A2', pitch: 'AG2', rate: 2.6, minPitch: -0.1, maxPitch: 1.45, links: [{ yaw: 'A3', pitch: 'AG3' }] },
      weapons: [{ name: 'aa', label: 'quad 40 mm', kind: 'shell', rate: 6, speed: 820, dmg: 40, power: 0.5, spread: 0.01, muzzles: [[-0.33, 0, -2.4, 'AG2'], [0.33, 0, -2.4, 'AG3'], [-0.11, 0, -2.4, 'AG2'], [0.11, 0, -2.4, 'AG3']], caliber: 1.5 }] },
    { role: 'AA gunner aft', eye: [3.2, 10.7, 12.9], camDist: 40, aimCam: true, turret: { yaw: 'A0', pitch: 'AG0', rate: 2.6, minPitch: -0.1, maxPitch: 1.45, links: [{ yaw: 'A1', pitch: 'AG1' }] },
      weapons: [{ name: 'aa', label: 'quad 40 mm', kind: 'shell', rate: 6, speed: 820, dmg: 40, power: 0.5, spread: 0.01, muzzles: [[-0.33, 0, -2.4, 'AG0'], [0.33, 0, -2.4, 'AG1'], [-0.11, 0, -2.4, 'AG0'], [0.11, 0, -2.4, 'AG1']], caliber: 1.5 }] },
  ],
  cam: { dist: 95, height: 22 } });
VEH.define('cruiser', { name: 'Corsair light cruiser', blurb: 'six guns, fast, AA', cat: 'sea', model: VModels.cruiser, phys: 'boat', mass: 6.5e5, health: 12000, armor: 0.42, power: 3.2e6, vmax: 12, turn: 0.09, bank: 0.03, keel: 2.7, hullDrag: 0.09, sound: 'boat', idleHz: 10, topHz: 30, loud: 2.2, hearDist: 900, engine: [0, 5, 4], lampPos: [0, 14, -5.6], paint: NAVY_DARK, wear: 0.35, dirt: 0.15, ram: 4, ramSpeed: 1.8, com: [0, 2.0, 0], closed: true, wreckPower: 7, probeCount: 80, naval: true,
  seats: [
    { role: 'captain and main battery', eye: WARSHIP_EYE(CR_P), camDist: 70, aimCam: true, turret: { yaw: 'T0', pitch: 'G0', rate: 0.5, minPitch: -0.06, maxPitch: 0.7, yawLimit: 2.5, links: TURRET_LINKS(3, 0, 2) },
      weapons: [vMainBattery(3, 2, CR_P.gunGap, CR_P.gunLen, { label: '6 guns, salvo', rate: 0.25, speed: 340, dmg: 480, power: 3.2, recoil: 1800 })] },
    { role: 'AA gunner', eye: [2.7, 8.9, 8.9], camDist: 35, aimCam: true, turret: { yaw: 'A0', pitch: 'AG0', rate: 2.6, minPitch: -0.1, maxPitch: 1.45, links: [{ yaw: 'A1', pitch: 'AG1' }] },
      weapons: [{ name: 'aa', label: 'quad 40 mm', kind: 'shell', rate: 6, speed: 820, dmg: 40, power: 0.5, spread: 0.01, muzzles: [[-0.33, 0, -2.4, 'AG0'], [0.33, 0, -2.4, 'AG1']], caliber: 1.5 }] },
  ],
  cam: { dist: 70, height: 16 } });
const AA_SEAT = (role, a, b, eye) => ({ role, eye, camDist: 45, aimCam: true, turret: { yaw: 'A' + a, pitch: 'AG' + a, rate: 2.6, minPitch: -0.1, maxPitch: 1.45, links: [{ yaw: 'A' + b, pitch: 'AG' + b }] },
  weapons: [{ name: 'aa', label: 'quad 40 mm', kind: 'shell', rate: 6, speed: 820, dmg: 40, power: 0.5, spread: 0.01, muzzles: [[-0.33, 0, -2.4, 'AG' + a], [0.33, 0, -2.4, 'AG' + b], [-0.11, 0, -2.4, 'AG' + a], [0.11, 0, -2.4, 'AG' + b]], caliber: 1.5 }] });
VEH.define('carrier', { name: 'Albatross aircraft carrier', blurb: 'a flight deck: planes take off and land', cat: 'sea', model: VModels.carrier, phys: 'boat', mass: 2.2e6, health: 24000, armor: 0.4, power: 7e6, vmax: 10, turn: 0.06, bank: 0.015, keel: 2.8, hullDrag: 0.08, sound: 'boat', idleHz: 9, topHz: 26, loud: 2.5, hearDist: 1100, engine: [0, 6, 8], lampPos: [8.6, 20, -2], paint: NAVY_GREY, wear: 0.3, dirt: 0.15, ram: 5, ramSpeed: 1.5, com: [0, 3.4, 0], closed: true, wreckPower: 9, probeCount: 100, naval: true, carrier: true,
  seats: [
    { role: 'captain', eye: [7.6, CARRIER_FD + 8.9, -8.8], camDist: 120, aimCam: true },
    AA_SEAT('AA gunner port', 0, 1, [-11.5, CARRIER_FD + 1.2, -27]),
    AA_SEAT('AA gunner starboard', 3, 4, [10.5, CARRIER_FD + 1.2, -4]),
  ],
  cam: { dist: 120, height: 30 } });
VEH.define('ptboat', { name: 'Vesper torpedo boat', blurb: 'very fast, four torpedoes', cat: 'sea', model: VModels.ptboat, phys: 'boat', mass: 38000, health: 1500, armor: 0.85, power: 4.2e5, vmax: 20, turn: 0.5, bank: 0.18, plane: 0.3, keel: 2.2, hullDrag: 0.1, sound: 'boat', idleHz: 22, topHz: 80, loud: 1.8, engine: [0, 2.2, 5], exhaust: [0, 1.4, 8.0], lampPos: [0, 3.5, -3.5], paint: [[0.26, 0.33, 0.3], [0.23, 0.29, 0.27], [0.2, 0.25, 0.23]], wear: 0.35, dirt: 0.15, ram: 2, ramSpeed: 3, com: [0, 1.0, 0.5], closed: true, wreckPower: 4, naval: true,
  seats: [
    { role: 'skipper', eye: [0, 4.1, -1.2], camDist: 22, aimCam: true, turret: { yaw: 'fwdT', pitch: 'fwdG', rate: 2, minPitch: -0.15, maxPitch: 0.5 },
      weapons: [{ name: 'cannon', label: '37 mm', kind: 'shell', rate: 2.2, speed: 700, dmg: 80, power: 0.9, part: 'fwdG', muzzles: [[0, 0, -2.3]], caliber: 1.8 }, { name: 'torpedo', label: 'Torpedoes', kind: 'torpedo', button: 2, rate: 0.7, speed: 16, dmg: 900, power: 3.4, ammo: 4, muzzles: [[-1.45, 1.6, -2.6], [1.45, 1.6, -2.6], [-1.45, 1.6, -2.6], [1.45, 1.6, -2.6]] }] },
    { role: 'gunner port', eye: [-0.9, 3.9, 2.2], camDist: 18, turret: { yaw: 'tubL', pitch: 'gunL', rate: 3, minPitch: -0.2, maxPitch: 1.3 }, weapons: [MG('gunL', [0, 0, -1.55], { label: 'twin heavy MG', rate: 14, muzzles: [[-0.15, 0, -1.55], [0.15, 0, -1.55]] })] },
    { role: 'gunner starboard', eye: [0.9, 3.9, 2.2], camDist: 18, turret: { yaw: 'tubR', pitch: 'gunR', rate: 3, minPitch: -0.2, maxPitch: 1.3 }, weapons: [MG('gunR', [0, 0, -1.55], { label: 'twin heavy MG', rate: 14, muzzles: [[-0.15, 0, -1.55], [0.15, 0, -1.55]] })] },
  ],
  cam: { dist: 22, height: 6 } });
VEH.define('tanklander', { name: 'Breaker tank landing craft', blurb: 'R lowers the ramp: drive a tank on and off', cat: 'sea', model: VModels.tanklander, phys: 'boat', mass: 1.3e5, health: 3200, armor: 0.7, power: 6.5e5, vmax: 7, turn: 0.22, keel: 2.4, hullDrag: 0.2, sound: 'boat', idleHz: 14, topHz: 40, loud: 1.6, engine: [0, 3, 10], exhaust: [1.6, 6, 12], lampPos: [1.6, 6.5, 9.4], paint: [[0.42, 0.45, 0.4], [0.38, 0.41, 0.36], [0.33, 0.36, 0.32]], wear: 0.45, dirt: 0.25, ram: 2, ramSpeed: 2.5, com: [0, 0.9, 1], closed: true, wreckPower: 4, naval: true, beachable: true,
  seats: [
    { role: 'coxswain', eye: [1.6, 7.6, 10.4], camDist: 30 },
    { role: 'stern gunner', eye: [-1.6, 6.4, 10.0], camDist: 22, turret: { yaw: 'sternGun', pitch: 'sternGun', rate: 3, minPitch: -0.3, maxPitch: 0.9 }, weapons: [MG('sternGun', [0, 0.03, -1.6], { label: 'heavy MG', rate: 9, speed: 880, dmg: 14 })] },
  ].concat([0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ role: 'infantry', eye: [(i % 2 ? 1.6 : -1.6), 2.4, -9 + Math.floor(i / 2) * 2.2], figure: [(i % 2 ? 1.6 : -1.6), 0.45, -9 + Math.floor(i / 2) * 2.2], camDist: 30 }))),
  cam: { dist: 30, height: 9 } });
// the small landing craft carries infantry over its ramp too
if (VEH.types.landingcraft) VEH.types.landingcraft.decks = [{ x0: -1.4, x1: 1.4, z0: -3.4, z1: 4.4, y: 0.74, clampX: true }, { x0: -1.4, x1: 1.4, z0: -5.8, z1: -3.4, y: -0.6, y1: 0.74, when: (s) => s.state.rampT > 0.85 }];
// the destroyer gets a walkable deck as well
if (VEH.types.destroyer) VEH.types.destroyer.decks = [{ x0: -2.9, x1: 2.9, z0: -18, z1: 22, y: 2.62 }, { x0: -2.2, x1: 2.2, z0: -9.5, z1: -3.5, y: 5.4, wall: true }, { x0: -1.8, x1: 1.8, z0: 0, z1: 9, y: 4.8, wall: true }];

// ---------------------------------------------------------------- carrier operations: planes on deck, launch, catapult and arrestor
Object.assign(VEH, {
  // a plane parked on the carrier's deck at a spot in the ship's frame, facing the bow
  carrierPlane(ship, type, lx, lz, team) {
    if (!this.types[type]) return null;
    this.model(type);
    const def = this.types[type];
    const p = ship.toWorld(V3(lx, CARRIER_FD + def.spawnY + 0.05, lz));
    const pl = this.spawn(type, [p.x, p.y, p.z], ship.yaw, team !== undefined ? { team } : undefined);
    pl.pos.copy(p); pl.quat.copy(ship.quat);
    pl._deck = ship; pl._deckHit = ship; this._deckRecord(pl); pl._deckHit = null;
    return pl;
  },
  // the captain (or the AI) sends a fighter to the catapult
  carrierLaunch(ship, type = 'fighter') {
    const busy = this.list.some((o) => o._deck === ship && o.def.phys === 'plane' && o.pos.distanceToSquared(ship.toWorld(V3(-3.5, CARRIER_FD, -18))) < 100);
    if (busy) return null;
    return this.carrierPlane(ship, type, -3.5, -18, ship.team);
  },
});
// the boat physics' key hook: the carrier's captain launches planes (P) and works the elevator (R)
{
  const baseKey = VPhys.boat.onKey;
  VPhys.boat.onKey = function (v, code) {
    if (v.def.carrier && code === 'KeyP') { const p = VEH.carrierLaunch(v); UI.toast(p ? p.def.name + ' on the catapult: walk over and press E' : 'The catapult is busy', 2.2); return true; }
    if (v.def.carrier && code === 'KeyR') { v.state.elev = v.state.elev ? 0 : 1; UI.toast(v.state.elev ? 'Elevator down' : 'Elevator up', 1.4); return true; }
    return baseKey.call(this, v, code);
  };
  const baseVis = VPhys.boat.visual;
  VPhys.boat.visual = function (v, dt, world) {
    if (v.def.carrier) { const st = v.state; st.elevT = (st.elevT || 0) + ((st.elev ? 1 : 0) - (st.elevT || 0)) * (1 - Math.exp(-dt * 0.6)); if (v.nodes.elev) for (const k of ['g', 's']) v.nodes.elev[k].position.y = CARRIER_FD - st.elevT * (CARRIER_FD - 5 - 1.0); }
    return baseVis.call(this, v, dt, world);
  };
}
// in easy flying, a plane on a carrier deck gets a catapult shove at full throttle, and an arrestor wire stops it
// when it lands with the throttle back
function vCarrierAssist(v, h) {
  const s = v._deck;
  if (!s || !s.def.carrier) return;
  const st = v.state;
  if (st.thr > 0.6 && st.spd < (v.def.vRotate || 30) * 1.3) st.spd += h * 28;
  else if (st.thr < 0.4 && st.spd > 0.5) st.spd = Math.max(0, st.spd - h * 26);
}
VEH.findDeepWater = vFindDeepWater;   // for the naval spawner and tests

// ================================================================ naval play: fleets at anchor, ship gunnery, carrier sorties and
// amphibious waves (a BX system). In a battle in the Atoll or on the Iron Coast each side gets ships at anchorages
// near its base; in the sandbox the Atoll, Iron Coast and Harbor City get ships moored where the water allows.
/*
  Anchorages come from the world's atollFleetAnchors(seed) when that exists (objects { x, z, yaw?, team?, kind? } or
  [x, z] pairs); otherwise deep water near each base is searched with VEH.findDeepWater.
  Navy.ships: the vessels this system spawned, each with v.nav = { anchor, mode, ... }.
*/
const NAVY_FLEETS = {
  atoll: { 1: ['carrier', 'tanklander', 'cruiser'], 2: ['battleship', 'destroyer', 'ptboat'] },
  ironcoast: { 1: ['cruiser', 'tanklander', 'destroyer'], 2: ['battleship', 'ptboat', 'destroyer'] },
};
// which anchorage kinds suit each ship type, best first
const NAVY_ANCHOR_KINDS = { battleship: ['battleship', 'carrier'], carrier: ['carrier', 'battleship'], cruiser: ['destroyer', 'transport'], destroyer: ['destroyer', 'transport'], ptboat: ['boat', 'destroyer', 'landingcraft'], tanklander: ['landingcraft', 'transport'], landingcraft: ['landingcraft', 'boat'], speedboat: ['boat', 'landingcraft'], submarine: ['destroyer'] };
const NAVY_MOORED = { atoll: ['battleship', 'carrier', 'tanklander', 'ptboat'], ironcoast: ['cruiser', 'destroyer', 'tanklander'], harbor: ['destroyer', 'speedboat'], fareast: ['speedboat', 'barge'] };
const _nv1 = V3(), _nv2 = V3();
// the low angle that lands a shell of speed u at horizontal distance d and height difference h (null if out of reach)
function vBallistic(u, d, h, g) {
  const u2 = u * u, disc = u2 * u2 - g * (g * d * d + 2 * h * u2);
  if (disc < 0) return null;
  return Math.atan((u2 - Math.sqrt(disc)) / (g * d));
}
const Navy = {
  name: 'navy', order: 62,
  ships: [], planes: [], battleKey: null, moored: {}, _t: 0,
  init() {
    window.Navy = this;
    // soldiers riding a ship stay in their seats until the craft unloads them (Brain is defined after this file, so
    // the hook goes in here, at start up)
    if (typeof Brain !== 'undefined' && !Brain.prototype._navyHook) {
      Brain.prototype._navyHook = true;
      const think0 = Brain.prototype.think;
      Brain.prototype.think = function (dt) {
        const s = this.s, r = s.navyRide;
        if (r) {
          if (!VEH.list.includes(r.v) || r.v.dead) { s.navyRide = null; if (r.v.dead) { s.die(r.v.lastHitBy, 'vehicle', {}); return; } if (s.mesh) s.mesh.visible = true; if (!s.dead) BX.registerDamageable(s); }
          else { const e = r.seat.eye; r.v.toWorld(_nv1.set(e[0], e[1] - 1.6, e[2]), s.pos); s.vel.set(0, 0, 0); s.yaw = r.v.yaw; return; }
        }
        return think0.call(this, dt);
      };
    }
  },
  // anchorages: the world's list if it has one, else open deep water searched out from a point
  anchors(near, n, def, team, type) {
    const out = [];
    try {
      // the area's own anchorages (kept clear of the static wrecks and hulks); the shared function as a fallback
      const area = VEH.currentArea();
      let list = window.Areas && Areas.fleetAnchors ? Areas.fleetAnchors(area) : null;
      if ((!list || !list.length) && area === 'atoll' && typeof atollFleetAnchors === 'function') list = atollFleetAnchors(Game.world.seed);
      const want = NAVY_ANCHOR_KINDS[type] || [];
      for (const a of list || []) {
        const x = Array.isArray(a) ? a[0] : a.x, z = Array.isArray(a) ? a[1] : a.z;
        if (!isFinite(x) || !isFinite(z)) continue;
        if (a.team && team && a.team !== team) continue;
        const d = Math.hypot(x - near.x, z - near.z);
        const k = want.indexOf(a.kind);
        // a matching anchorage first (in the order the type prefers), then the nearest of the rest
        if (d < 700) out.push({ x, z, yaw: a.yaw, d: d + (k < 0 ? 5000 : k * 1000) });
      }
      out.sort((p, q) => p.d - q.d);
    } catch (e) { /* no anchor list for this area */ }
    return out.slice(0, n);
  },
  // put a ship on the water near a point: an anchorage, else the nearest open deep water
  place(type, near, team, used, yaw) {
    const def = VEH.types[type]; if (!def) return null;
    const M = VEH.model(type), bb = M.bbox;
    const hl = Math.max(-bb.mn.z, bb.mx.z) + 2, hw = Math.max(-bb.mn.x, bb.mx.x) + 2;
    const w = Game.world;
    let at = null;
    for (const a of this.anchors(near, 8, def, team, type)) {
      if (used.some((u) => Math.hypot(u.x - a.x, u.z - a.z) < u.r + Math.max(hl, hw))) continue;
      const top = this._waterTop(w, a.x, a.z);
      if (top !== null) { at = V3(a.x, top, a.z); if (a.yaw !== undefined) yaw = a.yaw; break; }
    }
    if (!at) {
      if (def.naval && def.hull.len > 20) at = vFindDeepWater(w, near, hw, hl, def.hull.draft * 1.6 + 1, 260, yaw);
      else at = vFindWater(w, near, Math.min(hw, 6), Math.min(hl, 12), 160, Math.max(hw, hl));
      if (at && used.some((u) => Math.hypot(u.x - at.x, u.z - at.z) < u.r + Math.max(hl, hw))) {
        // too close to a ship already placed: try once more a little further out
        const p2 = V3(at.x + (at.x - near.x) * 0.4 + hl, at.y, at.z + (at.z - near.z) * 0.4);
        at = def.naval && def.hull.len > 20 ? vFindDeepWater(w, p2, hw, hl, def.hull.draft * 1.6 + 1, 120, yaw) : vFindWater(w, p2, Math.min(hw, 6), Math.min(hl, 12), 80, Math.max(hw, hl));
      }
    }
    if (!at) return null;
    const v = VEH.spawn(type, [at.x, at.y, at.z], yaw || 0, team ? { team } : undefined);
    used.push({ x: at.x, z: at.z, r: Math.max(hl, hw) });
    return v;
  },
  _waterTop(w, x, z) {
    const bx = Math.floor(x), bz = Math.floor(z);
    if (!w.isLoaded(bx, bz)) return null;
    for (let y = SEA + 4; y > SEA - 10; y--) { const id = w.getId(bx, y, bz); if (id === B.water && !w.getId(bx, y + 1, bz)) return y; if (id && T_SOLID[id]) return null; }
    return null;
  },
  // water at least `depth` deep straight under a point (for steering away from shoals)
  _deep(x, z, depth) {
    const w = Game.world, top = this._waterTop(w, x, z);
    if (top === null) return false;
    for (let k = 1; k <= depth; k++) if (w.getId(Math.floor(x), top - k, Math.floor(z)) !== B.water) return false;
    return true;
  },
  crew(v, team) {
    VEH.enterAI(v, 0, 'navy');
    v.ai = { throttle: 0, steer: 0 };
    for (let i = 1; i < v.seats.length; i++) if (v.seats[i].weapons) { VEH.enterAI(v, i, 'navy'); v.seats[i].ai = {}; }
  },
  // ---------------------------------------------------------------- battles
  startBattle() {
    const area = VEH.currentArea(), fleet = NAVY_FLEETS[area];
    this.battleKey = Battle.time + ':' + Battle.match;
    if (!fleet) return;
    const lowQ = typeof Q !== 'undefined' && Q.name === 'low';
    this.used = []; this.pending = [];
    for (const team of [1, 2]) for (const k of fleet[team].slice(0, lowQ ? 2 : 3)) this.pending.push({ team, k });
    this._placePending();
    if (this.ships.length) BX.hud.message('Fleets at anchor: ships fire on the shore, carriers launch sorties' + (this.ships.some((s) => s.nav.mode === 'load') ? ', landing craft carry troops to the beach' : ''), { color: '#cfe0f0', time: 5 });
  },
  // ships that found no water yet are tried again every few seconds (more of the sea loads as the fight moves)
  _placePending() {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const { team, k } = this.pending[i], base = Battle.bases[team], foe = Battle.bases[3 - team];
      const v = this.place(k, base, team, this.used, Math.atan2(base.x - foe.x, base.z - foe.z));
      if (!v) continue;
      this.pending.splice(i, 1);
      this.crew(v, team);
      v.nav = { team, anchor: v.pos.clone(), mode: k === 'tanklander' || k === 'landingcraft' ? 'load' : 'station', t: 0, aimT: 0, err: 1, kind: k, battle: true };
      this.ships.push(v);
      if (v.def.carrier) { VEH.carrierPlane(v, 'fighter', -4, 32, team); VEH.carrierPlane(v, 'divebomber', 4.5, 44, team); }
    }
  },
  stopBattle() {
    this.pending = [];
    for (const v of this.ships.concat(this.planes)) if (VEH.list.includes(v) && !(VEH.seated && VEH.seated.v === v)) { this._unloadAll(v, true); VEH.remove(v); }
    for (const v of [...VEH.list]) if (v._deck && this.ships.includes(v._deck) && !(VEH.seated && VEH.seated.v === v)) VEH.remove(v);
    this.ships.length = 0; this.planes.length = 0; this.battleKey = null;
  },
  // ---------------------------------------------------------------- the sandbox: ships moored in the harbours
  moor(area) {
    const kinds = NAVY_MOORED[area]; if (!kinds) return;
    const P = Game.player, used = [];
    let n = 0;
    for (const k of kinds) {
      const v = this.place(k, P.pos, 0, used, P.yaw + Math.PI / 2);
      if (!v) continue;
      n++;
      if (v.def.carrier) { VEH.carrierPlane(v, 'fighter', -4, 32); VEH.carrierPlane(v, 'divebomber', 4.5, 44); }
    }
    if (n) BX.hud.message(n + ' ship' + (n > 1 ? 's' : '') + ' moored nearby: walk aboard, E takes a station', { color: '#cfe0f0', time: 5 });
    return n;
  },
  fixed(dt) {
    if (!window.VEH || !Game.world || !Game.player) return;
    const B_ = window.Battle;
    // battles: fleets come with the battle and go with it
    if (B_ && B_.active && B_.state !== 'ended') {
      if (!this.battleKey && B_.time > 0.5) this.startBattle();
      else if (this.pending && this.pending.length && (this._pendT = (this._pendT || 0) - dt) <= 0) { this._pendT = 5; this._placePending(); }
    }
    else if (this.battleKey) this.stopBattle();
    // the sandbox: moor ships once per area per session, when the player is there and the water is loaded
    this._t -= dt;
    if (this._t <= 0 && !(B_ && B_.active)) {
      this._t = 6;
      // keep trying until the harbour water near the player has loaded (ships appear once you reach the waterfront)
      const area = VEH.currentArea();
      if (NAVY_MOORED[area] && !this.moored[area] && (Game.mode === 'creative' || (Game.session && Game.session.play === 'creative')) && !Game.testMode) { const n = this.moor(area); if (n) this.moored[area] = n; }
    }
    for (let i = this.ships.length - 1; i >= 0; i--) {
      const v = this.ships[i];
      if (!VEH.list.includes(v)) { this.ships.splice(i, 1); continue; }
      if (v.dead) continue;
      this._shipAI(v, dt);
    }
    for (const c of this.ships) if (c.def.carrier && !c.dead) this._sorties(c, dt);
    for (let i = this.planes.length - 1; i >= 0; i--) { const p = this.planes[i]; if (!VEH.list.includes(p) || p.dead) { this.planes.splice(i, 1); continue; } this._planeAI(p, dt); }
  },
  // ---------------------------------------------------------------- ship AI: hold station in deep water, fight
  _shipAI(v, dt) {
    const n = v.nav, a = v.ai || (v.ai = {});
    if (v.seats[0].occupant !== 'navy') return;   // the player or someone else has the helm
    n.t += dt;
    if (n.mode === 'load' || n.mode === 'go' || n.mode === 'unload' || n.mode === 'back') this._wave(v, n, a, dt);
    else {
      // station keeping: a slow lazy circle round the anchorage, back toward it if it drifts away
      const dx = n.anchor.x - v.pos.x, dz = n.anchor.z - v.pos.z, d = Math.hypot(dx, dz);
      if (d > 45) { this._steerTo(v, a, n.anchor, 0.45); }
      else { a.throttle = 0.22; a.steer = 0.35; }
    }
    this._avoidShoals(v, a);
    // gunnery: every station with guns lays on its own target
    for (let i = 0; i < v.seats.length; i++) {
      const s = v.seats[i];
      if (!s.weapons || s.occupant !== 'navy') continue;
      const sa = i === 0 ? a : s.ai || (s.ai = {});
      this._gunner(v, s, sa, dt, i);
    }
  },
  _steerTo(v, a, p, thr) {
    const f = v.fwd(_nv1), dx = p.x - v.pos.x, dz = p.z - v.pos.z, d = Math.hypot(dx, dz) || 1;
    const r = v.right(_nv2);
    const ang = Math.atan2((dx * r.x + dz * r.z) / d, (dx * f.x + dz * f.z) / d);
    a.steer = clamp(ang * 2, -1, 1); a.throttle = Math.abs(ang) > 1.6 ? thr * 0.5 : thr;
    return d;
  },
  // look ahead along the bow: shallow water or land there turns the ship away (a landing craft heading in is allowed)
  _avoidShoals(v, a) {
    if (v.nav.mode === 'go' || v.nav.mode === 'unload') return;
    const hl = v.def.hull.len * 0.5, depth = Math.ceil(v.def.hull.draft * 1.4 + 0.5);
    const f = v.fwd(_nv1), r = v.right(_nv2);
    const ahead = hl + 6 + v.speed * 3;
    const ok = (s) => this._deep(v.pos.x + f.x * ahead + r.x * s, v.pos.z + f.z * ahead + r.z * s, depth);
    if (!ok(0)) { const left = ok(-v.def.hull.beam), right = ok(v.def.hull.beam); a.steer = right && !left ? 1 : -1; a.throttle = Math.min(a.throttle, 0.15); if (!left && !right) a.throttle = -0.4; }
  },
  // pick and engage targets for one gun station
  _gunner(v, s, a, dt, i) {
    const w = s.weapons[0], team = v.nav.team;
    const aa = w.name === 'aa' || (w.kind === 'bullet' && i > 0);
    const range = w.salvo ? 950 : aa ? 480 : w.kind === 'shell' ? 600 : 300;
    s._nvT = (s._nvT || 0) - dt;
    if (s._nvT <= 0) {
      s._nvT = 1.2 + Math.random() * 0.6; s._nvTarget = null; s._nvErr = 1;
      let best = range, tgt = null;
      // enemy vehicles first (ships, tanks, planes for the AA), then soldiers, then the points they hold
      for (const o of VEH.list) {
        if (o.dead || !o.team || o.team === team || o === v) continue;
        const air = V_AIR[o.def.phys] === 1 && !o.onGround;
        if (aa !== air) continue;
        const d = o.pos.distanceTo(v.pos); if (d < best) { best = d; tgt = { pos: o.pos, vel: o.vel, v: o }; }
      }
      if (!tgt && !aa) {
        for (const d of BX.damageables()) { if (!d.team || d.team === team || d.civilian || d.team === 3) continue; const dd = d.pos.distanceTo(v.pos); if (dd < best && dd > 30) { best = dd; tgt = { pos: d.pos, vel: d.vel || null }; } }
        if (!tgt && window.Battle && Battle.active) for (const p of Battle.points) { if (p.hidden || p.owner === team) continue; const dd = p.pos.distanceTo(v.pos); if (dd < best) { best = dd; tgt = { pos: p.pos, vel: null }; } }
      }
      s._nvTarget = tgt;
    }
    const t = s._nvTarget;
    if (!t) { a.fire = false; a.aimYaw = undefined; return; }
    const g = 9.81 * VEH.gravityScale;
    const mp = v.toWorld(_nv1.set(0, s.eye[1] - 2, s.eye[2]), _nv1);
    let tx = t.pos.x, ty = t.pos.y + (t.v ? 1.5 : 0.5), tz = t.pos.z;
    const d0 = Math.hypot(tx - mp.x, tz - mp.z);
    if (t.vel) { const lead = d0 / w.speed; tx += t.vel.x * lead; ty += t.vel.y * lead; tz += t.vel.z * lead; }
    // the first salvos straddle, later ones close in (spotting), so shells walk onto the target
    const err = (s._nvErr || 1) * (w.salvo ? 22 : aa ? 3 : 8);
    s._nvJx = s._nvJx === undefined ? 0 : s._nvJx; s._nvJz = s._nvJz === undefined ? 0 : s._nvJz;
    tx += s._nvJx * err; tz += s._nvJz * err;
    const dx = tx - mp.x, dz = tz - mp.z, hd = Math.hypot(dx, dz);
    a.aimYaw = Math.atan2(-dx, -dz);
    const pitch = w.kind === 'shell' ? vBallistic(w.speed, hd, ty - mp.y, g) : Math.atan2(ty - mp.y, hd);
    if (pitch === null) { a.fire = false; return; }
    a.aimPitch = pitch;
    // fire once the guns are laid (the station's own turret, or after a few seconds for big slow turrets)
    let e = wrapA(a.aimYaw - (v.yaw + (s.aimYaw || 0)));
    s._nvLay = (s._nvLay || 0) + dt;
    const laid = Math.abs(e) < (aa ? 0.08 : 0.05) || s._nvLay > (w.salvo ? 9 : 4);
    const wasFire = a.fire;
    // each salvo closes in on the target (spotting); ships stay harder to hit than the shore
    a.fire = laid && (!w.cd || w.cd <= 0.05);
    if (a.fire && !wasFire) { s._nvLay = 0; s._nvErr = Math.max(t.v && t.v.def.naval ? 0.4 : 0.15, (s._nvErr || 1) * 0.75); s._nvJx = Math.random() * 2 - 1; s._nvJz = Math.random() * 2 - 1; }
  },
  // ---------------------------------------------------------------- amphibious waves: load at anchor, run in, drop the ramp, unload
  _wave(v, n, a, dt) {
    const B_ = window.Battle;
    if (n.mode === 'load') {
      a.throttle = 0; a.steer = 0;
      // fill the infantry seats from the team's soldiers waiting at base, or new arrivals
      if (B_ && B_.active && n.t > 2) {
        const seats = v.seats.filter((s) => s.role === 'infantry' && !s.occupant);
        if (seats.length && (n._fillT = (n._fillT || 0) - dt) <= 0) {
          n._fillT = 0.5;
          const s = Soldiers.list.find((o) => !o.dead && o.battle && o.team === n.team && !o.inVehicle && !o.navyRide && o.pos.distanceTo(B_.bases[n.team]) < 30);
          if (s) this._board(s, v, seats[0]);
        }
        const aboard = v.seats.filter((s) => s.role === 'infantry' && s.occupant && s.occupant !== 'player').length;
        if ((aboard >= 6 || n.t > 40) && aboard > 0) { n.mode = 'go'; n.t = 0; n.goal = this._beach(v, n.team); v.state.ramp = 0; }
      }
      return;
    }
    if (n.mode === 'go') {
      const goal = n.goal || n.anchor;
      const d = this._steerTo(v, a, goal, 1);
      // grounded on the beach, or close and in shallow water: stop and drop the ramp
      const f = v.fwd(_nv1), bow = v.toWorld(_nv2.set(0, 0, -v.def.hull.len * 0.5 - 1), _nv2);
      const shallow = !this._deep(bow.x, bow.z, 2);
      n._slowT = v.speed < 0.6 && n.t > 6 ? (n._slowT || 0) + dt : 0;
      if ((shallow && d < 60) || n._slowT > 2 || n.t > 90) { n.mode = 'unload'; n.t = 0; v.state.ramp = 1; a.throttle = 0.15; a.steer = 0; }
      void f; return;
    }
    if (n.mode === 'unload') {
      a.throttle = 0.12; a.steer = 0;
      if (n.t > 2.5 && (n._outT = (n._outT || 0) - dt) <= 0) {
        n._outT = 0.6;
        const seat = v.seats.find((s) => s.role === 'infantry' && s.occupant && s.occupant.navyRide);
        if (seat) this._unload(v, seat); else { n.mode = 'back'; n.t = 0; v.state.ramp = 0; }
      }
      return;
    }
    if (n.mode === 'back') {
      if (n.t < 6) { a.throttle = -0.8; a.steer = 0; return; }
      const d = this._steerTo(v, a, n.anchor, 0.8);
      if (d < 25 || n.t > 120) { n.mode = 'load'; n.t = 0; }
    }
  },
  // the beach to run at: the shore nearest the conquest point the team most wants, else toward the enemy base
  _beach(v, team) {
    const B_ = window.Battle;
    let goal = B_.bases[3 - team];
    let best = 1e9;
    for (const p of B_.points) { if (p.hidden || p.owner === team) continue; const d = p.pos.distanceTo(v.pos); if (d < best) { best = d; goal = p.pos; } }
    // walk from the craft toward the goal until the water ends
    const dx = goal.x - v.pos.x, dz = goal.z - v.pos.z, d = Math.hypot(dx, dz) || 1;
    for (let s = 0; s < d; s += 4) { const x = v.pos.x + dx / d * s, z = v.pos.z + dz / d * s; if (this._waterTop(Game.world, x, z) === null) return V3(x, goal.y, z); }
    return goal.clone();
  },
  _board(s, v, seat) {
    if (!VEH.enterAI(v, seat.index, s)) return false;
    s.navyRide = { v, seat };
    s.vel.set(0, 0, 0);
    BX.unregisterDamageable(s);
    if (s.mesh) s.mesh.visible = false; if (s.shadow) s.shadow.visible = false;
    return true;
  },
  _unload(v, seat, silent) {
    const s = seat.occupant; seat.occupant = null; seat.ai = null;
    if (!s || !s.navyRide) return;
    s.navyRide = null;
    const out = v.toWorld(V3((Math.random() - 0.5) * 3, 0, -v.def.hull.len * 0.5 - 4 - Math.random() * 3));
    const g = window.Battle && Battle.ground ? Battle.ground(out.x, out.z) : out;
    s.pos.copy(g); s.vel.set(0, 0, 0);
    if (s.mesh) s.mesh.visible = true; if (s.shadow) s.shadow.visible = true;
    if (!s.dead) BX.registerDamageable(s);
    if (!silent && s.brain) s.brain.objectiveRun = true;
  },
  _unloadAll(v, silent) { for (const seat of v.seats) if (seat.occupant && seat.occupant.navyRide) this._unload(v, seat, silent); },
  // ---------------------------------------------------------------- carrier sorties
  _sorties(c, dt) {
    if (!c.nav || !c.nav.battle) return;
    c.nav.sortieT = (c.nav.sortieT === undefined ? 12 : c.nav.sortieT) - dt;
    if (c.nav.sortieT > 0) return;
    c.nav.sortieT = 45;
    const up = this.planes.filter((p) => p.nav && p.nav.carrier === c).length;
    if (up >= (typeof Q !== 'undefined' && Q.name === 'low' ? 1 : 2)) return;
    const type = (c.nav.sorties = (c.nav.sorties || 0) + 1) % 2 ? 'fighter' : 'divebomber';
    const p = VEH.carrierLaunch(c, type);
    if (!p) return;
    p.team = c.team;
    VEH.enterAI(p, 0, 'navy');
    p.ai = { throttle: 1, aimYaw: c.yaw, aimPitch: 0.12 };
    p.nav = { carrier: c, mode: 'launch', t: 0, team: c.nav.team };
    this.planes.push(p);
  },
  _planeAI(p, dt) {
    const n = p.nav, a = p.ai || (p.ai = {});
    if (p.seats[0].occupant !== 'navy') return;
    n.t += dt;
    const w = Game.world, gy = w.isLoaded(Math.floor(p.pos.x), Math.floor(p.pos.z)) ? w.surfaceY(Math.floor(p.pos.x), Math.floor(p.pos.z)) + 1 : SEA;
    const agl = p.pos.y - Math.max(gy, SEA + 1);
    if (n.mode === 'launch') { a.throttle = 1; a.aimYaw = n.carrier.yaw; a.aimPitch = 0.15; a.fire = false; if (agl > 35 && !p.onGround) { n.mode = 'attack'; n.t = 0; } return; }
    // find something to strafe: enemy vehicles, then enemy soldiers, then a point the enemy holds
    n.tT = (n.tT || 0) - dt;
    if (n.tT <= 0) {
      n.tT = 2; n.target = null; let best = 900;
      for (const o of VEH.list) { if (o.dead || !o.team || o.team === n.team) continue; const d = o.pos.distanceTo(p.pos); if (d < best) { best = d; n.target = o.pos; } }
      if (!n.target) for (const d of BX.damageables()) { if (!d.team || d.team === n.team || d.civilian || d.team === 3) continue; const dd = d.pos.distanceTo(p.pos); if (dd < best) { best = dd; n.target = d.pos; } }
      if (!n.target && window.Battle && Battle.active) for (const pt of Battle.points) { if (!pt.hidden && pt.owner !== n.team) { n.target = pt.pos; break; } }
    }
    const t = n.target || (window.Battle && Battle.active ? Battle.bases[3 - n.team] : n.carrier.pos);
    const dx = t.x - p.pos.x, dz = t.z - p.pos.z, hd = Math.hypot(dx, dz), dy = t.y - p.pos.y;
    a.throttle = 1; a.aimYaw = Math.atan2(-dx, -dz);
    if (n.mode === 'attack') {
      // cruise at about 70 m, then dive on the target and fire, pull out low
      if (hd > 260) a.aimPitch = clamp((70 - agl) / 60, -0.35, 0.3);
      else { a.aimPitch = clamp(Math.atan2(dy, hd), -0.7, 0.1); }
      const e = Math.abs(wrapA(a.aimYaw - p.yaw));
      a.fire = hd < 280 && e < 0.12 && agl > 12;
      a.fire2 = p.def.key === 'divebomber' && hd < 60 && agl > 20;
      if (agl < 22 || hd < 50) { n.mode = 'climb'; n.t = 0; a.fire = a.fire2 = false; }
    } else if (n.mode === 'climb') {
      a.aimPitch = 0.35; a.fire = a.fire2 = false;
      if ((n.t > 6 && agl > 50) || agl > 140) { n.mode = 'attack'; n.t = 0; }
    }
    // a sortie lasts three minutes, then the plane heads out to sea and is gone
    if (n.t > 600 || (n.sortieAge = (n.sortieAge || 0) + dt) > 180) {
      a.aimYaw = n.carrier.yaw + Math.PI; a.aimPitch = 0.1; a.fire = a.fire2 = false;
      if (p.pos.distanceTo(Game.player.pos) > 600 || n.sortieAge > 240) { if (!(VEH.seated && VEH.seated.v === p)) VEH.remove(p); }
    }
  },
};
BX.register(Navy);

// ---------------------------------------------------------------- cockpit windows for closed cabins
// Capsules, gondolas and pressurised cabs have walls close round the eye: a wide window (reach, half width, half
// height, centre) opens most of the view, so only the frame and the corners of the cabin stay in sight.
for (const [k, clip] of [['crawler', [4, 0.9, 0.62, 0.08]], ['lander', [4, 0.9, 0.62, 0.08]], ['rocket', [4, 0.9, 0.62, 0.08]], ['blimp', [4.5, 0.9, 0.62, 0.05]], ['transport', [3.2, 0.7, 0.5, 0.1]], ['truck', [3, 0.75, 0.5, 0.1]], ['firetruck', [3, 0.75, 0.5, 0.1]]]) {
  const d = VEH.types[k]; if (d) d.cam = Object.assign({}, d.cam || {}, { clip });
}
