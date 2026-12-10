// shared start for BX tests: a creative world with the chunks around the player loaded
export async function startCreative({ page, url, ready }, q = 'test=1&preset=low&play=creative&seed=4242') {
  await page.goto(url(process.env.Q || q)); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 120000 });
  await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; return p && G.world.isLoaded(Math.floor(p.pos.x) + 2, Math.floor(p.pos.z)) && G.world.missing < 6; }, null, { timeout: 240000 });
}
