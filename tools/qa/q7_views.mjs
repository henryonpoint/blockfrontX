// QA: first person melee view in the Sun Dynasty, then travel to the Moon and back through Areas.travel
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await page.goto(url('test=1&preset=low&play=survival&seed=qa77&area=dynasty')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 240000 });
  await sleep(3000);
  console.log('kopis slot', await run(`const p = G.player; p.inventory.slots[0] = null; A.Weapons.give('kopis', 0); const i = p.inventory.slots.findIndex(s => s && s.k === 'kopis'); p.selected = Math.max(0, i); p.inventory.version++; p.pitch = p.camPitch = 0; return i`)); await sleep(6000);
  await shot('q7_kopis');
  await page.mouse.down({ button: 'right' }); await sleep(5000); await shot('q7_kopis_block'); await page.mouse.up({ button: 'right' });
  const t0 = Date.now();
  console.log('travel moon', await run(`return await Areas.travel('moon')`), (Date.now() - t0) / 1000, await run(`return JSON.stringify({ moon: Areas.isMoon, area: Areas.current(), g: Areas.gravity, s: G.session, err: window.__lastError && String(window.__lastError).slice(0, 300) })`));
  await sleep(12000); await shot('q7_moon');
  const t1 = Date.now();
  console.log('travel back', await run(`return await Areas.travel('heartlands')`), (Date.now() - t1) / 1000, await run(`return JSON.stringify({ moon: Areas.isMoon, area: Areas.current(), g: Areas.gravity, s: G.session })`));
  await sleep(8000); await shot('q7_back');
  await check();
};
