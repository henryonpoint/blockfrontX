// ================================================================ BX core: the engine layer every BlockfrontX module plugs into
/*
  BX API (BlockfrontX engine layer). Everything here lives on the global `BX` object (also window.BX and
  window.__ashlar.BX). ASHLAR's own loop calls into BX at a few marked points (search for "BX:").

  Systems and the loop
    BX.register(sys)            sys = { name, order?, init(), update(dt), fixed(dt), render(dt), ...hooks }
                                init runs once at boot; fixed(dt) runs at a fixed 30 Hz (BX.STEP) while the game
                                simulates; update(dt) runs every rendered frame after ASHLAR's Game.tick.
                                Any other method name is a hook that ASHLAR or BX may call through BX.hook():
                                  camera(cam, dt)        after the player camera is placed (shake, FOV, recoil)
                                  lights(list)           add point lights {x,y,z,color,power,radius,held} to the frame
                                  particles(push, dt, t, cam)  push soft particles into ASHLAR's particle buffer
                                  viewmodel(player)      return true to take over the first person view model
                                  itemModel(mb, key)     build the item mesh for a non block item
    BX.hook(name, ...args)      call that hook on every system; true if any returned true
    BX.timeScale                1 normally; slow motion lowers it (scales ASHLAR's dt too)
    BX.tickN, BX.simTime        fixed tick counter and simulated seconds
    BX.simulate(seconds)        step fixed systems synchronously (tests, film, replays)
    BX.on(evt, fn) / BX.off / BX.emit(evt, ...args)   event bus. Events: 'edit', 'damage', 'kill', 'explode',
                                'collapse', 'fire', 'cheat'
    BX.rng(seed)                seeded random in [0,1) (mulberry32); BX.hash(...ints) for seeds

  Input
    BX.input.down(action|code), BX.input.pressed(action|code)   held / pressed this frame
    BX.input.bind(action, ['KeyR', 'Mouse0', 'Pad:X'])          action map (keyboard, mouse, gamepad)
    BX.input.axis('moveX'|'moveY'|'lookX'|'lookY')              gamepad sticks (-1..1)
    BX.input.claim(owner, { mouse: true }) -> handle            take input away from the player: keys (and mouse
                                buttons and look if mouse) stop reaching ASHLAR; release with handle.release()
    BX.input.mouseDX / mouseDY  look delta gathered while a claim with mouse:true is active (read and zero it)

  HUD
    BX.hud.message(text, { color, time })   message feed (lower left)
    BX.hud.kill(killer, victim, how)        kill feed (upper right)
    BX.hud.root                             DOM layer for other modules (system sans fonts, ASHLAR glass style)
    BX.hud.panel(id)                        create or get an absolutely placed child div

  Voxel edits
    BX.edit.set(x, y, z, value, cause)      set a block (value = id | meta << 8), logged, remesh budgeted
    BX.edit.batch(cause, fn)                run fn with every edit tagged with cause
    BX.edit.get(x, y, z)                    block value
    BX.edit.log, BX.edit.seq                ordered log of {s, x, y, z, v, o, c}; every world change is logged,
                                            ASHLAR's own (mining, fluids, falling sand) with cause 'world'
    BX.edit.since(seq)                      entries after seq (for network sync)
    BX.edit.remeshBudget                    urgent chunk remeshes allowed per frame (rest are queued)

  Teams and damage
    BX.teams                    { 1: {name, color}, 2: {...} } invented factions; 0 is neutral
    BX.registerDamageable(d)    d = { kind, team, pos (Vector3, feet), radius, height, alive(), damage(n, source,
                                kind, info) -> true if this hit killed it, civilian?, name? }; returns d.
                                BX.unregisterDamageable(d). Creatures and the player are built in.
    BX.damageables()            array of everything that can be hurt right now
    BX.damage(target, amount, source, kind, info)   central damage entry: honours god mode, civilians, friendly fire
    BX.raycastTargets(origin, dir, maxT, ignore)    nearest damageable along a ray -> { target, t } or null
    BX.player                   the player as a damageable (team 1)
*/
const BX = {
  STEP: 1 / 30, systems: [], timeScale: 1, acc: 0, tickN: 0, simTime: 0, frameN: 0, inited: false, events: new Map(),
  friendlyFire: false,

  // ---------------------------------------------------------------- systems, hooks, events
  register(sys) {
    if (sys.order === undefined) sys.order = 50;
    this.systems.push(sys); this.systems.sort((a, b) => a.order - b.order);
    if (this.inited && sys.init) sys.init();
    return sys;
  },
  hook(name, a, b, c, d) {
    let any = false;
    for (const s of this.systems) { const f = s[name]; if (f && f.call(s, a, b, c, d)) any = true; }
    return any;
  },
  on(evt, fn) { let l = this.events.get(evt); if (!l) this.events.set(evt, l = []); l.push(fn); return fn; },
  off(evt, fn) { const l = this.events.get(evt); if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },
  emit(evt, a, b, c, d) { const l = this.events.get(evt); if (l) for (const fn of l.slice()) { try { fn(a, b, c, d); } catch (e) { console.error(e); } } },
  rng(seed) { return mulberry32((seed >>> 0) || 1); },
  hash(a = 0, b = 0, c = 0, d = 0) { return ihash(a | 0, b | 0, c | 0, d | 0) >>> 0; },

  init() {
    if (this.inited) return;
    this.inited = true;
    window.BX = this;
    if (window.__ashlar) window.__ashlar.BX = this;
    this.input.init(); this.hud.init();
    this.player = this.registerDamageable(this._playerAdapter());
    for (const s of this.systems) if (s.init) { try { s.init(); } catch (e) { console.error('BX init', s.name, e); } }
  },
  // simulation is running (not paused, not on the title screen)
  get live() { return !!(Game.player && Game.world && (Game.state === 'playing' || Game.state === 'screen' || Game.state === 'dead')); },

  // called by the main loop before Game.tick; returns the (time scaled) dt ASHLAR should use
  frame(rawDt) {
    this.frameN++;
    this.input.poll(rawDt);
    const dt = rawDt * this.timeScale;
    if (this.live) {
      this.acc = Math.min(this.acc + dt, this.STEP * 5);
      while (this.acc >= this.STEP) { this.acc -= this.STEP; this._fixed(this.STEP); }
    } else this.acc = 0;
    this.alpha = this.acc / this.STEP;
    this.edit._budget();
    return dt;
  },
  _fixed(step) {
    this.tickN++; this.simTime += step;
    for (const s of this.systems) if (s.fixed) { try { s.fixed(step); } catch (e) { console.error('BX fixed', s.name, e); window.__lastError = String(e.stack || e); } }
  },
  // called after Game.tick, before the frame is rendered
  update(dt) {
    for (const s of this.systems) if (s.update) { try { s.update(dt); } catch (e) { console.error('BX update', s.name, e); window.__lastError = String(e.stack || e); } }
    this.hud.update(dt);
    this.input.endFrame();
  },
  simulate(seconds) { const n = Math.round(seconds / this.STEP); for (let i = 0; i < n; i++) this._fixed(this.STEP); this.edit._budget(); },

  // ---------------------------------------------------------------- teams and damage
  teams: { 0: { name: 'Neutral', color: '#c8c8c8' }, 1: { name: 'Larkspur Accord', color: '#7fb2e6' }, 2: { name: 'Cinder Pact', color: '#e69a6a' } },
  _damageables: new Set(), _creatureAdapters: new WeakMap(),
  registerDamageable(d) { if (d.team === undefined) d.team = 0; if (!d.radius) d.radius = 0.4; if (!d.height) d.height = 1.8; this._damageables.add(d); return d; },
  unregisterDamageable(d) { this._damageables.delete(d); },
  _creature(c) {
    let a = this._creatureAdapters.get(c);
    if (!a) {
      a = {
        kind: 'creature', creature: c, team: c.spec.hostile ? 3 : 0, name: c.spec.name,
        get pos() { return c.pos; }, get radius() { return c.spec.w + 0.08; }, get height() { return c.spec.h; }, get lift() { return c.spec.floating ? 0.5 : 0; },
        alive() { return c.state !== 'dying' && Creatures.list.includes(c); },
        damage(n, source, kind, info) {
          const from = info && info.from ? info.from : source && source.pos ? source.pos : c.pos.clone().add(V3(0, 0, 1));
          Creatures.damage(c, n, from);
          return c.state === 'dying';
        },
      };
      this._creatureAdapters.set(c, a);
    }
    return a;
  },
  damageables() {
    const out = [];
    for (const d of this._damageables) if (d.alive()) out.push(d);
    for (const c of Creatures.list) if (c.state !== 'dying') out.push(this._creature(c));
    return out;
  },
  _playerAdapter() {
    return {
      kind: 'player', team: 1, name: 'You', radius: 0.32, isPlayer: true,
      get pos() { return Game.player ? Game.player.pos : V3(0, -999, 0); },
      get height() { return Game.player ? Game.player.height : 1.8; },
      alive() { return !!Game.player && !Game.player.dead && Game.state !== 'title'; },
      damage(n, source, kind, info) {
        const p = Game.player; if (!p) return false;
        const from = kind === 'blast' && info && info.from ? info.from : null;
        p.damage(Math.max(1, Math.round(n)), Game, from, kind === 'blast' ? 'blast' : kind === 'collapse' ? 'collapse' : 'shot');
        if (from && !p.dead) { const k = Math.min(1.6, (info.push || 1)); p.vel.multiplyScalar(k); }
        return p.dead;
      },
    };
  },
  damage(target, amount, source, kind = 'shot', info = {}) {
    if (!target || !target.alive() || !(amount > 0)) return 0;
    if (target.civilian) return 0;
    if (target.isPlayer && this.cheatFlag('god')) return 0;
    if (target.isPlayer && window.Battle && Battle.protectUntil > this.simTime) return 0; // three seconds of spawn protection after a deploy
    if (source && source !== target && source.team && target.team === source.team && !this.friendlyFire && target.team !== 0) return 0;
    if (source && source.isPlayer) amount *= this.playerDamageScale || 1;
    const killed = target.damage(amount, source, kind, info);
    this.emit('damage', target, amount, source, kind, info);
    if (killed) {
      this.emit('kill', target, source, kind, info);
      if (source && (source.isPlayer || target.isPlayer || target.kind !== 'creature')) this.hud.kill(source ? source.name || 'Unknown' : 'The world', target.name || target.kind, info.weapon || kind);
    }
    return amount;
  },
  cheatFlag(name) { return !!(this.cheats && this.cheats.flags && this.cheats.flags[name]); },
  // nearest damageable crossed by a ray (capsules approximated as boxes)
  raycastTargets(origin, dir, maxT, ignore) {
    let best = null, bt = maxT;
    for (const d of this.damageables()) {
      if (d === ignore) continue;
      const p = d.pos, r = d.radius, y0 = p.y + (d.lift || 0);
      if (Math.abs(p.x - origin.x) > maxT + r + 2 || Math.abs(p.z - origin.z) > maxT + r + 2) continue;
      const h = rayBox(origin, dir, p.x - r, y0, p.z - r, p.x + r, p.y + d.height, p.z + r);
      if (h && h.t < bt && h.t >= 0) { bt = h.t; best = d; }
    }
    return best ? { target: best, t: bt } : null;
  },
};

