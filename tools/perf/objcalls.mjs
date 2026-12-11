// Which objects make the draw calls: settles an area, holds a pose, then tallies renderBufferDirect calls per
// material and pass for a few frames. Env: FILE, PRESET, AREA, MATCH (sandbox), UP (camera height offset)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, check }) => {
  const preset = process.env.PRESET || 'high', area = process.env.AREA || 'harbor', match = process.env.MATCH || 'conquest';
  await page.goto(url(`test=1&preset=${preset}&play=survival&seed=qa77&area=${area}&match=${match}`).replace('frontlines.html', process.env.FILE || 'frontlines.html')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`const rend = A.renderer; const names = new Map(Object.entries(A.Pipeline.scenes).map(([k, v]) => [v, k]));
    window.__oc = { on: false, scene: '', t: {} , frames: 0};
    const orr = rend.render.bind(rend); rend.render = function (s, c) { window.__oc.scene = names.get(s) || 'post'; return orr(s, c); };
    const orb = rend.renderBufferDirect.bind(rend);
    rend.renderBufferDirect = function (camera, scene, geometry, material, object, group) { const O = window.__oc;
      if (O.on) { const sc = O.scene.startsWith('shadow') ? 'shadow' : O.scene; let tag = material.name || (material.defines ? Object.keys(material.defines).join('+') : '') + ':' + (material.fragmentShader || '').length;
        if (object.isInstancedMesh) tag += ':inst'; if (geometry.isInstancedBufferGeometry) tag += ':ibg';
        const k = sc + ' ' + tag; O.t[k] = (O.t[k] || 0) + 1; }
      return orb(camera, scene, geometry, material, object, group); };
    const ofr = A.Pipeline.renderFrame.bind(A.Pipeline); A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; const o = ofr(...a); if (window.__oc.on) window.__oc.frames++; return o; };
    G.player.flying = true; window.__noRender = true; return 1`);
  const t0 = Date.now();
  for (;;) { const s = await run(`return G.world.settled`); if (s || Date.now() - t0 > 200000) break; await sleep(4000); }
  await run(`window.__noRender = false; G.player.pos.y += ${+(process.env.UP || 0)}; return 1`); await sleep(5000);
  await run(`window.__oc.t = {}; window.__oc.frames = 0; window.__oc.on = true; return 1`); await sleep(10000);
  const r = await run(`window.__oc.on = false; const n = Math.max(1, window.__oc.frames); return Object.entries(window.__oc.t).map(([k, v]) => [k, +(v / n).toFixed(1)]).sort((a, b) => b[1] - a[1]).slice(0, 30)`);
  for (const [k, v] of r) console.log(String(v).padStart(7), k);
  console.log(JSON.stringify(await run(`const c = A.Pipeline.camera.position, w = G.world; let deep = 0, chunks = 0; for (const ch of w.chunks.values()) { if (ch.deep) deep++; if (ch.meshed) chunks++; } return { cam: c.toArray().map(v => +v.toFixed(1)), roof: w.roofAt(c.x, c.z), light: w.getLight(Math.floor(c.x), c.y, Math.floor(c.z)), deepShown: w.deepShown, deepChunks: deep, chunks, state: G.state, regions: w.sreg.size, regionMeshes: [...w.sreg.values()].filter(r => r.mesh).length, veh: VEH.list.map(v => v.type + ':' + v.meshes.length).join(' ') }`)));
  await check();
};
