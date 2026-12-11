import { startCreative } from './_start.mjs';
// Horde: allies, waves of creatures and Cinder Pact soldiers, build breaks, score, the round end screen.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/gp_horde.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=survival&match=horde&buildtime=8&seed=4242');
  await page.waitForFunction(() => window.HordeMode && HordeMode.active, null, { timeout: 90000 });
  const stat = `const H = window.HordeMode; return { t: +BX.simTime.toFixed(0), state: H.state, wave: H.wave, left: H.left, score: H.score, kills: H.kills, lives: H.lives,
    allies: H.allies.filter(s => !s.dead).length, cr: H.creatures.filter(c => c.state !== 'dying').length, en: H.enemies.filter(s => !s.dead).length, q: H.queue.length,
    hp: G.player.health, time: +G.time.toFixed(1), hot: G.player.inventory.slots.slice(0, 9).map(s => s && s.k).join(','), err: window.__lastError ? String(window.__lastError).slice(0, 300) : null };`;
  console.log('start', JSON.stringify(await run(stat)));
  // god mode so the run reaches later waves; the allies fight on their own
  await run(`BX.cheats.flags.god = true; return 1`);
  for (let i = 0; i < 10; i++) {
    // the creatures only chase what they can reach: step the creatures with the frame update too
    const r = await run(`for (let k = 0; k < 450; k++) { BX.simulate(1 / 30); A.Creatures.update(1 / 30, G.clock, G); } ` + stat);
    console.log(JSON.stringify(r)); await check();
  }
  await page.waitForTimeout(3000);
  await shot('horde');
  // lose: turn god off and drop to zero lives
  console.log('over', JSON.stringify(await run(`BX.cheats.flags.god = false; const H = window.HordeMode; H.lives = 1; G.player.damage(99, G, null, 'creature'); return { state: H.state, ov: !!document.querySelector('.bxb-ov'), text: (document.querySelector('.bxb-ov') || {}).innerText };`)));
  await check();
};
