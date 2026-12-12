// The Far East's villages and the Peak: the lookout by day and by night, the old town's lanes at night, a battle
// up the Peak road. Q='test=1&preset=low&play=creative&area=fareast&seed=qa77'
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 240000 });
  await run(`A.UI.setHUD(false); if (BX.hud && BX.hud.root) BX.hud.root.style.display = 'none';`);
  const W = await run(`const a = G.world.gen.areaDefs().find((q) => q.id === 'fareast'); return [a.x, a.z, a.dirX, a.dirZ];`);
  const at = (u, v) => [W[0] + u * W[2] - v * W[3], W[1] + u * W[3] + v * W[2]];
  const go = async (u, v, y, yaw, pitch, time, wait) => { const [x, z] = at(u, v); await run(`const p = G.player; p.flying = true; p.pos.set(${x}, ${y}, ${z}); p.vel.set(0,0,0); p.yaw = ${yaw}; p.pitch = ${pitch}; G.time = ${time};`); await page.waitForTimeout(wait); };
  const st = (tag) => run(`return JSON.stringify({ tag: '${tag}', neon: window.Neon ? Neon.tris || 0 : -1, err: window.__lastError || null, calls: window.__stats().calls, tris: window.__stats().tris });`);
  await go(250, 478, 72 + 150 + 3, 0, -0.18, 11, 100000); console.log(await st('peak day')); await shot('pk_lookout_day');
  await run(`G.time = 22;`); await page.waitForTimeout(20000); console.log(await st('peak night')); await shot('pk_lookout_night');
  await go(-130, -60, 72 + 8 + 2, 1.2, 0.05, 21.5, 40000); console.log(await st('town night')); await shot('vil_town_night');
  const r = await run(`if (Battle.active) Battle.stop(true); const k = Areas.battleSites().findIndex((q) => q.name === 'The Peak'); const ok = await Areas.battleAt(k, 'conquest'); return JSON.stringify({ ok, pts: Battle.points.map((p) => [p.name, Math.round(p.pos.y)]), era: Battle.era });`);
  console.log('battle', r); await page.waitForTimeout(8000); console.log(await st('peak battle'));
  await run(`if (Battle.active) Battle.stop(true);`);
  await check();
};
