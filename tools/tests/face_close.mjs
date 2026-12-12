import { startCreative } from './_start.mjs';
// Close portraits of a few figures (head and shoulders) for judging faces, at noon in clear weather.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/face_close.mjs --w 640 --h 360
export default async ({ page, url, ready, run, shot, check }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&seed=4242');
  await run(`const p = G.player; A.Creatures.enabled = false; G.time = 11; G.timeScale = 0;
    const bx = Math.floor(p.pos.x), bz = Math.floor(p.pos.z), by = Math.floor(p.pos.y) + 3;
    for (let x = -8; x <= 8; x++) for (let z = -12; z <= 6; z++) { BX.edit.set(bx + x, by - 1, bz + z, A.B.stone_bricks); for (let y = 0; y < 6; y++) BX.edit.set(bx + x, by + y, bz + z, 0); }
    const V = (x, z) => new A.THREE.Vector3(bx + x, by, bz + z);
    const still = (s) => { s.brain = { onHurt() {}, think(dt) { s.physics(dt, 0, 0, 0, false); } }; return s; };
    still(A.Soldiers.spawn(1, 'assault', V(-1.6, -3), { era: 'ww2', yaw: Math.PI }));
    still(A.Soldiers.spawn(2, 'medic', V(0, -3), { era: 'modern', yaw: Math.PI }));
    still(A.Soldiers.civilian(V(1.6, -3), {})).yaw = Math.PI;
    p.flying = true; p.vel.set(0, 0, 0); p.selected = 8; window.__pad = { bx, by, bz }; return 1`);
  for (const [i, d] of [[0, 1.5], [1, 0.9]]) {
    await run(`const p = G.player, {bx, by, bz} = window.__pad; p.pos.set(bx, by + 0.05, bz - 3 + ${d}); p.yaw = 0; p.pitch = 0; p.vel.set(0, 0, 0); for (const s of A.Soldiers.list) s.yaw = 0; return 1`);
    await page.waitForTimeout(6000);
    await shot('face_' + i);
  }
  await check();
};
