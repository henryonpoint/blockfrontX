// ================================================================ Horde: hold the camp through the night against rising waves
/*
  HordeMode API (window.HordeMode, also window.__ashlar.HordeMode)
    HordeMode.start(opts)        opts = { allies (default 4), lives (3), buildTime (s between waves, 30), firstWait (s, 20) }
                                 Starts automatically when Game.session.match (or ?match=) is 'horde'.
    HordeMode.stop()             end the run (restores time, creature spawning and the hotbar)
    HordeMode.active, .wave, .state ('build' | 'wave' | 'over'), .score, .lives, .left (enemies still to beat)
    HordeMode.center             the camp everyone defends (Vector3)
    HordeMode.threat             where the enemy is massing (allies watch it)
    HordeMode.nextWave()         skip the build break (key N)
  Waves mix ASHLAR's night creatures (Gloamstalkers and Hollow Lanterns, stronger every wave) with Cinder Pact
  soldiers from wave 2. The night is held for the whole run. Between waves there is build time: the player gets
  sandbags and planks, the prefab tools from Build and Battle, ammunition and a few grenades, and fallen allies
  return. Creatures hunt the player and the allied Larkspur soldiers. Score: 50 a creature, 100 a soldier,
  250 times the wave number for each wave cleared. Three lives; then the round end screen. Best score is saved.
  Events: BX 'horde' ({ type: 'wave' | 'cleared' | 'over', wave, score }).
*/
const HordeMode = {
  name: 'horde', order: 62,
  active: false, state: 'off', wave: 0, score: 0, lives: 3, left: 0, center: null, threat: null, cfg: null,
  enemies: [], creatures: [], allies: [], queue: [], _autoKey: null, budget: 0, spent: 0,
  init() {
    window.HordeMode = this; if (window.__ashlar) window.__ashlar.HordeMode = this;
    // horde creatures hunt the player or an allied soldier, whoever is closer, and never wander off
    const think0 = Creatures.think;
    Creatures.think = function (c, dt, game, dp) {
      if (!c.horde || !HordeMode.active) return think0.call(this, c, dt, game, dp);
      c.lostT = 0;
      const prey = HordeMode._prey(c);
      if (!prey || prey.isPlayer) return think0.call(this, c, dt, game, dp < 26 ? dp : 35);
      const px = c._proxy || (c._proxy = { pos: null, dead: false, mode: 'survival', crouching: false });
      px.pos = prey.pos; px.dead = false;
      const g = c._g || (c._g = { world: game.world, player: px, damagePlayer: (n) => { const t = c._preyNow; if (t && t.alive()) BX.damage(t, n * 6, BX._creature(c), 'melee', { weapon: c.spec.name, from: c.pos.clone(), point: V3(t.pos.x, t.pos.y + 1.1, t.pos.z) }); } });
      g.world = game.world; c._preyNow = prey;
      const d = c.pos.distanceTo(prey.pos);
      return think0.call(this, c, dt, g, d < 26 ? d : 35);
    };
    // dying in the horde costs a life and respawns at camp
    const onDeath0 = Game.onDeath;
    Game.onDeath = function () { if (HordeMode.active && HordeMode.state !== 'over') return HordeMode._playerDied(); return onDeath0.call(this); };
    BX.on('kill', (target, source) => { if (this.active && target && target.horde && target.team === 2) { this.score += 100; this.kills++; } });
    addEventListener('keydown', (e) => { if (e.code === 'KeyN' && this.active && this.state === 'build' && Game.state === 'playing' && !e.repeat) this.nextWave(); });
    this._css();
  },
  _autoStart() {
    if (!Game.player || Game.state !== 'playing' || !Game.world) return;
    const key = Game.world.seed + ':' + (Game.player.spawn ? Game.player.spawn.x : 0);
    if (this._autoKey === key) return;
    this._autoKey = key;
    const m = (Game.session && Game.session.match) || QS.get('match');
    if (m === 'horde') this.start();
  },
  start(o = {}) {
    const p = Game.player; if (!p || !Game.world) return false;
    if (this.active) this.stop(true);
    if (window.Battle && Battle.active) Battle.stop(true);
    this.cfg = Object.assign({ allies: 4, lives: 3, buildTime: +(QS.get('buildtime') || 30), firstWait: +(QS.get('buildtime') || 20) }, o);
    UI.hint.textContent = 'Horde: hold the camp through the night waves\nBuild walls between waves · right mouse places\nN calls the next wave · B quartermaster'; UI.hint.style.opacity = 1; Game.hintT = 20; // instead of the survival tips
    this.active = true; this.state = 'build'; this.wave = 0; this.score = 0; this.kills = 0; this.lives = this.cfg.lives; this.timer = this.cfg.firstWait;
    this.center = Game.safeStand(Math.floor(p.pos.x), Math.floor(p.pos.z));
    this.era = Weapons.currentEra();
    this.saved = { slots: p.inventory.slots.map((s) => s && Object.assign({}, s)), mode: p.mode, flying: p.flying, spawn: p.spawn.clone(), creatures: Creatures.enabled, time: Game.time };
    if (p.mode !== 'survival') { p.mode = 'survival'; Game.mode = 'survival'; p.flying = false; }
    p.spawn.copy(this.center);
    Creatures.enabled = false;
    for (const c of [...Creatures.list]) if (c.spec.hostile) { c.dispose(); Creatures.list.splice(Creatures.list.indexOf(c), 1); }
    Game.time = 21.6;
    this.squad = { id: 900, team: 1, members: [], objective: this.center, objIdx: -1 };
    this.enemies = []; this.creatures = []; this.allies = []; this.queue = [];
    this._loadout(true);
    this._topAllies();
    this._hud(true);
    BX.hud.message('Horde: hold the camp until dawn never comes. Build now; the first wave is coming.', { color: '#e8e0c0', time: 7 });
    return true;
  },
  stop(silent) {
    if (!this.active) return;
    this.active = false; this.state = 'off';
    for (const s of [...this.enemies, ...this.allies]) if (Soldiers.list.includes(s)) Soldiers.remove(s);
    for (const c of this.creatures) { const i = Creatures.list.indexOf(c); if (i >= 0) { c.dispose(); Creatures.list.splice(i, 1); } }
    this.enemies = []; this.allies = []; this.creatures = []; this.queue = [];
    const p = Game.player, sv = this.saved;
    if (p && sv) { Creatures.enabled = sv.creatures; if (!silent) { for (let i = 0; i < p.inventory.slots.length; i++) p.inventory.slots[i] = sv.slots[i] || null; p.inventory.version++; p.mode = sv.mode; Game.mode = sv.mode; p.flying = sv.flying; } p.spawn.copy(sv.spawn); }
    this.saved = null;
    this._hud(false);
    if (window.Battle) Battle._closeOverlay();
  },
  nextWave() { if (this.state === 'build') this.timer = 0; },
  // weapons for the era, plus building stock for the break
  _loadout(first) {
    const p = Game.player;
    if (first) {
      for (let i = 0; i < 9; i++) p.inventory.slots[i] = null;
      const lo = window.Battle && Battle.customLoadouts()[(this.era || 'ww2') + '/assault'] ? Battle.customLoadouts()[(this.era || 'ww2') + '/assault'].slice() : (LOADOUTS[this.era] || LOADOUTS.ww2).assault.slice(); // BX: your Assault loadout
      const extra = { ww2: 'hadley', modern: 'buzzsaw', ancient: 'longbow', moon: 'corona' }[this.era];
      if (extra && WEAPONS[extra] && !lo.includes(extra)) lo.splice(1, 0, extra);
      lo.slice(0, 4).forEach((k, i) => Weapons.give(k, i));
    }
    const put = (k, n) => { if (!ITEMS[k]) return; const inv = p.inventory; let slot = inv.slots.findIndex((s) => s && s.k === k); if (slot < 0) slot = inv.slots.findIndex((s, i) => i >= 4 && !s); if (slot < 0) return; const s = inv.slots[slot]; inv.slots[slot] = { k, n: Math.min(ITEMS[k].stack, (s ? s.n : 0) + n) }; };
    put(this.era === 'ancient' ? 'mudbrick' : 'sandbags', 48); put('oak_planks', 32); put('bb_sandwall', 1); put('bb_nest', 1);
    for (const k of Object.keys(Weapons.ammo || {})) Weapons.refill(k);
    p.inventory.version++;
    this.budget = 60 + this.wave * 12; this.spent = 0; // prefab blocks this break
  },
  _topAllies() {
    this.allies = this.allies.filter((s) => !s.dead && Soldiers.list.includes(s));
    this.squad.members = this.allies;
    const cls = ['support', 'assault', 'medic', 'engineer', 'recon', 'assault'];
    for (let i = this.allies.length; i < this.cfg.allies; i++) {
      const a = (i / this.cfg.allies) * 6.283, at = Game.safeStand(Math.floor(this.center.x + Math.cos(a) * 4), Math.floor(this.center.z + Math.sin(a) * 4));
      const s = Soldiers.spawn(1, cls[i % cls.length], at, { era: this.era, squad: this.squad, yaw: a });
      new Brain(s); s.horde = true; s.brain.home = this.center.clone();
      s.brain.objective = this.center; s.brain.objectiveHold = true; s.brain.objectiveRun = false;
      this.allies.push(s);
    }
  },
  // ---------------------------------------------------------------- waves
  _startWave() {
    this.wave++; this.state = 'wave';
    const n = this.wave, crit = n % 5 === 0;
    const creatures = Math.min(40, 6 + n * 2 + (crit ? 6 : 0)), soldiers = n < 2 ? 0 : Math.min(14, Math.floor((n - 1) * 1.3));
    this.queue = [];
    for (let i = 0; i < creatures; i++) this.queue.push({ kind: 'creature', type: Math.random() < (crit ? 0.5 : 0.72) ? 'gloamstalker' : 'hollowlantern', t: i * 0.6 });
    for (let i = 0; i < soldiers; i++) this.queue.push({ kind: 'soldier', t: 4 + i * 1.6 });
    this.queue.sort((a, b) => a.t - b.t);
    this.waveT = 0; this._progT = 0; this.left = this.queue.length;
    this.dir = Math.random() * 6.283; // the main thrust comes from one side
    BX.hud.message(crit ? `Wave ${n}: a rift surge!` : `Wave ${n}`, { color: '#ff9a6a', time: 4 });
    if (Audio.ready) { Audio.tone({ freq: 196, gain: 0.12, decay: 1.2 }); Audio.tone({ freq: 147, gain: 0.1, decay: 1.6, delay: 0.25 }); }
    BX.emit('horde', { type: 'wave', wave: n, score: this.score });
  },
  _spawnPoint(r0, r1) {
    const w = Game.world;
    for (let k = 0; k < 14; k++) {
      const a = this.dir + (Math.random() - 0.5) * (k < 7 ? 2.2 : 6.283), r = r0 + Math.random() * (r1 - r0);
      const x = Math.floor(this.center.x + Math.cos(a) * r), z = Math.floor(this.center.z + Math.sin(a) * r);
      if (!w.isLoaded(x, z)) continue;
      const s = Creatures.standable(w, x, z, this.center.y + 2, 18);
      if (!s || T_KIND[s.below] === KIND.leaves || s.below === B.water) continue;
      return V3(x + 0.5, s.y, z + 0.5);
    }
    return null;
  },
  _spawnOne(q) {
    if (q.kind === 'creature') {
      if (this.creatures.filter((c) => c.state !== 'dying').length >= ({ low: 14, medium: 18 }[Q.name] || 24)) return false;
      const at = this._spawnPoint(30, 46); if (!at) return false;
      const c = Creatures.spawn(q.type, at.x, at.y, at.z);
      c.horde = true; c.health = c.spec.hp * (1 + 0.14 * (this.wave - 1)); c.state = 'chase';
      this.creatures.push(c);
      Effects.ember(V3(at.x, at.y + 1, at.z), [1, 0.4, 0.15]);
    } else {
      const at = this._spawnPoint(42, 58); if (!at) return false;
      const cls = ['assault', 'assault', 'medic', 'support', 'engineer', 'recon'][Math.floor(Math.random() * 6)];
      const s = Soldiers.spawn(2, cls, at, { era: this.era, yaw: Math.atan2(this.center.x - at.x, this.center.z - at.z) });
      new Brain(s); s.horde = true; s.brain.home = at.clone();
      s.brain.objective = this.center; s.brain.objectiveRun = true; s.brain.objectiveHold = false;
      this.enemies.push(s);
    }
    return true;
  },
  _prey(c) {
    const p = Game.player;
    let best = p && !p.dead && p.mode === 'survival' ? BX.player : null, bd = best ? c.pos.distanceTo(p.pos) : 1e9;
    for (const s of this.allies) { if (s.dead || s.inVehicle) continue; const d = c.pos.distanceTo(s.pos) * 1.15; if (d < bd) { bd = d; best = s; } }
    return best;
  },
  fixed(dt) {
    if (!this.active) { this._autoStart(); return; }
    if (!Game.player || !Game.world) { this.stop(true); return; }
    if (window.Battle && Battle.active) { this.stop(true); return; }
    Game.time = 21.6; // the night holds
    this.allies = this.allies.filter((s) => Soldiers.list.includes(s));
    this.enemies = this.enemies.filter((s) => Soldiers.list.includes(s));
    // creature deaths
    for (let i = this.creatures.length - 1; i >= 0; i--) {
      const c = this.creatures[i];
      if (c.state === 'dying' && !c._counted) { c._counted = true; this.score += 50; this.kills++; }
      if (!Creatures.list.includes(c)) { if (!c._counted) { c._counted = true; } this.creatures.splice(i, 1); }
    }
    // where the enemy is: allies watch that way
    let sx = 0, sz = 0, n = 0;
    for (const c of this.creatures) if (c.state !== 'dying') { sx += c.pos.x; sz += c.pos.z; n++; }
    for (const s of this.enemies) if (!s.dead) { sx += s.pos.x; sz += s.pos.z; n++; }
    this.threat = n ? (this.threat || V3()).set(sx / n, this.center.y, sz / n) : null;
    if (this.state === 'build') {
      this.timer -= dt;
      if (this.timer <= 0) this._startWave();
    } else if (this.state === 'wave') {
      this.waveT += dt;
      while (this.queue.length && this.queue[0].t <= this.waveT) { if (!this._spawnOne(this.queue[0])) { this.queue[0].t += 1.5; this.queue.sort((a, b) => a.t - b.t); break; } this.queue.shift(); }
      const alive = this.creatures.filter((c) => c.state !== 'dying').length + this.enemies.filter((s) => !s.dead).length;
      if (alive + this.queue.length !== this.left) this._progT = this.waveT;
      this.left = alive + this.queue.length;
      // stragglers that cannot find a way to the camp for a long while fade back into the dark
      if (!this.queue.length && this.left <= 3 && this.waveT - (this._progT || 0) > 25) {
        for (const c of this.creatures) if (c.state !== 'dying') { c._counted = true; Effects.ember(V3(c.pos.x, c.pos.y + 1, c.pos.z), [0.8, 0.4, 1], 6); c.state = 'dying'; c.stateT = 1.3; }
        for (const s of this.enemies) if (!s.dead) Soldiers.remove(s);
        this.creatures.length = 0; this.enemies.length = 0; this.left = 0;
      }
      // stragglers that wandered far are pulled back toward the camp
      for (const s of this.enemies) if (!s.dead && s.brain) s.brain.objective = this.center;
      if (this.left === 0) {
        const bonus = 250 * this.wave; this.score += bonus;
        BX.hud.message(`Wave ${this.wave} cleared  +${bonus}`, { color: '#bfe6a0', time: 4 });
        BX.emit('horde', { type: 'cleared', wave: this.wave, score: this.score });
        if (window.Shop) Shop.award('capture');
        this.state = 'build'; this.timer = this.cfg.buildTime;
        this._loadout(false); this._topAllies();
      }
    } else if (this.state === 'over') return;
    if (this.state !== 'over' && this._respawnT !== undefined) { this._respawnT -= dt; if (this._respawnT <= 0) { this._respawnT = undefined; this._respawn(); } }
  },
  _playerDied() {
    this.lives--;
    Game.releaseMouse();
    if (this.lives <= 0) { this._over(); return; }
    BX.hud.message(`You fell. ${this.lives} ${this.lives === 1 ? 'life' : 'lives'} left.`, { color: '#ffb08a', time: 4 });
    this._respawnT = 4;
  },
  _respawn() {
    const p = Game.player; if (!p) return;
    p.spawn.copy(this.center); p.respawn();
    if (Game.state === 'dead' || Game.state === 'playing') { Game.state = 'playing'; UI.clearLayer(); UI.screen = null; UI.setHUD(true); Game.captureMouse(); }
  },
  _over() {
    this.state = 'over';
    const KEY = 'bfx.horde.best', best = Math.max(+(localStorage.getItem(KEY) || 0), this.score);
    try { localStorage.setItem(KEY, String(best)); } catch (e) { /* storage unavailable */ }
    BX.emit('horde', { type: 'over', wave: this.wave, score: this.score });
    if (window.Shop) Shop.award('loss');
    const html = `<h1>The camp has fallen</h1><p class="sub">You held out to wave ${this.wave}.</p>
      <table class="bxb-board"><tr><th>Score</th><th>Enemies beaten</th><th>Waves cleared</th><th>Best score</th></tr><tr class="me"><td>${this.score}</td><td>${this.kills}</td><td>${Math.max(0, this.wave - 1)}</td><td>${best}</td></tr></table>
      <div class="row"><button data-a="leave">Leave</button><button class="go" data-a="again">Play again</button></div>`;
    Battle._overlay(html, (a) => {
      Battle._closeOverlay();
      const p = Game.player;
      const at = this.center.clone();
      this.stop(false);
      if (p) { p.spawn.copy(at); p.respawn(); Game.begin ? Game.begin() : null; }
      if (a === 'again') this.start();
    });
  },
  // ---------------------------------------------------------------- HUD
  _css() {
    const css = document.createElement('style');
    css.textContent = `
.hdx { position: absolute; left: 50%; top: 14px; transform: translateX(-50%); display: none; gap: 18px; align-items: center; padding: 8px 18px; border-radius: 12px; background: rgba(14,18,22,.6); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(6px); font-size: 14px; color: #eef0ec; }
.hdx div { display: flex; flex-direction: column; align-items: center; min-width: 64px; }
.hdx b { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
.hdx span { color: #aab4b4; font-size: 12.5px; }
.hdx .w b { color: #ffb08a; }
.hdx-sub { position: absolute; left: 50%; top: 74px; transform: translateX(-50%); padding: 6px 14px; border-radius: 10px; background: rgba(14,18,22,.58); font-size: 13.5px; color: #e8e0c0; display: none; text-align: center; }
`;
    document.head.appendChild(css);
  },
  _hud(on) {
    if (!this.hudEl) {
      this.hudEl = BX.hud.panel('hdx'); this.hudEl.className = 'hdx';
      this.hudEl.innerHTML = '<div class="w"><b class="wv"></b><span>wave</span></div><div><b class="lf"></b><span>left</span></div><div><b class="sc"></b><span>score</span></div><div><b class="lv"></b><span>lives</span></div><div><b class="al"></b><span>allies</span></div>';
      this.subEl = BX.hud.panel('hdx-sub'); this.subEl.className = 'hdx-sub';
    }
    this.hudEl.style.display = on ? 'flex' : 'none'; this.subEl.style.display = on ? 'block' : 'none';
  },
  update() {
    if (!this.active || !this.hudEl) return;
    const allies = this.allies.filter((s) => !s.dead).length;
    const t = Math.max(0, Math.ceil(this.timer || 0));
    const key = [this.wave, this.left, this.score, this.lives, allies, this.state, t].join('|');
    if (key === this._hk) return; this._hk = key;
    const q = (c, v) => { this.hudEl.querySelector(c).textContent = v; };
    q('.wv', this.wave || '-'); q('.lf', this.state === 'wave' ? this.left : 0); q('.sc', this.score); q('.lv', this.lives); q('.al', allies);
    this.subEl.textContent = this.state === 'build' ? `Build time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}. Fortify the camp. Press N for the next wave.` : this.state === 'wave' ? 'Hold the camp' : '';
    this.subEl.style.display = this.state === 'over' ? 'none' : 'block';
  },
};
BX.register(HordeMode);
