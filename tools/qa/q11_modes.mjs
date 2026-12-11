// QA: Build and Battle or Horde started from the New game screen like a first time player. Env MODE (buildbattle | horde), AREA_CARD
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const mode = process.env.MODE || 'buildbattle', card = process.env.AREA_CARD || 'Iron Coast';
  await page.goto(url('test=1&preset=low&deployui=1')); await ready();
  await page.click('text=New game'); await sleep(800);
  await page.click(`.bx-card:has-text("${card}")`);
  await page.click(`.bx-seg button:has-text("${process.env.BTN || (mode === 'horde' ? 'Horde' : 'Build and Battle')}")`);
  await page.fill('.bx-row input', 'qa77');
  await page.click('.bx-row .btn:has-text("Start")');
  await page.waitForFunction(() => window.__ashlar.Game.state !== 'loading' && window.__ashlar.Game.player, null, { timeout: 240000 });
  await sleep(8000);
  const st = () => run(`const B = window.BuildBattle, H = window.HordeMode; return JSON.stringify({ gs: G.state, scr: A.UI.screen, ov: !!document.querySelector('.bxb-ov'), bb: B && { a: B.active, ph: B.phase, t: Math.round(B.timeLeft || 0), spent: B.spent, budget: B.budget }, horde: H && { a: H.active, st: H.state, wave: H.wave, left: H.left, lives: H.lives }, battle: window.Battle && Battle.state, mode: G.player.mode, fly: G.player.flying, hot: G.player.inventory.slots.slice(0, 9).map(s => s && s.k).join(','), hint: A.UI.hint.textContent.slice(0, 120), err: window.__lastError && String(window.__lastError).slice(0, 300) })`);
  console.log('start', await st());
  await shot('q11_' + mode + '_start');
  if (await run(`return !!document.querySelector('.bxb-ov')`)) { await page.click('.bxb-card button.go'); await sleep(3000); console.log('deployed', await st()); }
  await shot('q11_' + mode + '_play');
  if (mode === 'buildbattle') {
    // place a prefab from the hotbar if there is one
    const bi = await run(`return G.player.inventory.slots.slice(0, 9).findIndex(s => s && /^bb_/.test(s.k))`);
    console.log('prefab slot', bi);
    if (bi >= 0) { await page.keyboard.press('Digit' + (bi + 1)); await sleep(800); await run(`G.player.pitch = -0.6; return 1`); await sleep(1500); const e0 = await run(`return BX.edit.seq`); await page.mouse.click(480, 270, { button: 'right' }); await sleep(2500); console.log('prefab edits', e0, '->', await run(`return BX.edit.seq`)); }
    await page.keyboard.press('KeyN'); await sleep(3000);
    console.log('after N', await st());
  } else {
    await page.keyboard.press('KeyN'); await sleep(3000);
    console.log('after N', await st());
  }
  console.log('sim', await run(`BX.simulate(30); return 1`), await st());
  await shot('q11_' + mode + '_later');
  await check();
};
