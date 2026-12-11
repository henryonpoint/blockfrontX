// QA: AI against AI team deathmatch balance in one area, several rounds with the bases turned. Env AREA, ROUNDS, SECS
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const area = process.env.AREA || 'dynasty', rounds = +(process.env.ROUNDS || 4), secs = +(process.env.SECS || 90), match = process.env.MATCH || 'tdm';
  await page.goto(url(`test=1&preset=low&play=survival&seed=qa77&area=${area}`)); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player && window.__ashlar.Game.world.missing < 8, null, { timeout: 240000 });
  for (let r = 0; r < rounds; r++) {
    const res = await run(`const p = G.player; p.yaw = p.camYaw = ${r} * Math.PI / 2; Battle.start('${match}', { noVehicles: false }); p.mode = 'creative'; p.flying = true; p.pos.y += 30;
      const t0 = performance.now(); let first = null, contactT = null, killT = null;
      for (let i = 0; i < ${secs} / 2.5; i++) { BX.simulate(2.5); if (contactT === null && A.Soldiers.list.some(s => s.brain && s.brain.mode === 'fight')) contactT = (i + 1) * 2.5; if (killT === null && Battle.teams[1].kills + Battle.teams[2].kills > 0) killT = (i + 1) * 2.5; if (!first && (Battle.teams[1].kills + Battle.teams[2].kills) >= 6) first = [Battle.teams[1].kills, Battle.teams[2].kills]; if (Battle.state === 'ended') break; }
      const T = Battle.teams, S = A.Soldiers.list.filter(s => s.battle);
      const byCls = {}; for (const s of S) { const k = s.team + s.cls; byCls[k] = (byCls[k] || 0) + s.kills; }
      const cen = (t) => { const L = S.filter(s => s.team === t && !s.dead); return L.reduce((a, s) => [a[0] + s.pos.x / L.length, a[1] + s.pos.z / L.length], [0, 0]); }; const c1 = cen(1), c2 = cen(2);
      const modes = S.reduce((m, s) => { const k = s.brain ? s.brain.mode : '-'; m[k] = (m[k] || 0) + 1; return m; }, {});
      const out = { r: ${r}, contactT, killT, gap: Math.round(Math.hypot(c1[0] - c2[0], c1[1] - c2[1])), modes, era: Battle.era, kills: [T[1].kills, T[2].kills], first6: first, alive: [S.filter(s => s.team === 1 && !s.dead).length, S.filter(s => s.team === 2 && !s.dead).length], state: Battle.state, winner: Battle.winner || 0, byCls, ms: Math.round(performance.now() - t0), err: window.__lastError && String(window.__lastError).slice(0, 200) };
      Battle.stop(true); return JSON.stringify(out);`);
    console.log(area, res);
    await check();
  }
};
