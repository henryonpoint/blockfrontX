// ================================================================ more cheats in Blockfront's spirit (registered through window.CHEATS)
/*
  Commands (type them in the cheat console, backquote key):
    nuke             a huge, slow blooming blast where you aim (at least 60 m away): a deep crater and a mushroom cloud
    airstrike        a line of bombs falls across the spot you aim at
    army <n>         n friendly soldiers (default 6, at most 16) who follow you and fight
    rift <n>         a wave of rift creatures around you (default 8); they do not burn in daylight
    moon             travel to Selene Base (and back again from the Moon)
    tiny / giant / normal   player scale (half size, double size, normal)
  Civilians are never harmed: every blast goes through BX.damage, which skips them.
  CheatsMore.mushrooms, CheatsMore.followers are the live effects (window.CheatsMore).
*/
const CheatsMore = {
  name: 'cheatsmore', order: 72,
  mushrooms: [], followers: [], strikes: [], rifts: [], scale: 1,
  init() {
    window.CheatsMore = this;
    // player scale changes the body height (and the eye) for tiny and giant modes
    const desc = Object.getOwnPropertyDescriptor(Player.prototype, 'height');
    if (desc && desc.get) Object.defineProperty(Player.prototype, 'height', { configurable: true, get() { return desc.get.call(this) * (this.scaleK || 1); } });
    const tryAdd = () => {
      const R = window.CHEATS; if (!R || !R.add) return false;
      R.add('nuke', 'nuke: a huge slow blast where you aim', () => this.nuke());
      R.add('airstrike', 'airstrike: bombs fall across where you aim', () => this.airstrike());
      R.add('army', 'army <n>: friendly soldiers follow you', (a) => this.army(parseInt(a && a[0], 10) || 6));
      R.add('rift', 'rift <n>: a wave of rift creatures', (a) => this.rift(parseInt(a && a[0], 10) || 8));
      R.add('moon', 'moon: travel to the Moon and back', () => { if (!window.Areas) return 'No travel here'; Areas.travel(Areas.isMoon ? 'heartlands' : 'moon'); return Areas.isMoon ? 'Heading home' : 'Countdown to the Moon'; });
      R.add('tiny', 'tiny: half size', () => this.setScale(0.5));
      R.add('giant', 'giant: double size', () => this.setScale(2));
      R.add('normal', 'normal: normal size', () => this.setScale(1));
      return true;
    };
    if (!tryAdd()) setTimeout(tryAdd, 0);
  },
  _aim(range = 300) {
    const p = Game.player; if (!p) return null;
    const eye = p.eyePos(), look = p.lookDir();
    const h = Game.world.raycast(eye, look, range);
    return h ? V3(h.px, h.py, h.pz) : eye.clone().addScaledVector(look, Math.min(range, 140));
  },
  // ---------------------------------------------------------------- nuke
  nuke() {
    const p = Game.player; if (!p) return '';
    let at = this._aim(400);
    const d = Math.hypot(at.x - p.pos.x, at.z - p.pos.z);
    if (d < 60) { const look = p.lookDir(); at = V3(p.pos.x + look.x / Math.hypot(look.x, look.z || 1e-6) * 70, 0, p.pos.z + look.z / Math.hypot(look.x, look.z || 1e-6) * 70); at.y = Game.world.surfaceY(Math.floor(at.x), Math.floor(at.z)) + 1; }
    this.mushrooms.push({ pos: at.clone(), t: 0, stage: 0, seed: Math.random() * 1000 });
    BX.hud.message('Nuke inbound', { color: '#ffb08a', time: 3 });
    return 'Nuke away';
  },
  _nukeStep(m, dt) {
    m.t += dt;
    const P = m.pos;
    // staged blasts spread the crater work over a few ticks: centre, then a ring, then deeper
    if (m.stage === 0 && m.t > 0.05) { m.stage = 1; Explosions.explode(P.clone(), 7, null, { weapon: 'nuke' }); Weapons.shake(1.6); this._boom(P, 1); }
    if (m.stage === 1 && m.t > 0.5) { m.stage = 2; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + m.seed; Explosions.explode(V3(P.x + Math.cos(a) * 7, P.y - 1, P.z + Math.sin(a) * 7), 5.5, null, { weapon: 'nuke' }); } Weapons.shake(1.2); }
    if (m.stage === 2 && m.t > 1.1) { m.stage = 3; Explosions.explode(V3(P.x, P.y - 5, P.z), 6, null, { weapon: 'nuke' }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; Explosions.explode(V3(P.x + Math.cos(a) * 13, P.y - 2, P.z + Math.sin(a) * 13), 4, null, { weapon: 'nuke', noDamage: true }); } }
    // the shock wave pushes the player when it passes
    const p = Game.player;
    if (p && !m.hitPlayer) { const d = Math.hypot(p.pos.x - P.x, p.pos.z - P.z); if (m.t * 120 > d) { m.hitPlayer = true; const k = clamp(1 - d / 300, 0, 1); Weapons.shake(0.6 + k); if (k > 0.2) { p.vel.x += (p.pos.x - P.x) / d * 9 * k; p.vel.z += (p.pos.z - P.z) / d * 9 * k; p.vel.y += 4 * k; } } }
    return m.t < 24;
  },
  _boom(P, k) { if (Audio.ready) { Audio.burst({ buf: 'brown', type: 'lowpass', freq: 160, gain: 1.2 * k, attack: 0.05, decay: 5, sweep: 0.3 }); Audio.burst({ buf: 'pink', type: 'lowpass', freq: 900, gain: 0.7 * k, attack: 0.02, decay: 2.5 }); } },
  // ---------------------------------------------------------------- airstrike
  airstrike() {
    const p = Game.player; if (!p) return '';
    const at = this._aim(300), look = p.lookDir();
    const fx = look.x, fz = look.z, l = Math.hypot(fx, fz) || 1;
    // a stick of bombs across the aim point, released high up, a little apart in time
    for (let i = 0; i < 9; i++) {
      const s = (i - 4) * 7;
      this.strikes.push({ t: 1.5 + i * 0.22, x: at.x + fz / l * s, z: at.z - fx / l * s, y: at.y + 90 });
    }
    if (Audio.ready) Audio.tone({ type: 'sawtooth', freq: 90, end: 70, gain: 0.08, attack: 1.2, decay: 2.5, filter: 400, q: 1 });
    return 'Bombers inbound';
  },
  // ---------------------------------------------------------------- army
  army(n) {
    const p = Game.player; if (!p) return '';
    n = clamp(n, 1, 16);
    const era = Weapons.currentEra(), cls = ['assault', 'medic', 'support', 'engineer', 'assault', 'recon'];
    const squad = { id: 700 + Math.floor(Math.random() * 100), team: 1, members: [], objective: p.pos.clone(), objIdx: -1 };
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283, at = Game.safeStand(Math.floor(p.pos.x + Math.cos(a) * 4), Math.floor(p.pos.z + Math.sin(a) * 4));
      const s = Soldiers.spawn(1, cls[i % cls.length], at, { era, squad, yaw: p.yaw });
      new Brain(s); s.follower = true; s.brain.objective = V3().copy(p.pos); s.brain.objectiveRun = true;
      squad.members.push(s); this.followers.push(s);
    }
    return n + ' soldiers follow you';
  },
  // ---------------------------------------------------------------- rift creatures
  rift(n) {
    const p = Game.player; if (!p) return '';
    n = clamp(n, 1, 20);
    let made = 0;
    for (let i = 0; i < n * 3 && made < n; i++) {
      const a = Math.random() * 6.283, r = 16 + Math.random() * 14, x = Math.floor(p.pos.x + Math.cos(a) * r), z = Math.floor(p.pos.z + Math.sin(a) * r);
      if (!Game.world.isLoaded(x, z)) continue;
      const s = Creatures.standable(Game.world, x, z, p.pos.y + 2, 14); if (!s) continue;
      const c = Creatures.spawn(Math.random() < 0.65 ? 'gloamstalker' : 'hollowlantern', x + 0.5, s.y, z + 0.5);
      c.rift = true; c.state = 'chase'; this.rifts.push(c); made++;
      Effects.ember(V3(x + 0.5, s.y + 1, z + 0.5), [0.6, 0.3, 1]);
    }
    return made + ' rift creatures';
  },
  setScale(k) {
    const p = Game.player; if (!p) return '';
    if (k > 1 && aabbHits(Game.world, p.pos.x, p.pos.y, p.pos.z, 0.29, 1.8 * k)) return 'No room to grow here';
    p.scaleK = k; p.eye = 1.62 * k; this.scale = k;
    if (BX.cheats && BX.cheats.mods) { BX.cheats.mods.speed = k === 1 ? 1 : k > 1 ? 1.4 : 0.75; BX.cheats.mods.jump = k > 1 ? 1.35 : 1; }
    return k === 1 ? 'Normal size' : k > 1 ? 'Giant' : 'Tiny';
  },
  fixed(dt) {
    for (let i = this.mushrooms.length - 1; i >= 0; i--) if (!this._nukeStep(this.mushrooms[i], dt)) this.mushrooms.splice(i, 1);
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i]; s.t -= dt;
      if (s.t <= 0) { this.strikes.splice(i, 1); Ballistics.fire({ pos: V3(s.x, s.y, s.z), dir: V3(0, -1, 0), speed: 40, dmg: 300, kind: 'shell40', src: BX.player, team: 1, weapon: 'airstrike', grav: 1, power: 2.4 }); }
    }
    // followers keep near the player, a few metres behind
    const p = Game.player;
    this.followers = this.followers.filter((s) => Soldiers.list.includes(s) && !s.dead);
    if (p && this.followers.length) {
      this._fT = (this._fT || 0) - dt;
      if (this._fT <= 0) {
        this._fT = 1;
        this.followers.forEach((s, i) => {
          if (!s.brain) return;
          const a = p.yaw + Math.PI + (i - (this.followers.length - 1) / 2) * 0.35, r = 4 + (i % 3) * 1.5;
          s.brain.objective.set(p.pos.x - Math.sin(a) * r, p.pos.y, p.pos.z - Math.cos(a) * r);
          s.brain.objectiveRun = s.pos.distanceTo(p.pos) > 12; s.brain.objectiveHold = !s.brain.objectiveRun;
        });
      }
    }
    // rift creatures shrug off the sun
    this.rifts = this.rifts.filter((c) => Creatures.list.includes(c));
    for (const c of this.rifts) c.sun = 0;
  },
  particles(push, dt, t, cam) {
    // the mushroom cloud: a hot rising stem and a rolling cap that cools to grey
    for (const m of this.mushrooms) {
      const P = m.pos, T = m.t, rise = Math.min(1, T / 9), H = 12 + rise * 70, fade = clamp(1 - (T - 16) / 8, 0, 1);
      const hot = clamp(1 - T / 6, 0, 1), cool = 1 - hot;
      const sm = (k) => [lerp(18, 0.3, cool) * k, lerp(7, 0.28, cool) * k, lerp(1.6, 0.26, cool) * k];
      for (let i = 0; i < 60; i++) {
        const f = i / 60, y = P.y + f * H, a = rand01(i, 1, 0, m.seed | 0) * 6.283 + T * 0.3, r = 3 + 3 * rand01(i, 2, 0, 9) + f * 2;
        const c = sm(1 - f * 0.4);
        push(0, P.x + Math.cos(a) * r, y, P.z + Math.sin(a) * r, 3.5 + rise * 3, c[0], c[1], c[2], 0.5 * fade, a, 1, i);
      }
      for (let i = 0; i < 90; i++) {
        const a = i / 90 * 6.283 + rand01(i, 3, 0, 9), ring = 8 + rise * 26 * (0.6 + 0.4 * rand01(i, 4, 0, 9)), up = Math.sin(a * 3 + T) * 3;
        const c = sm(1.1);
        push(0, P.x + Math.cos(a) * ring, P.y + H + up + rand01(i, 5, 0, 9) * 8, P.z + Math.sin(a) * ring, 7 + rise * 7, c[0], c[1], c[2], 0.55 * fade, a, 1, 100 + i);
      }
      for (let i = 0; i < 40 && T < 8; i++) { const a = i / 40 * 6.283, r = T * 40; push(0, P.x + Math.cos(a) * r, P.y + 1.5, P.z + Math.sin(a) * r, 5, 0.5, 0.45, 0.4, 0.4 * (1 - T / 8), a, 1, 200 + i); }
    }
  },
  lights(list) { for (const m of this.mushrooms) { const k = clamp(1 - m.t / 7, 0, 1); if (k > 0) list.push({ x: m.pos.x, y: m.pos.y + 20, z: m.pos.z, color: [1, 0.6, 0.25], power: 120 * k, radius: 260, type: 1 }); } },
};
BX.register(CheatsMore);
