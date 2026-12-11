// Boots into an area (Q='test=1&preset=low&play=creative&area=atoll&seed=qa77'), reports stats, the fleet
// anchors and the spawn, then takes a ground shot and a shot from the air. AREA_SHOTS=0 skips the shots.
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 240000 });
  await run(`A.UI.setHUD(false); if (BX.hud && BX.hud.root) BX.hud.root.style.display = 'none'; G.time = 10.5;`);
  await page.waitForTimeout(15000);
  const info = await run(`const p = G.player.pos; return JSON.stringify({ at: Areas.current(), pos: [p.x|0, p.y|0, p.z|0], anchors: Areas.fleetAnchors('atoll').length, lane: !!Areas.seaLane('atoll'), err: window.__lastError || null, stats: window.__stats() });`);
  console.log('ground', info);
  if (process.env.AREA_SHOTS !== '0') {
    await shot((process.env.AREA_NAME || 'area') + '_ground');
    await run(`const p = G.player; p.flying = true; p.pos.y += 70; p.pitch = -0.45;`);
    await page.waitForTimeout(20000);
    console.log('air', await run(`return JSON.stringify({ stats: window.__stats(), err: window.__lastError || null });`));
    await shot((process.env.AREA_NAME || 'area') + '_air');
  }
  await check();
};
