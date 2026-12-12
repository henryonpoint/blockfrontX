// Cheats panel and custom loadouts: the panel opens on its first tab at the top, the Blocks tab gives any block,
// trees grow in front of you, animals appear; the loadout editor offers every weapon and Deploy uses your choice.
// SHOT (prefix) pictures the Blocks tab and the loadout editor.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run }) => {
  await page.goto(url('test=1&preset=low&play=creative&seed=qa77&area=heartlands'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  const out = await run(`
    const R = {}, C = A.Cheats, p = G.player, w = G.world, { B } = A;
    C.open(); R.firstTab = C.tab; R.scrollTop = C.box.scrollTop; R.tabs = [...C.box.querySelectorAll('.bxc-tab')].map((t) => t.textContent);
    // blocks tab: search and click
    [...C.box.querySelectorAll('.bxc-tab')].find((t) => t.dataset.t === 'blocks').click();
    R.blockButtons = C.box.querySelectorAll('.bxc-page button').length;
    const s = C.box.querySelector('.bxc-search'); s.value = 'brick stairs'; s.dispatchEvent(new Event('input'));
    const b = [...C.box.querySelectorAll('.bxc-page button')].find((x) => x.textContent === 'Brick Stairs'); if (b) b.click();
    R.gotStairs = p.inventory.count('brick_stairs');
    s.value = ''; s.dispatchEvent(new Event('input'));
    R.groups = [...C.box.querySelectorAll('.bxc-page h3')].map((h) => h.textContent);
    // trees and animals
    p.yaw = p.camYaw = 0; p.pitch = p.camPitch = 0;
    const d = p.lookDir(); const x = Math.floor(p.pos.x + d.x * 6), z = Math.floor(p.pos.z + d.z * 6);
    for (let a = -3; a <= 3; a++) for (let b2 = -3; b2 <= 3; b2++) for (let k = 0; k < 16; k++) w.setBlock(x + a, w.surfaceY(x, z) + 1 + k, z + b2, 0);
    C.plantTree('oak');
    let logs = 0; for (let k = 0; k < 14; k++) if (w.getId(x, w.surfaceY(x, z) - k, z) === B.oak_log) logs++;
    R.treeLogs = logs; R.treeMsg = C.els.out.textContent;
    const n0 = A.Creatures.list.length; C.spawnCreature('fleeceback'); R.animal = A.Creatures.list.length - n0;
    R.cmdBlock = C.run('block glass 10'); R.glass = p.inventory.count('glass');
    C.close();
    // loadouts
    Battle.era = 'ww2';
    Battle.setLoadout('assault', ['kestrel', 'longbow', 'skybolt', 'pinefrag']);
    R.custom = Battle.loadout('assault');
    Battle._loadoutEditor('assault', () => { window.__back = true; });
    const sels = [...document.querySelectorAll('.bxb-lo select')];
    R.slots = sels.length; R.options = sels[0] ? sels[0].querySelectorAll('option').length : 0; R.selected = sels.map((q) => q.value);
    return R;`);
  if (process.env.SHOT) { await sleep(1500); await page.screenshot({ path: 'shots/' + process.env.SHOT + '_loadout.png', timeout: 240000 }); }
  const out2 = await run(`
    const sels = [...document.querySelectorAll('.bxb-lo select')]; sels[1].value = 'corran'; [...document.querySelectorAll('[data-a="save"]')][0].click();
    const R = { back: !!window.__back, after: Battle.loadout('assault') };
    Battle._closeOverlay(); Battle.setLoadout('assault', null); R.reset = Battle.loadout('assault');
    A.Cheats.open(); [...A.Cheats.box.querySelectorAll('.bxc-tab')].find((t) => t.dataset.t === 'blocks').click(); return R;`);
  Object.assign(out, out2);
  if (process.env.SHOT) { await sleep(1500); await page.screenshot({ path: 'shots/' + process.env.SHOT + '_cheats.png', timeout: 240000 }); }
  console.log(JSON.stringify(out));
  const f = [];
  if (out.firstTab !== 'player' || out.scrollTop !== 0) f.push('opens at top');
  if (out.gotStairs < 64 || out.blockButtons < 60) f.push('blocks');
  if (out.treeLogs < 3) f.push('tree');
  if (out.animal < 1) f.push('animal');
  if (out.glass < 10) f.push('block command');
  if (out.slots !== 4 || out.options < 40 || out.selected.join() !== 'kestrel,longbow,skybolt,pinefrag') f.push('editor');
  if (!out.back || out.after[1] !== 'corran' || out.reset[0] === 'kestrel') f.push('save and reset');
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS cheats panel and loadouts');
};
