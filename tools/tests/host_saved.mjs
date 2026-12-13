// Host online from the worlds list: the room plays the saved world (same seed, the blocks you placed, your spot and
// your things), not a new one.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run }) => {
  await page.goto(url('test=1&preset=low&net=local&play=creative&seed=qa77&area=fareast'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 600000 });
  const out = await run(`
    const R = {}, p = G.player, w = G.world, { B } = A;
    const x = Math.floor(p.pos.x) + 4, z = Math.floor(p.pos.z) + 4, y = w.surfaceY(x, z) + 1;
    for (let k = 0; k < 6; k++) w.setBlock(x, y + k, z, B.gold_block || B.iron_block);
    p.inventory.slots[5] = { k: 'diamond_sword' in A.ITEMS ? 'diamond_sword' : 'glass_pane', n: 7 };
    p.pos.set(x + 2.5, y, z + 0.5);
    window.__mark = { x, y, z, id: w.getId(x, y + 5, z), pos: [p.pos.x, p.pos.y, p.pos.z], slot: p.inventory.slots[5].k, seed: w.seed };
    G.save(); await new Promise((r) => setTimeout(r, 800));
    R.id = G.worldId; window.__wid = G.worldId;
    G.disposeWorld(); G.showTitle();
    await Worlds.hostOnline(__wid);
    await new Promise((r) => setTimeout(r, 1500));
    const NET = A.NET; R.netActive = NET.active; R.isHost = NET.isHost; R.roomSeed = NET.room && NET.room.seed; R.lobby = A.Lobby ? A.Lobby.state : (window.Lobby && Lobby.state);
    NetSync.startMatch();
    return R;`);
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player && window.NetSync && NetSync.inMatch, null, { timeout: 400000 });
  await sleep(1500);
  Object.assign(out, await run(`
    const m = __mark, w = G.world, p = G.player;
    return { seedSame: w.seed === m.seed, blockThere: w.getId(m.x, m.y + 5, m.z) === m.id && m.id !== 0, posDist: +Math.hypot(p.pos.x - m.pos[0], p.pos.z - m.pos[2]).toFixed(1), slot: p.inventory.slots[5] && p.inventory.slots[5].k, wantSlot: m.slot, sameWorldId: G.worldId === __wid, online: G.session.online };`));
  console.log(JSON.stringify(out));
  const f = [];
  if (!out.netActive || !out.isHost) f.push('room');
  if (!out.seedSame) f.push('seed'); if (!out.blockThere) f.push('blocks'); if (out.posDist > 2) f.push('spot'); if (out.slot !== out.wantSlot) f.push('things'); if (!out.sameWorldId) f.push('same save');
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS hosting a saved world brings it all online');
};
