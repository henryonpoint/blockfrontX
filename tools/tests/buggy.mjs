// Buggy fun: a built course (flat strip, a ramp that ends in a drop, a row of one block bumps). For each car:
// airtime, highest hop, whether it stays upright, damage, top speed. TYPES picks the cars.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/buggy.mjs --w 480 --h 270
import { startCreative } from './_start.mjs';
export default async ({ page, url, ready, run, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=heartlands&seed=4242');
  const course = await run(`G.render = () => {}; if (A.Creatures) A.Creatures.enabled = false;
    const P = G.player, w = G.world, B = A.B; const bx = Math.floor(P.pos.x), bz = Math.floor(P.pos.z); let top = 0;
    for (let z = bz - 100; z <= bz + 4; z += 8) top = Math.max(top, w.surfaceY(bx, z));
    const y = top + 4;
    BX.edit.batch('course', () => {
      for (let x = bx - 7; x <= bx + 7; x++) for (let z = bz - 100; z <= bz + 4; z++) { w.setBlock(x, y, z, B.stone); for (let k = 1; k < 8; k++) w.setBlock(x, y + k, z, 0); }
      // a ramp: up one block every 2.5 m to three high, then it ends in a drop
      for (let x = bx - 4; x <= bx + 4; x++) for (let i = 0; i < 3; i++) for (let z = bz - 30 - i * 3; z > bz - 33 - i * 3; z--) for (let k = 1; k <= i + 1; k++) w.setBlock(x, y + k, z, B.stone);
      // one block bumps every 5 m further on
      for (let x = bx - 4; x <= bx + 4; x++) for (let z = bz - 60; z > bz - 95; z -= 5) w.setBlock(x, y + 1, z, B.stone);
    });
    window.__C = { bx, bz, y }; return window.__C;`);
  console.log('course', JSON.stringify(course));
  for (const t of (process.env.TYPES || 'jeep,buggy,rover').split(',')) {
    const r = await run(`for (const o of [...VEH.list]) VEH.remove(o); const C = __C, T = A.THREE;
      VEH.model('${t}'); const v = VEH.spawn('${t}', [C.bx + 0.5, C.y + 1 + VEH.types['${t}'].spawnY, C.bz - 2], 0);
      for (let i = 0; i < 30; i++) BX.simulate(1 / 30);
      VEH.enter(v); G.player.keys.add('KeyW');
      let air = 0, airMax = 0, cur = 0, hop = 0, upMin = 1, vmax = 0, hp0 = v.health, landings = 0, wasAir = false;
      for (let i = 0; i < 30 * 12; i++) { BX.simulate(1 / 30);
        const c = v.state.wheels.filter((q) => q.contact).length; const inAir = c === 0;
        if (inAir) { air++; cur++; airMax = Math.max(airMax, cur); } else { if (wasAir && cur > 4) landings++; cur = 0; }
        wasAir = inAir; hop = Math.max(hop, v.pos.y - (C.y + 1)); upMin = Math.min(upMin, v.up().y); vmax = Math.max(vmax, v.speed * 3.6);
        if (v.pos.z < C.bz - 98) break; }
      G.player.keys.delete('KeyW'); const res = { airSec: +(air / 30).toFixed(1), longestAir: +(airMax / 30).toFixed(2), jumps: landings, hop: +hop.toFixed(1), upMin: +upMin.toFixed(2), kmh: Math.round(vmax), hpLost: Math.round(hp0 - v.health), z: Math.round(v.pos.z - C.bz), up: +v.up().y.toFixed(2) };
      VEH.exit(true); return res;`);
    console.log(t, JSON.stringify(r));
    console.log((r.upMin > 0.3 && r.up > 0.8 && r.jumps >= 2 ? 'PASS ' : 'FAIL ') + t + ': lively hops, stays upright  ' + JSON.stringify(r));
  }
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
};