// ================================================================ voxel edits: one logged, budgeted path for every change
BX.edit = {
  log: [], seq: 0, remeshBudget: 6, maxLog: 400000, _cause: null, _touched: new Set(), _deferred: new Set(), logBase: 0,
  get world() { return Game.world; },
  get(x, y, z) { return Game.world ? Game.world.getBlock(x, y, z) : 0; },
  set(x, y, z, value, cause = 'bx', opts) {
    const w = Game.world; if (!w) return false;
    const prev = this._cause; this._cause = cause;
    let ok = false;
    try { ok = w.setBlock(x | 0, y | 0, z | 0, value, opts || {}); } finally { this._cause = prev; }
    return ok;
  },
  batch(cause, fn) { const prev = this._cause; this._cause = cause; try { return fn(); } finally { this._cause = prev; } },
  since(seq) { const i = Math.max(0, seq - this.logBase); return this.log.slice(i); },
  _record(world, x, y, z, v, o, cause) {
    const e = { s: ++this.seq, x, y, z, v, o, c: cause };
    this.log.push(e);
    if (this.log.length > this.maxLog) { const cut = this.log.length - this.maxLog; this.log.splice(0, cut); this.logBase += cut; }
    this._touched.add(chunkKey(x >> 4, z >> 4));
    BX.emit('edit', e, world);
  },
  // spread urgent remeshes over frames: nearest first, the rest wait for the normal queue
  _budget() {
    const w = Game.world;
    if (!w || (!this._touched.size && !this._deferred.size)) return;
    const cam = Pipeline.camera.position;
    const keys = [...new Set([...this._deferred, ...this._touched])];
    this._touched.clear(); this._deferred.clear();
    const list = [];
    for (const k of keys) { const c = w.chunks.get(k); if (c && c.dirty) list.push(c); }
    if (list.length <= this.remeshBudget) { for (const c of list) c.urgent = true; return; }
    list.sort((a, b) => ((a.cx * 16 + 8 - cam.x) ** 2 + (a.cz * 16 + 8 - cam.z) ** 2) - ((b.cx * 16 + 8 - cam.x) ** 2 + (b.cz * 16 + 8 - cam.z) ** 2));
    list.forEach((c, i) => { if (i < this.remeshBudget) c.urgent = true; else { c.urgent = false; this._deferred.add(c.key); } });
  },
};
// every world change goes through the edit log, whoever made it
{
  const setBlock0 = World.prototype.setBlock;
  World.prototype.setBlock = function (x, y, z, value, opts = {}) {
    const old = opts.transient ? 0 : this.getBlock(x, y, z);
    const ok = setBlock0.call(this, x, y, z, value, opts);
    if (ok && !opts.transient) BX.edit._record(this, x, y, z, value, old, BX.edit._cause || opts.cause || 'world');
    return ok;
  };
}

