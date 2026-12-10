import { startCreative } from './_start.mjs';
// Combat: weapons as items, firing through Ballistics, explosions carve, view model renders.
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=survival&seed=4242');
  await check();
  const r = await run(`
    const p = G.player, W = A.Weapons; A.Creatures.enabled = false;
    const keys = (process => 0)();
    const ok = ['kestrel','varne','longbow','pinefrag','skybolt','lumen'].map((k, i) => W.give(k, i));
    p.selected = 0; BX.simulate(0.5);
    // fire a burst at a wall
    p.pitch = -0.1; p.mouse.left = true; BX.simulate(0.6); p.mouse.left = false; BX.simulate(0.3);
    const a = W.ammo.kestrel;
    const shots = A.Ballistics.nextId;
    // explosion carve
    const x = Math.floor(p.pos.x) + 8, z = Math.floor(p.pos.z), y = G.world.surfaceY(x, z);
    const s0 = BX.edit.seq;
    BX.explode(new A.THREE.Vector3(x + 0.5, y + 0.5, z + 0.5), 1.5, BX.player);
    const carved = BX.edit.seq - s0;
    return { ok, mag: a.mag, reserve: a.reserve, shots, carved, held: W.held() && W.held().key, items: Object.keys(A.ITEMS).filter(k => A.ITEMS[k].type === 'weapon').length };
  `);
  console.log(JSON.stringify(r));
  await page.waitForTimeout(4000);
  await shot('w_kestrel');
  for (const [i, n] of [[1, 'varne'], [2, 'bow'], [5, 'lumen']]) { await run(`G.player.selected = ${i}; return 1`); await page.waitForTimeout(3500); await shot('w_' + n); }
  await run(`G.player.selected = 0; G.player.mouse.right = true; return 1`); await page.waitForTimeout(3500); await shot('w_kestrel_ads');
  await check();
};
