// areas smoke: start in an area (Q sets area), check session, area tracking, then travel to the Moon and back.
// Env SHOTS=1 takes small screenshots. Usage: Q='test=1&preset=low&play=creative&area=ironcoast&seed=4242' node tools/play.mjs tools/bx/tests/areas_smoke.mjs --w 640 --h 360
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 180000 });
  const info = () => run(`const p = G.player.pos; return { state: G.state, session: G.session, cur: Areas.current(), at: Areas.at(p.x, p.z).id, pos: [p.x|0, p.y|0, p.z|0], moon: Areas.isMoon, grav: Areas.gravity, fog: U_fog(), err: window.__lastError || null };
    function U_fog(){ return +A.U.uFogDensity.value.toExponential(2); }`);
  await page.waitForTimeout(4000);
  console.log('start', JSON.stringify(await info()));
  if (process.env.SHOTS) { await page.waitForTimeout(8000); await shot('smoke_start'); }
  if (process.env.MOON) {
    const t0 = Date.now();
    const ok = await run(`return await Areas.travel('moon');`);
    console.log('moon travel', ok, Date.now() - t0, 'ms', JSON.stringify(await info()));
    if (process.env.SHOTS) { await page.waitForTimeout(8000); await shot('smoke_moon'); }
    const back = await run(`return await Areas.travel('dynasty');`);
    console.log('back', back, JSON.stringify(await info()));
  }
  await check();
};
