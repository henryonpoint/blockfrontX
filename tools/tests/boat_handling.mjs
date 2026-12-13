// Boats: the cheat panel drops a speedboat and a plank boat on nearby water (it used to throw for boats), each is
// driven at full throttle with full rudder for two and a half seconds without capsizing, and a boat turned over by hand rolls
// back upright on its own.
export default async ({ page, url, run }) => {
  await page.goto(url('test=1&preset=low&play=creative&seed=qa77&area=fareast'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 600000 });
  // out over the harbor: walk east across the city plate until the sea floor is well below sea level
  const out = await run(`
    const p = G.player, g = G.world.gen; let u = 300;
    for (; u < 900; u += 8) { const [x, z] = g.fxToWorld(u, -60); if (g.column(Math.floor(x), Math.floor(z), {}).h < 60) break; }
    const [x, z] = g.fxToWorld(u + 60, -60); p.flying = true; p.pos.set(x, 76, z); p.vel.set(0, 0, 0);
    return { u };`);
  await new Promise((r) => setTimeout(r, 60000));
  for (const type of ['speedboat', 'rowboat']) {
    Object.assign(out, await run(`
      let err = null, v = null; try { v = Cheats.dropVehicle('${type}'); } catch (e) { err = String(e); }
      if (!v) return { ['${type}']: { err: err || 'no vehicle' } };
      for (let i = 0; i < 60; i++) BX.simulate(1 / 30);
      VEH.enter(v, 0); for (let i = 0; i < 20; i++) BX.simulate(1 / 30);
      const o = v.phys.controls; v.phys.controls = (vv, c) => o.call(v.phys, vv, Object.assign({}, c, { fw: 1, st: 1 }));
      const tr = []; let minUp = 1, maxSp = 0; const y0 = v.yaw; let turned = 0, prev = v.yaw;
      const start = v.pos.clone(); for (let i = 0; i < 75; i++) { BX.simulate(1 / 30); const u = v.up(v.pos.clone()).y; minUp = Math.min(minUp, u); maxSp = Math.max(maxSp, v.vel.length()); let dy = v.yaw - prev; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI; turned += dy; prev = v.yaw; if (i % 20 === 0) tr.push([i, +u.toFixed(2), +v.yaw.toFixed(2), +v.vel.length().toFixed(1), +v.submerged.toFixed(2), +v.pos.y.toFixed(1), +(v.angVel.x).toFixed(2), +(v.angVel.z).toFixed(2)]); }
      v.phys.controls = o;
      VEH.exit(true);
      // turn it over by hand and let it be
      v.pos.copy(start); v.quat.set(Math.sin(1.5), 0, 0, Math.cos(1.5)); v.angVel.set(0, 0, 0); v.vel.set(0, 0, 0);
      const ft = []; for (let i = 0; i < 150; i++) { BX.simulate(1 / 30); if (i % 25 === 0) ft.push([i, +v.pos.y.toFixed(2), +v.up(v.pos.clone()).y.toFixed(2), v.state.inWater ? 1 : 0, +(v.state.flipT || 0).toFixed(2), G.world.getId(Math.floor(v.pos.x), Math.floor(v.pos.y), Math.floor(v.pos.z)), G.world.getId(Math.floor(v.pos.x), Math.floor(v.pos.y) - 1, Math.floor(v.pos.z))]); }
      const upAfter = v.up(v.pos.clone()).y;
      const r = { minUp: +minUp.toFixed(2), maxSpeed: +maxSp.toFixed(1), turnedRad: +turned.toFixed(1), upAfterFlip: +upAfter.toFixed(2), sub: +v.submerged.toFixed(2), tr: ft };
      VEH.remove(v);
      return { ['${type}']: r };`));
  }
  console.log(JSON.stringify(out));
  const f = [];
  for (const t of ['speedboat', 'rowboat']) { const r = out[t]; if (!r || r.err) { f.push(t + ' spawn'); continue; } if (r.minUp < 0.6) f.push(t + ' capsized'); if (Math.abs(r.turnedRad) < 0.9) f.push(t + ' turn'); if (r.upAfterFlip < 0.85) f.push(t + ' righting'); }
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS boats spawn, hold steady in hard turns and right themselves');
};
