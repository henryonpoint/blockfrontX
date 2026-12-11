import { startCreative } from './_start.mjs';
// Build and Battle: build phase (AI work parties, prefabs, the line), then the battle phase.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/gp_buildbattle.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await page.goto(url(process.env.Q || 'test=1&preset=low&play=survival&match=buildbattle&buildtime=90&seed=4242')); await ready();
  await page.waitForFunction(() => window.BuildBattle && BuildBattle.active, null, { timeout: 240000 });
  try { await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; return G.world.isLoaded(Math.floor(p.pos.x), Math.floor(p.pos.z)) && G.world.missing < 12; }, null, { timeout: 200000 }); } catch (e) { console.log('chunks still loading', await run('return G.world.missing')); }
  const stat = `const BB = A.BuildBattle, Bt = A.Battle, S = A.Soldiers;
    const edits = BX.edit.log.filter(e => e.c === 'buildbattle').length;
    const sides = S.list.filter(s => s.battle && !s.dead).map(s => Math.sign(BB.side(s.pos)) * (s.team === 1 ? -1 : 1));
    return { t: +BX.simTime.toFixed(0), phase: BB.phase, left: +BB.timeLeft.toFixed(0), spent: BB.spent, edits, wrongSide: sides.filter(x => x < 0).length,
      jobs: [1, 2].map(t => BB.jobs ? BB.jobs[t].filter(j => j.done).length + '/' + BB.jobs[t].length : '-'), mode: G.player.mode, hot: G.player.inventory.slots.slice(0, 9).map(s => s && s.k).join(','),
      tk: [Bt.teams[1].tickets, Bt.teams[2].tickets], k: [Bt.teams[1].kills, Bt.teams[2].kills], pts: Bt.points.map(p => p.name + p.owner).join(' '), err: window.__lastError ? String(window.__lastError).slice(0, 300) : null };`;
  console.log('start', JSON.stringify(await run(stat)));
  // the player stamps each prefab on their own half, in a row facing the enemy
  console.log('stamps', JSON.stringify(await run(`const BB = A.BuildBattle, p = G.player, n = BB.n; const out = {};
    const keys = Object.keys(BB.PREFABS); keys.forEach((k, i) => { const u = (i - 2) * 9; const x = BB.mid.x - n.x * 22 - n.z * u, z = BB.mid.z - n.z * 22 + n.x * u; out[k] = BB.stamp(k, x, z, BB.dir, 1, { refY: p.pos.y }); });
    // a stamp on the enemy half through the player path is refused
    const ops = BB.plan('sandwall', BB.mid.x + n.x * 10, BB.mid.z + n.z * 10, 0, p.pos.y); out.enemyHalfOwn = ops.every(o => BB._mine(o.x + 0.5, o.z + 0.5, 1));
    return out;`)));
  // crossing: put the player over the line and step; they must end on their side
  console.log('cross', JSON.stringify(await run(`const BB = A.BuildBattle, p = G.player; p.pos.x = BB.mid.x + BB.n.x * 5; p.pos.z = BB.mid.z + BB.n.z * 5; BX.simulate(0.2); return +BB.side(p.pos).toFixed(2);`)));
  for (let i = 0; i < 3; i++) { console.log(JSON.stringify(await run(`BX.simulate(25); ` + stat))); await check(); }
  // look at a team 2 bunker or wall from the side for a picture (before the battle starts)
  await run(`const BB = A.BuildBattle, p = G.player; const j = BB.jobs[1].find(j => j.done && (j.key === 'bunker' || j.key === 'sandwall')) || BB.jobs[1][0]; p.flying = true; p.pos.set(j.x - BB.n.x * 9 + 5, p.pos.y, j.z - BB.n.z * 9 + 5); p.pos.y = BB.ground(Math.floor(p.pos.x), Math.floor(p.pos.z), p.pos.y) + 3; p.yaw = Math.atan2(-(j.x - p.pos.x), -(j.z - p.pos.z)); p.pitch = -0.25; p.selected = 7; p.inventory.version++; return 1`);
  await page.waitForTimeout(6000);
  await shot('bb_fort');
  console.log(JSON.stringify(await run(`BX.simulate(20); ` + stat)));
  for (let i = 0; i < 3; i++) { console.log(JSON.stringify(await run(`BX.simulate(30); ` + stat))); await check(); }
  console.log('blast', JSON.stringify(await run(`const BB = A.BuildBattle; const j = BB.jobs[2].find(j => j.done); if (!j) return null; const before = BX.edit.seq; BX.explode(G.player.pos.clone().set(j.x, BB.ground(Math.floor(j.x), Math.floor(j.z), G.player.pos.y) + 1, j.z), 2.2, null, {}); return BX.edit.seq - before;`)));
  await check();
};
