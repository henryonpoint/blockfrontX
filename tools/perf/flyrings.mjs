// Fast flight vs the distant rings: flies 100 m/s at 160 m without rendering (simulation and streaming only) and
// reports, every 4 s, how many level 0 ring tiles ahead of the flight (within 60 degrees) and behind are built,
// plus the voxel chunks still missing. Env: FILE, SPEED (100), SECS (32)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run, check }) => {
  await page.goto(url('test=1&preset=high&play=creative&seed=qa77').replace('frontlines.html', process.env.FILE || 'frontlines.html'));
  await page.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: 300000 });
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`const ofr = A.Pipeline.renderFrame; A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; return ofr.apply(this, a); }; window.__noRender = true; const p = G.player; p.flying = true; p.yaw = p.camYaw = -Math.PI / 2; return 1`);
  const t0 = Date.now(); for (;;) { if (await run(`return G.world.settled`) || Date.now() - t0 > 150000) break; await sleep(3000); }
  const V = +(process.env.SPEED || 100);
  await run(`let last = performance.now(); window.__flyOn = true; const fly = () => { const now = performance.now(), p = G.player; if (window.__flyOn) p.pos.x += ${V} * Math.min(0.5, (now - last) / 1000); p.pos.y = 160; p.vel.set(0, 0, 0); p.yaw = p.camYaw = -Math.PI / 2; last = now; requestAnimationFrame(fly); }; requestAnimationFrame(fly); return 1`);
  for (let i = 0; i < +(process.env.SECS || 32) / 4; i++) {
    await sleep(4000);
    if (process.env.SHOT && i % 2 === 1) {
      await run(`window.__flyOn = false; window.__noRender = false; G.player.pitch = G.player.camPitch = -0.18;
        for (const e of document.body.querySelectorAll('*')) if (!e.querySelector('canvas') && e.tagName !== 'CANVAS' && !e.closest('canvas')) e.style.visibility = 'hidden';
        for (const c of document.querySelectorAll('canvas')) if (c !== A.renderer.domElement) { c.style.visibility = 'hidden'; let p = c.parentElement; while (p && p !== document.body && !p.contains(A.renderer.domElement)) { p.style.visibility = 'hidden'; p = p.parentElement; } } return 1`); await sleep(2500);
      await page.screenshot({ path: 'shots/' + process.env.SHOT + '_' + i + '.png', timeout: 240000 });
      await run(`window.__flyOn = true; window.__noRender = true; return 1`);
    }
    console.log(JSON.stringify(await run(`const w = G.world, p = G.player, S = 128; let ahead = 0, aheadReady = 0, behind = 0, behindReady = 0;
      const k = Math.ceil((w.viewDist * 16 + A.Q.lodNear) / S), tx = Math.floor(p.pos.x / S), tz = Math.floor(p.pos.z / S);
      for (let oz = -k; oz <= k; oz++) for (let ox = -k; ox <= k; ox++) { const ax = tx + ox, az = tz + oz, t = w.lod[0].get(ax + ',' + az) || {}; const dx = (ax + 0.5) * S - p.pos.x, dz = (az + 0.5) * S - p.pos.z, d = Math.hypot(dx, dz); if (d < 250) continue;
        if (dx / d > 0.5) { ahead++; if (t.ready) aheadReady++; } else if (dx / d < -0.5) { behind++; if (t.ready) behindReady++; } }
      return { backdrop: w.bdMesh ? Math.round(Math.hypot(w.bdCenter[0] - p.pos.x, w.bdCenter[1] - p.pos.z)) + ' m off' : 'none', x: Math.round(p.pos.x), ahead: aheadReady + '/' + ahead, behind: behindReady + '/' + behind, missingChunks: w.missing, lodInflight: w.lodInflight }`)));
  }
  await check();
};
