// ================================================================ cheat console: god mode, vehicles, weapons, teleport, time, a command line
// Open with the backquote key (the key left of 1) or the CHEATS button on touch screens. Solo, cheats always work.
// Online, the host decides with the "Allow cheats" switch (NetSync.cheatsAllowed, sent to everyone).
//
// Public API (window.Cheats, window.CHEATS, window.BX.cheats):
//   Cheats.open() / close() / toggle()      the panel
//   Cheats.run(line) -> string              run one typed command ("help" lists them)
//   Cheats.allowed()                        true when cheats may be used right now
//   BX.cheats.flags                         { god, ammo, money, fly }, BX.cheatFlag(name) reads them
//   BX.cheats.mods                          { speed, jump, gravity } multipliers read by Player (see cheatMod below)
//   Cheats.teleport(x, z, y?)               move the player (leaves a vehicle first, waits for the chunk to load)
//   Cheats.dropVehicle(type)                spawn next to the player (online the host makes it for everyone)
//   Cheats.areas()                          [{id, name, x, z}] centres of the areas for the current seed
//   window.CHEATS = { list: Map(name -> {desc, fn}), add(name, desc, fn) }   the combat agent registers commands here;
//       fn(args: string[]) may return a string that is shown in the console. They appear in the panel and on the command line.
// Other systems can read the flags: BX.cheatFlag('ammo') means "never run out of ammo", BX.cheatFlag('money') "never short of money".
// Weapons, when it exists: Weapons.list (array, Map or object of {id, name}) and Weapons.give(id); Weapons.refill() is called each tick under endless ammo.

// the multipliers read by Player.update (one hook line each there); 1 when the console is not active
function cheatMod(name) { const m = window.Cheats && window.Cheats.mods; return m ? m[name] || 1 : 1; }

// the area table (centres follow the seed). The shared source also runs here so this works whatever else is exported.
let _areaSrc = null;
function areaTable(seed) {
  try {
    if (window.Areas && typeof Areas.list === 'function') { const l = Areas.list(seed); if (l && l.length) return l; }
    if (!_areaSrc) _areaSrc = new Function(SHARED_SRC + '\nreturn { AREAS, buildAreas };')();
    return _areaSrc.buildAreas(seed >>> 0).filter((a) => !a.world).map((a) => ({ id: a.id, name: a.name, x: a.x, z: a.z }));
  } catch (e) { return [{ id: 'heartlands', name: 'The Heartlands', x: 0, z: 0 }]; }
}

