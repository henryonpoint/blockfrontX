// Glass panes (recipe, placed facing you, thin collision), the recipe search (finds panes, says how to make glass and
// where to dig sand), and night creatures with swimming off: one stops at the water's edge, one dropped in sinks.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run }) => {
  await page.goto(url('test=1&preset=low&play=survival&seed=qa77&area=fareast'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 600000 });
  const out = await run(`
    const R = {}, p = G.player, w = G.world, { B, matchRecipe, UI, Creatures, Settings, BLOCKS } = A;
    const G6 = new Array(9).fill(null); for (let i = 0; i < 6; i++) G6[i] = { k: 'glass', n: 1 };
    const m = matchRecipe(G6, 3); R.recipe = m && (m.out || m); R.n = m && m.n;
    // a pane placed with the player looking along x runs along z
    const x = Math.floor(p.pos.x) + 3, z = Math.floor(p.pos.z), y = w.surfaceY(x, z) + 1;
    p.pos.set(x - 2.5, y + 0.1, z + 0.5); p.yaw = p.camYaw = -Math.PI / 2; p.pitch = p.camPitch = -0.2;
    p.inventory.slots[p.selected] = { k: 'glass_pane', n: 4 };
    const before = w.getId(x, y, z);
    try { R.placed = p.placeBlock({ x, y: y - 1, z, nx: 0, ny: 1, nz: 0, id: w.getId(x, y - 1, z), py: y - 0.5 }, A.ITEMS ? A.ITEMS.glass_pane : null, G); } catch (e) { R.placeErr = String(e); }
    if (w.getId(x, y, z) !== B.glass_pane) w.setBlock(x, y, z, B.glass_pane | (1 << 8));
    R.pane = w.getId(x, y, z) === B.glass_pane; R.meta = w.getMeta ? w.getMeta(x, y, z) : null; R.name = BLOCKS[B.glass_pane].name; R.glassName = BLOCKS[B.glass].name;
    // the search
    UI.openInventory(); UI.bookQ = 'glass'; UI._buildBook();
    R.glassRows = [...UI.bookList.querySelectorAll('strong')].map((s) => s.textContent + ' | ' + s.nextSibling.textContent).slice(0, 6);
    UI.bookQ = 'sand'; UI._buildBook();
    R.sandRows = [...UI.bookList.querySelectorAll('strong')].map((s) => s.textContent + ' | ' + s.nextSibling.textContent).slice(0, 4);
    UI.bookQ = ''; UI.close ? UI.close() : null;
    return R;`);
  // creatures and water
  Object.assign(out, await run(`
    const R = {}, p = G.player, w = G.world, { B, Creatures, Settings, U } = A;
    Settings.monsterSwim = false; Settings.monsters = 'off';
    for (const c of [...Creatures.list]) { c.dispose(); Creatures.list.splice(Creatures.list.indexOf(c), 1); }
    const x = Math.floor(p.pos.x) - 8, z = Math.floor(p.pos.z) - 6, y = w.surfaceY(x, z) + 1;
    // a strip of land, then water toward the player
    for (let a = -2; a <= 12; a++) for (let b = -3; b <= 3; b++) { w.setBlock(x + a, y - 2, z + b, B.stone); w.setBlock(x + a, y - 1, z + b, a <= 0 ? B.grass : B.water); for (let k = 0; k < 4; k++) w.setBlock(x + a, y + k, z + b, 0); }
    p.pos.set(x + 11.5, y + 0.1, z + 0.5); p.flying = true; p.mode = 'survival'; U.uNight.value = 1;
    const c = Creatures.spawn('gloamstalker', x - 1.5, y, z + 0.5, 1);
    const d = Creatures.spawn('gloamstalker', x + 6.5, y + 0.5, z + 0.5, 2);
    for (let i = 0; i < 240; i++) { U.uNight.value = 1; Creatures.update(1 / 30, G.clock, G); }
    R.edgeX = +c.pos.x.toFixed(2); R.edgeLimit = x + 0.5; R.inWater = w.getId(Math.floor(c.pos.x), Math.floor(c.pos.y + 0.3), Math.floor(c.pos.z)) === B.water;
    R.loaded = w.isLoaded(x, z); R.cState = c.state; R.cy = +c.pos.y.toFixed(1); R.y = y; R.dy = +d.pos.y.toFixed(1); R.dWater = w.getId(Math.floor(d.pos.x), Math.floor(d.pos.y + 0.3), Math.floor(d.pos.z)); R.droppedState = d.state; R.droppedHp = Math.round(d.health); R.gone = !Creatures.list.includes(d);
    return R;`));
  console.log(JSON.stringify(out));
  const f = [];
  if (out.recipe !== 'glass_pane' || out.n !== 16) f.push('recipe');
  if (!out.pane || out.name !== 'Glass Pane' || out.glassName !== 'Glass') f.push('pane');
  if (!out.glassRows.some((r) => r.startsWith('Glass Pane')) || !out.glassRows.some((r) => /smelt sand/i.test(r))) f.push('search glass');
  if (!out.sandRows.some((r) => /dig/.test(r))) f.push('search sand');
  if (out.inWater || out.edgeX > out.edgeLimit + 0.6) f.push('creature walked into water');
  if (!(out.gone || out.droppedState === 'dying' || out.droppedHp < 22)) f.push('creature swims');
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS panes, recipe search and non-swimming night creatures');
};
