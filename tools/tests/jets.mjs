// The modern jets in the air: each must build, hold together at full throttle, reach a good speed, show its flame,
// move its canards, nozzles or swing wings, and fire every weapon without hitting itself.
import { startCreative } from './_start.mjs';
const ok = (n, c, i) => console.log((c ? 'PASS ' : 'FAIL ') + n + '  ' + (i || ''));
export default async ({ page, url, ready, run, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&area=fareast&seed=qa77');
  await run('G.__render = G.render; G.render = () => {}; if (A.Creatures) A.Creatures.enabled = false; const p = G.player; p.flying = true; p.pos.y += 260; window.__home = p.pos.clone(); return 1');
  for (const t of ['jet', 'stealth', 'argent', 'gale', 'thresher', 'umbra', 'tern']) {
    const home = async () => { await run('const p = G.player; p.pos.copy(__home); p.vel.set(0, 0, 0); return 1');  };
    await run('for (const v of [...VEH.list]) VEH.remove(v); return 1'); await home();
    const r = await run(`const p = G.player; for (const v of [...VEH.list]) VEH.remove(v); p.pos.copy(__home); p.vel.set(0, 0, 0);
      const v = VEH.spawn('${t}', [p.pos.x, 420, p.pos.z], 0); VEH.enter(v, 0); window.__hits = []; const dm = v.damage; if (dm) v.damage = function (...a) { __hits.push(a.map((x) => typeof x === 'number' || typeof x === 'string' ? x : x && (x.kind || x.name || x.key || (x.def && x.def.key) || Object.keys(x).slice(0, 6).join())).join('/').slice(0, 100)); return dm.apply(this, a); }; v.flown = true; v.vel.set(0, 0, -90); v.onGround = false; v.state.arcGround = false; v.state.spd = 90; v.state.thr = 1; VEH.aim.yaw = v.yaw; VEH.aim.pitch = 0.05;
      const o = v.phys.controls, set = { boost: 1, fw: 0, ws: 0, ud: 0 }; v.phys.controls = (vv, c, m) => o.call(v.phys, vv, Object.assign({}, c, set), m);
      const step = (n) => { for (let i = 0; i < n; i++) BX.simulate(1 / 30); };
      step(150); v.phys.visual(v, 0.033, G.world); const sp = v.speed, hp = v.health / v.maxHealth, N = v.nodes, sweep = N.sweepL ? N.sweepL.g.rotation.y : null, flame = v.state.flame, burn = v.state.burn;
      let canard = 0, vector = 0; for (let i = 0; i < 20; i++) { v.ctl.pitch = 1; v.phys.visual(v, 0.033, G.world); if (N.canard) canard = Math.max(canard, Math.abs(N.canard.g.rotation.x)); if (N.vector) vector = Math.max(vector, Math.abs(N.vector.g.rotation.x)); }
      v.pos.set(__home.x, 420, __home.z); p.pos.copy(v.pos); v.vel.set(0, 0, -120); window.__sp = sp;
      return { sp: +sp.toFixed(0), vmax: v.def.vmax, hp, flame: +(flame || 0).toFixed(2), ab: v.def.afterburner || 0, plumes: v.plumes ? v.plumes.length : 0, sweep, canard: N.canard ? +canard.toFixed(2) : null, vector: N.vector ? +vector.toFixed(2) : null, dead: !!v.dead };`);
    ok(t + ' flies', !r.dead && r.hp > 0.95 && r.sp > 100, JSON.stringify(r));
    if (r.ab) ok(t + ' afterburner lights', r.flame > 0.8 && r.plumes > 0);
    if (r.sweep !== null) ok(t + ' wings sweep at speed', Math.abs(r.sweep) > 0.7);
    if (r.canard !== null) ok(t + ' canards move', r.canard > 0.1);
    if (r.vector !== null) ok(t + ' nozzles vector', r.vector > 0.1);
    
    // real mouse buttons: left for guns, right for missiles, bombs and rockets
    const s = await run('const v = VEH.list[0]; const a = v.ammo; v.pos.set(__home.x, 420, __home.z); v.quat.set(0, 0, 0, 1); v.state.spd = 120; v.vel.set(0, 0, -120); VEH.aim.yaw = 0; VEH.aim.pitch = 0; window.__a0 = JSON.stringify(a); window.__h0 = v.health; return 1');
    for (const button of ['left', 'right']) { await page.mouse.move(480, 270); await page.mouse.down({ button }); await run('for (let i = 0; i < 45; i++) BX.simulate(1 / 30); return 1'); await page.mouse.up({ button }); }
    const q = await run(`const v = VEH.list.find((o) => o.def.key === '${t}'); return v ? { ammo: v.ammo, hits: __hits.slice(0, 4), alt: +(v.pos.y).toFixed(0), driver: !!v.driver, hurt: +(window.__h0 - v.health).toFixed(1), dead: !!v.dead, weapons: v.def.seats[0].weapons.map((w) => [w.name, w.ammo]) } : { gone: true }`);
    ok(t + ' fires and does not hit itself', !q.gone && !q.dead && q.hurt < 1 && q.weapons.every(([n, a]) => a === undefined || q.ammo[n] < a), JSON.stringify(q));
    await run('VEH.exit(true); return 1');
  }
  const errs = (logs || []).filter((l) => /error/i.test(String(l)) && !/ReadPixels|ERR_|net::/.test(String(l))); ok('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
};
