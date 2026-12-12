// City flight: flies straight over Harbor City at a fixed height and speed and screenshots mid-flight (no waiting for
// the world to settle), to see what the rings draw while moving. Env: AREA (harbor), PRESET (medium), UP (150 m),
// SPEED (m/s, 60), SHOT (prefix), LEGS (3), LEG (seconds of flight per leg, 20)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, run, check }) => {
  const area = process.env.AREA || 'harbor', preset = process.env.PRESET || 'medium';
  await page.goto(url(`test=1&preset=${preset}&play=creative&seed=qa77&area=${area}`));
  await page.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: 300000 });
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing' && window.__ashlar.Game.player, null, { timeout: 300000 });
  await run(`const ofr = A.Pipeline.renderFrame; A.Pipeline.renderFrame = function (...a) { if (window.__noRender) return; return ofr.apply(this, a); }; window.__noRender = true; G.player.flying = true; return 1`);
  // start 1.4 km out from the area centre and fly straight across it
  const ac = await run(`const a = G.world.gen.areaList.find((q) => q.id === '${area}'); return [a.x, a.z]`);
  const ang = +(process.env.ANG || 0.6), R0 = +(process.env.R0 || 1400);
  const p0 = [ac[0] + Math.sin(ang) * R0, ac[1] + Math.cos(ang) * R0, ang];
  const up = +(process.env.UP || 150), speed = +(process.env.SPEED || 60), legs = +(process.env.LEGS || 3), leg = +(process.env.LEG || 20);
  const yaw = p0[2], dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  let t = 0;
  for (let L = 0; L < legs; L++) {
    for (let s = 0; s < leg; s++) {
      t++;
      await run(`const p = G.player; p.pos.set(${p0[0]} + ${dx * speed} * ${t}, ${up} + 70, ${p0[1]} + ${dz * speed} * ${t}); p.vel.set(${dx * speed}, 0, ${dz * speed}); p.yaw = p.camYaw = ${yaw}; p.pitch = p.camPitch = -0.3; return 1`);
      await sleep(1000);
    }
    await run(`window.__noRender = false; return 1`);
    await sleep(3500);
    if (process.env.SHOT) await page.screenshot({ path: `shots/${process.env.SHOT}_${area}_${L}.png`, timeout: 240000 });
    await run(`window.__noRender = true; return 1`);
    console.log('leg', L, JSON.stringify(await run(`const w = G.world; const n = w.lod.map((st) => [...st.values()].filter((t) => t.mesh).length); return { pos: [Math.round(G.player.pos.x), Math.round(G.player.pos.y), Math.round(G.player.pos.z)], lod: n, pend: w.lodPending, infl: w.lodInflight, chunks: w.chunks.size, err: window.__lastError || null }`)));
  }
  await check();
};