// ================================================================ input: keyboard, mouse and gamepad behind one action map
BX.input = {
  keys: new Set(), pressedSet: new Set(), claims: [], mouseDX: 0, mouseDY: 0, pad: null, padPrev: {}, axes: { moveX: 0, moveY: 0, lookX: 0, lookY: 0 },
  map: {
    fire: ['Mouse0', 'Pad:RT'], aim: ['Mouse2', 'Pad:LT'], reload: ['KeyR', 'Pad:X'], jump: ['Space', 'Pad:A'], crouch: ['KeyC', 'Pad:B'],
    sprint: ['ShiftLeft', 'Pad:LS'], use: ['KeyG', 'Pad:Y'], console: ['Backquote'], next: ['Pad:RB'], prev: ['Pad:LB'], pause: ['Pad:Start'],
    forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  },
  PAD: { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Back: 8, Start: 9, LS: 10, RS: 11, Up: 12, Down: 13, Left: 14, Right: 15 },
  passthrough: new Set(['Escape', 'F1', 'F3']),
  bind(action, codes) { this.map[action] = codes.slice(); },
  get claimed() { return this.claims.length > 0; },
  get mouseClaimed() { return this.claims.some((c) => c.mouse); },
  claim(owner, opts = {}) {
    const h = Object.assign({ owner, mouse: !!opts.mouse }, { release: () => { const i = this.claims.indexOf(h); if (i >= 0) this.claims.splice(i, 1); } });
    this.claims.push(h);
    const p = Game.player; if (p) { p.keys.clear(); if (h.mouse) { p.mouse.left = p.mouse.right = false; } }
    return h;
  },
  _codeDown(code) {
    if (code.startsWith('Pad:')) { const p = this.pad; if (!p) return false; const b = p.buttons[this.PAD[code.slice(4)]]; return !!b && (b.pressed || b.value > 0.4); }
    return this.keys.has(code);
  },
  down(name) { const m = this.map[name]; return m ? m.some((c) => this._codeDown(c)) : this._codeDown(name); },
  pressed(name) { const m = this.map[name]; return m ? m.some((c) => this.pressedSet.has(c)) : this.pressedSet.has(name); },
  axis(name) { return this.axes[name] || 0; },
  init() {
    const swallow = (e) => { e.stopImmediatePropagation(); };
    addEventListener('keydown', (e) => {
      if (!e.repeat) { this.keys.add(e.code); this.pressedSet.add(e.code); }
      if (this.claimed && !this.passthrough.has(e.code)) { if (e.code === 'Space' || e.code === 'Tab') e.preventDefault(); swallow(e); }
    }, true);
    addEventListener('keyup', (e) => { this.keys.delete(e.code); }, true);
    addEventListener('blur', () => { this.keys.clear(); });
    addEventListener('mousedown', (e) => {
      const c = 'Mouse' + e.button; this.keys.add(c); this.pressedSet.add(c);
      if (this.mouseClaimed && e.target === Game.canvas) swallow(e);
    }, true);
    addEventListener('mouseup', (e) => { this.keys.delete('Mouse' + e.button); }, true);
    addEventListener('mousemove', (e) => {
      if (this.mouseClaimed) { this.mouseDX += e.movementX || 0; this.mouseDY += e.movementY || 0; swallow(e); }
    }, true);
  },
  // gamepad: drives claimants through actions, otherwise plays the on-foot character like keyboard and mouse
  poll(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null; for (const g of pads || []) if (g && g.connected) { pad = g; break; }
    this.pad = pad;
    if (!pad) return;
    const dz = (v) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
    this.axes.moveX = dz(pad.axes[0] || 0); this.axes.moveY = -dz(pad.axes[1] || 0);
    this.axes.lookX = dz(pad.axes[2] || 0); this.axes.lookY = dz(pad.axes[3] || 0);
    const now = {};
    for (const [k, i] of Object.entries(this.PAD)) { const b = pad.buttons[i]; now[k] = !!b && (b.pressed || b.value > 0.4); if (now[k] && !this.padPrev[k]) this.pressedSet.add('Pad:' + k); }
    this.padPrev = now;
    const p = Game.player;
    if (!p || Game.state !== 'playing' || this.claimed) return;
    const setKey = (code, on) => { if (on) p.keys.add(code); else if (this._padKeys && this._padKeys.has(code)) p.keys.delete(code); };
    this._padKeys = this._padKeys || new Set();
    const want = { KeyW: this.axes.moveY > 0.3, KeyS: this.axes.moveY < -0.3, KeyA: this.axes.moveX < -0.3, KeyD: this.axes.moveX > 0.3, Space: now.A, KeyC: now.B, ShiftLeft: now.LS };
    for (const [code, on] of Object.entries(want)) { setKey(code, on); if (on) this._padKeys.add(code); else this._padKeys.delete(code); }
    if (this.pressedSet.has('Pad:A')) p.onKey('Space', performance.now() / 1000);
    const k = 900 * dt;
    if (this.axes.lookX || this.axes.lookY) p.look(this.axes.lookX * Math.abs(this.axes.lookX) * k, this.axes.lookY * Math.abs(this.axes.lookY) * k);
    if (now.RT !== this._rt) { p.mouse.left = now.RT; this._rt = now.RT; }
    if (now.LT !== this._lt) { p.mouse.right = now.LT; this._lt = now.LT; }
    if (this.pressedSet.has('Pad:RB')) p.selected = (p.selected + 1) % 9;
    if (this.pressedSet.has('Pad:LB')) p.selected = (p.selected + 8) % 9;
    if (this.pressedSet.has('Pad:Start')) Game.pause();
  },
  endFrame() { this.pressedSet.clear(); },
};

