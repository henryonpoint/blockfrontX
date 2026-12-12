import { startCreative } from './_start.mjs';
// Every weapon: aim down sights and hip pictures against a target column, with a red test dot at the screen centre.
// Writes shots/ads_<key>.png and shots/hip_<key>.png; prints how far each sight line was raised over blocking parts.
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&seed=4242');
  await run(`
    const p = G.player; A.Creatures.enabled = false;
    const bx = Math.floor(p.pos.x), bz = Math.floor(p.pos.z), by = Math.floor(p.pos.y) + 4;
    for (let x = -12; x <= 12; x++) for (let z = -30; z <= 4; z++) { BX.edit.set(bx + x, by - 1, bz + z, A.B.stone_bricks); for (let y = 0; y < 9; y++) BX.edit.set(bx + x, by + y, bz + z, 0); }
    for (let y = 0; y < 4; y++) { BX.edit.set(bx, by + y, bz - 20, A.B.oak_planks); }
    BX.edit.set(bx, by + 1, bz - 20, A.B.lamp);
    p.pos.set(bx + 0.5, by, bz + 2.5); p.yaw = 0; p.pitch = Math.atan2(1.5 - 1.62, 22.5); p.flying = true;
    const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:50%;top:50%;width:4px;height:4px;margin:-2px;border-radius:50%;background:#f00;z-index:99;pointer-events:none'; document.body.appendChild(d);
    return 1`);
  const keys = process.env.KEYS ? process.env.KEYS.split(',') : await run(`return Object.keys(A.WEAPONS)`);
  const out = {};
  for (const k of keys) {
    const kind = await run(`A.Weapons.give('${k}', 0); const si = G.player.inventory.slots.findIndex((s) => s && s.k === '${k}'); G.player.selected = si >= 0 && si < 9 ? si : 0; G.player.mouse.right = false; return A.WEAPONS['${k}'].kind`);
    const until = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await run(js)) return true; await page.waitForTimeout(300); } return false; };
    await until(`A.Effects && A.Effects.reset && A.Effects.reset(); return A.Weapons.curKey === '${k}' && A.Weapons.equipT >= 1`, 15000);
    await page.waitForTimeout(900);
    await shot('hip_' + k);
    if (kind === 'gun' || kind === 'bow') {
      await run(`G.player.mouse.right = true; return 1`);
      await until(`return A.Weapons.aimT >= 1`, 15000);
      await page.waitForTimeout(900);
      await shot('ads_' + k);
      out[k] = await run(`const vm = A.Weapons.vms.get('${k}'); return vm && vm.ads ? [vm.ads.raised, vm.ads.iron ? 'iron' : 'optic', vm.ads.post ? +(vm.ads.post.y1 - vm.ads.post.y0).toFixed(3) : 0] : null`);
      await run(`G.player.mouse.right = false; return 1`);
      await until(`return A.Weapons.aimT <= 0`, 8000);
    }
  }
  console.log('raised', JSON.stringify(out));
  await check();
};
