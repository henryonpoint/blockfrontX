// ================================================================ Build and Battle: fortify your half against the clock, then fight through it
/*
  BuildBattle API (window.BuildBattle, also window.__ashlar.BuildBattle)
    BuildBattle.start(opts)       opts = { buildTime (s, default 240), budget (blocks, default 900), perTeam }
                                  Starts automatically when Game.session.match (or ?match=) is 'buildbattle'.
                                  Runs a Conquest round through Battle with a build phase in front of it.
    BuildBattle.stop()            end the mode (also stops the battle)
    BuildBattle.skip()            end the build phase now (key N during the build)
    BuildBattle.active, .phase ('build' | 'battle' | 'off'), .timeLeft, .budget, .spent
    BuildBattle.side(pos)         signed distance from the dividing line (negative on the Larkspur Accord side)
    BuildBattle.stamp(key, x, z, dir, team, opts) -> blocks placed now, or with opts.plan the op list
    BuildBattle.PREFABS           prefab table: sandwall, nest, trench, bunker, tower (also hotbar items bb_<key>)
  During the build phase: the player builds in creative style (instant break, flight) inside a block budget, only on
  their own half; a shimmering line down the middle stops soldiers, vehicles and shots from crossing; capture and
  tickets are frozen. AI work parties (engineers lead and build fastest) raise walls, trenches, nests, bunkers and a
  watchtower on their side. Then the line drops and the round is a normal Conquest fight: vehicles and explosives
  tear into what was built. The world is not reset between rounds: the next round builds among the ruins.
  Events: BX 'buildphase' ({ phase }) when the phase changes.
*/
const BB_PREFABS = {
  // each returns ops [f, r, dy, blockKey or 0 to dig]; f points at the enemy, r to the right, dy above the ground
  sandwall: { name: 'Sandbag Wall', desc: 'Seven sandbags wide, two high', ops() { const o = []; for (let r = -3; r <= 3; r++) for (let y = 0; y < 2; y++) o.push([0, r, y, 'sandbags']); return o; } },
  nest: { name: 'Gun Nest', desc: 'A ring of sandbags open at the back', ops() { const o = []; for (let f = -2; f <= 2; f++) for (let r = -2; r <= 2; r++) { if (Math.max(Math.abs(f), Math.abs(r)) !== 2 || (f === -2 && Math.abs(r) <= 1)) continue; o.push([f, r, 0, 'sandbags']); if (f > -2) o.push([f, r, 1, 'sandbags']); } return o; } },
  trench: { name: 'Trench', desc: 'Dug two deep with a sandbag lip', ops() { const o = []; for (let r = -4; r <= 4; r++) { for (const f of [0, 1]) for (const y of [0, -1, -2]) o.push([f, r, y, 0]); o.push([2, r, 0, 'sandbags']); } return o; } },
  bunker: { name: 'Bunker', desc: 'Concrete box with a firing slit', ops() {
    const o = [];
    for (let f = -2; f <= 2; f++) for (let r = -2; r <= 2; r++) {
      const edge = Math.abs(f) === 2 || Math.abs(r) === 2;
      for (let y = 0; y < 3; y++) {
        const slit = f === 2 && Math.abs(r) <= 1 && y === 1, door = f === -2 && r === 0 && y < 2;
        o.push([f, r, y, edge && !slit && !door ? 'concrete' : 0]);
      }
      o.push([f, r, 3, 'concrete']);
    }
    return o;
  } },
  tower: { name: 'Watchtower', desc: 'Log posts, a plank deck, a ladder', ops() {
    const o = [];
    for (const f of [-1, 1]) for (const r of [-1, 1]) for (let y = 0; y < 5; y++) o.push([f, r, y, 'oak_log']);
    for (let f = -1; f <= 1; f++) for (let r = -1; r <= 1; r++) o.push([f, r, 5, 'oak_planks']);
    for (let f = -1; f <= 1; f++) for (let r = -1; r <= 1; r++) if ((Math.abs(f) === 1 || Math.abs(r) === 1) && !(f === -1 && r === -1)) o.push([f, r, 6, 'sandbags']);
    for (let y = 0; y < 6; y++) o.push([-2, -1, y, 'ladder']);
    return o;
  } },
};
const BB_KIT = ['sandbags', 'concrete', 'oak_planks', 'glass', 'ladder', 'door'];
for (const [k, p] of Object.entries(BB_PREFABS)) defItem('bb_' + k, p.name, { type: 'prefab', prefab: k, stack: 1, group: 'functional', dropScale: 0.6 });

