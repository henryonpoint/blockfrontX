// ================================================================ BX: the plank boat (craftable rowing boat)
// Five planks of any wood in a U on the Joiner's Bench make a Plank Boat item. Use it on water to put the boat in;
// get in and out like any vehicle. Hit an empty boat a few times to pick it up again. Online, a guest asks the host
// to launch or lift the boat (messages 50 and 51), so everyone sees the same boat.
VModels.rowboat = () => {
  const vb = new VB(), wood = { layer: LAYER.oak_planks, color: [0.72, 0.52, 0.32], kind: VK.plain, rough: 0.8 };
  const L = 3.6, B = 0.68, D = 0.62;
  // a clinker hull: rings from stern to bow, pointed at the bow, a narrow transom at the stern
  const st = [];
  for (let i = 0; i <= 10; i++) {
    const k = i / 10, z = lerp(L / 2, -L / 2, k); // stern at +z, bow at -z
    const w = B * (k < 0.75 ? Math.min(1, 0.72 + k * 1.4) : Math.cos((k - 0.75) / 0.25 * Math.PI / 2)) + 0.02;
    const rise = Math.pow(Math.max(0, k - 0.6) / 0.4, 2) * 0.28 + Math.pow(Math.max(0, 0.15 - k) / 0.15, 2) * 0.08;
    st.push([[-w, D + rise, z], [-w * 0.96, D * 0.6 + rise * 0.6, z], [-w * 0.62, 0.1 + rise * 0.5, z], [0, rise * 0.4, z], [w * 0.62, 0.1 + rise * 0.5, z], [w * 0.96, D * 0.6 + rise * 0.6, z], [w, D + rise, z]]);
  }
  vb._wrap((mb) => loftRings(mb, st, Object.assign({}, wood), [false, false]), { kind: VK.plain });
  // gunwales, thwarts, a floor and the oars resting in their locks
  for (const s of [-1, 1]) vb.tube(st.map((r) => [r[s > 0 ? 6 : 0][0] * 1.02, r[0][1] + 0.03, r[0][2]]), 0.035, 5, Object.assign({}, wood, { color: [0.55, 0.38, 0.22] }));
  vb.box([0, 0.2, 0], [B * 0.55, 0.03, L * 0.36], Object.assign({}, wood, { color: [0.62, 0.45, 0.28] }));
  for (const z of [0.25, -0.7]) vb.box([0, D * 0.78, z], [B * 0.92, 0.035, 0.13], wood);
  vb.box([0, D * 0.72, L / 2 - 0.35], [B * 0.62, 0.035, 0.22], wood);
  for (const s of [-1, 1]) {
    vb.tube([[s * (B + 0.05), D + 0.05, 0.25], [s * (B + 1.0), 0.1, 0.55]], 0.028, 6, Object.assign({}, wood, { color: [0.78, 0.6, 0.38] }));
    vb.box([s * (B + 1.02), 0.1, 0.57], [0.03, 0.09, 0.26], Object.assign({}, wood, { color: [0.78, 0.6, 0.38] }));
    vb.box([s * (B + 0.02), D + 0.08, 0.25], [0.03, 0.06, 0.03], { layer: LAYER.iron, color: [0.4, 0.4, 0.42], metal: 0.9, rough: 0.4, kind: VK.plain });
  }
  return { vb, hull: { len: L, beam: B * 2, draft: 0.13, deckY: 0.25, box: false } };
};
VEH.define('rowboat', { name: 'Plank boat', blurb: 'a little wooden boat you can build', cat: 'ancient', model: VModels.rowboat, phys: 'boat', mass: 300, health: 90, power: 2600, vmax: 6.5, turn: 0.6, bank: 0.06, keel: 1.8, hullDrag: 0.12, sound: 'hooves', paint: [[0.72, 0.52, 0.32], [0.72, 0.52, 0.32], [0.72, 0.52, 0.32]], wear: 0.3, dirt: 0.2, ram: 0, ramSpeed: 9, com: [0, 0.25, 0],
  seats: [{ role: 'rower', eye: [0, 1.35, 0.35], figure: [0, 0.32, 0.35], camDist: 6 }, { role: 'passenger', eye: [0, 1.3, -0.75], figure: [0, 0.3, -0.75] }],
  cam: { dist: 6, height: 2.2 } });

