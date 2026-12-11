// Render region invariants: every chunk part in view is drawn exactly once (by its region or on its own), edits cut
// the chunk out of its region at once, and the region is rebuilt without it. Stepped, no screenshots.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, check }) => {
  await page.goto(url(process.env.Q || 'test=1&preset=low&play=creative&seed=qa77&area=harbor')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`const ofr = A.Pipeline.renderFrame.bind(A.Pipeline); A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; return ofr(...a); }; window.__noRender = true; G.player.flying = true;
    window.__inv = () => { const w = G.world; let drawn1 = 0, twice = 0, missing = 0, members = 0, solo = 0;
      for (const c of w.chunks.values()) { if (!c.parts || !w._inView(c)) continue;
        for (const [k, P] of Object.entries(c.parts)) { const solo1 = P.meshes[0].visible; let reg = 0;
          if (c.region) { const K = c.region.kinds[k]; const e = K && K.members.get(c); if (e && !e.hidden && K.meshes[0].visible) reg = 1; }
          const n = (solo1 ? 1 : 0) + reg; if (n === 1) drawn1++; else if (n > 1) twice++; else missing++; }
        if (c.region) members++; else solo++; }
      return { drawn1, twice, missing, members, solo, regions: [...w.sreg.values()].filter(r => Object.keys(r.kinds).length).length }; }; return 1`);
  const t0 = Date.now();
  for (;;) { const s = await run(`const w = G.world; return { settled: w.settled, dirty: [...w.sreg.values()].filter(r => r.dirtyT).length + (w._job ? 1 : 0) }`); if ((s.settled && !s.dirty) || Date.now() - t0 > 240000) { console.log('settle', Math.round((Date.now() - t0) / 1000), JSON.stringify(s)); break; } await sleep(3000); }
  console.log('after settle', JSON.stringify(await run(`return __inv()`)));
  const pick = await run(`const w = G.world; const c = [...w.chunks.values()].find(c => c.region && c.parts.opaque); if (!c) return null; window.__c = c; window.__reg = c.region;
    const x = c.cx * 16 + 8, z = c.cz * 16 + 8, y = w.surfaceY(x, z); window.__ed = [x, y, z, w.getBlock(x, y, z)]; w.setBlock(x, y, z, 0);
    const K = window.__reg.kinds.opaque, e = K.members.get(c); return { chunk: c.key, regionAfterEdit: !!c.region, entryHidden: e && e.hidden, inv: __inv() }`);
  console.log('edit', JSON.stringify(pick));
  await sleep(8000);
  console.log('after remesh and rebuild', JSON.stringify(await run(`const c = window.__c, w = G.world; return { meshed: c.meshed, dirty: c.dirty, region: !!c.region, soloVisible: c.parts && c.parts.opaque ? c.parts.opaque.meshes[0].visible : null, regionRebuilt: !window.__reg.dirtyT, inv: __inv(), err: window.__lastError || null }`)));
  // restore the block, then render a couple of frames to make sure merged meshes draw without errors
  await run(`const e = window.__ed; G.world.setBlock(e[0], e[1], e[2], e[3]); window.__noRender = false; return 1`);
  await sleep(6000);
  console.log('rendered', JSON.stringify(await run(`return { inv: __inv(), stats: __stats(), err: window.__lastError || null }`)));
  await check();
};
