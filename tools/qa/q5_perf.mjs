// QA perf probe: draw calls, triangles and per system CPU time (ms per frame) in a sandbox and in a battle.
// Env PRESET (default high), AREA, MATCH. CPU numbers are JS main thread time (GL submission included, not GPU raster).
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const preset = process.env.PRESET || 'high', area = process.env.AREA || 'harbor', match = process.env.MATCH || 'conquest';
  await page.goto(url(`test=1&preset=${preset}&play=survival&seed=qa77&area=${area}&match=${match}`).replace('frontlines.html', process.env.FILE || 'frontlines.html')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await sleep(+(process.env.SETTLE || 70000)); // high preset in software never finishes the full radius; give it a fixed time
  // wrap the frame pieces with timers
  await run(`const T = window.__perfT = {}; const add = (k, v) => { T[k] = (T[k] || 0) + v; };
    const wrap = (o, m, k) => { const f = o[m]; if (!f || f.__w) return; const g = function (...a) { const t0 = performance.now(); try { return f.apply(this, a); } finally { add(k, performance.now() - t0); } }; g.__w = 1; o[m] = g; };
    for (const s of BX.systems) { wrap(s, 'update', 'u:' + s.name); wrap(s, 'fixed', 'f:' + s.name); }
    wrap(G, 'tick', 'Game.tick'); wrap(A.Pipeline, 'renderFrame', 'renderFrame'); wrap(A.Pipeline, 'renderShadows', 'renderShadows'); wrap(A.Pipeline, 'renderScene', 'renderScene'); wrap(A.UI, 'updateHUD', 'UI.updateHUD'); wrap(BX.hud, 'update', 'BX.hud.update');
    if (window.VEH) wrap(VEH, 'update', 'VEH.update'); wrap(A.Effects, 'update', 'Effects.update'); wrap(G.world, 'update', 'world.update'); wrap(G.world, 'applyPending', 'world.applyPending');
    window.__perfFrames = 0; const raf = () => { window.__perfFrames++; requestAnimationFrame(raf); }; requestAnimationFrame(raf); return 1`);
  const sample = async (label, ms = 20000) => {
    await run(`for (const k in window.__perfT) window.__perfT[k] = 0; window.__perfFrames = 0; window.__calls = []; window.__callT = setInterval(() => { const s = __stats(); window.__calls.push([s.calls, s.tris]); }, 300); return 1`);
    await sleep(ms);
    const r = await run(`clearInterval(window.__callT); const n = Math.max(1, window.__perfFrames); const out = {}; for (const [k, v] of Object.entries(window.__perfT)) if (v / n > 0.05) out[k] = +(v / n).toFixed(2);
      const c = window.__calls; const avg = (i) => Math.round(c.reduce((a, b) => a + b[i], 0) / Math.max(1, c.length)); const mx = (i) => Math.max(...c.map(b => b[i]));
      return { frames: n, calls: avg(0), callsMax: mx(0), tris: avg(1), trisMax: mx(1), soldiers: A.Soldiers ? A.Soldiers.list.length : 0, veh: window.VEH ? VEH.list.length : 0, chunks: G.world.chunks.size, lights: G.lights.length, parts: A.Effects.parts.length, msPerFrame: out, stats: __stats() }`);
    console.log(label, JSON.stringify(r));
  };
  await sample('battle', 15000);
  await run(`Battle.stop(); return 1`); await sleep(3000);
  await sample('after stop (plain world, same view)', 12000);
  await run(`G.time = 22.3; return 1`); await sleep(4000);
  await sample('plain world at night', 10000);
  await check();
};
