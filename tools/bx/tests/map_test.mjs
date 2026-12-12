// minimap and world map: Q='test=1&preset=low&play=creative&area=harbor&seed=4242' node tools/play.mjs tools/bx/tests/map_test.mjs --w 960 --h 540
// Checks the Comma toggle, chunk image cache, the cost of a minimap update, the K world map with worker tiles, and travel buttons.
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 180000 });
  await page.waitForTimeout(6000);
  const st = () => run(`const M = window.Minimap, UI = A.UI; return { on: MapPrefs.on, rotate: MapPrefs.rotate, shown: M.el.style.display, cache: M.cache.size, label: M.label.textContent, err: window.__lastError || null };`);
  console.log('start', JSON.stringify(await st()));
  // cost: time bake and draw directly
  console.log('cost', JSON.stringify(await run(`const M = Minimap; let t0 = performance.now(); for (let i = 0; i < 20; i++) M._bake(3); const bake = (performance.now() - t0) / 20;
    t0 = performance.now(); for (let i = 0; i < 20; i++) M._draw(); const draw = (performance.now() - t0) / 20;
    t0 = performance.now(); for (let i = 0; i < 200; i++) M.update(0.001); const idle = (performance.now() - t0) / 200;
    return { bakeMs: +bake.toFixed(3), drawMs: +draw.toFixed(3), idleUpdateMs: +idle.toFixed(4), cache: M.cache.size };`)));
  if (process.env.BATTLE) {
    await run(`await Areas.battleAt(0, 'conquest');`); await page.waitForTimeout(5000);
    console.log('battle', JSON.stringify(await run(`const Bt = window.Battle || A.Battle; if (Bt && Bt.state === 'deploy' && Bt.deploy) { try { Bt.deploy('assault', 0); } catch (e) {} } return { pts: Bt && Bt.points.length, active: Bt && Bt.active, state: Bt && Bt.state, soldiers: window.Soldiers ? Soldiers.list.length : -1, gstate: G.state };`)));
    await page.waitForTimeout(4000); await run(`Minimap.t = 0; Minimap.update(0.01);`); await shot('map_battle');
  }
  await page.keyboard.press('Comma'); await page.waitForTimeout(400);
  console.log('after comma', JSON.stringify(await st()));
  await page.keyboard.press('Comma'); await page.waitForTimeout(600);
  await shot('map_mini');
  await page.keyboard.press('KeyK'); await page.waitForTimeout(500);
  console.log('worldmap', JSON.stringify(await run(`const UI = A.UI; return { screen: UI.screen, state: G.state, labels: WorldMap.labels.length, travel: WorldMap.travel.querySelectorAll('button').length };`)));
  await page.waitForFunction(() => { let n = 0; for (const t of window.WorldMap.tiles.values()) if (t.ready) n++; return n >= 8; }, null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(1500);
  console.log('tiles', JSON.stringify(await run(`let r = 0; for (const t of WorldMap.tiles.values()) if (t.ready) r++; return { tiles: WorldMap.tiles.size, ready: r, zoom: WorldMap.zoom };`)));
  await shot('map_world');
  await run(`WorldMap.zoom = 1.2;`); await page.waitForTimeout(6000);
  await shot('map_world_zoom');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  console.log('closed', JSON.stringify(await run(`const UI = A.UI; return { screen: UI.screen, state: G.state, up: !!WorldMap._up };`)));
  await check();
};
