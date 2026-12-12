// Long flight with real key events: take-off on W, level flight, throttle right back with S at altitude, stick pull
// and push on the arrows, turns, two minutes straight ahead (outrunning the world's chunk loading), the Escape menu and
// back, then real frames. Checks the plane never freezes, falls out of the sky or loses its controls.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/flight_long.mjs --w 480 --h 270
import { startCreative } from './_start.mjs';
const ok = (n, c, i) => console.log((c ? 'PASS ' : 'FAIL ') + n + '  ' + (i || ''));
export default async ({ page, url, ready, run, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=heartlands&seed=4242');
  const type = process.env.PLANE || 'fighter';
  const sp = await run(`G.__render = G.render; G.render = () => {}; if (A.Creatures) A.Creatures.enabled = false;
    G.player.yaw = 0; const m = VEH.cheatSpawn('${type}'); const v = VEH.list.find((o) => o.def.key === '${type}'); if (!v) return { m }; VEH.enter(v); window.__pl = v;
    window.__fs = (n) => { const out = []; for (let i = 0; i < n; i++) { BX.simulate(1 / 30); if (i % 30 === 0) out.push(window.__samp()); } return out; };
    window.__samp = () => { const v = __pl, g = G.world; const x = Math.floor(v.pos.x), z = Math.floor(v.pos.z); const gy = g.isLoaded(x, z) ? g.surfaceY(x, z) + 1 : null; const e = new A.THREE.Euler().setFromQuaternion(v.quat, 'YXZ'); return { pit: +e.x.toFixed(2), t: +v.age.toFixed(1), y: Math.round(v.pos.y), agl: gy === null ? null : Math.round(v.pos.y - gy), kmh: Math.round(v.speed * 3.6), thr: +v.state.thr.toFixed(2), gnd: v.state.arcGround ? 1 : 0, hp: Math.round(v.health), loaded: gy !== null ? 1 : 0, x: Math.round(v.pos.x), z: Math.round(v.pos.z) }; };
    return { m, air: !v.onGround };`);
  console.log('spawn', JSON.stringify(sp));
  const phase = async (name, keys, secs) => {
    for (const k of keys) await page.keyboard.down(k);
    const s = await run(`return __fs(${Math.round(secs * 30)})`);
    for (const k of keys) await page.keyboard.up(k);
    const ys = s.map((q) => q.y), kmh = s.map((q) => q.kmh);
    const frozen = s.length > 2 && s.slice(1).some((q, i) => q.x === s[i].x && q.z === s[i].z && q.y === s[i].y && !q.gnd);
    const r = { pit: s[s.length - 1].pit, name, y0: ys[0], y1: ys[ys.length - 1], ymin: Math.min(...ys), kmhMin: Math.min(...kmh), kmhMax: Math.max(...kmh), thr: s[s.length - 1].thr, gnd: s[s.length - 1].gnd, hp: s[s.length - 1].hp, unloaded: s.filter((q) => !q.loaded).length, frozen };
    console.log(name, JSON.stringify(r));
    return r;
  };
  const tk = await phase('takeoff W', ['KeyW'], 12);
  ok('W alone takes off and climbs', !tk.gnd && tk.y1 > tk.y0 + 10, JSON.stringify(tk));
  const lv = await phase('level, hands off', [], 15);
  ok('hands off it keeps flying', lv.kmhMin > 150 && !lv.gnd && Math.abs(lv.y1 - lv.y0) < 60, JSON.stringify(lv));
  const sl = await phase('S held: throttle right back at altitude', ['KeyS'], 8);
  const sl2 = await phase('after throttling back', [], 15);
  ok('throttle back at altitude does not drop it out of the sky', sl2.kmhMin > 120 && sl2.y1 > sl2.y0 - 40 && !sl2.gnd, JSON.stringify([sl, sl2]));
  await phase('W: throttle up again', ['KeyW'], 4);
  const pu = await phase('Down arrow: nose up', ['ArrowDown'], 3);
  ok('the down arrow pulls the nose up', pu.y1 > pu.y0 + 5, JSON.stringify(pu));
  const pd = await phase('Up arrow: nose down', ['ArrowUp'], 2.5);
  ok('the up arrow pushes the nose down', pd.pit < -0.05, JSON.stringify(pd));
  const rel = await phase('let go of the stick', [], 6);
  ok('let go, the nose eases back toward level', Math.abs(rel.pit) < 0.2, JSON.stringify(rel));
  await phase('recover', [], 5);
  const tl = await phase('A: turn left', ['KeyA'], 6), tr = await phase('Right arrow: turn right', ['ArrowRight'], 6);
  const far = await phase('two minutes straight ahead', [], 120);
  ok('flies on over chunks that have not loaded', !far.frozen && far.kmhMin > 150 && far.ymin > 0, JSON.stringify(far));
  // the Escape menu and back: the seat and the controls survive
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  const mid = await run(`return { seated: !!VEH.seated, state: G.state }`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  await run(`if (G.state !== 'playing' && G.resume) G.resume(); return G.state`);
  const back = await phase('W after the menu', ['KeyW'], 3);
  const ctl = await run(`return { seated: !!VEH.seated && VEH.seated.v === __pl, state: G.state, thr: __pl.state.thr }`);
  ok('seat and throttle work after the Escape menu', ctl.seated && back.thr > 0.9, JSON.stringify([mid, ctl, back]));
  // real frames: the game loop runs on its own for a while with W held
  await run(`G.render = G.__render; return 1`);
  const r0 = await run(`return __samp()`);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(25000); await page.keyboard.up('KeyW');
  const r1 = await run(`return Object.assign(__samp(), { fps: window.__stats().fps })`);
  const moved = Math.hypot(r1.x - r0.x, r1.z - r0.z);
  console.log('real frames', JSON.stringify({ r0, r1, moved: Math.round(moved) }));
  ok('keeps flying in real frames', moved > 20 && r1.kmh > 150 && !r1.gnd, JSON.stringify({ moved: Math.round(moved), r1 }));
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  ok('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
};
