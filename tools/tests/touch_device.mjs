// Touch layer test on an emulated iPhone or iPad. Run: DEVICE=iphone node tools/play.mjs tools/tests/touch_device.mjs
import { startCreative } from './_start.mjs';
// Uses CDP Input.dispatchTouchEvent for real multi-touch (two fingers at once).
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const dev = process.env.DEVICE || 'x';
  let ok = 0, bad = 0;
  const t = (n, c, d) => { if (c) ok++; else bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  ' + JSON.stringify(d) : '')); };
  const cdp = await page.context().newCDPSession(page);
  const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] ?? i })) });
  await startCreative({ page, url, ready }, 'test=1&preset=low&play=creative&seed=4242');
  const info = await run(`const T = window.Touch; return { active: T.active, ios: T.device.ios, phone: T.phone, u: T.u, state: G.state, w: innerWidth, h: innerHeight }`);
  t(dev + ' detected as touch', info.active, info);
  const st = await run(`return { state: G.state, shown: window.Touch.root.classList.contains('show') }`);
  t('controls visible while playing', st.shown, st);
  await page.waitForTimeout(1500);
  await shot(dev + '_play');
  // stick left + look right at the same time
  const W = info.w, H = info.h;
  const before = await run(`const p=G.player; return {x:p.pos.x,z:p.pos.z,yaw:p.yaw}`);
  await touch('touchStart', [[W * 0.15, H * 0.7, 1], [W * 0.7, H * 0.4, 2]]);
  await touch('touchMove', [[W * 0.15, H * 0.7 - 70, 1], [W * 0.7 + 90, H * 0.4, 2]]);
  await page.waitForTimeout(1500);
  const mid = await run(`const p=G.player; return {w:p.keys.has('KeyW'), yaw:p.yaw}`);
  await touch('touchEnd', []);
  await page.waitForTimeout(400);
  const after = await run(`const p=G.player; return {x:p.pos.x,z:p.pos.z,yaw:p.yaw,w:p.keys.has('KeyW')}`);
  t('two fingers: stick held W and look turned', mid.w && Math.abs(mid.yaw - before.yaw) > 0.05, { before, mid });
  t('release clears keys', !after.w);
  // buttons: fire down and up
  const fb = await run(`const e=window.Touch.slotBtns[0].getBoundingClientRect(); return [e.x+e.width/2, e.y+e.height/2]`);
  await touch('touchStart', [[fb[0], fb[1], 5]]);
  await page.waitForTimeout(250);
  const m1 = await run(`return G.player.mouse.left`);
  await touch('touchEnd', []);
  await page.waitForTimeout(250);
  const m2 = await run(`return G.player.mouse.left`);
  t('main button holds and releases left mouse', m1 === true && m2 === false, { m1, m2 });
  // pack chip opens the inventory, close button leaves it
  const pb = await run(`const e=window.Touch.chips.pack.getBoundingClientRect(); return [e.x+e.width/2, e.y+e.height/2, e.height]`);
  t('chip is at least 44px tall', pb[2] >= 43.9, pb);
  await touch('touchStart', [[pb[0], pb[1], 6]]); await touch('touchEnd', []);
  await page.waitForTimeout(800);
  const inv = await run(`return { state: G.state, screen: A.UI.screen, bar: !!document.querySelector('.bxt-bar'), close: !!document.querySelector('.inv-close') }`);
  t('pack opens a screen with the touch bar', inv.state === 'screen' && inv.bar, inv);
  await shot(dev + '_inventory');
  const cb = await run(`const e=document.querySelector('.inv-close'); if(!e) return null; const r=e.getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2]`);
  if (cb) { await touch('touchStart', [[cb[0], cb[1], 7]]); await touch('touchEnd', []); await page.waitForTimeout(600); }
  else await run(`G.closeScreen()`);
  const back = await run(`return G.state`);
  t('screen closed back to play', back === 'playing', back);
  // map
  const mb = await run(`const e=window.Touch.chips.map.getBoundingClientRect(); return [e.x+e.width/2, e.y+e.height/2]`);
  await touch('touchStart', [[mb[0], mb[1], 8]]); await touch('touchEnd', []);
  await page.waitForTimeout(1200);
  const map = await run(`return { screen: A.UI.screen }`);
  t('map chip opens world map', map.screen === 'worldmap', map);
  await shot(dev + '_map');
  await run(`window.WorldMap.close ? window.WorldMap.close() : G.closeScreen()`);
  await page.waitForTimeout(500);
  // pause
  const pz = await run(`const e=window.Touch.chips.pause.getBoundingClientRect(); return [e.x+e.width/2, e.y+e.height/2]`);
  await touch('touchStart', [[pz[0], pz[1], 9]]); await touch('touchEnd', []);
  await page.waitForTimeout(800);
  t('menu chip pauses', (await run(`return G.state`)) !== 'playing');
  await shot(dev + '_pause');
  await run(`G.resume ? G.resume() : G.closeScreen()`);
  await page.waitForTimeout(500);
  // vehicle
  await run(`const p=G.player; const r=window.VEH.spawnNear('jeep'); return r.msg`).then((m) => console.log('spawn:', m));
  await page.waitForTimeout(1600);
  const ctx = await run(`return { label: window.Touch.ctx.textContent, hidden: window.Touch.ctx.classList.contains('hide') }`);
  t('ENTER shows near a vehicle', ctx.label === 'ENTER', ctx);
  await run(`window.Touch.key('KeyE')`);
  await page.waitForTimeout(1600);
  const seat = await run(`return { seated: !!window.VEH.seated, mode: window.Touch._mode, b0: window.Touch.slotBtns[0].textContent, ctx: window.Touch.ctx.textContent }`);
  t('seated: buttons follow the vehicle class', seat.seated && /^veh:/.test(seat.mode) && seat.b0 === 'GAS', seat);
  await shot(dev + '_vehicle');
  const errs = await run(`return window.__lastError || null`);
  t('no loop errors', !errs, errs);
  console.log(`RESULT ${dev}: ${ok} passed, ${bad} failed`);
};
