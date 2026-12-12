// Lumen Bay looks: the skyline from a rooftop by day, the financial core from the street, the crossing at night
// (long waits so the chunks mesh on the software renderer). Q='test=1&preset=low&play=creative&area=fareast&seed=qa77'
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 240000 });
  await run(`A.UI.setHUD(false); if (BX.hud && BX.hud.root) BX.hud.root.style.display = 'none';`);
  const W = await run(`const g = G.world.gen, a = g.areaDefs().find((q) => q.id === 'fareast'); return [a.x, a.z, a.dirX, a.dirZ];`);
  const at = (u, v) => [W[0] + u * W[2] - v * W[3], W[1] + u * W[3] + v * W[2]];
  const go = async (u, v, y, yaw, pitch, time, wait) => { const [x, z] = at(u, v); await run(`const p = G.player; p.flying = true; p.pos.set(${x}, ${y}, ${z}); p.vel.set(0,0,0); p.yaw = ${yaw}; p.pitch = ${pitch}; G.time = ${time};`); await page.waitForTimeout(wait); };
  const st = (tag) => run(`return JSON.stringify({ tag: '${tag}', neon: window.Neon ? Neon.tris || 0 : -1, err: window.__lastError || null, calls: window.__stats().calls, tris: window.__stats().tris });`);
  await go(330, -150, 150, Math.PI, -0.12, 10.5, 60000); console.log(await st('skyline day')); await shot('lb_skyline_day');
  await go(300, 40, 78, Math.PI * 0.85, 0.25, 15, 30000); console.log(await st('street day')); await shot('lb_street_day');
  await go(262, -6, 79, -1.57, 0.05, 22.5, 40000); console.log(await st('crossing night')); await shot('lb_crossing_night');
  await go(330, -150, 150, Math.PI, -0.12, 22.5, 20000); console.log(await st('skyline night')); await shot('lb_skyline_night');
  await check();
};
