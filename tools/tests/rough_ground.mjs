// Vehicles on rough ground: every plane, and a spread of ground vehicles, dropped from the cheat panel onto bumpy,
// sloping ground among trees, must land upright and intact; planes must then take off (Shift, then S), cars drive.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run }) => {
  await page.goto(url('test=1&preset=low&play=creative&seed=qa77&area=fareast'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 600000 });
  const out = await run(`
    const p = G.player, w = G.world, { B, Creatures } = A; if (Creatures) Creatures.enabled = false;
    // a long bumpy slope: heights wander up and down by a block or two, with a few trees and rocks
    const x0 = Math.floor(p.pos.x), z0 = Math.floor(p.pos.z), y0 = w.surfaceY(x0, z0) + 30;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let a = -20; a <= 220; a++) for (let b = -24; b <= 24; b++) {
      const h = ${process.env.FLAT ? 0 : 1} ? Math.round(a * 0.06 + Math.sin(a * 0.23) * 1.3 + Math.sin(b * 0.31 + a * 0.05) * 1.1) : 0;
      for (let k = -3; k <= 12; k++) w.setBlock(x0 + a, y0 + k, z0 + b, k < h ? (k === h - 1 ? B.grass : B.dirt) : 0);
    }
    for (let i = 0; i < 14; i++) { const a = Math.floor(rnd() * 200), b = Math.floor(rnd() * 40 - 20); if (Math.abs(b) < 8) continue; const h = Math.round(a * 0.06 + Math.sin(a * 0.23) * 1.3 + Math.sin(b * 0.31 + a * 0.05) * 1.1); for (let k = 0; k < 5; k++) w.setBlock(x0 + a, y0 + h + k, z0 + b, B.oak_log); for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let k = 4; k < 7; k++) w.setBlock(x0 + a + dx, y0 + h + k, z0 + b + dz, B.oak_leaves); }
    window.__g = { x0, z0, y0 };
    const types = Object.keys(VEH.types).filter((k) => VEH.types[k].phys === 'plane')${process.env.ONLY ? '.filter((k) => ' + JSON.stringify(process.env.ONLY.split(',')) + '.includes(k))' : ''};
    const ground = ['jeep', 'sportscar', 'truck', 'tank', 'armoredcar', 'buggy', 'pickup', 'motorbike'].filter((k) => VEH.types[k]);
    window.__types = types.concat(${process.env.ONLY ? '[]' : 'ground'})${process.env.GROUND ? '.concat(' + JSON.stringify(process.env.GROUND.split(',')) + ')' : ''};
    return { planes: types.length, ground };`);
  const res = {};
  for (const t of await run('return __types')) {
    await run(`const p = G.player, { x0, z0, y0 } = __g; for (const v of [...VEH.list]) VEH.remove(v); p.flying = true; p.pos.set(x0 - 18.5, y0 + 6, z0 + 0.5); p.vel.set(0, 0, 0); return 1`); await sleep(9000);
    res[t] = await run(`
      const p = G.player, w = G.world, { x0, z0, y0 } = __g;
      for (const v of [...VEH.list]) VEH.remove(v);
      p.flying = true; p.pos.set(x0 - 18.5, y0 + 6, z0 + 0.5); p.vel.set(0, 0, 0); p.yaw = p.camYaw = -Math.PI / 2; p.pitch = p.camPitch = 0;
      let v; try { v = Cheats.dropVehicle('${t}'); } catch (e) { return { err: String(e).slice(0, 120) }; }
      if (!v) return { err: 'nothing spawned' };
      const tr = []; const e9 = new A.THREE.Euler(); tr.push(+(v.pos.y - y0).toFixed(2)); tr.push((v.gearPts || v.def.gear || []).map((g) => { const q = v.toWorld(new A.THREE.Vector3(g.x, g.y, g.z), new A.THREE.Vector3()); return [Math.floor(q.x) - x0, Math.floor(q.z) - z0, [0, 1, 2, 3].map((k) => w.getId(Math.floor(q.x), y0 - k, Math.floor(q.z))).join('/'), w.isLoaded(Math.floor(q.x), Math.floor(q.z)) ? 'L' : 'u']; })); for (let i = 0; i < 120; i++) { BX.simulate(1 / 30); if (i % 15 === 0) { e9.setFromQuaternion(v.quat, 'YXZ'); tr.push([i, +(v.pos.y - y0).toFixed(2), +e9.x.toFixed(2), (v.state.gearS || []).map((q) => q.contact ? 1 : 0).join('')]); } }
      const up0 = v.up(v.pos.clone()).y, hp0 = v.health / v.maxHealth, sp0 = v.vel.length();
      const e = new A.THREE.Euler().setFromQuaternion(v.quat, 'YXZ'); const r = { tr, pitch: +e.x.toFixed(2), roll: +e.z.toFixed(2), gy: +(v.pos.y - y0).toFixed(1), up: +up0.toFixed(2), hp: +hp0.toFixed(2), rest: +sp0.toFixed(1), ground: !!v.onGround };
      VEH.enter(v, 0); for (let i = 0; i < 10; i++) BX.simulate(1 / 30);
      const plane = v.def.phys === 'plane', o = v.phys.controls, y1 = v.pos.y, p1 = v.pos.clone();
      v.phys.controls = (vv, c, m) => o.call(v.phys, vv, Object.assign({}, c, plane ? { boost: 1, fw: 0, ws: 0, ud: 0 } : { fw: 1 }), m);
      let air = -1;
      for (let i = 0; i < 900; i++) {
        if (plane && v.state.thr > 0.97 && v.speed > (v.def.vRotate || 30) * 1.1) { VEH.aim.pitch = 0.3; v.state.aimPitch = 0.3; }
        BX.simulate(1 / 30); if (plane && air < 0 && v.pos.y > y1 + 8) { air = i / 30; break; }
        if (!plane && i === 240) break; if (i % 60 === 0) (r.path = r.path || []).push([Math.round(v.pos.x - x0), +(v.pos.y - y0).toFixed(1), Math.round(v.pos.z - z0), +v.speed.toFixed(0), +v.state.thr.toFixed(1), v.state.arcGround ? 'g' : 'a', +(v.state.spd || 0).toFixed(0)].join(' '));
      }
      v.phys.controls = o; VEH.exit(true);
      r.moved = +p1.distanceTo(v.pos).toFixed(0); r.airAt = air; r.hpEnd = +(v.health / v.maxHealth).toFixed(2); r.upEnd = +v.up(v.pos.clone()).y.toFixed(2);
      return r;`);
  }
  console.log(JSON.stringify(res));
  const f = [];
  for (const [t, r] of Object.entries(res)) {
    if (r.err) { f.push(t + ' ' + r.err); continue; }
    if (r.up < 0.8 || r.hp < 0.9) f.push(t + ' landing');
    if (VEH_PLANE(t) ? r.airAt < 0 : r.moved < 15) f.push(t + ' moving');
  }
  function VEH_PLANE(t) { return res[t].airAt !== undefined && res[t].airAt !== -1 ? true : res[t].airAt === -1 && t !== 'jeep' && !['sportscar', 'truck', 'tank', 'armoredcar', 'buggy', 'pickup', 'motorbike'].includes(t); }
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS every vehicle lands and works on rough ground');
};