const _bbv = V3();
const BuildBattle = {
  name: 'buildbattle', order: 61,
  active: false, phase: 'off', timeLeft: 0, budget: 0, spent: 0, cfg: null, jobs: null, _autoKey: null, PREFABS: BB_PREFABS,
  init() {
    window.BuildBattle = this; if (window.__ashlar) window.__ashlar.BuildBattle = this;
    // AI soldiers build instead of fighting during the build phase
    const think0 = Brain.prototype.think;
    Brain.prototype.think = function (dt) { if (BuildBattle.phase === 'build' && this.s.battle) return BuildBattle._work(this, dt); return think0.call(this, dt); };
    // the player's building: budget and own half only (creative mode would otherwise be unlimited)
    const place0 = Player.prototype.placeBlock, break0 = Player.prototype.breakBlock;
    Player.prototype.placeBlock = function (hit, item, game) {
      if (BuildBattle.phase !== 'build') return place0.call(this, hit, item, game);
      const x = hit.x + hit.nx + 0.5, z = hit.z + hit.nz + 0.5;
      if (!BuildBattle._mine(x, z, 1)) { BuildBattle._warn('Build on your own half'); return false; }
      if (BuildBattle.spent >= BuildBattle.budget) { BuildBattle._warn('Block budget used up'); return false; }
      const ok = place0.call(this, hit, item, game);
      if (ok !== false) BuildBattle.spent++;
      return ok;
    };
    Player.prototype.breakBlock = function (hit, game, drops) {
      if (BuildBattle.phase === 'build' && !BuildBattle._mine(hit.x + 0.5, hit.z + 0.5, 1)) { BuildBattle._warn('The other half is off limits until the battle'); return; }
      return break0.call(this, hit, game, drops);
    };
    // nobody gets hurt while building
    const dmg0 = BX.damage;
    BX.damage = function (target, amount, source, kind, info) {
      if (BuildBattle.phase === 'build' && target && (target.isPlayer || target.battle)) return 0;
      return dmg0.call(this, target, amount, source, kind, info);
    };
    // the next round of a Build and Battle starts with a new build phase on the same ground
    const next0 = Battle._nextRound;
    Battle._nextRound = function () { if (BuildBattle.active) return BuildBattle._nextRound(); return next0.call(this); };
    const stop0 = Battle.stop;
    Battle.stop = function (silent) { const r = stop0.call(this, silent); if (BuildBattle.active && !BuildBattle._restarting) BuildBattle._off(); return r; };
    // a right click is remembered until the next frame, so a quick click on a slow frame still places the prefab
    addEventListener('mousedown', (e) => { if (e.button === 2 && Game.state === 'playing') this._rLatch = true; });
    addEventListener('keydown', (e) => { if (e.code === 'KeyN' && this.phase === 'build' && Game.state === 'playing' && !e.repeat) this.skip(); });
    this._css();
  },
  _autoStart() {
    if (!Game.player || Game.state !== 'playing' || !Game.world) return;
    const key = Game.world.seed + ':' + (Game.player.spawn ? Game.player.spawn.x : 0);
    if (this._autoKey === key) return;
    this._autoKey = key;
    const m = (Game.session && Game.session.match) || QS.get('match');
    if (m === 'buildbattle') this.start();
  },
  // ---------------------------------------------------------------- the round
  start(o = {}) {
    const p = Game.player; if (!p || !Game.world) return false;
    this.cfg = Object.assign({ buildTime: +(QS.get('buildtime') || 240), budget: 900 }, this.cfg && this.cfg.keep ? this.cfg : {}, o);
    if (!this.origin) this.origin = { pos: p.pos.clone(), yaw: p.yaw };
    this.active = true;
    this._restarting = true;
    const ok = Battle.start('conquest', { perTeam: this.cfg.perTeam });
    this._restarting = false;
    if (!ok) { this.active = false; return false; }
    this.phase = 'build'; this.timeLeft = this.cfg.buildTime; this.budget = this.cfg.budget; this.spent = 0;
    UI.hint.textContent = 'Build phase: fortify your half of the field\nRight mouse builds · the last slots are prefabs\nN starts the battle early'; UI.hint.style.opacity = 1; Game.hintT = 20; // first time players need to know what to do
    const b1 = Battle.bases[1], b2 = Battle.bases[2];
    this.mid = V3((b1.x + b2.x) / 2, (b1.y + b2.y) / 2, (b1.z + b2.z) / 2);
    const nx = b2.x - b1.x, nz = b2.z - b1.z, l = Math.hypot(nx, nz) || 1;
    this.n = { x: nx / l, z: nz / l }; this.half = l / 2;
    this.dir = [Math.abs(this.n.x) > Math.abs(this.n.z) ? (this.n.x > 0 ? 1 : 3) : (this.n.z > 0 ? 0 : 2)][0];
    this.frozen = { pts: Battle.points.map((pt) => [pt.owner, pt.progress]), tk: [Battle.teams[1].tickets, Battle.teams[2].tickets] };
    this._plan();
    // the player builds in creative style with the build kit on the hotbar (Battle saved the real hotbar)
    if (Battle.state !== 'live') Battle.deploy('engineer', 0);
    this._kit();
    this._hud(true);
    BX.hud.message('Build phase: fortify your half. The line drops when the clock runs out.', { color: '#e8e0c0', time: 7 });
    BX.emit('buildphase', { phase: 'build' });
    return true;
  },
  _kit() {
    const p = Game.player; if (!p) return;
    p.mode = 'creative'; Game.mode = 'creative';
    const kit = [...BB_KIT.slice(0, 5), 'bb_sandwall', 'bb_nest', 'bb_bunker', 'bb_tower'];
    for (let i = 0; i < 9; i++) p.inventory.slots[i] = { k: kit[i], n: ITEMS[kit[i]].stack };
    // the rest of the kit waits in the backpack
    const extra = ['door', 'bb_trench', 'stone_bricks', 'oak_log', 'barbed_wire'];
    for (let i = 0, j = 9; i < extra.length && j < p.inventory.slots.length; j++) if (!p.inventory.slots[j]) { if (ITEMS[extra[i]]) p.inventory.slots[j] = { k: extra[i], n: ITEMS[extra[i]].stack }; i++; }
    p.inventory.version++; p.selected = 5;
  },
  skip() { if (this.phase === 'build') this.timeLeft = 0; },
  _battle() {
    this.phase = 'battle';
    UI.hint.textContent = 'Battle: take and hold the flags\nMouse: fire and aim · R reload · 1 to 9 weapons\nTab scores · B quartermaster · E vehicles'; UI.hint.style.opacity = 1; Game.hintT = 14;
    const p = Game.player;
    if (p) { p.mode = 'survival'; Game.mode = 'survival'; p.flying = false; for (let i = 0; i < 9; i++) p.inventory.slots[i] = null; p.inventory.version++; }
    // the frozen capture state is final; the fight starts now
    Battle.time = 0;
    for (const s of Soldiers.list) if (s.battle && s.brain) { s.brain.path = null; s.brain.mode = 'idle'; }
    if (Game.testMode && !QS.get('deployui')) Battle.deploy(Battle.playerCls || 'assault', 0);
    else { Battle.state = 'deploy'; Battle._deployScreen(); }
    BX.hud.message('Battle! The line is down.', { color: '#ffd28a', time: 6 });
    if (Audio.ready) { Audio.tone({ freq: 392, gain: 0.1, decay: 0.5 }); Audio.tone({ freq: 523, gain: 0.1, decay: 0.6, delay: 0.18 }); Audio.tone({ freq: 784, gain: 0.09, decay: 0.9, delay: 0.36 }); }
    BX.emit('buildphase', { phase: 'battle' });
  },
  _nextRound() {
    const p = Game.player;
    this._restarting = true;
    Battle.stop(false);
    this._restarting = false;
    if (p) { if (p.dead) { p.dead = false; p.health = 20; } p.pos.copy(Game.safeStand(Math.floor(this.origin.pos.x), Math.floor(this.origin.pos.z))); p.yaw = this.origin.yaw; }
    this.start();
  },
  stop() { if (!this.active) return; this._off(); Battle.stop(); },
  _off() { this.active = false; this.phase = 'off'; this.jobs = null; this.origin = null; this._hud(false); const p = Game.player; if (p && p.mode === 'creative' && Battle.saved) { p.mode = 'survival'; Game.mode = 'survival'; } },
  fixed(dt) {
    if (!this.active) { this._autoStart(); return; }
    if (!Battle.active) { this._off(); return; }
    if (this.phase !== 'build') return;
    this.timeLeft -= dt;
    // capture and tickets stay frozen while building
    Battle.points.forEach((pt, i) => { const f = this.frozen.pts[i]; if (f) { pt.owner = f[0]; pt.progress = f[1]; } });
    Battle.teams[1].tickets = this.frozen.tk[0]; Battle.teams[2].tickets = this.frozen.tk[1];
    // nobody crosses the line: soldiers, the player, vehicles and shots
    for (const s of Soldiers.list) if (s.battle && !s.dead) this._keep(s.pos, s.vel, s.team);
    const p = Game.player;
    if (p && !p.dead) this._keep(p.pos, p.vel, 1);
    if (window.VEH) for (const v of VEH.list) { const team = VEH.seated && VEH.seated.v === v ? 1 : v.team; if (team === 1 || team === 2) this._keep(v.pos, v.vel, team, 3); }
    for (const pr of Ballistics.active) if (pr.active && !pr.visual && Math.sign(this.side(pr.prev)) !== Math.sign(this.side(pr.pos))) { pr.life = 0; pr.fuse = -1; }
    if (this.timeLeft <= 0) this._battle();
  },
  side(pos) { return (pos.x - this.mid.x) * this.n.x + (pos.z - this.mid.z) * this.n.z; },
  _mine(x, z, team, margin = 0.5) { const s = (x - this.mid.x) * this.n.x + (z - this.mid.z) * this.n.z; return team === 1 ? s < -margin : s > margin; },
  _keep(pos, vel, team, margin = 0.8) {
    const s = this.side(pos), sg = team === 1 ? 1 : -1, over = s * sg + margin;
    if (over <= 0) return;
    pos.x -= this.n.x * over * sg; pos.z -= this.n.z * over * sg;
    if (vel) { const vn = vel.x * this.n.x + vel.z * this.n.z; if (vn * sg > 0) { vel.x -= this.n.x * vn; vel.z -= this.n.z * vn; } }
  },
  _warn(t) { const now = performance.now(); if (now - (this._warnT || 0) > 1500) { this._warnT = now; BX.hud.message(t, { color: '#ffb08a', time: 2.5 }); } },

  // ---------------------------------------------------------------- prefabs on the voxel grid
  // column ground near a reference height: the top of solid, non plant blocks with air above
  ground(x, z, refY) {
    const w = Game.world;
    for (let y = Math.floor(refY) + 8; y > Math.floor(refY) - 14; y--) {
      const id = w.getId(x, y - 1, z);
      if (T_SOLID[id] && T_KIND[id] !== KIND.cross && T_KIND[id] !== KIND.leaves && id !== B.water) return y;
    }
    return Math.floor(refY);
  },
  // world cells for a prefab at (x, z) facing dir (0 +z, 1 -x, 2 -z, 3 +x as the player's own facing codes)
  plan(key, x, z, dir, refY) {
    const P = BB_PREFABS[key]; if (!P) return [];
    const F = [[0, 1], [1, 0], [0, -1], [-1, 0]][dir & 3], R = [-F[1], F[0]];
    const out = [], gcache = new Map();
    for (const [f, r, dy, k] of P.ops()) {
      const bx = Math.floor(x) + F[0] * f + R[0] * r, bz = Math.floor(z) + F[1] * f + R[1] * r;
      const ck = bx + ',' + bz; let g = gcache.get(ck);
      if (g === undefined) { g = this.ground(bx, bz, refY); gcache.set(ck, g); }
      let meta = 0;
      if (k === 'ladder') { const sx = bx + F[0], sz = bz + F[1]; meta = LADDER_DIR.findIndex((d) => d[0] === sx - bx && d[1] === sz - bz); if (meta < 0) meta = 0; }
      if (k === 'oak_log') meta = 0;
      out.push({ x: bx, y: g + dy, z: bz, v: k ? B[k] | (meta << 8) : 0, dig: !k });
    }
    // build from the bottom up, digging first
    out.sort((a, b) => (b.dig - a.dig) || (a.y - b.y));
    return out;
  },
  cost(ops) { let n = 0; for (const o of ops) n += o.dig ? 0.25 : 1; return Math.ceil(n); },
  // can this op go in now? never inside a person, never over bedrock or protected blocks
  _canPut(o) {
    const w = Game.world, cur = w.getId(o.x, o.y, o.z);
    if (o.y <= 1 || o.y >= WORLD_H - 1) return false;
    if (o.dig) return cur !== 0 && cur !== B.bedrock && cur !== B.water && BLOCKS[cur].hardness !== Infinity;
    if (cur !== 0 && !BLOCKS[cur].replaceable) return false;
    for (const t of Ballistics.targets || []) { const p = t.pos; if (Math.abs(p.x - o.x - 0.5) < 0.8 && Math.abs(p.z - o.z - 0.5) < 0.8 && o.y >= Math.floor(p.y) - 0.1 && o.y < p.y + (t.height || 1.8)) return false; }
    return true;
  },
  _put(o, cause = 'buildbattle') { if (!this._canPut(o)) return false; BX.edit.set(o.x, o.y, o.z, o.v, cause); return true; },
  stamp(key, x, z, dir, team, opts = {}) {
    const ops = this.plan(key, x, z, dir, opts.refY !== undefined ? opts.refY : Game.player ? Game.player.pos.y : 64);
    if (opts.plan) return ops;
    let n = 0;
    BX.edit.batch(opts.cause || 'buildbattle', () => { for (const o of ops) if (this._put(o, opts.cause || 'buildbattle')) n++; });
    return n;
  },
  // the player's prefab under the crosshair (long reach while building)
  // who pays for prefabs right now: this mode's build phase, or Horde's break between waves (near the camp)
  _ctx() {
    if (this.phase === 'build') return { B: this, own: (x, z) => this._mine(x, z, 1, 0.2) };
    const H = window.HordeMode;
    if (H && H.active && H.state === 'build' && H.center) return { B: H, own: (x, z) => Math.hypot(x - H.center.x, z - H.center.z) < 45 };
    return null;
  },
  _aim() {
    const p = Game.player, it = p && p.heldDef, ctx = this._ctx();
    if (!it || it.type !== 'prefab' || !ctx || Game.state !== 'playing') return null;
    const hit = Game.world.raycast(p.eyePos(), p.lookDir(), 28);
    if (!hit) return null;
    const x = hit.x + hit.nx, z = hit.z + hit.nz;
    const d = p.lookDir(), dir = Math.abs(d.x) > Math.abs(d.z) ? (d.x > 0 ? 3 : 1) : (d.z > 0 ? 0 : 2);
    const key = it.prefab + ':' + x + ':' + z + ':' + dir + ':' + (hit.y + hit.ny);
    if (!this._aimC || this._aimC.key !== key || BX.edit.seq !== this._aimC.seq) {
      const ops = this.plan(it.prefab, x + 0.5, z + 0.5, dir, hit.y + hit.ny + 1);
      const own = ops.every((o) => ctx.own(o.x + 0.5, o.z + 0.5));
      this._aimC = { key, seq: BX.edit.seq, ops, x, z, dir, refY: hit.y + hit.ny + 1, own, cost: this.cost(ops), prefab: it.prefab };
    }
    return this._aimC;
  },
  update(dt) {
    if (this.active) this._updateHud();
    const p = Game.player, ctx = this._ctx();
    if (!ctx) return;
    const BB = ctx.B;
    this._placeCd = Math.max(0, (this._placeCd || 0) - dt);
    const a = this._aim();
    const want = !!(p.mouse && p.mouse.right) || this._rLatch;
    this._rLatch = false;
    if (a && want && this._placeCd <= 0) {
      this._placeCd = 0.45;
      if (!a.own) this._warn(BB === this ? 'Build on your own half' : 'Build near the camp');
      else if (BB.spent + a.cost > BB.budget) this._warn('Not enough budget for a ' + BB_PREFABS[a.prefab].name.toLowerCase());
      else { const n = this.stamp(a.prefab, a.x + 0.5, a.z + 0.5, a.dir, 1, { refY: a.refY }); BB.spent += Math.min(a.cost, Math.ceil(n * a.cost / Math.max(1, a.ops.length))); if (n) { Audio.place(a.prefab === 'bunker' ? 'stone' : 'cloth'); Viewmodel.place(); } }
    }
  },
  particles(push, dt, t, cam) {
    // the prefab ghost (also in Horde's build breaks)
    const ga = this._aim(), gctx = ga && this._ctx();
    if (ga) { const ok = ga.own && gctx.B.spent + ga.cost <= gctx.B.budget; const c = ok ? [0.4, 1.5, 0.6] : [1.6, 0.35, 0.25]; ga.ops.forEach((o, i) => { if (!o.dig) push(1, o.x + 0.5, o.y + 0.5, o.z + 0.5, 0.06, c[0], c[1], c[2], 0.9, 0, 1, i); }); }
    if (!this.active || this.phase !== 'build') return;
    // the line: a soft shimmering curtain along the middle, only near the camera
    const px = -this.n.z, pz = this.n.x;
    const along = (cam.x - this.mid.x) * px + (cam.z - this.mid.z) * pz;
    const across = Math.abs((cam.x - this.mid.x) * this.n.x + (cam.z - this.mid.z) * this.n.z);
    if (across < 140) {
      const w = Game.world;
      if (!this._lineY || t - this._lineT > 2) { this._lineT = t; this._lineY = new Map(); }
      for (let i = -48; i <= 48; i++) {
        const u = Math.round(along) + i * 1.5, x = this.mid.x + px * u, z = this.mid.z + pz * u;
        let gy = this._lineY.get(i + Math.round(along / 1.5) * 1000);
        if (gy === undefined) { gy = w.roofAt(x, z); this._lineY.set(i + Math.round(along / 1.5) * 1000, gy); }
        for (let k = 0; k < 4; k++) {
          const y = gy + 0.3 + k * 1.6 + ((t * 0.6 + i * 0.37 + k * 0.5) % 1.6);
          const fade = 1 - k / 4, s = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 0.7 + k);
          push(1, x, y, z, 0.07, 1.6 * fade * s, 1.25 * fade * s, 0.55 * fade * s, 0.55, 0, 1, i * 4 + k);
        }
      }
    }
  },
  itemModel(mb, key) {
    const it = ITEMS[key]; if (!it || it.type !== 'prefab') return false;
    const bag = (c, h) => mb.box(c, h, { layer: LAYER.sandbags, color: [1, 1, 1], uvScale: 1 });
    const crete = (c, h) => mb.box(c, h, { layer: LAYER.concrete, color: [1, 1, 1], uvScale: 1 });
    const wood = (c, h) => mb.box(c, h, { layer: LAYER.oak_planks, color: [1, 1, 1], uvScale: 1 });
    const bark = (c, h) => mb.box(c, h, { layer: LAYER.oak_bark, color: [1, 1, 1], uvScale: 1 });
    switch (it.prefab) {
      case 'sandwall': for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - (r & 1); i++) bag([-0.33 + i * 0.22 + (r & 1) * 0.11, -0.25 + r * 0.17, 0], [0.105, 0.08, 0.14]); break;
      case 'nest': for (let i = 0; i < 9; i++) { const a = -0.3 + i * (Math.PI + 0.6) / 8; bag([Math.cos(a) * 0.34, -0.22 + (i % 2) * 0.03, -Math.sin(a) * 0.3], [0.1, 0.08, 0.1]); bag([Math.cos(a) * 0.34, -0.06, -Math.sin(a) * 0.3], [0.09, 0.07, 0.09]); } break;
      case 'trench': mb.box([0, -0.3, 0], [0.45, 0.08, 0.3], { layer: LAYER.dirt, color: [1, 1, 1], uvScale: 1 }); for (let i = 0; i < 4; i++) bag([-0.33 + i * 0.22, -0.14, -0.2], [0.1, 0.07, 0.09]); break;
      case 'bunker': crete([0, -0.12, 0], [0.4, 0.22, 0.34]); crete([0, 0.14, 0], [0.44, 0.05, 0.38]); mb.box([0, -0.06, 0.345], [0.26, 0.035, 0.01], { color: [0.03, 0.03, 0.03], rough: 1, metal: 0 }); break;
      case 'tower': for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) bark([x, -0.12, z], [0.04, 0.32, 0.04]); wood([0, 0.22, 0], [0.27, 0.035, 0.27]); for (const x of [-0.22, 0.22]) bag([x, 0.3, 0], [0.05, 0.045, 0.25]); bag([0, 0.3, 0.22], [0.2, 0.045, 0.05]); break;
      default: return false;
    }
    return true;
  },

  // ---------------------------------------------------------------- AI work parties
  _plan() {
    this.jobs = { 1: [], 2: [] };
    for (const team of [1, 2]) {
      const sg = team === 1 ? -1 : 1, base = Battle.bases[team];
      const fx = -sg * this.n.x, fz = -sg * this.n.z, rx = -fz, rz = fx; // forward toward the enemy
      const dir = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 3 : 1) : (fz > 0 ? 0 : 2);
      const at = (s, u) => [this.mid.x + sg * this.n.x * s + rx * u, this.mid.z + sg * this.n.z * s + rz * u];
      const add = (key, xz, prio, d = dir) => { if (this._mine(xz[0], xz[1], team, 3)) this.jobs[team].push({ key, x: xz[0], z: xz[1], dir: d, prio, ops: null, i: 0, owner: null }); };
      this.frames = this.frames || {}; this.frames[team] = { at, add };
      // the front: a wall line, gun nests and trenches behind the dividing line
      for (const u of [-21, -7, 7, 21]) add('sandwall', at(8, u), 1);
      add('nest', at(10, 0), 2);
      for (const u of [-14, 14]) add('trench', at(12, u), 3);
      // the points this side holds get a bunker facing the enemy and a nest
      for (const pt of Battle.points) if (!pt.hidden && this._mine(pt.pos.x, pt.pos.z, team, 6)) { add('bunker', [pt.pos.x + fx * 6, pt.pos.z + fz * 6], 2); add('nest', [pt.pos.x - rx * 7, pt.pos.z - rz * 7], 4); }
      add('tower', [base.x + fx * 9 + rx * 8, base.z + fz * 9 + rz * 8], 5);
      for (const u of [-28, 28]) add('nest', at(16, u), 6);
      this.jobs[team].sort((a, b) => a.prio - b.prio);
    }
  },
  _job(s) {
    const list = this.jobs && this.jobs[s.team]; if (!list) return null;
    if (s._bbJob && !s._bbJob.done) return s._bbJob;
    // the nearest unfinished job, preferring ones nobody works on and higher priority
    let best = null, bs = 1e9;
    for (const j of list) { if (j.done) continue; const crew = Soldiers.list.filter((o) => o._bbJob === j && !o.dead).length; const sc = j.prio * 12 + Math.hypot(j.x - s.pos.x, j.z - s.pos.z) + crew * 25; if (sc < bs) { bs = sc; best = j; } }
    // work parties that run out of plans keep fortifying: more walls, nests and trenches along the front
    if (!best && this.timeLeft > 15 && list.length < 44 && this.frames && this.frames[s.team]) {
      const r = BX.rng(BX.hash(list.length, s.team, BX.tickN)), keys = ['sandwall', 'sandwall', 'nest', 'trench', 'sandwall'];
      const F = this.frames[s.team], n0 = list.length;
      F.add(keys[Math.floor(r() * keys.length)], F.at(6 + Math.floor(r() * 22), Math.floor((r() - 0.5) * 70)), 7);
      if (list.length > n0) best = list[list.length - 1];
    }
    s._bbJob = best;
    return best;
  },
  _work(br, dt) {
    const s = br.s;
    if (s.inVehicle) return;
    s.aiming = false; s.crouching = false;
    br.lookT -= dt; br.repathT -= dt;
    const j = s.cls === 'recon' ? null : this._job(s);
    let goal = null, wish = null, speed = 0, jump = false;
    if (j) {
      if (!j.ops) j.ops = this.plan(j.key, j.x, j.z, j.dir, s.pos.y);
      while (j.i < j.ops.length && !this._canPut(j.ops[j.i]) && !this._blockedByPerson(j.ops[j.i])) j.i++;
      if (j.i >= j.ops.length) { j.done = true; s._bbJob = null; }
      else {
        const o = j.ops[j.i];
        goal = _bbv.set(o.x + 0.5, o.y, o.z + 0.5);
        const d = Math.hypot(goal.x - s.pos.x, goal.z - s.pos.z);
        if (d > 3.6) { wish = br._toward(goal, dt); speed = 4.4; br._faceMove(dt); }
        else {
          br._face(goal, 0.5, dt, 6);
          s._bbT = (s._bbT || 0) - dt;
          if (s._bbT <= 0) {
            s._bbT = s.cls === 'engineer' ? 0.22 : 0.42;
            if (this._put(o)) { s.swingT = 0; if (Math.random() < 0.3) Entities.burst(Game.world, V3(o.x + 0.5, o.y + 0.5, o.z + 0.5), o.v & 255 || B.dirt, 3, 0.2); }
            j.i++;
          }
          // step out of the cell being filled
          if (Math.abs(s.pos.x - goal.x) < 0.9 && Math.abs(s.pos.z - goal.z) < 0.9) { wish = _bbv.set(s.pos.x - goal.x + 0.01, 0, s.pos.z - goal.z); speed = 2.5; }
        }
      }
    }
    if (!j || j.done) {
      // watch the line from cover a little behind it
      const sg = s.team === 1 ? -1 : 1, u = ((s.id * 7) % 50) - 25;
      const gx = this.mid.x + sg * this.n.x * 6 - this.n.z * u, gz = this.mid.z + sg * this.n.z * 6 + this.n.x * u;
      goal = _bbv.set(gx, s.pos.y, gz);
      if (Math.hypot(gx - s.pos.x, gz - s.pos.z) > 3) { wish = br._toward(goal, dt); speed = 3.6; br._faceMove(dt); }
      else br._holdLook(dt);
    }
    let wx = 0, wz = 0;
    if (wish) { const l = Math.hypot(wish.x, wish.z) || 1; wx = wish.x / l; wz = wish.z / l; }
    if (br._jumpNext) { jump = true; br._jumpNext = false; }
    const wall = s.physics(dt, wx, wz, speed, jump);
    if (wish && wall && s.onGround) br._jumpNext = true;
    // unstick
    br.stuckT += dt;
    if (br.stuckT > 1.5) { const moved = Math.hypot(s.pos.x - br.lastPos.x, s.pos.z - br.lastPos.z); if (wish && moved < 0.3) { br.path = null; br._jumpNext = true; s._bbStuck = (s._bbStuck || 0) + 1; if (s._bbStuck > 4 && j) { j.i++; s._bbStuck = 0; } } else s._bbStuck = 0; br.lastPos.copy(s.pos); br.stuckT = 0; }
  },
  _blockedByPerson(o) { if (o.dig) return false; const w = Game.world, cur = w.getId(o.x, o.y, o.z); if (cur !== 0 && !BLOCKS[cur].replaceable) return false; return true; },

  // ---------------------------------------------------------------- HUD
  _css() {
    const css = document.createElement('style');
    css.textContent = `
.bbx { position: absolute; left: 50%; top: 84px; transform: translateX(-50%); padding: 8px 16px; border-radius: 12px; background: rgba(14,18,22,.62); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(6px); text-align: center; font-size: 14px; color: #eef0ec; display: none; min-width: 300px; }
.bbx b { font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; display: block; color: #f2e2b0; }
.bbx .bud { margin-top: 4px; font-variant-numeric: tabular-nums; }
.bbx .bar { height: 5px; border-radius: 3px; background: rgba(255,255,255,.12); overflow: hidden; margin: 5px 0 3px; }
.bbx .bar u { display: block; height: 100%; background: #d9c58e; }
.bbx .bbhint { color: #aab4b4; font-size: 12.5px; margin-top: 4px; position: static; }
`;
    document.head.appendChild(css);
  },
  _hud(on) {
    if (!this.hudEl) { this.hudEl = BX.hud.panel('bbx'); this.hudEl.className = 'bbx'; this.hudEl.innerHTML = '<span>Build phase</span><b class="t"></b><div class="bud"></div><div class="bar"><u></u></div><div class="bbhint"></div>'; }
    this.hudEl.style.display = on ? 'block' : 'none';
  },
  _updateHud() {
    const h = this.hudEl; if (!h) return;
    const on = this.phase === 'build';
    if (h.style.display !== (on ? 'block' : 'none')) h.style.display = on ? 'block' : 'none';
    if (!on) return;
    const t = Math.max(0, Math.ceil(this.timeLeft)), left = Math.max(0, this.budget - this.spent);
    const key = t + '|' + left + '|' + (this._aimC && this._aim() ? this._aimC.prefab : '');
    if (key === this._hk) return; this._hk = key;
    h.querySelector('.t').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    h.querySelector('.bud').textContent = left + ' of ' + this.budget + ' blocks left';
    h.querySelector('u').style.width = (left / this.budget * 100) + '%';
    const a = this._aim();
    h.querySelector('.bbhint').textContent = a ? `${BB_PREFABS[a.prefab].name}: ${a.cost} blocks. Right click to build.` : 'Fortify your half. Prefabs are in slots 6 to 9. Press N to start early.';
  },
};
BX.register(BuildBattle);
