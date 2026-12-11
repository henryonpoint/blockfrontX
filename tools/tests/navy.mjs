// Naval play test: battleship stability, driving and salvo; walking on a moving deck; planes parked on and taking off
// from the carrier; a tank riding the landing craft and driving down its ramp.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/navy.mjs --w 480 --h 270
import { startCreative } from './_start.mjs';
const ok = (n, c, i) => console.log((c ? 'PASS ' : 'FAIL ') + n + '  ' + (i || ''));
export default async ({ page, url, ready, run, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=atoll&seed=4242');
  // go to open ocean: search the world generator outward for deep water, then wait for those chunks
  const sea = await run(`const g = G.world.gen, P = G.player; let best = null;
    for (let r = 0; r < 1600 && !best; r += 24) for (let i = 0; i < Math.max(8, r / 6); i++) { const a = i / Math.max(8, r / 6) * 6.283, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r; let ok = true; for (const [dx, dz] of [[0, 0], [70, 0], [-70, 0], [0, 70], [0, -70], [50, 50], [-50, -50]]) if (g.column(x + dx, z + dz, {}).h > SEA - 7) { ok = false; break; } if (ok) { best = [x, z]; break; } }
    if (!best) return null; window.__sea = best; P.flying = true; P.pos.set(best[0], SEA + 14, best[1]); P.vel.set(0, 0, 0); return best;`.replace('SEA - 7', '72 - 7').replace('SEA + 14', '72 + 14'));
  console.log('ocean', JSON.stringify(sea));
  await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; return G.world.isLoaded(Math.floor(p.pos.x) + 60, Math.floor(p.pos.z)) && G.world.isLoaded(Math.floor(p.pos.x) - 60, Math.floor(p.pos.z)) && G.world.missing < 6; }, null, { timeout: 240000 }).catch(() => console.log('ocean chunks slow'));
  await run(`G.__render = G.render; G.render = () => {}; if (A.Creatures) A.Creatures.enabled = false; window.__st = (n, f) => { for (let i = 0; i < n; i++) { G.player.update(1 / 30, G); BX.simulate(1 / 30); if (f) f(i); } }; return 1`);
  const rep = `const rep = (v) => { const e = new A.THREE.Euler().setFromQuaternion(v.quat, 'YXZ'); return { kmh: +(v.speed * 3.6).toFixed(1), up: +v.up().y.toFixed(3), pit: +e.x.toFixed(3), rol: +e.z.toFixed(3), yaw: +e.y.toFixed(2), sub: +(v.submerged || 0).toFixed(2), hp: Math.round(v.health) }; };`;
  const bs = await run(`${rep}
    const msg = VEH.cheatSpawn('battleship'); const v = VEH.list.find((o) => o.def.key === 'battleship'); if (!v) return { msg };
    __st(240); const rest = rep(v);
    VEH.enterAI(v, 0, 'captain'); v.ai = { throttle: 1, steer: 0.25 }; __st(300); const run1 = rep(v);
    v.ai = { throttle: 1, steer: 1 }; const y0 = v.yaw; __st(300); const turned = +(v.yaw - y0).toFixed(2); const run2 = rep(v);
    let shells = 0; const of = VEH.fire; VEH.fire = function () { shells++; return of.apply(this, arguments); };
    v.ai = { throttle: 0.3, steer: 0, aimYaw: v.yaw + 0.6, aimPitch: 0.15, fire: 1 }; __st(90); VEH.fire = of;
    return { msg, rest, run1, turned, run2, shells };`);
  console.log('battleship', JSON.stringify(bs));
  ok('battleship floats upright at rest', bs.rest && bs.rest.up > 0.98 && bs.rest.sub > 0.1, JSON.stringify(bs.rest));
  ok('battleship moves and turns', bs.run1 && bs.run1.kmh > 15 && Math.abs(bs.turned) > 0.3 && bs.run2.up > 0.95, JSON.stringify([bs.run1, bs.turned, bs.run2]));
  ok('battleship fires a salvo', bs.shells >= 9, 'shells ' + bs.shells);
  // the player on the deck while the ship steams and turns
  const deck = await run(`
    const v = VEH.list.find((o) => o.def.key === 'battleship'); v.ai = { throttle: 0.8, steer: 0.6 };
    const P = G.player; P.flying = false; P.pos.copy(v.toWorld(new A.THREE.Vector3(1.5, 6.2 + 0.6, -12.0))); P.vel.set(0, 0, 0); P._deck = null;
    __st(20); const q = v.quat.clone().invert(); const l0 = P.pos.clone().sub(v.pos).applyQuaternion(q);
    let minRel = 9, maxRel = -9; __st(240, () => { const l = P.pos.clone().sub(v.pos).applyQuaternion(v.quat.clone().invert()); minRel = Math.min(minRel, l.y); maxRel = Math.max(maxRel, l.y); });
    const l1 = P.pos.clone().sub(v.pos).applyQuaternion(v.quat.clone().invert());
    return { drift: +l0.distanceTo(l1).toFixed(2), ly: [+minRel.toFixed(2), +maxRel.toFixed(2)], onGround: P.onGround, kmh: +(v.speed * 3.6).toFixed(1) };`);
  console.log('deck', JSON.stringify(deck));
  ok('player stays put on a moving, turning deck', deck.drift < 1.0 && deck.ly[0] > 6.0 && deck.ly[1] < 7.0, JSON.stringify(deck));
  const cv = await run(`${rep}
    for (const o of [...VEH.list]) VEH.remove(o); G.player.pos.y += 0;
    const msg = VEH.cheatSpawn('carrier'); const c = VEH.list.find((o) => o.def.key === 'carrier'); if (!c) return { msg };
    __st(120); const rest = rep(c);
    const p1 = VEH.carrierPlane(c, 'fighter', -3.5, 30), p2 = VEH.carrierPlane(c, 'divebomber', 4.5, 42);
    __st(90); const q = () => c.quat.clone().invert(); const loc = (p) => p.pos.clone().sub(c.pos).applyQuaternion(q());
    const a0 = loc(p1);
    VEH.enterAI(c, 0, 'captain'); c.ai = { throttle: 0.7, steer: 0.4 }; __st(240);
    const a1 = loc(p1), b1 = loc(p2);
    // launch: a fighter on the catapult, the player flies it off the bow
    const f = VEH.carrierLaunch(c, 'fighter'); __st(30);
    VEH.enter(f); VEH.aim.yaw = f.yaw; VEH.aim.pitch = 0.1; let off = -1; let minY = 99;
    G.player.keys.add('ShiftLeft'); __st(240, (i) => { const l = loc(f); if (off < 0 && !f.state.arcGround && l.y > 13) off = +(i / 30).toFixed(1); }); G.player.keys.delete('ShiftLeft');
    const fl = loc(f), fr = rep(f); VEH.exit(true);
    return { msg, rest, parkedDrift: +a0.distanceTo(a1).toFixed(2), p1y: +a1.y.toFixed(2), p2y: +b1.y.toFixed(2), p1hp: Math.round(p1.health), off, fighterLocal: [Math.round(fl.y), Math.round(fl.z)], fighter: fr, carrierKmh: +(c.speed * 3.6).toFixed(1) };`);
  console.log('carrier', JSON.stringify(cv));
  ok('carrier floats upright', cv.rest && cv.rest.up > 0.98, JSON.stringify(cv.rest));
  ok('planes stay parked on the moving deck', cv.parkedDrift < 1.5 && cv.p1y > 10.5 && cv.p2y > 10.5, JSON.stringify(cv));
  ok('a fighter takes off from the carrier', cv.off > 0, JSON.stringify(cv));
  const lc = await run(`${rep}
    for (const o of [...VEH.list]) VEH.remove(o);
    G.player.flying = true; G.player.pos.set(__sea[0], 86, __sea[1]); G.player.vel.set(0, 0, 0);
    for (let k = 0; k < 120 && !(G.world.isLoaded(Math.floor(__sea[0]) + 40, Math.floor(__sea[1])) && G.world.missing < 6); k++) await wait(500);
    const msg = VEH.cheatSpawn('tanklander'); const s = VEH.list.find((o) => o.def.key === 'tanklander'); if (!s) return { msg };
    __st(90); const rest = rep(s);
    VEH.model('tank'); const p = s.toWorld(new A.THREE.Vector3(0, 0.45 + VEH.types.tank.spawnY + 0.1, 0)); const t = VEH.spawn('tank', [p.x, p.y, p.z], s.yaw); t.pos.copy(p);
    __st(60); const q = () => s.quat.clone().invert(); const loc = (o) => o.pos.clone().sub(s.pos).applyQuaternion(q());
    const t0 = loc(t);
    const tr = []; VEH.enterAI(s, 0, 'coxswain'); s.ai = { throttle: 0.8, steer: 0.4 }; __st(240, (i) => { if (i % 20 === 0) { const e = new A.THREE.Euler().setFromQuaternion(t.quat.clone().premultiply(s.quat.clone().invert()), 'YXZ'); tr.push([+t.up().y.toFixed(2), +e.x.toFixed(2), +e.z.toFixed(2), t._deck === s ? 1 : 0, t.asleep ? 1 : 0, t.state.wheels.filter((w) => w.contact).length]); } }); const t1 = loc(t);
    s.ai = { throttle: 0, steer: 0 }; __st(120); s.state.ramp = 1; __st(90);
    VEH.enter(t); let minZ = 99, ys = []; G.player.keys.add('KeyW'); __st(150, (i) => { const l = loc(t); minZ = Math.min(minZ, l.z); if (i % 30 === 0) ys.push(+l.y.toFixed(1)); }); G.player.keys.delete('KeyW'); VEH.exit(true);
    return { tr, msg, rest, rideDrift: +t0.distanceTo(t1).toFixed(2), tankY: +t1.y.toFixed(2), tankUp: +t.up().y.toFixed(2), minZ: +minZ.toFixed(1), ys };`);
  console.log('lander', JSON.stringify(lc));
  ok('a tank rides the landing craft', lc.rideDrift < 1.5 && lc.tankY > 0.2, JSON.stringify(lc));
  ok('the tank drives down the lowered ramp', lc.minZ < -14, JSON.stringify(lc));
  // carrier sorties, driven straight through the navy system: a carrier on station and an enemy destroyer 350 m off
  const so = await run(`for (const o of [...VEH.list]) VEH.remove(o);
    G.player.flying = true; G.player.pos.set(__sea[0], 86, __sea[1]);
    const c = VEH.list.find((o) => o.def.key === 'carrier') || (VEH.cheatSpawn('carrier'), VEH.list.find((o) => o.def.key === 'carrier')); if (!c) return { msg: 'no carrier' };
    c.team = 1; Navy.crew(c, 1); c.nav = { team: 1, anchor: c.pos.clone(), mode: 'station', t: 0, kind: 'carrier', battle: true, sortieT: 1 }; Navy.ships.push(c);
    const e = VEH.spawn('destroyer', [c.pos.x + 350, c.pos.y, c.pos.z], 0, { team: 2 });
    let launched = 0, maxAlt = 0, shots = 0; const of = VEH.fire; VEH.fire = function (k, p, vel, src) { if (src && src.nav && src.nav.carrier) shots++; return of.apply(this, arguments); };
    for (let i = 0; i < 30 * 50; i++) { BX.simulate(1 / 30); launched = Math.max(launched, Navy.planes.length); for (const p of Navy.planes) maxAlt = Math.max(maxAlt, p.pos.y - c.pos.y); }
    VEH.fire = of; const modes = Navy.planes.map((p) => p.nav.mode);
    for (const p of [...Navy.planes]) VEH.remove(p); Navy.ships.length = 0; Navy.planes.length = 0;
    return { launched, maxAlt: Math.round(maxAlt), shots, modes, destroyerHp: Math.round(e.health) };`);
  console.log('sorties', JSON.stringify(so));
  ok('the carrier launches a sortie that climbs and attacks', so.launched > 0 && so.maxAlt > 30 && so.shots > 0, JSON.stringify(so));
  const errs = logs.filter((l) => /pageerror|error/i.test(l) && !/GPU stall|X3595/.test(l));
  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
};
