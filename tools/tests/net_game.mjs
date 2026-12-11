// Two game pages in one browser (BroadcastChannel transport): host in one, join from the other, then check that
// movement, a voxel edit, a vehicle (spawn, enter, drive), chat, a hit and cheat rules reach the other side, with
// simulated latency and loss. Usage (about 5 minutes on the software renderer):
//   flock /tmp/bfx-browser.lock env Q='test=1&preset=low&net=local&netsim=150,5' node tools/play.mjs tools/tests/net_game.mjs --w 480 --h 300
export default async ({ page, url, ready, logs }) => {
  const ctx = page.context();
  const B = await ctx.newPage();
  B.on('console', (m) => { const t = m.text(); if (!/X3595|X4000/.test(t)) logs.push('[B ' + m.type() + '] ' + t.slice(0, 600)); });
  B.on('pageerror', (e) => logs.push('[B pageerror] ' + e.message + '\n' + (e.stack || '').slice(0, 600)));
  const q = process.env.Q || 'test=1&preset=low&net=local&netsim=150,5';
  const ev = (pg, js) => pg.evaluate(`(async()=>{ const A = window.__ashlar, G = A.Game, Soldiers = A.Soldiers, Ballistics = A.Ballistics, NET = A.NET, BX = A.BX, NetSync = window.NetSync, Remotes = window.Remotes, VEH = window.VEH, NetChat = window.NetChat, Cheats = window.Cheats; const wait=(ms)=>new Promise(r=>setTimeout(r,ms)); ${js} })()`);
  const results = [];
  const check = (name, ok, extra) => { results.push([name, !!ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
  const until = async (pg, expr, ms, label) => { const t0 = Date.now(); for (;;) { const v = await ev(pg, 'return (' + expr + ')'); if (v) return v; if (Date.now() - t0 > ms) { console.log('  timeout waiting for ' + label); return false; } await new Promise((r) => setTimeout(r, 400)); } };

  const rd = (pg) => pg.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: 400000 });
  await page.goto(url(q)); await rd(page);
  await B.goto(url(q)); await rd(B);
  console.log('both pages booted');
  // host in A, join in B
  const code = await ev(page, 'const c = await NetSync.hostGame({ name: "Alpha test", area: "heartlands", mode: "creative", max: 4, pub: false, cheats: true, seed: 4242 }); NET.setMe({ name: "Alice", team: 1, ready: true }); return c;');
  check('host created a room', /^[A-Z0-9]{4}$/.test(code), code);
  const joined = await ev(B, `try { await NetSync.join(${JSON.stringify(code)}); NET.setMe({ name: "Bob", team: 2, ready: true }); return true; } catch (e) { return String(e.message); }`);
  check('client joined by code', joined === true, joined);
  if (joined !== true) { const dump = 'return JSON.stringify({kind: NET.busKind, cfg: NET.cfg.transport, code: NET.code, host: NET.isHost, active: NET.active, myId: NET.myId, status: NET.status, note: NET.note, stats: NET.stats, peers: NET.peers.size})'; console.log('A ' + await ev(page, dump)); console.log('B ' + await ev(B, dump)); }
  check('roster shows two players on the host', await until(page, 'NET.peers.size === 2', 15000, 'roster'));
  // start
  await ev(page, 'NetSync.startMatch(); return 1');
  const bothIn = (await until(page, 'NetSync.inMatch && G.state === "playing"', 150000, 'A playing')) && (await until(B, 'NetSync.inMatch && G.state === "playing"', 200000, 'B playing'));
  check('both enter the match', bothIn);
  if (!bothIn) { const dump = 'return JSON.stringify({state: G.state, starting: G.starting, active: NetSync.active, netActive: NET.active, nsHost: NetSync.isHost, netHost: NET.isHost, netStatus: NET.status, note: NET.note, inMatch: NetSync.inMatch, joining: NetSync.joining, phase: NET.phase, hasPlayer: !!G.player, stats: NET.stats, ns: NetSync.stats, startErr: window.__startErr || null, err: window.__lastError || null})'; console.log('A ' + await ev(page, dump)); console.log('B ' + await ev(B, dump)); console.log(logs.slice(-12).join('\n')); process.exit(1); }
  await new Promise((r) => setTimeout(r, 4000));
  check('host sees client as live', await until(page, 'NetSync.live.size === 1', 20000, 'live'));
  // spread them so avatars are visible, make the world quiet
  await ev(page, 'A.Creatures.enabled = false; return 1'); await ev(B, 'A.Creatures.enabled = false; return 1');

  // movement: A walks, B sees it; B walks, A sees it
  await ev(page, 'const p = G.player; p.pos.x += 6; p.yaw = 1.2; window.__ax = p.pos.x; window.__az = p.pos.z; return 1');
  await ev(B, 'const p = G.player; p.pos.z += 6; p.yaw = -0.7; window.__bx = p.pos.x; window.__bz = p.pos.z; return 1');
  const ax = await ev(page, 'return [G.player.pos.x, G.player.pos.y, G.player.pos.z]'), bx = await ev(B, 'return [G.player.pos.x, G.player.pos.y, G.player.pos.z]');
  await new Promise((r) => setTimeout(r, 3500));
  const seenA = await ev(B, 'const r = [...Remotes.map.values()][0]; return r ? [r.pos.x, r.pos.y, r.pos.z, r.name, r.team] : null');
  const seenB = await ev(page, 'const r = [...Remotes.map.values()][0]; return r ? [r.pos.x, r.pos.y, r.pos.z, r.name, r.team] : null');
  check('client sees the host player move', seenA && Math.hypot(seenA[0] - ax[0], seenA[2] - ax[2]) < 1.5 && seenA[3] === 'Alice', { seen: seenA, real: ax });
  check('host sees the client player move', seenB && Math.hypot(seenB[0] - bx[0], seenB[2] - bx[2]) < 1.5 && seenB[3] === 'Bob', { seen: seenB, real: bx });
  check('avatars exist', (await ev(B, 'const r=[...Remotes.map.values()][0]; return !!(r && r.avatar)')) && (await ev(page, 'const r=[...Remotes.map.values()][0]; return !!(r && r.avatar)')));

  // voxel edits both ways, near each player, plus a conflict
  const pa = await ev(page, 'const p = G.player; return [Math.floor(p.pos.x) + 3, Math.floor(p.pos.y) + 4, Math.floor(p.pos.z)]');
  await ev(page, `BX.edit.set(${pa[0]}, ${pa[1]}, ${pa[2]}, A.B.stone_bricks, 'test'); return 1`);
  const pb = await ev(B, 'const p = G.player; return [Math.floor(p.pos.x) + 3, Math.floor(p.pos.y) + 5, Math.floor(p.pos.z)]');
  await ev(B, `BX.edit.set(${pb[0]}, ${pb[1]}, ${pb[2]}, A.B.glass, 'test'); return 1`);
  await new Promise((r) => setTimeout(r, 3500));
  const e1 = await ev(B, `return G.world.getBlock(${pa[0]}, ${pa[1]}, ${pa[2]}) & 255`), e2 = await ev(page, `return G.world.getBlock(${pb[0]}, ${pb[1]}, ${pb[2]}) & 255`);
  const ids = await ev(page, 'return [A.B.stone_bricks, A.B.glass]');
  check('host edit reaches the client', e1 === ids[0], e1);
  check('client edit reaches the host', e2 === ids[1], e2);
  // both edit the same cell at once: the host wins on both sides
  const cell = [pa[0], pa[1] + 2, pa[2] + 1];
  await Promise.all([ev(page, `BX.edit.set(${cell.join(',')}, A.B.stone_bricks, 'test'); return 1`), ev(B, `BX.edit.set(${cell.join(',')}, A.B.glass, 'test'); return 1`)]);
  await new Promise((r) => setTimeout(r, 4000));
  const ca = await ev(page, `return G.world.getBlock(${cell.join(',')})`), cb = await ev(B, `return G.world.getBlock(${cell.join(',')})`);
  check('a simultaneous edit ends the same on both sides', ca === cb, [ca, cb]);
  // hashes
  await new Promise((r) => setTimeout(r, 7000));
  const hs = await ev(B, 'return NetSync.stats'); check('edit hashes match', hs.hashOk >= 1 && hs.hashBad === 0, hs);

  // vehicle: spawn on the host, appears on the client, client drives it
  await ev(page, `const p = G.player; const v = VEH.spawn('jeep', [p.pos.x + 8, p.pos.y + 3, p.pos.z + 8], 0); window.__veh = v; return 1`);
  await until(page, '__veh.nid', 10000, 'host vehicle id');
  const vnid = await ev(page, 'return __veh.nid');
  check('vehicle appears on the client', await until(B, `NetSync.vmap.has(${vnid}) && NetSync.vmap.get(${vnid}).remote`, 25000, 'vehicle'));
  await ev(B, `const p = G.player, v = NetSync.vmap.get(${vnid}); p.pos.set(v.pos.x - 3, v.pos.y + 1, v.pos.z); await wait(2500); VEH.enter(v, 0); return !!VEH.seated`);
  check('client sits in the vehicle (host sees the seat)', await until(page, 'window.__veh.seats[0].netOwner > 0 && window.__veh.seats[0].occupant && window.__veh.seats[0].occupant !== "player"', 20000, 'seat'));
  const v0 = await ev(page, 'return [__veh.pos.x, __veh.pos.z]');
  await ev(B, `G.player.keys.add('KeyW'); return 1`);
  await new Promise((r) => setTimeout(r, 9000));
  const v1 = await ev(page, 'return [__veh.pos.x, __veh.pos.z, __veh.vel.length()]');
  const v1b = await ev(B, 'const v = NetSync.vmap.get(' + vnid + '); return [v.pos.x, v.pos.z]');
  check('the client drives the host vehicle', Math.hypot(v1[0] - v0[0], v1[1] - v0[1]) > 0.1 || v1[2] > 0.5, { start: v0, end: v1 });
  check('the client sees it move too', Math.hypot(v1b[0] - v1[0], v1b[1] - v1[1]) < 6, { host: v1, client: v1b });
  await ev(B, `G.player.keys.delete('KeyW'); VEH.exit(true); return 1`);
  check('leaving frees the seat', await until(page, 'window.__veh.seats[0].netOwner === 0', 15000, 'seat free'));

  // chat
  await ev(page, 'window.__chat = []; NET.on("chat", (m) => window.__chat.push(m.text)); return 1');
  await ev(B, 'NetChat.say("hello from Bob"); return 1');
  check('chat reaches the host', await until(page, '__chat.includes("hello from Bob")', 12000, 'chat'));

  // damage: B shoots A's proxy, A's health drops and the kill is counted
  await ev(page, 'window.__hp0 = G.player.health; G.player.mode = "survival"; return 1');
  await ev(B, `const r = [...Remotes.map.values()][0]; BX.damage(r.damageable, 5, BX.player, 'shot', { weapon: 'test' }); return 1`);
  check('a hit on a remote player lands on its owner', await until(page, 'G.player.health < __hp0', 15000, 'damage'));
  await ev(B, `const r = [...Remotes.map.values()][0]; BX.damage(r.damageable, 99, BX.player, 'shot', { weapon: 'test' }); return 1`);
  check('a death is counted on the host', await until(page, 'G.player.dead && [...NET.peers.values()].some((p) => p.k === 1)', 15000, 'kill'));

  // shared cheat registry, soldiers, shots, blasts
  check('the cheat console shares the combat registry', await ev(page, 'return !!(window.CHEATS && CHEATS.list.has("god") && Cheats.flags === CHEATS.flags && BX.cheats === CHEATS)'));
  await ev(B, 'window.__nf = 0; window.__ne = 0; BX.on("netfire", () => window.__nf++); BX.on("netexplode", () => window.__ne++); return 1');
  await ev(page, 'const p = G.player; window.__sol = Soldiers.spawn(1, "assault", new A.THREE.Vector3(p.pos.x - 6, p.pos.y, p.pos.z - 6), { era: "ww2" }); return 1');
  check('a host soldier appears on the client as a mirror', await until(B, 'Soldiers.list.some((s) => s.remote)', 30000, 'soldier'));
  await ev(page, 'const p = G.player; Ballistics.fire({ kind: "bullet", pos: p.pos.clone().add(new A.THREE.Vector3(0, 1.5, 0)), dir: new A.THREE.Vector3(1, 0, 0), speed: 300, dmg: 1, team: 1, weapon: "test" }); return 1');
  check('a shot reaches the other side', await until(B, '__nf >= 1', 15000, 'netfire'));
  await ev(page, 'const p = G.player; BX.explode(new A.THREE.Vector3(p.pos.x + 12, p.pos.y + 6, p.pos.z), 0.6, BX.player, { noCarve: true, noDamage: true }); return 1');
  check('a blast reaches the other side', await until(B, '__ne >= 1', 15000, 'netexplode'));
  const hp0 = await ev(page, 'return __sol.hp');
  await ev(B, 'const s = Soldiers.list.find((o) => o.remote); BX.damage(s, 4, BX.player, "shot", { weapon: "test" }); return 1');
  check('a client hit on a mirrored soldier lands on the host soldier', await until(page, '__sol.hp < ' + hp0, 15000, 'soldier hp'));

  // cheat rules: host turns cheats off, the client console refuses
  await ev(page, 'NetSync.setCheatsAllowed(false); return 1');
  check('cheats off reaches the client', await until(B, 'NetSync.cheatsAllowed === false', 10000, 'cfg'));
  check('client console refuses while off', (await ev(B, 'Cheats.setFlag("god", true); return Cheats.flags.god')) === false);
  await ev(page, 'NetSync.setCheatsAllowed(true); return 1');
  check('cheats on again', await until(B, 'NetSync.cheatsAllowed === true', 10000, 'cfg2'));
  check('client god mode works when allowed', (await ev(B, 'Cheats.setFlag("god", true); return Cheats.flags.god')) === true);

  const dbgA = await ev(page, 'return NetSync.debugText()'), dbgB = await ev(B, 'return NetSync.debugText()');
  console.log(dbgA + '\n' + dbgB);
  const errA = await ev(page, 'return window.__lastError || null'), errB = await ev(B, 'return window.__lastError || null');
  check('no loop errors', !errA && !errB, [errA, errB]);
  const bad = results.filter((r) => !r[1]);
  console.log(bad.length ? 'FAILED ' + bad.length + ' of ' + results.length : 'ALL ' + results.length + ' PASSED');
  await B.close();
};
