// QA: fly a fighter as a player: spawn from the vehicle menu path (air start), turn rates with A and D, the three
// camera views (outside, cockpit, open) on screen, then a helicopter hover view.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await page.goto(url('test=1&preset=low&play=creative&seed=qa77&area=heartlands')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 240000 });
  await sleep(3000);
  const typ = process.env.T || 'fighter';
  console.log('spawn', await run(`const r = VEH.spawnNear('${typ}', { enter: true }); return r.msg + ' seated ' + !!VEH.seated`));
  const st = `const v = VEH.seated && VEH.seated.v; return v ? JSON.stringify({ alt: +v.pos.y.toFixed(1), kmh: Math.round(v.speed * 3.6), yaw: +(v.yaw * 57.3).toFixed(0), cam: VEH.camMode, hp: Math.round(v.health), err: window.__lastError && String(window.__lastError).slice(0, 200) }) : 'not seated'`;
  console.log('t0', await run(st));
  await run(`BX.simulate(2); return 1`); console.log('t2', await run(st));
  const turn = async (k) => { const y0 = await run(`return VEH.seated.v.yaw`); await page.keyboard.down(k); await run(`BX.simulate(3); return 1`); await page.keyboard.up(k); await run(`BX.simulate(0.5); return 1`); const y1 = await run(`return VEH.seated.v.yaw`); let d = (y1 - y0) * 57.3; d = ((d + 540) % 360) - 180; return Math.round(d); };
  console.log('turn A 3s deg', await turn('KeyA'), await run(st));
  console.log('turn D 3s deg', await turn('KeyD'), await run(st));
  await sleep(4000); await shot('q14_' + typ + '_outside');
  await page.keyboard.press('KeyV'); await sleep(5000); console.log('cam', await run(`return VEH.camMode`)); await shot('q14_' + typ + '_cockpit');
  await page.keyboard.press('KeyV'); await sleep(5000); console.log('cam', await run(`return VEH.camMode`)); await shot('q14_' + typ + '_open');
  await check();
};
