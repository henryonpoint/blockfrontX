// ================================================================ networking 3/4: game sync on top of NET (host authoritative, 30 Hz)
// NetSync turns a NET room into a shared match. Roles:
//   host     runs the world rules: applies and orders every voxel edit, simulates every vehicle, validates movement,
//            routes damage, and sends snapshots (players and vehicles, delta compressed, 15 Hz) to everyone
//   clients  move themselves (client side prediction is plain local movement), send their state at 30 Hz, send voxel
//            edits and vehicle seat inputs to the host, and interpolate everyone else about 110 ms behind
// Everyone builds the same world from the room seed. Late joiners get the edited chunks (STATE), then READY replays
// whatever changed meanwhile. Voxel edits are acknowledged and numbered by the host (hseq); an edit that lost a race
// is answered with the host's value (EDITFIX). State hashes (edits, vehicle count) are compared every 3 s.
//
// Public API (window.NetSync):
//   NetSync.hostGame(opts) -> code | join(code) | startMatch() (host) | leave()      used by the lobby (77_lobby.js)
//   NetSync.active, isHost, inMatch, nid (my id in the room), cheatsAllowed, setCheatsAllowed(bool), players()
//   NetSync.cheatCmd(kind, args)          time, weather, veh, bring: runs on the host when cheats are allowed
//   NetSync.fx.fire(origin, dir, weaponId) / fx.explode(pos, power, src)   tell everyone to draw a shot or a blast
//   NetSync.debugText()                   lines for the F3 overlay
// Events others can listen to with BX.on:
//   'netfire'    { nid, weapon, origin: Vector3, dir: Vector3 }       a remote shot: draw tracers and sound only
//   'netexplode' { pos: Vector3, power, nid }                          a remote blast: visuals only (the crater arrives as edits)
//   'netjoin' (name, nid) 'netleave' (name, nid) 'netkill' (killerName, victimName, how)
// Hooks other systems can provide:  Soldiers.createRemote(opts) for avatars (see 76_net_avatars.js);
//   Weapons.remoteFire(ev) and BX.netExplode(ev) replace the fallback tracer and flash.
// Damage: damageables for remote players exist on every machine (BX.damage works on them); the hit goes to the host,
// which forwards it to the victim, whose own machine applies it (god mode and armour included) and reports the death.
const NS = { PST: 20, SNAP: 21, EDIT: 22, EDITFIX: 23, NEED: 24, STATE: 25, READY: 26, VSPAWN: 27, VDEL: 28, SEAT: 29, SEATS: 30, DRIVE: 31, FX: 32, HIT: 33, DMG: 34, KILL: 35, CMD: 36, CFG: 37, ENV: 38, HASH: 39, TP: 40, START: 41, VDEAD: 42, VHIT: 43, DEATH: 44, SOLD: 45, BATTLE: 46, SHIT: 47 };
const NS_WEATHER = ['clear', 'cloudy', 'rain', 'storm'];

