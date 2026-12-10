import { startCreative } from './_start.mjs';
// Battle tuning: AI against AI Conquest, the player is a spectator (creative, so no one targets them).
// Env: AREAS=heartlands,ironcoast,dynasty  SECS=240 (simulated seconds per area)  MATCH=conquest  SEED=4242
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/gp_tune.mjs --w 960 --h 540
export default async ({ page, url, ready, run, check, logs }) => {
  const areas = (process.env.AREAS || 'heartlands').split(',');
  const secs = +(process.env.SECS || 240);
  const match = process.env.MATCH || 'conquest';
  const seed = process.env.SEED || '4242';
  const first = areas[0];
  await startCreative({ page, url, ready }, `test=1&preset=low&play=survival&seed=${seed}&area=${first}`);
  const stat = `const S = A.Soldiers, Bt = A.Battle;
    const alive = (t) => S.list.filter(s => s.team === t && !s.dead && s.battle).length;
    const modes = (t) => S.list.filter(s => s.team === t && !s.dead).reduce((m, s) => { const k = s.brain ? s.brain.mode : '-'; m[k] = (m[k] || 0) + 1; return m; }, {});
    return { t: +BX.simTime.toFixed(0), st: Bt.state, a: [alive(1), alive(2)], tk: [Bt.teams[1].tickets, Bt.teams[2].tickets], k: [Bt.teams[1].kills, Bt.teams[2].kills],
      pts: Bt.points.map(p => p.name + p.owner).join(' '), m1: modes(1), m2: modes(2), shots: A.Ballistics.nextId, err: window.__lastError ? String(window.__lastError).slice(0, 200) : null };`;
  for (const area of areas) {
    if (area !== first) {
      const ok = await run(`return await A.Areas.travel('${area}')`);
      await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; return p && G.world.isLoaded(Math.floor(p.pos.x) + 2, Math.floor(p.pos.z)) && G.world.missing < 6; }, null, { timeout: 240000 });
      console.log('travel', area, ok);
    }
    await run(`window.__shots = [0, 0]; if (!window.__fireHook) { window.__fireHook = 1; BX.on('fire', (f) => { if (f.team === 1 || f.team === 2) window.__shots[f.team - 1]++; }); } return 1`);
    const t0 = Date.now();
    console.log(area, 'start', JSON.stringify(await run(`G.player.mode = 'creative'; G.player.flying = true; A.Battle.start('${match}', { perTeam: 8 }); G.player.mode = 'creative'; ` + stat)));
    const t1 = await run(`return BX.simTime`);
    for (let s = 0; s < secs; s += 30) {
      const r = await run(`BX.simulate(30); G.player.mode = 'creative'; ` + stat);
      console.log(area, JSON.stringify(r), 'shots', JSON.stringify(await run(`return window.__shots`)));
      await check();
      if (r.st === 'ended') break;
    }
    const fin = await run(stat);
    console.log('RESULT', area, 'kills', fin.k.join(':'), 'tickets', fin.tk.join(':'), 'state', fin.st, 'winner', await run(`return A.Battle.winner || null`), 'sim', (fin.t - t1).toFixed(0), 's in', ((Date.now() - t0) / 1000).toFixed(0), 's real');
    await run(`A.Battle.stop(true); return 1`);
  }
};