// ================================================================ HUD layer: message feed, kill feed, and room for other modules
BX.hud = {
  root: null, feed: null, kills: null, panels: {},
  init() {
    const css = document.createElement('style');
    css.textContent = `
.bx-hud { position: fixed; inset: 0; pointer-events: none; z-index: 6; font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: var(--ink, #eef0ec); }
.bx-hud.hidden { display: none; }
.bx-feed { position: absolute; left: 16px; bottom: 150px; display: flex; flex-direction: column; gap: 5px; align-items: flex-start; max-width: 42vw; }
.bx-msg { padding: 6px 12px; border-radius: 8px; background: rgba(14, 18, 22, .66); border: 1px solid rgba(255,255,255,.10); font-size: 14px; line-height: 1.35; text-shadow: 0 1px 3px #000a; transition: opacity .5s, transform .5s; backdrop-filter: blur(6px); }
.bx-kills { position: absolute; right: 16px; top: 38px; display: flex; flex-direction: column; gap: 4px; align-items: flex-end; }
.bx-kill { padding: 5px 11px; border-radius: 7px; background: rgba(14, 18, 22, .66); border: 1px solid rgba(255,255,255,.10); font-size: 13.5px; font-weight: 500; transition: opacity .5s; }
.bx-kill i { font-style: normal; color: #9aa6aa; margin: 0 8px; font-size: 12.5px; }
.bx-fade { opacity: 0; transform: translateY(4px); }
`;
    document.head.appendChild(css);
    this.root = document.createElement('div'); this.root.className = 'bx-hud hidden';
    document.body.appendChild(this.root);
    this.feed = this.panel('bx-feed'); this.feed.className = 'bx-feed';
    this.kills = this.panel('bx-kills'); this.kills.className = 'bx-kills';
  },
  panel(id) {
    if (this.panels[id]) return this.panels[id];
    const d = document.createElement('div'); d.id = id; this.root.appendChild(d); this.panels[id] = d; return d;
  },
  _push(box, node, time, max) {
    box.appendChild(node);
    while (box.children.length > max) box.removeChild(box.firstChild);
    setTimeout(() => { node.classList.add('bx-fade'); setTimeout(() => node.remove(), 600); }, time * 1000);
  },
  message(text, o = {}) {
    if (!this.feed) return;
    const n = document.createElement('div'); n.className = 'bx-msg'; n.textContent = text;
    if (o.color) n.style.color = o.color;
    this._push(this.feed, n, o.time || 5, 6);
  },
  kill(killer, victim, how) {
    if (!this.kills) return;
    const n = document.createElement('div'); n.className = 'bx-kill';
    const a = document.createElement('span'); a.textContent = killer;
    const i = document.createElement('i'); i.textContent = how;
    const b = document.createElement('span'); b.textContent = victim;
    n.append(a, i, b);
    this._push(this.kills, n, 6, 5);
  },
  update() {
    const show = !!Game.player && !Game.hideHud && (Game.state === 'playing' || Game.state === 'screen' || Game.state === 'dead');
    if (show !== this.shown) { this.shown = show; this.root.classList.toggle('hidden', !show); }
  },
};
