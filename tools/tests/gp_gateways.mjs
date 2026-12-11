import { startCreative } from './_start.mjs';
// Heartlands gateways: airfield, launch site with the parked rocket, signpost near spawn. Pictures of each.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/gp_gateways.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=heartlands&seed=4242');
  const inf = await run(`return window.Gateways.info()`);
  console.log('info', JSON.stringify(inf), 'player', JSON.stringify(await run(`return G.player.pos.toArray().map(Math.round)`)));
  const loaded = async () => page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; return G.world.isLoaded(Math.floor(p.pos.x), Math.floor(p.pos.z)) && G.world.missing < 4; }, null, { timeout: 240000 });
  // the signpost
  await run(`const s = window.Gateways.info().sign, p = G.player; p.flying = true; p.pos.set(s.x + 3.5, s.y + 1, s.z + 3.5); p.yaw = Math.atan2(3, 3); p.pitch = -0.15; return 1`);
  await page.waitForTimeout(4000);
  console.log('sign panel', JSON.stringify(await run(`const e = document.querySelector('.bxgw'); return e ? e.style.display + ' ' + e.innerText.replace(/\\n/g, ' | ').slice(0, 400) : null`)));
  await shot('gw_sign');
  // the airfield from above one end
  await run(`const r = window.Gateways.info().runway, p = G.player; p.flying = true; const dx = r.to[0] - r.from[0], dz = r.to[2] - r.from[2], L = Math.hypot(dx, dz); p.pos.set(r.from[0] - dx / L * 20 + dz / L * 30, r.from[1] + 42, r.from[2] - dz / L * 20 - dx / L * 30); const mx = (r.from[0] + r.to[0]) / 2, mz = (r.from[2] + r.to[2]) / 2; p.yaw = Math.atan2(-(mx - p.pos.x), -(mz - p.pos.z)); p.pitch = -0.55; return 1`);
  await loaded(); await page.waitForTimeout(6000);
  await shot('gw_airfield');
  // the pad and the rocket
  await run(`const q = window.Gateways.info().pad, p = G.player; p.flying = true; p.pos.set(q[0] - 30, q[1] + 30, q[2] - 30); p.yaw = Math.atan2(-(q[0] - p.pos.x), -(q[2] - p.pos.z)); p.pitch = -0.5; return 1`);
  await loaded(); await page.waitForTimeout(3000);
  for (let i = 0; i < 6; i++) await run(`BX.simulate(0.5); return 1`);
  await page.waitForTimeout(5000);
  console.log('rocket', JSON.stringify(await run(`const q = window.Gateways.info().pad; return VEH.list.filter(v => v.type === 'rocket').map(v => ({ pos: v.pos.toArray().map(n => +n.toFixed(1)), d: +Math.hypot(v.pos.x - q[0], v.pos.z - q[2]).toFixed(1) }))`)));
  await shot('gw_pad');
  await check();
};
