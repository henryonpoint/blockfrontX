// world map on the Moon: Q='test=1&preset=low&play=creative&area=moon&seed=4242' node tools/play.mjs tools/bx/tests/map_moon.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 180000 });
  await page.waitForTimeout(4000);
  console.log('moon', JSON.stringify(await run(`return { moon: Areas.isMoon, label: Minimap.label.textContent, cache: Minimap.cache.size };`)));
  await page.keyboard.press('KeyK'); await page.waitForTimeout(500);
  await page.waitForFunction(() => { let n = 0; for (const t of window.WorldMap.tiles.values()) if (t.ready) n++; return n >= 6; }, null, { timeout: 120000 }).catch(() => {});
  await run(`WorldMap.zoom = 0.4;`); await page.waitForTimeout(8000);
  console.log('map', JSON.stringify(await run(`return { labels: WorldMap.labels.length, buttons: [...WorldMap.travel.querySelectorAll('button')].map((b) => b.textContent) };`)));
  await shot('map_moon');
  await check();
};
