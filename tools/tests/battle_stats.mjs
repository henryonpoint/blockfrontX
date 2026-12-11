import { startCreative } from './_start.mjs';
// Draw calls and triangles in a conquest battle (OLD=1 also measures frontlines_old.html first), plus a battle sanity run.
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const q = 'test=1&preset=low&play=survival&match=conquest&seed=4242';
  const one = async (u, label) => {
    await startCreative({ page, url: u, ready }, q);
    await page.waitForFunction(() => window.Battle && Battle.active, null, { timeout: 60000 });
    await run(`G.player.mode = 'creative'; BX.simulate(25); return 1`);
    // look across the field toward the enemy base
    await run(`const p = G.player, b = A.Battle.bases[2]; p.flying = true; p.pos.y += 6; p.yaw = Math.atan2(-(b.x - p.pos.x), -(b.z - p.pos.z)); p.pitch = -0.12; return 1`);
    await page.waitForTimeout(9000);
    const s = await run(`const st = window.__stats(); const S = A.Soldiers; return { calls: st.calls, tris: st.tris, soldiers: S.list.filter(s => !s.dead).length, onScreen: S.list.filter(s => s.mesh.visible).length, err: window.__lastError || null }`);
    console.log(label, JSON.stringify(s));
    await check();
  };
  if (process.env.OLD) await one((qq) => url(qq).replace('frontlines.html', 'frontlines_old.html'), 'OLD');
  await one(url, 'NEW');
  await shot('bs_new');
  console.log('sim', JSON.stringify(await run(`BX.simulate(30); const Bt = A.Battle; return { tickets: [Bt.teams[1].tickets, Bt.teams[2].tickets], kills: [Bt.teams[1].kills, Bt.teams[2].kills], shots: A.Ballistics.nextId, nan: A.Soldiers.list.some(s => !isFinite(s.pos.x + s.pos.y)), err: window.__lastError || null }`)));
};
