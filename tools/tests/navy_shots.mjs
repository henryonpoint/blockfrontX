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
    A.Pipeline.dirtyHistory = true; __frames(4); return window.__stats();`).then((s) => console.log('stats empty sea', JSON.stringify(s)));
  // spawn the fleet, side by side
  const spawned = await run(`const out = [];
    for (const k of ['battleship', 'carrier', 'cruiser', 'ptboat', 'tanklander']) { const m = VEH.cheatSpawn(k); out.push(k + ': ' + m); }
    __st(120); return out;`);
  console.log(spawned.join('\n'));
  const S = async (name, js) => { await run(js); await shot('navy_' + name); };
  for (const [k, dist, h, fov] of [['battleship', 105, 14, 45], ['carrier', 135, 22, 45], ['cruiser', 75, 10, 45], ['ptboat', 22, 4, 45], ['tanklander', 34, 6, 45]]) {
    await S(k + '_side', `const v = VEH.list.find((o) => o.def.key === '${k}'); if (!v) return; A.Pipeline.dirtyHistory = true; __frames(6, __side(v, 1, ${dist}, ${h}, ${fov}));`);
  }
  await run(`const v = VEH.list.find((o) => o.def.key === 'battleship'); A.Pipeline.dirtyHistory = true; __frames(4, __side(v, 1, 105, 14, 45)); return 1`);
  console.log('stats fleet in view', JSON.stringify(await run(`return window.__stats()`)));
  // walking on the battleship deck: the player's own view toward the bow
  await S('battleship_deck', `const v = VEH.list.find((o) => o.def.key === 'battleship'); const P = G.player; P.flying = false; P.pos.copy(v.toWorld(new A.THREE.Vector3(4.6, 4.5, 2))); P.vel.set(0, 0, 0); P.yaw = v.yaw + 0.25; P.pitch = 0.08;
    for (let i = 0; i < 20; i++) { P.update(1 / 30, G); BX.simulate(1 / 30); }
    A.Pipeline.dirtyHistory = true; for (let i = 0; i < 6; i++) { P.update(1 / 60, G); if (G.updateCamera) G.updateCamera(1 / 60); G.__render(0.016); }`);
  await S('carrier_deck', `const v = VEH.list.find((o) => o.def.key === 'carrier'); VEH.carrierPlane(v, 'fighter', -4, 32); VEH.carrierPlane(v, 'divebomber', 4.5, 44); const P = G.player; P.flying = false; P.pos.copy(v.toWorld(new A.THREE.Vector3(-6, 11.4, 52))); P.vel.set(0, 0, 0); P.yaw = v.yaw; P.pitch = -0.05;
    for (let i = 0; i < 20; i++) { P.update(1 / 30, G); BX.simulate(1 / 30); }
    A.Pipeline.dirtyHistory = true; for (let i = 0; i < 6; i++) { P.update(1 / 60, G); if (G.updateCamera) G.updateCamera(1 / 60); G.__render(0.016); }`);
  // bridge and helm views (cockpit view)
  for (const k of ['battleship', 'carrier', 'cruiser', 'ptboat', 'tanklander']) {
    await S(k + '_bridge', `const v = VEH.list.find((o) => o.def.key === '${k}'); VEH.camMode = 'cockpit'; VEH.enter(v); VEH.aim.yaw = v.yaw; VEH.aim.pitch = -0.04;
      for (let i = 0; i < 20; i++) VEH.update(1 / 30, G); if (VEH.hintEl) VEH.hintEl.style.display = 'none';
      A.Pipeline.dirtyHistory = true; for (let i = 0; i < 6; i++) { VEH.update(1 / 60, G); G.__render(0.016); }`);
    await run(`VEH.exit(true); VEH.camMode = 'chase'; return 1`);
  }
  // a fighter leaves the carrier: two frames from the side of the bow
  await run(`const c = VEH.list.find((o) => o.def.key === 'carrier'); window.__f = VEH.carrierLaunch(c, 'fighter'); __st(20); VEH.enter(__f); VEH.aim.yaw = __f.yaw; VEH.aim.pitch = 0.1; G.player.keys.add('ShiftLeft'); return 1`);
  for (const [n, steps] of [['takeoff_1', 45], ['takeoff_2', 45]]) {
    await S(n, `__st(${steps}); const c = VEH.list.find((o) => o.def.key === 'carrier'); const L = __side(c, -1, 70, 16, 50, -40); L.t = __f.pos.clone(); A.Pipeline.dirtyHistory = true; __frames(5, L);`);
  }
  await run(`G.player.keys.delete('ShiftLeft'); VEH.exit(true); return 1`);
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
};
