// QA: exposure on the Moon against the Heartlands at noon; pictures at several sun angles. Env PRESET (default low)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const pre = process.env.PRESET || 'low';
  await page.goto(url(`test=1&preset=${pre}&play=creative&seed=qa77&area=heartlands`)); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`window.__exp = () => { const P = A.Pipeline, b = new Float32Array(4); A.renderer.readRenderTargetPixels(P.rt.exp[P.expIdx], 0, 0, 1, 1, b); return { exp: +b[0].toFixed(3), L: +b[1].toFixed(4), comp: +P.grade.expComp.toFixed(2), min: P.adaptPass.u.uMinExp.value, max: P.adaptPass.u.uMaxExp.value }; }; G.time = 12; G.setWeather('clear', true); G.player.pitch = G.player.camPitch = -0.15; return 1`);
  await sleep(15000); await run(`A.Pipeline.dirtyHistory = true; return 1`); await sleep(4000);
  console.log('heartlands noon', JSON.stringify(await run(`return __exp()`)));
  await shot('q8_' + pre + '_heart_noon');
  console.log('travel', await run(`return await Areas.travel('moon')`));
  for (const t of [13, 8.0, 16.5, 22]) {
    await run(`G.time = ${t}; G.player.pitch = G.player.camPitch = -0.12; return 1`);
    await sleep(10000); await run(`A.Pipeline.dirtyHistory = true; return 1`); await sleep(5000);
    console.log('moon ' + t, JSON.stringify(await run(`return __exp()`)));
    await shot('q8_' + pre + '_moon_' + String(t).replace('.', '_'));
  }
  await check();
};
