// QA: every weapon in every era fires (or swings or throws) through the player's real fire path, and the cheat console
// works inside Horde. Stepped; prints failures only plus a summary.
export default async ({ page, url, ready, run, check, logs }) => {
  await page.goto(url('test=1&preset=low&play=survival&seed=qa77&area=heartlands&match=horde')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 240000 });
  await page.waitForTimeout(3000);
  const r = await run(`const W = A.Weapons, p = G.player, out = { ok: 0, bad: [] }; Cheats.flags.god = true;
    p.flying = false;
    for (const key of Object.keys(WEAPONS_LIST())) {
      try {
        p.inventory.slots[0] = null; W.give(key, 0); p.selected = p.inventory.slots.findIndex(s => s && s.k === key); p.inventory.version++;
        BX.simulate(0.6); W.update(0.016);
        const d = W.held(); if (!d || d.key !== key) { out.bad.push(key + ': not held'); continue; }
        const a0 = JSON.stringify(W.ammoOf(key)), n0 = A.Ballistics.nextId, e0 = window.__lastError;
        let fired = false, swung = false;
        for (let k = 0; k < 40 && !fired; k++) { p.mouse.left = true; W.update(0.016); BX.simulate(1 / 30); if (A.Ballistics.nextId !== n0 || JSON.stringify(W.ammoOf(key)) !== a0) fired = true; if (W.st.swingT >= 0) swung = true; }
        p.mouse.left = false; for (let k = 0; k < 30 && !fired; k++) { W.update(0.016); BX.simulate(1 / 30); if (A.Ballistics.nextId !== n0 || JSON.stringify(W.ammoOf(key)) !== a0) fired = true; } BX.simulate(2); W.update(0.016);
        if (window.__lastError && window.__lastError !== e0) { out.bad.push(key + ': error ' + String(window.__lastError).slice(0, 160)); window.__lastError = null; continue; }
        if (!fired && !swung) out.bad.push(key + ' (' + d.kind + '): nothing happened'); else out.ok++;
      } catch (e) { out.bad.push(key + ': throw ' + String(e).slice(0, 160)); }
    }
    return JSON.stringify(out);`.replace('WEAPONS_LIST()', 'WEAPONS'));
  console.log('weapons', r);
  const c = await run(`const lines = ['help', 'god', 'ammo', 'give kestrel', 'weapons', 'spawn tank', 'heal', 'time 12', 'weather rain', 'speed 2', 'speed 1', 'army', 'airstrike', 'bots 3', 'tiny', 'normal', 'where'];
    const out = []; for (const l of lines) { let s; try { s = Cheats.run(l); } catch (e) { s = 'THROW ' + e; } BX.simulate(0.5); out.push(l + ' -> ' + String(s).split('\\n')[0].slice(0, 70) + (window.__lastError ? ' ERR ' + String(window.__lastError).slice(0, 120) : '')); window.__lastError = null; }
    return out.join('\\n') + '\\nhorde: ' + JSON.stringify({ a: HordeMode.active, st: HordeMode.state });`);
  console.log(c);
  await check();
};
