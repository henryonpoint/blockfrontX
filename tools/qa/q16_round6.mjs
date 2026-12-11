// QA round 6: Build and Battle prefab placing by right click (stepped), no starter depot in modes, then edits and a
// blast inside merged render regions near and far from the player. Env PART (bb | regions)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const part = process.env.PART || 'bb';
  if (part === 'bb') {
    await page.goto(url('test=1&preset=low&play=survival&seed=qa77&area=ironcoast&match=buildbattle')); await ready();
    await page.waitForFunction(() => window.BuildBattle && BuildBattle.active && BuildBattle.phase === 'build' && window.__ashlar.Game.state === 'playing', null, { timeout: 240000 });
    await sleep(6000);
    console.log('vehicles', await run(`return VEH.list.map(v => v.type + (v.team ? '/' + v.team : '')).join(',')`));
    const res = await run(`const p = G.player, BB = BuildBattle; const i = p.inventory.slots.findIndex(s => s && s.k === 'bb_sandwall'); p.selected = i;
      const out = [];
      for (let k = 0; k < 6; k++) {
        p.yaw = p.camYaw = Math.atan2(-(BB.mid.x - p.pos.x), -(BB.mid.z - p.pos.z)) + Math.PI + (k - 2.5) * 0.4; p.pitch = p.camPitch = -0.55;
        BX.simulate(0.2); BB._aimC = null; const a = BB._aim();
        const e0 = BX.edit.seq, s0 = BB.spent;
        BB._rLatch = true; BB._placeCd = 0; BB.update(0.016);
        out.push({ k, aim: !!a, own: a && a.own, cost: a && a.cost, edits: BX.edit.seq - e0, spent: BB.spent - s0 });
        if (BX.edit.seq > e0) break;
      }
      return JSON.stringify(out);`);
    console.log('prefab', res);
    await sleep(3000); await shot('q16_prefab');
    console.log('banner', await run(`return Areas.bannerEl.style.top + ' ' + Areas.bannerEl.style.transform`));
  } else {
    await page.goto(url('test=1&preset=low&play=creative&seed=qa77&area=harbor')); await ready();
    await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 240000 });
    await sleep(45000);
    const st = `const w = G.world; let merged = 0, all = 0; for (const c of w.chunks.values()) { all++; if (c.region) merged++; } return { merged, all, regions: w.sreg.size };`;
    console.log('regions', JSON.stringify(await run(st)));
    // a merged chunk near the player and one far away: edit a column in each and watch the chunk leave the region and remesh
    console.log('edits', await run(`const w = G.world, p = G.player; const near = [], far = [];
      for (const c of w.chunks.values()) { if (!c.region) continue; const d = Math.hypot(c.cx * 16 + 8 - p.pos.x, c.cz * 16 + 8 - p.pos.z); (d < 40 ? near : d > 70 ? far : []).push(c); }
      const pick = (L) => L[0]; const out = {};
      for (const [name, c] of [['near', pick(near)], ['far', pick(far)]]) {
        if (!c) { out[name] = 'no merged chunk'; continue; }
        const x = c.cx * 16 + 8, z = c.cz * 16 + 8, y = w.surfaceY(x, z) + 1;
        for (let k = 0; k < 4; k++) BX.edit.set(x, y + k, z, A.B.glass || 1, 'test');
        out[name] = { chunk: c.cx + ',' + c.cz, inRegionAfterEdit: !!c.region, x, y, z };
        c._t = { x, y, z };
      }
      window.__edited = [pick(near), pick(far)].filter(Boolean); return JSON.stringify(out);`));
    await sleep(15000);
    console.log('after', await run(`return JSON.stringify(window.__edited.map(c => ({ chunk: c.cx + ',' + c.cz, region: !!c.region, meshed: c.meshed, dirty: c.dirty, pending: c.pending, block: G.world.getBlock(c._t.x, c._t.y, c._t.z) & 255, meshes: c.meshes.length, visible: c.meshes.some(m => m.visible !== false && m.parent) })))`));
    // look at the near tower of glass, then blow a crater in front of the player
    await run(`const c = window.__edited[0], p = G.player; if (c) { p.pos.set(c._t.x + 6, c._t.y + 3, c._t.z + 6); p.yaw = p.camYaw = Math.atan2(6, 6); p.pitch = p.camPitch = -0.3; p.flying = true; } return 1`);
    await sleep(9000); await shot('q16_edit_near');
    await run(`const p = G.player, d = p.lookDir(); const at = p.pos.clone().addScaledVector(d, 9); at.y = G.world.surfaceY(Math.floor(at.x), Math.floor(at.z)) + 0.5; window.__boom = at; BX.explode(at, 4, null); return 1`);
    await sleep(2500); await shot('q16_crater_1');
    await sleep(8000); await shot('q16_crater_2');
    console.log('crater', await run(`const at = window.__boom; return 'block at centre ' + (G.world.getBlock(Math.floor(at.x), Math.floor(at.y), Math.floor(at.z)) & 255) + ', edits ' + BX.edit.seq`));
  }
  await check();
};
