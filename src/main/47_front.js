// ================================================================ Front: the BlockfrontX extension layer
// Every new feature (combat, soldiers, battles, vehicles, areas, cheats, multiplayer, touch) registers a system here
// instead of editing the core game loop. Game calls these hooks at fixed points (see 85_game.js and 99_main.js).
//
// A system is a plain object with any of:
//   name                      string, for debugging
//   init()                    once, after the renderer, UI and entities are ready
//   reset()                   when a world is disposed (new game, title screen, area change)
//   start(game)               when a new game or area has just begun (player exists)
//   tick(dt, game)            every simulated frame, after creatures update and before the camera is placed
//   frame(dt, game)           every frame, even when paused or on the title screen (visual-only updates)
//   lights(out, game)         push point lights {x,y,z,color:[r,g,b],power,radius,type,held} into out
//   key(code, down, game)     return true to consume the key (only called while playing)
//   mouse(button, down, game) return true to consume the click (only called while playing)
//   hud(dt, game)             update DOM HUD elements
//
// Possession: while Front.possess is set (a vehicle, a turret, a spectator camera), it drives instead of the player:
//   possess.update(dt, game)  move, keep game.player.pos in sync (it centres chunk streaming)
//   possess.camera(cam, dt, game)  place the camera
//   possess.key / mouse       optional input handlers, called before systems
//   possess.viewmodel         true to keep drawing the first-person hands
const Front = {
  systems: [],
  possess: null,
  area: 'heartlands',
  areas: {},            // id -> { id, name, blurb, features, gravity, ... } (filled by the areas system)
  damageables: new Set(), // objects with { pos: Vector3, radius, team, damage(amount, info) }
  cheats: new Map(),    // name -> { desc, fn(args, game) }
  flags: {},            // cheat and debug switches, e.g. god, infiniteAmmo
  register(sys) { this.systems.push(sys); if (this._ready && sys.init) sys.init(); return sys; },
  _call(fn, ...a) { for (const s of this.systems) if (s[fn]) { try { s[fn](...a); } catch (e) { console.error('[Front]', s.name, fn, e); window.__lastError = String(e.stack || e); } } },
  init() { this._ready = true; this._call('init'); },
  reset() { this.possess = null; this.damageables.clear(); this._call('reset'); },
  start(game) { this._call('start', game); },
  tick(dt, game) { this._call('tick', dt, game); },
  frame(dt, game) { this._call('frame', dt, game); },
  lights(out, game) { this._call('lights', out, game); },
  hud(dt, game) { this._call('hud', dt, game); },
  key(code, down, game) {
    const p = this.possess;
    if (p && p.key && p.key(code, down, game)) return true;
    for (const s of this.systems) if (s.key && s.key(code, down, game)) return true;
    return false;
  },
  mouse(button, down, game) {
    const p = this.possess;
    if (p && p.mouse && p.mouse(button, down, game)) return true;
    for (const s of this.systems) if (s.mouse && s.mouse(button, down, game)) return true;
    return false;
  },
  cheat(name, desc, fn) { this.cheats.set(name.toLowerCase(), { desc, fn }); },

  // ---------------------------------------------------------------- shared combat helpers (combat system may replace these)
  // damage every damageable within radius of pos (falls off linearly), plus the player
  damageAt(pos, radius, amount, info = {}) {
    for (const d of this.damageables) {
      if (!d.pos || d.dead) continue;
      const r = radius + (d.radius || 0.5), dist = d.pos.distanceTo(pos);
      if (dist < r) d.damage(amount * (1 - dist / r * 0.7), Object.assign({ pos }, info));
    }
    const g = Game, p = g.player;
    if (p && !p.dead && !this.flags.god) {
      const e = p.pos.clone(); e.y += 0.9; const dist = e.distanceTo(pos), r = radius + 0.4;
      if (dist < r && info.hurtsPlayer !== false) p.damage(Math.max(1, Math.round(amount * (1 - dist / r * 0.7) / 5)), g, pos, info.cause || 'blast');
    }
  },
  // carve a rough sphere out of the world, softer blocks go further, throw debris, light flash, sound
  explode(pos, power = 3, info = {}) {
    const w = Game.world; if (!w) return;
    const R = Math.ceil(power), cx = Math.floor(pos.x), cy = Math.floor(pos.y), cz = Math.floor(pos.z);
    let n = 0;
    for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) {
      const x = cx + dx, y = cy + dy, z = cz + dz; if (y < 2 || y >= WORLD_H) continue;
      const id = w.getId(x, y, z); if (!id || BLOCKS[id].fluid) continue;
      const hard = BLOCKS[id].hardness === undefined ? 1 : BLOCKS[id].hardness;
      if (hard < 0 || id === B.bedrock) continue;
      const reach = power / (0.75 + Math.min(hard, 6) * 0.18) + (rand01(x * 7 + y * 13, z * 3 + info.seed | 0) - 0.5) * 0.9;
      if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
      w.setBlock(x, y, z, 0, { urgent: true });
      if ((n++ & 3) === 0) Entities.burst(w, V3(x + 0.5, y + 0.5, z + 0.5), id, 2, 2.2);
    }
    if (info.damage !== 0) this.damageAt(pos, power * 1.6, info.damage || power * 30, info);
    this.flash = { x: pos.x, y: pos.y, z: pos.z, t: 0.18, power: power * 6 };
    if (typeof Audio !== 'undefined' && Audio.play) try { Audio.play('thunder', Math.min(1, power / 4)); } catch (e) { /* audio optional */ }
    this._call('onExplode', pos, power, info);
  },
};
// the explosion flash is a short-lived point light
Front.register({
  name: 'flash',
  lights(out) { const f = Front.flash; if (f && f.t > 0) out.push({ x: f.x, y: f.y, z: f.z, color: [1, 0.62, 0.3], power: f.power * (f.t / 0.18), radius: 18, type: 1, held: true }); },
  frame(dt) { const f = Front.flash; if (f) f.t -= dt; },
});
