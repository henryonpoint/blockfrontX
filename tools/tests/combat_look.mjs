import { startCreative } from './_start.mjs';
// Pictures on a cleared stone pad: soldiers of both teams and eras, guns at the hip, a blast.
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&seed=4242');
  await run(`
    const p = G.player; A.Creatures.enabled = false;
    const bx = Math.floor(p.pos.x), bz = Math.floor(p.pos.z), by = Math.floor(p.pos.y) + 3;
    for (let x = -10; x <= 10; x++) for (let z = -14; z <= 6; z++) { BX.edit.set(bx + x, by - 1, bz + z, A.B.stone_bricks); for (let y = 0; y < 8; y++) BX.edit.set(bx + x, by + y, bz + z, 0); }
    p.pos.set(bx + 0.5, by, bz + 3.5); p.yaw = 0; p.pitch = -0.08; p.flying = false;
    window.__pad = { bx, by, bz };
    const mk = (team, cls, era, x, z, yaw, aim, crouch) => { const s = A.Soldiers.spawn(team, cls, new A.THREE.Vector3(bx + x, by, bz + z), { era, yaw }); s.aiming = aim; s.crouching = crouch; s.pitch = 0; return s; };
    mk(1, 'assault', 'ww2', -2.2, -2.5, Math.PI + 0.4, true, false);
    mk(2, 'support', 'ww2', 0, -3.5, Math.PI, false, false);
    mk(2, 'recon', 'modern', 2.2, -2.7, Math.PI - 0.5, true, true);
    mk(1, 'assault', 'ancient', -4.2, -5, Math.PI + 0.2, false, false);
    mk(2, 'engineer', 'moon', 4.2, -5.2, Math.PI - 0.2, true, false);
    return 1`);
  await page.waitForTimeout(7000);
  await shot('l_soldiers');
  await run(`const s = A.Soldiers.list[1]; s.die(null, 'shot', { dir: new A.THREE.Vector3(0, 0, -1) }); return 1`);
  await page.waitForTimeout(2500);
  await shot('l_death');
  for (const k of ['talbot', 'kestrel', 'breaker', 'varne']) { await run(`A.Weapons.give('${k}', 0); G.player.selected = 0; return 1`); await page.waitForTimeout(3000); await shot('l_' + k); }
  await run(`const {bx, by, bz} = window.__pad; BX.explode(new A.THREE.Vector3(bx + 3.5, by + 0.5, bz - 9.5), 1.6, null); return 1`);
  await page.waitForTimeout(600);
  await shot('l_blast');
  await check();
};