const NetSync = {
  NS, active: false, isHost: false, inMatch: false, nid: 0, cheatsAllowed: true, info: null, tick: 0, hideRemote: false, suppressPhysics: false,
  hseq: 0, lastHSeq: 0, pendingAcks: 0, outEdits: [], outLocal: [], cl: new Map(), live: new Set(), vmap: new Map(), nextVid: 1,
  seatTable: new Map(), joining: false, stats: { snapTx: 0, snapN: 0, snapMax: 0, editTx: 0, editRx: 0, pstTx: 0, fixes: 0, hashOk: 0, hashBad: 0, corrections: 0, vehN: 0 },
  hashLast: null, battleT: 0, soldN: 0, _vd: { p: [0, 0, 0], q: [0, 0, 0, 1], lv: [0, 0, 0], av: [0, 0, 0], h: 0, d: 0, c: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], a: null }, hashBadRun: 0, lastDeath: null, _noFeed: false, _lastAttacker: null, envT: 0, hashT: 0, rejoin: 0, W: new NetW(2048), sim: null,

  // ---------------------------------------------------------------- lifecycle (used by the lobby)
  async hostGame(o = {}) {
    this.cheatsAllowed = o.cheats !== false;
    const code = await NET.host({ name: o.name, mode: o.mode, area: o.area, max: o.max, pub: o.pub, seed: o.seed, match: o.match, cheatsOn: this.cheatsAllowed });
    this.active = true; this.isHost = true; this.nid = NET.joinOrder; this.inMatch = false;
    return code;
  },
  async join(code) {
    await NET.join(code);
    this.active = true; this.isHost = false; this.nid = NET.joinOrder; this.inMatch = false;
    return true;
  },
  startMatch() {
    if (!NET.isHost || !NET.active) return false;
    NET.setPhase('playing');
    NET._rosterDirty = true;
    NET.send(NS.START, new NetW().json({}), { reliable: true });
    const rd = this.resumeData; // BX: hosting a saved world: its edits come along
    this.enterMatch({ seed: NET.room.seed, area: NET.room.area, mode: NET.room.mode, match: NET.room.match, cheats: this.cheatsAllowed, hseq: 0, edits: rd ? rd.edits : null });
    return true;
  },
  leave() {
    if (!this.active && !NET.active) return;
    console.warn('[net] leaving the room', String(new Error().stack).split('\n').slice(2, 5).join(' | '));
    this.cleanup();
    NET.leave();
  },
  cleanup() {
    Remotes.clear();
    if (window.VEH) for (const v of VEH.list) { v.remote = false; v.net = null; }
    this.vmap.clear(); this.cl.clear(); this.live.clear(); this.seatTable.clear(); this.outEdits.length = 0; this.outLocal.length = 0;
    this.active = false; this.isHost = false; this.inMatch = false; this.joining = false; this.suppressPhysics = false; this.info = null; this.hseq = this.lastHSeq = this.pendingAcks = 0; this.nextVid = 1;
    if (BX.player) BX.player.team = 1;
  },
  setCheatsAllowed(on) {
    if (!this.isHost) return;
    this.cheatsAllowed = !!on;
    if (NET.room) NET.room.cheatsOn = !!on;
    NET.send(NS.CFG, new NetW().u8(on ? 1 : 0), { reliable: true });
    if (window.Cheats) Cheats.refresh();
  },
  players() {
    const out = [];
    for (const r of Remotes.map.values()) if (r.seen) out.push({ id: r.nid, name: r.name, pos: r.pos.clone(), team: r.team });
    return out;
  },
  peerByNid(nid) { for (const p of NET.peers.values()) if (p.netId === nid) return p; return null; },
  nameOf(nid) { const p = this.peerByNid(nid); return p ? p.name : 'Someone'; },
  seatOf(nid) { return this.seatTable.get(nid) || 0; },

  // ---------------------------------------------------------------- entering the shared world
  requestState() {
    if (this.joining || !this.active || this.isHost) return;
    this.joining = true;
    NET.send(NS.NEED, new NetW().u8(this.inMatch ? 1 : 0), { to: 'host', reliable: true });
    clearTimeout(this._needT);
    this._needT = setTimeout(() => { if (this.joining && !this.inMatch) { this.joining = false; this.requestState(); } }, 8000);
  },
  spawnXZ(area, seed) {
    const g = Game.world.gen;
    let xz = null;
    if (area && area !== 'heartlands') { try { if (!_areaSrcSpawn) _areaSrcSpawn = new Function(SHARED_SRC + '\nreturn { areaSpawn };')(); xz = _areaSrcSpawn.areaSpawn(area, seed); } catch (e) { xz = null; } }
    if (!xz) xz = Game.findSpawn(g);
    const n = this.nid, a = n * 2.4, r = n > 1 ? 3 + (n >> 3) * 3 : 0;
    return [Math.round(xz[0] + Math.cos(a) * r), Math.round(xz[1] + Math.sin(a) * r)];
  },
  async enterMatch(st) {
    try { await this._enterMatch(st); } catch (e) { Game.starting = false; window.__startErr = String(e.stack || e); console.error('[net] could not enter the match', e); UI.hideBusy && UI.hideBusy(); }
  },
  async _enterMatch(st) {
    if (Game.starting) return; Game.starting = true;
    Audio.init();
    this.info = st; this.cheatsAllowed = st.cheats !== false;
    Game.state = 'loading';
    UI.showBusy('joining the match…');
    Game.createWorld(st.seed);
    if (st.edits) Game.world.loadEdits(st.edits);
    Game.session = Object.assign(Game.session || {}, { online: true, host: this.isHost, room: NET.code, area: st.area, match: this.isHost ? st.match : null, netMatch: st.match, world: 'earth' });
    if (!(this.isHost && this.resumeData)) Game.worldId = Worlds.newId(); // BX: every online game is kept in the worlds list
    const [sx, sz] = this.spawnXZ(st.area, st.seed);
    await Game.enterWorld([sx, sz]);
    Game.mode = st.mode === 'creative' ? 'creative' : 'survival';
    const p = Game.player = new Player();
    p.mode = Game.mode; p.pos.copy(Game.safeStand(sx, sz)); p.spawn.copy(p.pos);
    p.yaw = p.camYaw = 0; p.pitch = p.camPitch = -0.03;
    if (Game.mode === 'creative') ['stone_bricks', 'oak_planks', 'oak_log', 'glass', 'torch', 'lamp', 'door', 'cobble', 'oak_leaves'].forEach((k, i) => { p.inventory.slots[i] = { k, n: 64 }; });
    else { p.inventory.add('torch', 8); p.inventory.add('apple', 4); }
    if (st.time !== undefined) { Game.time = st.time; Game.day = st.day || 1; } else { Game.time = 7.6; Game.day = 1; }
    Game.stats = { broken: 0, placed: 0, crafted: 0, kills: 0 };
    Game.setWeather(st.weather || 'clear', true);
    Game.starting = false;
    Game.begin();
    UI.hint.textContent = 'Room ' + NET.code + '   Enter or T to chat   ` for the console'; UI.hint.style.opacity = 1; Game.hintT = 12;
    const me = NET.peers.get(NET.myId); this.nid = me ? me.netId : NET.joinOrder;
    BX.player.team = NET.team || 1;
    this.inMatch = true; this.joining = false; this.lastHSeq = st.hseq || 0; this.hashLast = null;
    this.suppressPhysics = !this.isHost;
    if (this.isHost) { this.live.clear(); this.seedVehicles(); }
    else NET.send(NS.READY, new NetW().uv(st.seq || 0), { to: 'host', reliable: true });
    for (const peer of NET.peers.values()) if (peer.id !== NET.myId) this.ensureRemote(peer);
    BX.emit('netstart', st);
  },

  // ---------------------------------------------------------------- remotes
  ensureRemote(peer) {
    if (!peer || peer.id === NET.myId) return null;
    return Remotes.ensure(peer.netId, peer.id, peer.name, peer.team || 0);
  },
  onRoster() {
    if (!this.active) return;
    for (const peer of NET.peers.values()) if (peer.id !== NET.myId) { if (this.inMatch) this.ensureRemote(peer); }
    // forget players who are gone
    const ids = new Set(); for (const p of NET.peers.values()) ids.add(p.netId);
    for (const nid of [...Remotes.map.keys()]) if (!ids.has(nid)) this.dropRemote(nid);
    const me = NET.peers.get(NET.myId); if (me && this.inMatch && BX.player) BX.player.team = me.team || 1;
  },
  dropRemote(nid) {
    const r = Remotes.get(nid); if (!r) return;
    const name = r.name; Remotes.remove(nid);
    // free their seats
    this.seatTable.delete(nid);
    if (this.isHost) for (const v of VEH.list) v.seats.forEach((s, i) => { if (s.netOwner === nid) this.setSeat(v, i, 0); });
    for (const cs of this.cl.values()) cs.last.delete(nid);
    BX.emit('netleave', name, nid); if (BX.hud.message) BX.hud.message(name + ' left the game');
  },

  // ---------------------------------------------------------------- the 30 Hz tick
  fixed() {
    if (!this.active || !this.inMatch || !Game.player || !Game.world) return;
    this.tick++;
    const p = Game.player;
    // my death, reported once
    if (p.dead && !this._wasDead) this.reportDeath();
    this._wasDead = p.dead;
    if (this.isHost) this.hostTick(); else this.clientTick();
  },
  // what a player holds and is doing, for remote bodies: the held item as an index into the item table (0 none) and
  // action bits: 1 reloading, 2 swinging (melee or mining), 4 winding up a throw, 8 drawing a bow, 16 just threw
  itemKeys() { return this._ik || (this._ik = Object.keys(ITEMS)); },
  itemCode(key) { if (!key) return 0; const m = this._icode || (this._icode = new Map(this.itemKeys().map((k, i) => [k, i + 1]))); return m.get(key) || 0; },
  itemKey(code) { return code ? this.itemKeys()[code - 1] || null : null; },
  heldCode(p) { const s = p && p.held; return s && !p.dead ? this.itemCode(s.k) : 0; },
  actBits(p) {
    const W = window.Weapons, st = W && W.st, d = W && W.held ? W.held() : null;
    let a = 0;
    if (st && d) { if (st.reloadT >= 0) a |= 1; if (st.swingT >= 0) a |= 2; if (st.cookT >= 0) a |= 4; if (st.draw > 0) a |= 8; if (d.kind === 'throw' && W.equipT < 0.5) a |= 16; }
    else if (p && p.mouse && p.mouse.left && !p.dead) a |= 2;
    return a;
  },
  writeState(w, nid, p, seatNid) {
    // flags: 1 ground, 2 crouch, 4 sprint, 8 flying, 16 dead, 32 aim, 64 fire, 128 swim
    const fl = (p.onGround ? 1 : 0) | (p.crouching ? 2 : 0) | (p.sprinting ? 4 : 0) | (p.flying ? 8 : 0) | (p.dead ? 16 : 0) | (p.mouse.right ? 32 : 0) | (p.mouse.left ? 64 : 0) | (p.inWater ? 128 : 0);
    return fl;
  },
  clientTick() {
    const p = Game.player, w = this.W; w.n = 0;
    const fl = (p.onGround ? 1 : 0) | (p.crouching ? 2 : 0) | (p.sprinting ? 4 : 0) | (p.flying ? 8 : 0) | (p.dead ? 16 : 0) | (p.mouse.right ? 32 : 0) | (p.mouse.left ? 64 : 0) | (p.inWater ? 128 : 0);
    w.u8(NS.PST); w.u8(fl); w.f32(p.pos.x); w.f32(p.pos.y); w.f32(p.pos.z);
    w.u16(((p.yaw % 6.2831853) + 6.2831853) % 6.2831853 / 6.2831853 * 65535); w.u8(Math.round(clamp(p.pitch / 1.56, -1, 1) * 127) + 128);
    w.u8(clamp(Math.round(p.vel.x * 4), -127, 127) + 128); w.u8(clamp(Math.round(p.vel.y * 4), -127, 127) + 128); w.u8(clamp(Math.round(p.vel.z * 4), -127, 127) + 128);
    w.u8(clamp(Math.round(p.health * 10), 0, 255));
    w.u16(this.heldCode(p)); w.u8(this.actBits(p));
    NET.send(w.b[0], w.b.subarray(1, w.n), { to: 'host', reliable: false });
    this.stats.pstTx++;
    if (this.outLocal.length) this.flushLocalEdits();
    this.sendDrive();
  },
  flushLocalEdits() {
    const list = this.outLocal, w = new NetW(8 + list.length * 12);
    w.uv(0).uv(list.length);
    for (const e of list) this.writeEdit(w, e);
    list.length = 0;
    this.pendingAcks++; this.stats.editTx += w.n;
    NET.send(NS.EDIT, w, { to: 'host', reliable: true });
  },
  writeEdit(w, e) { w.sv(e.x).uv(e.y).sv(e.z).u16(e.v).u16(e.o || 0); },
  readEdits(r, out) { const n = r.uv(); for (let i = 0; i < n; i++) { const x = r.sv(), y = r.uv(), z = r.sv(), v = r.u16(), o = r.u16(); out.push({ x, y, z, v, o }); } return out; },

  // ---------------------------------------------------------------- host: tick
  hostTick() {
    this.scanVehicles();
    if (this.outEdits.length) this.flushHostEdits();
    if (this.tick % 2 === 0) this.sendSnapshots();
    const now = performance.now();
    if (now - this.envT > 1000) {
      this.envT = now;
      const w = new NetW(16).f32(Game.time).u16(Game.day).u8(Math.max(0, NS_WEATHER.indexOf(Game.weather.kind)));
      NET.send(NS.ENV, w, { reliable: false });
    }
    if (this.live.size) { if (this.tick % 4 === 0) this.sendSoldiers(); if (now - this.battleT > 1000) { this.battleT = now; this.sendBattle(); } }
    if (now - this.hashT > 3000 && this.live.size) { this.hashT = now; const w = new NetW(16).uv(this.hseq).u32(this.editHash()).uv(VEH.list.length); NET.send(NS.HASH, w, { reliable: false }); }
    // players that vanished
    for (const id of [...this.live]) if (!NET.peers.has(id)) { this.live.delete(id); this.cl.delete(id); }
  },
  flushHostEdits() {
    const list = this.outEdits;
    this.hseq++;
    const hs = this.hseq, bySkip = new Map();
    for (const peerId of this.live) {
      const w = new NetW(8 + list.length * 12); w.uv(hs);
      let n = 0; for (const e of list) if (e.skip !== peerId) n++;
      w.uv(n); for (const e of list) if (e.skip !== peerId) this.writeEdit(w, e);
      this.stats.editTx += w.n;
      NET.send(NS.EDIT, w, { to: peerId, reliable: true });
    }
    list.length = 0;
  },
  editHash() {
    const w = Game.world; let h = 0;
    for (const [key, m] of w.edits) {
      let kh = 0; for (let i = 0; i < key.length; i++) kh = Math.imul(kh ^ key.charCodeAt(i), 16777619);
      for (const [i, v] of m) h = (h + Math.imul((i * 0x9E3779B1) ^ (v * 0x85EBCA6B) ^ kh, 0xC2B2AE35)) | 0;
    }
    return h >>> 0;
  },
  // snapshots with delta compression: an entity is only sent when its quantised state changed, everything once a second
  sendSnapshots() {
    const p = Game.player, nowT = this.tick;
    for (const peerId of this.live) {
      const peer = NET.peers.get(peerId); if (!peer) continue;
      const cs = this.cl.get(peerId); if (!cs) continue;
      const w = this.W; w.n = 0; w.u8(NS.SNAP); w.u16(nowT);
      const keyframe = (nowT + cs.phase) % 30 === 0;
      const cnt = w.n; w.u8(0); let n = 0;
      // players: me (the host) and every remote except the receiver
      const q = this._q || (this._q = new Int32Array(12));
      const add = (nid, fl, x, y, z, yaw, pitch, vx, vy, vz, hp, item, act) => {
        q[0] = fl; q[1] = Math.round(x * 16); q[2] = Math.round(y * 16); q[3] = Math.round(z * 16); q[4] = Math.round(((yaw % 6.2831853) + 6.2831853) % 6.2831853 / 6.2831853 * 65535); q[5] = Math.round(clamp(pitch / 1.56, -1, 1) * 127);
        q[6] = clamp(Math.round(vx * 4), -127, 127); q[7] = clamp(Math.round(vy * 4), -127, 127); q[8] = clamp(Math.round(vz * 4), -127, 127); q[9] = clamp(Math.round(hp * 10), 0, 255); q[10] = item | 0; q[11] = act | 0;
        let last = cs.last.get(nid);
        if (!last) cs.last.set(nid, last = new Int32Array(12));
        let same = !keyframe; if (same) for (let i = 0; i < 12; i++) if (last[i] !== q[i]) { same = false; break; }
        if (same) return;
        if (w.n > 1150) return;
        last.set(q);
        w.uv(nid).u8(fl).u8(q[9]).sv(q[1]).sv(q[2]).sv(q[3]).u16(q[4]).u8(q[5] + 128).u8(q[6] + 128).u8(q[7] + 128).u8(q[8] + 128).u16(q[10]).u8(q[11]); n++;
      };
      if (peer.netId !== this.nid) {
        const fl = (p.onGround ? 1 : 0) | (p.crouching ? 2 : 0) | (p.sprinting ? 4 : 0) | (p.flying ? 8 : 0) | (p.dead ? 16 : 0) | (p.mouse.right ? 32 : 0) | (p.mouse.left ? 64 : 0) | (p.inWater ? 128 : 0);
        add(this.nid, fl, p.pos.x, p.pos.y, p.pos.z, p.yaw, p.pitch, p.vel.x, p.vel.y, p.vel.z, p.health, this.heldCode(p), this.actBits(p));
      }
      for (const r of Remotes.map.values()) {
        if (r.nid === peer.netId || !r.seen || !r.st) continue;
        const s = r.st;
        add(r.nid, s.fl, s.x, s.y, s.z, s.yaw, s.pitch, s.vx, s.vy, s.vz, s.hp, s.item, s.act);
      }
      w.b[cnt] = n;
      // vehicles
      const vq = this._vq || (this._vq = new Int32Array(24));
      const vc = w.n; w.u8(0); let vn = 0;
      const pp = peer.netId === this.nid ? p.pos : (Remotes.get(peer.netId) ? Remotes.get(peer.netId).pos : p.pos);
      for (const v of VEH.list) {
        if (!v.nid || w.n > 1170) continue;
        const far = Math.abs(v.pos.x - pp.x) + Math.abs(v.pos.z - pp.z) > 420;
        if (far && (nowT + v.nid) % 4 !== 0 && !keyframe) continue;
        const qt = v.quat, sg = qt.w < 0 ? -1 : 1;
        vq[0] = Math.round(v.pos.x * 16); vq[1] = Math.round(v.pos.y * 16); vq[2] = Math.round(v.pos.z * 16);
        vq[3] = Math.round(qt.x * sg * 32767); vq[4] = Math.round(qt.y * sg * 32767); vq[5] = Math.round(qt.z * sg * 32767); vq[6] = Math.round(qt.w * sg * 32767);
        vq[7] = Math.round(v.vel.x * 8); vq[8] = Math.round(v.vel.y * 8); vq[9] = Math.round(v.vel.z * 8);
        const c = v.ctl;
        vq[10] = clamp(Math.round(((c.fw !== undefined ? c.fw : c.throttle) || 0) * 100), -100, 100); vq[11] = clamp(Math.round(((c.st !== undefined ? c.st : c.steer) || 0) * 100), -100, 100); vq[12] = clamp(Math.round(((c.up || 0) - (c.down || 0)) * 100), -100, 100);
        vq[13] = Math.round(clamp(v.health / v.maxHealth, 0, 1) * 255); vq[14] = (v.dead ? 1 : 0) | (v.onGround ? 2 : 0) | (v.lamps ? 4 : 0) | (c.boost ? 8 : 0);
        const ts = v.seats.find((s) => s.turret);
        vq[15] = ts ? Math.round(ts.aimYaw * 1000) : 0; vq[16] = ts ? Math.round(ts.aimPitch * 1000) : 0;
        vq[17] = Math.round(clamp(v.throttleState || 0, 0, 1) * 255);
        let last = cs.vlast.get(v.nid); if (!last) cs.vlast.set(v.nid, last = new Int32Array(24));
        let same = !keyframe; if (same) for (let i = 0; i < 18; i++) if (last[i] !== vq[i]) { same = false; break; }
        if (same) continue;
        last.set(vq);
        w.uv(v.nid).sv(vq[0]).sv(vq[1]).sv(vq[2]).u16(vq[3] + 32768).u16(vq[4] + 32768).u16(vq[5] + 32768).u16(vq[6] + 32768).sv(vq[7]).sv(vq[8]).sv(vq[9]).u8(vq[10] + 100).u8(vq[11] + 100).u8(vq[12] + 100).u8(vq[13]).u8(vq[14]).u16(vq[15] + 32768).u16(vq[16] + 32768).u8(vq[17]); vn++;
      }
      w.b[vc] = vn;
      const bytes = w.n; this.stats.snapTx += bytes; this.stats.snapN++; this.stats.snapMax = Math.max(this.stats.snapMax, bytes);
      NET.send(w.b[0], w.b.slice(1, w.n), { to: peerId, reliable: false });
    }
  },

  // ---------------------------------------------------------------- receiving: player states and snapshots
  onPST(from, r) {
    if (!this.isHost || !this.inMatch) return;
    const peer = NET.peers.get(from); if (!peer) return;
    const rp = this.ensureRemote(peer); if (!rp) return;
    const fl = r.u8(), x = r.f32(), y = r.f32(), z = r.f32(), yaw = r.u16() / 65535 * 6.2831853, pitch = (r.u8() - 128) / 127 * 1.56;
    const vx = (r.u8() - 128) / 4, vy = (r.u8() - 128) / 4, vz = (r.u8() - 128) / 4, hp = r.u8() / 10, item = r.u16(), act = r.u8();
    const st = rp.st || (rp.st = { fl: 0, x: x, y: y, z: z, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, hp: 20, t: performance.now(), gx: x, gy: y, gz: z });
    // light validation: nobody walks 70 m in a second without a vehicle, flight or cheats
    const now = performance.now(), dt = Math.max(0.02, (now - st.t) / 1000);
    const seated = this.seatTable.get(rp.nid);
    if (!seated && !this.cheatsAllowed && !(fl & 8) && st.valid) {
      const d = Math.hypot(x - st.x, z - st.z) / dt, dy = (y - st.y) / dt;
      if ((d > 70 || dy < -120 || dy > 90) && this.tick - (st.fixT || -99) > 30) {
        st.fixT = this.tick; this.stats.corrections++;
        NET.send(NS.TP, new NetW().f32(st.x).f32(st.y).f32(st.z), { to: from, reliable: true });
        return;
      }
    }
    st.valid = true;
    st.fl = fl; st.x = x; st.y = y; st.z = z; st.yaw = yaw; st.pitch = pitch; st.vx = vx; st.vy = vy; st.vz = vz; st.hp = hp; st.t = now; st.item = item; st.act = act;
    rp.push(now / 1000, x, y, z, yaw, pitch, vx, vy, vz, fl, hp, item, act);
  },
  onSNAP(from, r) {
    if (this.isHost || !this.inMatch) return;
    r.u16();
    const now = performance.now() / 1000;
    const np = r.u8();
    for (let i = 0; i < np; i++) {
      const nid = r.uv(), fl = r.u8(), hp = r.u8() / 10, x = r.sv() / 16, y = r.sv() / 16, z = r.sv() / 16, yaw = r.u16() / 65535 * 6.2831853, pitch = (r.u8() - 128) / 127 * 1.56;
      const vx = (r.u8() - 128) / 4, vy = (r.u8() - 128) / 4, vz = (r.u8() - 128) / 4, item = r.u16(), act = r.u8();
      if (nid === this.nid) continue;
      let rp = Remotes.get(nid);
      if (!rp) { const peer = this.peerByNid(nid); if (!peer) continue; rp = this.ensureRemote(peer); }
      rp.push(now, x, y, z, yaw, pitch, vx, vy, vz, fl, hp, item, act);
    }
    const nv = r.u8();
    for (let i = 0; i < nv; i++) {
      const nid = r.uv(), x = r.sv() / 16, y = r.sv() / 16, z = r.sv() / 16;
      const qx = (r.u16() - 32768) / 32767, qy = (r.u16() - 32768) / 32767, qz = (r.u16() - 32768) / 32767, qw = (r.u16() - 32768) / 32767;
      const vx = r.sv() / 8, vy = r.sv() / 8, vz = r.sv() / 8;
      const fw = (r.u8() - 100) / 100, st = (r.u8() - 100) / 100, up = (r.u8() - 100) / 100, hp = r.u8() / 255, fl = r.u8();
      const ay = (r.u16() - 32768) / 1000, ap = (r.u16() - 32768) / 1000, th = r.u8() / 255;
      const v = this.vmap.get(nid); if (!v) continue;
      const mine = VEH.seated && VEH.seated.v === v, c0 = v.ctl, vd = this._vd;
      // the vehicles module's own mirror path: pose targets, smoothing and the wreck are its job
      vd.p[0] = x; vd.p[1] = y; vd.p[2] = z; vd.q[0] = qx; vd.q[1] = qy; vd.q[2] = qz; vd.q[3] = qw;
      vd.lv[0] = vx; vd.lv[1] = vy; vd.lv[2] = vz;
      vd.h = hp * v.maxHealth; vd.d = fl & 1 ? 1 : 0;
      vd.a = v.seats.map((q) => (q.turret ? [ay, ap] : 0));
      const cc = vd.c;
      if (mine) { cc[0] = c0.fw || 0; cc[1] = c0.st || 0; cc[2] = c0.pitch || 0; cc[3] = c0.roll || 0; cc[4] = c0.yaw || 0; cc[5] = c0.up ? 1 : 0; cc[6] = c0.down ? 1 : 0; cc[7] = c0.boost ? 1 : 0; }
      else { cc[0] = fw; cc[1] = st; cc[2] = 0; cc[3] = 0; cc[4] = 0; cc[5] = up > 0 ? 1 : 0; cc[6] = up < 0 ? 1 : 0; cc[7] = fl & 8 ? 1 : 0; }
      cc[8] = th; cc[9] = v.rpm || 0;
      VEH.applySnapshot(v, vd);
      v.onGround = !!(fl & 2); v.lamps = fl & 4 ? 1 : 0;
    }
  },
  // ---------------------------------------------------------------- voxel edits
  localEdit(e) {
    if (!this.active || !this.inMatch || e.c === 'net') return;
    if (this.isHost) this.outEdits.push({ x: e.x, y: e.y, z: e.z, v: e.v, o: e.o, skip: 0 });
    else this.outLocal.push({ x: e.x, y: e.y, z: e.z, v: e.v, o: e.o });
  },
  // set a block from the network even when its chunk is not loaded yet (it is kept as an edit and applied at generation)
  applyNet(x, y, z, v) {
    const w = Game.world;
    if (w.isLoaded(x, z)) { if ((w.getBlock(x, y, z)) !== v) BX.edit.set(x, y, z, v, 'net'); return; }
    const key = chunkKey(x >> 4, z >> 4); let m = w.edits.get(key); if (!m) w.edits.set(key, m = new Map());
    m.set(bidx(x & 15, y, z & 15), v);
  },
  onEDIT(from, r) {
    if (!this.inMatch) return;
    const hs = r.uv(), list = this.readEdits(r, []);
    this.stats.editRx += list.length;
    if (this.isHost) {
      const peer = NET.peers.get(from); if (!peer) return;
      const w = Game.world, fixes = [], acc = [];
      for (const e of list) {
        if (e.y <= 0 || e.y >= WORLD_H) continue;
        if (w.isLoaded(e.x, e.z)) {
          const cur = w.getBlock(e.x, e.y, e.z);
          if (cur === e.v) continue;
          if (cur !== e.o) { fixes.push({ x: e.x, y: e.y, z: e.z, v: cur, o: 0 }); const key = chunkKey(e.x >> 4, e.z >> 4); let m = w.edits.get(key); if (!m) w.edits.set(key, m = new Map()); m.set(bidx(e.x & 15, e.y, e.z & 15), cur); continue; }
        }
        this.applyNet(e.x, e.y, e.z, e.v);
        acc.push({ x: e.x, y: e.y, z: e.z, v: e.v, o: e.o, skip: from });
      }
      this.hseq++;
      const ack = new NetW(8 + fixes.length * 12).uv(this.hseq).uv(fixes.length); for (const f of fixes) this.writeEdit(ack, f);
      this.stats.fixes += fixes.length;
      NET.send(NS.EDITFIX, ack, { to: from, reliable: true });
      for (const peerId of this.live) {
        if (peerId === from) continue;
        const wr = new NetW(8 + acc.length * 12).uv(this.hseq).uv(acc.length); for (const e of acc) this.writeEdit(wr, e);
        NET.send(NS.EDIT, wr, { to: peerId, reliable: true });
      }
    } else {
      for (const e of list) this.applyNet(e.x, e.y, e.z, e.v);
      this.lastHSeq = Math.max(this.lastHSeq, hs);
    }
  },
  onEDITFIX(from, r) {
    if (this.isHost) return;
    const hs = r.uv(), list = this.readEdits(r, []);
    for (const e of list) this.applyNet(e.x, e.y, e.z, e.v);
    this.pendingAcks = Math.max(0, this.pendingAcks - 1);
    this.lastHSeq = Math.max(this.lastHSeq, hs);
  },
  onHASH(from, r) {
    if (this.isHost || !this.inMatch) return;
    const hs = r.uv(), hash = r.u32(), nveh = r.uv();
    this.hashLast = { hs, hash, nveh };
    if (hs !== this.lastHSeq || this.pendingAcks || this.outLocal.length) return;   // not at the same point yet
    const mine = this.editHash();
    if (mine === hash) { this.stats.hashOk++; this.hashBadRun = 0; }
    else {
      this.stats.hashBad++; this.hashBadRun++;
      console.warn('[net] edit hash mismatch', mine, hash);
      if (this.hashBadRun >= 2) { this.hashBadRun = 0; this.joining = false; this.requestState(); }
    }
  },

  // ---------------------------------------------------------------- state for late joiners
  encodeEdits(w) {
    const E = Game.world.edits; let nc = 0;
    for (const m of E.values()) if (m.size) nc++;
    w.uv(nc);
    for (const [key, m] of E) {
      if (!m.size) continue;
      const [cx, cz] = key.split(',').map(Number);
      w.sv(cx).sv(cz).uv(m.size);
      for (const [i, v] of m) w.uv(i).u16(v);
    }
  },
  decodeEdits(r) {
    const o = {}, nc = r.uv();
    for (let c = 0; c < nc; c++) { const cx = r.sv(), cz = r.sv(), n = r.uv(), a = new Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = r.uv(); a[i * 2 + 1] = r.u16(); } o[chunkKey(cx, cz)] = a; }
    return o;
  },
  onNEED(from, r) {
    this.stats.needRx = (this.stats.needRx | 0) + 1;
    if (!this.isHost || !this.inMatch) return;
    const peer = NET.peers.get(from); if (!peer) return;
    const inWorld = r.u8();
    this.live.delete(from);
    const w = new NetW(4096);
    w.json({ seed: NET.room.seed, area: NET.room.area, mode: NET.room.mode, match: NET.room.match, cheats: this.cheatsAllowed, time: Game.time, day: Game.day, weather: Game.weather.kind, hseq: this.hseq, seq: BX.edit.seq, inWorld });
    this.encodeEdits(w);
    this.stats.stateTx = (this.stats.stateTx | 0) + 1; this.stats.stateBytes = w.n;
    NET.send(NS.STATE, w, { to: from, reliable: true });
  },
  onSTATE(from, r) {
    this.stats.stateRx = (this.stats.stateRx | 0) + 1;
    if (this.isHost) return;
    const h = r.json(), edits = this.decodeEdits(r);
    h.edits = edits;
    if (this.inMatch && Game.world) {
      // already playing (a resync after a hash mismatch or a host change): apply the host's edits absolutely
      for (const key in edits) { const [cx, cz] = key.split(',').map(Number); const a = edits[key]; for (let i = 0; i < a.length; i += 2) { const idx = a[i], v = a[i + 1]; this.applyNet((cx << 4) | (idx & 15), idx >> 8, (cz << 4) | ((idx >> 4) & 15), v); } }
      this.lastHSeq = h.hseq; this.joining = false; this.pendingAcks = 0;
      NET.send(NS.READY, new NetW().uv(h.seq || 0), { to: 'host', reliable: true });
      return;
    }
    this.enterMatch(h);
  },
  onREADY(from, r) {
    if (!this.isHost) return;
    const seq = r.uv(), peer = NET.peers.get(from); if (!peer) return;
    // replay what changed since the state was cut, then add the vehicles
    const list = [];
    for (const e of BX.edit.since(seq)) list.push({ x: e.x, y: e.y, z: e.z, v: e.v, o: e.o });
    const w = new NetW(16 + list.length * 12).uv(this.hseq).uv(list.length); for (const e of list) this.writeEdit(w, e);
    NET.send(NS.EDIT, w, { to: from, reliable: true });
    this.cl.set(from, { last: new Map(), vlast: new Map(), phase: (this.cl.size * 7) % 30 });
    this.sendVehicleList(from);
    this.live.add(from);
    this.ensureRemote(peer);
    BX.emit('netjoin', peer.name, peer.netId);
    if (BX.hud.message) BX.hud.message(peer.name + ' joined the game');
  },

  // ---------------------------------------------------------------- vehicles
  seedVehicles() { this.scanVehicles(); },
  vrec(w, v) {
    w.uv(v.nid).str(v.type).f32(v.pos.x).f32(v.pos.y).f32(v.pos.z).f32(v.quat.x).f32(v.quat.y).f32(v.quat.z).f32(v.quat.w).u8(v.team || 0).f32(v.health).u8(v.dead ? 1 : 0);
    w.u8(v.seats.length); for (const s of v.seats) w.uv(s.netOwner || 0);
  },
  sendVehicleList(to) {
    const w = new NetW(512); w.u8(1).uv(VEH.list.filter((v) => v.nid).length);
    for (const v of VEH.list) if (v.nid) this.vrec(w, v);
    NET.send(NS.VSPAWN, w, { to, reliable: true });
  },
  scanVehicles() {
    if (!window.VEH) return;
    for (const v of VEH.list) {
      if (!v.nid) {
        v.nid = this.nextVid++; this.vmap.set(v.nid, v);
        for (const s of v.seats) if (s.occupant === 'player') s.netOwner = this.nid;
        if (this.live.size) { const w = new NetW(128); w.u8(0).uv(1); this.vrec(w, v); NET.send(NS.VSPAWN, w, { reliable: true }); }
      }
    }
    if (this.vmap.size > VEH.list.length) {
      for (const [nid, v] of [...this.vmap]) if (!VEH.list.includes(v)) {
        this.vmap.delete(nid);
        for (const s of v.seats) if (s.netOwner) this.seatTable.delete(s.netOwner);
        NET.send(NS.VDEL, new NetW(8).uv(nid), { reliable: true });
      }
    }
    this.stats.vehN = VEH.list.length;
  },
  onVSPAWN(from, r) {
    if (this.isHost || !this.inMatch) return;
    const full = r.u8(), n = r.uv(), seen = new Set();
    for (let i = 0; i < n; i++) {
      const nid = r.uv(), type = r.str(), x = r.f32(), y = r.f32(), z = r.f32(), qx = r.f32(), qy = r.f32(), qz = r.f32(), qw = r.f32(), team = r.u8(), hp = r.f32(), dead = r.u8(), ns = r.u8();
      const owners = []; for (let k = 0; k < ns; k++) owners.push(r.uv());
      seen.add(nid);
      let v = this.vmap.get(nid);
      if (!v) {
        if (!VEH.types[type]) continue;
        v = VEH.spawn(type, [x, y, z], 0, { team }); v.quat.set(qx, qy, qz, qw); v.nid = nid; v.remote = true; this.vmap.set(nid, v); v.syncVisual(0);
      }
      v.health = hp; if (dead) this.markDeadQuiet(v);
      owners.forEach((o, k) => this.applySeat(v, k, o));
    }
    if (full) for (const [nid, v] of [...this.vmap]) if (!seen.has(nid)) { this.vmap.delete(nid); VEH.remove(v); }
  },
  markDeadQuiet(v) { v.dead = true; v.health = 0; v.look.damage = 0.4; },
  onVDEL(from, r) {
    if (this.isHost) return;
    const nid = r.uv(), v = this.vmap.get(nid); if (!v) return;
    this.vmap.delete(nid); VEH.remove(v);
  },
  // seat bookkeeping on every machine: s.netOwner is the netId of the occupant, s.occupant is what VEH looks at
  applySeat(v, i, owner) {
    const s = v.seats[i]; if (!s) return;
    const prev = s.netOwner || 0;
    if (prev && prev !== owner) this.seatTable.delete(prev);
    s.netOwner = owner;
    if (owner) this.seatTable.set(owner, v.nid);
    if (owner === this.nid) { if (!s.occupant) s.occupant = 'player'; }
    else if (owner) s.occupant = 'net:' + owner;
    else if (s.occupant !== 'player' || prev !== this.nid) { s.occupant = null; }
    if (!owner) { s.netCtl = null; if (s.netAI) { s.netAI = false; if (i === 0) { if (v.aiNet) { v.ai = null; v.aiNet = false; } } else s.ai = null; } }
    else if (owner !== this.nid && this.isHost) s.netCtl = s.netCtl || { fire1: 0, fire2: 0, aimDir: V3(0, 0, -1) };
  },
  setSeat(v, i, owner) {
    this.applySeat(v, i, owner);
    const w = new NetW(12).uv(v.nid).u8(i).uv(owner);
    NET.send(NS.SEATS, w, { reliable: true });
  },
  onSEAT(from, r) {
    if (!this.isHost) return;
    const peer = NET.peers.get(from); if (!peer) return;
    const vnid = r.uv(), i = r.u8(), enter = r.u8(), v = this.vmap.get(vnid);
    if (!v || !v.seats[i]) return;
    const s = v.seats[i];
    if (enter) {
      if (v.dead || (s.netOwner && s.netOwner !== peer.netId) || (s.occupant && !s.netOwner)) { NET.send(NS.SEATS, new NetW(12).uv(vnid).u8(i).uv(s.netOwner || 0xfffffff), { to: from, reliable: true }); return; }
      // a player in one seat of this vehicle moves out of any other seat first
      v.seats.forEach((q, k) => { if (q.netOwner === peer.netId && k !== i) this.setSeat(v, k, 0); });
      this.setSeat(v, i, peer.netId);
      v.asleep = false;
    } else if (s.netOwner === peer.netId) this.setSeat(v, i, 0);
  },
  onSEATS(from, r) {
    if (this.isHost) return;
    const vnid = r.uv(), i = r.u8(), owner = r.uv(), v = this.vmap.get(vnid); if (!v) return;
    if (owner === 0xfffffff) { if (VEH.seated && VEH.seated.v === v && VEH.seated.seat.index === i) { VEH.seated.seat.netOwner = 0; VEH.exit(true); UI.toast('That seat is taken'); } return; }
    this.applySeat(v, i, owner);
  },
  // local player enters or leaves a vehicle (VEH.onEnter and VEH.onExit)
  localSeat(v, seat, enter) {
    if (!this.active || !this.inMatch || !v.nid) return;
    if (this.isHost) {
      if (enter) { v.seats.forEach((q, k) => { if (q.netOwner === this.nid && k !== seat.index) this.setSeat(v, k, 0); }); this.setSeat(v, seat.index, this.nid); }
      else v.seats.forEach((q, k) => { if (q.netOwner === this.nid) this.setSeat(v, k, 0); });
    } else {
      if (enter) { this.applySeat(v, seat.index, this.nid); NET.send(NS.SEAT, new NetW(8).uv(v.nid).u8(seat.index).u8(1), { to: 'host', reliable: true }); }
      else { v.seats.forEach((q, k) => { if (q.netOwner === this.nid) { q.netOwner = 0; this.seatTable.delete(this.nid); NET.send(NS.SEAT, new NetW(8).uv(v.nid).u8(k).u8(0), { to: 'host', reliable: true }); } }); }
    }
  },
  sendDrive() {
    const sd = VEH.seated; if (!sd || !sd.v.nid || this.isHost) return;
    const c = sd.v.ctl, w = this.W; w.n = 0;
    const ad = c.aimDir || V3(0, 0, -1);
    w.u8(NS.DRIVE); w.uv(sd.v.nid); w.u8(sd.seat.index);
    w.u8(Math.round((c.fw || 0) + 1)); w.u8(Math.round((c.st || 0) + 1)); w.u8((c.up ? 1 : 0) | (c.down ? 2 : 0) | (c.boost ? 4 : 0) | (sd.seat.inp && sd.seat.inp.fire1 ? 8 : 0) | (sd.seat.inp && sd.seat.inp.fire2 ? 16 : 0)); w.u8(Math.round((c.zx || 0) + 1)); w.u8(Math.round((c.qe || 0) + 1));
    w.u16(Math.round((Math.atan2(-ad.x, -ad.z) + Math.PI) / 6.2831853 * 65535)); w.u16(Math.round((Math.asin(clamp(ad.y, -1, 1)) + 1.6) / 3.2 * 65535));
    NET.send(w.b[0], w.b.subarray(1, w.n), { to: 'host', reliable: false });
  },
  onDRIVE(from, r) {
    if (!this.isHost) return;
    const peer = NET.peers.get(from); if (!peer) return;
    const vnid = r.uv(), si = r.u8(), v = this.vmap.get(vnid); if (!v || !v.seats[si] || v.seats[si].netOwner !== peer.netId) return;
    const fw = r.u8() - 1, st = r.u8() - 1, bits = r.u8(), zx = r.u8() - 1, qe = r.u8() - 1;
    const yaw = r.u16() / 65535 * 6.2831853 - Math.PI, pitch = r.u16() / 65535 * 3.2 - 1.6;
    const s = v.seats[si], nc = s.netCtl || (s.netCtl = { fire1: 0, fire2: 0, aimDir: V3(0, 0, -1) });
    nc.fw = fw; nc.st = st; nc.up = bits & 1 ? 1 : 0; nc.down = bits & 2 ? 1 : 0; nc.boost = bits & 4 ? 1 : 0; nc.fire1 = bits & 8 ? 1 : 0; nc.fire2 = bits & 16 ? 1 : 0; nc.zx = zx; nc.qe = qe;
    vDir(yaw, pitch, nc.aimDir); nc.yaw = yaw; nc.pitch = pitch;
    nc.t = performance.now();
  },
  // every rendered frame on the host: feed remote drivers' inputs to the vehicle
  driveRemote() {
    // a remote player's input drives the seat through the vehicles module's AI path (v.ai for the driver, seat.ai for gunners)
    for (const v of VEH.list) {
      for (let i = 0; i < v.seats.length; i++) {
        const s = v.seats[i], nc = s.netCtl; if (!s.netOwner || s.netOwner === this.nid || !nc) continue;
        if (performance.now() - (nc.t || 0) > 600) { nc.fw = nc.st = nc.up = nc.down = nc.boost = nc.fire1 = nc.fire2 = nc.zx = 0; }
        let a;
        if (i === 0) { a = v.ai || (v.ai = {}); v.aiNet = true; } else a = s.ai || (s.ai = {});
        s.netAI = true;
        a.throttle = nc.fw || 0; a.steer = nc.st || 0; a.collective = (nc.up ? 1 : 0) - (nc.down ? 1 : 0); a.brake = nc.up ? 1 : 0; a.boost = nc.boost ? 1 : 0; a.roll = nc.zx || 0;
        a.fire = nc.fire1 ? 1 : 0; a.fire2 = nc.fire2 ? 1 : 0;
        a.aimYaw = nc.yaw || 0; a.aimPitch = nc.pitch || 0; a.direct = false;
        v.asleep = false;
      }
    }
  },
  vehHit(v, amount, point, src) {
    if (this.isHost) return;
    NET.send(NS.VHIT, new NetW(16).uv(v.nid).f32(amount).f32(point ? point.x : v.pos.x).f32(point ? point.y : v.pos.y).f32(point ? point.z : v.pos.z), { to: 'host', reliable: true });
  },
  onVHIT(from, r) {
    if (!this.isHost) return;
    const v = this.vmap.get(r.uv()), amount = r.f32(), pt = V3(r.f32(), r.f32(), r.f32());
    if (v && amount > 0 && amount < 5000) VEH.hit(v, amount, pt, { name: this.nameOf((NET.peers.get(from) || {}).netId) });
  },

  // ---------------------------------------------------------------- shots, blasts, damage, deaths
  fx: {
    fire(origin, dir, weapon) { NetSync.sendShot({ id: 0, kind: 'bullet', pos: [origin.x, origin.y, origin.z], dir: [dir.x, dir.y, dir.z], speed: 0, dmg: 0, team: 0, weapon: weapon || '', power: 0, fuse: -1 }); },
    explode(pos, power) { NetSync.sendBlast({ pos: [pos.x, pos.y, pos.z], power: power || 1, seed: 0, team: 0, weapon: '' }); },
  },
  // a shot record from Ballistics (BX 'fire'): everyone else replays it as a visual projectile, the shooter's machine owns the hits
  sendShot(r) {
    if (!this.active || !this.inMatch || !this.live.size && this.isHost) return;
    const w = new NetW(72).u8(1).uv(this.nid).uv(r.id || 0).str(r.kind || 'bullet');
    w.f32(r.pos[0]).f32(r.pos[1]).f32(r.pos[2]).f32(r.dir[0]).f32(r.dir[1]).f32(r.dir[2]).f32(r.speed || 0).u8(r.team || 0).str(r.weapon || '').f32(r.power || 0).f32(r.fuse === undefined ? -1 : r.fuse);
    NET.send(NS.FX, w, { reliable: false });
  },
  sendBlast(r) {
    if (!this.active || !this.inMatch || !this.live.size && this.isHost) return;
    const w = new NetW(40).u8(2).uv(this.nid).f32(r.pos[0]).f32(r.pos[1]).f32(r.pos[2]).f32(r.power || 1).u32(r.seed >>> 0).u8(r.team || 0).str(r.weapon || '');
    NET.send(NS.FX, w, { reliable: false });
  },
  onFX(from, r) {
    if (!this.inMatch) return;
    const kind = r.u8(), nid = r.uv();
    if (nid === this.nid) return;
    if (kind === 1) {
      const id = r.uv(), ek = r.str(), px = r.f32(), py = r.f32(), pz = r.f32(), dx = r.f32(), dy = r.f32(), dz = r.f32(), speed = r.f32(), team = r.u8(), weapon = r.str(), power = r.f32(), fuse = r.f32();
      const ev = { nid, weapon, origin: V3(px, py, pz), dir: V3(dx, dy, dz) };
      const rp = Remotes.get(nid); if (rp) rp.fireT = 0.15;
      BX.emit('netfire', ev);
      if (window.Ballistics && typeof Ballistics.applyShot === 'function') {
        this._replay = true;
        try { Ballistics.applyShot({ id, kind: ek, pos: [px, py, pz], dir: [dx, dy, dz], speed, dmg: 0, team, weapon, power, fuse }, true); } catch (e) { console.warn('[net] shot replay', e); this.fallbackTracer(ev); }
        this._replay = false;
      } else if (window.Weapons && typeof Weapons.remoteFire === 'function') Weapons.remoteFire(ev); else this.fallbackTracer(ev);
    } else if (kind === 2) {
      const x = r.f32(), y = r.f32(), z = r.f32(), power = r.f32(), seed = r.u32(), team = r.u8(), weapon = r.str();
      if (window.Explosions && typeof BX.explode === 'function') {
        BX.emit('netexplode', { pos: V3(x, y, z), power, nid });
        // visuals only: the crater arrives as voxel edits, and the shooter's machine owns the damage
        try { BX.explode(V3(x, y, z), power, null, { seed, remote: true, netEvent: true, noCarve: true, noDamage: true, weapon }); } catch (e) { this.fxExplodeLocal(V3(x, y, z), power, nid); }
      } else this.fxExplodeLocal(V3(x, y, z), power, nid);
    }
  },
  fallbackTracer(ev) {
    const d = ev.dir.clone().normalize();
    Effects.parts.push({ type: 1, p: ev.origin.clone().addScaledVector(d, 0.8), v: d.clone().multiplyScalar(220), s: 0.05, grow: 0, c: [60, 48, 20], a: 1, life: 0.3, age: 0, rot: 0, g: 0 });
    for (let i = 0; i < 3; i++) Effects.parts.push({ type: 1, p: ev.origin.clone().addScaledVector(d, 0.7), v: d.clone().multiplyScalar(2 + Math.random() * 3).add(V3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)), s: 0.1, grow: 0.5, c: [40, 26, 8], a: 1, life: 0.06, age: 0, rot: 0, g: 0 });
    if (typeof VAudio !== 'undefined') VAudio.gun(ev.origin, 'bullet', 0.7);
  },
  fxExplodeLocal(pos, power, nid) {
    const ev = { pos, power, nid };
    BX.emit('netexplode', ev);
    if (typeof BX.netExplode === 'function') { BX.netExplode(ev); return; }
    for (let i = 0; i < 14 + power * 5; i++) { const d = V3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize(); Effects.parts.push({ type: 1, p: pos.clone().addScaledVector(d, Math.random() * power * 0.4), v: d.multiplyScalar(3 + Math.random() * 6 * Math.sqrt(power)), s: 0.5 + Math.random() * power * 0.4, grow: 1.2, c: [40, 16, 4], a: 1, life: 0.25 + Math.random() * 0.35, age: 0, rot: 0, g: -2 }); }
    if (typeof VAudio !== 'undefined') VAudio.boom(pos, power);
  },
  // ---------------------------------------------------------------- soldiers and the battle (host runs them, clients mirror)
  sendSoldiers() {
    if (!window.Soldiers || typeof Soldiers.serialize !== 'function') return;
    const rows = Soldiers.serialize();
    if (!rows.length && !this.soldN) return;
    this.soldN = rows.length;
    const w = this.W; w.n = 0;
    w.u8(NS.SOLD); w.uv(Math.min(rows.length, 60));
    for (let i = 0; i < rows.length && i < 60; i++) {
      const r = rows[i];
      w.uv(r[0]).u8(r[1] | 0).str(String(r[2] || '')).str(String(r[3] || '')).sv(r[4] * 16).sv(r[5] * 16).sv(r[6] * 16);
      w.u16((((r[7] % 6.2831853) + 6.2831853) % 6.2831853) / 6.2831853 * 65535).u8(Math.round(clamp(r[8] / 1.56, -1, 1) * 127) + 128).u8(clamp(Math.round(r[9]), 0, 255)).u8(r[10] | 0).u8(r[11] | 0);
    }
    NET.send(NS.SOLD, w.b.slice(1, w.n), { reliable: false });
  },
  onSOLD(from, r) {
    if (this.isHost || !this.inMatch || !window.Soldiers || typeof Soldiers.applySnapshot !== 'function') return;
    const n = r.uv(), rows = [];
    for (let i = 0; i < n; i++) {
      const id = r.uv(), team = r.u8(), cls = r.str(), era = r.str(), x = r.sv() / 16, y = r.sv() / 16, z = r.sv() / 16;
      const yaw = r.u16() / 65535 * 6.2831853, pitch = (r.u8() - 128) / 127 * 1.56, hp = r.u8(), st = r.u8(), fl = r.u8();
      rows.push([id, team, cls, era, x, y, z, yaw, pitch, hp, st, fl]);
    }
    Soldiers.applySnapshot(rows);
  },
  sendBattle() {
    if (!window.Battle || typeof Battle.serialize !== 'function') return;
    const s = Battle.serialize();
    NET.send(NS.BATTLE, new NetW(256).json(s || {}), { reliable: false });
  },
  onBATTLE(from, r) {
    if (this.isHost || !this.inMatch || !window.Battle) return;
    const s = r.json();
    this.battle = s && s.match ? s : null;
    if (typeof Battle.applySnapshot === 'function' && Battle.active) Battle.applySnapshot(this.battle);
    this.showBattle();
  },
  showBattle() {
    const b = this.battle; if (Battle.active) return;
    const el = this._bel || (this._bel = BX.hud.panel('bx-netbattle'));
    if (!b) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.style.cssText = 'position:absolute;top:44px;left:50%;transform:translateX(-50%);padding:4px 14px;border-radius:999px;background:rgba(14,18,22,.55);border:1px solid rgba(255,255,255,.14);font:600 13px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#eef0ec;pointer-events:none';
    const t = b.t || [0, 0, 0, 0];
    el.textContent = (b.match === 'tdm' ? 'Team deathmatch' : 'Conquest') + '   Larkspur ' + t[0] + '   Cinder ' + t[1];
  },
  // a client shot a soldier it only mirrors: the host owns the soldier, so the hit goes there
  soldierHit(target, amount, kind, info) {
    const w = new NetW(24).uv(target.id | 0).f32(amount).str(kind || 'shot').str(String((info && info.weapon) || ''));
    NET.send(NS.SHIT, w, { to: 'host', reliable: true });
  },
  onSHIT(from, r) {
    if (!this.isHost || !window.Soldiers) return;
    const peer = NET.peers.get(from); if (!peer) return;
    const id = r.uv(), n = r.f32(), kind = r.str(), wp = r.str();
    if (!(n > 0) || n > 400) return;
    const s = Soldiers.list.find((o) => o.id === id && !o.remote); if (!s) return;
    const rp = this.ensureRemote(peer);
    const src = rp && rp.damageable ? rp.damageable : { team: peer.team || 1, name: peer.name, isPlayer: false };
    BX.damage(s, n, src, kind, { weapon: wp });
  },
  // damage to a remote player, called by the proxy damageable on the shooter's machine
  sendHit(rp, n, source, kind, info) {
    const wp = (info && info.weapon) || '';
    if (this.isHost) { this.forwardDamage(rp.nid, this.nid, n, kind || 'shot', String(wp)); return; }
    NET.send(NS.HIT, new NetW(32).uv(rp.nid).f32(n).str(kind || 'shot').str(String(wp)), { to: 'host', reliable: true });
  },
  onHIT(from, r) {
    if (!this.isHost) return;
    const peer = NET.peers.get(from); if (!peer) return;
    const victim = r.uv(), n = r.f32(), kind = r.str(), wp = r.str();
    if (!(n > 0) || n > 400) return;
    this.forwardDamage(victim, peer.netId, n, kind, wp);
  },
  forwardDamage(victimNid, attackerNid, n, kind, wp) {
    if (victimNid === this.nid) { this.applyDamage(attackerNid, n, kind, wp); return; }
    const vp = this.peerByNid(victimNid); if (!vp) return;
    NET.send(NS.DMG, new NetW(32).uv(attackerNid).f32(n).str(kind).str(wp), { to: vp.id, reliable: true });
  },
  onDMG(from, r) { this.applyDamage(r.uv(), r.f32(), r.str(), r.str()); },
  applyDamage(attackerNid, n, kind, wp) {
    if (!Game.player || Game.player.dead) return;
    const src = Remotes.get(attackerNid);
    this._lastAttacker = { nid: attackerNid, t: performance.now(), how: wp || kind };
    this._noFeed = true;
    try { BX.damage(BX.player, n, src ? src.damageable : null, kind, { weapon: wp, from: src ? src.pos : null }); } finally { this._noFeed = false; }
  },
  reportDeath() {
    const la = this._lastAttacker && performance.now() - this._lastAttacker.t < 8000 ? this._lastAttacker : null;
    const killer = la ? la.nid : 0, how = la ? la.how : (Game.player.deathCause || 'fall');
    if (this.isHost) this.handleDeath(this.nid, killer, how);
    else NET.send(NS.DEATH, new NetW(16).uv(killer).str(how), { to: 'host', reliable: true });
  },
  onDEATH(from, r) { if (!this.isHost) return; const peer = NET.peers.get(from); if (peer) this.handleDeath(peer.netId, r.uv(), r.str()); },
  handleDeath(victimNid, killerNid, how) {
    const vp = this.peerByNid(victimNid), kp = killerNid ? this.peerByNid(killerNid) : null;
    if (!vp) return;
    NET.setScore(vp.id, { d: (vp.d | 0) + 1 });
    if (kp && kp.id !== vp.id) NET.setScore(kp.id, { k: (kp.k | 0) + 1, score: (kp.score | 0) + 100 });
    NET.send(NS.KILL, new NetW(32).uv(killerNid).uv(victimNid).str(how), { reliable: true });
    this.showKill(killerNid, victimNid, how);
  },
  onKILL(from, r) { if (!this.isHost) this.showKill(r.uv(), r.uv(), r.str()); },
  showKill(killerNid, victimNid, how) {
    const kn = killerNid ? this.nameOf(killerNid) : 'The world', vn = this.nameOf(victimNid);
    BX.hud.kill(kn, vn, how);
    BX.emit('netkill', kn, vn, how);
  },

  // ---------------------------------------------------------------- cheat commands and settings
  cheatCmd(kind, args) {
    if (!this.active) { if (window.Cheats) Cheats.applyWorld(kind, args); return; }
    if (this.isHost) { this.runCmd(this.nid, kind, args); return; }
    NET.send(NS.CMD, new NetW(64).json({ k: kind, a: args }), { to: 'host', reliable: true });
  },
  runCmd(nid, kind, a) {
    if (!this.cheatsAllowed) return;
    if (kind === 'bring') {
      const tp = this.peerByNid(a[0]); if (!tp) return;
      if (tp.id === NET.myId) { if (window.Cheats) Cheats.teleport(a[1], a[3], a[2]); return; }
      NET.send(NS.TP, new NetW(16).f32(a[1]).f32(a[2]).f32(a[3]), { to: tp.id, reliable: true });
    } else if (window.Cheats) Cheats.applyWorld(kind, a);
  },
  onCMD(from, r) { if (!this.isHost) return; const peer = NET.peers.get(from); if (!peer) return; const o = r.json(); this.runCmd(peer.netId, o.k, o.a || []); },
  onCFG(from, r) { if (this.isHost) return; this.cheatsAllowed = !!r.u8(); if (NET.room) NET.room.cheatsOn = this.cheatsAllowed; if (window.Cheats) Cheats.refresh(); BX.hud.message('The host turned cheats ' + (this.cheatsAllowed ? 'on' : 'off')); },
  onTP(from, r) {
    const x = r.f32(), y = r.f32(), z = r.f32(), p = Game.player; if (!p || !this.inMatch) return;
    if (VEH.seated) VEH.exit(true);
    p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.peakY = null;
  },
  onENV(from, r) {
    if (this.isHost || !this.inMatch) return;
    const t = r.f32(), day = r.u16(), wk = NS_WEATHER[r.u8()];
    let d = t - Game.time; if (d > 12) d -= 24; if (d < -12) d += 24;
    if (Math.abs(d) > 0.08) Game.time = ((t % 24) + 24) % 24; Game.day = day;
    if (wk && Game.weather.kind !== wk) Game.setWeather(wk, false);
  },
  onSTART() { if (!this.isHost) { this.joining = false; this.requestState(); } },

  // ---------------------------------------------------------------- debug readout for F3
  debugText() {
    if (!this.active) return '';
    const s = this.stats, st = NET.stats, L = [];
    L.push(`net ${this.isHost ? 'HOST' : 'client'} room ${NET.code}  ${NET.transportLabel()}  players ${NET.peers.size}`);
    L.push(`tx ${(st.txRate / 1024).toFixed(1)} KB/s  rx ${(st.rxRate / 1024).toFixed(1)} KB/s  ping ${NET.isHost ? [...NET.peers.values()].filter((p) => p.id !== NET.myId).map((p) => p.ping | 0).join('/') : NET.pingTo()} ms`);
    L.push(`hseq ${this.lastHSeq || this.hseq}  edit hash ok ${s.hashOk} bad ${s.hashBad}  fixes ${s.fixes}  vehicles ${VEH.list.length}  snap avg ${s.snapN ? (s.snapTx / s.snapN) | 0 : 0} B max ${s.snapMax} B`);
    return L.join('\n');
  },

  // ---------------------------------------------------------------- per frame
  update(dt) {
    if (!this.active || !this.inMatch) return;
    if (this.isHost) this.driveRemote();
    Remotes.update(dt, performance.now() / 1000);
  },
  init() {
    window.NetSync = this; window.Remotes = Remotes; if (window.__ashlar) { window.__ashlar.NetSync = this; window.__ashlar.NET = NET; window.__ashlar.Remotes = Remotes; }
    Remotes.init();
    const on = (t, fn) => NET.on('msg:' + t, (from, r) => { try { fn.call(this, from, r); } catch (e) { console.error('NetSync msg ' + t, e); window.__lastError = String(e.stack || e); } });
    on(NS.PST, this.onPST); on(NS.SNAP, this.onSNAP); on(NS.EDIT, this.onEDIT); on(NS.EDITFIX, this.onEDITFIX); on(NS.NEED, this.onNEED); on(NS.STATE, this.onSTATE); on(NS.READY, this.onREADY);
    on(NS.VSPAWN, this.onVSPAWN); on(NS.VDEL, this.onVDEL); on(NS.SEAT, this.onSEAT); on(NS.SEATS, this.onSEATS); on(NS.DRIVE, this.onDRIVE); on(NS.FX, this.onFX); on(NS.HIT, this.onHIT); on(NS.DMG, this.onDMG);
    on(NS.KILL, this.onKILL); on(NS.CMD, this.onCMD); on(NS.CFG, this.onCFG); on(NS.ENV, this.onENV); on(NS.HASH, this.onHASH); on(NS.TP, this.onTP); on(NS.START, this.onSTART); on(NS.VHIT, this.onVHIT); on(NS.DEATH, this.onDEATH); on(NS.SOLD, this.onSOLD); on(NS.BATTLE, this.onBATTLE); on(NS.SHIT, this.onSHIT);
    NET.on('roster', () => this.onRoster());
    NET.on('peerleave', (p) => { if (this.inMatch) this.dropRemote(p.netId); });
    NET.on('welcome', (o) => {
      this.active = true; this.isHost = false; this.nid = NET.joinOrder; this.cheatsAllowed = o.room.cheatsOn !== false;
      if (o.phase === 'playing' && !this.inMatch) this.requestState();
    });
    NET.on('phase', (ph) => { if (ph === 'playing' && !NET.isHost && !this.inMatch) this.requestState(); });
    NET.on('host', (on2) => { if (on2) { this.isHost = true; this.nid = NET.joinOrder; if (this.inMatch) this.becomeHost(); } else this.isHost = false; });
    NET.on('hostchange', () => { if (this.inMatch && !NET.isHost) { this.isHost = false; this.joining = false; this.pendingAcks = 0; setTimeout(() => this.requestState(), 600 + Math.random() * 400); } });
    NET.on('left', () => { if (this.active) this.cleanup(); });
    BX.on('edit', (e) => this.localEdit(e));
    // my shots and blasts, as plain records from the combat module (Ballistics.fire and Explosions.explode)
    BX.on('fire', (rec) => { if (rec && rec.pos && rec.dir && !this._replay) this.sendShot(rec); });
    BX.on('explode', (rec) => { if (rec && rec.pos && !this._fxMute) this.sendBlast(rec); });
    // hits on soldiers that a client only mirrors go to the host
    const dmg0 = BX.damage.bind(BX);
    BX.damage = (target, amount, source, kind, info) => {
      if (target && target.kind === 'soldier' && target.remote && this.active && this.inMatch && !this.isHost) {
        if (!target.alive() || !(amount > 0) || target.civilian) return 0;
        this.soldierHit(target, amount, kind, info); return amount;
      }
      return dmg0(target, amount, source, kind, info);
    };
    // a replayed projectile only draws its flight: the blast comes from the explode event, not from its own detonation
    if (window.Explosions) { const ex0 = Explosions.explode.bind(Explosions); Explosions.explode = (pos, power, src, opts) => { if (opts && opts.remote && !opts.netEvent) return; return ex0(pos, power, src, opts); }; }
    // keep the kill feed from showing my own death twice
    const kill0 = BX.hud.kill.bind(BX.hud);
    BX.hud.kill = (a, b, c) => { if (!this._noFeed) kill0(a, b, c); };
    // vehicle seats
    const onEnter0 = VEH.onEnter, onExit0 = VEH.onExit;
    VEH.onEnter = (v, seat) => { if (onEnter0) onEnter0(v, seat); this.localSeat(v, seat, true); };
    VEH.onExit = (v) => { if (onExit0) onExit0(v); this.localSeat(v, null, false); };
    // clients do not run the world physics (the host does and sends the edits)
    const tp0 = World.prototype.tickPhysics;
    World.prototype.tickPhysics = function (a, b, c) { if (NetSync.suppressPhysics) { this.fluid.clear(); return; } return tp0.call(this, a, b, c); };
    // leaving to the title leaves the room
    const st0 = Game.showTitle.bind(Game);
    Game.showTitle = function () { if (NetSync.active) NetSync.leave(); return st0(); };
    // the F3 overlay
    const ud0 = UI.updateDebug.bind(UI);
    UI.updateDebug = function (game, stats) { ud0(game, stats); if (UI.debug && game.player && NetSync.active) UI.debugEl.textContent += '\n' + NetSync.debugText(); };
  },
  becomeHost() {
    // this machine takes over the simulation: its copies of the vehicles become the real ones
    this.hseq = this.lastHSeq; this.live.clear(); this.cl.clear(); this.outLocal.length = 0; this.pendingAcks = 0; this.suppressPhysics = false;
    let max = 0; for (const [nid, v] of this.vmap) { v.remote = false; v.net = null; v.asleep = false; max = Math.max(max, nid); }
    this.nextVid = max + 1;
    for (const v of VEH.list) v.seats.forEach((s) => { if (s.netOwner && s.netOwner !== this.nid) s.netCtl = s.netCtl || { fire1: 0, fire2: 0, aimDir: V3(0, 0, -1) }; });
    BX.hud.message('You are now the host');
    if (window.Cheats) Cheats.refresh();
  },
};
let _areaSrcSpawn = null;
BX.register({ name: 'netsync', order: 70, init() { NetSync.init(); }, fixed() { NetSync.fixed(); }, update(dt) { NetSync.update(dt); } });
