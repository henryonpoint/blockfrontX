// Naval screenshots: each vessel from the side, the view from the deck and from the bridge, a fighter leaving the
// carrier; draw calls and triangles with the fleet in view. Shots go to shots/navy_*.png
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/navy_shots.mjs --w 640 --h 360
import { startCreative } from './_start.mjs';
export default async ({ page, url, ready, run, shot, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=atoll&seed=4242');
  const sea = await run(`const g = G.world.gen, P = G.player; let best = null;
    for (let r = 0; r < 1600 && !best; r += 24) for (let i = 0; i < Math.max(8, r / 6); i++) { const a = i / Math.max(8, r / 6) * 6.283, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r; let ok = true; for (const [dx, dz] of [[0, 0], [90, 0], [-90, 0], [0, 90], [0, -90], [60, 60], [-60, -60]]) if (g.column(x + dx, z + dz, {}).h > 65) { ok = false; break; } if (ok) { best = [x, z]; break; } }
    if (!best) return null; P.flying = true; P.pos.set(best[0], 86, best[1]); P.vel.set(0, 0, 0); P.yaw = 0; return best;`);
  console.log('ocean', JSON.stringify(sea));
  await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; return G.world.isLoaded(Math.floor(p.pos.x) + 80, Math.floor(p.pos.z)) && G.world.isLoaded(Math.floor(p.pos.x) - 80, Math.floor(p.pos.z)) && G.world.missing < 6; }, null, { timeout: 240000 }).catch(() => console.log('ocean chunks slow'));
  await run(`if (A.Creatures) A.Creatures.enabled = false; G.__render = G.render; G.render = () => {};
    window.__frames = (n, lock) => { for (let i = 0; i < n; i++) { if (lock) { const c = A.Pipeline.camera; c.position.copy(lock.p); c.lookAt(lock.t); c.fov = lock.fov || 50; c.updateProjectionMatrix(); c.updateMatrixWorld(); } G.__render(0.016); } };
    window.__st = (n) => { for (let i = 0; i < n; i++) BX.simulate(1 / 30); };
    window.__side = (v, side, dist, h, fov, along) => { const bb = v.model.bbox; const c = v.toWorld(new A.THREE.Vector3(0, (bb.mn.y + bb.mx.y) * 0.4, (bb.mn.z + bb.mx.z) / 2 + (along || 0))); const r = v.right(new A.THREE.Vector3()).multiplyScalar(side * dist); const f = v.fwd(new A.THREE.Vector3()).multiplyScalar(-dist * 0.35); return { p: c.clone().add(r).add(f).add(new A.THREE.Vector3(0, h, 0)), t: c, fov: fov || 45 }; };
    window.__info = (lock) => { A.renderer.info.reset(); __frames(1, lock); return { calls: A.renderer.info.render.calls, tris: A.renderer.info.render.triangles }; };
    window.__eye = (P) => { const p = P.pos.clone().add(new A.THREE.Vector3(0, 1.62, 0)); const d = new A.THREE.Vector3(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)); return { p, t: p.clone().add(d), fov: 75 }; };
    const P = G.player; window.__view0 = { p: P.pos.clone().add(new A.THREE.Vector3(-60, 10, -60)), t: P.pos.clone().add(new A.THREE.Vector3(0, -8, -20)), fov: 50 };
    A.Pipeline.dirtyHistory = true; __frames(4, __view0); return __info(__view0);`).then((s) => console.log('render empty sea', JSON.stringify(s)));
  // spawn the fleet, side by side
  const spawned = await run(`const out = [];
    for (const k of ['carrier', 'battleship', 'cruiser', 'ptboat', 'tanklander']) { const m = VEH.cheatSpawn(k); out.push(k + ': ' + m); }
    __st(120); const c = VEH.list.find((o) => o.def.key === 'carrier'); if (c) { VEH.carrierPlane(c, 'fighter', -4, 32); VEH.carrierPlane(c, 'divebomber', 4.5, 44); __st(30); }
    const fp = A.Effects.parts.slice(-3).map((p) => p.c.map((x) => +x.toFixed(3))); out.push('foam sample ' + JSON.stringify(fp) + ' sh ' + JSON.stringify(A.U.uSH.value[0]) + ' light ' + JSON.stringify(VEH.list[0].look.light));
    const dark = A.Effects.parts.filter((p) => p.c && p.c[0] + p.c[1] + p.c[2] < 0.08); out.push('dark particles ' + dark.length + ' of ' + A.Effects.parts.length + ' ' + JSON.stringify(dark.slice(0, 3).map((p) => ({ type: p.type, s: p.s, life: p.life, g: p.g, a: p.a, c: p.c.map((x) => +x.toFixed(3)), y: +p.p.y.toFixed(1) }))));
    out.push('render fleet in view ' + JSON.stringify(__info(__view0))); return out;`);
  console.log(spawned.join('\n'));
  const S = async (name, js) => { await run(js); await shot('navy_' + name); };
  for (const [k, dist, h, fov] of [['battleship', 72, 9, 45], ['carrier', 92, 16, 45], ['cruiser', 52, 7, 45], ['ptboat', 18, 3, 45], ['tanklander', 28, 5, 45]]) {
    await S(k + '_side', `const v = VEH.list.find((o) => o.def.key === '${k}'); if (!v) return; A.Pipeline.dirtyHistory = true; __frames(6, __side(v, 1, ${dist}, ${h}, ${fov}));`);
  }
  for (const [k, dist, h] of [['battleship', 60, 14], ['carrier', 80, 24], ['tanklander', 24, 7]]) {
    await S(k + '_bow', `const v = VEH.list.find((o) => o.def.key === '${k}'); if (!v) return; const L = __side(v, -1, ${dist}, ${h}, 50, -v.model.bbox.mx.z * 0.9); L.p.add(v.fwd(new A.THREE.Vector3()).multiplyScalar(${dist} * 0.9)); A.Pipeline.dirtyHistory = true; __frames(6, L);`);
  }
  console.log('render battleship close', JSON.stringify(await run(`const v = VEH.list.find((o) => o.def.key === 'battleship'); return __info(__side(v, 1, 72, 9, 45));`)));
  console.log('render battleship far', JSON.stringify(await run(`const v = VEH.list.find((o) => o.def.key === 'battleship'); return __info(__side(v, 1, 320, 30, 45));`)));
  // walking on the battleship deck: the player's own view toward the bow
  await S('battleship_deck', `const v = VEH.list.find((o) => o.def.key === 'battleship'); const P = G.player; P.flying = false; P.pos.copy(v.toWorld(new A.THREE.Vector3(-1.8, 6.5, -11.5))); P.vel.set(0, 0, 0); P.yaw = v.yaw + 0.15; P.pitch = 0.02;
    for (let i = 0; i < 20; i++) { P.update(1 / 30, G); BX.simulate(1 / 30); }
    A.Pipeline.dirtyHistory = true; __frames(6, __eye(P));`);
  await S('carrier_deck', `const v = VEH.list.find((o) => o.def.key === 'carrier'); if (!v) return; const P = G.player; P.flying = false; P.pos.copy(v.toWorld(new A.THREE.Vector3(-6, 11.4, 52))); P.vel.set(0, 0, 0); P.yaw = v.yaw; P.pitch = -0.05;
    for (let i = 0; i < 20; i++) { P.update(1 / 30, G); BX.simulate(1 / 30); }
    A.Pipeline.dirtyHistory = true; __frames(6, __eye(P));`);
  // bridge and helm views (cockpit view)
  for (const k of ['battleship', 'carrier', 'cruiser', 'ptboat', 'tanklander']) {
    await S(k + '_bridge', `const v = VEH.list.find((o) => o.def.key === '${k}'); if (!v) return; VEH.camMode = 'cockpit'; VEH.enter(v); VEH.aim.yaw = v.yaw; VEH.aim.pitch = -0.04;
      for (let i = 0; i < 20; i++) VEH.update(1 / 30, G); if (VEH.hintEl) VEH.hintEl.style.display = 'none';
      A.Pipeline.dirtyHistory = true; for (let i = 0; i < 6; i++) { VEH.update(1 / 60, G); G.__render(0.016); }`);
    await run(`VEH.exit(true); VEH.camMode = 'chase'; return 1`);
  }
  // a fighter leaves the carrier: two frames from the side of the bow
  await run(`const c = VEH.list.find((o) => o.def.key === 'carrier'); if (!c) return 0; window.__f = VEH.carrierLaunch(c, 'fighter'); __st(20); VEH.enter(__f); VEH.aim.yaw = __f.yaw; VEH.aim.pitch = 0.1; G.player.keys.add('ShiftLeft'); return 1`);
  for (const [n, steps] of [['takeoff_1', 45], ['takeoff_2', 45]]) {
    await S(n, `__st(${steps}); const c = VEH.list.find((o) => o.def.key === 'carrier'); const L = __side(c, -1, 70, 16, 50, -40); L.t = __f.pos.clone(); A.Pipeline.dirtyHistory = true; __frames(5, L);`);
  }
  await run(`G.player.keys.delete('ShiftLeft'); VEH.exit(true); return 1`);
  // the tank on the landing craft: how upright does it ride while the craft turns?
  console.log('tank ride', JSON.stringify(await run(`const s = VEH.list.find((o) => o.def.key === 'tanklander'); if (!s) return null;
    VEH.model('tank'); const p = s.toWorld(new A.THREE.Vector3(0, 0.45 + VEH.types.tank.spawnY + 0.1, -2)); const t = VEH.spawn('tank', [p.x, p.y, p.z], s.yaw); t.pos.copy(p); t.quat.copy(s.quat);
    const ups = []; for (let i = 0; i < 90; i++) { BX.simulate(1 / 30); if (i % 15 === 0) ups.push(+t.up().y.toFixed(2)); }
    VEH.enterAI(s, 0, 'x'); s.ai = { throttle: 0.8, steer: 0.4 }; for (let i = 0; i < 180; i++) { BX.simulate(1 / 30); if (i % 30 === 0) ups.push(+t.up().y.toFixed(2) + '/' + (t._deck === s ? 'd' : '-') + '/' + t.state.wheels.filter((w) => w.contact).length); }
    return ups;`)));
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
};
