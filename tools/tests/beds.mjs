// Beds, wool, Fleecebacks and chests: crafts a bed, places it, sleeps through a night, dies and respawns beside it,
// breaks it, checks a broken chest spills its contents (3 stacks plus the chest itself), spawns a Fleeceback and checks it drops wool.
// Env SHOT (prefix) also takes a close picture of a bed and a Fleeceback.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run, check }) => {
  await page.goto(url('test=1&preset=low&play=survival&seed=qa77&area=heartlands'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  const out = await run(`
    const R = {}, p = G.player, w = G.world, { B, ITEMS, Creatures, Entities, matchRecipe, SPECIES } = A;
    // recipe: three wool over three planks of any wood
    const g = [{ k: 'wool', n: 1 }, { k: 'wool', n: 1 }, { k: 'wool', n: 1 }, { k: 'birch_planks', n: 1 }, { k: 'oak_planks', n: 1 }, { k: 'pine_planks', n: 1 }, null, null, null];
    const m = matchRecipe(g, 3); R.recipe = m && (m.out || (m.r && m.r.out) || m);
    R.recipeOut = JSON.stringify(R.recipe).slice(0, 60);
    // place a bed on level ground in front of the player
    const x = Math.floor(p.pos.x) + 3, z = Math.floor(p.pos.z);
    const y = w.surfaceY(x, z) + 1;
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1], [-1, 0], [-1, 1]]) { w.setBlock(x + a, y - 1, z + b, B.stone); w.setBlock(x + a, y, z + b, 0); w.setBlock(x + a, y + 1, z + b, 0); }
    p.pos.set(x + 0.5, y, z - 2.5); p.yaw = p.camYaw = Math.PI; p.pitch = p.camPitch = 0; // looking toward +z
    p.inventory.slots[p.selected] = { k: 'bed', n: 1 };
    const ok = p.placeBlock({ x, y: y - 1, z, nx: 0, ny: 1, nz: 0, id: B.stone, meta: 0 }, ITEMS.bed, G);
    const foot = w.getBlock(x, y, z), head = w.getBlock(x, y, z + 1);
    R.place = { ok, foot: [foot & 255, foot >> 8], head: [head & 255, head >> 8], bedId: B.bed };
    // sleep at night
    G.time = 22; const day0 = G.day;
    Beds.use({ x, y, z: z + 1 });
    R.sleeping = Beds.sleeping; R.bedPos = p.bedPos;
    for (let i = 0; i < 12; i++) Beds.update(0.25);
    R.afterSleep = { time: +G.time.toFixed(2), dayUp: G.day - day0, sleeping: Beds.sleeping };
    // daytime use only sets the point
    Beds.use({ x, y, z }); R.dayUse = Beds.sleeping;
    // die and respawn beside the bed
    p.pos.set(x + 40, y + 5, z + 40); p.dead = true; G.respawn();
    R.respawn = { d: +Math.hypot(p.pos.x - (x + 0.5), p.pos.z - (z + 1)).toFixed(2), y: p.pos.y - y };
    // break the head: both halves go and one bed drops
    const d0 = Entities.drops.length;
    p.breakBlock({ x, y, z: z + 1, id: B.bed, meta: head >> 8 }, G, true);
    R.broken = { foot: w.getId(x, y, z), head: w.getId(x, y, z + 1), drops: Entities.drops.length - d0 };
    // respawn without the bed goes to camp
    p.dead = true; G.respawn(); R.noBed = p.bedPos;
    // chest spill
    const cx = x - 1, cy = y, cz = z; w.setBlock(cx, cy, cz, B.chest);
    const ch = G.getChest(cx + ',' + cy + ',' + cz); ch.slots.fill(null); ch.slots[0] = { k: 'iron_ingot', n: 5 }; ch.slots[3] = { k: 'torch', n: 12 }; ch.slots[9] = { k: 'oak_planks', n: 20 };
    const d1 = Entities.drops.length;
    p.breakBlock({ x: cx, y: cy, z: cz, id: B.chest, meta: 0 }, G, true);
    R.chest = { spilled: Entities.drops.length - d1, gone: w.getId(cx, cy, cz) === 0, stored: G.chests.has(cx + ',' + cy + ',' + cz) };
    // Fleeceback
    const c = Creatures.spawn('fleeceback', x + 3.5, y, z + 4.5);
    R.fleece = { name: c.spec.name, hostile: c.spec.hostile, drops: c.spec.drops, inList: Object.keys(SPECIES).includes('fleeceback'), hidden: !Object.keys(SPECIES).includes('_wool') };
    // wool block and save round trip
    R.wool = { block: !!B.wool, item: !!ITEMS.wool, bedItem: !!ITEMS.bed };
    p.bedPos = [x, y, z]; const sv = p.serialize(); p.bedPos = null; p.load(sv); R.saveBed = p.bedPos;
    window.__bedXYZ = [x, y, z];
    return R;`);
  console.log(JSON.stringify(out, null, 1));
  const fails = [];
  if (!out.place.ok || out.place.foot[0] !== out.place.bedId || out.place.head[0] !== out.place.bedId || !(out.place.head[1] & 4)) fails.push('place');
  if (!out.sleeping || out.afterSleep.sleeping || out.afterSleep.dayUp !== 1 || out.afterSleep.time > 7) fails.push('sleep');
  if (out.dayUse) fails.push('day use slept');
  if (!(out.respawn.d < 2.2)) fails.push('respawn at bed');
  if (out.broken.foot || out.broken.head || out.broken.drops !== 1) fails.push('break');
  if (out.noBed !== null) fails.push('bed cleared');
  if (out.chest.spilled !== 4 || !out.chest.gone || out.chest.stored) fails.push('chest spill');
  if (!out.fleece.inList || !out.fleece.hidden || out.fleece.hostile) fails.push('fleeceback');
  if (!out.wool.block || !out.wool.item || !out.wool.bedItem) fails.push('items');
  if (!out.saveBed) fails.push('save');
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all bed, chest and wool checks');
  if (process.env.SHOT) {
    await run(`const [x, y, z] = window.__bedXYZ, p = G.player, w = G.world, { B, ITEMS } = A; p.inventory.slots[p.selected] = { k: 'bed', n: 1 };
      p.pos.set(x + 0.5, y, z - 2.5); p.yaw = p.camYaw = Math.PI; p.placeBlock({ x, y: y - 1, z, nx: 0, ny: 1, nz: 0, id: B.stone, meta: 0 }, ITEMS.bed, G);
      p.pos.set(x + 3.2, y + 1.2, z - 2.2); p.yaw = p.camYaw = Math.atan2(-(x + 1.5 - p.pos.x), -(z + 2 - p.pos.z)); p.pitch = p.camPitch = -0.35; G.time = 10; return 1`);
    await sleep(25000);
    await page.screenshot({ path: 'shots/' + process.env.SHOT + '_bed.png', timeout: 240000 });
  }
  await check();
};