defItem('rowboat', 'Plank Boat', { stack: 1, type: 'boat', dropScale: 0.5 });
shaped(['P P', 'PPP'], { P: 'planks' }, 'rowboat');

const Rowboat = {
  name: 'rowboat', hitN: new Map(),
  itemModel(mb, key) {
    if (key !== 'rowboat') return false;
    const w = { layer: LAYER.oak_planks, color: [0.72, 0.52, 0.32] };
    mb.box([0, -0.25, 0], [0.32, 0.05, 0.72], w);
    for (const s of [-1, 1]) mb.box([s * 0.32, -0.1, 0], [0.05, 0.16, 0.72], w);
    mb.box([0, -0.1, 0.7], [0.32, 0.16, 0.05], w); mb.box([0, -0.1, -0.74], [0.18, 0.16, 0.05], w);
    mb.box([0, 0.0, 0.1], [0.3, 0.03, 0.08], w);
    return true;
  },
  online() { return window.NetSync && NetSync.active && NetSync.inMatch; },
  launch(x, y, z, yaw) {
    if (this.online() && !NetSync.isHost) { NET.send(50, new NetW(32).f32(x).f32(y).f32(z).f32(yaw), { to: 'host', reliable: true }); return; }
    VEH.spawn('rowboat', V3(x, y, z), yaw);
  },
  lift(v) {
    if (this.online() && !NetSync.isHost) { if (v.nid) NET.send(51, new NetW(8).uv(v.nid), { to: 'host', reliable: true }); return; }
    VEH.remove(v);
  },
  init() {
    NET.on('msg:50', (from, r) => { if (!NetSync.isHost) return; const x = r.f32(), y = r.f32(), z = r.f32(), yaw = r.f32(); VEH.spawn('rowboat', V3(x, y, z), yaw); });
    NET.on('msg:51', (from, r) => { if (!NetSync.isHost) return; const v = NetSync.vmap.get(r.uv()); if (v && v.type === 'rowboat' && !v.seats.some((s) => s.occupant)) VEH.remove(v); });
  },
  update(dt) {
    const p = Game.player;
    if (!p || Game.state !== 'playing' || p.dead || (window.VEH && VEH.seated)) { this._r = this._l = false; return; }
    const held = p.inventory.slots[p.selected];
    // use the boat item on water
    const r = p.mouse.right;
    if (r && !this._r && held && held.k === 'rowboat') {
      const hit = Game.world.raycast(p.eyePos(), p.lookDir(), 7, true);
      if (hit && hit.id === B.water && Game.world.getId(hit.x, hit.y + 1, hit.z) === 0) {
        this.launch(hit.x + 0.5, hit.y + 0.9, hit.z + 0.5, p.yaw);
        if (p.mode === 'survival') p.inventory.take(p.selected, 1);
        Audio.play('splash', 0.5);
      } else if (hit) BX.hud.message('Put the boat on open water', { time: 1.5 });
      p.mouse.right = false;
    }
    this._r = r;
    // hit an empty boat three times to pick it up
    const l = p.mouse.left;
    if (l && !this._l) {
      const eye = p.eyePos(), d = p.lookDir();
      for (const v of VEH.list) {
        if (v.type !== 'rowboat' || v.seats.some((s) => s.occupant)) continue;
        const cx = v.pos.x - eye.x, cy = v.pos.y + 0.4 - eye.y, cz = v.pos.z - eye.z, t = cx * d.x + cy * d.y + cz * d.z;
        if (t < 0 || t > 4.5) continue;
        if ((cx - d.x * t) ** 2 + (cy - d.y * t) ** 2 + (cz - d.z * t) ** 2 > 1.3) continue;
        const n = (this.hitN.get(v) || 0) + 1; this.hitN.set(v, n); Audio.play('door', 0.5);
        if (n >= 3) { this.hitN.delete(v); this.lift(v); const left = p.inventory.add('rowboat', 1); if (left) Entities.spawnDrop('rowboat', 1, v.pos.clone().add(V3(0, 1, 0))); }
        break;
      }
    }
    this._l = l;
  },
};
BX.register(Rowboat);
