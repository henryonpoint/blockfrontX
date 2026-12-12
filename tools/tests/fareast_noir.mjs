// The Far East: counts the dojos and temple halls in Kiyoshan's blocks (from the generator), checks the air traffic
// over Lumen Bay runs, and (SHOT) pictures the city at dusk from the air and a Kiyoshan dojo.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run }) => {
  await page.goto(url('test=1&preset=' + (process.env.PRESET || 'low') + '&play=creative&seed=qa77&area=fareast'));
  await page.waitForFunction(() => window.__ashlar && window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  const out = await run(`
    const g = G.world.gen, { B } = A, R = { dojoYards: 0, templeWalls: 0 };
    // walk Kiyoshan's plate column by column, counting dojo sand yards and temple hall red walls at street level
    let firstDojo = null;
    for (let u = -300; u <= -64; u++) for (let v = -262; v <= 176; v++) {
      const col = {}; const set = (y, id) => { col[y] = id; };
      try { g.fxTown(u, v, set, 0); } catch (e) { R.err = String(e); break; }
      const H = Object.keys(col).length ? Math.min(...Object.keys(col).map(Number)) : 0;
      if (col[H] === B.sand) { R.dojoYards++; if (!firstDojo) firstDojo = [u, v]; }
      if (Object.values(col).filter((id) => id === B.red_wall).length >= 3) R.templeWalls++;
    }
    R.firstDojo = firstDojo && g.fxToWorld(firstDojo[0], firstDojo[1]);
    // the city: go up over Lumen Bay at dusk
    const [cx, cz] = g.fxToWorld(240, -150), [tx, tz] = g.fxToWorld(420, 60);
    const p = G.player; p.flying = true; p.pos.set(cx, 130, cz); p.vel.set(0, 0, 0); p.yaw = p.camYaw = Math.atan2(-(tx - cx), -(tz - cz)); p.pitch = p.camPitch = -0.18; G.time = 19.4;
    window.__dojo = R.firstDojo;
    return R;`);
  await sleep(12000);
  Object.assign(out, await run(`return { cars: AeroCars.cars ? AeroCars.cars.length : 0, carsOn: !!(AeroCars.group && AeroCars.group.visible), err: window.__lastError || null }`));
  if (process.env.SHOT) {
    await sleep(Number(process.env.WAIT || 40000));
    await page.screenshot({ path: 'shots/' + process.env.SHOT + '_city.png', timeout: 240000 });
    if (out.firstDojo) {
      await run(`const [x, z] = window.__dojo, p = G.player; p.pos.set(x + 14, G.world.surfaceY(Math.floor(x), Math.floor(z)) + 18, z + 14); p.yaw = p.camYaw = Math.atan2(14, 14); p.pitch = p.camPitch = -0.5; G.time = 10; return 1`);
      await sleep(Number(process.env.WAIT || 40000));
      await page.screenshot({ path: 'shots/' + process.env.SHOT + '_dojo.png', timeout: 240000 });
    }
  }
  console.log(JSON.stringify(out));
  console.log(out.dojoYards > 50 && out.templeWalls > 20 && out.carsOn && !out.err ? 'PASS Far East dojos, temples and air traffic' : 'FAIL');
};
