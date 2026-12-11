// QA: battle flow through the real UI (deploy screen, shoot, reload, aim, switch, build, Tab, B, console, death)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const area = process.env.AREA || 'harbor', match = process.env.MATCH || 'conquest';
  await page.goto(url(`test=1&preset=low&deployui=1&play=survival&seed=qa77&area=${area}&match=${match}`)); await ready();
  await page.waitForFunction(() => window.Battle && Battle.active && document.querySelector('.bxb-ov'), null, { timeout: 200000 });
  await sleep(1500);
  const st = () => run(`const p = G.player, w = A.Weapons; const h = w.held(); return { gs: G.state, scr: A.UI.screen, bst: Battle.state, era: Battle.era, held: h && h.name, ammo: h && JSON.stringify(w.ammoOf(p.heldDef.weapon)), sel: p.selected, slots: p.inventory.slots.slice(0,9).map(s => s && s.k).join(','), hp: p.health, claimed: BX.input.claimed, ov: !!document.querySelector('.bxb-ov'), pos: p.pos.toArray().map(v=>+v.toFixed(1)), err: window.__lastError && String(window.__lastError).slice(0,300) }`);
  console.log('deploy screen', JSON.stringify(await st()));
  await shot('q2_deploy');
  // Escape on the deploy screen
  await page.keyboard.press('Escape'); await sleep(1500);
  console.log('after esc on deploy', JSON.stringify(await st()));
  if (await run(`return G.state === 'paused'`)) { await shot('q2_deploy_esc'); await page.keyboard.press('Escape'); await sleep(1200); }
  await page.click('.bxb-cls[data-k="recon"]'); await sleep(300);
  await page.click('.bxb-card button.go'); await sleep(2500);
  console.log('deployed', JSON.stringify(await st()));
  // fire: hold left mouse on the canvas
  const cx = 480, cy = 270;
  await page.mouse.move(cx, cy);
  const a0 = await run(`return JSON.stringify(A.Weapons.ammoOf(G.player.heldDef.weapon))`);
  await page.mouse.down(); await sleep(2500); await page.mouse.up(); await sleep(800);
  console.log('fired', a0, '->', JSON.stringify(await st()));
  await page.keyboard.press('KeyR'); await sleep(200);
  console.log('reload pressed', JSON.stringify(await st()));
  await sleep(5000); console.log('after reload', JSON.stringify(await st()));
  // aim
  await page.mouse.down({ button: 'right' }); await sleep(2000);
  console.log('aim fov', await run(`return [A.Pipeline.camera.fov, A.Weapons.aimHeld, A.Weapons.ads]`));
  await shot('q2_aim');
  await page.mouse.up({ button: 'right' }); await sleep(800);
  // switch weapon
  await page.keyboard.press('Digit2'); await sleep(1500);
  console.log('slot2', JSON.stringify(await st()));
  await shot('q2_slot2');
  // block slot: find first block in hotbar
  const bi = await run(`return G.player.inventory.slots.slice(0,9).findIndex(s => s && A.ITEMS[s.k] && A.ITEMS[s.k].type !== 'weapon')`);
  console.log('block slot', bi);
  if (bi >= 0) {
    await page.keyboard.press('Digit' + (bi + 1)); await sleep(1000);
    await run(`G.player.pitch = -1.2; return 1`); await sleep(1500);
    const n0 = await run(`return BX.edit.seq`);
    const tgt0 = await run(`return JSON.stringify(G.player.target && {x:G.player.target.x,y:G.player.target.y,z:G.player.target.z,id:G.player.target.id})`);
    await page.mouse.down({ button: 'right' }); await sleep(1500); await page.mouse.up({ button: 'right' }); await sleep(800);
    const n1 = await run(`return BX.edit.seq`);
    console.log('place: target', tgt0, 'edits', n0, '->', n1, JSON.stringify(await st()));
    await page.mouse.down(); await sleep(9000); await page.mouse.up(); await sleep(800);
    console.log('mine: edits', n1, '->', await run(`return BX.edit.seq`));
  }
  await page.keyboard.press('Digit1'); await sleep(800);
  await run(`G.player.pitch = 0; return 1`);
  // Tab scoreboard
  await page.keyboard.down('Tab'); await sleep(1800); await shot('q2_tab'); await page.keyboard.up('Tab'); await sleep(800);
  console.log('tab', await run(`return [Battle.scoreboardOn, document.activeElement && document.activeElement.tagName]`));
  // B shop
  await page.keyboard.press('KeyB'); await sleep(1500); await shot('q2_shop');
  console.log('shop open', !!(await run(`return !!Shop.ov`)));
  await page.keyboard.press('Escape'); await sleep(1500);
  console.log('after esc shop', JSON.stringify(await st()));
  if (await run(`return G.state === 'paused'`)) { await page.keyboard.press('Escape'); await sleep(1200); }
  // console
  await page.keyboard.press('Backquote'); await sleep(1500); await shot('q2_console');
  console.log('console', await run(`return Cheats.opened`));
  const inp = await page.$('.bxc input[type=text], .bxc input:not([type])');
  if (inp) { await inp.type('god'); await page.keyboard.press('Enter'); await sleep(800); }
  console.log('god', await run(`return Cheats.flags.god`));
  await page.keyboard.press('Escape'); await sleep(1200);
  console.log('after esc console', JSON.stringify(await st()));
  await run(`if (Cheats.flags.god) Cheats.run('god'); return Cheats.flags.god`);
  // death
  await run(`BX.damage(BX.player, 999, null, 'test'); return 1`); await sleep(6000);
  console.log('after death', JSON.stringify(await st()));
  await shot('q2_dead');
  if (await run(`return !!document.querySelector('.bxb-ov')`)) { await page.click('.bxb-card button.go'); await sleep(2500); }
  console.log('redeployed', JSON.stringify(await st()));
  // pause
  await page.keyboard.press('Escape'); await sleep(1500); await shot('q2_pause');
  console.log('pause', JSON.stringify(await st()));
  await page.keyboard.press('Escape'); await sleep(1500);
  console.log('resumed', JSON.stringify(await st()));
  await check();
};
