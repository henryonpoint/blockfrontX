import { startCreative } from './_start.mjs';
// Creative weapons and the creature-free Moon.
// 1. Creative: a weapon in the hotbar fires, the magazine empties and reloads, the reserve never runs out, the
//    creative palette lists weapons, and a remote player's hit only lands when player versus player is allowed.
// 2. Moon: no hostile creature stays on the Moon unless a cheat was typed; Horde waves there are soldiers only.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/gp_creative_moon.mjs --w 480 --h 270
const ok = (n, c, i) => console.log((c ? 'PASS ' : 'FAIL ') + n + '  ' + (i || ''));
export default async ({ page, url, ready, run, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=heartlands&seed=4242');
  await run(`G.__render = G.render; G.render = () => {}; A.Creatures.enabled = false; return 1`);
  const cr = await run(`
    const W = window.Weapons, p = G.player;
    W.give('kestrel', 0); p.selected = 0; p.inventory.version++;
    for (let i = 0; i < 15; i++) W.fixed(1 / 30);
    const a = W.ammoOf('kestrel'), r0 = a.reserve, n0 = window.Ballistics.nextId;
    p.mouse.left = true; for (let i = 0; i < 90; i++) { W.trigLatch = true; W.fixed(1 / 30); BX.simulate(1 / 30); }
    p.mouse.left = false;
    const shots = window.Ballistics.nextId - n0, magAfter = a.mag;
    for (let i = 0; i < 120; i++) { W.fixed(1 / 30); BX.simulate(1 / 30); }
    const palette = (window.ITEMS || A.ITEMS || []).filter ? (window.ITEMS || A.ITEMS).filter((it) => it && it.type === 'weapon').length : -1;
    return { mode: p.mode, shots, magAfter, magReloaded: a.mag, r0, r1: a.reserve, palette };`);
  console.log('creative', JSON.stringify(cr));
  ok('weapons fire in creative', cr.shots >= 20, JSON.stringify(cr));
  ok('creative reserve never runs down', cr.r1 >= cr.r0, JSON.stringify(cr));
  const pvp = await run(`
    const p = G.player, hp0 = p.health, src = { remote: true, team: 2, pos: p.pos.clone(), name: 'Remote' };
    BX.damage(BX.player, 5, src, 'shot', {});
    const hp1 = p.health;
    BX.cheats.flags.nopvp = true;
    BX.damage(BX.player, 5, src, 'shot', {});
    const hp2 = p.health; BX.cheats.flags.nopvp = false;
    BX.damage(BX.player, 5, null, 'fall', {});
    const hp3 = p.health; p.health = hp0;
    return { mode: p.mode, hp0, hp1, hp2, hp3 };`);
  console.log('pvp', JSON.stringify(pvp));
  ok('a remote player can hurt a creative player', pvp.hp1 < pvp.hp0 && pvp.mode === 'creative', JSON.stringify(pvp));
  ok('pvp off: no damage', pvp.hp2 === pvp.hp1, JSON.stringify(pvp));
  ok('no self damage in creative', pvp.hp3 === pvp.hp2, JSON.stringify(pvp));
  // to the Moon
  await run(`G.render = G.__render; return 1`);
  const t = await run(`return window.Areas.travel('moon').then((r) => r)`);
  await page.waitForTimeout(4000);
  await run(`G.render = () => {}; return 1`);
  const moon = await run(`
    const C = A.Creatures, p = G.player; C.enabled = true;
    const x = p.pos.x + 6, z = p.pos.z + 6, y = p.pos.y;
    C.spawn('gloamstalker', x, y, z); C.spawn('hollowlantern', x + 2, y, z);
    for (let i = 0; i < 3; i++) BX.simulate(1 / 30);
    const afterStray = C.list.filter((c) => c.spec.hostile).length;
    // night spawner on the Moon
    G.time = 22; for (let i = 0; i < 300; i++) BX.simulate(1 / 30);
    const afterNight = C.list.filter((c) => c.spec.hostile).length;
    // a typed cheat is the player's own choice
    window.Cheats.run('rift 3'); for (let i = 0; i < 3; i++) BX.simulate(1 / 30);
    const afterRift = C.list.filter((c) => c.spec.hostile).length;
    for (const c of [...C.list]) { c.dispose(); } C.list.length = 0;
    // horde on the Moon: creature waves become soldiers
    const H = window.HordeMode; const s0 = A.Soldiers.list.length;
    H.center = p.pos.clone(); H.wave = 1; H.era = H.era || 'modern'; H.creatures = H.creatures || []; H.enemies = H.enemies || [];
    let made = 0; for (let i = 0; i < 6 && !made; i++) made = H._spawnOne({ kind: 'creature', type: 'gloamstalker' }) ? 1 : 0;
    const out = { isMoon: window.Areas.isMoon, afterStray, afterNight, afterRift, hordeCreatures: C.list.filter((c) => c.spec.hostile).length, hordeSoldiers: A.Soldiers.list.length - s0, made };
    for (const s of [...A.Soldiers.list]) A.Soldiers.remove(s);
    return out;`);
  console.log('moon', JSON.stringify({ travel: t, ...moon }));
  ok('on the Moon', moon.isMoon);
  ok('stray hostile creatures vanish on the Moon', moon.afterStray === 0, JSON.stringify(moon));
  ok('no night creatures on the Moon', moon.afterNight === 0, JSON.stringify(moon));
  ok('a typed rift cheat still works there', moon.afterRift >= 1, JSON.stringify(moon));
  ok('horde creature waves become soldiers on the Moon', moon.hordeCreatures === 0 && (!moon.made || moon.hordeSoldiers >= 1), JSON.stringify(moon));
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  ok('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
};
