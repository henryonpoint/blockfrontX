// Far view check: streams an area at High, then screenshots from the ground and from 100 m and 250 m up, looking at a
// distant target (Heartlands: toward Harbor City; other areas: toward the Heartlands centre), and counts what the
// distant rings draw. Env: FILE, AREA (heartlands), PRESET (high), SHOT (prefix), WAIT (render seconds per pose, 8)
import fs from 'node:fs';
import vm from 'node:vm';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check }) => {
  const area = process.env.AREA || 'heartlands', preset = process.env.PRESET || 'high';
  await page.goto(url(`test=1&preset=${preset}&play=creative&seed=qa77${area === 'heartlands' ? '' : '&area=' + area}`).replace('frontlines.html', process.env.FILE || 'frontlines.html')); await page.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: 300000 });
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`const ofr = A.Pipeline.renderFrame; A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; return ofr.apply(this, a); }; window.__noRender = true; G.player.flying = true; return 1`);
  const ctx = vm.createContext({ Math }); vm.runInContext(fs.readFileSync(new URL('../.checkshared.mjs', import.meta.url), 'utf8') + ';globalThis.__x = { AREA, buildAreas };', ctx);
  const seed = await run(`return G.world.seed`); ctx.__x.buildAreas(seed);
  const p0 = await run(`return [G.player.pos.x, G.player.pos.z]`);
  const tgt = area === 'heartlands' ? [ctx.__x.AREA.harbor.x, ctx.__x.AREA.harbor.z] : [0, 0];
  const yaw = Math.atan2(-(tgt[0] - p0[0]), -(tgt[1] - p0[1]));
  const t0 = Date.now();
  for (;;) { const s = await run(`return G.world.settled`); if (s || Date.now() - t0 > 200000) break; await sleep(3000); }
  console.log('settle', Math.round((Date.now() - t0) / 1000) + 's', 'target dist', Math.round(Math.hypot(tgt[0] - p0[0], tgt[1] - p0[1])));
  for (const [name, up, pitch] of [['ground', +(process.env.GROUND_UP || 0), 0.03], ['air100', 100, -0.12], ['air250', 250, -0.2]]) {
    const hold = `{ const p = G.player; const g = G.world.surfaceY(Math.floor(${p0[0]}), Math.floor(${p0[1]})); p.pos.set(${p0[0]}, g + 1 + ${up}, ${p0[1]}); p.vel.set(0, 0, 0); p.yaw = p.camYaw = ${yaw}; p.pitch = p.camPitch = ${pitch}; }`;
    await run(`${hold} window.__noRender = false; return 1`);
    for (let i = 0; i < +(process.env.WAIT || 8) / 2; i++) { await run(`${hold} return 1`); await sleep(2000); }
    if (process.env.SHOT) await page.screenshot({ path: 'shots/' + process.env.SHOT + '_' + area + '_' + name + '.png', timeout: 240000 });
    console.log(name, JSON.stringify(await run(`const w = G.world; let lodMeshes = 0, lodVis = 0, lodTris = 0; for (const st of w.lod) for (const t of st.values()) if (t.mesh) { lodMeshes++; if (t.mesh.visible) { lodVis++; lodTris += t.mesh.geometry.drawRange.count / 3; } }
      return { stats: __stats(), lodMeshes, lodVis, lodTris: Math.round(lodTris), chunks: w.chunks.size, err: window.__lastError || null }`)));
  }
  await check();
};
