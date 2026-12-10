// Spawns every vehicle on a flat test pad (with a water basin), enters it and steps its physics with held keys.
// Usage: Q='test=1&preset=low&play=creative&seed=4242' node tools/play.mjs tools/tests/veh_smoke.mjs [types]
export default async ({ page, url, ready, run, check, logs }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const only = (process.env.TYPES || '').split(',').filter(Boolean);
  await run(`
    const p=G.player, w=G.world; A.Creatures && (A.Creatures.enabled=false);
    const bx=Math.floor(p.pos.x), bz=Math.floor(p.pos.z), by=Math.floor(p.pos.y)+6;
    // a long runway pad and a deep basin beside it
    for(let x=-12;x<=12;x++)for(let z=-150;z<=30;z++){ w.setBlock(bx+x,by-1,bz+z,A.B.stone_bricks); for(let y=0;y<14;y++) w.setBlock(bx+x,by+y,bz+z,0); }
    for(let x=14;x<=34;x++)for(let z=-40;z<=10;z++){ for(let y=-5;y<0;y++) w.setBlock(bx+x,by+y,bz+z,A.B.water); w.setBlock(bx+x,by-6,bz+z,A.B.stone); for(let y=0;y<14;y++) w.setBlock(bx+x,by+y,bz+z,0); }
    for(let x=13;x<=35;x+=22)for(let z=-41;z<=11;z++) for(let y=-6;y<0;y++) w.setBlock(bx+x,by+y,bz+z,A.B.stone);
    for(let x=13;x<=35;x++) for(const z of [-41,11]) for(let y=-6;y<0;y++) w.setBlock(bx+x,by+y,bz+z,A.B.stone);
    p.pos.set(bx+0.5, by+0.01, bz+20.5); p.flying=false;
    window.__pad={bx,by,bz}; return 1`);
  await page.waitForTimeout(2500);
  const types = await run('return Object.keys(VEH.types)');
  const list = only.length ? only : types;
  const plan = {
    ground: { keys: ['KeyW'], secs: 5 },
    plane: { keys: ['KeyW'], secs: 26, aimPitch: 0.12 },
    heli: { keys: ['Space'], secs: 5, then: ['KeyW'], thenSecs: 4 },
    boat: { keys: ['KeyW'], secs: 6 },
    rocket: { press: 'Space', secs: 34 },
    lander: { keys: ['Space'], secs: 4 },
  };
  for (const t of list) {
    const kind = await run(`return VEH.types['${t}'].phys`);
    const P = plan[{ wheeled: 'ground', tracked: 'ground', plane: 'plane', heli: 'heli', boat: 'boat', rocket: 'rocket', lander: 'lander' }[kind]];
    const r = await run(`
      const {bx,by,bz}=window.__pad, p=G.player;
      for (const v of [...VEH.list]) VEH.remove(v);
      const kind='${kind}';
      const pos = kind==='boat' ? [bx+24.5, by-1, bz-15] : kind==='plane' ? [bx+0.5, by, bz+10] : [bx+0.5, by, bz-10];
      const v = VEH.spawn('${t}', pos, 0);
      v.pos.y += v.def.spawnY;
      // settle parked
      for (let i=0;i<60;i++) VEH.update(1/30, G);
      const settled = { y: +(v.pos.y-by).toFixed(2), up: +v.up().y.toFixed(3), spd: +v.speed.toFixed(2) };
      const ok = VEH.enter(v);
      VEH.aim.pitch = ${P.aimPitch || 0}; VEH.aim.yaw = v.yaw;
      const keys = ${JSON.stringify(P.keys || [])};
      if (${JSON.stringify(P.press || '')}) VEH.onKey(${JSON.stringify(P.press || '')}, p);
      for (const k of keys) p.keys.add(k);
      const t0 = v.pos.clone(); let maxSpd=0, maxAlt=-1e9, nan=false;
      const steps = Math.round(${P.secs} * 30);
      for (let i=0;i<steps;i++) { VEH.update(1/30, G); maxSpd=Math.max(maxSpd, v.speed); maxAlt=Math.max(maxAlt, v.pos.y-by); if (!isFinite(v.pos.x+v.pos.y+v.pos.z)) nan=true; if (i%30===0) G.world.update(v.pos.x, v.pos.z, 4, 0, 0); }
      for (const k of keys) p.keys.delete(k);
      const then = ${JSON.stringify(P.then || [])};
      for (const k of then) p.keys.add(k);
      for (let i=0;i<Math.round(${P.thenSecs || 0}*30);i++) { VEH.update(1/30, G); maxSpd=Math.max(maxSpd, v.speed); }
      for (const k of then) p.keys.delete(k);
      const out = { type:'${t}', enter: ok, settled, dist: +t0.distanceTo(v.pos).toFixed(1), maxSpdKmh: Math.round(maxSpd*3.6), maxAlt: +maxAlt.toFixed(1), endAlt: +(v.pos.y-by).toFixed(1), up: +v.up().y.toFixed(2), hp: Math.round(v.health), nan, extra: v.state.stage!==undefined ? {stage:v.state.stage, orbit:v.state.orbit, capsule:v.state.capsule} : v.state.gearDown!==undefined ? {gear:v.state.gearDown, thr:+v.state.thr.toFixed(2), aoa:+v.state.aoa.toFixed(2), ground: v.onGround} : undefined };
      VEH.exit(true);
      return out;`);
    console.log(JSON.stringify(r));
    await check();
  }
};
