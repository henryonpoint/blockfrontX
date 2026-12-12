// Villages: finds the nearest new village, goes there, checks villagers appear, trades with one, scares them with a
// blast (they run), checks the smithy chest holds better loot and that houses have beds and stair roofs.
// SHOT (prefix) takes a picture from above the square.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run, check }) => {
  await page.goto(url('test=1&preset=low&play=survival&seed=qa77&area=heartlands'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  const site = await run(`
    const g = G.world.gen, p = G.player, R = 640; let best = null;
    for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) { const v = g.villageSite(Math.floor(p.pos.x / R) + dx, Math.floor(p.pos.z / R) + dz); if (v && v.v2) { const d = Math.hypot(v.x - p.pos.x, v.z - p.pos.z); if (!best || d < best.d) best = { x: v.x, z: v.z, y: v.y, style: v.style, d: Math.round(d) }; } }
    if (best) { p.flying = true; p.pos.set(best.x + 0.5, best.y + 30, best.z - 30.5); p.vel.set(0, 0, 0); }
    return best;`);
  console.log('village', JSON.stringify(site));
  if (!site) { console.log('FAIL no village found'); return; }
  const t0 = Date.now();
  for (;;) { await sleep(3000); const ok = await run(`return G.world.isLoaded(${site.x}, ${site.z}) && Villagers.list.length > 0`); if (ok || Date.now() - t0 > 150000) break; }
  const out = await run(`
    const R = {}, p = G.player, w = G.world, { B, ITEMS, BLOCKS, UI } = A, v = w.gen.villageSite(Math.floor(${site.x} / 640), Math.floor(${site.z} / 640));
    R.villagers = Villagers.list.length; R.names = Villagers.list.slice(0, 3).map((s) => s.name);
    R.harmless = Villagers.list.every((s) => s.civilian) && Villagers.list[0].damage(50, null, {}) === false;
    // what was built: count blocks in the plan
    const ops = w.gen.villagePlan(v), cnt = {};
    for (let i = 3; i < ops.length; i += 4) { const k = BLOCKS[ops[i] & 255].key; cnt[k] = (cnt[k] || 0) + 1; }
    R.blocks = { bed: cnt.bed || 0, chest: cnt.chest || 0, door: cnt.door || 0, stairs: Object.keys(cnt).filter((k) => /stairs/.test(k)).reduce((a, k) => a + cnt[k], 0), wool: (cnt.wool || 0) + (cnt.wool_red || 0), iron_block: cnt.iron_block || 0 };
    // the smithy chest
    let rich = null;
    for (let i = 0; i < ops.length; i += 4) if ((ops[i + 3] & 255) === B.chest && w.getId(ops[i], ops[i + 1] - 1, ops[i + 2]) === B.iron_block) rich = ops[i] + ',' + ops[i + 1] + ',' + ops[i + 2];
    R.richChest = rich ? G.getChest(rich).slots.filter(Boolean).map((s) => s.k + ' ' + s.n) : null;
    // trade: give gold, buy from the first villager's second sell offer
    const s = Villagers.list[0]; p.mode = 'survival'; p.inventory.add('gold_ingot', 20);
    const gold0 = p.inventory.count('gold_ingot');
    Villagers.openTrade(s); R.screen = G.state + '/' + UI.screen;
    const btns = [...document.querySelectorAll('.trade-btn')]; R.offers = btns.length; R.enabled = btns.filter((b) => !b.disabled).length;
    const b = btns.find((b) => !b.disabled); if (b) b.click();
    R.goldSpent = gold0 - p.inventory.count('gold_ingot');
    G.closeScreen(); R.after = G.state;
    // a blast scares everyone nearby
    const c = Villagers.list[0].pos.clone(); BX.emit('explode', { pos: [c.x, c.y, c.z], power: 2 });
    R.fleeing = Villagers.list.filter((q) => q.brain.mode === 'flee').length;
    // and the trade hint: look straight at a villager
    const q = Villagers.list[1]; p.flying = true; p.pos.set(q.pos.x, q.pos.y, q.pos.z + 2.2); p.yaw = p.camYaw = 0; p.pitch = p.camPitch = -0.15;
    R.looked = Villagers.looked(p) === q;
    return R;`);
  console.log(JSON.stringify(out));
  const f = [];
  if (out.villagers < 5) f.push('villagers');
  if (!out.harmless) f.push('harmless');
  if (out.blocks.bed < 2 || out.blocks.stairs < 10 || out.blocks.chest < 4 || out.blocks.iron_block < 2) f.push('buildings');
  if (!out.richChest || !out.richChest.length) f.push('smithy chest');
  if (out.screen !== 'screen/trade' || out.offers < 5 || out.goldSpent < 1 || out.after !== 'playing') f.push('trade');
  if (out.fleeing < 1) f.push('flee');
  if (!out.looked) f.push('look at villager');
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS village checks');
  if (process.env.SHOT) {
    await run(`const p = G.player; p.flying = true; p.pos.set(${site.x} + 26, ${site.y} + 22, ${site.z} + 26); p.vel.set(0, 0, 0); p.yaw = p.camYaw = Math.atan2(26, 26); p.pitch = p.camPitch = -0.55; G.time = 10; return 1`);
    await sleep(30000);
    await page.screenshot({ path: 'shots/' + process.env.SHOT + '_village.png', timeout: 240000 });
  }
  await check();
};
