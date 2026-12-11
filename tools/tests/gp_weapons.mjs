import { startCreative } from './_start.mjs';
// New weapons: every model builds, every weapon fires from the player's hands, the specials do their thing.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/gp_weapons.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=survival&area=heartlands&seed=4242');
  console.log('hotbar', JSON.stringify(await run(`return G.player.inventory.slots.slice(0, 9).map(s => s && s.k)`)));
  const NEW = ['brennick', 'ridgeline', 'tamper', 'grummet', 'coachgun', 'thudder', 'scorch', 'trenchknife', 'haftbomb', 'vigil', 'warden', 'mantis', 'hornet', 'sentinel', 'stormcrow', 'pathfinder', 'tether', 'combatknife', 'sling', 'warhatchet', 'javelin', 'firepot', 'flare', 'lancer', 'scatter'];
  console.log('build', JSON.stringify(await run(`const out = {}; for (const k of ${JSON.stringify(NEW)}) { try { window.Weapons._vm(k); out[k] = 'ok'; } catch (e) { out[k] = String(e).slice(0, 120); } } return out;`)));
  // fire each from the player's hands for a moment (Weapons.fixed is the real path), count projectiles and errors
  const res = await run(`
    const W = A.Weapons || window.Weapons, p = G.player, out = {};
    p.mode = 'survival'; BX.cheats && (BX.cheats.flags.god = true);
    for (const k of ${JSON.stringify(NEW)}) {
      try {
        W.give(k, 0); p.selected = 0; p.inventory.version++;
        const n0 = A.Ballistics ? A.Ballistics.nextId : window.Ballistics.nextId;
        for (let i = 0; i < 12; i++) W.fixed(1 / 30);
        p.mouse.left = true; for (let i = 0; i < 20; i++) { W.trigLatch = true; W.fixed(1 / 30); BX.simulate(1 / 30); }
        p.mouse.left = false; for (let i = 0; i < 3; i++) W.fixed(1 / 30);
        const vm = W._vm(k);
        out[k] = { shots: window.Ballistics.nextId - n0, vm: !!vm.body };
      } catch (e) { out[k] = String(e.stack || e).slice(0, 200); }
    }
    return out;`);
  console.log('fire', JSON.stringify(res));
  await check();
  // specials: grapple onto a block above, flamethrower lights a plank, mortar lands near the aim point
  console.log('specials', JSON.stringify(await run(`
    const W = window.Weapons, M = window.WMore, p = G.player, w = G.world;
    const x = Math.floor(p.pos.x), y = Math.floor(p.pos.y), z = Math.floor(p.pos.z);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) BX.edit.set(x + dx, y + 12, z - 8 + dz, 1, 'test');
    W.give('tether', 0); p.selected = 0; p.inventory.version++; for (let i = 0; i < 14; i++) W.fixed(1 / 30);
    p.yaw = 0; p.pitch = Math.atan2(12 - 1.6 + 0.5, 8);
    W._fireGun(WEAPONS.tether, p, p.eyePos(), p.lookDir());
    const g0 = { active: M.grapple.active, anchor: M.grapple.anchor.toArray().map(v => +v.toFixed(1)) };
    for (let i = 0; i < 120; i++) { M._updateGrapple(1 / 60); p.update(1 / 60, G); }
    const g1 = { mode: M.grapple.mode, y: +(p.pos.y - y).toFixed(1) };
    M.grapple.active = false;
    // flamethrower at a plank wall
    p.pos.set(x + 0.5, y, z + 0.5); p.vel.set(0, 0, 0); p.pitch = 0; p.yaw = 0;
    for (let dy = 0; dy < 3; dy++) for (let dx = -1; dx <= 1; dx++) BX.edit.set(x + dx, y + dy, z - 4, A.B.oak_planks, 'test');
    const f0 = window.Fire.spots.size;
    for (let i = 0; i < 40; i++) W._fireGun(WEAPONS.scorch, p, p.eyePos(), p.lookDir());
    const f1 = window.Fire.spots.size;
    return { g0, g1, fires: [f0, f1], burns: M.burns.length };`)));
  await check();
  // a look at a few view models
  for (const k of ['tamper', 'grummet', 'mantis', 'thudder']) {
    await run(`const W = window.Weapons, p = G.player; W.give('${k}', 0); p.selected = 0; p.inventory.version++; p.pitch = -0.1; for (let i = 0; i < 14; i++) W.fixed(1 / 30); return 1`);
    await page.waitForTimeout(2500);
    await shot('w_' + k);
  }
  await check();
};
