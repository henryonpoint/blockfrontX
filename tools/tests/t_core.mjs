import { startCreative } from './_start.mjs';
// BX core: boots, systems tick, edit log records, damage plumbing reaches creatures
export default async ({ page, url, ready, run, check, logs }) => {
  await startCreative({ page, url, ready });
  await check();
  const r = await run(`
    const BX = A.BX, p = G.player, w = G.world;
    const x = Math.floor(p.pos.x) + 2, z = Math.floor(p.pos.z), y = Math.floor(p.pos.y) + 3;
    const s0 = BX.edit.seq;
    BX.edit.set(x, y, z, A.B.stone_bricks, 'test');
    const e = BX.edit.log[BX.edit.log.length - 1];
    const t0 = BX.tickN; BX.simulate(1);
    const c = A.Creatures.spawn('mossback', p.pos.x + 3, p.pos.y, p.pos.z, 7);
    const ds = BX.damageables().length;
    const hit = BX.raycastTargets(p.eyePos(), A.THREE ? new A.THREE.Vector3(1,0,0) : null, 20);
    BX.damage(BX.damageables().find(d => d.kind === 'creature'), 100, BX.player, 'shot');
    BX.hud.message('core test message'); BX.hud.kill('You', 'Mossback', 'test');
    return { seqOk: BX.edit.seq === s0 + 1, entry: e, ticks: BX.tickN - t0, ds, cstate: c.state, systems: BX.systems.map(s => s.name) };
  `);
  console.log(JSON.stringify(r));
  await check();
};
