// Every world kept: two new games both appear in the worlds list and either can be resumed; the old single save is
// moved in. Fences and gates: rails join neighbours, nothing jumps a fence, a shut gate blocks and an open one lets
// you through, and a grazing animal stays in its pen.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run }) => {
  // an old style single save, to be moved into the list
  await page.goto(url('test=1&preset=low'));
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('ashlar.save.v1', JSON.stringify({ v: 1, session: { area: 'harbor', match: 'sandbox', world: 'earth' }, seed: 777, time: 9, day: 4, weather: 'clear', stats: {}, player: { mode: 'survival', pos: [0, 90, 0] }, edits: [], chests: [], furnaces: [] })); });
  await page.goto(url('test=1&preset=low&play=creative&seed=qa77&area=fareast'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 600000 });
  await sleep(1500);
  const out = await run(`
    const R = {}; R.firstId = G.worldId; G.save(); await new Promise((r) => setTimeout(r, 600));
    R.afterFirst = Worlds.list().map((w) => [w.name, w.area, w.day]);
    window.__A = G.worldId;
    return R;`);
  Object.assign(out, await run(`
    const R = {};
    await G.startNew('5150', 'survival', { area: 'fareast', match: 'sandbox' });
    R.secondId = G.worldId; R.seedB = G.world.seed; G.save(); await new Promise((r) => setTimeout(r, 600));
    R.count = Worlds.list().length; R.names = Worlds.list().map((w) => w.name + ' | ' + w.mode);
    await G.continueGame(__A); R.resumedId = G.worldId; R.resumedSeed = G.world.seed; R.state = G.state;
    const { UI } = A; Worlds.show(G); R.rows = document.querySelectorAll('.world-row').length; UI.clearLayer(); G.state = 'playing';
    return R;`));
  // fences
  Object.assign(out, await run(`
    const R = {}, p = G.player, w = G.world, { B, Creatures } = A;
    const x = Math.floor(p.pos.x) + 2, z = Math.floor(p.pos.z) - 3, y = w.surfaceY(x, z) + 10;
    for (let a = -1; a <= 7; a++) for (let b = -1; b <= 7; b++) { w.setBlock(x + a, y - 1, z + b, B.grass); for (let k = 0; k < 4; k++) w.setBlock(x + a, y + k, z + b, 0); }
    for (let a = 0; a <= 6; a++) for (const b of [0, 6]) w.setBlock(x + a, y, z + b, B.fence);
    for (let b = 1; b <= 5; b++) for (const a of [0, 6]) w.setBlock(x + a, y, z + b, B.fence);
    w.setBlock(x + 3, y, z + 6, B.fence_gate); // spans x, shut
    const hits = (px, py, pz) => !!__aabbHits(w, px, py, pz, 0.29, 1.8);
    R.postBlocks = hits(x + 0.5, y, z + 0.5);
    R.railBlocks = hits(x + 1.5, y, z + 0.5);               // between two posts
    R.jumpBlocked = hits(x + 1.5, y + 1.25, z + 0.5);       // at the top of a jump
    R.aboveClear = !hits(x + 1.5, y + 1.55, z + 0.5);       // over the top, nothing
    R.gateShut = hits(x + 3.5, y, z + 6.5);
    p.useBlock({ x: x + 3, y, z: z + 6, id: B.fence_gate, meta: w.getBlock(x + 3, y, z + 6) >> 8 }, G);
    R.gateOpen = !hits(x + 3.5, y, z + 6.5);
    p.useBlock({ x: x + 3, y, z: z + 6, id: B.fence_gate, meta: w.getBlock(x + 3, y, z + 6) >> 8 }, G);
    R.gateShutAgain = hits(x + 3.5, y, z + 6.5);
    // an animal in the pen, wandering for twenty seconds
    for (const c of [...Creatures.list]) { c.dispose(); Creatures.list.splice(Creatures.list.indexOf(c), 1); }
    const c = Creatures.spawn('mossback', x + 3.5, y, z + 3.5, 1); let out = 0;
    for (let i = 0; i < 600; i++) { Creatures.update(1 / 30, G.clock, G); if (i % 3 === 0 && c.state !== 'flee') { c.state = 'wander'; c.target = c.target || null; } if (c.pos.x < x + 0.3 || c.pos.x > x + 6.7 || c.pos.z < z + 0.3 || c.pos.z > z + 6.7) out++; }
    R.animalOut = out; R.animalAt = [+(c.pos.x - x).toFixed(1), +(c.pos.z - z).toFixed(1)];
    p.flying = true; p.pos.set(x - 3, y + 3, z + 9.5); p.yaw = p.camYaw = Math.PI + 0.9; p.pitch = p.camPitch = -0.35; G.time = 12;
    return R;`));
  await sleep(40000);
  await page.screenshot({ path: 'shots/fences.png' });
  console.log(JSON.stringify(out));
  const f = [];
  if (!out.afterFirst || !out.afterFirst.some((w) => w[1] === 'harbor' && w[2] === 4)) f.push('old save moved in');
  if (out.count < 3 || out.secondId === out.firstId) f.push('two worlds kept');
  if (out.resumedId !== out.firstId || out.resumedSeed === out.seedB || out.state !== 'playing') f.push('resume first');
  if (out.rows < 3) f.push('worlds screen');
  for (const k of ['postBlocks', 'railBlocks', 'jumpBlocked', 'aboveClear', 'gateShut', 'gateOpen', 'gateShutAgain']) if (!out[k]) f.push(k);
  if (out.animalOut > 0) f.push('animal left the pen');
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS worlds list and fences');
};
