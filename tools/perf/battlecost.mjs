// Battle cost probe: settles a sandbox area, holds the camera on a street, then measures what 32 soldiers and
// 12 vehicles in view add (draw calls and triangles per pass) and how long the main thread spends per frame on them.
// Env: FILE, PRESET (high), AREA (harbor), SHOT (prefix for screenshots)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const preset = process.env.PRESET || 'high', area = process.env.AREA || 'harbor';
  await page.goto(url(`test=1&preset=${preset}&play=creative&seed=qa77&area=${area}`).replace('frontlines.html', process.env.FILE || 'frontlines.html')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`
    const rend = A.renderer; window.__cen = { on: false, frame: null, frames: [] };
    const names = new Map(Object.entries(A.Pipeline.scenes).map(([k, v]) => [v, k]));
    const orig = rend.render.bind(rend);
    rend.render = function (scene, cam) { const c0 = rend.info.render.calls, t0 = rend.info.render.triangles; const out = orig(scene, cam); const C = window.__cen;
      if (C.on && C.frame) { let k = names.get(scene) || 'post'; if (k.startsWith('shadow')) k = 'shadow'; const e = C.frame[k] || (C.frame[k] = [0, 0]); e[0] += rend.info.render.calls - c0; e[1] += rend.info.render.triangles - t0; } return out; };
    window.__mt = {}; let curScene = ''; const orb = rend.renderBufferDirect.bind(rend);
    rend.renderBufferDirect = function (camera, scene, geometry, material, object, group) { if (window.__cen.on) { const k = (curScene.startsWith('shadow') ? 'shadow' : curScene) + ' ' + (material.name || '?') + (object.isInstancedMesh ? ':inst' : ''); window.__mt[k] = (window.__mt[k] || 0) + 1; } return orb(camera, scene, geometry, material, object, group); };
    const orr2 = rend.render; rend.render = function (sc, c) { curScene = names.get(sc) || 'post'; return orr2.call(this, sc, c); };
    const ofr = A.Pipeline.renderFrame.bind(A.Pipeline);
    A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; const C = window.__cen; if (C.on) C.frame = {}; const o = ofr(...a); if (C.on) C.frames.push(C.frame); return o; };
    const T = window.__cpuT = {}; const wrap = (o, m, k) => { const f = o[m]; o[m] = function (...a) { const t0 = performance.now(); try { return f.apply(this, a); } finally { T[k] = (T[k] || 0) + performance.now() - t0; } }; };
    wrap(Soldiers, 'update', 'soldiers.update'); wrap(Soldiers, 'fixed', 'soldiers.fixed'); wrap(VEH, 'update', 'veh.update');
    const p = G.player; p.flying = true; window.__noRender = true; return 1`);
  const t0 = Date.now();
  for (;;) { const s = await run(`return { settled: G.world.settled, missing: G.world.missing }`); if (s.settled || Date.now() - t0 > 200000) break; await sleep(4000); }
  // a street level pose: walk down from the spawn column to the first air cell above the ground
  // a street: open ground with 44 m of the same ground level straight ahead (searched outward from the spawn)
  await run(`const p = G.player, w = G.world; const x0 = Math.floor(p.pos.x), z0 = Math.floor(p.pos.z); let best = null;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let r = 0; r < 160 && !best; r += 3) for (let a = 0; a < 24 && !best; a++) {
      const x = Math.round(x0 + Math.cos(a / 24 * 6.283) * r), z = Math.round(z0 + Math.sin(a / 24 * 6.283) * r); const y = w.surfaceY(x, z); if (y > 90) continue;
      for (const [dx, dz] of dirs) { let ok = true; for (let k = 1; k <= 44 && ok; k += 2) for (const s of [-3, 0, 3]) { const xx = x + dx * k + (dz ? s : 0), zz = z + dz * k + (dx ? s : 0); if (w.surfaceY(xx, zz) !== y) { ok = false; break; } }
        if (ok) { best = [x + 0.5, y + 1 + 1.65, z + 0.5, Math.atan2(-dx, -dz)]; break; } } }
    window.__pose = best || [x0 + 0.5, w.surfaceY(x0, z0) + 2.65, z0 + 0.5, p.yaw]; window.__noRender = false; return window.__pose`);
  const hold = `{ const p = G.player; p.pos.set(window.__pose[0], window.__pose[1] - 1.62, window.__pose[2]); p.vel.set(0,0,0); p.yaw = p.camYaw = window.__pose[3]; p.pitch = p.camPitch = -0.08; }`;
  const measure = async (label) => {
    await run(`${hold} window.__mt = {}; for (const k in window.__cpuT) window.__cpuT[k] = 0; window.__cen.frames = []; window.__cen.on = true; window.__f0 = A.Pipeline.frameIndex; return 1`);
    await sleep(10000);
    const r = await run(`${hold} window.__cen.on = false; const F = window.__cen.frames, n = Math.max(1, F.length); const agg = {}; let calls = 0, tris = 0;
      for (const f of F) for (const [k, v] of Object.entries(f)) { const e = agg[k] || (agg[k] = [0, 0]); e[0] += v[0] / n; e[1] += v[1] / n; calls += v[0] / n; tris += v[1] / n; }
      for (const k in agg) agg[k] = [Math.round(agg[k][0]), Math.round(agg[k][1])];
      const cpu = {}; for (const [k, v] of Object.entries(window.__cpuT)) cpu[k] = +(v / n).toFixed(2);
      const mt = {}; for (const [k, v] of Object.entries(window.__mt)) mt[k] = +(v / n).toFixed(1);
      return { mt, frames: F.length, calls: Math.round(calls), tris: Math.round(tris), scenes: agg, cpuMsPerFrame: cpu, soldiers: Soldiers.list.length, veh: VEH.list.length }`);
    console.log(label, JSON.stringify(r)); return r;
  };
  await run(`${hold} return 1`); await sleep(5000);
  const a = await measure('empty');
  await run(`${hold} const p = G.player, yaw = p.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), w = G.world;
    const ground = (x, z) => { let y = Math.floor(p.pos.y) + 6; for (; y > 40; y--) if (w.getId(Math.floor(x), y - 1, Math.floor(z)) && !w.getId(Math.floor(x), y, Math.floor(z))) break; return y; };
    for (let i = 0; i < 32; i++) { const d = 8 + (i % 8) * 4, s = ((i >> 3) - 1.5) * 3; const x = p.pos.x + fx * d + rx * s, z = p.pos.z + fz * d + rz * s; const so = Soldiers.spawn(1 + (i & 1), ['assault', 'medic', 'support', 'recon'][i % 4], new A.THREE.Vector3(x, ground(x, z), z), { yaw: yaw + Math.PI }); }
    const types = Object.keys(VEH.types).filter((k) => ['wheeled', 'tracked'].includes(VEH.types[k].phys)).slice(0, 12);
    let i = 0; for (const t of types) { const d = 20 + (i >> 1) * 9, s = (i & 1 ? 1 : -1) * 9; const x = p.pos.x + fx * d + rx * s, z = p.pos.z + fz * d + rz * s; VEH.spawn(t, new A.THREE.Vector3(x, ground(x, z) + 0.5, z), yaw); i++; }
    return types.length`);
  await sleep(6000);
  if (process.env.SHOT) await shot(process.env.SHOT + '_battle');
  const b = await measure('32 soldiers + vehicles');
  const d = {}; for (const k of new Set([...Object.keys(a.scenes), ...Object.keys(b.scenes)])) d[k] = [(b.scenes[k] || [0])[0] - (a.scenes[k] || [0])[0], (b.scenes[k] || [0, 0])[1] - (a.scenes[k] || [0, 0])[1]];
  console.log('added', JSON.stringify({ calls: b.calls - a.calls, tris: b.tris - a.tris, perPass: d }));
  const dm = {}; for (const k of new Set([...Object.keys(a.mt), ...Object.keys(b.mt)])) { const v = +((b.mt[k] || 0) - (a.mt[k] || 0)).toFixed(1); if (Math.abs(v) >= 0.5) dm[k] = v; }
  console.log('added by material', JSON.stringify(dm));
  console.log('vehicles', JSON.stringify(await run(`return VEH.list.map(v => v.type + ':' + v.meshes.length + ':' + Math.round(v.pos.distanceTo(A.Pipeline.camera.position)))`)));
  console.log('pose', JSON.stringify(await run(`return window.__pose`)));
  await check();
};
