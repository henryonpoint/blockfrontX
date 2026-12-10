// Smoke test: boots a creative game, waits until playing, steps the game, reports state and errors.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/smoke.mjs --w 960 --h 540
export default async ({ page, url, ready, run, logs }) => {
  await page.goto(url(process.env.Q || 'test=1&preset=low&play=creative'));
  await ready();
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing', null, { timeout: 180000 });
  await page.waitForTimeout(3000);
  console.log(await run(`return JSON.stringify({ state: G.state, systems: (window.BX ? BX.systems.map(s => s.name) : []), veh: window.VEH ? Object.keys(VEH.types).length : 0, pos: G.player.pos.toArray().map(v => +v.toFixed(1)), err: window.__lastError || null, stats: window.__stats() })`));
};
