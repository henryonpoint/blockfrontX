import { startCreative } from './_start.mjs';
// A fighter lands on the home runway from both ends: air start 260 m out on a 3.5 degree glide path, a simple
// stepped autopilot (VEH AI aim mode) holds the centre line and the slope, cuts throttle over the threshold and
// brakes on the ground. Then a top-down picture of the airfield.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/gp_landing.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=heartlands&seed=4242');
  const typ = process.env.T || 'fighter';
  for (const end of (process.env.END ? [+process.env.END] : [0, 1])) {
    // load the runway first
    await run(`const r = window.Gateways.info().runway, p = G.player; p.flying = true; p.pos.set((r.from[0] + r.to[0]) / 2, r.from[1] + 30, (r.from[2] + r.to[2]) / 2); return 1`);
    await page.waitForFunction(() => { const G = window.__ashlar.Game, r = window.Gateways.info().runway; return [r.from, r.to].every((q) => G.world.isLoaded(Math.floor(q[0]), Math.floor(q[2]))) && G.world.missing < 8; }, null, { timeout: 240000 });
    await run(`
      const r = window.Gateways.info().runway, H = r.from[1];
      const P0 = ${end} ? r.to : r.from, Bq = ${end} ? r.from : r.to;
      const dx = Bq[0] - P0[0], dz = Bq[2] - P0[2], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
      const yaw = Math.atan2(-ux, -uz), D = 260, tan = Math.tan(3.5 * Math.PI / 180);
      const p = G.player; p.pos.set((r.from[0] + r.to[0]) / 2, H + 40, (r.from[2] + r.to[2]) / 2);
      window.__land = { r, H, P0, L, ux, uz, yaw, D, tan, log: [], touched: null, minClear: 99, done: false };
      return 1`);
    await run(`const S = window.__land, { P0, ux, uz, yaw, D, tan, H } = S;
      const v = S.v = VEH.spawn('${typ}', G.player.pos.clone().set(P0[0] - ux * D, H + 2.5 + D * tan, P0[2] - uz * D), yaw, { team: 1 });
      VEH.enterAI(v, 0, { name: 'autopilot' }); v.ai = { throttle: 0.45, direct: false }; v.flown = true;
      v.vel.set(ux * 48, -48 * tan, uz * 48); if (v.state) v.state.thr = 0.45; return 1`);
    for (let k = 0; k < 12; k++) {
      const st = await run(`const S = window.__land, v = S.v, { P0, ux, uz, yaw, tan, H } = S;
        for (let i = 0; i < 90 && !S.done; i++) {
          const s = (v.pos.x - P0[0]) * ux + (v.pos.z - P0[2]) * uz, side = (v.pos.x - P0[0]) * uz - (v.pos.z - P0[2]) * ux;
          const sp = Math.hypot(v.vel.x, v.vel.z), hAbove = v.pos.y - H;
          if (s < 0 && G.world.isLoaded(Math.floor(v.pos.x), Math.floor(v.pos.z))) S.minClear = Math.min(S.minClear, v.pos.y - G.world.roofAt(v.pos.x, v.pos.z));
          const ahead = Math.max(40, Math.min(120, -s + 30)), tgtS = s + ahead, tgtH = Math.max(0.6, -tgtS * tan) + (tgtS > 0 ? 0.4 : 2.5);
          v.ai.aimYaw = yaw - Math.max(-0.25, Math.min(0.25, side * 0.02));
          v.ai.aimPitch = Math.atan2(H + tgtH - v.pos.y, ahead) + (s > -20 ? 0.04 : 0);
          v.ai.throttle = s > -15 ? 0 : sp > 46 ? 0.25 : sp < 40 ? 0.7 : 0.45;
          if (hAbove < 2.4 && Math.abs(v.vel.y) < 2.5 && s > 0 && S.touched === null) S.touched = { s: +s.toFixed(0), side: +side.toFixed(1), kmh: Math.round(sp * 3.6) };
          v.ai.brake = S.touched !== null;
          if (S.log.length < 400 && i === 0) S.log.push([Math.round(s), +hAbove.toFixed(1), Math.round(sp * 3.6), +side.toFixed(1)]);
          BX.simulate(1 / 30);
          if (v.dead || (S.touched && sp < 3) || s > S.L + 60) S.done = true;
        }
        return S.done;`);
      if (st) break;
      if (false) try { await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; const v = window.__land.v, ux = window.__land.ux, uz = window.__land.uz; return G.world.isLoaded(Math.floor(v.pos.x + ux * 40), Math.floor(v.pos.z + uz * 40)); }, null, { timeout: 20000 }); } catch (e) { console.log('slow chunks', k); }
    }
    const res = await run(`const S = window.__land, v = S.v; const sEnd = (v.pos.x - S.P0[0]) * S.ux + (v.pos.z - S.P0[2]) * S.uz;
      const out = { end: ${end}, touched: S.touched, stopAt: Math.round(sEnd), runway: Math.round(S.L), dead: v.dead, hp: Math.round(v.health), maxHp: v.maxHealth, minClearOnApproach: +S.minClear.toFixed(1), log: S.log };
      VEH.exitAI && VEH.exitAI(v); VEH.remove(v); return out;`);
    console.log('landing', JSON.stringify(res));
    await check();
  }
  // top-down picture
  if (process.env.END === '0') return;
  await run(`const r = window.Gateways.info().runway, p = G.player; p.flying = true; p.pos.set((r.from[0] + r.to[0]) / 2, r.from[1] + 140, (r.from[2] + r.to[2]) / 2 + 30); p.yaw = 0; p.pitch = -1.45; p.selected = 6; return 1`);
  await page.waitForTimeout(7000);
  await shot('gw_topdown');
  await check();
};
