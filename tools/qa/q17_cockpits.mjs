// QA: cockpit views as a player (aircraft, helicopters, tanks), then a fighter landing on the Heartlands runway.
// Env PART (views | land)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const part = process.env.PART || 'views';
  await page.goto(url('test=1&preset=low&play=creative&seed=qa77&area=heartlands')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 240000 });
  await sleep(3000);
  if (part === 'views') {
    // the airfield apron is flat and open, so every vehicle can be dropped there
    await run(`const R = Gateways.info().runway, p = G.player; p.pos.set(R.from[0], R.from[1] + 1, R.from[2] + 12); p.flying = false; p.yaw = p.camYaw = Math.PI; p.pitch = p.camPitch = 0; return 1`);
    await sleep(25000);
    for (const t of (process.env.TYPES || 'jet,bomber,biplane,heli,attackheli,tank,mbt').split(',')) {
      console.log(t, await run(`if (VEH.seated) VEH.exit(true); const r = VEH.spawnNear('${t}', { enter: true }); VEH.camMode = 'cockpit'; return r.msg + ' seated ' + !!VEH.seated`));
      await sleep(7000); console.log('  after 7 s', await run(`const v = VEH.seated && VEH.seated.v; return v ? 'alt over ground ' + (v.pos.y - G.world.surfaceY(Math.floor(v.pos.x), Math.floor(v.pos.z))).toFixed(1) + ' hp ' + Math.round(v.health) : 'not seated'`)); await shot('q17_cockpit_' + t);
      await run(`const v = VEH.seated && VEH.seated.v; if (VEH.seated) VEH.exit(true); if (v) VEH.remove(v); return 1`);
    }
  } else {
    console.log('to runway', await run(`const R = Gateways.info().runway, p = G.player; p.pos.set(R.from[0] - 0, R.from[1] + 30, R.from[2]); p.flying = true; return JSON.stringify(R)`));
    await sleep(30000);
    const r = await run(`const inf = window.Gateways && Gateways.info(); if (!inf || !inf.runway) return 'no runway';
      const R = inf.runway, ax = R.to[0] - R.from[0], az = R.to[2] - R.from[2], L = Math.hypot(ax, az), ux = ax / L, uz = az / L;
      const yaw = Math.atan2(-ux, -uz), y0 = R.from[1];
      const back = ${+(process.env.FROMEND || 0)}; if (back) { R.from = R.to.slice(); }
      const ux2 = back ? -ux : ux, uz2 = back ? -uz : uz; const yaw2 = Math.atan2(-ux2, -uz2);
      const v = VEH.spawn('fighter', [R.from[0] - ux2 * 300, y0 + 34, R.from[2] - uz2 * 300], yaw2); VEH.enter(v); VEH.camMode = 'chase';
      v.flown = true; v.lastGroundY = y0; v.state.arcGround = false; v.state.gearDown = true; v.state.thr = 0.25; v.state.spd = 52; v.vel.set(-Math.sin(yaw2) * 52, -2, -Math.cos(yaw2) * 52); v.onGround = false;
      VEH.aim.yaw = yaw2; VEH.aim.pitch = -0.08;
      const p = G.player, log = []; let touch = null, minH = 9e9;
      for (let i = 0; i < 30 * 20; i++) {
        if (v.state.thr > 0.22) p.keys.add('KeyC'); else p.keys.delete('KeyC');
        VEH.update(1 / 30, G);
        const along = (v.pos.x - R.from[0]) * ux2 + (v.pos.z - R.from[2]) * uz2;
        if (v.onGround && touch === null) touch = { t: +(i / 30).toFixed(1), along: Math.round(along), kmh: Math.round(v.speed * 3.6), hp: Math.round(v.health) };
        if (i % 60 === 0) log.push(Math.round(along) + 'm alt ' + (v.pos.y - y0).toFixed(1) + ' ' + Math.round(v.speed * 3.6) + 'kmh thr ' + v.state.thr.toFixed(2) + (v.onGround ? ' G' : ''));
        if (touch && v.speed < 1) break;
      }
      p.keys.clear();
      const along = (v.pos.x - R.from[0]) * ux2 + (v.pos.z - R.from[2]) * uz2;
      return JSON.stringify({ runwayLen: R.len, touch, stopAlong: Math.round(along), kmh: Math.round(v.speed * 3.6), hp: Math.round(v.health), dead: !!v.dead, log });`);
    console.log('landing', r);
    await sleep(6000); await shot('q17_landed');
  }
  await check();
};
