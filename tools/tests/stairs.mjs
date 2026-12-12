// Stairs and trapdoors: recipes, placement facing (tall step away from the player, upside down when placed high),
// trapdoor open and close, and walking up a three step staircase with W held. SHOT (prefix) takes a picture.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run, check }) => {
  await page.goto(url('test=1&preset=low&play=creative&seed=qa77&area=heartlands'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  const out = await run(`
    const R = {}, p = G.player, w = G.world, { B, ITEMS, RECIPES } = A;
    R.recipes = RECIPES.filter((r) => /stairs|trapdoor/.test(r.out)).map((r) => r.out + 'x' + r.n);
    p.flying = false;
    const x = Math.floor(p.pos.x) + 4, z = Math.floor(p.pos.z);
    const y = w.surfaceY(x, z) + 1;
    for (let a = -3; a <= 3; a++) for (let b = -4; b <= 8; b++) { w.setBlock(x + a, y - 1, z + b, B.stone); for (let k = 0; k < 6; k++) w.setBlock(x + a, y + k, z + b, 0); }
    // place stairs looking toward +z (yaw = PI): tall step at +z
    p.pos.set(x + 0.5, y, z - 2.5); p.yaw = p.camYaw = Math.PI; p.pitch = p.camPitch = 0.3;
    p.placeBlock({ x, y: y - 1, z, nx: 0, ny: 1, nz: 0, id: B.stone, meta: 0, py: y - 0.01 }, ITEMS.oak_stairs, G);
    let v = w.getBlock(x, y, z); R.stair = [v & 255, v >> 8, B.oak_stairs];
    // upside down: placed against the underside of a block
    w.setBlock(x + 2, y + 2, z, B.stone);
    p.placeBlock({ x: x + 2, y: y + 2, z, nx: 0, ny: -1, nz: 0, id: B.stone, meta: 0, py: y + 2 }, ITEMS.cobble_stairs, G);
    v = w.getBlock(x + 2, y + 1, z); R.upside = [v & 255, v >> 8];
    // trapdoor: hinge toward the player, toggles
    p.placeBlock({ x: x - 2, y: y - 1, z, nx: 0, ny: 1, nz: 0, id: B.stone, meta: 0, py: y - 0.01 }, ITEMS.trapdoor, G);
    v = w.getBlock(x - 2, y, z); R.trap = [v & 255, v >> 8];
    p.useBlock({ x: x - 2, y, z, id: v & 255, meta: v >> 8 }, G); v = w.getBlock(x - 2, y, z); R.trapOpen = v >> 8;
    p.useBlock({ x: x - 2, y, z, id: v & 255, meta: v >> 8 }, G); v = w.getBlock(x - 2, y, z); R.trapShut = v >> 8;
    // a staircase going up toward +z: steps at y, y+1, y+2 with solid blocks under the upper ones
    for (let k = 0; k < 3; k++) { for (let q = 0; q < k; q++) w.setBlock(x + 1, y + q, z + 2 + k, B.stone); w.setBlock(x + 1, y + k, z + 2 + k, B.oak_stairs | (0 << 8)); }
    w.setBlock(x + 1, y + 2, z + 5, B.stone); w.setBlock(x + 1, y + 1, z + 5, B.stone); w.setBlock(x + 1, y, z + 5, B.stone);
    p.pos.set(x + 1.5, y, z + 0.6); p.vel.set(0, 0, 0); p.yaw = p.camYaw = Math.PI; p.pitch = p.camPitch = 0;
    window.__st = [x, y, z];
    return R;`);
  // walk with W for a few seconds of game time
  await run(`G.player.keys.add('KeyW'); return 1`);
  const t0 = Date.now(); let walk;
  for (;;) { await sleep(1500); walk = await run(`const [x, y, z] = window.__st, p = G.player; return { dy: +(p.pos.y - y).toFixed(2), dz: +(p.pos.z - z).toFixed(2) }`); if (walk.dz > 5.2 || Date.now() - t0 > 90000) break; }
  await run(`G.player.keys.delete('KeyW'); return 1`);
  out.walk = walk;
  console.log(JSON.stringify(out));
  const f = [];
  if (out.recipes.length !== 8) f.push('recipes');
  if (out.stair[0] !== out.stair[2] || out.stair[1] !== 0) f.push('stair facing');
  if (!(out.upside[1] & 4)) f.push('upside down');
  if ((out.trap[1] & 3) !== 2 || !(out.trapOpen & 4) || (out.trapShut & 4)) f.push('trapdoor');
  if (!(out.walk.dy >= 2.9)) f.push('walk up stairs');
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS stairs and trapdoors');
  if (process.env.SHOT) {
    await run(`const [x, y, z] = window.__st, p = G.player; p.flying = true; p.pos.set(x + 4.5, y + 2.5, z - 1.5); p.vel.set(0, 0, 0); p.yaw = p.camYaw = Math.atan2(-(x + 0.5 - p.pos.x), -(z + 2.5 - p.pos.z)); p.pitch = p.camPitch = -0.45; G.time = 11; return 1`);
    await sleep(25000);
    await page.screenshot({ path: 'shots/' + process.env.SHOT + '_stairs.png', timeout: 240000 });
  }
  await check();
};
