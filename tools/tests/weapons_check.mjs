import { startCreative } from './_start.mjs';
// Weapons check: every weapon (or KEYS=a,b) is selected, fired, reloaded and cycled through the real game code by
// stepping the fixed tick (BX.simulate) and posing the view model at many points of each animation, and the view
// model is checked: one skinned mesh (plus skin), bones set, no errors. SHOTS=1 also saves hip and aim pictures
// (shots/wc_hip_<key>.png, shots/wc_ads_<key>.png) after polling Weapons.curKey and equipT.
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&seed=4242');
  await run(`
    const p = G.player; A.Creatures.enabled = false;
    const bx = Math.floor(p.pos.x), bz = Math.floor(p.pos.z), by = Math.floor(p.pos.y) + 4;
    for (let x = -10; x <= 10; x++) for (let z = -28; z <= 4; z++) { BX.edit.set(bx + x, by - 1, bz + z, A.B.stone_bricks); for (let y = 0; y < 8; y++) BX.edit.set(bx + x, by + y, bz + z, 0); }
    for (let y = 0; y < 4; y++) BX.edit.set(bx, by + y, bz - 20, A.B.oak_planks);
    p.pos.set(bx + 0.5, by, bz + 2.5); p.yaw = 0; p.pitch = Math.atan2(1.5 - 1.62, 22.5); p.flying = true;
    const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:50%;top:50%;width:4px;height:4px;margin:-2px;border-radius:50%;background:#f00;z-index:99;pointer-events:none'; document.body.appendChild(d);
    return 1`);
  const keys = process.env.KEYS ? process.env.KEYS.split(',') : await run(`return Object.keys(A.WEAPONS)`);
  const until = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await run(js)) return true; await page.waitForTimeout(250); } return false; };
  const res = {};
  for (const k of keys) {
    await run(`A.Weapons.give('${k}', 0); const si = G.player.inventory.slots.findIndex((s) => s && s.k === '${k}'); G.player.selected = si >= 0 && si < 9 ? si : 0; G.player.mouse.right = false; G.player.mouse.left = false; return 1`);
    const ok = await until(`return A.Weapons.curKey === '${k}' && A.Weapons.equipT >= 1`, 20000);
    res[k] = await run(`
      const W = A.Weapons, p = G.player, d = A.WEAPONS['${k}'], out = { equipped: ${ok} };
      try {
        const vm = W.vms.get('${k}');
        out.meshes = vm ? vm.group.children.filter((m) => m.geometry && m !== vm.flash).length : -1;
        out.skinned = !!(vm && vm.mesh && vm.mesh.geometry.attributes.aBone);
        // fire for half a second, release, then reload and cycle, posing the view model along the way
        const pose = () => { for (let i = 0; i < 3; i++) W.viewmodel(p, 1 / 30); };
        const a0 = W.ammoOf('${k}').mag;
        p.mouse.left = true; for (let i = 0; i < 15; i++) { BX.simulate(1 / 30); pose(); } p.mouse.left = false;
        for (let i = 0; i < 20; i++) { BX.simulate(1 / 30); pose(); }
        out.fired = a0 - W.ammoOf('${k}').mag;
        W.reloadLatch = true; const steps = Math.ceil(((d.reload || 1) * (d.perShell ? 3 : 1) + 1) * 30);
        for (let i = 0; i < steps; i++) { BX.simulate(1 / 30); pose(); }
        out.reloaded = W.ammoOf('${k}').mag;
        // aim in and out
        p.mouse.right = true; for (let i = 0; i < 20; i++) { W.update(1 / 30); BX.simulate(1 / 30); pose(); } out.aim = +W.aimT.toFixed(2);
        p.mouse.right = false; for (let i = 0; i < 20; i++) { W.update(1 / 30); BX.simulate(1 / 30); pose(); }
      } catch (e) { out.error = String(e && e.stack || e).slice(0, 400); }
      out.lastError = window.__lastError || null;
      return out;`);
    if (process.env.SHOTS) {
      await until(`return A.Weapons.curKey === '${k}' && A.Weapons.equipT >= 1 && A.Weapons.st.reloadT < 0`, 15000);
      await page.waitForTimeout(800); await shot('wc_hip_' + k);
      const kind = res[k].kind || await run(`return A.WEAPONS['${k}'].kind`);
      if (kind === 'gun' || kind === 'bow') {
        await run(`G.player.mouse.right = true; return 1`);
        await until(`return A.Weapons.aimT >= 1`, 15000); await page.waitForTimeout(800); await shot('wc_ads_' + k);
        await run(`G.player.mouse.right = false; return 1`); await until(`return A.Weapons.aimT <= 0`, 8000);
      }
    }
    console.log(k.padEnd(12), JSON.stringify(res[k]));
  }
  await check();
};
