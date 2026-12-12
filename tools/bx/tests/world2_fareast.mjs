// The Far East: boots there (Q='test=1&preset=low&play=creative&area=fareast&seed=qa77'), shots of the old town by
// day, the city from a rooftop and the scramble crossing at night with its neon, then a Conquest at the crossing.
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 240000 });
  await run(`A.UI.setHUD(false); if (BX.hud && BX.hud.root) BX.hud.root.style.display = 'none'; G.time = 10;`);
  await page.waitForTimeout(15000);
  const st = (tag) => run(`const p = G.player.pos; return JSON.stringify({ tag: '${tag}', at: Areas.current(), era: Weapons.currentEra(), pos: [p.x|0, p.y|0, p.z|0], neon: window.Neon ? Neon.tris || 0 : -1, err: window.__lastError || null, stats: window.__stats() });`);
  console.log(await st('spawn'));
  await shot('fe_spawn');
  // over to the city: the crossing at night, from the street, then from a rooftop
  const site = await run(`const s = Areas.battleSites().find((q) => q.name === 'The Neon Crossing'); return s ? s.c : null;`);
  await run(`const p = G.player; p.flying = true; p.pos.set(${site[0]} - 30, ${74 + 6}, ${site[1]} + 6); p.yaw = -1.5; p.pitch = 0.05; G.time = 22.5;`);
  await page.waitForTimeout(25000);
  console.log(await st('crossing night'));
  await shot('fe_crossing_night');
  await run(`const p = G.player; p.pos.y += 60; p.pitch = -0.35;`);
  await page.waitForTimeout(15000);
  console.log(await st('city air night'));
  await shot('fe_city_air_night');
  const r = await run(`if (Battle.active) Battle.stop(true); const k = Areas.battleSites().findIndex((q) => q.name === 'The Neon Crossing'); const ok = await Areas.battleAt(k, 'conquest'); return JSON.stringify({ ok, pts: Battle.points.length, era: Battle.era, soldiers: Battle.squads ? Battle.squads.length : 0 });`);
  console.log('battle', r);
  await page.waitForTimeout(8000);
  console.log(await st('battle'));
  await run(`if (Battle.active) Battle.stop(true);`);
  await check();
};
