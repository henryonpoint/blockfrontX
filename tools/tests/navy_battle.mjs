// Naval battle test: a conquest battle in the Iron Coast and the Atoll brings fleets; ships fire, the carrier sends
// sorties, the landing craft carries a wave of soldiers to the beach.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/navy_battle.mjs --w 480 --h 270
import { startCreative } from './_start.mjs';
export default async ({ page, url, ready, run, logs }) => {
  for (const area of (process.env.AREAS || 'ironcoast,atoll,harbor').split(',')) {
    await startCreative({ page, url, ready }, `test=1&preset=low&play=creative&area=${area}&seed=4242`);
    // the waterfront: dry land a few metres above the sea next to water deep enough for ships (world generator)
    const front = await run(`const g = G.world.gen, P = G.player; let best = null;
      for (let r = 0; r < 900 && !best; r += 16) for (let i = 0; i < Math.max(8, r / 5); i++) { const a = i / Math.max(8, r / 5) * 6.283, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
        const h = g.column(x, z, {}).h; if (h < 73 || h > 80) continue;
        for (const [dx, dz] of [[40, 0], [-40, 0], [0, 40], [0, -40]]) { let deep = true; for (let k = 1; k <= 3; k++) if (g.column(x + dx * k, z + dz * k, {}).h > 66) { deep = false; break; } if (deep) { best = [x, z, h]; break; } } if (best) break; }
      if (!best) return null; P.pos.set(best[0], best[2] + 2, best[1]); P.vel.set(0, 0, 0); return best;`);
    console.log(area, 'waterfront', JSON.stringify(front));
    await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; return G.world.isLoaded(Math.floor(p.pos.x) + 100, Math.floor(p.pos.z)) && G.world.isLoaded(Math.floor(p.pos.x) - 100, Math.floor(p.pos.z)) && G.world.isLoaded(Math.floor(p.pos.x), Math.floor(p.pos.z) + 100) && G.world.isLoaded(Math.floor(p.pos.x), Math.floor(p.pos.z) - 100) && G.world.missing < 6; }, null, { timeout: 240000 }).catch(() => console.log('waterfront chunks slow'));
    const moor = await run(`for (const o of [...VEH.list]) VEH.remove(o); const n = Navy.moor('${area}'); const kinds = VEH.list.map((v) => v.def.key); for (const o of [...VEH.list]) VEH.remove(o); return { n, kinds };`);
    console.log(area, 'moored', JSON.stringify(moor));
    if (area === 'harbor') continue;
    const r = await run(`G.__render = G.render; G.render = () => {}; if (A.Creatures) A.Creatures.enabled = false;
      Battle.start('conquest'); let shells = 0; const of = VEH.fire; VEH.fire = function (kind, pos, vel, src) { if (src && src.nav) shells++; return of.apply(this, arguments); };
      const modes = []; let maxAboard = 0, unloaded = 0, maxPlanes = 0;
      for (let i = 0; i < 30 * 90; i++) { BX.simulate(1 / 30); if (i % 300 === 0) { const l = Navy.ships.find((s) => s.nav && s.nav.kind === 'tanklander'); if (l) modes.push(l.nav.mode); }
        const l = Navy.ships.find((s) => s.nav && s.nav.kind === 'tanklander'); if (l) { const a = l.seats.filter((s) => s.occupant && s.occupant.navyRide).length; if (a < maxAboard && l.nav.mode === 'unload') unloaded += maxAboard - a; maxAboard = l.nav.mode === 'unload' ? a : Math.max(maxAboard, a); }
        maxPlanes = Math.max(maxPlanes, Navy.planes.length); if (i === 30 * 20 && (!Navy.ships.length)) break; }
      VEH.fire = of;
      const ships = Navy.ships.map((s) => s.def.key + ' t' + s.nav.team + ' ' + (s.dead ? 'dead' : Math.round(s.health)) + (s.nav.mode !== 'station' ? ' ' + s.nav.mode : ''));
      const res = { ships, shells, modes, maxPlanes, unloaded, soldiers: Soldiers.list.filter((s) => s.battle && !s.dead).length };
      Battle.stop(true); BX.simulate(0.2); res.afterStop = Navy.ships.length; return res;`);
    console.log(area, JSON.stringify(r));
    const ok = (n, c, i) => console.log((c ? 'PASS ' : 'FAIL ') + area + ': ' + n + '  ' + (i || ''));
    ok('fleets spawn for both sides', r.ships.some((s) => / t1/.test(s)) && r.ships.some((s) => / t2/.test(s)), r.ships.join(', '));
    ok('ships fire', r.shells > 5, 'shells ' + r.shells);
    ok('fleets leave with the battle', r.afterStop === 0, 'left ' + r.afterStop);
  }
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  console.log(errs.length ? 'ERRORS ' + errs.slice(0, 4).join(' | ') : 'no page errors');
};
