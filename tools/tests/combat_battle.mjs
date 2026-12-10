import { startCreative } from './_start.mjs';
// Battle: conquest starts from ?match=conquest, soldiers move, shoot, capture, die and respawn, tickets fall.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/combat_battle.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=survival&match=conquest&seed=4242');
  await page.waitForFunction(() => window.Battle && Battle.active, null, { timeout: 60000 });
  await check();
  const stat = `const S = A.Soldiers, Bt = A.Battle;
    const alive = (t) => S.list.filter(s => s.team === t && !s.dead).length;
    let nan = S.list.some(s => !isFinite(s.pos.x + s.pos.y + s.pos.z + s.yaw));
    return { t: +BX.simTime.toFixed(1), state: Bt.state, a1: alive(1), a2: alive(2), tickets: [Bt.teams[1].tickets, Bt.teams[2].tickets], kills: [Bt.teams[1].kills, Bt.teams[2].kills],
      pts: Bt.points.map(p => p.name + ':' + p.owner + ':' + p.progress.toFixed(2)), shots: A.Ballistics.nextId, modes: S.list.reduce((m, s) => { const k = s.brain ? s.brain.mode : '-'; m[k] = (m[k] || 0) + 1; return m; }, {}), nav: A.BX.systems.find(s => s.name === 'nav').served, nan, err: window.__lastError ? String(window.__lastError).slice(0, 300) : null, veh: window.VEH ? VEH.list.length : 0 };`;
  console.log('start', JSON.stringify(await run(`G.player.mode = 'creative'; ` + stat)));
  const p0 = await run(`return A.Soldiers.list.slice(0, 6).map(s => s.pos.toArray().map(v => +v.toFixed(1)))`);
  for (let i = 0; i < 6; i++) {
    console.log(JSON.stringify(await run(`BX.simulate(10); ` + stat)));
    await check();
  }
  const p1 = await run(`return A.Soldiers.list.slice(0, 6).map(s => s.pos.toArray().map(v => +v.toFixed(1)))`);
  console.log('moved', JSON.stringify(p0), JSON.stringify(p1));
  // look at a soldier for a picture
  await run(`const s = A.Soldiers.list.find(s => !s.dead && s.team === 2) || A.Soldiers.list[0]; const p = G.player; p.pos.set(s.pos.x + 4, s.pos.y, s.pos.z + 4); p.yaw = Math.atan2(4, 4); p.pitch = -0.1; s.brain = null; return 1`);
  await page.waitForTimeout(5000);
  await shot('b_soldier');
  await check();
};
