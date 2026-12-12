// Remote player bodies: two pages (host A, client B). B walks, runs, aims, reloads, fires, switches to a block and a
// tool, crouches and gets into a jeep; A watches B's figure and checks it holds and does the same, with pictures.
// Usage: flock /tmp/bfx-browser.lock env Q='test=1&preset=low&net=local&netsim=150,5' node tools/play.mjs tools/tests/net_avatar.mjs --w 640 --h 360
export default async ({ page, url, logs, shot }) => {
  const ctx = page.context();
  const B = await ctx.newPage();
  B.on('pageerror', (e) => logs.push('[B pageerror] ' + e.message + '\n' + (e.stack || '').slice(0, 600)));
  const q = process.env.Q || 'test=1&preset=low&net=local&netsim=150,5';
  const ev = (pg, js) => pg.evaluate(`(async()=>{ const A = window.__ashlar, G = A.Game, NET = A.NET, BX = A.BX, NetSync = window.NetSync, Remotes = window.Remotes, VEH = window.VEH, W = window.Weapons; const wait=(ms)=>new Promise(r=>setTimeout(r,ms)); ${js} })()`);
  const ok = (n, c, i) => console.log((c ? 'PASS ' : 'FAIL ') + n + '  ' + (i !== undefined ? JSON.stringify(i) : ''));
  const until = async (pg, expr, ms) => { const t0 = Date.now(); for (;;) { const v = await ev(pg, 'return (' + expr + ')'); if (v) return v; if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, 400)); } };
  const rd = (pg) => pg.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: 400000 });
  await page.goto(url(q)); await rd(page);
  await B.goto(url(q)); await rd(B);
  await ev(B, 'G.render = () => {}; return 1');   // B never draws: the two pages share two software cores
  const code = await ev(page, 'const c = await NetSync.hostGame({ name: "Avatars", area: "heartlands", mode: "creative", max: 4, pub: false, cheats: true, seed: 4242 }); NET.setMe({ name: "Alice", team: 1, ready: true }); return c;');
  await ev(B, `await NetSync.join(${JSON.stringify(code)}); NET.setMe({ name: "Bob", team: 2, ready: true }); return 1`);
  await until(page, 'NET.peers.size === 2', 20000);
  await ev(page, 'NetSync.startMatch(); return 1');
  const inA = await until(page, 'NetSync.inMatch && G.state === "playing"', 300000), inB = await until(B, 'NetSync.inMatch && G.state === "playing"', 300000);
  ok('both in the match', inA && inB);
  if (!(inA && inB)) { const dump = 'return JSON.stringify({ state: G.state, inMatch: NetSync.inMatch, active: NetSync.active, peers: NET.peers.size, status: NET.status, note: NET.note, err: window.__lastError || null })'; console.log('A ' + await ev(page, dump)); console.log('B ' + await ev(B, dump)); console.log(logs.slice(-10).join('\n')); return; }
  await ev(B, 'G.render = () => {}; return 1');
  await until(page, 'NetSync.live.size === 1', 30000);
  // a flat stage near A; B stands 5 m in front of A; B does not render (saves the software renderer)
  const pad = await ev(page, `A.Creatures.enabled = false; G.time = 11; const p = G.player; p.flying = false; const bx = Math.floor(p.pos.x), bz = Math.floor(p.pos.z), by = Math.floor(p.pos.y) + 2;
    for (let x = -14; x <= 14; x++) for (let z = -16; z <= 6; z++) { BX.edit.set(bx + x, by - 1, bz + z, A.B.stone_bricks, 'test'); for (let y = 0; y < 5; y++) BX.edit.set(bx + x, by + y, bz + z, 0, 'test'); }
    p.pos.set(bx + 0.5, by, bz + 4.5); p.yaw = 0; p.pitch = -0.12; p.selected = 8; return [bx, by, bz]`);
  await new Promise((r) => setTimeout(r, 3000));
  await ev(B, `G.render = () => {}; A.Creatures.enabled = false; const p = G.player; p.flying = false; p.pos.set(${pad[0]} + 0.5, ${pad[1]} + 0.2, ${pad[2]} - 1.5); p.yaw = Math.PI; p.vel.set(0, 0, 0); W.give('kestrel', 0); const i = p.inventory.slots.findIndex((s) => s && s.k === 'kestrel'); p.selected = i; return i`);
  const fig = `(() => { const r = [...Remotes.map.values()][0]; return r && r.avatar && r.avatar.figure; })()`;
  await until(page, `${fig} && ${fig}.gunKey === 'kestrel'`, 90000);
  const g0 = await ev(page, `const f = ${fig}; return f ? f.gunKey : 'no figure ' + JSON.stringify({ remotes: Remotes.map.size, live: NetSync.live.size, pst: NetSync.stats.pstRx, seen: [...Remotes.map.values()].map((r) => [r.seen, r.count, r.pos.x - G.player.pos.x, r.pos.z - G.player.pos.z]) })`);
  ok('remote holds the same weapon', g0 === 'kestrel', g0);
  if (g0 !== 'kestrel') return;
  // walking in a circle; A looks at B
  await ev(B, `const p = G.player; p.keys.add('KeyW'); window.__walk = setInterval(() => { p.yaw += 0.06; }, 50); return 1`);
  const look = async () => ev(page, `const p = G.player, f = ${fig}; if (!f) return 0; const dx = f.pos.x - p.pos.x, dz = f.pos.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = -0.1; return 1`);
  for (let i = 0; i < 3; i++) { await look(); await new Promise((r) => setTimeout(r, 1200)); await shot('nav_walk' + i); }
  const walk = await ev(page, `const f = ${fig}; return { speed: +f.st.speed.toFixed(2), move: +f.puppet.move.toFixed(2), phase: +f.puppet.phase.toFixed(2) }`);
  ok('remote walk cycle runs from movement', walk.speed > 2 && walk.move > 0.5, walk);
  await ev(B, `G.player.keys.add('ShiftLeft'); return 1`);
  for (let i = 0; i < 2; i++) { await look(); await new Promise((r) => setTimeout(r, 1200)); await shot('nav_run' + i); }
  const run = await ev(page, `const f = ${fig}; return { speed: +f.st.speed.toFixed(2), run: +f.puppet.run.toFixed(2) }`);
  // B's page is a background tab and its clock is throttled, so compare with the ground B really covers
  const bsp = await ev(B, `const p = G.player, x0 = p.pos.x, z0 = p.pos.z, t0 = performance.now(); await wait(2000); return +(Math.hypot(p.pos.x - x0, p.pos.z - z0) / ((performance.now() - t0) / 1000)).toFixed(2)`);
  ok('remote moves at the pace B covers ground', run.speed > bsp * 0.6 && run.speed < bsp * 1.6, { remote: run, coveredByB: bsp });
  await ev(B, `clearInterval(window.__walk); const p = G.player; p.keys.delete('KeyW'); p.keys.delete('ShiftLeft'); return 1`);
  // B comes back to stand 3.5 m in front of A, facing A
  const front = await ev(page, `const p = G.player; return [p.pos.x, p.pos.y, p.pos.z - 3.5]`);
  await ev(B, `const p = G.player; p.pos.set(${front[0]}, ${front[1]} + 0.1, ${front[2]}); p.vel.set(0, 0, 0); p.yaw = Math.PI; return 1`);
  await new Promise((r) => setTimeout(r, 2500));
  // aim toward A with a pitch, then reload, then fire
  await ev(B, `const p = G.player, a = A.__aPos; p.mouse.right = true; p.pitch = 0.25; return 1`);
  await new Promise((r) => setTimeout(r, 1500)); await look(); await shot('nav_aim');
  const aim = await ev(page, `const f = ${fig}; return { aiming: f.aiming, pitch: +f.pitch.toFixed(2) }`);
  ok('remote aims with pitch', aim.aiming && aim.pitch > 0.15, aim);
  const rb = await ev(B, `G.player.mouse.right = false; W.ammoOf('kestrel').mag = 3; W.reloadLatch = true; await wait(300); return { reloadT: W.st.reloadT, act: NetSync.actBits(G.player), state: G.state }`);
  console.log('B reload', JSON.stringify(rb));
  await new Promise((r) => setTimeout(r, 700));
  const rel = await ev(page, `const f = ${fig}; return { reloadT: f.reloadT, st: f.st.reload }`);
  await look(); await shot('nav_reload');
  ok('remote reloads', rel.reloadT >= 0, rel);
  await new Promise((r) => setTimeout(r, 2500));
  await ev(B, `G.player.mouse.left = true; return 1`);
  const fired = await until(page, `${fig}.fireT > 0 || window.__sawFire`, 6000);
  await ev(page, `window.__sawFire = false; return 1`);
  await look(); await shot('nav_fire');
  await ev(B, `G.player.mouse.left = false; return 1`);
  ok('remote fires (kick and flash)', !!fired);
  // a block, then a pickaxe, then bare hands; crouch
  await ev(B, `const p = G.player; p.inventory.slots[7] = { k: 'stone_bricks', n: 10 }; p.inventory.slots[6] = { k: 'iron_pick', n: 1 }; p.inventory.version++; p.selected = 7; return 1`);
  await until(page, `${fig}.gunKey === 'item:stone_bricks'`, 8000);
  await look(); await shot('nav_block');
  ok('remote holds the block', await ev(page, `return ${fig}.gunKey`) === 'item:stone_bricks', await ev(page, `return ${fig}.gunKey`));
  await ev(B, `const p = G.player; p.selected = 6; p.mouse.left = true; p.keys.add('KeyC'); return p.inventory.slots[6].k`);
  await until(page, `${fig}.gunKey && ${fig}.gunKey.startsWith('item:') && ${fig}.gunKey !== 'item:stone_bricks'`, 8000);
  await new Promise((r) => setTimeout(r, 1200)); await look(); await shot('nav_tool_crouch');
  const tc = await ev(page, `const f = ${fig}; return { key: f.gunKey, crouch: f.crouching, swing: f.swingT }`);
  ok('remote holds the tool, swings and crouches', tc.key && tc.crouch && tc.swing >= 0, tc);
  await ev(B, `const p = G.player; p.mouse.left = false; p.keys.delete('KeyC'); return 1`);
  // a jeep: B drives, A sees B's figure in the seat with B's team
  await ev(page, `const p = G.player; const v = VEH.spawn('jeep', [p.pos.x + 3, p.pos.y + 1, p.pos.z - 6], 0.4); window.__veh = v; return 1`);
  await until(page, '__veh.nid', 10000);
  const vnid = await ev(page, 'return __veh.nid');
  await until(B, `NetSync.vmap.has(${vnid})`, 20000);
  await ev(B, `const p = G.player, v = NetSync.vmap.get(${vnid}); p.pos.set(v.pos.x - 2, v.pos.y + 1, v.pos.z); await wait(1500); VEH.enter(v, 0); return !!VEH.seated`);
  await until(page, `__veh.seats[0].occupant && __veh.seats[0].occupant !== 'player'`, 15000);
  await new Promise((r) => setTimeout(r, 2500));
  await ev(page, `const p = G.player, v = __veh; const dx = v.pos.x - p.pos.x, dz = v.pos.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = -0.2; return 1`);
  await new Promise((r) => setTimeout(r, 1500)); await shot('nav_jeep');
  const crew = await ev(page, `const S = A.Soldiers, f = [...S.crewMap.values()][0]; const r = [...Remotes.map.values()][0]; return f ? { team: f.team, rteam: r.team, seated: f.seated } : null`);
  ok('remote sits in the seat with their own team', crew && crew.team === crew.rteam, crew);
  // the figure logic on its own, fed a steady state stream (B's throttled tab sends its states in bursts)
  const unit = await ev(page, `const S = A.Soldiers, R = S.createRemote({ team: 2, nid: 77 }), f = R.figure;
    const P = { x: 0, y: 80, z: 0, yaw: 0, pitch: 0, speed: 0, vx: 0, vy: 0, vz: 0, crouch: false, aiming: false, firing: false, dead: 0, hit: 0, air: false, item: 'kestrel', act: 0, shot: false, dt: 1 / 30 };
    const out = {};
    for (let i = 0; i < 20; i++) { P.act = 1; R.setPose(P); f.animate(1 / 30); }
    out.reload = +f.st.reload.toFixed(2);
    for (let i = 0; i < 60; i++) { P.act = 0; P.z += 7 / 30; P.vz = 7; R.setPose(P); f.animate(1 / 30); }
    out.runSpeed = +f.st.speed.toFixed(2); out.run = +f.puppet.run.toFixed(2); out.key = f.gunKey;
    R.dispose(); return out;`);
  ok('figure logic: reload pose and run blend from a steady stream', unit.reload > 0.1 && unit.runSpeed > 6 && unit.run > 0.8, unit);
  const errs = logs.filter((l) => /pageerror|loop error/i.test(l));
  ok('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
  const snap = await ev(page, 'return { avg: NetSync.stats.snapN ? (NetSync.stats.snapTx / NetSync.stats.snapN) | 0 : 0, max: NetSync.stats.snapMax }');
  console.log('snapshot bytes', JSON.stringify(snap));
};
