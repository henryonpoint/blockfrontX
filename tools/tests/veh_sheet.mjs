// Vehicle contact sheet shots: for each type a clean three quarter exterior (all page UI hidden) and the
// cockpit view of every seat. Saves shots/vs_<type>_ext.png, shots/vs_<type>_s<N>.png.
// Usage: TYPES=jeep,tank flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/veh_sheet.mjs --w 400 --h 225
// Env SEATS=0 skips the seat views, SIDE=1 adds a side view.
import { startCreative } from './_start.mjs';
export default async ({ page, url, ready, run, shot, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=heartlands&seed=4242');
  await run(`G.__render = G.render; G.render = () => {}; if (A.Creatures) A.Creatures.enabled = false; G.hideHud = true;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas):not(:has(canvas)) { visibility: hidden !important } #ui, #ui * { visibility: hidden !important }'; document.head.appendChild(st);
    window.__frames = (n, lock) => { for (let i = 0; i < n; i++) { if (lock) { const c = A.Pipeline.camera; c.position.copy(lock.p); c.lookAt(lock.t); c.fov = lock.fov || 50; c.updateProjectionMatrix(); c.updateMatrixWorld(); } G.__render(0.016); } };
    const P = G.player, w = G.world, B = A.B, bx = Math.floor(P.pos.x), bz = Math.floor(P.pos.z); let top = 0;
    for (let x = bx - 30; x <= bx + 30; x += 6) for (let z = bz - 30; z <= bz + 30; z += 6) top = Math.max(top, w.surfaceY(x, z));
    for (let x = bx - 34; x <= bx + 34; x++) for (let z = bz - 34; z <= bz + 34; z++) { w.setBlock(x, top + 1, z, B.stone); for (let k = 2; k < 30; k++) w.setBlock(x, top + k, z, 0); }
    window.__P0 = { x: bx + 0.5, y: top + 2.1, z: bz + 0.5 }; P.pos.set(bx + 0.5, top + 2.1, bz + 0.5); P.vel.set(0, 0, 0); return top`);
  for (let i = 0; i < 20; i++) await run(`G.world.update ? 0 : 0; for (let k = 0; k < 3; k++) BX.simulate(1 / 30); return 1`);
  if (process.env.WATER) {
    // boats: stand on a shore next to deep water (found with the world generator) and float the boat out there
    const best = await run(`const g = G.world.gen, P = G.player; let best = null;
      for (let r = 0; r < 1200 && !best; r += 16) for (let i = 0; i < Math.max(8, r / 5); i++) { const a = i / Math.max(8, r / 5) * 6.283, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
        const h = g.column(x, z, {}).h; if (h < 64 || h > 80) continue;
        for (const [dx, dz] of [[40, 0], [-40, 0], [0, 40], [0, -40]]) { let deep = true; for (let k = 1; k <= 4; k++) if (g.column(x + dx * k, z + dz * k, {}).h > 58) { deep = false; break; } if (deep) { best = [x, z, h, dx / 40, dz / 40]; break; } } if (best) break; }
      if (best) { P.pos.set(best[0], best[2] + 2, best[1]); window.__shore = best; } return best;`);
    console.log('shore', JSON.stringify(best));
    await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; for (const [dx, dz] of [[90, 0], [-90, 0], [0, 90], [0, -90]]) if (!G.world.isLoaded(Math.floor(p.pos.x) + dx, Math.floor(p.pos.z) + dz)) return false; return G.world.missing < 6; }, null, { timeout: 300000 }).catch(() => console.log('shore chunks slow'));
  }
  const types = (process.env.TYPES || 'jeep').split(',');
  for (const t of types) {
    const r = await run(`if (VEH.seated) VEH.exit(true); for (const o of [...VEH.list]) VEH.remove(o); const P = G.player; P.flying = false; if (!window.__shore) P.pos.set(__P0.x, __P0.y, __P0.z);
      if (!VEH.types['${t}']) return 'no type';
      const S = window.__shore, bigShip = /battleship|cruiser|carrier|destroyer|tanklander/.test('${t}'), off = bigShip ? 110 : 35;
      const v = S ? VEH.spawn('${t}', [S[0] + S[3] * off, 66, S[1] + S[4] * off], Math.atan2(-S[3], -S[4]) + 0.6) : VEH.spawn('${t}', [__P0.x, __P0.y + 1.5, __P0.z - 12], 0.6);
      if (S) { P.pos.set(S[0] + S[3] * (off - 12), 70, S[1] + S[4] * (off - 12)); P.flying = true; } if (!v) return 'spawn failed';
      for (let i = 0; i < (window.__shore ? 120 : 30); i++) BX.simulate(1 / 30);
      v.vel.set(0, 0, 0); v.angVel.set(0, 0, 0);
      const bb = v.model.bbox, L = Math.max(bb.mx.z - bb.mn.z, bb.mx.x - bb.mn.x, 2.5), T = A.THREE;
      const c = v.toWorld(new T.Vector3((bb.mn.x + bb.mx.x) / 2, (bb.mn.y + bb.mx.y) * 0.45, (bb.mn.z + bb.mx.z) / 2));
      const d = (L * 0.95 + 2) * ${+process.env.CLOSE || 1}, p = c.clone().add(v.right(new T.Vector3()).multiplyScalar(d * 0.72)).add(v.fwd(new T.Vector3()).multiplyScalar(d * 0.6)).add(new T.Vector3(0, L * 0.22 + 0.8, 0));
      window.__shotSide = () => { const q = c.clone().add(v.right(new T.Vector3()).multiplyScalar(d * 0.95)).add(new T.Vector3(0, L * 0.06 + 0.4, 0)); A.Pipeline.dirtyHistory = true; __frames(5, { p: q, t: c, fov: 40 }); };
      A.Pipeline.dirtyHistory = true; __frames(5, { p, t: c, fov: 40 }); let tris = 0, draws = 0; v.root.traverse((o) => { if (o.isMesh && o.visible) { draws++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } });
      let lod = 0; for (const m of v.meshes) { const g = m.userData.lod; if (g) lod += (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); }
      window.__perf = '${t} draws ' + draws + ' tris ' + Math.round(tris) + ' lodTris ' + Math.round(lod);
      return 'ok:' + v.seats.length;`);
    if (!String(r).startsWith('ok')) { console.log(t, 'skip:', r); continue; }
    await shot('vs_' + t + '_ext'); console.log('PERF', await run(`return window.__perf`));
    if (process.env.SIDE) { await run(`__shotSide(); return 1`); await shot('vs_' + t + '_side'); }
    const n = Math.min(+String(r).split(':')[1] || 1, +(process.env.MAXSEATS || 4)); const seatAll = +String(r).split(':')[1] || 1, seatList = process.env.SEATLIST ? process.env.SEATLIST.split(',').map(Number).filter((k) => k < seatAll) : [...Array(n).keys()];
    if (process.env.SEATS !== '0') for (const s of seatList) {
      const ok = await run(`const v = VEH.list.find((o) => o.def.key === '${t}'); VEH.camMode = 'cockpit'; if (!VEH.seated) VEH.enter(v, ${s}); else VEH.switchSeat(${s}); if (!VEH.seated || VEH.seated.seat !== v.seats[${s}]) { VEH.exit(true); VEH.enter(v, ${s}); }
        if (!VEH.seated || VEH.seated.v !== v) return 'no seat'; VEH.aim.yaw = v.yaw; VEH.aim.pitch = -0.04;
        for (let i = 0; i < 24; i++) VEH.update(1 / 30, G); v.vel.set(0, 0, 0);
        A.Pipeline.dirtyHistory = true; for (let i = 0; i < 5; i++) { VEH.update(1 / 60, G); G.__render(0.016); }
        const c = A.Pipeline.camera, T = A.THREE, l = c.position.clone().sub(v.pos).applyQuaternion(v.quat.clone().invert()), f = new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion).applyQuaternion(v.quat.clone().invert());
        window.__seatInfo = 'eye ' + l.toArray().map((x) => x.toFixed(2)) + ' look ' + f.toArray().map((x) => x.toFixed(2)) + ' fov ' + c.fov.toFixed(0) + ' clip ' + (v.look.clip ? v.look.clip.toArray().join(',') : '-'); return 'ok'`);
      if (ok !== 'ok') { console.log(t, 'seat', s, ok); break; }
      await shot('vs_' + t + '_s' + s); console.log(t, 's' + s, await run(`return window.__seatInfo`));
    }
    await run(`if (VEH.seated) VEH.exit(true); VEH.camMode = 'chase'; return 1`);
    console.log(t, 'shot', n, 'seats');
  }
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
};
