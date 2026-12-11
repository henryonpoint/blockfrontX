// Designed Conquest grounds: boots into an area (Q=...&area=atoll), then starts a battle on every designed ground
// with Areas.battleAt and reports where the bases and flags landed against the design (distance, height, water).
export default async ({ page, url, ready, run, check }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 240000 });
  const n = await run(`return Areas.battleSpaces().length;`);
  console.log('area', await run(`return Areas.current();`), 'grounds', n);
  for (let k = 0; k < n; k++) {
    const r = await run(`
      if (Battle.active) Battle.stop(true);
      const ok = await Areas.battleAt(${k}, 'conquest');
      const b = Areas.battleSpaces()[${k}], w = G.world;
      const near = (p, q) => Math.round(Math.hypot(p.x - q[0], p.z - q[1]));
      const wet = (p) => w.getId(Math.floor(p.x), Math.floor(p.y) - 1, Math.floor(p.z)) === A.B.water || w.getId(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) === A.B.water;
      return JSON.stringify({ k: ${k}, name: b.name, ok, ground: Battle.ground0 || null,
        bases: [1, 2].map((t, i) => ({ off: near(Battle.bases[t], b.bases[i]), y: Math.round(Battle.bases[t].y), wet: wet(Battle.bases[t]) })),
        points: Battle.points.filter((p) => !p.hidden).map((p) => { const d = Math.min(...b.points.map((q) => near(p.pos, q))); return { n: p.name, off: d, y: Math.round(p.pos.y), wet: wet(p.pos) }; }),
        soldiers: Battle.squads ? Battle.squads.reduce((s, q) => s + (q.members ? q.members.length : 0), 0) : null, err: window.__lastError || null });`);
    console.log(r);
  }
  await run(`if (Battle.active) Battle.stop(true);`);
  await check();
};
