// QA: H vehicle menu, E enter and leave, settings, save and continue, through the real UI
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await page.goto(url(`test=1&preset=low&play=creative&seed=qa77&area=heartlands`)); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 200000 });
  await sleep(4000);
  const st = () => run(`const p = G.player; return { gs: G.state, scr: A.UI.screen, seated: !!(VEH.seated), vt: VEH.seated && VEH.seated.v.type, nveh: VEH.list.length, pos: p.pos.toArray().map(v=>+v.toFixed(1)), inv: p.inventory.slots.slice(0,4).map(s=>s&&s.k).join(','), claimed: BX.input.claimed, err: window.__lastError && String(window.__lastError).slice(0,300) }`);
  console.log('start', JSON.stringify(await st()));
  // E with nothing near should open the palette; close with E
  await page.keyboard.press('KeyE'); await sleep(1500); console.log('E alone', JSON.stringify(await st()));
  await page.keyboard.press('KeyE'); await sleep(1000);
  await page.keyboard.press('KeyH'); await sleep(1500);
  console.log('H', JSON.stringify(await st()));
  await shot('q3_hmenu');
  const btn = await page.$('.veh-menu button:has-text("jeep"), .veh-menu button');
  const names = await run(`return [...document.querySelectorAll('.veh-menu button b')].map(b => b.textContent).join(' | ')`);
  console.log('vehicles:', names);
  await page.click('.veh-menu button >> nth=0'); await sleep(3000);
  console.log('spawned', JSON.stringify(await st()), await run(`return document.querySelector('.toast') && document.querySelector('.toast').textContent`));
  // walk up to it and press E
  await run(`const v = VEH.list[VEH.list.length-1]; const p = G.player; p.pos.set(v.pos.x + 2, v.pos.y + 0.2, v.pos.z); p.vel.set(0,0,0); p.flying = false; return v.type`);
  await sleep(1500);
  await page.keyboard.press('KeyE'); await sleep(2500);
  console.log('E enter', JSON.stringify(await st()));
  await shot('q3_seated');
  await page.keyboard.down('KeyW'); await sleep(5000); await page.keyboard.up('KeyW'); await sleep(1000);
  console.log('drove', JSON.stringify(await st()), await run(`return VEH.seated && VEH.seated.v.vel.length().toFixed(2)`));
  await page.keyboard.press('KeyE'); await sleep(2500);
  console.log('E exit', JSON.stringify(await st()));
  // pause, settings, apply
  await page.keyboard.press('Escape'); await sleep(1500);
  await page.click('button:has-text("Settings")'); await sleep(1200); await shot('q3_settings');
  await page.click('button:has-text("Apply and return")'); await sleep(2000);
  console.log('after settings', JSON.stringify(await st()));
  await page.click('button:has-text("Save and quit to title")'); await sleep(4000);
  console.log('title', JSON.stringify(await st()));
  await shot('q3_title2');
  await page.click('button:has-text("Continue")');
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 200000 });
  await sleep(3000);
  console.log('continued', JSON.stringify(await st()), await run(`return G.session`));
  await check();
};
