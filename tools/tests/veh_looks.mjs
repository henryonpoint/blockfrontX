// Looks: for each type a three-quarter exterior shot and its cockpit view (HUD hidden), saved as
// shots/look_<type>_ext.png and shots/look_<type>_ck.png. TYPES=a,b,c picks the vehicles; Q picks the area.
// Usage: TYPES=jeep,buggy flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/veh_looks.mjs --w 480 --h 270
import { startCreative } from './_start.mjs';
export default async ({ page, url, ready, run, shot, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=heartlands&seed=4242');
  await run(`G.__render = G.render; G.render = () => {}; if (A.Creatures) A.Creatures.enabled = false; G.hideHud = true;
    window.__frames = (n, lock) => { for (let i = 0; i < n; i++) { if (lock) { const c = A.Pipeline.camera; c.position.copy(lock.p); c.lookAt(lock.t); c.fov = lock.fov || 50; c.updateProjectionMatrix(); c.updateMatrixWorld(); } G.__render(0.016); } };
    if (VEH.hintEl) VEH.hintEl.style.display = 'none';
    // a flat stone pad round the player, clear above, so every vehicle stands level for its portrait
    if (!/area=atoll|boats/.test(location.search)) { const P = G.player, w = G.world, B = A.B, bx = Math.floor(P.pos.x), bz = Math.floor(P.pos.z); let top = 0;
      for (let x = bx - 24; x <= bx + 24; x += 6) for (let z = bz - 24; z <= bz + 24; z += 6) top = Math.max(top, w.surfaceY(x, z));
      BX.edit.batch('pad', () => { for (let x = bx - 26; x <= bx + 26; x++) for (let z = bz - 26; z <= bz + 26; z++) { w.setBlock(x, top + 1, z, B.stone); for (let k = 2; k < 16; k++) w.setBlock(x, top + k, z, 0); } });
      P.pos.set(bx + 0.5, top + 2.1, bz + 0.5); P.vel.set(0, 0, 0); }
    return 1`);
  if (process.env.WATER) {
    // boats: stand on the shore next to deep water first (found with the world generator)
    await run(`const g = G.world.gen, P = G.player; let best = null;
      for (let r = 0; r < 900 && !best; r += 16) for (let i = 0; i < Math.max(8, r / 5); i++) { const a = i / Math.max(8, r / 5) * 6.283, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
        const h = g.column(x, z, {}).h; if (h < 73 || h > 79) continue;
        for (const [dx, dz] of [[40, 0], [-40, 0], [0, 40], [0, -40]]) { let deep = true; for (let k = 1; k <= 3; k++) if (g.column(x + dx * k, z + dz * k, {}).h > 64) { deep = false; break; } if (deep) { best = [x, z, h, dx, dz]; break; } } if (best) break; }
      if (best) { P.pos.set(best[0], best[2] + 2, best[1]); P.yaw = Math.atan2(-best[3], -best[4]); } return best;`);
    await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; for (const [dx, dz] of [[90, 0], [-90, 0], [0, 90], [0, -90]]) if (!G.world.isLoaded(Math.floor(p.pos.x) + dx, Math.floor(p.pos.z) + dz)) return false; return G.world.missing < 6; }, null, { timeout: 240000 }).catch(() => console.log('shore chunks slow'));
  }
  const types = (process.env.TYPES || 'jeep').split(',');
  for (const t of types) {
    const r = await run(`for (const o of [...VEH.list]) VEH.remove(o); const P = G.player; P.flying = false;
      const m = VEH.cheatSpawn('${t}'); const v = VEH.list.find((o) => o.def.key === '${t}'); if (!v) return m;
      for (let i = 0; i < 40; i++) BX.simulate(1 / 30);
      const bb = v.model.bbox, L = Math.max(bb.mx.z - bb.mn.z, bb.mx.x - bb.mn.x, 2.5), T = A.THREE;
      const c = v.toWorld(new T.Vector3((bb.mn.x + bb.mx.x) / 2, (bb.mn.y + bb.mx.y) * 0.45, (bb.mn.z + bb.mx.z) / 2));
      const d = L * 1.15 + 2, p = c.clone().add(v.right(new T.Vector3()).multiplyScalar(d * 0.75)).add(v.fwd(new T.Vector3()).multiplyScalar(d * 0.62)).add(new T.Vector3(0, L * 0.28 + 0.8, 0));
      A.Pipeline.dirtyHistory = true; __frames(6, { p, t: c, fov: 45 }); return 'ok';`);
    if (r !== 'ok') { console.log(t, 'skip:', r); continue; }
    await shot('look_' + t + '_ext');
    await run(`const v = VEH.list.find((o) => o.def.key === '${t}'); VEH.camMode = 'cockpit'; VEH.enter(v); VEH.aim.yaw = v.yaw; VEH.aim.pitch = -0.04;
      for (let i = 0; i < 20; i++) VEH.update(1 / 30, G); if (VEH.hintEl) VEH.hintEl.style.display = 'none';
      A.Pipeline.dirtyHistory = true; for (let i = 0; i < 6; i++) { VEH.update(1 / 60, G); G.__render(0.016); } return 1`);
    await shot('look_' + t + '_ck');
    if (t === 'jetpack') {
      // worn, seen from behind (third person)
      await run(`VEH.camMode = 'chase'; for (let i = 0; i < 20; i++) VEH.update(1 / 30, G); A.Pipeline.dirtyHistory = true; for (let i = 0; i < 6; i++) { VEH.update(1 / 60, G); G.__render(0.016); } return 1`);
      await shot('look_jetpack_worn');
    }
    await run(`VEH.exit(true); VEH.camMode = 'chase'; return 1`);
    console.log(t, 'shot');
  }
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
};
