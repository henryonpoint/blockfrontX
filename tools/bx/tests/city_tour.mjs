// city tour: start a Conquest battle in a city (Q sets area and match=conquest), report the layout, then street,
// rooftop and air screenshots. Env AREA_TAG names the shots.
export default async ({ page, url, ready, run, shot, check }) => {
  const tag = process.env.AREA_TAG || 'city';
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 240000 });
  await page.waitForTimeout(8000);
  console.log('battle', JSON.stringify(await run(`const B = window.Battle; const lay = Areas.battleLayout(G.player.pos, 'conquest'); return { active: B && B.active, site: lay && lay.name, points: B && B.points.map(p => [p.name, p.pos.x|0, p.pos.y|0, p.pos.z|0]), bases: B && B.bases && [1,2].map(k => [B.bases[k].x|0, B.bases[k].y|0, B.bases[k].z|0]), soldiers: window.Soldiers && Soldiers.list.length, err: window.__lastError || null };`)));
  await run(`A.UI.setHUD(false); BX.hud.root.style.display = 'none';`);
  await page.waitForTimeout(6000);
  await shot(tag + '_street');
  // a rooftop: the highest roof within 40 m
  await run(`const p = G.player, w = G.world; let best = null; for (let dx = -40; dx <= 40; dx += 4) for (let dz = -40; dz <= 40; dz += 4) { const x = Math.floor(p.pos.x + dx), z = Math.floor(p.pos.z + dz); const y = w.surfaceY(x, z); if (!best || y > best[1]) best = [x, y, z]; }
    p.flying = true; p.pos.set(best[0] + 0.5, best[1] + 1.2, best[2] + 0.5); p.vel.set(0,0,0); p.pitch = p.camPitch = -0.12; return best;`);
  await page.waitForTimeout(9000);
  await shot(tag + '_roof');
  await run(`const p = G.player; p.flying = true; p.pos.y += 90; p.pitch = p.camPitch = -0.35; p.vel.set(0,0,0);`);
  await page.waitForTimeout(12000);
  await shot(tag + '_air');
  console.log('stats', JSON.stringify(await run(`return window.__stats();`)));
  await check();
};