const Cheats = {
  flags: { god: false, ammo: false, money: false, fly: false },
  mods: { speed: 1, jump: 1, gravity: 1 },
  slow: 1, opened: false, built: false, pending: null, root: null, els: {},
  CSS: `
.bxc { position: fixed; inset: 0; z-index: 40; display: none; align-items: center; justify-content: center; background: rgba(5, 8, 11, .5); backdrop-filter: blur(3px); font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #eef0ec; user-select: none; -webkit-user-select: none; }
.bxc.show { display: flex; }
.bxc-box { width: min(880px, 95vw); max-height: 90vh; overflow: auto; background: rgba(14, 18, 22, .88); border: 1px solid rgba(255, 255, 255, .12); border-radius: 14px; padding: 18px 22px 20px; box-shadow: 0 20px 70px #000a; backdrop-filter: blur(10px); }
.bxc-head { display: flex; align-items: baseline; gap: 12px; }
.bxc-head h2 { font: 600 20px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; letter-spacing: .02em; text-transform: none; margin: 0; }
.bxc-head .sub { flex: 1; font-size: 12.5px; color: #9aa6aa; }
.bxc h3 { font: 600 11.5px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #d9b778; margin: 16px 0 7px; }
.bxc-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.bxc button { font: 500 13.5px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #eef0ec; background: rgba(36, 44, 54, .8); border: 1px solid rgba(255, 255, 255, .13); border-radius: 8px; padding: 7px 12px; cursor: pointer; transition: background .12s, border-color .12s; }
.bxc button:hover { background: rgba(58, 70, 86, .9); }
.bxc button.on { background: rgba(46, 125, 74, .85); border-color: #5fcf8a; }
.bxc button.off { opacity: .4; cursor: default; }
.bxc button.close { margin-left: auto; }
.bxc label { font-size: 12.5px; color: #b8c2c8; display: inline-flex; align-items: center; gap: 6px; }
.bxc input[type=text] { width: 100%; padding: 10px 12px; border-radius: 9px; border: 1px solid rgba(255, 255, 255, .16); background: rgba(6, 9, 12, .8); color: #eef0ec; font: 500 14.5px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; outline: none; user-select: text; -webkit-user-select: text; }
.bxc input[type=text]:focus { border-color: #d9b778; }
.bxc input[type=range] { width: 150px; }
.bxc-tabs { display: flex; flex-wrap: wrap; gap: 4px; margin: 14px 0 4px; padding: 8px 0 10px; border-bottom: 1px solid rgba(255, 255, 255, .1); position: sticky; top: -18px; background: rgba(14, 18, 22, .96); z-index: 1; }
.bxc button.bxc-tab { background: transparent; border-color: transparent; color: #b8c2c8; padding: 6px 12px; border-radius: 16px; }
.bxc button.bxc-tab.on { background: rgba(217, 183, 120, .18); border-color: rgba(217, 183, 120, .55); color: #f3dfb0; }
.bxc-page { min-height: 220px; }
.bxc input.bxc-search { margin: 10px 0 2px; }
.bxc-note { font-size: 12.5px; color: #9aa6aa; margin-top: 10px; }
.bxc-out { margin-top: 7px; min-height: 20px; color: #9fe0b0; font-size: 13px; white-space: pre-wrap; }
.bxc-warn { margin-top: 8px; color: #ffb4a8; font-size: 13px; }
.bxc-tag { position: absolute; top: 12px; left: 50%; transform: translateX(-50%); padding: 3px 11px; border-radius: 999px; background: rgba(14, 18, 22, .6); border: 1px solid rgba(217, 183, 120, .5); color: #f3dfb0; font-size: 12px; letter-spacing: .06em; display: none; }
`,

  // ---------------------------------------------------------------- rules
  net() { return !!(window.NetSync && NetSync.active); },
  allowed() { return !this.net() || !!NetSync.cheatsAllowed; },
  need() { if (this.allowed()) return true; this.say('Cheats are off in this online game. The host can turn them on.', true); return false; },
  say(t, bad) { if (this.els.out) { this.els.out.textContent = t; this.els.out.style.color = bad ? '#ffb4a8' : '#9fe0b0'; } if (!this.opened && typeof UI !== 'undefined' && UI.toast) UI.toast(t); },
  emit(name, arg) { BX.emit('cheat', name, arg); },

  // ---------------------------------------------------------------- toggles
  setFlag(name, on) {
    if (!this.need()) return false;
    this.flags[name] = on === undefined ? !this.flags[name] : !!on;
    if (name === 'fly' && Game.player) { Game.player.flying = this.flags.fly; Game.player.vel.y = 0; }
    this.emit(name, this.flags[name]);
    this.refresh();
    return true;
  },
  setMod(name, v) { if (!this.need()) return; this.mods[name] = v; this.emit(name, v); this.refresh(); },
  setSlow(v) {
    if (this.net()) { this.say('Slow motion is only for solo play.', true); return; }
    if (!this.need()) return;
    this.slow = v; BX.timeScale = v; this.emit('slow', v); this.refresh();
  },
  heal() { if (!this.need()) return; const p = Game.player; if (p) { p.health = 20; p.hunger = 20; p.air = 10; p.dead = false; } this.emit('heal'); this.say('Healed'); },

  // ---------------------------------------------------------------- teleport
  teleport(x, z, y) {
    if (!this.need()) return false;
    const p = Game.player; if (!p) return false;
    if (window.VEH && VEH.seated) VEH.exit(true);
    x = Math.round(x); z = Math.round(z);
    const w = Game.world;
    if (y !== undefined && isFinite(y)) { p.pos.set(x + 0.5, y, z + 0.5); p.vel.set(0, 0, 0); p.peakY = null; this.pending = null; }
    else {
      const h = Math.max(SEA, w.gen.col(x, z).h);
      p.pos.set(x + 0.5, h + 3, z + 0.5); p.vel.set(0, 0, 0); p.peakY = null;
      this.pending = { x, z, t: 0 };
    }
    this.emit('teleport', [x, z]);
    this.say('Teleported to ' + x + ', ' + z);
    return true;
  },
  // wait for the chunk, then stand on solid ground
  settle(dt) {
    const P = this.pending; if (!P) return;
    const p = Game.player, w = Game.world;
    P.t += dt;
    if (!p || !w) { this.pending = null; return; }
    if (w.isLoaded(P.x, P.z)) { p.pos.copy(Game.safeStand(P.x, P.z)); p.vel.set(0, 0, 0); p.peakY = null; this.pending = null; }
    else { p.vel.set(0, 0, 0); p.peakY = null; if (P.t > 40) this.pending = null; }
  },
  areas() { return areaTable(Game.world ? Game.world.seed : 0); },
  goArea(id) {
    if (!this.need()) return;
    if (id === 'moon') {
      if (window.Areas && typeof Areas.travel === 'function') { this.close(); Areas.travel('moon'); this.say('Off to the Moon'); }
      else this.say('The Moon is not in this build yet.', true);
      return;
    }
    const a = this.areas().find((q) => q.id === id);
    if (!a) { this.say('No area called ' + id, true); return; }
    this.teleport(a.x, a.z);
  },
  players() { return window.NetSync && NetSync.active ? NetSync.players() : []; },
  findPlayer(name) { const n = String(name || '').toLowerCase(); return this.players().find((q) => q.name.toLowerCase().startsWith(n)); },
  goPlayer(q) { if (q && q.pos) this.teleport(q.pos.x + 2, q.pos.z + 2, q.pos.y + 0.2); },
  bringPlayer(q) {
    if (!this.need() || !q) return;
    const p = Game.player;
    NetSync.cheatCmd('bring', [q.id, p.pos.x + 2, p.pos.y + 0.2, p.pos.z + 2]);
    this.say('Bringing ' + q.name + ' to you');
  },

  // ---------------------------------------------------------------- vehicles
  vehicleTypes() {
    if (!window.VEH) return [];
    return Object.keys(VEH.types).map((k) => ({ id: k, name: VEH.types[k].name || k, phys: VEH.types[k].phys }));
  },
  // a safe spot a few steps in front of the player; boats look for open water nearby
  spawnSpot(type) {
    const p = Game.player, w = Game.world, def = VEH.types[type], phys = def.phys;
    const d = p.lookDir(); d.y = 0; if (d.lengthSq() < 1e-4) d.set(0, 0, -1); d.normalize();
    const dist = phys === 'plane' ? 24 : phys === 'rocket' || phys === 'boat' ? 16 : 9;
    let x = p.pos.x + d.x * dist, z = p.pos.z + d.z * dist, y = null, bd = 1e9; // BX: bd here, it was block scoped (boats threw)
    const waterTop = (qx, qz) => { for (let yy = WORLD_H - 1; yy > 0; yy--) { const id = w.getId(Math.floor(qx), yy, Math.floor(qz)); if (id === B.water) return yy; if (T_SOLID[id] && T_KIND[id] !== KIND.leaves) return -1; } return -1; };
    if (phys === 'boat') {
      let best = null;
      for (let r = 6; r <= 120; r += 6) for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 6.283, qx = p.pos.x + Math.cos(a) * r, qz = p.pos.z + Math.sin(a) * r;
        if (!w.isLoaded(Math.floor(qx), Math.floor(qz))) continue;
        let deep = true; for (const [ox, oz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) if (waterTop(qx + ox, qz + oz) < 0) deep = false;
        if (deep && r < bd) { bd = r; best = [qx, qz]; }
      }
      if (best) { x = best[0]; z = best[1]; const t = waterTop(x, z); y = t + 0.875 + (def.spawnY || 0) * 0.2; }
    }
    if (y === null) {
      // BX: on land, find room for the whole vehicle: a patch about its size, near level, with no trees, walls or
      // roofs in it, and set it down just above the highest ground there so no wheel starts inside a bump
      const bb = (VEH.model(type) || {}).bbox, hx = bb ? Math.max(-bb.mn.x, bb.mx.x) : 2, hz = bb ? Math.max(-bb.mn.z, bb.mx.z) : 3;
      const tall = (id) => T_KIND[id] === KIND.leaves || BLOCKS[id].axis || id === B.water;
      const fit = (cx, cz) => {
        if (!w.isLoaded(Math.floor(cx), Math.floor(cz))) return null;
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); let lo = 1e9, hi = -1e9;
        for (let a = -hx; a <= hx + 0.01; a += Math.max(1, hx / 3)) for (let b = -hz; b <= hz + 0.01; b += Math.max(1, hz / 3)) {
          const qx = Math.floor(cx + fz * a + fx * b), qz = Math.floor(cz - fx * a + fz * b);
          if (!w.isLoaded(qx, qz)) return null;
          const top = w.surfaceY(qx, qz), id = w.getId(qx, top, qz);
          if (tall(id)) return null;
          lo = Math.min(lo, top); hi = Math.max(hi, top);
        }
        return hi - lo <= (phys === 'plane' ? 2 : 3) ? hi : null;
      };
      let top = fit(x, z);
      for (let r = 4; top === null && r <= 40; r += 4) for (let i = 0; i < 12 && top === null; i++) {
        const a = (i / 12) * 6.283, qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r, t = fit(qx, qz);
        if (t !== null) { top = t; x = qx; z = qz; }
      }
      if (top === null) top = w.surfaceY(Math.floor(x), Math.floor(z));
      y = top + 1 + (def.spawnY || 0.5) + (phys === 'heli' || phys === 'plane' ? 0.35 : 0.15);
    }
    return { x, y, z, yaw: p.yaw, water: phys === 'boat' && bd < 1e9 };
  },
  dropVehicle(type) {
    if (!window.VEH || !VEH.types[type]) { this.say('No vehicle called ' + type, true); return null; }
    if (!this.need() || !Game.player) return null;
    const s = this.spawnSpot(type);
    this.emit('vehicle', type);
    if (this.net()) { NetSync.cheatCmd('veh', [type, s.x, s.y, s.z, s.yaw]); this.say('Dropped a ' + VEH.types[type].name); return null; }
    const v = VEH.spawn(type, [s.x, s.y, s.z], s.yaw);
    this.say('Dropped a ' + VEH.types[type].name + (VEH.types[type].phys === 'boat' && !s.water ? ' (no water close by, so it is on land)' : ''));
    return v;
  },

  // ---------------------------------------------------------------- weapons
  weaponList() {
    const W = window.Weapons || (typeof Weapons !== 'undefined' ? Weapons : null);
    if (!W) return [];
    let l = W.list || W.defs || W.types || W.all || window.WEAPONS; // the roster lives in WEAPONS (62_weapons.js)
    if (typeof l === 'function') l = l.call(W);
    if (!l) return [];
    const out = [];
    const norm = (k, v) => out.push({ id: v && (v.id || v.key) || k, name: v && v.name || String(k) });
    if (l instanceof Map) l.forEach((v, k) => norm(k, v)); else if (Array.isArray(l)) l.forEach((v, i) => norm(typeof v === 'string' ? v : i, typeof v === 'string' ? { name: v, id: v } : v)); else Object.keys(l).forEach((k) => norm(k, l[k]));
    return out;
  },
  give(id) {
    if (!this.need()) return;
    const W = window.Weapons || (typeof Weapons !== 'undefined' ? Weapons : null);
    if (!W || typeof W.give !== 'function') { this.say('Weapons are not in this build yet.', true); return; }
    const l = this.weaponList(), q = String(id).toLowerCase();
    const hit = l.find((w) => String(w.id).toLowerCase() === q) || l.find((w) => w.name.toLowerCase().startsWith(q)) || l.find((w) => w.name.toLowerCase().includes(q));
    W.give(hit ? hit.id : id);
    this.emit('give', id);
    this.say('You have the ' + (hit ? hit.name : id));
  },
  registry() { return window.CHEATS || (typeof CHEATS !== 'undefined' ? CHEATS : null); },

  // ---------------------------------------------------------------- world
  weather(kind) {
    if (!this.need()) return;
    if (!WEATHER[kind]) { this.say('Weather: ' + Object.keys(WEATHER).join(', '), true); return; }
    if (this.net() && !NetSync.isHost) NetSync.cheatCmd('weather', [kind]); else Game.setWeather(kind, true);
    this.say('Weather: ' + kind);
  },
  setTime(h) {
    if (!this.need()) return;
    h = ((h % 24) + 24) % 24;
    if (this.net() && !NetSync.isHost) NetSync.cheatCmd('time', [h]); else Game.time = h;
    this.say('The time is ' + Math.floor(h) + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0'));
  },
  // run on the host for requests that clients send (and on a solo player)
  applyWorld(kind, a) {
    if (kind === 'time') Game.time = ((+a[0] % 24) + 24) % 24;
    else if (kind === 'weather') { if (WEATHER[a[0]]) Game.setWeather(a[0], true); }
    else if (kind === 'veh') { if (window.VEH && VEH.types[a[0]]) VEH.spawn(a[0], [+a[1], +a[2], +a[3]], +a[4] || 0); }
  },
  spawnCreature(type) {
    if (!this.need()) return;
    if (!SPECIES[type]) { this.say('Creatures: ' + Object.keys(SPECIES).join(', '), true); return; }
    const p = Game.player, d = p.lookDir(); d.y = 0; d.normalize();
    const x = p.pos.x + d.x * 6, z = p.pos.z + d.z * 6;
    Creatures.spawn(type, x, Game.world.surfaceY(Math.floor(x), Math.floor(z)) + 1, z);
    this.say('A ' + SPECIES[type].name + ' appears');
  },

  // ---------------------------------------------------------------- BX: any block, any tree
  blockList() {
    const sort = (k) => /stairs|trapdoor|door|bed|chest|furnace|crafting|ladder|lamp|torch|lantern|campfire/.test(k) ? 'Useful and furniture'
      : /log|planks|leaves|wood|bamboo|thatch|shoji/.test(k) ? 'Wood and leaves'
        : /ore|ingot|coal|iron|gold|copper|crystal|skyglass/.test(k) ? 'Ores and metal'
          : /glass|led|neon|light/.test(k) ? 'Glass and light'
            : /grass|dirt|sand(?!stone)|gravel|clay(?!_brick)|mud|snow|ice|moss|flower|bush|berr|fern|reed|cactus|water|lava|peat|podzol|kelp|coral|mushroom|fungus|lily|papyrus|soil|turf|shrub|brush|petal|bell|spire|mote|scorched|pebble/.test(k) ? 'Nature'
              : /lane|road|marking|office|cargo|container|corrugated|copper|palace|rubble/.test(k) ? 'City and industry'
              : /slate|claystone|scree|obsidian/.test(k) ? 'Stone, brick and building'
              : /stone|cobble|brick|concrete|marble|tile|plaster|asphalt|slab|steel|panel|basalt|granite|rock|regolith|sandbag/.test(k) ? 'Stone, brick and building'
                : /wool|cloth|carpet/.test(k) ? 'Wool and cloth' : 'Other';
    return BLOCKS.filter((d) => d && d.id && ITEMS[d.key] && !d.hidden && !/_branch|_limb/.test(d.key)).map((d) => ({ id: d.key, name: d.name || d.key, group: sort(d.key) }));
  },
  giveBlock(key, n = 64) {
    if (!this.need()) return;
    const q = String(key).toLowerCase(), l = this.blockList();
    const hit = l.find((b) => b.id === q) || l.find((b) => b.name.toLowerCase() === q) || l.find((b) => b.name.toLowerCase().startsWith(q)) || l.find((b) => b.name.toLowerCase().includes(q) || b.id.includes(q));
    if (!hit) { this.say('No block called ' + key, true); return; }
    const p = Game.player, left = p.inventory.add(hit.id, n);
    if (left) Entities.spawnDrop(hit.id, left, p.pos.clone().add(V3(0, 1, 0)));
    p.inventory.version++;
    this.emit('block', hit.id); this.say(n + ' ' + hit.name);
  },
  TREES: [['oak', 'Oak'], ['bigoak', 'Great oak'], ['birch', 'Birch'], ['blossom', 'Blossom'], ['pine', 'Pine'], ['cypress', 'Cypress'], ['palm', 'Palm'], ['datepalm', 'Date palm'], ['jungle', 'Jungle tree'], ['bigjungle', 'Giant jungle tree'], ['cactus', 'Cactus'], ['fallen', 'Fallen log'], ['boulder', 'Boulder']],
  // grows a tree the way the world does (same shapes), a few steps in front of you, as ordinary shared block edits
  plantTree(kind) {
    if (!this.need()) return;
    const T = this.TREES.find((t) => t[0] === kind || t[1].toLowerCase().startsWith(String(kind).toLowerCase()));
    if (!T || Areas.isMoon) { this.say(Areas.isMoon ? 'Nothing grows on the Moon' : 'Trees: ' + this.TREES.map((t) => t[0]).join(', '), true); return; }
    const p = Game.player, w = Game.world, g = w.gen, d = p.lookDir(); d.y = 0; if (d.lengthSq() < 1e-4) d.set(0, 0, -1); d.normalize();
    const big = /big/.test(T[0]), x = Math.floor(p.pos.x + d.x * (big ? 10 : 6)), z = Math.floor(p.pos.z + d.z * (big ? 10 : 6));
    const y = w.surfaceY(x, z);
    const t = { x, y, z, kind: T[0], seed: (Math.random() * 1e9) >>> 0, c: g.col(x, z) };
    const edits = [];
    for (let cz = Math.floor((z - 20) / 16); cz <= Math.floor((z + 20) / 16); cz++) for (let cx = Math.floor((x - 20) / 16); cx <= Math.floor((x + 20) / 16); cx++) {
      const blocks = new Uint16Array(16 * 16 * WORLD_H);
      g.growTree(blocks, cx * 16, cz * 16, t);
      for (let i = 0; i < blocks.length; i++) if (blocks[i]) { const lx = i & 15, lz = (i >> 4) & 15, yy = i >> 8; edits.push([cx * 16 + lx, yy, cz * 16 + lz, blocks[i]]); }
    }
    if (!edits.length) { this.say('No room for that here', true); return; }
    BX.edit.batch('cheat', () => { for (const [ex, ey, ez, id] of edits) { const cur = w.getId(ex, ey, ez); if (cur === 0 || T_KIND[cur] === KIND.cross || T_KIND[cur] === KIND.leaves || T_KIND[id & 255] !== KIND.leaves) BX.edit.set(ex, ey, ez, id, 'cheat'); } });
    this.emit('tree', T[0]); this.say((/^[aeiou]/i.test(T[1]) ? 'An ' : 'A ') + T[1].toLowerCase() + ' grows');
  },

  // ---------------------------------------------------------------- command line
  cmds: null,
  buildCmds() {
    const C = new Map(), me = this;
    const add = (n, d, fn) => C.set(n, { desc: d, fn });
    const onoff = (a) => (a === undefined ? undefined : /^(on|1|true|yes)$/i.test(a) ? true : /^(off|0|false|no)$/i.test(a) ? false : undefined);
    add('help', 'list the commands', () => 'Commands: ' + [...C.keys(), ...(me.registry() ? [...me.registry().list.keys()] : [])].join(', '));
    add('god', 'god mode [on|off]', (a) => (me.setFlag('god', onoff(a[0])) ? 'God mode ' + (me.flags.god ? 'on' : 'off') : ''));
    add('ammo', 'endless ammo [on|off]', (a) => (me.setFlag('ammo', onoff(a[0])) ? 'Endless ammo ' + (me.flags.ammo ? 'on' : 'off') : ''));
    add('money', 'endless money [on|off]', (a) => (me.setFlag('money', onoff(a[0])) ? 'Endless money ' + (me.flags.money ? 'on' : 'off') : ''));
    add('cash', 'cash [amount]: add money', (a) => { if (!me.need()) return ''; const n = Math.min(1e7, Math.max(0, parseInt(a[0], 10) || 10000)); me.emit('cash', n); BX.money = (BX.money || 0) + n; return '+$' + n; });
    add('heal', 'full health', () => { me.heal(); return ''; });
    add('fly', 'fly mode [on|off] (Space up, C down)', (a) => (me.setFlag('fly', onoff(a[0])) ? 'Fly mode ' + (me.flags.fly ? 'on' : 'off') : ''));
    add('speed', 'speed <1..10>: run faster', (a) => { me.setMod('speed', clamp(parseFloat(a[0]) || 1, 0.2, 10)); return 'Speed x' + me.mods.speed; });
    add('jump', 'jump <1..8>: jump higher', (a) => { me.setMod('jump', clamp(parseFloat(a[0]) || 1, 0.3, 8)); return 'Jump x' + me.mods.jump; });
    add('gravity', 'gravity <0.05..3>: 1 is normal', (a) => { me.setMod('gravity', clamp(parseFloat(a[0]) || 1, 0.05, 3)); return 'Gravity x' + me.mods.gravity; });
    add('slow', 'slow <0.1..1>: slow motion', (a) => { me.setSlow(clamp(parseFloat(a[0]) || 1, 0.1, 1)); return ''; });
    add('time', 'time <0..24>: hour of the day', (a) => { me.setTime(parseFloat(a[0])); return ''; });
    add('weather', 'weather <clear|cloudy|rain|storm>', (a) => { me.weather((a[0] || '').toLowerCase()); return ''; });
    add('give', 'give <weapon>', (a) => { me.give(a.join(' ')); return ''; });
    add('weapons', 'list weapons', () => me.weaponList().map((w) => w.id).join(', ') || 'No weapons yet');
    add('spawn', 'spawn <vehicle>: drop it next to you', (a) => { me.dropVehicle((a[0] || '').toLowerCase()); return ''; });
    add('vehicles', 'list vehicles', () => me.vehicleTypes().map((v) => v.id).join(', '));
    add('creature', 'creature <type>: spawn one', (a) => { me.spawnCreature((a[0] || '').toLowerCase()); return ''; });
    add('block', 'block <name> [count]: any building block', (a) => { const n = /^\d+$/.test(a[a.length - 1] || '') ? Math.min(640, +a.pop()) : 64; me.giveBlock(a.join(' '), n); return ''; });
    add('blocks', 'list blocks', () => me.blockList().map((b) => b.id).join(', '));
    add('tree', 'tree <kind>: grow one in front of you', (a) => { me.plantTree((a[0] || 'oak').toLowerCase()); return ''; });
    add('tp', 'tp <x> <z>, tp <player>, or tp <area>', (a) => {
      if (a.length >= 2 && !isNaN(+a[0]) && !isNaN(+a[1])) { me.teleport(+a[0], +a[1], a[2] !== undefined ? +a[2] : undefined); return ''; }
      const ar = me.areas().find((q) => q.id === (a[0] || '').toLowerCase() || q.name.toLowerCase().startsWith((a[0] || '').toLowerCase()));
      if (ar) { me.goArea(ar.id); return ''; }
      if ((a[0] || '').toLowerCase() === 'moon') { me.goArea('moon'); return ''; }
      const q = me.findPlayer(a[0]); if (q) { me.goPlayer(q); return ''; }
      return 'No place or player called ' + (a[0] || '');
    });
    add('bring', 'bring <player> to you', (a) => { const q = me.findPlayer(a[0]); if (q) me.bringPlayer(q); else return 'No player called ' + (a[0] || ''); return ''; });
    add('where', 'show your position', () => { const p = Game.player.pos; return 'x ' + p.x.toFixed(1) + '  y ' + p.y.toFixed(1) + '  z ' + p.z.toFixed(1); });
    add('areas', 'list the area centres', () => me.areas().map((a) => a.id + ' ' + a.x + ' ' + a.z).join('\n'));
    return C;
  },
  run(line) {
    if (!this.cmds) this.cmds = this.buildCmds();
    const parts = String(line || '').trim().split(/\s+/), c = (parts.shift() || '').toLowerCase();
    if (!c) return '';
    const own = this.cmds.get(c), reg = this.registry(), ext = reg && reg.list ? reg.list.get(c) : null;
    let res = '';
    try {
      if (own) res = own.fn(parts);
      else if (ext) { if (!this.need()) return ''; res = ext.fn(parts); }
      else res = 'Unknown command. Type help';
    } catch (e) { console.error(e); res = 'That did not work: ' + e.message; }
    if (typeof res === 'string' && res) this.say(res);
    return res || '';
  },

  // ---------------------------------------------------------------- panel
  build() {
    if (this.built) return; this.built = true;
    const st = document.createElement('style'); st.textContent = this.CSS; document.head.appendChild(st);
    const root = this.root = document.createElement('div'); root.className = 'bxc';
    root.addEventListener('mousedown', (e) => { if (e.target === root) this.close(); });
    root.addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'Backquote') { e.preventDefault(); e.stopPropagation(); this.close(); return; } e.stopPropagation(); });
    root.addEventListener('keyup', (e) => e.stopPropagation());
    const box = this.box = document.createElement('div'); box.className = 'bxc-box'; root.appendChild(box);
    document.body.appendChild(root);
    this.tag = document.createElement('div'); this.tag.className = 'bxc-tag'; BX.hud.root.appendChild(this.tag);
    this.tag.style.pointerEvents = 'none';
  },
  mk(tag, cls, parent, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; },
  // BX: a tabbed panel that always opens on the first tab, at the top. Long lists (weapons, blocks) have a search box.
  TABS: [['player', 'Player'], ['weapons', 'Weapons'], ['vehicles', 'Vehicles'], ['blocks', 'Blocks'], ['nature', 'Animals and trees'], ['world', 'Time and weather'], ['travel', 'Travel'], ['commands', 'Commands']],
  render() {
    const box = this.box, mk = this.mk;
    box.textContent = '';
    this.togs = [];
    const ok = this.allowed(), net = this.net(), host = net && NetSync.isHost;
    const head = mk('div', 'bxc-head', box);
    mk('h2', null, head, 'Cheats');
    mk('div', 'sub', head, net ? (ok ? 'Cheats are on in this online game.' : 'Online: cheats are off unless the host turns them on.') : 'Press ` or Esc to close.');
    const cl = mk('button', 'close', head, 'Close'); cl.onclick = () => this.close();
    const btn = (parent, label, fn, opt = {}) => {
      const b = mk('button', opt.cls || '', parent, label);
      if (opt.dis) b.classList.add('off');
      b.onclick = () => { if (opt.dis) { this.need(); return; } fn(); };
      if (opt.get) this.togs.push([b, opt.get]);
      return b;
    };
    if (host) { const r = mk('div', 'bxc-row', box); r.style.marginTop = '10px'; btn(r, NetSync.cheatsAllowed ? 'Cheats allowed for everyone' : 'Allow cheats for everyone', () => { NetSync.setCheatsAllowed(!NetSync.cheatsAllowed); this.render(); }, { get: () => NetSync.cheatsAllowed }); }
    const tabs = mk('div', 'bxc-tabs', box), page = mk('div', 'bxc-page', box);
    this.els.out = mk('div', 'bxc-out', box);
    const show = (id) => {
      this.tab = id; page.textContent = ''; this.els.inp = null;
      this.togs = this.togs.filter(([b]) => document.contains(b));
      for (const t of tabs.children) t.classList.toggle('on', t.dataset.t === id);
      this['_tab_' + id](page, btn, mk, ok, net);
      box.scrollTop = 0; this.refresh();
    };
    for (const [id, name] of this.TABS) { const t = mk('button', 'bxc-tab', tabs, name); t.dataset.t = id; t.onclick = () => show(id); }
    show(this.TABS[0][0]);
  },
  // a search box that filters the buttons of a list
  _search(page, mk, placeholder, fill) {
    const inp = mk('input', 'bxc-search', page); inp.type = 'text'; inp.placeholder = placeholder; inp.autocomplete = 'off'; inp.spellcheck = false;
    const list = mk('div', null, page);
    const go = () => { list.textContent = ''; fill(list, inp.value.trim().toLowerCase()); this.refresh(); };
    inp.addEventListener('input', go); go();
  },
  _tab_player(page, btn, mk, ok, net) {
    mk('h3', null, page, 'You');
    let r = mk('div', 'bxc-row', page);
    btn(r, 'God mode', () => this.setFlag('god'), { dis: !ok, get: () => this.flags.god });
    btn(r, 'Endless ammo', () => this.setFlag('ammo'), { dis: !ok, get: () => this.flags.ammo });
    btn(r, 'Endless money', () => this.setFlag('money'), { dis: !ok, get: () => this.flags.money });
    btn(r, 'Heal', () => this.heal(), { dis: !ok });
    mk('h3', null, page, 'Movement');
    r = mk('div', 'bxc-row', page);
    btn(r, 'Fly (Space up, C down)', () => this.setFlag('fly'), { dis: !ok, get: () => this.flags.fly });
    btn(r, 'Super speed', () => this.setMod('speed', this.mods.speed > 1 ? 1 : 3), { dis: !ok, get: () => this.mods.speed > 1 });
    btn(r, 'Big jump', () => this.setMod('jump', this.mods.jump > 1 ? 1 : 2.6), { dis: !ok, get: () => this.mods.jump > 1 });
    btn(r, 'Low gravity', () => this.setMod('gravity', this.mods.gravity < 1 ? 1 : 0.28), { dis: !ok, get: () => this.mods.gravity < 1 });
    btn(r, 'Slow motion', () => this.setSlow(this.slow < 1 ? 1 : 0.35), { dis: !ok || net, get: () => this.slow < 1 });
  },
  _tab_weapons(page, btn, mk, ok) {
    const W = window.WEAPONS || {}, here = window.Weapons && Weapons.currentEra ? Weapons.currentEra() : 'ww2';
    const label = { ancient: 'Ancient', ww2: 'World War era', modern: 'Modern', moon: 'Moon' };
    const eras = [here, ...['ancient', 'ww2', 'modern', 'moon'].filter((e) => e !== here)];
    const ws = this.weaponList();
    this._search(page, mk, 'Search weapons', (list, q) => {
      for (const e of eras) {
        const l = ws.filter((w) => W[w.id] && W[w.id].era === e && (!q || w.name.toLowerCase().includes(q)));
        if (!l.length) continue;
        mk('h3', null, list, (label[e] || e) + (e === here ? ' (this area)' : ''));
        const r = mk('div', 'bxc-row', list);
        for (const w of l) btn(r, w.name, () => this.give(w.id), { dis: !ok });
      }
    });
  },
  _tab_vehicles(page, btn, mk, ok) {
    const vs = this.vehicleTypes();
    const groups = [['Ground', ['wheeled', 'tracked']], ['Air', ['plane', 'heli']], ['Sea', ['boat']], ['Space', ['rocket', 'lander']]];
    for (const [gn, kinds] of groups) {
      const l = vs.filter((v) => kinds.includes(v.phys)); if (!l.length) continue;
      mk('h3', null, page, gn); const r = mk('div', 'bxc-row', page);
      for (const v of l) btn(r, v.name, () => this.dropVehicle(v.id), { dis: !ok });
    }
    const other = vs.filter((v) => !groups.some((g) => g[1].includes(v.phys)));
    if (other.length) { mk('h3', null, page, 'Other'); const r = mk('div', 'bxc-row', page); for (const v of other) btn(r, v.name, () => this.dropVehicle(v.id), { dis: !ok }); }
  },
  _tab_blocks(page, btn, mk, ok) {
    const bl = this.blockList(), name = {};
    mk('div', 'bxc-note', page, 'Each click puts a stack of 64 in your inventory.');
    this._search(page, mk, 'Search blocks', (list, q) => {
      const l = bl.filter((b) => !q || b.name.toLowerCase().includes(q) || b.id.includes(q));
      const groups = [...new Set(l.map((b) => b.group))];
      for (const g of groups) {
        mk('h3', null, list, name[g] || (g[0].toUpperCase() + g.slice(1)));
        const r = mk('div', 'bxc-row', list);
        for (const b of l.filter((q2) => q2.group === g)) btn(r, b.name, () => this.giveBlock(b.id, 64), { dis: !ok });
      }
    });
  },
  _tab_nature(page, btn, mk, ok) {
    mk('h3', null, page, 'Animals and creatures (appear in front of you)');
    let r = mk('div', 'bxc-row', page);
    for (const k of Object.keys(SPECIES)) btn(r, SPECIES[k].name, () => this.spawnCreature(k), { dis: !ok });
    mk('h3', null, page, 'Trees (grow in front of you)');
    r = mk('div', 'bxc-row', page);
    for (const [k, n] of this.TREES) btn(r, n, () => this.plantTree(k), { dis: !ok });
  },
  _tab_world(page, btn, mk, ok) {
    mk('h3', null, page, 'Time');
    let r = mk('div', 'bxc-row', page);
    for (const [n, h] of [['Dawn', 6], ['Noon', 12], ['Dusk', 18.5], ['Midnight', 0]]) btn(r, n, () => this.setTime(h), { dis: !ok });
    mk('h3', null, page, 'Weather');
    r = mk('div', 'bxc-row', page);
    for (const k of Object.keys(WEATHER)) btn(r, k[0].toUpperCase() + k.slice(1), () => this.weather(k), { dis: !ok });
  },
  _tab_travel(page, btn, mk, ok) {
    mk('h3', null, page, 'Areas');
    let r = mk('div', 'bxc-row', page);
    for (const a of this.areas()) if (a.id !== 'moon' && !a.world) btn(r, a.name, () => this.goArea(a.id), { dis: !ok });
    btn(r, 'The Moon', () => this.goArea('moon'), { dis: !ok || !(window.Areas && Areas.travel) });
    mk('h3', null, page, 'A place');
    const xz = mk('div', 'bxc-row', page);
    mk('label', null, xz, 'x');
    const ix = mk('input', null, xz); ix.type = 'text'; ix.style.width = '90px'; ix.placeholder = '0';
    mk('label', null, xz, 'z');
    const iz = mk('input', null, xz); iz.type = 'text'; iz.style.width = '90px'; iz.placeholder = '0';
    btn(xz, 'Go', () => { const x = parseFloat(ix.value), z = parseFloat(iz.value); if (isNaN(x) || isNaN(z)) this.say('Type an x and a z', true); else this.teleport(x, z); }, { dis: !ok });
    const pl = this.players();
    if (pl.length) { mk('h3', null, page, 'Players'); r = mk('div', 'bxc-row', page); for (const q of pl) { btn(r, 'Go to ' + q.name, () => this.goPlayer(q), { dis: !ok }); btn(r, 'Bring ' + q.name, () => this.bringPlayer(q), { dis: !ok }); } }
  },
  _tab_commands(page, btn, mk, ok) {
    const reg = this.registry();
    if (reg && reg.list && reg.list.size) {
      mk('h3', null, page, 'More cheats'); const r = mk('div', 'bxc-row', page);
      for (const [n, c] of reg.list) { const b = btn(r, n, () => this.run(n), { dis: !ok }); b.title = c.desc || ''; }
    }
    mk('h3', null, page, 'Command line');
    const inp = this.els.inp = mk('input', null, page); inp.type = 'text'; inp.placeholder = 'Type a command (help lists them) and press Enter'; inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.style.width = '100%';
    const hist = this.hist || (this.hist = []); let hi = hist.length;
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { if (inp.value.trim()) { hist.push(inp.value); hi = hist.length; } this.run(inp.value); inp.value = ''; }
      else if (e.key === 'ArrowUp') { if (hi > 0) inp.value = hist[--hi]; e.preventDefault(); }
      else if (e.key === 'ArrowDown') { inp.value = hi < hist.length - 1 ? hist[++hi] : ''; hi = Math.min(hi, hist.length); e.preventDefault(); }
    });
    if (!(window.Touch && Touch.active)) setTimeout(() => inp.focus(), 0);
  },
  refresh() {
    for (const [b, get] of this.togs || []) b.classList.toggle('on', !!get());
    const on = [this.flags.god && 'GOD', this.flags.ammo && 'AMMO', this.flags.money && 'MONEY', this.flags.fly && 'FLY', this.mods.speed > 1 && 'SPEED', this.mods.jump > 1 && 'JUMP', this.mods.gravity < 1 && 'LOW GRAVITY', this.slow < 1 && 'SLOW'].filter(Boolean);
    if (this.tag) { const show = on.length && this.allowed(); this.tag.style.display = show ? 'block' : 'none'; if (show) this.tag.textContent = on.join(' · ') + ' (cheats)'; }
  },

  // ---------------------------------------------------------------- open and close
  open() {
    if (this.opened || !Game.player || !BX.live) return;
    this.build();
    this.render();
    this.opened = true;
    this.wasPlaying = Game.state === 'playing';
    if (this.wasPlaying) { Game.state = 'screen'; Game.player.keys.clear(); Game.player.mouse.left = Game.player.mouse.right = false; Game.releaseMouse(); }
    this.root.classList.add('show');
    this.box.scrollTop = 0;
  },
  close() {
    if (!this.opened) return;
    this.opened = false; this.root.classList.remove('show');
    if (document.activeElement && this.root.contains(document.activeElement)) document.activeElement.blur();
    if (this.wasPlaying && Game.state === 'screen') { Game.state = 'playing'; Game.captureMouse(); }
    this.refresh();
  },
  toggle() { if (this.opened) this.close(); else this.open(); },

  // ---------------------------------------------------------------- the system
  init() {
    window.Cheats = this; if (window.__ashlar) window.__ashlar.Cheats = this;
    // the registry is the combat module's (65_shop.js made it first): keep its list, flags and run intact and share its flags
    let C = window.CHEATS || (typeof CHEATS !== 'undefined' ? CHEATS : null);
    if (!C) C = window.CHEATS = { list: new Map(), flags: {}, add(name, desc, fn) { this.list.set(String(name).toLowerCase(), { desc, fn }); return this; } };
    if (!C.flags) C.flags = {};
    for (const k of Object.keys(this.flags)) if (C.flags[k] === undefined) C.flags[k] = this.flags[k];
    this.flags = C.flags; if (!C.mods) C.mods = this.mods;
    if (!BX.cheats || !(BX.cheats.list instanceof Map)) BX.cheats = C;
    window.CHEAT = C.flags;
    // typed commands from anywhere obey the online rule: the host decides whether cheats are allowed
    if (C.run && !C._netGate) { const run0 = C.run; C._netGate = true; C.run = function (line) { if (!Cheats.allowed()) return 'Cheats are off in this online game.'; return run0.call(this, line); }; }
    this.build();
    addEventListener('keydown', (e) => {
      if (e.code !== 'Backquote' || e.repeat) return;
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !this.root.contains(a)) return;
      if (!this.opened && !BX.live) return;
      e.preventDefault(); e.stopImmediatePropagation(); this.toggle();
    }, true);
    addEventListener('keydown', (e) => { if (this.opened && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); } }, true);
  },
  fixed(dt) {
    const p = Game.player; if (!p) return;
    this.settle(dt);
    if (!this.allowed()) {
      // the host turned cheats off: clear everything
      if (this.flags.god || this.flags.ammo || this.flags.money || this.flags.fly || this.mods.speed !== 1 || this.mods.jump !== 1 || this.mods.gravity !== 1 || this.slow !== 1) {
        this.flags.god = this.flags.ammo = this.flags.money = this.flags.bigboom = false; if (this.flags.fly) { this.flags.fly = false; p.flying = false; }
        this.mods.speed = this.mods.jump = this.mods.gravity = 1; this.slow = 1; BX.timeScale = 1; this.refresh();
      }
      return;
    }
    if (this.flags.god && !p.dead) { p.health = 20; p.hunger = Math.max(p.hunger, 10); p.air = 10; }
    if (this.flags.ammo) { const W = window.Weapons || (typeof Weapons !== 'undefined' ? Weapons : null); if (W && typeof W.refill === 'function') W.refill(); }
    if (this.flags.fly && !p.flying && !(window.VEH && VEH.seated)) p.flying = true;
  },
};
BX.register({ name: 'cheats', order: 60, init() { Cheats.init(); }, fixed(dt) { Cheats.fixed(dt); } });
