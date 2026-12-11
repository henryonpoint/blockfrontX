import { startCreative } from './_start.mjs';
// People: draw call and triangle cost of 32 soldiers (old build, then new), then close, mid and far pictures of the
// new figures walking, running, crouching, aiming, reloading and dying on a cleared stone pad.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/people_look.mjs --w 960 --h 540  (OLD=1 also measures frontlines_old.html)
const PAD = `
  const p = G.player; A.Creatures.enabled = false;
  const bx = Math.floor(p.pos.x), bz = Math.floor(p.pos.z), by = Math.floor(p.pos.y) + 3;
  for (let x = -14; x <= 14; x++) for (let z = -40; z <= 8; z++) { BX.edit.set(bx + x, by - 1, bz + z, A.B.stone_bricks); for (let y = 0; y < 7; y++) BX.edit.set(bx + x, by + y, bz + z, 0); }
  p.pos.set(bx + 0.5, by, bz + 4.5); p.yaw = 0; p.pitch = -0.1; p.flying = false; G.player.selected = 8;
  window.__pad = { bx, by, bz }; `;
const ARMY = `const {bx, by, bz} = window.__pad; const eras = ['ww2', 'modern', 'ancient', 'moon'];
  for (let i = 0; i < 32; i++) { const s = A.Soldiers.spawn(1 + (i % 2), ['assault','medic','support','recon','engineer'][i % 5], new A.THREE.Vector3(bx - 10 + (i % 8) * 2.8, by, bz - 8 - Math.floor(i / 8) * 6), { era: eras[Math.floor(i / 8)], yaw: 0 }); s.aiming = i % 3 === 0; }
  return 1`;
async function measure(page, run, label) {
  await page.waitForTimeout(6000);
  const a = await run('return window.__stats()');
  await run(ARMY);
  await page.waitForTimeout(9000);
  const b = await run('return window.__stats()');
  console.log(label, JSON.stringify({ empty: { calls: a.calls, tris: a.tris }, army32: { calls: b.calls, tris: b.tris }, soldierCalls: b.calls - a.calls, soldierTris: b.tris - a.tris }));
}
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const q = 'test=1&preset=low&play=creative&seed=4242';
  if (process.env.OLD) {
    await startCreative({ page, url: (qq) => url(qq).replace('frontlines.html', 'frontlines_old.html'), ready }, q);
    await run(PAD); await measure(page, run, 'OLD');
  }
  await startCreative({ page, url, ready }, q);
  await run(PAD); if (process.env.MEASURE) await measure(page, run, 'NEW');
  await check();
  // clear the army, set up the showcase
  await run(`for (const s of [...A.Soldiers.list]) A.Soldiers.remove(s);
    const {bx, by, bz} = window.__pad; const V = (x, z) => new A.THREE.Vector3(bx + x, by, bz + z);
    const mk = (team, era, x, z, beh) => { const s = A.Soldiers.spawn(team, 'assault', V(x, z), { era, yaw: 0 }); const o = { x: bx + x, z: bz + z, t: Math.random() * 6 };
      s.brain = { onHurt() {}, mode: 'show', think(dt) { o.t += dt; let wx = 0, wz = 0, sp = 0;
        if (beh === 'walk' || beh === 'run' || beh === 'crouch') { const R = 2.2; const a = o.t * (beh === 'run' ? 1.6 : 0.65); const tx = o.x + Math.cos(a) * R, tz = o.z + Math.sin(a) * R; wx = tx - s.pos.x; wz = tz - s.pos.z; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; sp = beh === 'run' ? 5.2 : beh === 'crouch' ? 1.4 : 1.7; s.yaw = Math.atan2(wx, wz); }
        if (beh === 'strafe') { wx = Math.sin(o.t * 0.8) > 0 ? 1 : -1; sp = 2; s.yaw = 0; s.aiming = true; }
        s.crouching = beh === 'crouch' && sp < 2;
        if (beh === 'aim') { s.aiming = true; s.pitch = 0.05; if (Math.sin(o.t * 5) > 0.9 && s.fireT <= 0) s.fireT = 0.06; }
        if (beh === 'reload') { s.aiming = false; if (s.reloadT < 0) s.reloadT = 0; }
        s.physics(dt, wx, wz, sp, false); } }; return s; };
    mk(1, 'ww2', -3, -2, 'idle'); mk(2, 'ww2', -1, -3, 'walk'); mk(1, 'modern', 1.5, -3.5, 'aim'); mk(2, 'modern', 3.5, -2.5, 'reload');
    mk(1, 'ancient', -4, -7, 'run'); mk(2, 'moon', 0, -8, 'strafe'); mk(1, 'ww2', 4, -7, 'crouch');
    const c = A.Soldiers.civilian(V(-1.5, -11.5), {}); c.brain = { onHurt() {}, think(dt) { c.physics(dt, 0, 0, 0, false); } };
    return A.Soldiers.list.length`);
  console.log('verts', JSON.stringify(await run(`const P = window.PeopleModels; return { ww2: P.body('ww2', 1, 0, 0).attributes.position.count, ww2lod: P.body('ww2', 1, 0, 1).attributes.position.count, modern: P.body('modern', 2, 1, 0).attributes.position.count, tris0: P.body('ww2', 1, 0, 0).index.count / 3, tris1: P.body('ww2', 1, 0, 1).index.count / 3, gun: P.gun('talbot').index.count / 3 }`)));
  const cam = (x, y, z, yaw, pitch) => run(`const p = G.player, {bx, by, bz} = window.__pad; p.flying = true; p.vel.set(0, 0, 0); p.pos.set(bx + ${x}, by + ${y}, bz + ${z}); p.yaw = ${yaw}; p.pitch = ${pitch}; return 1`);
  await cam(-3, 0, -0.3, 0, -0.1); await page.waitForTimeout(9000); await shot('p_face');
  await cam(1.5, 0, -1.7, 0, -0.08); await page.waitForTimeout(4000); await shot('p_aimer');
  await cam(3.5, 0, -0.6, 0, -0.15); await page.waitForTimeout(4000); await shot('p_reload');
  await cam(0, 0, 1.2, 0, -0.12); await page.waitForTimeout(4000); await shot('p_close');
  await cam(-5.5, 0.2, 0.5, -0.75, -0.14); await page.waitForTimeout(5000); await shot('p_side');
  await cam(0, 0.6, 9, 0, -0.08); await page.waitForTimeout(5000); await shot('p_mid');
  await cam(0, 3.5, 22, 0, -0.16); await page.waitForTimeout(5000); await shot('p_far');
  await cam(1.5, 0, 0.5, 0, -0.2);
  await run(`const L = A.Soldiers.list; L[2].die(null, 'shot', { dir: new A.THREE.Vector3(0, 0, -1) }); L[3].die(null, 'shot', { dir: new A.THREE.Vector3(0, 0, 1) }); return 1`);
  await page.waitForTimeout(1500); await shot('p_death1');
  await page.waitForTimeout(2500); await shot('p_death2');
  await run(`const {bx, by, bz} = window.__pad; const v = VEH.spawn('jeep', [bx - 6, by + 1, bz - 20], 0.6, { team: 1 }); v.seats[0].occupant = {}; v.seats[1].occupant = {}; return 1`);
  await cam(-2.5, 0.8, -15, 0.75, -0.2); await page.waitForTimeout(6000); await shot('p_crew');
  await check();
};
