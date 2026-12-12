// ================================================================ BX: villagers (wander, flee, trade; never harmed)
// When you come within about 140 m of a village, its villagers step out: one for each building, in plain clothes
// (the civilian figures of 63_soldiers.js, which no damage can touch). They stroll between doorsteps and the square,
// stop to look around, and run from gunfire and explosions, then come back when it is quiet. Right click (or tap
// use) a villager to trade: farmers, smiths and traders each buy some goods for gold ingots and sell others.
// Villagers are local scenery on each machine; trades only touch your own inventory.
const VILLAGER_KINDS = {
  farmer: { name: 'Farmer', offers: [[['wool', 6], ['gold_ingot', 1]], [['raw_meat', 4], ['gold_ingot', 1]], [['gold_ingot', 1], ['apple', 6]], [['gold_ingot', 1], ['roast_meat', 4]], [['gold_ingot', 2], ['bed', 1]], [['gold_ingot', 1], ['berries', 10]]] },
  smith: { name: 'Smith', offers: [[['coal', 10], ['gold_ingot', 1]], [['raw_iron', 4], ['gold_ingot', 1]], [['gold_ingot', 2], ['iron_ingot', 5]], [['gold_ingot', 3], ['iron_pick', 1]], [['gold_ingot', 3], ['iron_axe', 1]], [['gold_ingot', 4], ['iron_blade', 1]], [['gold_ingot', 9], ['talbot', 1]], [['gold_ingot', 7], ['pell', 1]]] },
  trader: { name: 'Trader', offers: [[['copper_ingot', 8], ['gold_ingot', 1]], [['oak_log', 16], ['gold_ingot', 1]], [['gold_ingot', 1], ['torch', 16]], [['gold_ingot', 2], ['glass', 10]], [['gold_ingot', 2], ['lamp', 4]], [['gold_ingot', 1], ['oak_planks', 24]], [['gold_ingot', 3], ['skyglass', 2]]] },
};
const VILLAGER_NAMES = ['Ama', 'Bren', 'Cato', 'Dela', 'Esko', 'Fen', 'Gilda', 'Hollis', 'Iver', 'Juno', 'Kett', 'Lisle', 'Maren', 'Noor', 'Odo', 'Pia', 'Quill', 'Rook', 'Sela', 'Tamsin', 'Ulla', 'Vey', 'Wren', 'Yara'];

class VillagerBrain {
  constructor(s, v, home, seed) {
    this.s = s; this.v = v; this.home = home; this.r = mulberry32(seed); this.mode = 'idle'; this.t = 1 + this.r() * 3; this.target = null; this.fleeFrom = null;
  }
  onHurt() {}
  scare(x, z, secs) { this.mode = 'flee'; this.fleeFrom = [x, z]; this.t = secs; }
  think(dt) {
    const s = this.s, spots = this.v.spots || [];
    this.t -= dt;
    let wx = 0, wz = 0, speed = 0;
    if (this.mode === 'flee') {
      const dx = s.pos.x - this.fleeFrom[0], dz = s.pos.z - this.fleeFrom[1], d = Math.hypot(dx, dz) || 1;
      wx = dx / d; wz = dz / d; speed = 4.6;
      if (this.t <= 0) { this.mode = 'walk'; this.target = this.home; this.t = 20; }
    } else if (this.mode === 'walk' && this.target) {
      const dx = this.target[0] - s.pos.x, dz = this.target[1] - s.pos.z, d = Math.hypot(dx, dz);
      if (d < 1.2 || this.t <= 0) { this.mode = 'idle'; this.t = 3 + this.r() * 7; }
      else { wx = dx / d; wz = dz / d; speed = 1.35; }
    } else if (this.t <= 0) {
      this.mode = 'walk'; this.t = 25;
      this.target = this.r() < 0.35 ? this.home : spots[Math.floor(this.r() * spots.length)] || this.home;
    }
    // a wall in the way: hop if it is one block, otherwise give up on this target
    if (speed > 0 && s.onGround) {
      const w = Game.world, fx = Math.floor(s.pos.x + wx * 0.6), fz = Math.floor(s.pos.z + wz * 0.6), y = Math.floor(s.pos.y + 0.05);
      const blocked = T_SOLID[w.getId(fx, y, fz)], high = T_SOLID[w.getId(fx, y + 1, fz)];
      if (blocked && high && this.mode === 'walk') { this.mode = 'idle'; this.t = 2; speed = 0; }
      this._jump = blocked && !high;
    }
    if (speed > 0) { const want = Math.atan2(-wx, -wz); let dy = want - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw += dy * Math.min(1, dt * 6); }
    s.physics(dt, wx, wz, speed, !!this._jump);
    this._jump = false;
  }
}

