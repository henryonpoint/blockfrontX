// In-game render census: boots an area (default Harbor City conquest, High), lets the world stream in, then holds
// the camera at fixed poses and records draw calls and triangles per scene for several frames.
// Env: FILE (build to load, default frontlines.html), PRESET, AREA, MATCH, SETTLE (ms cap on world settle), SHOT (prefix)
import fs from 'node:fs';
import vm from 'node:vm';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const preset = process.env.PRESET || 'high', area = process.env.AREA || 'harbor', match = process.env.MATCH || 'conquest';
  await page.goto(url(`test=1&preset=${preset}&play=survival&seed=qa77&area=${area}&match=${match}`).replace('frontlines.html', process.env.FILE || 'frontlines.html')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`
    const R = A.renderer || window.__renderer; const r = R || null;
    window.__cen = { on: false, frame: null, frames: [] };
    const rend = (() => { for (const k in A) if (A[k] && A[k].info && A[k].render && A[k].setRenderTarget) return A[k]; return null; })();
    const names = new Map(Object.entries(A.Pipeline.scenes).map(([k, v]) => [v, k]));
    const orig = rend.render.bind(rend);
    rend.render = function (scene, cam) {
      const c0 = rend.info.render.calls, t0 = rend.info.render.triangles;
      const out = orig(scene, cam);
      const C = window.__cen;
      if (C.on && C.frame) { let k = names.get(scene) || 'post'; if (k === 'shadow' || k === 'shadowNear') k += ':' + A.Pipeline.shadowCams.indexOf(cam);
        const e = C.frame[k] || (C.frame[k] = [0, 0]); e[0] += rend.info.render.calls - c0; e[1] += rend.info.render.triangles - t0; }
      return out;
    };
    const ofr = A.Pipeline.renderFrame.bind(A.Pipeline);
    A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; const C = window.__cen; if (C.on) C.frame = {}; const o = ofr(...a); if (C.on) C.frames.push(C.frame); return o; };
    if (window.BX && BX.cheats) BX.cheats.flags.god = true;
    return !!rend;`);
  // let the world stream in around the spawn, without rendering so the workers get the CPU
  await run(`const p = G.player; p.flying = true; window.__noRender = true; return 1`);
  const t0 = Date.now(); const cap = +(process.env.SETTLE || 240000);
  for (;;) {
    const s = await run(`const w = G.world; return { settled: w.settled, missing: w.missing, chunks: w.chunks.size, lodP: w.lodPending }`);
    if (s.settled || Date.now() - t0 > cap) { await run(`window.__noRender = false; return 1`); console.log('stream', Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(s)); break; }
    await sleep(5000);
  }
  const ctx = vm.createContext({ Math }); vm.runInContext(fs.readFileSync(new URL('../.checkshared.mjs', import.meta.url), 'utf8') + ';globalThis.__x = { AREA, AREA_LOOK, areaSpawn, areaToWorld };', ctx);
  const seed = await run(`return G.world.seed`); const X = ctx.__x; const sp = X.areaSpawn(area, seed) || [0, 0]; const a = X.AREA[area];
  const look = a && X.AREA_LOOK[area] ? X.areaToWorld(a, X.AREA_LOOK[area][0], X.AREA_LOOK[area][1]) : [sp[0] + 10, sp[1]];
  const yaw = Math.atan2(-(look[0] - sp[0]), -(look[1] - sp[1]));
  const poses = [['street', 0, 0], ['overview', 60, -0.35]];
  for (const [name, up, pitch] of poses) {
    await run(`const sp = [${sp[0]}, ${sp[1]}];
      const p = G.player; p.flying = true; p.vel.set(0, 0, 0); const y = G.world.surfaceY(Math.floor(sp[0]), Math.floor(sp[1])) + 2.7 + ${up};
      p.pos.set(sp[0] + 0.5, y, sp[1] + 0.5); p.yaw = p.camYaw = ${yaw}; p.pitch = p.camPitch = ${pitch}; window.__pose = [p.pos.x, y, p.pos.z, p.yaw]; return 1`);
    await sleep(6000);
    await run(`const p = G.player; p.pos.set(window.__pose[0], window.__pose[1], window.__pose[2]); p.vel.set(0,0,0); p.yaw = p.camYaw = window.__pose[3]; p.pitch = p.camPitch = ${pitch}; window.__cen.frames = []; window.__cen.on = true; return 1`);
    await sleep(9000);
    const r = await run(`window.__cen.on = false; const F = window.__cen.frames; const tot = (f) => Object.values(f).reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
      const T = F.map(tot); const avg = (i) => Math.round(T.reduce((a, b) => a + b[i], 0) / Math.max(1, T.length));
      const agg = {}; for (const f of F) for (const [k, v] of Object.entries(f)) { const e = agg[k] || (agg[k] = [0, 0]); e[0] += v[0] / F.length; e[1] += v[1] / F.length; }
      for (const k in agg) agg[k] = [Math.round(agg[k][0]), Math.round(agg[k][1])];
      return { frames: F.length, calls: avg(0), callsMax: Math.max(...T.map(t => t[0])), tris: avg(1), trisMax: Math.max(...T.map(t => t[1])), scenes: agg,
        soldiers: A.Soldiers ? A.Soldiers.list.length : 0, veh: window.VEH ? VEH.list.length : 0, chunks: G.world.chunks.size, stats: __stats() }`);
    console.log(name, JSON.stringify(r));
    if (process.env.SHOT) await shot(process.env.SHOT + '_' + name);
  }
  await check();
};
