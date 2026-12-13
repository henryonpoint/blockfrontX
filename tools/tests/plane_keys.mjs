// Plane keys as Henry wants them (real key events): Shift raises the throttle, C lowers it, S lifts the nose, W
// lowers it, A and D bank and turn. Hands off it must fly steadily (no up and down bobbing) and hold its attitude.
import { startCreative } from './_start.mjs';
const ok = (n, c, i) => console.log((c ? 'PASS ' : 'FAIL ') + n + '  ' + (i || ''));
export default async ({ page, url, ready, run }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=heartlands&seed=4242');
  await run(`G.__render = G.render; G.render = () => {}; if (A.Creatures) A.Creatures.enabled = false;
    const p = G.player; p.pos.y += 260; VEH.cheatSpawn('fighter'); const v = VEH.list.find((o) => o.def.key === 'fighter'); VEH.enter(v); window.__pl = v;
    v.pos.set(p.pos.x, Math.max(p.pos.y, 330), p.pos.z); v.onGround = false; v.state.arcGround = false; v.state.spd = 70; v.state.thr = 0.6; VEH.aim.yaw = v.yaw; VEH.aim.pitch = 0;
    window.__run = (n) => { const ys = [], s0 = { y: v.pos.y, thr: v.state.thr, yaw: v.yaw }; for (let i = 0; i < n; i++) { BX.simulate(1 / 30); if (i % 10 === 0) ys.push(v.vel.y); }
      let flips = 0; for (let i = 3; i < ys.length; i++) if (Math.sign(ys[i]) !== Math.sign(ys[i - 1]) && Math.abs(ys[i] - ys[i - 1]) > 0.6) flips++;
      _e2.setFromQuaternion(v.quat, 'YXZ'); return { dy: +(v.pos.y - s0.y).toFixed(1), dthr: +(v.state.thr - s0.thr).toFixed(2), thr: +v.state.thr.toFixed(2), dyaw: +Math.atan2(Math.sin(v.yaw - s0.yaw), Math.cos(v.yaw - s0.yaw)).toFixed(2), pitch: +_e2.x.toFixed(2), roll: +_e2.z.toFixed(2), flips, hp: Math.round(v.health), kmh: Math.round(v.speed * 3.6) }; };
    window._e2 = new A.THREE.Euler(); return 1`);
  const hold = async (keys, secs) => { for (const k of keys) await page.keyboard.down(k); const r = await run(`return __run(${Math.round(secs * 30)})`); for (const k of keys) await page.keyboard.up(k); return r; };
  let r = await hold([], 20); ok('hands off: steady, no bobbing', r.flips <= 1 && Math.abs(r.dy) < 25 && r.hp > 0, JSON.stringify(r));
  r = await hold(['ShiftLeft'], 2); ok('Shift raises the throttle', r.dthr > 0.2, JSON.stringify(r));
  r = await hold(['KeyC'], 2); ok('C lowers the throttle', r.dthr < -0.2, JSON.stringify(r));
  await hold(['ShiftLeft'], 2);
  r = await hold(['KeyS'], 1.5); const up = r; ok('S lifts the nose', r.pitch > 0.15, JSON.stringify(r)); ok('S leaves the throttle alone', r.dthr === 0, JSON.stringify(r));
  r = await hold([], 4); ok('let go: it keeps the climb (holds attitude) and climbs smoothly', r.pitch > 0.1 && r.dy > 10 && r.flips <= 1, JSON.stringify(r));
  r = await hold(['KeyW'], 2.5); ok('W lowers the nose', r.pitch < up.pitch - 0.2, JSON.stringify(r)); ok('W leaves the throttle alone', r.dthr === 0, JSON.stringify(r));
  r = await hold(['KeyW'], 2.5); ok('W keeps pushing into a steep dive', r.pitch < -0.8, JSON.stringify(r)); await hold(['KeyS'], 2.5);
  await hold(['KeyS'], 1.2); r = await hold(['KeyA'], 1); ok('A banks and turns left', r.dyaw > 0.15, JSON.stringify(r));
  r = await hold(['KeyD'], 1); ok('D banks and turns right', r.dyaw < -0.15, JSON.stringify(r));
};
