import { startCreative } from './_start.mjs';
// Starter kit and Blockfront style movement: auto step up and down one block, two block jump, sprint speed.
// Usage: Q='test=1&preset=low&play=survival&area=dynasty&seed=4242' flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/gp_player.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=survival&area=heartlands&seed=4242');
  console.log('hotbar', JSON.stringify(await run(`return G.player.inventory.slots.slice(0, 9).map(s => s && (s.k + ':' + s.n))`)));
  console.log('backpack', JSON.stringify(await run(`return G.player.inventory.slots.slice(9).filter(Boolean).map(s => s.k + ':' + s.n)`)));
  // a flat test pad high in the air: 12 x 5 stone, a one block step at x+4, a one block drop at x+8
  const res = await run(`
    const p = G.player, w = G.world; const x0 = Math.floor(p.pos.x), z0 = Math.floor(p.pos.z), y0 = Math.floor(p.pos.y) + 30;
    for (let x = -2; x < 14; x++) for (let z = -2; z <= 2; z++) { for (let y = 0; y < 6; y++) BX.edit.set(x0 + x, y0 + y, z0 + z, 0, 'test'); BX.edit.set(x0 + x, y0 - 1, z0 + z, 1, 'test'); if (x >= 4 && x < 8) BX.edit.set(x0 + x, y0, z0 + z, 1, 'test'); }
    p.pos.set(x0 + 0.5, y0, z0 + 0.5); p.vel.set(0, 0, 0); p.yaw = -Math.PI / 2; p.pitch = 0; p.onGround = true; p.flying = false;
    const ys = []; const dt = 1 / 60;
    p.keys.add('KeyW');
    let jumps = 0, minVy = 0;
    for (let i = 0; i < 150; i++) { p.update(dt, G); if (p.vel.y > 1) jumps++; if (i % 10 === 0) ys.push([+(p.pos.x - x0).toFixed(2), +(p.pos.y - y0).toFixed(2), p.onGround ? 1 : 0]); }
    p.keys.delete('KeyW');
    // jump height on flat ground
    p.pos.set(x0 + 1.5, y0, z0 + 0.5); p.vel.set(0, 0, 0); for (let i = 0; i < 10; i++) p.update(dt, G);
    p.keys.add('Space'); let peak = 0; for (let i = 0; i < 80; i++) { p.update(dt, G); if (i === 2) p.keys.delete('Space'); peak = Math.max(peak, p.pos.y - y0); }
    // sprint speed
    p.pos.set(x0 + 0.5, y0, z0 - 1.5); p.yaw = -Math.PI / 2; p.vel.set(0, 0, 0); p.keys.add('KeyW'); p.keys.add('ShiftLeft');
    for (let i = 0; i < 20; i++) p.update(dt, G); const v20 = Math.hypot(p.vel.x, p.vel.z); p.keys.delete('KeyW'); p.keys.delete('ShiftLeft');
    return { ys, jumps, peak: +peak.toFixed(2), sprint: +v20.toFixed(2) };`);
  console.log('move', JSON.stringify(res));
  await check();
};
