// Allocation hot spots: samples the JS heap allocations (including the ones collected again) during a battle
// without rendering and lists the functions that allocate the most per second. Env: FILE, AREA, MATCH, SECS (10)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, check }) => {
  const area = process.env.AREA || 'harbor', match = process.env.MATCH || 'conquest', secs = +(process.env.SECS || 10);
  await page.goto(url(`test=1&preset=high&play=survival&seed=qa77&area=${area}&match=${match}`).replace('frontlines.html', process.env.FILE || 'frontlines.html')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`const ofr = A.Pipeline.renderFrame; A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; return ofr.apply(this, a); }; window.__noRender = true; if (window.BX && BX.cheats) BX.cheats.flags.god = true; return 1`);
  const t0 = Date.now();
  for (;;) { const s = await run(`return G.world.settled`); if (s || Date.now() - t0 > 200000) break; await sleep(4000); }
  if (process.env.RENDER === '1') await run(`window.__noRender = false; return 1`);
  await sleep(3000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  await sleep(secs * 1000);
  const { profile } = await cdp.send('HeapProfiler.stopSampling');
  const agg = new Map(); let total = 0;
  const walk = (n, stack) => {
    const f = n.callFrame, name = (f.functionName || '(anon)') + ':' + (f.lineNumber + 1);
    const self = n.selfSize || 0; total += self;
    if (self) { const k = name + ' <- ' + stack.slice(-2).join(' <- '); agg.set(k, (agg.get(k) || 0) + self); }
    for (const c of n.children || []) walk(c, stack.concat(name));
  };
  walk(profile.head, []);
  console.log('total MB/s', (total / 1048576 / secs).toFixed(2));
  for (const [k, v] of [...agg].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log((v / 1048576 / secs).toFixed(2).padStart(6), k.slice(0, 200));
  await check();
};
