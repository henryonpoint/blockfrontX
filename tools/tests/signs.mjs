// Signs and dyes: the recipes, placing a sign opens the text box, the text is drawn on the board, a dye in hand
// recolours it (and is used up in survival), the text survives a save and load, and breaking the sign clears it.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run }) => {
  await page.goto(url('test=1&preset=low&play=survival&seed=qa77&area=fareast'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 600000 });
  const out = await run(`
    const R = {}, p = G.player, w = G.world, { B, matchRecipe, UI } = A;
    const grid = (rows, map) => { const g = new Array(9).fill(null); rows.forEach((r, i) => [...r].forEach((ch, j) => { if (ch !== ' ') g[i * 3 + j] = { k: map[ch], n: 1 }; })); return g; };
    const m1 = matchRecipe(grid(['PPP', 'PPP', ' S '], { P: 'oak_planks', S: 'stick' }), 3); R.signRecipe = m1 && [m1.out || m1, m1.n];
    const m2 = matchRecipe(grid(['R'], { R: 'flower_red' }), 3); R.redDye = m2 && [m2.out || m2, m2.n];
    const m3 = matchRecipe(grid(['RY'], { R: 'dye_red', Y: 'dye_yellow' }), 3); R.orange = m3 && [m3.out || m3, m3.n];
    // a wall to hang one on, and open ground for a standing one
    const x = Math.floor(p.pos.x) + 3, z = Math.floor(p.pos.z), y = w.surfaceY(x, z) + 12;
    for (let b = -2; b <= 2; b++) for (let k = -1; k < 3; k++) w.setBlock(x + 1, y + k, z + b, B.stone_bricks || B.cobble);
    for (let a = -3; a <= 0; a++) for (let b = -2; b <= 2; b++) w.setBlock(x + a, y - 1, z + b, B.stone_bricks || B.cobble);
    p.flying = true; p.pos.set(x - 2.5, y, z + 0.5); p.vel.set(0, 0, 0); p.yaw = p.camYaw = -Math.PI / 2; p.pitch = p.camPitch = 0;
    p.inventory.slots[p.selected] = { k: 'sign', n: 3 };
    const ok = p.placeBlock({ x: x + 1, y: y + 1, z, nx: -1, ny: 0, nz: 0, id: w.getId(x + 1, y + 1, z) }, A.ITEMS.sign, G);
    R.placed = ok; R.wallBlock = (w.getId(x, y + 1, z) & 255) === B.sign; R.wallMeta = w.getBlock(x, y + 1, z) >> 8;
    window.__k = x + ',' + (y + 1) + ',' + z; window.__xyz = [x, y, z];
    return R;`);
  await sleep(500);
  Object.assign(out, await run(`
    const R = {}, { UI } = A, ta = document.querySelector('.sign-text'); R.editorOpen = !!ta && UI.screen === 'sign';
    if (ta) { ta.value = 'HOME BASE\\nKeep out\\nFlags at noon'; ta.dispatchEvent(new Event('input')); [...document.querySelectorAll('.btn')].find((b) => b.textContent === 'Done').click(); }
    R.text = Signs.data.get(__k) && Signs.data.get(__k).text; R.state = G.state;
    Signs.update(0.1); R.drawn = Signs.count; R.verts = Signs._mesh ? Signs._mesh.geometry.attributes.position.count : 0;
    const p = G.player, [x, y, z] = __xyz;
    p.inventory.slots[p.selected] = { k: 'dye_red', n: 2 };
    p.useBlock({ x, y: y + 1, z, id: G.world.getId(x, y + 1, z), meta: G.world.getBlock(x, y + 1, z) >> 8 }, G);
    R.color = Signs.data.get(__k).color; R.dyeLeft = p.inventory.slots[p.selected] && p.inventory.slots[p.selected].n;
    // standing sign on the floor
    p.inventory.slots[p.selected] = { k: 'sign', n: 1 };
    p.placeBlock({ x: x - 1, y: y - 1, z: z - 1, nx: 0, ny: 1, nz: 0, id: G.world.getId(x - 1, y - 1, z - 1) }, A.ITEMS.sign, G);
    R.standMeta = G.world.getBlock(x - 1, y, z - 1) >> 8;
    return R;`));
  await sleep(500);
  Object.assign(out, await run(`
    const R = {}, { UI } = A, p = G.player, [x, y, z] = __xyz;
    if (UI.screen === 'sign') { const ta = document.querySelector('.sign-text'); ta.value = 'Fareast\\n2 km'; G.closeScreen(); }
    R.standText = Signs.data.get((x - 1) + ',' + y + ',' + (z - 1)) && Signs.data.get((x - 1) + ',' + y + ',' + (z - 1)).text;
    // save and read back
    const saved = Signs.save(); Signs.load(JSON.parse(JSON.stringify(saved))); R.afterLoad = Signs.data.get(__k) && [Signs.data.get(__k).text, Signs.data.get(__k).color];
    // look at it
    p.pos.set(x - 2.2, y + 0.2, z + 0.5); p.yaw = p.camYaw = -Math.PI / 2 - 0.25; p.pitch = p.camPitch = 0.05; G.time = 12;
    return R;`));
  await sleep(40000);
  await page.screenshot({ path: 'shots/signs.png' });
  Object.assign(out, await run(`const [x, y, z] = __xyz; G.world.setBlock(x, y + 1, z, 0); Signs.update(2); return { gone: !Signs.data.has(__k) };`));
  console.log(JSON.stringify(out));
  const f = [];
  if (!out.signRecipe || out.signRecipe[0] !== 'sign' || out.signRecipe[1] !== 3) f.push('sign recipe');
  if (!out.redDye || out.redDye[0] !== 'dye_red' || !out.orange || out.orange[0] !== 'dye_orange') f.push('dye recipes');
  if (!out.wallBlock || !(out.wallMeta & 4)) f.push('wall sign');
  if (!out.editorOpen || out.text !== 'HOME BASE\nKeep out\nFlags at noon' || out.state !== 'playing') f.push('editor');
  if (!out.drawn || out.verts < 200) f.push('text mesh');
  if (out.color !== 2 || out.dyeLeft !== 1) f.push('dye');
  if (out.standText !== 'Fareast\n2 km' || (out.standMeta & 4)) f.push('standing sign');
  if (!out.afterLoad || out.afterLoad[1] !== 2) f.push('save');
  if (!out.gone) f.push('break');
  console.log(f.length ? 'FAIL ' + f.join(', ') : 'PASS signs and dyes');
};
