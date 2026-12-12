// Vehicle smoke test: checks the starter depot of a fresh creative world, then builds a flat test pad with steps and a
// deep water basin and drives, flies or sails every vehicle type with stepped physics. Also checks AI driving, the
// cheat spawner and network snapshots. Prints one line per check and a summary; a failed check says why.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/veh_smoke.mjs --w 640 --h 360
//        TYPES=jeep,fighter to limit the per-type runs
export default async ({ page, url, ready, run, check, logs }) => {
  await page.goto(url(process.env.Q || 'test=1&preset=low&play=creative&seed=4242')); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 180000 });
  await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; return p && G.world.isLoaded(Math.floor(p.pos.x) + 2, Math.floor(p.pos.z)) && G.world.missing < 8; }, null, { timeout: 240000 });
  await page.waitForTimeout(4000);
  const results = [];
  const ok = (name, pass, info) => { results.push([name, pass]); console.log((pass ? 'PASS ' : 'FAIL ') + name + (info ? '  ' + info : '')); };
  // the depot is placed by the vehicles BX system on the first ticks of a new world
  const depot = await run(`return VEH.list.map((v) => v.type)`);
  ok('starter depot', depot.length >= 3, depot.join(', '));
  // the test pad (stone, 43 by 177) with one, two and three block steps, and a 16 deep basin to the east
  await run(`
    G.__render = G.render; G.render = () => {}; A.Creatures && (A.Creatures.enabled = false);
    for (const v of [...VEH.list]) VEH.remove(v);
    const p=G.player, w=G.world, B=A.B, bx=Math.floor(p.pos.x), bz=Math.floor(p.pos.z), by=Math.floor(p.pos.y)+3;
    BX.edit.batch('test', () => {
      for(let x=-21;x<=21;x++)for(let z=-88;z<=88;z++){ for(let y=-3;y<0;y++) w.setBlock(bx+x,by+y,bz+z,B.stone); for(let y=0;y<18;y++) w.setBlock(bx+x,by+y,bz+z,0); }
      for(let x=22;x<=51;x++)for(let z=-60;z<=20;z++){ const wall = x===22||x===51||z===-60||z===20; for(let y=-16;y<0;y++) w.setBlock(bx+x,by+y,bz+z, wall||y===-16 ? B.stone : B.water); for(let y=0;y<18;y++) w.setBlock(bx+x,by+y,bz+z,0); }
      for(let x=-14;x<=-9;x++) for(let k=0;k<3;k++) for(let z=-20-k*4;z>-24-k*4;z--) for(let y=0;y<=k;y++) w.setBlock(bx+x,by+y,bz+z,B.stone);
    });
    p.pos.set(bx+0.5, by+0.01, bz+40.5); p.flying=false; window.__pad={bx,by,bz};
    for (let i=0;i<60;i++){ G.world.update(p.pos.x,p.pos.z,6,0,0); G.world.applyPending(80); await wait(40); }
    window.__H = {
      clear(){ if (VEH.seated) VEH.exit(true); for (const v of [...VEH.list]) VEH.remove(v); G.player.pos.set(bx+0.5,by+0.01,bz+40.5); },
      step(n, keys=[], each){ const p=G.player; for(const k of keys) p.keys.add(k); for(let i=0;i<n;i++){ VEH.update(1/30,G); if(each) each(i);} for(const k of keys) p.keys.delete(k); },
      bad(v){ return !isFinite(v.pos.x+v.pos.y+v.pos.z+v.vel.x+v.vel.y+v.vel.z+v.quat.w); },
    };
    return 1`);
  // after a flight the streamed chunks follow the aircraft: bring the pad back before the next run
  const home = () => run(`const p=G.player, P=window.__pad; if (VEH.seated) VEH.exit(true); for (const v of [...VEH.list]) VEH.remove(v); p.pos.set(P.bx+0.5,P.by+0.01,P.bz+40.5); p.vel.set(0,0,0);
    for (let i=0;i<400;i++){ G.world.update(p.pos.x,p.pos.z,6,0,0); G.world.applyPending(80); await wait(30); let ok=true; for(let z=-88;z<=88;z+=16) for (let x=-21;x<=51;x+=12) if(!G.world.isLoaded(P.bx+x,P.bz+z)) ok=false; if (ok) return i; } return -1`);
  const types = (process.env.TYPES || '').split(',').filter(Boolean);
  // big warships need open sea, not the pad's pool: tools/tests/navy.mjs covers them
  const all = await run(`return Object.keys(VEH.types).filter((k) => { const d = VEH.types[k]; if (d.naval) VEH.model(k); return !(d.naval && d.hull && d.hull.len > 20); })`);
  for (const t of types.length ? types : all) {
    await home();
    const r = await run(`
      const H=window.__H, {bx,by,bz}=window.__pad, t='${t}', d=VEH.types[t]; H.clear(); VEH.model(t);
      const bb=VEH.models[t].bbox; let v, nan=false, info={}, pass=true, why='';
      const each=()=>{ if(H.bad(v)) nan=true; };
      if (d.phys==='boat') { v=VEH.spawn(t,[bx+36.5,by-1,bz+(bb.mx.z-bb.mn.z>40?-20:5)],0); H.step(60,[],each); const z0=v.pos.z; VEH.enter(v); H.step(90,['KeyW'],each); info.moved=+(z0-v.pos.z).toFixed(1); info.sub=+v.submerged.toFixed(2); pass = v.submerged>0.05 && v.submerged<0.95 && info.moved>(bb.mx.z-bb.mn.z>40?3:5); why='floats and moves'; if (d.hull.sub) { H.step(240,['KeyC'],each); info.depth=+(v.depth||0).toFixed(1); pass=pass&&info.depth>1.5; why+=', dives'; } }
      else if (d.phys==='plane') { v=VEH.spawn(t,[bx+0.5,by,bz+Math.min(80,86-bb.mx.z)],0); v.pos.y+=d.spawnY; H.step(30,[],each); VEH.enter(v); VEH.aim.yaw=v.yaw; VEH.aim.pitch=0.12; let tk=-1, maxA=0; const tr=[]; H.step(30*10,['KeyW'],(i)=>{ each(); if(!v.onGround&&tk<0) tk=i/30; maxA=Math.max(maxA,v.pos.y-by); if (${!!process.env.TRACE} && i%10===0) tr.push([+(i/30).toFixed(1),Math.round(v.speed*3.6),+(v.pos.y-by).toFixed(1),+(v.pos.z-bz).toFixed(0),+(v.pos.x-bx).toFixed(1),Math.round(v.health),+v.state.aoa.toFixed(2),v.state.pullUp?+v.state.pullUp.toFixed(1):0]); }); if (tr.length) info.trace=tr; info.takeoff=tk; info.maxAlt=+maxA.toFixed(0); info.kmh=Math.round(v.speed*3.6); pass = tk>0 && maxA>8; why='takes off and climbs (the pad ends in rising ground, so a later crash there does not count)'; }
      else if (d.phys==='heli') { v=VEH.spawn(t,[bx+0.5,by,bz+30],0); v.pos.y+=d.spawnY; H.step(20,[],each); VEH.enter(v); VEH.aim.yaw=v.yaw; H.step(90,[],each); H.step(120,['Space'],each); const a=v.pos.y-by; H.step(90,[],each); const hold=Math.abs(v.pos.y-by-a); H.step(90,['KeyW'],each); info.alt=+a.toFixed(1); info.hold=+hold.toFixed(2); info.kmh=Math.round(v.speed*3.6); pass=a>8&&hold<5&&info.kmh>15; why='lifts, hovers, flies forward'; }
      else if (d.phys==='rocket') { v=VEH.spawn(t,[bx+0.5,by,bz+30],0); v.pos.y+=d.spawnY; H.step(20,[],each); VEH.enter(v); let orb=0; const prev=VEH.onReachOrbit; VEH.onReachOrbit=()=>{ orb=1; return true; }; VEH.onKey('Space',G.player); H.step(30*30,[],each); VEH.onReachOrbit=prev; info.alt=Math.round(v.pos.y-by); info.stage=v.state.stage; pass=orb===1; why='stages and reaches orbit'; }
      else if (d.phys==='lander' || d.phys==='airship' || d.phys==='jetpack') { v=VEH.spawn(t,[bx+0.5,by,bz+30],0); v.pos.y+=d.spawnY; H.step(20,[],each); VEH.enter(v); VEH.aim.yaw=v.yaw; H.step(d.phys==='jetpack'?45:150,['Space'],each); info.alt=+(v.pos.y-by).toFixed(1); pass=info.alt>3; why='climbs under its own power'; }
      else { v=VEH.spawn(t,[bx+0.5,by,bz+10],0); v.pos.y+=d.spawnY; H.step(30,[],each); const z0=v.pos.z; VEH.enter(v); H.step(60,['KeyW'],each); info.moved=+(z0-v.pos.z).toFixed(1); const y0=v.yaw; H.step(45,['KeyW','KeyD'],each); info.turned=+(y0-v.yaw).toFixed(2); pass=info.moved>5&&info.turned>0.1&&v.up().y>0.8; why='drives and steers';
        if (t!=='rover') { H.clear(); const c=VEH.spawn(t,[bx-11.5,by,bz-12],0); c.pos.y+=d.spawnY; H.step(30,[],each); VEH.enter(c); H.step(180,['KeyW'],()=>{ if(H.bad(c)) nan=true; }); info.climb=+(c.pos.y-by).toFixed(2); v=c; } }
      const hp=Math.round(v.health); if (VEH.seated) VEH.exit(true);
      return { pass: pass && !nan, why: why + (nan ? ' (NaN!)' : ''), info, hp };`);
    ok(t + ': ' + r.why, r.pass, JSON.stringify(r.info) + ' hp ' + r.hp);
    await check();
  }
  // AI drives a jeep to a point; AI flies a fighter in circles; an AI gunner fires
  await home();
  const ai = await run(`
    const H=window.__H, {bx,by,bz}=window.__pad; H.clear();
    const j=VEH.spawn('jeep',[bx+0.5,by+0.05,bz+30],0); H.step(20); VEH.enterAI(j,0,'driver'); const tx=bx+12, tz=bz-25;
    for (let i=0;i<30*25;i++){ const dx=tx-j.pos.x, dz=tz-j.pos.z, dist=Math.hypot(dx,dz), sp=j.vel.length(); let e=Math.atan2(-dx,-dz)-j.yaw; while(e>Math.PI)e-=2*Math.PI; while(e<-Math.PI)e+=2*Math.PI;
      j.ai={ throttle: dist>3 ? Math.min(1,(dist-2)/10)*(sp>dist*0.9+1?0:1) : 0, steer: Math.max(-1,Math.min(1,-e*2)), brake: dist<3||sp>dist*0.9+2 }; VEH.update(1/30,G); if (dist<3 && sp<0.5) break; }
    const jerr=Math.hypot(tx-j.pos.x,tz-j.pos.z); H.clear();
    const f=VEH.spawn('fighter',[bx+0.5,by+120,bz],0); f.vel.set(0,0,-60); f.flown=true; f.state.gearDown=false; f.state.gear=0; VEH.enterAI(f,0,'pilot'); let turned=0, last=f.yaw, minY=1e9;
    for (let i=0;i<30*30;i++){ f.ai={ throttle:0.85, aimYaw:f.yaw+0.3, aimPitch:0.0 }; VEH.update(1/30,G); let d=f.yaw-last; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI; turned+=d; last=f.yaw; minY=Math.min(minY,f.pos.y-by); }
    H.clear(); const g=VEH.spawn('jeep',[bx+0.5,by+0.05,bz+30],0); H.step(10); VEH.enterAI(g,2,'gunner'); g.seats[2].ai={aimYaw:1.0,aimPitch:0.1,fire:true}; let shots=0; const pf=VEH.fire; VEH.fire=function(...a){shots++; return pf.apply(this,a);}; for(let i=0;i<60;i++) VEH.update(1/30,G); VEH.fire=pf; H.clear();
    return { jerr:+jerr.toFixed(1), circles:+(turned/6.283).toFixed(2), minY:Math.round(minY), shots };`);
  ok('AI drives a jeep to a point', ai.jerr < 4, 'miss ' + ai.jerr + ' m');
  ok('AI flies a fighter in circles', ai.circles > 1 && ai.minY > 20, ai.circles + ' circles, lowest ' + ai.minY + ' m');
  ok('AI gunner aims and fires', ai.shots > 5, ai.shots + ' shots');
  // the combat lane's soldier drivers (63c_aidrive.js) through VEH.enterAI and v.ai, stepped with BX.simulate
  await home();
  const ad = await run(`
    if (!window.AIDrive) return { skip: true };
    const P=window.__pad, T=A.THREE; window.__H.clear();
    const v=VEH.spawn('tank',[P.bx+0.5,P.by+0.05,P.bz+30],0,{team:1}); BX.simulate(1);
    const s={ dead:false, team:1, pos:new T.Vector3(P.bx+3,P.by,P.bz+30), vel:new T.Vector3(), yaw:0, mesh:{visible:true}, shadow:{visible:true}, die(){ this.dead=true; }, alive(){ return !this.dead; } };
    const boarded=AIDrive.board(s, v); const br={ s, objective:new T.Vector3(P.bx+0.5,P.by,P.bz-60) };
    const z0=v.pos.z; let seat=false; for (let i=0;i<30*8;i++){ AIDrive.drive(br, BX.STEP); BX.simulate(BX.STEP); if (v.seats[0].occupant===s) seat=true; }
    const moved=+(z0-v.pos.z).toFixed(1); AIDrive.leave(s);
    return { boarded, seat, moved, freed: !v.seats[0].occupant };`);
  if (!ad.skip) ok('soldier driver (63c) drives a tank with BX.simulate', ad.boarded && ad.seat && ad.moved > 10 && ad.freed, JSON.stringify(ad));
  await home();
  const net = await run(`
    const H=window.__H; H.clear(); G.player.yaw=0;
    const msg=VEH.cheatSpawn('tank'); const a=VEH.list[0]; const snap=JSON.stringify(VEH.serialize(a));
    const s1=JSON.parse(snap); s1.id=777; s1.p[0]+=12; const b=VEH.spawnFromSnapshot(s1); for(let i=0;i<20;i++) VEH.update(1/30,G); const s2=VEH.serialize(a); s2.id=777; s2.p[0]+=12; VEH.applySnapshot(b,s2); for(let i=0;i<30;i++) VEH.update(1/30,G);
    const r={ msg, bytes:snap.length, remote:b.remote, dx:+(b.pos.x-a.pos.x).toFixed(2), unknown:VEH.cheatSpawn('flying saucer').slice(0,22) }; H.clear(); return r;`);
  ok('cheatSpawn places a vehicle', /^Spawned|^Air start/.test(net.msg), net.msg);
  ok('cheatSpawn rejects unknown names', /^Unknown/.test(net.unknown), net.unknown);
  ok('snapshot round trip', net.remote && Math.abs(net.dx - 12) < 0.6, net.bytes + ' bytes, mirror offset ' + net.dx);
  const fails = results.filter((r) => !r[1]);
  console.log(`\n${results.length - fails.length}/${results.length} passed` + (fails.length ? '; failed: ' + fails.map((f) => f[0]).join('; ') : ''));
};
