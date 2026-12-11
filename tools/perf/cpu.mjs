// Main thread cost per frame in a battle: wraps the frame pieces and every BX system, records each frame, and
// prints average, 95th percentile and worst per piece, plus the worst frames (hitches) and a heap growth estimate.
// Env: FILE, PRESET (high), AREA (harbor), MATCH (conquest), RENDER (0: simulation only, 1: with rendering), SECS (20)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, check }) => {
  const preset = process.env.PRESET || 'high', area = process.env.AREA || 'harbor', match = process.env.MATCH || 'conquest';
  await page.goto(url(`test=1&preset=${preset}&play=survival&seed=qa77&area=${area}&match=${match}`).replace('frontlines.html', process.env.FILE || 'frontlines.html')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`
    const ofr = A.Pipeline.renderFrame; A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; return ofr.apply(this, a); };
    window.__noRender = true; if (window.BX && BX.cheats) BX.cheats.flags.god = true;
    const P = window.__prof = { on: false, cur: {}, frames: [] };
    const wrap = (o, m, k) => { const f = o && o[m]; if (!f || f.__pw) return; const g = function (...a) { const t0 = performance.now(); try { return f.apply(this, a); } finally { if (P.on) P.cur[k] = (P.cur[k] || 0) + performance.now() - t0; } }; g.__pw = 1; o[m] = g; };
    for (const s of BX.systems) { wrap(s, 'update', 'u:' + s.name); wrap(s, 'fixed', 'f:' + s.name); }
    wrap(BX, 'frame', 'BX.frame'); wrap(BX, 'update', 'BX.update'); wrap(BX.hud, 'update', 'hud'); wrap(G, 'tick', 'Game.tick'); wrap(G, 'render', 'render'); wrap(A.UI, 'updateHUD', 'UI.updateHUD');
    wrap(VEH, 'update', 'VEH.update'); wrap(G.world, 'update', 'world.update'); wrap(G.world, 'applyPending', 'world.applyPending'); wrap(G.world, 'updateGrass', 'world.updateGrass');
    wrap(A.Effects, 'update', 'Effects.update'); wrap(A.Entities, 'update', 'Entities.update'); wrap(A.Creatures, 'update', 'Creatures.update'); wrap(A.Audio, 'update', 'Audio.update'); wrap(G, 'gatherLights', 'gatherLights');
    wrap(A.Viewmodel, 'update', 'Viewmodel.update'); wrap(G.player, 'update', 'player.update'); wrap(A.Pipeline, 'setLights', 'setLights'); wrap(G.world, '_buildRegion', 'world._buildRegion'); wrap(G.world, '_applyMesh', 'world._applyMesh'); wrap(G.world, '_updateMask', 'world._updateMask'); wrap(G.world, '_updateRain', 'world._updateRain'); wrap(G.world, '_updateLOD', 'world._updateLOD'); wrap(G.world, 'updateDeep', 'world.updateDeep');
    let last = performance.now();
    const FLY = ${+(process.env.FLY || 0)};
    const raf = () => { const now = performance.now(); if (FLY && P.on) { const pl = G.player; pl.flying = true; pl.vel.set(0, 0, 0); pl.pos.x += FLY * Math.min(0.05, (now - last) / 1000); pl.pos.y = Math.max(pl.pos.y, 150); } if (P.on) { P.cur.__frame = now - last; let h = performance.memory ? performance.memory.usedJSHeapSize : 0; P.cur.__heap = h; P.frames.push(P.cur); } P.cur = {}; last = now; requestAnimationFrame(raf); };
    requestAnimationFrame(raf); return 1`);
  const t0 = Date.now();
  for (;;) { const s = await run(`return G.world.settled`); if (s || Date.now() - t0 > 200000) break; await sleep(4000); }
  if (process.env.RENDER === '1') await run(`window.__noRender = false; return 1`);
  await sleep(4000);
  await run(`window.__prof.frames = []; window.__prof.on = true; return 1`);
  await sleep(+(process.env.SECS || 20) * 1000);
  const r = await run(`const P = window.__prof; P.on = false; const F = P.frames, n = F.length; const keys = new Set(); for (const f of F) for (const k in f) keys.add(k);
    const out = {}; for (const k of keys) { if (k === '__heap') continue; const v = F.map(f => f[k] || 0).sort((a, b) => a - b); const avg = v.reduce((a, b) => a + b, 0) / n; if (avg < 0.02 && v[n - 1] < 1) continue; out[k] = [+avg.toFixed(2), +v[Math.floor(n * 0.95)].toFixed(2), +v[n - 1].toFixed(2)]; }
    let alloc = 0; for (let i = 1; i < n; i++) { const d = F[i].__heap - F[i - 1].__heap; if (d > 0) alloc += d; }
    const worst = F.map((f, i) => [f.__frame, i]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([ms, i]) => { const f = F[i]; return { ms: +ms.toFixed(1), top: Object.entries(f).filter(([k]) => !k.startsWith('__')).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + ' ' + v.toFixed(1)) }; });
    return { pos: G.player.pos.toArray().map(v => Math.round(v)), chunks: G.world.chunks.size, frames: n, secs: ${+(process.env.SECS || 20)}, soldiers: Soldiers.list.length, veh: VEH.list.length, allocMBperSec: +(alloc / 1048576 / ${+(process.env.SECS || 20)}).toFixed(2), msPerFrame_avg_p95_max: out, worst }`);
  console.log(JSON.stringify({ ...r, msPerFrame_avg_p95_max: undefined })); for (const [k, v] of Object.entries(r.msPerFrame_avg_p95_max).sort((a, b) => b[1][0] - a[1][0])) console.log(k.padEnd(22), v.join(" / "));
  await check();
};
