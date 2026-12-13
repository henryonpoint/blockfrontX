// ================================================================ BX: beds (respawn point and sleeping through the night)
// Using a bed sets your respawn point there (the "Respawn" button after a death brings you back beside it, as long as
// the bed is still standing). From dusk to dawn it also puts you to sleep: the view fades and, once every player in
// the world is asleep, the night is skipped to morning. Alone that is a couple of seconds; online the host counts
// sleepers (message 48 from each player) and tells everyone how many are in bed (message 49); the host's clock then
// carries the new morning to everyone. Moving, jumping or the Wake button gets you up again.
const BED_MSG = { SLEEP: 48, COUNT: 49 };
const Beds = {
  sleeping: false, bed: null, t: 0, asleep: 0, total: 1, hostSleepers: new Set(), hostT: 0, el: null,

  night() { return Game.time >= 18.6 || Game.time < 5.6; },
  // the foot half of a bed from either half, or null
  foot(x, y, z) {
    const v = Game.world.getBlock(x, y, z);
    if ((v & 255) !== B.bed) return null;
    const meta = v >> 8, d = BED_DIR[meta & 3];
    if (meta & 4) { x -= d[0]; z -= d[1]; }
    return [x, y, z, meta & 3];
  },
  use(hit) {
    const p = Game.player, f = this.foot(hit.x, hit.y, hit.z);
    if (!p || !f || this.sleeping) return;
    const had = p.bedPos && p.bedPos.join(',') === f.slice(0, 3).join(',');
    p.bedPos = f.slice(0, 3);
    if (!this.night()) { BX.hud.message(had ? 'You can only sleep at night' : 'Respawn point set. You can sleep here at night'); return; }
    if (Creatures.list.some((c) => c.spec.hostile && c.pos.distanceTo(p.pos) < 10)) { BX.hud.message('You can not sleep now, something is prowling nearby'); return; }
    if (window.VEH && VEH.seated) return;
    if (!had) BX.hud.message('Respawn point set');
    this.start(f);
  },
  start(f) {
    const p = Game.player, d = BED_DIR[f[3]];
    this.sleeping = true; this.bed = f; this.t = 0; this.wasFlying = p.flying;
    this.spot = V3(f[0] + 0.5 + d[0] * 0.75, f[1] + 0.56, f[2] + 0.5 + d[1] * 0.75);
    this.yaw = Math.atan2(d[0], d[1]); // looking from the pillow toward the foot of the bed
    p.flying = false;
    this.send(true);
    this.overlay(true);
  },
  wake(text) {
    if (!this.sleeping) return;
    const p = Game.player;
    this.sleeping = false; this.bed = null; this.overlay(false); this.send(false);
    if (p) { p.flying = this.wasFlying && p.mode === 'creative'; p.pos.y += 0.1; p.vel.set(0, 0, 0); }
    if (text) BX.hud.message(text);
  },
  send(on) {
    if (!(window.NetSync && NetSync.active && NetSync.inMatch)) return;
    if (NetSync.isHost) { if (on) this.hostSleepers.add(NET.myId); else this.hostSleepers.delete(NET.myId); }
    else NET.send(BED_MSG.SLEEP, new NetW(4).u8(on ? 1 : 0), { to: 'host', reliable: true });
  },
  // after a death: back beside the bed if it is still there and there is room
  respawnSpot(p) {
    if (!p.bedPos) return null;
    const [x, y, z] = p.bedPos, f = this.foot(x, y, z), w = Game.world;
    if (!f) { p.bedPos = null; BX.hud.message('Your bed is gone, so you woke up at camp'); return null; }
    const d = BED_DIR[f[3]], halves = [[x, z], [x + d[0], z + d[1]]];
    for (const [hx, hz] of halves) for (const [ox, oz] of [[d[1], -d[0]], [-d[1], d[0]], [d[0], d[1]], [-d[0], -d[1]]]) {
      const cx = hx + ox, cz = hz + oz;
      if (halves.some(([a, b]) => a === cx && b === cz)) continue;
      if (!T_SOLID[w.getId(cx, y - 1, cz)] || T_SOLID[w.getId(cx, y, cz)] || T_SOLID[w.getId(cx, y + 1, cz)]) continue;
      return V3(cx + 0.5, y, cz + 0.5);
    }
    BX.hud.message('Your bed was blocked, so you woke up at camp');
    return null;
  },
  overlay(on) {
    if (!this.el) {
      const el = this.el = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;z-index:40;pointer-events:none;background:#05070c;opacity:0;transition:opacity 1.2s;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:18vh;font:500 15px system-ui,-apple-system,Segoe UI,sans-serif;color:#d8dde6;gap:12px';
      this.label = document.createElement('div'); el.appendChild(this.label);
      const b = document.createElement('button'); b.textContent = 'Wake up'; b.type = 'button';
      b.style.cssText = 'pointer-events:auto;font:inherit;padding:10px 22px;border-radius:22px;border:1px solid #ffffff40;background:#ffffff18;color:inherit;cursor:pointer';
      const go = (e) => { e.preventDefault(); e.stopPropagation(); this.wake(); };
      b.addEventListener('click', go); b.addEventListener('touchend', go, { passive: false });
      el.appendChild(b);
      document.body.appendChild(el);
    }
    this.el.style.display = 'flex';
    requestAnimationFrame(() => { if (this.el) this.el.style.opacity = on ? '0.88' : '0'; });
    if (!on) setTimeout(() => { if (!this.sleeping && this.el) this.el.style.display = 'none'; }, 1300);
  },
  morning() {
    if (Game.time >= 12) Game.day++;
    Game.time = 6.2;
    if (Game.weather && Game.weather.kind === 'storm' && Game.setWeather) Game.setWeather('cloudy', false);
  },

  init() {
    // the death screen's respawn uses the bed
    const orig = Game.respawn.bind(Game);
    Game.respawn = () => {
      const p = Game.player, s = p && this.respawnSpot(p), keep = p && p.spawn.clone();
      if (s) p.spawn.copy(s);
      orig();
      if (s) p.spawn.copy(keep);
    };
    BX.on('netleave', () => { this.hostSleepers.clear(); });
    NET.on('msg:' + BED_MSG.SLEEP, (from, r) => { if (!NetSync.isHost) return; if (r.u8()) this.hostSleepers.add(from); else this.hostSleepers.delete(from); });
    NET.on('msg:' + BED_MSG.COUNT, (from, r) => { if (NetSync.isHost) return; this.asleep = r.u8(); this.total = r.u8(); });
  },
  update(dt) {
    const p = Game.player;
    const online = window.NetSync && NetSync.active && NetSync.inMatch;
    // host: count everyone in bed, tell them, and bring the morning once all are asleep for a moment
    if (online && NetSync.isHost) {
      for (const id of this.hostSleepers) if (id !== NET.myId && !NET.peers.has(id)) this.hostSleepers.delete(id);
      const total = Math.max(1, NET.peers.size + (NET.peers.has(NET.myId) ? 0 : 1)), asleep = this.hostSleepers.size;
      if (asleep !== this.asleep || total !== this.total) { this.asleep = asleep; this.total = total; NET.send(BED_MSG.COUNT, new NetW(4).u8(asleep).u8(total), { reliable: true }); }
      this.hostT = asleep > 0 && asleep >= total && this.night() ? this.hostT + dt : 0;
      if (this.hostT > 2.5) { this.hostT = 0; this.morning(); }
    }
    if (!this.sleeping || !p) return;
    if (p.dead || (window.VEH && VEH.seated) || Game.state === 'title') { this.wake(); return; }
    if (Game.state !== 'playing') return; // paused: stay in bed
    // stay in bed; moving or jumping gets you up
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].some((k) => p.keys.has(k))) { this.wake(); return; }
    const f = this.foot(this.bed[0], this.bed[1], this.bed[2]);
    if (!f) { this.wake('Your bed was broken'); return; }
    p.pos.copy(this.spot); p.vel.set(0, 0, 0); p.yaw = p.camYaw = this.yaw; p.pitch = p.camPitch = -0.12;
    this.t += dt;
    if (!online) { this.asleep = 1; this.total = 1; }
    this.label.textContent = this.total > 1 ? `Sleeping. ${this.asleep} of ${this.total} players are in bed` : 'Sleeping';
    if (!this.night()) { this.wake('Good morning'); return; }
    if (!online && this.t > 2.6) this.morning();
  },
};
window.Beds = Beds;
BX.register({ name: 'beds', init() { Beds.init(); }, update(dt) { Beds.update(dt); } });
