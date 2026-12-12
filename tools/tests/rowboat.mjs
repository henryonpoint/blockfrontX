// Plank boat: the recipe (five planks of any wood in a U), launching it on water from the item, getting in and
// rowing forward, and picking it back up with three hits. SHOT (prefix) takes a picture of the boat.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run, check }) => {
  await page.goto(url('test=1&preset=low&play=survival&seed=qa77&area=heartlands'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  const out = await run(`
    const R = {}, p = G.player, w = G.world, { B, matchRecipe } = A;
    const g = [null, null, null, { k: 'oak_planks', n: 1 }, null, { k: 'pine_planks', n: 1 }, { k: 'birch_planks', n: 1 }, { k: 'oak_planks', n: 1 }, { k: 'oak_planks', n: 1 }];
    const m = matchRecipe(g, 3); R.recipe = m && (m.out || m);
    // a pond in front of the player
    const x = Math.floor(p.pos.x) + 4, z = Math.floor(p.pos.z), y = w.surfaceY(x, z);
    for (let a = -6; a <= 6; a++) for (let b = -6; b <= 40; b++) { w.setBlock(x + a, y - 3, z + b, B.stone); w.setBlock(x + a, y - 2, z + b, B.water); w.setBlock(x + a, y - 1, z + b, B.water); w.setBlock(x + a, y, z + b, B.water); for (let k = 1; k < 5; k++) w.setBlock(x + a, y + k, z + b, 0); }
    p.pos.set(x + 0.5, y + 1, z - 5.5); p.vel.set(0, 0, 0); p.flying = true; p.yaw = p.camYaw = Math.PI; p.pitch = p.camPitch = -0.45;
    p.inventory.slots[p.selected] = { k: 'rowboat', n: 1 };
    window.__pond = [x, y, z];
    return R;`);
  // press use with the boat in hand
  await run(`G.player.mouse.right = true; return 1`); await sleep(1500); await run(`G.player.mouse.right = false; return 1`); await sleep(500);
  Object.assign(out, await run(`const v = VEH.list.find((q) => q.type === 'rowboat'); return { launched: !!v, itemLeft: G.player.inventory.count('rowboat'), at: v && [+v.pos.x.toFixed(1), +v.pos.y.toFixed(1), +v.pos.z.toFixed(1)] };`));
  if (out.launched) {
    await run(`const v = VEH.list.find((q) => q.type === 'rowboat'); for (let i = 0; i < 60; i++) BX.simulate(1 / 30); VEH.enter(v, 0); for (let i = 0; i < 30; i++) BX.simulate(1 / 30); window.__z0 = v.pos.z; window.__x0 = v.pos.x; return 1`);
    // full oars ahead for five seconds (the input layer is bypassed: headless key events do not reach it reliably)
    await run(`const v = VEH.list.find((q) => q.type === 'rowboat'), o = v.phys.controls; v.phys.controls = (vv, c) => o.call(v.phys, vv, Object.assign({}, c, { fw: 1 })); for (let i = 0; i < 150; i++) BX.simulate(1 / 30); v.phys.controls = o; return 1`);
    Object.assign(out, await run(`const v = VEH.list.find((q) => q.type === 'rowboat'); return { thr: +v.throttleState.toFixed(2), sub: +v.submerged.toFixed(2), hp: Math.round(v.health), yaw: v.yaw, seatOcc: v.seats[0].occupant ? 1 : 0, seated: !!VEH.seated, moved: +Math.hypot(v.pos.z - window.__z0, v.pos.x - window.__x0).toFixed(2), floatY: +(v.pos.y - window.__pond[1]).toFixed(2) };`));
    if (process.env.SHOT) { await run(`VEH.exit(true); const v = VEH.list.find((q) => q.type === 'rowboat'), p = G.player; p.flying = true; p.pos.set(v.pos.x + 3.5, v.pos.y + 2.2, v.pos.z + 3.5); p.vel.set(0, 0, 0); p.yaw = p.camYaw = Math.atan2(3.5, 3.5); p.pitch = p.camPitch = -0.45; G.time = 11; return 1`); await sleep(20000); await page.screenshot({ path: 'shots/' + process.env.SHOT + '_boat.png', timeout: 240000 }); }
    // pick it up: three hits while looking at it
    await run(`if (VEH.seated) VEH.exit(true); const v = VEH.list.find((q) => q.type === 'rowboat'), p = G.player; p.flying = true; p.pos.set(v.pos.x, v.pos.y + 1.0, v.pos.z + 2.6); p.vel.set(0, 0, 0); p.yaw = p.camYaw = 0; p.pitch = p.camPitch = -Math.atan2(p.eyePos().y - (v.pos.y + 0.4), 2.6); p.selected = 1; return 1`);
    for (let i = 0; i < 3; i++) { await run(`G.player.mouse.left = true; return 1`); await sleep(700); await run(`G.player.mouse.left = false; return 1`); await sleep(700); }
    Object.assign(out, await run(`return { gone: !VEH.list.some((q) => q.type === 'rowboat'), back: G.player.inventory.count('rowboat') };`));
  }
  console.log(JSON.stringify(out));
  const f = [];
  if (out.recipe !== 'rowboat') f.push('recipe');
  if (!out.launched || out.itemLeft !== 0) f.push('launch');
  if (!out.seated || !(out.moved > 3) || !(out.floatY > -0.5 && out.floatY < 2)) f.push('row');
  if (!out.gone || out.back !== 1) f.push('pick up');
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS plank boat');
  await check();
};
