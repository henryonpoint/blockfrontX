// Felling and night creatures: chopping the bottom log of a tree fells it into pick-up wood without hurting the
// player standing beside it (leaves next to a neighbouring trunk stay with that tree); the Night creatures setting caps how many come (None, Few, Some, Many).
export default async ({ page, url, run }) => {
  await page.goto(url('test=1&preset=low&play=survival&seed=qa77&area=heartlands'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  const out = await run(`
    const R = {}, p = G.player, w = G.world, { B, Creatures, Entities, U, Settings } = A;
    const x = Math.floor(p.pos.x) + 3, z = Math.floor(p.pos.z), y = w.surfaceY(x, z) + 1;
    for (let k = 0; k < 7; k++) w.setBlock(x, y + k, z, B.oak_log);
    const placed = [];
    for (let dy = 4; dy <= 8; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if ((dx || dz) && Math.abs(dx) + Math.abs(dz) < 4) { w.setBlock(x + dx, y + dy, z + dz, B.oak_leaves); placed.push([x + dx, y + dy, z + dz]); }
    w.setBlock(x, y + 7, z, B.oak_leaves);
    p.pos.set(x + 1.5, y, z + 0.5); p.vel.set(0, 0, 0); p.flying = false; p.health = 20;
    const d0 = Entities.drops.length;
    p.breakBlock({ x, y, z, id: B.oak_log, meta: 0 }, G, true);
    for (let i = 0; i < 90; i++) BX.simulate(1 / 30);
    let logs = 0; for (let k = 0; k < 10; k++) if (w.getId(x, y + k, z) === B.oak_log) logs++;
    const leaves = placed.filter(([a, b, c]) => w.getId(a, b, c) === B.oak_leaves).length; R.placedLeaves = placed.length;
    const drops = Entities.drops.slice(d0).map((d) => d.key + ' ' + d.n);
    R.fell = { logsLeft: logs, leavesLeft: leaves, drops, health: p.health };
    // night creatures
    G.time = 23; U.uNight.value = 1;
    for (const m of ['off', 'few', 'normal', 'many']) {
      for (const c of [...Creatures.list]) if (c.spec.hostile) { c.dispose(); Creatures.list.splice(Creatures.list.indexOf(c), 1); }
      Settings.monsters = m; let near = 0;
      for (let i = 0; i < 400; i++) Creatures.trySpawn(w, p, 1);
      for (const c of Creatures.list) if (c.spec.hostile && c.pos.distanceTo(p.pos) < 24) near++;
      R[m] = { hostiles: Creatures.list.filter((c) => c.spec.hostile).length, within24m: near };
    }
    Settings.monsters = 'normal';
    return R;`);
  console.log(JSON.stringify(out));
  const f = [];
  if (out.fell.logsLeft || out.fell.leavesLeft > out.placedLeaves * 0.4 || !out.fell.drops.some((d) => /oak_log 6/.test(d)) || out.fell.health < 20) f.push('felling');
  if (out.off.hostiles !== 0 || out.few.hostiles > 1 || out.normal.hostiles > 3 || out.many.hostiles > 5 || out.normal.within24m) f.push('creature caps');
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS felling and creature settings');
};
