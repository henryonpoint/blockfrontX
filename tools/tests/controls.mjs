// Vehicle controls with real key events, one class at a time: planes (Shift C throttle, W S pitch, A D turn),
// helicopters (Shift climb, C descend, W S fly), jetpack and airship (Shift up), cars (W S A D, Shift boost),
// boats (W S A D). Prints each class's hint keys and checks each key does what the hint says.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/controls.mjs --w 480 --h 270
import { startCreative } from './_start.mjs';
const ok = (n, c, i) => console.log((c ? 'PASS ' : 'FAIL ') + n + '  ' + (i || ''));
export default async ({ page, url, ready, run, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=heartlands&seed=4242');
  await run(`G.__render = G.render; G.render = () => {}; if (A.Creatures) A.Creatures.enabled = false;
    { const P = G.player, w = G.world, B = A.B, bx = Math.floor(P.pos.x), bz = Math.floor(P.pos.z); let top = 0;
      for (let x = bx - 30; x <= bx + 30; x += 6) for (let z = bz - 60; z <= bz + 30; z += 6) top = Math.max(top, w.surfaceY(x, z));
      for (let x = bx - 32; x <= bx + 32; x++) for (let z = bz - 70; z <= bz + 32; z++) { w.setBlock(x, top + 1, z, B.stone); for (let k = 2; k < 30; k++) w.setBlock(x, top + k, z, 0); }
      P.pos.set(bx + 0.5, top + 2.1, bz + 0.5); P.vel.set(0, 0, 0); window.__padInfo = { top, bx, bz, under: w.getId(bx, top + 1, bz), stone: B.stone }; }
    window.__P0 = window.__P0 || G.player.pos.clone(); window.__get = async (t, air) => { if (VEH.seated) VEH.exit(true); for (const o of [...VEH.list]) VEH.remove(o); G.player.flying = false; G.player.pos.copy(__P0); G.player.vel.set(0, 0, 0); G.player.yaw = 0; for (let k = 0; k < 240 && !(G.world.isLoaded(Math.floor(__P0.x), Math.floor(__P0.z) - 14) && G.world.missing < 6); k++) await new Promise((r) => setTimeout(r, 250)); VEH.model(t); const pi = window.__padInfo, m = 'direct'; const v = VEH.spawn(t, [__P0.x, pi.top + 2 + VEH.types[t].spawnY, __P0.z - 14], 0); if (!v) return { fail: m + ' at ' + [G.player.pos.x, G.player.pos.y, G.player.pos.z].map(Math.round) + ' pad ' + JSON.stringify(window.__padInfo) };
      if (air) { v.pos.y += 60; v.vel.set(-Math.sin(v.yaw) * 70, 0, -Math.cos(v.yaw) * 70); v.onGround = false; v.flown = true; }
      VEH.enter(v); window.__v = v; for (let i = 0; i < 20; i++) BX.simulate(1 / 30); return { m, hints: VEH.hintsFor(v, VEH.seated.seat).map((h) => h[0] + ': ' + h[1]).join(' | ') }; };
    window.__s = () => { const v = __v, e = new A.THREE.Euler().setFromQuaternion(v.quat, 'YXZ'); return { y: +v.pos.y.toFixed(1), yaw: +e.y.toFixed(3), pit: +e.x.toFixed(3), kmh: +(v.speed * 3.6).toFixed(1), hk: +(Math.hypot(v.vel.x, v.vel.z) * 3.6).toFixed(1), thr: v.state.thr !== undefined ? +v.state.thr.toFixed(2) : null, x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), skip: v._skip, asleep: v.asleep, rotor: v.state.rotor }; };
    return 1`);
  const hold = async (keys, secs) => { const a = await run(`return __s()`); for (const k of keys) await page.keyboard.down(k); await run(`for (let i = 0; i < ${Math.round(secs * 30)}; i++) BX.simulate(1 / 30); return 1`); for (const k of keys) await page.keyboard.up(k); const b = await run(`return __s()`); return { a, b }; };
  const table = [];
  // planes
  let h = await run(`return await __get('fighter', true)`); table.push(['plane', h && h.hints]);
  let r = await hold(['ShiftLeft'], 2); const thrUp = r.b.thr - 0.95;
  r = await hold(['KeyC'], 1); const thrDn = r.b.thr - r.a.thr;
  await hold(['ShiftLeft'], 2);
  r = await hold(['KeyS'], 1.5); const sPit = r.b.pit, sThr = r.b.thr - r.a.thr;
  await hold([], 3);
  r = await hold(['KeyW'], 1.5); const wPit = r.b.pit, wThr = r.b.thr - r.a.thr;
  await hold([], 3);
  r = await hold(['KeyA'], 2); const aYaw = r.b.yaw - r.a.yaw;
  ok('plane: Shift raises and C lowers the throttle', thrUp >= 0 && thrDn < -0.3, JSON.stringify({ thrUp, thrDn }));
  ok('plane: S nose up, W nose down, neither touches the throttle', sPit > 0.1 && wPit < -0.1 && Math.abs(sThr) < 0.01 && Math.abs(wThr) < 0.01, JSON.stringify({ sPit, wPit, sThr, wThr }));
  ok('plane: A turns left', aYaw > 0.1 || aYaw < -6, JSON.stringify({ aYaw }));
  // helicopter
  h = await run(`return await __get('heli', false)`); table.push(['heli', h && (h.hints || h.fail)]);
  await hold([], 1);
  r = await hold(['ShiftLeft'], 6); const hUp = r.b.y - r.a.y;
  r = await hold(['KeyC'], 3); const hDn = r.b.y - r.a.y;
  r = await hold(['KeyW'], 4); const hFw = Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z);
  ok('helicopter: Shift climbs, C descends, W flies forward', hUp > 3 && hDn < -2 && hFw > 8, JSON.stringify({ hUp, hDn, hFw }));
  // jetpack and airship
  h = await run(`return await __get('jetpack', false)`); table.push(['jetpack', h && (h.hints || h.fail)]);
  r = await hold(['ShiftLeft'], 2); ok('jetpack: Shift lifts off', r.b.y - r.a.y > 2, JSON.stringify(r));
  h = await run(`return await __get('blimp', false)`); table.push(['airship', h && (h.hints || h.fail)]);
  r = await hold(['ShiftLeft'], 4); ok('airship: Shift climbs', r.b.y - r.a.y > 2, JSON.stringify(r));
  // car
  h = await run(`return await __get('jeep', false)`); table.push(['car', h && (h.hints || h.fail)]);
  r = await hold(['KeyW'], 1.5); const cFw = Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z), v1 = r.b.hk;
  r = await hold(['KeyW', 'ShiftLeft'], 0.8); const v2 = r.b.hk;
  r = await hold(['KeyW', 'KeyA'], 0.8); const cYaw = r.b.yaw - r.a.yaw;
  r = await hold(['KeyS'], 1.2); const cSlow = r.b.hk;
  ok('car: W drives, Shift boosts, A steers, S brakes', cFw > 5 && v2 >= v1 && Math.abs(cYaw) > 0.1 && cSlow < v2, JSON.stringify({ cFw, v1, v2, cYaw, cSlow }));
  // boat (if there is water near)
  h = null; // boats are checked over water by tools/tests/navy.mjs (this pad is dry land)
  if (h && h.hints) { table.push(['boat', h.hints]); r = await hold(['KeyW'], 3); ok('boat: W sails', Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z) > 5, JSON.stringify(r)); }
  else console.log('boat: no water near the spawn, skipped');
  for (const [k, t] of table) console.log('KEYS ' + k + ': ' + t);
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  ok('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
};
