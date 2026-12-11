// QA: dynamic resolution steps down under load and back to native when switched off, F3 shows it; battle effects run; save and continue
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await page.goto(url('test=1&dynres=1&preset=medium&play=creative&seed=qa77&area=heartlands')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 240000 });
  const st = () => run(`return { en: DynRes.enabled, scale: DynRes.scale, step: DynRes.step, W: A.Pipeline.W, H: A.Pipeline.H, outW: A.Pipeline.outW, gpu: +DynRes.gpuMs.toFixed(1), frame: +DynRes.frameMs.toFixed(1), ext: !!DynRes._ext, preset: A.Q.name, err: window.__lastError && String(window.__lastError).slice(0, 300) }`);
  console.log('t0', JSON.stringify(await st()));
  await sleep(30000); console.log('t30', JSON.stringify(await st()));
  await page.keyboard.press('F3'); await sleep(3000); await shot('q6_f3');
  console.log('f3 text', await run(`return A.UI.debugEl.textContent.split('\\n').slice(0, 4).join(' | ')`));
  await page.keyboard.press('F3');
  // the controller with fed frame times: 26 ms frames step it down, 16.7 ms frames (vsync, headroom) climb back
  console.log('fed slow', await run(`DynRes.gpuMs = -1; DynRes._ext = null; DynRes.testCpu = 4; for (let i = 0; i < 240; i++) DynRes.tick(26); return JSON.stringify({ step: DynRes.step, scale: DynRes.scale, W: A.Pipeline.W, H: A.Pipeline.H })`));
  console.log('fed fast', await run(`for (let i = 0; i < 1500; i++) DynRes.tick(16.6); return JSON.stringify({ step: DynRes.step, scale: DynRes.scale, W: A.Pipeline.W, H: A.Pipeline.H, wait: DynRes._climbWait })`));
  console.log('fed cpu bound', await run(`DynRes.testCpu = 22; for (let i = 0; i < 240; i++) DynRes.tick(26); return JSON.stringify({ step: DynRes.step })`));
  console.log('fed slow then shot', await run(`DynRes.testCpu = 4; for (let i = 0; i < 120; i++) DynRes.tick(30); return JSON.stringify({ step: DynRes.step, W: A.Pipeline.W })`));
  await sleep(4000); await shot('q6_lowscale'); await run(`DynRes.testCpu = null; return 1`);
  // switch it off in settings
  await page.keyboard.press('Escape'); await sleep(1200);
  await page.click('button:has-text("Settings")'); await sleep(1200);
  await page.click('label:has-text("Dynamic resolution") + .ctl input'); await sleep(300);
  await page.click('button:has-text("Apply and return")'); await sleep(1500);
  await page.keyboard.press('Escape'); await sleep(4000);
  console.log('off', JSON.stringify(await st()), await run(`return A.Settings.dynRes`));
  // battle effects: particles, tracers, explosions
  await run(`Battle.start('tdm'); return 1`); await sleep(2000);
  for (let i = 0; i < 3; i++) { console.log('sim', await run(`const t0 = performance.now(); BX.simulate(6); BX.explode(G.player.pos.clone().add(new A.THREE.Vector3(8, 0, 0)), 2, null); return JSON.stringify({ ms: +(performance.now() - t0).toFixed(0), parts: A.Effects.parts.length, proj: A.Ballistics.active.length, alive: A.Soldiers.list.filter(s => !s.dead).length, err: window.__lastError && String(window.__lastError).slice(0, 200) })`)); await sleep(3000); }
  await shot('q6_battle');
  // save and quit, continue
  await run(`Battle.stop(); return 1`);
  await page.keyboard.press('Escape'); await sleep(1200);
  await page.click('button:has-text("Save and quit to title")'); await sleep(5000);
  console.log('title', await run(`return [G.state, !!G.player]`));
  await page.click('button:has-text("Continue")');
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 240000 });
  console.log('continued', await run(`return JSON.stringify({ s: G.session, mode: G.player.mode, pos: G.player.pos.toArray().map(v => +v.toFixed(1)) })`));
  await check();
};
