// ================================================================ battles: Conquest and Team Deathmatch with AI squads
/*
  Battle API (window.Battle, also window.__ashlar.Battle)
    Battle.start(match, opts)     match 'conquest' | 'tdm'; opts = { perTeam, tickets, points, era, distance }
                                  Starts automatically when Game.session.match (or ?match=) is 'conquest' or 'tdm'.
    Battle.stop(silent)           end the battle, remove its soldiers, flags and vehicles, restore the player's hotbar
    Battle.deploy(cls, spawnIdx)  put the player in the fight with a class loadout at a spawn (0 = base, 1.. = owned points)
    Battle.active, .match, .state ('deploy' | 'live' | 'ended'), .teams[1|2] = { tickets, kills, deaths, score }
    Battle.points                 control points: { name, pos, owner (0, 1, 2), progress (-1..1), radius }
    Battle.addBots(n, team)       extra AI soldiers (also used by the bots cheat outside a battle)
    Battle.serialize()            { match, state, tickets, points: [[owner, progress]...], time } for the network
    Battle.applySnapshot(s)       mirror a host's battle state on a client
  Events: BX 'capture' (point, team), 'round' ({ winner, match })
*/
const Battle = {
  name: 'battle', order: 60,
  active: false, match: null, state: 'off', teams: null, points: [], bases: null, squads: [], spawned: [], vehicles: [], time: 0,
  playerCls: 'assault', pick: null, scoreboardOn: false, _autoKey: null, cfg: null, deathQueue: [],
  init() {
    window.Battle = this; if (window.__ashlar) window.__ashlar.Battle = this;
    this.mat = makeModelMaterial(); this.shadowMat = makeModelShadowMaterial();
    this._css();
    BX.on('kill', (target, source, kind, info) => this._onKill(target, source, kind, info));
    // in a battle, death leads to the deploy screen instead of ASHLAR's death screen
    const onDeath0 = Game.onDeath;
    Game.onDeath = function () { if (Battle.active) return Battle._playerDied(); return onDeath0.call(this); };
    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Tab') { e.preventDefault(); this._scoreboard(true); }
    });
    addEventListener('keyup', (e) => { if (e.code === 'Tab') this._scoreboard(false); });
    // Escape on the deploy screen opens the pause menu on top of it; the deploy screen comes back on resume
    addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || !this.ov || Game.state !== 'playing') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this._closeOverlay();
      if (this.state === 'deploy') this._deployT = 0.05;
      Game.pause();
    }, true);
  },
  // ---------------------------------------------------------------- set up
  _autoStart() {
    if (!Game.player || Game.state !== 'playing' || !Game.world) return;
    const key = Game.world.seed + ':' + (Game.player && Game.player.spawn ? Game.player.spawn.x : 0);
    if (this._autoKey === key) return;
    this._autoKey = key;
    const m = (Game.session && Game.session.match) || QS.get('match');
    if (m === 'conquest' || m === 'tdm') this.start(m);
  },
  // the nearest open standing spot: sky above and room around it, so nobody spawns inside a building or against a wall
  // room: how far around must be clear (2 for a soldier, 4 or more for a vehicle, which also wants level ground)
  ground(x, z, room = 2, avoid = null) {
    const w = Game.world, bx = Math.floor(x), bz = Math.floor(z);
    const solid = (X, Y, Z) => { const id = w.getId(X, Y, Z); return T_SOLID[id] || id === B.water; };
    const open = (s) => {
      const X = Math.floor(s.x), Y = Math.floor(s.y), Z = Math.floor(s.z);
      if (!w.isLoaded(X, Z)) return false;
      for (let k = 2; k < 18; k++) if (solid(X, Y + k, Z)) return false;
      let free = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const ax = X + dx * room, az = Z + dz * room;
        if (solid(ax, Y, az) || solid(ax, Y + 1, az)) continue;
        if (room > 2 && (!solid(ax, Y - 1, az) || solid(ax, Y + 2, az))) continue; // vehicles: level ground, headroom
        free++;
      }
      return free >= (room > 2 ? 8 : 7);
    };
    for (let r = 0, rmax = room > 2 ? 26 : 18; r <= rmax; r += 2) for (let dx = -r; dx <= r; dx += 2) for (let dz = -r; dz <= r; dz += 2) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      if (!w.isLoaded(bx + dx, bz + dz)) continue;
      const X = bx + dx, Z = bz + dz;
      // stand within a few blocks of the natural ground (streets and plazas can sit above it), never on a roof
      const top = w.gen.topSolid(X, Z);
      for (let y = Math.max(SEA + 1, top - 3); y <= Math.min(WORLD_H - 20, top + 7); y++) {
        const below = w.getId(X, y - 1, Z);
        if (!T_SOLID[below] || T_KIND[below] === KIND.leaves || solid(X, y, Z) || solid(X, y + 1, Z)) continue;
        const s = V3(X + 0.5, y, Z + 0.5); if (open(s) && !(avoid && avoid.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 7))) return s;
        break;
      }
    }
    return Game.safeStand(bx, bz);
  },
  start(match = 'conquest', o = {}) {
    if (this.active) this.stop(true);
    const p = Game.player, w = Game.world; if (!p || !w) return false;
    const era = o.era || Weapons.currentEra();
    const per = o.perTeam || { low: 8, medium: 10, high: 12, ultra: 16 }[Q.name] || 12;
    const D = o.distance || 62;
    // lay the front along dry, walkable land: of eight headings, the one with the least water and fewest steep
    // steps between the bases (an ancient battle across the great river never met)
    const lay = !o.noLayout && o.yaw === undefined && window.Areas && Areas.battleLayout ? Areas.battleLayout(p.pos, match) : null; // BX: authored city battle sites
    const yaw = lay ? lay.yaw : o.yaw !== undefined ? o.yaw : this._bestAxis(p, D), fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const o0 = lay ? lay.centre : p.pos.clone();
    this.active = true; this.match = match; this.state = 'deploy'; this.time = 0; this.era = era;
    this.cfg = { per, era, D };
    this.teams = { 1: { tickets: 0, kills: 0, deaths: 0, score: 0 }, 2: { tickets: 0, kills: 0, deaths: 0, score: 0 } };
    this.bases = lay ? { 1: lay.bases[0].y !== null ? V3(lay.bases[0].x, lay.bases[0].y, lay.bases[0].z) : this.ground(lay.bases[0].x, lay.bases[0].z), 2: lay.bases[1].y !== null ? V3(lay.bases[1].x, lay.bases[1].y, lay.bases[1].z) : this.ground(lay.bases[1].x, lay.bases[1].z) } : { 1: this.ground(o0.x - fx * D, o0.z - fz * D), 2: this.ground(o0.x + fx * D, o0.z + fz * D) }; // BX
    this.baseFlags = [this._flag(this.bases[1], 1, true), this._flag(this.bases[2], 2, true)];
    this.points = [];
    if (match === 'conquest') {
      const n = lay ? lay.points.length : o.points || (Q.name === 'low' ? 3 : 5); // BX
      const names = ['A', 'B', 'C', 'D', 'E'];
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * 1.15;
        const lat = (i % 2 ? 1 : -1) * (n > 3 ? 18 : 12) * (i === (n - 1) / 2 ? 0 : 1);
        const lp = lay && lay.points[i], pos = lp ? (lp.pos || this.ground(lp.x, lp.z)) : this.ground(o0.x + fx * D * t + rx * lat, o0.z + fz * D * t + rz * lat); // BX
        const pt = { name: names[i], pos, owner: 0, progress: 0, radius: 7.5, n1: 0, n2: 0, contested: false };
        // the points nearest each base start owned
        if (n >= 3 && i === 0) { pt.owner = 1; pt.progress = 1; } else if (n >= 3 && i === n - 1) { pt.owner = 2; pt.progress = -1; }
        pt.flag = this._flag(pos, pt.owner, false);
        this.points.push(pt);
      }
      const tk = o.tickets || 120 + per * 6;
      this.teams[1].tickets = this.teams[2].tickets = tk;
    } else {
      // deathmatch: invisible zones through the middle keep the fight moving
      for (let i = 0; i < 3; i++) { const t = (i - 1) * 0.5; this.points.push({ name: 'Z' + i, pos: this.ground(o0.x + fx * D * t + rx * (i - 1) * 14, o0.z + fz * D * t + rz * (i - 1) * 14), owner: 0, progress: 0, radius: 0, hidden: true }); }
      this.target = o.tickets || per * 5;
      this.teams[1].tickets = this.teams[2].tickets = this.target;
    }
    // squads of four on each side
    this.squads = [];
    for (const team of [1, 2]) {
      const n = team === 1 ? per - 1 : per;
      for (let i = 0; i < n; i++) this._spawnSoldier(team, i);
    }
    // vehicles parked at each base
    if (window.VEH && !o.noVehicles) {
      const kinds = VEH.eraVehicles ? VEH.eraVehicles(VEH.currentArea(), { battle: true }) : ({ ww2: ['jeep', 'tank'], modern: ['jeep', 'tank', 'attackheli'], moon: ['rover'], ancient: [] }[era] || []); // BX: the area's own vehicles
      for (const team of [1, 2]) kinds.forEach((k, i) => { if (VEH.types[k]) { const b = this.bases[team]; const side = (i - (kinds.length - 1) / 2) * 7; const pos = this.ground(b.x + rx * side + (team === 1 ? -fx : fx) * 8, b.z + rz * side + (team === 1 ? -fz : fz) * 8, 4, this.vehicles.map((q) => q.pos)); this.vehicles.push({ type: k, pos, yaw: team === 1 ? yaw : yaw + Math.PI, team, v: null, deadT: 0 }); } });
      for (const vs of this.vehicles) this._spawnVehicle(vs);
    }
    // the player joins the Larkspur Accord
    this.saved = { slots: p.inventory.slots.slice(0, 9).map((s) => s && Object.assign({}, s)), mode: p.mode, flying: p.flying, spawn: p.spawn.clone() };
    if (p.mode !== 'survival') { p.mode = 'survival'; Game.mode = 'survival'; p.flying = false; }
    this.player = { kills: 0, deaths: 0, score: 0, captures: 0 };
    this._hud();
    // battle controls replace the survival tips
    UI.hint.textContent = 'Mouse: fire and aim · R reload\n1 to 9 weapons and blocks · Tab scores\nB quartermaster · E vehicles · ` console'; UI.hint.style.opacity = 1; Game.hintT = 16;
    BX.hud.message((match === 'conquest' ? 'Conquest' : 'Team Deathmatch') + ': ' + BX.teams[1].name + ' against ' + BX.teams[2].name, { color: '#e8e0c0', time: 6 });
    if (Game.testMode && !QS.get('deployui')) this.deploy('assault', 0);
    else this._deployScreen();
    return true;
  },
  _bestAxis(p, D) {
    const g = Game.world.gen; let best = p.yaw, bs = 1e9;
    for (let k = 0; k < 8; k++) {
      const yaw = p.yaw + k * Math.PI / 4, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      let cost = k ? 0.6 : 0, prev = null, h0 = 0;
      for (let i = -12; i <= 12; i++) {
        const t = i / 12 * D * 1.05, h = g.column(p.pos.x + fx * t, p.pos.z + fz * t, {}).h;
        if (i === -12) h0 = h; else if (i === 12) cost += Math.abs(h - h0) * 0.6; // neither side should hold the high ground
        if (h < SEA + 0.5) cost += 4;
        if (prev !== null) cost += Math.max(0, Math.abs(h - prev) - 2) * 0.8;
        prev = h;
      }
      if (cost < bs) { bs = cost; best = yaw; }
    }
    return best;
  },
  _spawnSoldier(team, i) {
    const pattern = ['assault', 'medic', 'assault', 'support', 'engineer', 'recon', 'assault', 'medic', 'support', 'recon', 'engineer', 'assault'];
    const cls = pattern[i % pattern.length];
    let sq = this.squads.find((q) => q.team === team && q.members.length < 4);
    if (!sq) { sq = { id: this.squads.length + 1, team, members: [], objective: null, objIdx: -1 }; this.squads.push(sq); }
    const at = this._spawnPos(team, sq);
    const s = Soldiers.spawn(team, cls, at, { era: this.era, squad: sq, yaw: Math.atan2(this.bases[3 - team].x - at.x, this.bases[3 - team].z - at.z) });
    new Brain(s);
    s.brain.home = this.bases[team].clone();
    s.battle = true;
    sq.members.push(s);
    if (sq.objective) s.brain.objective = sq.objective;
    return s;
  },
  _spawnPos(team, sq) {
    // a friendly point near the front, otherwise the base
    let at = this.bases[team];
    if (this.match === 'conquest') {
      const own = this.points.filter((p) => p.owner === team && !p.contested);
      if (own.length && Math.random() < 0.6) at = own[Math.floor(Math.random() * own.length)].pos;
    }
    const a = Math.random() * 6.283, r = 2 + Math.random() * 5;
    return this.ground(at.x + Math.cos(a) * r, at.z + Math.sin(a) * r);
  },
  _spawnVehicle(vs) {
    try { vs.v = VEH.spawn(vs.type, vs.pos.clone().add(V3(0, (VEH.types[vs.type].spawnY || 0) + 0.3, 0)), vs.yaw, { team: vs.team }); vs.deadT = 0; } catch (e) { console.warn('battle vehicle', vs.type, e); vs.v = null; }
  },
  stop(silent) {
    if (!this.active) return;
    this.active = false; this.state = 'off';
    for (const sq of this.squads) for (const s of sq.members) if (Soldiers.list.includes(s)) Soldiers.remove(s);
    for (const s of [...Soldiers.list]) if (s.battle) Soldiers.remove(s);
    this.squads = [];
    for (const f of [...(this.baseFlags || []), ...this.points.map((p) => p.flag).filter(Boolean)]) this._removeFlag(f);
    this.points = []; this.baseFlags = [];
    if (window.VEH) for (const vs of this.vehicles) if (vs.v && VEH.list.includes(vs.v) && !(VEH.seated && VEH.seated.v === vs.v)) VEH.remove(vs.v);
    this.vehicles = [];
    const p = Game.player;
    if (p && this.saved && !silent) {
      for (let i = 0; i < 9; i++) p.inventory.slots[i] = this.saved.slots[i];
      p.inventory.version++;
      p.mode = this.saved.mode; Game.mode = p.mode; p.flying = this.saved.flying; p.spawn.copy(this.saved.spawn);
    }
    this.saved = null;
    if (this.hudEl) this.hudEl.style.display = 'none';
    this._closeOverlay();
    this._scoreboard(false);
  },
  // ---------------------------------------------------------------- the player's deploys
  // BX: loadouts are fully yours: every class can carry any four weapons from any era, saved on this device per era
  // and class (Customize on the Deploy screen); Reset goes back to the class's standard kit
  defaultLoadout(cls) { return (LOADOUTS[this.era] || LOADOUTS.ww2)[cls] || LOADOUTS.ww2.assault; },
  customLoadouts() { if (!this._custom) { try { this._custom = JSON.parse(localStorage.getItem('bfx.loadouts') || '{}') || {}; } catch (e) { this._custom = {}; } } return this._custom; },
  setLoadout(cls, list) { const c = this.customLoadouts(), k = (this.era || 'ww2') + '/' + cls; if (list) c[k] = list.filter((w) => WEAPONS[w]).slice(0, 4); else delete c[k]; try { localStorage.setItem('bfx.loadouts', JSON.stringify(c)); } catch (e) { /* private mode */ } },
  loadout(cls) { const c = this.customLoadouts()[(this.era || 'ww2') + '/' + cls]; return c && c.length ? c.filter((w) => WEAPONS[w]) : this.defaultLoadout(cls); },
  _loadoutEditor(cls, back) {
    const cur = this.loadout(cls), eras = Object.keys(Weapons.ERAS || {}), here = this.era || 'ww2';
    const order = [here, ...eras.filter((e) => e !== here)], label = { ancient: 'Ancient', ww2: 'World War era', modern: 'Modern', moon: 'Moon' };
    const opts = (sel) => '<option value="">(empty)</option>' + order.map((e) => `<optgroup label="${label[e] || e}">${(Weapons.ERAS[e] || []).filter((k) => WEAPONS[k]).map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${WEAPONS[k].name}</option>`).join('')}</optgroup>`).join('');
    const slots = ['Primary', 'Secondary', 'Third', 'Fourth'].map((n, i) => `<label class="bxb-lo"><span>${n}</span><select data-i="${i}">${opts(cur[i] || '')}</select></label>`).join('');
    const card = this._overlay(`<h1>${CLASSES[cls].name} loadout</h1><p class="sub">Pick any weapon for each slot. Saved on this device.</p><div class="bxb-los">${slots}</div><div class="row"><button data-a="reset">Reset to standard</button><button class="go" data-a="save">Done</button></div>`, (a) => {
      if (a === 'reset') { this.setLoadout(cls, null); back(); }
      else if (a === 'save') { const l = [...card.querySelectorAll('select')].map((s) => s.value).filter(Boolean); this.setLoadout(cls, l.length ? l : null); back(); }
    });
  },
  spawnOptions() { const out = [{ name: 'Base', pos: this.bases[1] }]; for (const p of this.points) if (!p.hidden && p.owner === 1 && !p.contested) out.push({ name: 'Point ' + p.name, pos: p.pos }); return out; },
  deploy(cls, spawnIdx = 0) {
    const p = Game.player; if (!p || !this.active) return false;
    this.playerCls = cls || this.playerCls;
    const opts = this.spawnOptions(), at = (opts[spawnIdx] || opts[0]).pos;
    // a spot with a clear view toward the enemy, so you never open your eyes facing a wall
    const e0 = this.bases[2];
    let pos = null;
    for (let k = 0; k < 8 && !pos; k++) {
      const a = Math.random() * 6.283, r = k < 2 ? 2.5 : 4 + k * 2;
      const c = this.ground(at.x + Math.cos(a) * r, at.z + Math.sin(a) * r);
      const eye = V3(c.x, c.y + 1.6, c.z), dx = e0.x - c.x, dz = e0.z - c.z, l = Math.hypot(dx, dz) || 1;
      if (!vRay(Game.world, eye, V3(dx / l, 0, dz / l), 10)) pos = c;
    }
    if (!pos) pos = this.ground(at.x, at.z);
    p.dead = false; p.health = 20; p.hunger = 20; p.air = 10; p.vel.set(0, 0, 0); p.pos.copy(pos); p.peakY = null; p.spawn.copy(pos);
    const e = this.bases[2]; p.yaw = p.camYaw = Math.atan2(-(e.x - pos.x), -(e.z - pos.z)); p.pitch = p.camPitch = 0;
    // the class loadout goes in the first slots; the rest of the hotbar keeps building blocks
    const lo = this.loadout(this.playerCls).slice();
    if (window.Shop && Shop.data.pick && WEAPONS[Shop.data.pick] && !lo.includes(Shop.data.pick)) lo.push(Shop.data.pick);
    for (let i = 0; i < 9; i++) { const s = p.inventory.slots[i]; if (s && ITEMS[s.k] && ITEMS[s.k].type === 'weapon') p.inventory.slots[i] = null; }
    lo.forEach((k, i) => Weapons.give(k, i));
    const blocks = { ancient: 'mudbrick', ww2: 'sandbags', modern: 'sandbags', moon: 'hull_panel' }[this.era];
    if (ITEMS[blocks] && !p.inventory.slots[lo.length]) p.inventory.slots[lo.length] = { k: blocks, n: 32 };
    p.inventory.version++; p.selected = 0;
    this.state = 'live'; this.protectUntil = BX.simTime + 3;
    this._closeOverlay();
    if (Game.state === 'dead' || Game.state === 'playing') { Game.state = 'playing'; UI.clearLayer(); UI.screen = null; UI.setHUD(true); Game.captureMouse(); }
    return true;
  },
  _playerDied() {
    if (this.match === 'conquest') this.teams[1].tickets = Math.max(0, this.teams[1].tickets - 1);
    this.teams[1].deaths++; this.player.deaths++;
    Game.releaseMouse();
    this.state = 'deploy';
    this._deployT = 2.5;
  },
  // ---------------------------------------------------------------- the round
  fixed(dt) {
    if (!this.active) { this._autoStart(); return; }
    if (!Game.player || !Game.world) { this.stop(true); return; }
    this.time += dt;
    if (this.state === 'deploy' && this._deployT !== undefined) { this._deployT -= dt; if (this._deployT <= 0) { this._deployT = undefined; this._deployScreen(); } }
    if (this.state === 'ended') { this._endT -= dt; if (this._endT <= 0) this._nextRound(); return; }
    // capture
    const all = Soldiers.list, P = Game.player;
    for (const pt of this.points) {
      if (pt.hidden) continue;
      let n1 = 0, n2 = 0;
      for (const s of all) { if (s.dead || !s.battle) continue; const dx = s.pos.x - pt.pos.x, dz = s.pos.z - pt.pos.z; if (dx * dx + dz * dz < pt.radius * pt.radius && Math.abs(s.pos.y - pt.pos.y) < 5) { if (s.team === 1) n1++; else if (s.team === 2) n2++; } }
      const pin = this._playerIn(pt);
      if (pin) n1++;
      pt.n1 = n1; pt.n2 = n2; pt.contested = n1 > 0 && n2 > 0;
      if (n1 && n2) continue;
      const rate = 0.09 * (1 + 0.3 * (Math.max(n1, n2) - 1));
      const before = pt.owner;
      if (n1) pt.progress = Math.min(1, pt.progress + rate * dt);
      else if (n2) pt.progress = Math.max(-1, pt.progress - rate * dt);
      if (pt.progress >= 1 && pt.owner !== 1) pt.owner = 1;
      else if (pt.progress <= -1 && pt.owner !== 2) pt.owner = 2;
      else if ((pt.owner === 1 && pt.progress <= 0) || (pt.owner === 2 && pt.progress >= 0)) pt.owner = 0;
      if (pt.owner !== before) {
        if (pt.owner) {
          BX.hud.message(BX.teams[pt.owner].name + ' captured point ' + pt.name, { color: BX.teams[pt.owner].color });
          this.teams[pt.owner].score += 200;
          if (pt.owner === 1 && pin) { this.player.captures++; this.player.score += 200; if (window.Shop) Shop.award('capture'); }
          for (const s of all) if (!s.dead && s.team === pt.owner && s.battle && s.pos.distanceTo(pt.pos) < pt.radius + 1) s.score += 100;
          BX.emit('capture', pt, pt.owner);
          if (Audio.ready) { Audio.tone({ freq: pt.owner === 1 ? 660 : 440, gain: 0.08, decay: 0.4 }); Audio.tone({ freq: pt.owner === 1 ? 990 : 330, gain: 0.06, decay: 0.5, delay: 0.15 }); }
        } else BX.hud.message('Point ' + pt.name + ' is neutral', { color: '#ddd' });
        this._paintFlag(pt);
      }
    }
    // ticket bleed when one side holds more points
    if (this.match === 'conquest') {
      this._bleedT = (this._bleedT || 0) + dt;
      if (this._bleedT > 4) {
        this._bleedT = 0;
        const o1 = this.points.filter((p) => p.owner === 1).length, o2 = this.points.filter((p) => p.owner === 2).length;
        if (o1 > o2) this.teams[2].tickets = Math.max(0, this.teams[2].tickets - (o1 - o2));
        else if (o2 > o1) this.teams[1].tickets = Math.max(0, this.teams[1].tickets - (o2 - o1));
      }
    }
    // the player's class perks: engineers repair friendly vehicles with G, medics heal teammates nearby
    if (this.state === 'live' && P && !P.dead) {
      if (this.playerCls === 'engineer' && window.VEH && BX.input.down('use')) { const v = VEH.nearest(P.pos, 4); if (v && v.team === 1 && v.health < v.maxHealth) { v.health = Math.min(v.maxHealth, v.health + v.maxHealth * 0.08 * dt); if (Math.random() < dt * 6) Ballistics._sparks(v.pos.clone().add(V3(0, 1, 0)), V3(0, 1, 0), 2); } }
      if (this.playerCls === 'medic') for (const s of all) if (!s.dead && s.team === 1 && s.hp < s.maxHp && s.pos.distanceTo(P.pos) < 6) s.hp = Math.min(s.maxHp, s.hp + 6 * dt);
    }
    // squad orders every two seconds
    this._orderT = (this._orderT || 0) - dt;
    if (this._orderT <= 0) { this._orderT = 2; this._orders(); }
    // reinforcements
    for (const team of [1, 2]) {
      // the player fills one Larkspur slot only while actually fighting (deployed, alive, on foot rules); otherwise a bot does
      const P = Game.player, playing = P && !P.dead && P.mode === 'survival' && this.state === 'live';
      const want = team === 1 && playing ? this.cfg.per - 1 : this.cfg.per;
      const alive = Soldiers.list.filter((s) => s.battle && s.team === team && !s.dead).length;
      const queued = this.deathQueue.filter((q) => q.team === team).length;
      if (alive + queued < want && this.teams[team].tickets > 0) this.deathQueue.push({ team, t: 5 + Math.random() * 3 });
    }
    for (let i = this.deathQueue.length - 1; i >= 0; i--) {
      const q = this.deathQueue[i]; q.t -= dt;
      if (q.t <= 0) { this.deathQueue.splice(i, 1); if (this.teams[q.team].tickets > 0) { for (const sq of this.squads) sq.members = sq.members.filter((m) => !m.dead && Soldiers.list.includes(m)); this._spawnSoldier(q.team, Math.floor(Math.random() * 12)); } }
    }
    // wrecked vehicles come back after a while
    for (const vs of this.vehicles) { if (!vs.v || vs.v.dead || !VEH.list.includes(vs.v)) { vs.deadT += dt; if (vs.deadT > 40) { if (vs.v && VEH.list.includes(vs.v) && !(VEH.seated && VEH.seated.v === vs.v)) VEH.remove(vs.v); this._spawnVehicle(vs); } } }
    // round end
    const t1 = this.teams[1].tickets, t2 = this.teams[2].tickets;
    if (this.match === 'conquest' && (t1 <= 0 || t2 <= 0)) this._end(t1 > t2 ? 1 : 2);
    if (this.match === 'tdm' && (this.teams[1].kills >= this.target || this.teams[2].kills >= this.target)) this._end(this.teams[1].kills >= this.target ? 1 : 2);
    if (this.time > 1500) this._end(t1 >= t2 ? 1 : 2);
  },
  _playerIn(pt) { const p = Game.player; if (!p || p.dead || this.state !== 'live' || (window.VEH && VEH.seated)) return false; const dx = p.pos.x - pt.pos.x, dz = p.pos.z - pt.pos.z; return dx * dx + dz * dz < pt.radius * pt.radius && Math.abs(p.pos.y - pt.pos.y) < 5; },
  _orders() {
    const pts = this.points;
    for (const sq of this.squads) {
      sq.members = sq.members.filter((m) => Soldiers.list.includes(m) && !m.dead);
      if (!sq.members.length) continue;
      const lead = sq.members[0];
      let best = null, bs = 1e9;
      if (this.match === 'conquest') {
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const mine = p.owner === sq.team && !p.contested && (sq.team === 1 ? p.progress >= 1 : p.progress <= -1);
          const assigned = this.squads.filter((q) => q !== sq && q.team === sq.team && q.objIdx === i).length;
          const d = p.pos.distanceTo(lead.pos);
          const s = d + (mine ? 70 : 0) + assigned * 35 + (p.contested ? -25 : 0) + (sq.objIdx === i ? -15 : 0);
          if (s < bs) { bs = s; best = i; }
        }
      } else {
        // deathmatch: hunt the nearest enemy (squads used to drift to separate zones and could stand 70 m apart for
        // a whole round); the first orders send everyone through the middle so the opening clash comes quickly
        let foe = null, fd = 1e9;
        for (const o of Soldiers.list) { if (!o.battle || o.dead || o.team === sq.team || o.civilian) continue; const d = o.pos.distanceTo(lead.pos); if (d < fd) { fd = d; foe = o; } }
        const P = Game.player;
        if (sq.team === 2 && P && !P.dead && P.mode === 'survival' && this.state === 'live' && P.pos.distanceTo(lead.pos) < fd) foe = { pos: P.pos };
        if (foe && this.time > 6) {
          sq.objIdx = -1; sq.objective = foe.pos.clone();
          for (const m of sq.members) if (m.brain) { m.brain.objective = sq.objective; m.brain.objectiveRun = true; m.brain.objectiveHold = false; }
          continue;
        }
        best = 1;
      }
      if (best === null) continue;
      sq.objIdx = best;
      sq.objective = pts[best].pos;
      for (const m of sq.members) if (m.brain) { m.brain.objective = sq.objective; m.brain.objectiveRun = pts[best].owner !== sq.team; m.brain.objectiveHold = pts[best].owner === sq.team; }
    }
  },
  _onKill(target, source, kind, info) {
    // money and experience for the player's kills anywhere
    if (source && source.isPlayer && target && target.kind === 'soldier' && target.team !== 1) {
      if (window.Shop) Shop.award('kill', info && info.head);
      Weapons.popup((info && info.head ? 'Headshot  ' : 'Kill  ') + '+' + (info && info.head ? 125 : 100));
    }
    if (!this.active || !target) return;
    const vt = target.isPlayer ? 1 : target.kind === 'soldier' && target.battle ? target.team : 0;
    if (!vt) return;
    if (!target.isPlayer) { this.teams[vt].deaths++; if (this.match === 'conquest') this.teams[vt].tickets = Math.max(0, this.teams[vt].tickets - 1); }
    const kt = source ? (source.isPlayer ? 1 : source.team) : 0;
    if (kt && kt !== vt) { this.teams[kt].kills++; this.teams[kt].score += 100; if (this.match === 'tdm') this.teams[3 - kt].tickets = Math.max(0, this.target - this.teams[kt].kills); }
    if (source && source.isPlayer && vt !== 1) { this.player.kills++; this.player.score += info && info.head ? 125 : 100; }
  },
  _end(winner) {
    if (this.state === 'ended') return;
    this.state = 'ended'; this._endT = 14; this.winner = winner;
    BX.emit('round', { winner, match: this.match });
    if (window.Shop) Shop.award(winner === 1 ? 'win' : 'loss');
    this._overlay(`<h1>${winner === 1 ? 'Victory' : 'Defeat'}</h1><p class="sub">${BX.teams[winner].name} won the ${this.match === 'conquest' ? 'conquest' : 'deathmatch'}.</p>${this._boardHtml()}<p class="sub">Next round in a few seconds.</p><div class="row"><button data-a="next">Next round</button><button data-a="leave">Leave battle</button></div>`, (a) => { if (a === 'next') this._nextRound(); else this.stop(); });
    Game.releaseMouse();
  },
  _nextRound() {
    const m = this.match, cfg = this.cfg;
    const p = Game.player;
    if (p && this.saved) { const s = this.saved; this.stop(false); if (p.dead) { p.dead = false; p.health = 20; } this.start(m, { perTeam: cfg.per, era: cfg.era }); }
  },

  // ---------------------------------------------------------------- flags and capture rings
  _flag(pos, team, base) {
    const g = new THREE.Group(), sg = new THREE.Group();
    const light = V4(0, 0, 0, 1);
    if (!this._flagGeo) {
      const pole = new ModelBuilder(), M = GK.M;
      pole.tube([[0, 0, 0], [0, 7.2, 0]], [0.06, 0.045], 12, M.worn);
      pole.ellipsoid([0, 7.25, 0], [0.09, 0.09, 0.09], 10, 8, M.brass);
      pole.box([0, 0.25, 0], [0.45, 0.25, 0.45], { layer: LAYER.stone_bricks, color: [1, 1, 1], uvScale: 1 });
      pole.box([0, 0.55, 0], [0.32, 0.06, 0.32], { layer: LAYER.stone_bricks, color: [0.9, 0.9, 0.9], uvScale: 1 });
      this._flagGeo = pole.geometry();
      this._bannerGeo = {};
      for (const t of [0, 1, 2]) {
        const b = new ModelBuilder();
        const col = t === 1 ? [0.32, 0.55, 0.86] : t === 2 ? [0.86, 0.45, 0.2] : [0.85, 0.84, 0.8];
        // a gently curved cloth with the faction emblem stitched on
        const W = 1.7, H = 1.05, segs = 8;
        for (let i = 0; i < segs; i++) {
          const x0 = (i / segs) * W, x1 = ((i + 1) / segs) * W, z0 = Math.sin(i * 0.9) * 0.08, z1 = Math.sin((i + 1) * 0.9) * 0.08;
          b.quad([[x0, -H, z0], [x1, -H, z1], [x1, 0, z1], [x0, 0, z0]], [[x0, 0], [x1, 0], [x1, H], [x0, H]], { layer: LAYER.cloth, color: col, rough: 0.95, metal: 0, uvScale: 2 });
        }
        if (t) SoldierModels.insignia(b, t, [0.85, -0.52, 0.09], 0, 0, 7);
        this._bannerGeo[t] = b.geometry();
      }
    }
    const pole = new THREE.Mesh(this._flagGeo, this.mat), ps = new THREE.Mesh(this._flagGeo, this.shadowMat);
    const banner = new THREE.Mesh(this._bannerGeo[team], this.mat), bs = new THREE.Mesh(this._bannerGeo[team], this.shadowMat);
    for (const m of [pole, banner]) { m.userData.light = light; perObjectLight(m); }
    banner.position.set(0.05, 7.0, 0); bs.position.copy(banner.position);
    g.add(pole, banner); sg.add(ps, bs);
    const s = base ? 1.3 : 1;
    for (const o of [g, sg]) { o.position.copy(pos); o.scale.setScalar(s); o.updateMatrixWorld(true); }
    Pipeline.scenes.gbuf.add(g); Pipeline.scenes.shadow.add(sg);
    const l = Game.world.getLight(Math.floor(pos.x), pos.y + 3, Math.floor(pos.z)); light.set(l[0], l[1], l[2], l[3]);
    return { g, sg, banner, bs, light, team, base, pos };
  },
  _removeFlag(f) { Pipeline.scenes.gbuf.remove(f.g); Pipeline.scenes.shadow.remove(f.sg); },
  _paintFlag(pt) {
    const f = pt.flag; if (!f) return;
    const t = pt.progress > 0.001 ? 1 : pt.progress < -0.001 ? 2 : 0;
    if (f.team !== t) { f.team = t; f.banner.geometry = this._bannerGeo[t]; f.bs.geometry = this._bannerGeo[t]; }
  },
  update(dt) {
    if (!this.active) return;
    const t = Game.clock;
    for (const pt of this.points) {
      const f = pt.flag; if (!f) continue;
      this._paintFlag(pt);
      const h = 1.2 + Math.abs(pt.progress) * 5.8;
      f.banner.position.y = h; f.bs.position.y = h;
      f.banner.rotation.y = Math.sin(t * 1.3 + pt.pos.x) * 0.12 + Math.sin(t * 3.1) * 0.04; f.bs.rotation.y = f.banner.rotation.y;
      f.g.updateMatrixWorld(true); f.sg.updateMatrixWorld(true);
      const l = Game.world.getLight(Math.floor(pt.pos.x), pt.pos.y + 3, Math.floor(pt.pos.z)); f.light.set(l[0], l[1], l[2], l[3]);
    }
    for (const f of this.baseFlags || []) { f.banner.rotation.y = Math.sin(t * 1.1 + f.pos.z) * 0.12; f.g.updateMatrixWorld(true); }
    this._updateHud(dt);
  },
  particles(push, dt, t, cam) {
    if (!this.active) return;
    for (const pt of this.points) {
      if (pt.hidden) continue;
      const d = Math.hypot(pt.pos.x - cam.x, pt.pos.z - cam.z); if (d > 110) continue;
      const n = 56;
      const c = pt.owner === 1 ? [0.35, 0.65, 1.4] : pt.owner === 2 ? [1.4, 0.6, 0.22] : [1, 1, 0.95];
      const blink = pt.contested ? 0.5 + 0.5 * Math.sin(t * 8) : 1;
      const prog = Math.abs(pt.progress), side = pt.progress >= 0 ? [0.35, 0.65, 1.4] : [1.4, 0.6, 0.22];
      // ring heights are cached and refreshed now and then (the ground can be blown away)
      if (!pt.ringY || t - pt.ringT > 3) { pt.ringT = t; pt.ringY = pt.ringY || new Float32Array(n); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; pt.ringY[i] = Game.world.roofAt(pt.pos.x + Math.cos(a) * pt.radius, pt.pos.z + Math.sin(a) * pt.radius); } }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283, x = pt.pos.x + Math.cos(a) * pt.radius, z = pt.pos.z + Math.sin(a) * pt.radius;
        const y = pt.ringY[i];
        const lit = (i / n) <= prog;
        const col = pt.owner ? c : lit ? side : c;
        const k = (lit || pt.owner ? 2.6 : 0.9) * blink;
        push(1, x, (Math.abs(y - pt.pos.y) < 4 ? y : pt.pos.y) + 0.12, z, 0.09, col[0] * k, col[1] * k, col[2] * k, 0.85, 0, 1, i);
      }
    }
  },

  // ---------------------------------------------------------------- HUD, deploy screen, scoreboard
  _css() {
    const css = document.createElement('style');
    css.textContent = `
