// Cave view check for the deep (no sky light) meshes: finds an open cave below the spawn, puts the camera in it and
// takes a screenshot. Env: FILE, Q (default heartlands creative, low), SHOT (prefix)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url(process.env.Q || 'test=1&preset=low&play=creative&seed=qa77').replace('frontlines.html', process.env.FILE || 'frontlines.html')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`const ofr = A.Pipeline.renderFrame; A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; return ofr.apply(this, a); }; window.__noRender = true; G.player.flying = true; return 1`);
  const t0 = Date.now();
  for (;;) { const s = await run(`return G.world.settled`); if (s || Date.now() - t0 > 150000) break; await sleep(3000); }
  const pose = await run(`const w = G.world, p = G.player, x0 = Math.floor(p.pos.x), z0 = Math.floor(p.pos.z); let best = null;
    for (let r = 0; r < 60 && !best; r += 2) for (let a = 0; a < 16 && !best; a++) { const x = Math.round(x0 + Math.cos(a / 16 * 6.283) * r), z = Math.round(z0 + Math.sin(a / 16 * 6.283) * r);
      for (let y = w.surfaceY(x, z) - 6; y > 12 && !best; y--) { if (w.getId(x, y, z) || w.getId(x, y + 1, z) || !w.getId(x, y - 1, z)) continue; if (w.getLight(x, y + 1, z)[3] > 0) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let k = 1; while (k < 12 && !w.getId(x + dx * k, y + 1, z + dz * k)) k++; if (k >= 8) { best = [x + 0.5, y + 1.6, z + 0.5, Math.atan2(-dx, -dz)]; break; } } } }
    if (best) { p.pos.set(best[0], best[1] - 1.62, best[2]); p.yaw = p.camYaw = best[3]; p.pitch = p.camPitch = -0.1; window.__pose = best; }
    window.__noRender = false; return best`);
  console.log('cave pose', JSON.stringify(pose));
  for (let i = 0; i < 4; i++) { await run(`if (window.__pose) { const p = G.player, b = window.__pose; p.pos.set(b[0], b[1] - 1.62, b[2]); p.vel.set(0,0,0); p.yaw = p.camYaw = b[3]; p.pitch = p.camPitch = -0.1; } return 1`); await sleep(2500); }
  if (process.env.SHOT) await shot(process.env.SHOT + '_cave');
  console.log(JSON.stringify(await run(`return { deepShown: G.world.deepShown, stats: __stats(), err: window.__lastError || null }`)));
  await check();
};
