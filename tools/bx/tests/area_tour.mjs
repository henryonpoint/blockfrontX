// tour: screenshots in several areas through Areas.travel. Q='test=1&preset=low&play=creative&area=dynasty&seed=4242'
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 240000 });
  await run(`A.UI.setHUD(false); BX.hud.root.style.display = 'none';`);
  const look = async (name, setup) => { await run(setup || ''); await page.waitForTimeout(12000); await shot(name); console.log(name, JSON.stringify(await run(`const p = G.player.pos; return { at: Areas.current(), pos: [p.x|0, p.y|0, p.z|0], w: G.weather.kind, err: window.__lastError || null };`))); };
  await look('tour_dynasty', `G.time = 17.2;`);
  await run(`await Areas.travel('frostspire');`);
  await look('tour_frost', `G.time = 11; A.UI.setHUD(false);`);
  await run(`await Areas.travel('harbor');`);
  await look('tour_harbor_night', `G.time = 22.5; G.setWeather('rain', true); A.UI.setHUD(false);`);
  await check();
};
