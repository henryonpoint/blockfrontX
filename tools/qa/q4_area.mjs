// QA: one area and match: battle health check, stats, and pictures. Env AREA, MATCH (conquest | tdm | sandbox), NIGHT=1
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const area = process.env.AREA || 'ironcoast', match = process.env.MATCH || 'tdm', tag = area + '_' + match;
  await page.goto(url(`test=1&preset=${process.env.PRESET || 'low'}&play=survival&seed=qa77&area=${area}&match=${match}`)); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player && window.__ashlar.Game.world.missing < 8, null, { timeout: 240000 });
  await sleep(3000);
  const stat = `const S = A.Soldiers, Bt = A.Battle; const alive = (t) => S.list.filter(s => s.team === t && !s.dead).length;
    return { area: Areas.current(), era: Bt.era, st: Bt.state, a: [alive(1), alive(2)], civ: S.list.filter(s=>s.civilian).length, tk: Bt.teams ? [Bt.teams[1].tickets, Bt.teams[2].tickets, Bt.teams[1].kills, Bt.teams[2].kills] : null, veh: VEH.list.map(v => v.type + (v.dead ? 'X' : '')).join(','), nan: S.list.some(s => !isFinite(s.pos.x + s.pos.y + s.pos.z + s.yaw)) || VEH.list.some(v => !isFinite(v.pos.x + v.pos.y + v.pos.z)), parts: A.Effects.parts.length, proj: A.Ballistics.active.length, err: window.__lastError ? String(window.__lastError).slice(0, 400) : null, stats: __stats() };`;
  console.log('start', JSON.stringify(await run(stat)));
  await shot('q4_' + tag + '_spawnview');
  console.log('spawn open', await run(`const p = G.player, w = G.world; let sky = true; for (let k = 2; k < 18; k++) if (A.BLOCKS[w.getId(Math.floor(p.pos.x), Math.floor(p.pos.y) + k, Math.floor(p.pos.z))].solid) sky = false; return JSON.stringify({ pos: p.pos.toArray().map(v => +v.toFixed(1)), sky })`));
  if (match !== 'sandbox') {
    for (let i = 0; i < 3; i++) { console.log('sim', JSON.stringify(await run(`BX.simulate(8); ` + stat))); await check(); }
    // camera behind a friendly squad looking at the fight
    await run(`const S = A.Soldiers.list.filter(s => !s.dead && s.battle); const f = S.find(s => s.team === 1) || S[0], e = S.find(s => s.team === 2); const p = G.player; Cheats.flags.god = true;
      if (f && e) { const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z, d = Math.hypot(dx, dz) || 1; p.pos.set(f.pos.x - dx / d * 5, f.pos.y + 0.5, f.pos.z - dz / d * 5); p.vel.set(0,0,0); p.yaw = p.camYaw = Math.atan2(-dx, -dz); p.pitch = p.camPitch = -0.05; } return 1`);
    await sleep(6000);
    await shot('q4_' + tag + '_fight');
    console.log('fight view', JSON.stringify(await run(`return __stats()`)));
    // a soldier close up
    await run(`const s = A.Soldiers.list.find(s => !s.dead && s.battle && s.team === 2) || A.Soldiers.list[0]; const p = G.player; p.pos.set(s.pos.x + 3, s.pos.y, s.pos.z + 3); p.yaw = p.camYaw = Math.atan2(3, 3); p.pitch = p.camPitch = -0.12; s.brain = null; s.yaw = Math.atan2(3, 3) + Math.PI; return s.cls`);
    await sleep(5000);
    await shot('q4_' + tag + '_soldier');
  } else {
    if (process.env.NIGHT) await run(`G.time = 22.5; return 1`);
    await sleep(6000);
    await shot('q4_' + tag + (process.env.NIGHT ? '_night' : '_day'));
    console.log('view', JSON.stringify(await run(stat)));
  }
  await check();
};
