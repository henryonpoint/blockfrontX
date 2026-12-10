import { startCreative } from './_start.mjs';
// One browser session for the combat lane: weapons fire and carve, a conquest runs, pictures of guns and soldiers.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/combat_all.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=survival&match=conquest&seed=4242');
  await page.waitForFunction(() => window.Battle && Battle.active, null, { timeout: 60000 });
  await check();
  const w = await run(`
    const p = G.player, W = A.Weapons; A.Creatures.enabled = false;
    const held0 = W.held() && W.held().key;
    const before = W.ammoOf(held0).mag;
    p.pitch = -0.05; p.mouse.left = true; BX.simulate(0.5); p.mouse.left = false; BX.simulate(0.2);
    const after = W.ammoOf(held0).mag;
    const x = Math.floor(p.pos.x) + 6, z = Math.floor(p.pos.z), y = G.world.surfaceY(x, z);
    const s0 = BX.edit.seq;
    BX.explode(new A.THREE.Vector3(x + 0.5, y + 0.5, z + 0.5), 1.5, null);
    return { held0, before, after, shots: A.Ballistics.nextId, carved: BX.edit.seq - s0, slots: p.inventory.slots.slice(0, 5).map(s => s && s.k), weaponItems: Object.keys(A.ITEMS).filter(k => A.ITEMS[k].type === 'weapon').length, err: window.__lastError || null };`);
  console.log('weapons', JSON.stringify(w));
  await page.waitForTimeout(3000);
  await shot('c_hip');
  await run(`G.player.mouse.right = true; return 1`); await page.waitForTimeout(2500); await shot('c_ads'); await run(`G.player.mouse.right = false; return 1`);
  const stat = `const S = A.Soldiers, Bt = A.Battle;
    const alive = (t) => S.list.filter(s => s.team === t && !s.dead).length;
    const nan = S.list.some(s => !isFinite(s.pos.x + s.pos.y + s.pos.z + s.yaw));
    return { t: +BX.simTime.toFixed(1), state: Bt.state, a1: alive(1), a2: alive(2), tickets: [Bt.teams[1].tickets, Bt.teams[2].tickets], kills: [Bt.teams[1].kills, Bt.teams[2].kills],
      pts: Bt.points.map(p => p.name + ':' + p.owner + ':' + p.progress.toFixed(2)), shots: A.Ballistics.nextId, modes: S.list.reduce((m, s) => { const k = s.inVehicle ? 'drive' : s.brain ? s.brain.mode : '-'; m[k] = (m[k] || 0) + 1; return m; }, {}), nav: Nav.served, nan, err: window.__lastError ? String(window.__lastError).slice(0, 400) : null, veh: window.VEH ? VEH.list.length : 0 };`;
  console.log('battle0', JSON.stringify(await run(`G.player.mode = 'creative'; ` + stat)));
  const p0 = await run(`return A.Soldiers.list.slice(0, 5).map(s => s.pos.toArray().map(v => +v.toFixed(1)))`);
  for (let i = 0; i < 12; i++) { console.log(JSON.stringify(await run(`BX.simulate(10); ` + stat))); await check(); }
  const p1 = await run(`return A.Soldiers.list.slice(0, 5).map(s => s.pos.toArray().map(v => +v.toFixed(1)))`);
  console.log('moved', JSON.stringify(p0), JSON.stringify(p1));
  console.log('idle', JSON.stringify(await run(`return A.Soldiers.list.filter(s => s.brain && s.brain.mode === 'idle').map(s => [s.team, s.squad && s.squad.id, s.squad && s.squad.objIdx, !!s.brain.objective, A.Battle.squads.includes(s.squad)])`)));
  await run(`const b0 = A.Battle.bases[1]; const b = A.Battle.ground(b0.x + 8, b0.z + 8); const p = G.player; p.pos.copy(b); p.yaw = 0; p.pitch = -0.12; p.selected = 8; G.player.mode = 'creative';
    const list = A.Soldiers.list.filter(s => !s.dead && !s.inVehicle).slice(0, 3);
    list.forEach((s, i) => { s.brain.think = () => { s.physics(1/30, 0, 0, 0, false); }; s.pos.copy(A.Battle.ground(b.x - 1.5 + i * 1.6, b.z - 4.5 - i * 0.7)); s.yaw = Math.PI + 0.5 - i * 0.4; s.aiming = i !== 1; s.pitch = 0; });
    return 1`);
  await page.waitForTimeout(6000);
  await shot('c_soldier');
  for (const k of ['kestrel', 'longbow', 'lumen', 'skybolt']) { await run(`A.Weapons.give('${k}', 5); G.player.selected = 5; G.player.pitch = 0.05; return 1`); await page.waitForTimeout(3000); await shot('c_' + k); }
  await check();
};