const Villagers = {
  list: [], villages: new Map(), t: 0, trading: null,
  near(p) {
    const g = Game.world && Game.world.gen; if (!g || !g.villageSite) return [];
    const R = 640, out = [], gx = Math.floor(p.x / R), gz = Math.floor(p.z / R);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const v = g.villageSite(gx + dx, gz + dz);
      if (v && v.v2 && Math.hypot(v.x - p.x, v.z - p.z) < 150) out.push(v);
    }
    return out;
  },
  spawnFor(v) {
    const key = v.x + ',' + v.z;
    if (this.villages.has(key)) return;
    Game.world.gen.villagePlan(v); // fills v.spots
    const r = mulberry32(v.seed ^ 0x5151), kinds = Object.keys(VILLAGER_KINDS), group = [];
    const n = Math.min(10, Math.max(5, (v.spots || []).length - 8));
    for (let i = 0; i < n; i++) {
      const home = v.spots[8 + (i % Math.max(1, v.spots.length - 8))] || [v.x, v.z];
      const x = v.x + (r() - 0.5) * 8, z = v.z + (r() - 0.5) * 8;
      const y = Game.world.surfaceY(Math.floor(x), Math.floor(z)) + 1;
      const kind = kinds[i % kinds.length], name = VILLAGER_NAMES[Math.floor(r() * VILLAGER_NAMES.length)];
      const s = Soldiers.civilian(V3(x, y, z), { name: name + ' the ' + VILLAGER_KINDS[kind].name });
      s.villager = { kind, v };
      s.brain = new VillagerBrain(s, v, home, (v.seed + i * 977) >>> 0);
      group.push(s); this.list.push(s);
    }
    this.villages.set(key, { v, group });
  },
  despawn(key) {
    const e = this.villages.get(key); if (!e) return;
    for (const s of e.group) { Soldiers.remove(s); const i = this.list.indexOf(s); if (i >= 0) this.list.splice(i, 1); }
    this.villages.delete(key);
  },
  // the villager under the crosshair within reach, if any
  looked(p) {
    const eye = p.eyePos(), dir = p.lookDir();
    let best = null, bt = 4;
    for (const s of this.list) {
      const cx = s.pos.x - eye.x, cy = s.pos.y + 1.0 - eye.y, cz = s.pos.z - eye.z;
      const t = cx * dir.x + cy * dir.y + cz * dir.z; if (t < 0 || t > bt) continue;
      const px = cx - dir.x * t, py = cy - dir.y * t, pz = cz - dir.z * t;
      if (px * px + pz * pz < 0.2 && Math.abs(py) < 0.95) { best = s; bt = t; }
    }
    return best;
  },
  give(p, k, n) { const left = p.inventory.add(k, n, ITEMS[k] && ITEMS[k].durability); if (left) Entities.spawnDrop(k, left, p.pos.clone().add(V3(0, 1, 0))); },
  takeFrom(p, k, n) {
    if (p.inventory.count(k) < n) return false;
    for (let i = 0; i < p.inventory.slots.length && n > 0; i++) { const s = p.inventory.slots[i]; if (s && s.k === k) { const m = Math.min(n, s.n); p.inventory.take(i, m); n -= m; } }
    return true;
  },
  openTrade(s) {
    const p = Game.player, K = VILLAGER_KINDS[s.villager.kind];
    const panel = UI._openScreen('trade'); UI.container = []; UI.craftOut = null; UI.craftGrid = []; UI.bookList = null;
    this.trading = s;
    const col = el('div', 'col', panel);
    el('h2', null, col, s.name);
    const list = el('div', 'trade-list', col);
    const draw = () => {
      list.innerHTML = '';
      for (const [[gk, gn], [wk, wn]] of K.offers) {
        if (!ITEMS[gk] || !ITEMS[wk]) continue;
        const row = el('div', 'trade-row', list);
        const have = p.mode === 'creative' ? Infinity : p.inventory.count(gk);
        el('span', 'trade-give', row, gn + ' ' + ITEMS[gk].name);
        el('span', 'trade-arrow', row, 'for');
        el('span', 'trade-get', row, wn + ' ' + ITEMS[wk].name);
        el('span', 'trade-have', row, p.mode === 'creative' ? '' : 'you have ' + have);
        const b = el('button', 'trade-btn', row, 'Trade'); b.type = 'button';
        if (have < gn) b.disabled = true;
        const go = (e) => { e.preventDefault(); e.stopPropagation(); if (p.mode !== 'creative' && !this.takeFrom(p, gk, gn)) return; this.give(p, wk, wn); Audio.play('pickup', 0.7); draw(); };
        b.addEventListener('click', go); b.addEventListener('touchend', go, { passive: false });
      }
    };
    draw();
  },
  init() {
    // a click on a villager trades instead of placing or using the block behind them
    for (const m of ['placeBlock', 'useBlock']) { const o = Player.prototype[m]; Player.prototype[m] = function (...a) { if (Villagers.list.length && Villagers.looked(this)) return false; return o.apply(this, a); }; }
    BX.on('explode', (e) => this.scare(e.pos[0], e.pos[2], 45, 9));
    BX.on('fire', (e) => this.scare(e.pos[0], e.pos[2], 30, 6));
    BX.on('netexplode', (e) => this.scare(e.pos.x, e.pos.z, 45, 9));
    BX.on('netfire', (e) => this.scare(e.origin.x, e.origin.z, 30, 6));
  },
  scare(x, z, R, secs) { for (const s of this.list) if (Math.hypot(s.pos.x - x, s.pos.z - z) < R && s.brain) s.brain.scare(x, z, secs); },
  reset() { for (const key of [...this.villages.keys()]) this.despawn(key); this.list.length = 0; },
  update(dt) {
    const p = Game.player;
    if (!p || !Game.world) { if (this.list.length) this.reset(); return; }
    if (this._world !== Game.world) { this._world = Game.world; this.villages.clear(); this.list.length = 0; }
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 1.5;
      for (const v of this.near(p.pos)) if (Game.world.isLoaded(v.x, v.z)) this.spawnFor(v);
      for (const [key, e] of this.villages) if (Math.hypot(e.v.x - p.pos.x, e.v.z - p.pos.z) > 260) this.despawn(key);
      this.list = this.list.filter((s) => Soldiers.list.includes(s));
    }
    // right click (or the touch use button) on a villager opens the trade screen
    if (Game.state === 'playing' && !p.dead && !(window.VEH && VEH.seated)) {
      const down = p.mouse.right;
      if (down && !this._rd) { const s = this.looked(p); if (s) { this.openTrade(s); p.mouse.right = false; } }
      this._rd = down;
      const s = this.list.length && (this._hintT = (this._hintT || 0) - dt) <= 0 ? this.looked(p) : null;
      if (s && s !== this._hinted) { this._hintT = 0.5; this._hinted = s; BX.hud.message(s.name + ': right click or tap use to trade', { time: 2 }); }
      else if (!s && this._hintT <= 0) { this._hintT = 0.5; this._hinted = null; }
    }
  },
};
window.Villagers = Villagers;
BX.register({ name: 'villagers', init() { Villagers.init(); }, update(dt) { Villagers.update(dt); } });