.bxb-top { position: absolute; left: 50%; top: 14px; transform: translateX(-50%); display: flex; align-items: center; gap: 14px; padding: 8px 16px; border-radius: 12px; background: rgba(14,18,22,.58); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(6px); font-size: 14px; }
.bxb-tk { display: flex; flex-direction: column; gap: 4px; min-width: 120px; }
.bxb-tk b { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
.bxb-tk.r { align-items: flex-end; text-align: right; }
.bxb-bar { height: 5px; width: 120px; border-radius: 3px; background: rgba(255,255,255,.12); overflow: hidden; }
.bxb-bar u { display: block; height: 100%; }
.bxb-pts { display: flex; gap: 6px; }
.bxb-pt { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-weight: 600; font-size: 14px; border: 2px solid rgba(255,255,255,.35); background: rgba(200,200,200,.18); position: relative; overflow: hidden; }
.bxb-pt i { position: absolute; left: 0; right: 0; bottom: 0; opacity: .55; }
.bxb-pt span { position: relative; }
.bxb-cap { position: absolute; left: 50%; top: 74px; transform: translateX(-50%); padding: 6px 14px; border-radius: 10px; background: rgba(14,18,22,.58); font-size: 14px; display: none; text-align: center; }
.bxb-cap .bxb-bar { width: 220px; margin-top: 5px; }
.bxb-ov { position: fixed; inset: 0; z-index: 30; display: grid; place-items: center; background: rgba(8,10,12,.55); backdrop-filter: blur(4px); font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #eef0ec; pointer-events: auto; }
.bxb-card { width: min(900px, 94vw); max-height: 92vh; overflow: auto; padding: 24px 28px; border-radius: 16px; background: rgba(20,24,28,.92); border: 1px solid rgba(255,255,255,.1); box-shadow: 0 20px 60px #0008; }
.bxb-card h1 { margin: 0 0 4px; font-size: 26px; font-weight: 600; }
.bxb-card h2 { margin: 18px 0 8px; font-size: 15px; font-weight: 600; color: #c8d0d0; }
.bxb-card .sub { color: #aab4b4; margin: 4px 0 10px; font-size: 14px; }
.bxb-classes { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
.bxb-cls { padding: 12px; border-radius: 12px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1); cursor: pointer; font-size: 13px; line-height: 1.35; }
.bxb-cls b { display: block; font-size: 15px; margin-bottom: 4px; }
.bxb-cls small { display: block; color: #9fb0b0; margin-top: 6px; }
.bxb-edit { display: inline-block; margin-top: 8px; padding: 4px 10px; border-radius: 12px; font-size: 12px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.16); cursor: pointer; }
.bxb-edit:hover { background: rgba(255,255,255,.16); }
.bxb-los { display: grid; gap: 10px; margin: 14px 0; }
.bxb-lo { display: grid; grid-template-columns: 90px 1fr; align-items: center; gap: 10px; font-size: 14px; }
.bxb-lo select { font: 500 14px system-ui, -apple-system, "Segoe UI", sans-serif; padding: 8px 10px; border-radius: 8px; background: rgba(6,9,12,.85); color: #eef0ec; border: 1px solid rgba(255,255,255,.18); }
.bxb-cls.on, .bxb-sp.on { border-color: #e8d9a8; background: rgba(232,217,168,.12); }
.bxb-sps { display: flex; flex-wrap: wrap; gap: 8px; }
.bxb-sp { padding: 8px 14px; border-radius: 10px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.12); cursor: pointer; font-size: 14px; }
.bxb-card .row { display: flex; gap: 10px; justify-content: flex-end; margin-top: 18px; }
.bxb-card button { font: inherit; font-size: 15px; padding: 10px 22px; border-radius: 10px; border: 1px solid rgba(255,255,255,.18); background: rgba(255,255,255,.08); color: #eef0ec; cursor: pointer; }
.bxb-card button.go { background: #d9c58e; color: #1a1a14; border-color: #d9c58e; font-weight: 600; }
.bxb-board { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.bxb-board td, .bxb-board th { padding: 4px 8px; text-align: right; font-variant-numeric: tabular-nums; }
.bxb-board td:first-child, .bxb-board th:first-child { text-align: left; }
.bxb-board th { color: #9fb0b0; font-weight: 500; }
.bxb-board tr.me td { color: #f2e6b8; font-weight: 600; }
.bxb-teams { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
.bxb-sb { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: none; }
`;
    document.head.appendChild(css);
  },
  _hud() {
    if (!this.hudEl) {
      const h = this.hudEl = BX.hud.panel('bxb');
      h.style.cssText = 'position:absolute;inset:0;';
      h.innerHTML = '<div class="bxb-top"><div class="bxb-tk"><span class="n1"></span><b class="t1"></b><div class="bxb-bar"><u class="b1"></u></div></div><div class="bxb-pts"></div><div class="bxb-tk r"><span class="n2"></span><b class="t2"></b><div class="bxb-bar"><u class="b2"></u></div></div></div><div class="bxb-cap"><span></span><div class="bxb-bar"><u></u></div></div><div class="bxb-sb bxb-card"></div>';
    }
    const h = this.hudEl; h.style.display = '';
    h.querySelector('.n1').textContent = BX.teams[1].name; h.querySelector('.n2').textContent = BX.teams[2].name;
    h.querySelector('.n1').style.color = BX.teams[1].color; h.querySelector('.n2').style.color = BX.teams[2].color;
    h.querySelector('.b1').style.background = BX.teams[1].color; h.querySelector('.b2').style.background = BX.teams[2].color;
    const pts = h.querySelector('.bxb-pts'); pts.innerHTML = '';
    this.ptEls = this.points.filter((p) => !p.hidden).map((p) => { const d = document.createElement('div'); d.className = 'bxb-pt'; d.innerHTML = `<i></i><span>${p.name}</span>`; pts.appendChild(d); return d; });
    this._tk0 = Math.max(this.teams[1].tickets, 1);
  },
  _updateHud() {
    const h = this.hudEl; if (!h) return;
    const T = this.teams;
    const v1 = this.match === 'tdm' ? T[1].kills : T[1].tickets, v2 = this.match === 'tdm' ? T[2].kills : T[2].tickets;
    const key = v1 + '|' + v2 + '|' + this.points.map((p) => p.owner + ':' + p.progress.toFixed(2)).join(',');
    if (key !== this._hk) {
      this._hk = key;
      h.querySelector('.t1').textContent = v1; h.querySelector('.t2').textContent = v2;
      const max = this.match === 'tdm' ? this.target : this._tk0;
      h.querySelector('.b1').style.width = clamp(v1 / max * 100, 0, 100) + '%'; h.querySelector('.b2').style.width = clamp(v2 / max * 100, 0, 100) + '%';
      this.points.filter((p) => !p.hidden).forEach((p, i) => { const el = this.ptEls[i]; if (!el) return; el.style.borderColor = p.owner ? BX.teams[p.owner].color : 'rgba(255,255,255,.35)'; const f = el.querySelector('i'); f.style.background = p.progress >= 0 ? BX.teams[1].color : BX.teams[2].color; f.style.top = (100 - Math.abs(p.progress) * 100) + '%'; });
    }
    const cap = h.querySelector('.bxb-cap'), here = this.points.find((p) => !p.hidden && this._playerIn(p));
    cap.style.display = here ? 'block' : 'none';
    if (here) {
      cap.querySelector('span').textContent = here.contested ? `Point ${here.name}: contested` : here.owner === 1 && here.progress >= 1 ? `Point ${here.name}: held` : `Capturing point ${here.name}`;
      const u = cap.querySelector('u'); u.style.width = Math.abs(here.progress) * 100 + '%'; u.style.background = here.progress >= 0 ? BX.teams[1].color : BX.teams[2].color;
    }
    if (this.scoreboardOn) this._renderBoard();
  },
  _boardHtml() {
    const row = (name, k, d, s, me) => `<tr class="${me ? 'me' : ''}"><td>${name}</td><td>${k}</td><td>${d}</td><td>${s}</td></tr>`;
    const side = (team) => {
      const list = Soldiers.list.filter((s) => s.battle && s.team === team).map((s) => [s.name, s.kills, s.deaths, s.score, false]);
      if (team === 1) list.push(['You', this.player.kills, this.player.deaths, this.player.score, true]);
      list.sort((a, b) => b[3] - a[3]);
      const T = this.teams[team];
      return `<div><h2 style="color:${BX.teams[team].color}">${BX.teams[team].name} · ${this.match === 'tdm' ? T.kills + ' kills' : T.tickets + ' tickets'}</h2><table class="bxb-board"><tr><th>Name</th><th>K</th><th>D</th><th>Score</th></tr>${list.map((r) => row(...r)).join('')}</table></div>`;
    };
    return `<div class="bxb-teams">${side(1)}${side(2)}</div>`;
  },
  _renderBoard() { const el = this.hudEl.querySelector('.bxb-sb'); el.innerHTML = `<h1>${this.match === 'conquest' ? 'Conquest' : 'Team Deathmatch'}</h1>` + this._boardHtml(); },
  _scoreboard(on) {
    this.scoreboardOn = !!on && this.active;
    if (!this.hudEl) return;
    const el = this.hudEl.querySelector('.bxb-sb');
    el.style.display = this.scoreboardOn ? 'block' : 'none';
    if (this.scoreboardOn) this._renderBoard();
  },
  _overlay(html, onAction) {
    this._closeOverlay();
    const ov = document.createElement('div'); ov.className = 'bxb-ov';
    const card = document.createElement('div'); card.className = 'bxb-card'; card.innerHTML = html;
    ov.appendChild(card); document.body.appendChild(ov);
    ov.addEventListener('mousedown', (e) => e.stopPropagation());
    card.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) onAction(b.dataset.a, b); });
    this.ov = ov;
    this.claim = BX.input.claim('battle', { mouse: true });
    return card;
  },
  _closeOverlay() { if (this.ov) { this.ov.remove(); this.ov = null; } if (this.claim) { this.claim.release(); this.claim = null; } },
  _deployScreen() {
    if (!this.active) return;
    Game.releaseMouse();
    const sel = { cls: this.playerCls, sp: 0 };
    const opts = this.spawnOptions();
    const cards = Object.entries(CLASSES).map(([k, c]) => `<div class="bxb-cls ${k === sel.cls ? 'on' : ''}" data-a="cls" data-k="${k}"><b>${c.name}</b>${c.desc}<small>${this.loadout(k).map((w) => WEAPONS[w].name).join(' · ')}</small><span class="bxb-edit" data-a="edit" data-k="${k}">Customize</span></div>`).join('');
    const sps = opts.map((o, i) => `<div class="bxb-sp ${i === 0 ? 'on' : ''}" data-a="sp" data-i="${i}">${o.name}</div>`).join('');
    const T = this.teams;
    const card = this._overlay(`<h1>Deploy</h1><p class="sub">${this.match === 'conquest' ? 'Conquest' : 'Team Deathmatch'} · ${BX.teams[1].name} ${this.match === 'tdm' ? T[1].kills : T[1].tickets} · ${BX.teams[2].name} ${this.match === 'tdm' ? T[2].kills : T[2].tickets}</p><h2>Class</h2><div class="bxb-classes">${cards}</div><h2>Spawn</h2><div class="bxb-sps">${sps}</div><div class="row"><button data-a="leave">Leave battle</button><button class="go" data-a="go">Deploy</button></div>`, (a, el) => {
      if (a === 'edit') { this.playerCls = el.dataset.k; this._loadoutEditor(el.dataset.k, () => this._deployScreen()); return; }
      if (a === 'cls') { sel.cls = el.dataset.k; this.playerCls = sel.cls; for (const c of card.querySelectorAll('.bxb-cls')) c.classList.toggle('on', c === el); }
      else if (a === 'sp') { sel.sp = +el.dataset.i; for (const c of card.querySelectorAll('.bxb-sp')) c.classList.toggle('on', c === el); }
      else if (a === 'go') this.deploy(sel.cls, sel.sp);
      else if (a === 'leave') { const p = Game.player; this.stop(); if (p && p.dead) { p.respawn(); Game.begin(); } }
    });
  },
  addBots(n = 4, team = 2) {
    const p = Game.player; if (!p) return 0;
    const era = Weapons.currentEra();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = 18 + Math.random() * 14;
      const pos = this.ground(p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r);
      const s = Soldiers.spawn(team, ['assault', 'medic', 'support', 'recon', 'engineer'][i % 5], pos, { era });
      new Brain(s);
      s.brain.objective = team === 1 ? p.pos : p.pos.clone();
      if (this.active) { s.battle = true; }
    }
    return n;
  },
  // ---------------------------------------------------------------- network
  serialize() { if (!this.active) return null; return { match: this.match, state: this.state, era: this.era, t: [this.teams[1].tickets, this.teams[2].tickets, this.teams[1].kills, this.teams[2].kills], points: this.points.map((p) => [p.name, +p.pos.x.toFixed(1), +p.pos.y.toFixed(1), +p.pos.z.toFixed(1), p.owner, +p.progress.toFixed(3)]), time: Math.round(this.time) }; },
  applySnapshot(s) {
    if (!s) { if (this.active) this.stop(true); return; }
    if (!this.teams) this.teams = { 1: { tickets: 0, kills: 0, deaths: 0, score: 0 }, 2: { tickets: 0, kills: 0, deaths: 0, score: 0 } };
    [this.teams[1].tickets, this.teams[2].tickets, this.teams[1].kills, this.teams[2].kills] = s.t;
    for (let i = 0; i < s.points.length; i++) { const r = s.points[i]; if (this.points[i]) { this.points[i].owner = r[4]; this.points[i].progress = r[5]; } }
  },
};
BX.register(Battle);
