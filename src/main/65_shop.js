// ================================================================ shop, progression, achievements and the cheat registry
/*
  Shop API (window.Shop, also window.__ashlar.Shop)
    Shop.data                     { money, xp, owned: [keys], pick, stats: {...}, ach: {...} } saved in localStorage
    Shop.level()                  level from xp
    Shop.award(kind, head)        'kill' | 'capture' | 'win' | 'loss': money and xp (no achievements while cheats are on)
    Shop.buy(key)                 buy a weapon (adds it to the inventory and the owned list); true on success
    Shop.open() / Shop.close()    the shop screen (B key)
    Shop.armor                    rounds of armour left (25% less damage while > 0)
  Cheat registry (window.CHEATS, also BX.cheats): shared with the cheat console built by another module
    CheatRegistry.add(name, desc, fn)    fn(args, game) -> short status string
    CHEATS.run('give kestrel')    run a typed line; returns the status string
    CHEATS.list                   Map name -> { desc, fn }
    CHEAT / CHEATS.flags          { god, ammo, money, bigboom, ... } flags honoured by combat code (god via BX.damage)
*/
const ACHIEVEMENTS = [
  ['first_blood', 'Opening Shot', 'Defeat your first soldier', (s) => s.kills >= 1],
  ['ten_down', 'Squad Leader', 'Defeat 10 soldiers', (s) => s.kills >= 10],
  ['hundred', 'Front Line Veteran', 'Defeat 100 soldiers', (s) => s.kills >= 100],
  ['headhunter', 'Steady Hand', 'Land 10 headshots', (s) => s.heads >= 10],
  ['flag', 'Planting the Flag', 'Capture a control point', (s) => s.captures >= 1],
  ['flags10', 'Map Painter', 'Capture 10 control points', (s) => s.captures >= 10],
  ['win', 'Victory', 'Win a battle', (s) => s.wins >= 1],
  ['win5', 'Campaigner', 'Win 5 battles', (s) => s.wins >= 5],
  ['boom', 'Demolition', 'Set off 25 explosions', (s) => s.booms >= 25],
  ['collapse', 'Bring It Down', 'Collapse a structure', (s) => s.collapses >= 1],
  ['collector', 'Collector', 'Own 8 weapons', (s, d) => d.owned.length >= 8],
  ['rich', 'War Chest', 'Hold 10,000 at once', (s, d) => d.money >= 10000],
];
const Shop = {
  name: 'shop', order: 70,
  KEY: 'bfx.progress.v1', data: null, armor: 0,
  init() {
    window.Shop = this; if (window.__ashlar) window.__ashlar.Shop = this;
    this.load();
    this._css();
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.ov) { e.stopImmediatePropagation(); this.close(); return; } // Escape closes the shop without also pausing
      if (e.code !== 'KeyB' || e.repeat) return;
      if (this.ov) { this.close(); return; }
      if (Game.state === 'playing' && Game.player && !BX.input.claimed) this.open();
    });
    BX.on('explode', (e) => { if (e.team === 1 || e.team === 0) { this.data.stats.booms++; this._check(); } });
    BX.on('collapse', () => { this.data.stats.collapses++; this._check(); });
    BX.on('round', () => { if (this.armor > 0) this.armor--; });
  },
  load() {
    let d = null; try { d = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { d = null; }
    this.data = Object.assign({ money: 1500, xp: 0, owned: [], pick: null, stats: {}, ach: {} }, d || {});
    this.data.stats = Object.assign({ kills: 0, heads: 0, captures: 0, wins: 0, losses: 0, booms: 0, collapses: 0 }, this.data.stats);
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { /* storage unavailable */ } },
  level() { return 1 + Math.floor(Math.sqrt(this.data.xp / 250)); },
  get cheating() { const f = (BX.cheats && BX.cheats.flags) || {}; return Object.keys(f).some((k) => f[k]); },
  award(kind, head) {
    const d = this.data, s = d.stats;
    const R = { kill: [100, 50], capture: [200, 120], win: [500, 300], loss: [150, 80] }[kind] || [0, 0];
    let money = R[0] + (head ? 25 : 0), xp = R[1] + (head ? 25 : 0);
    if (BX.cheatFlag('money')) money *= 5;
    const lv = this.level();
    d.money += money; d.xp += xp;
    if (kind === 'kill') { s.kills++; if (head) s.heads++; }
    else if (kind === 'capture') s.captures++;
    else if (kind === 'win') s.wins++;
    else if (kind === 'loss') s.losses++;
    if (this.level() > lv) BX.hud.message('Level ' + this.level() + ' reached', { color: '#f2e6b8' });
    if (kind !== 'kill') BX.hud.message(`+${money} money · +${xp} xp`, { color: '#d8cfa8', time: 3 });
    this._check();
    this.save();
  },
  _check() {
    if (this.cheating) return; // achievements pause while cheats are on
    const d = this.data;
    for (const [id, name, desc, fn] of ACHIEVEMENTS) if (!d.ach[id] && fn(d.stats, d)) { d.ach[id] = Date.now(); BX.hud.message('Achievement: ' + name + ' (' + desc + ')', { color: '#f2d27a', time: 7 }); if (Audio.ready) { Audio.tone({ freq: 784, gain: 0.07, decay: 0.3 }); Audio.tone({ freq: 1175, gain: 0.06, decay: 0.5, delay: 0.12 }); } }
    this.save();
  },
  price(key) { return WEAPONS[key] ? WEAPONS[key].price : 0; },
  buy(key) {
    const d = this.data, w = WEAPONS[key]; if (!w) return false;
    const owned = d.owned.includes(key);
    if (!owned) { if (d.money < w.price) return false; d.money -= w.price; d.owned.push(key); }
    Weapons.give(key);
    this._check(); this.save();
    return true;
  },
  buyAmmo() { const w = Weapons.held(); if (!w || w.kind === 'melee') return false; const cost = 60; if (this.data.money < cost) return false; this.data.money -= cost; Weapons.refill(w.key); this.save(); return true; },
  buyArmor() { if (this.data.money < 400) return false; this.data.money -= 400; this.armor = 2; this.save(); return true; },
  buyMedkit() { const p = Game.player; if (!p || this.data.money < 150) return false; this.data.money -= 150; p.health = 20; this.save(); return true; },

  // ---------------------------------------------------------------- the shop screen
  _css() {
    const css = document.createElement('style');
    css.textContent = `
.bxs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
.bxs-it { padding: 10px; border-radius: 12px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1); cursor: pointer; font-size: 13px; display: flex; flex-direction: column; gap: 4px; }
.bxs-it img { width: 72px; height: 72px; align-self: center; }
.bxs-it b { font-size: 14px; font-weight: 600; }
.bxs-it em { font-style: normal; color: #e8d9a8; }
.bxs-it.own em { color: #9fd0a0; }
.bxs-it.no { opacity: .5; }
.bxs-it.pick { border-color: #e8d9a8; }
.bxs-tabs { display: flex; gap: 8px; margin: 10px 0; }
.bxs-tabs div { padding: 6px 14px; border-radius: 10px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.12); cursor: pointer; }
.bxs-tabs div.on { border-color: #e8d9a8; background: rgba(232,217,168,.12); }
.bxs-head { display: flex; justify-content: space-between; align-items: baseline; }
.bxs-head .m { font-size: 20px; font-weight: 600; color: #f2e6b8; }
.bxs-ach { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px; font-size: 13px; }
.bxs-ach div { padding: 8px 10px; border-radius: 10px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08); color: #889; }
.bxs-ach div.got { color: #eef0ec; border-color: rgba(242,210,122,.5); }
`;
    document.head.appendChild(css);
  },
  open(tab) {
    this.close();
    this.tab = tab || this.tab || Weapons.currentEra();
    Game.releaseMouse();
    const ov = document.createElement('div'); ov.className = 'bxb-ov';
    const card = document.createElement('div'); card.className = 'bxb-card'; ov.appendChild(card);
    document.body.appendChild(ov); this.ov = ov; this.card = card;
    ov.addEventListener('mousedown', (e) => e.stopPropagation());
    this.claim = BX.input.claim('shop', { mouse: true });
    card.addEventListener('click', (e) => this._click(e));
    this._render();
  },
  close() { if (this.ov) { this.ov.remove(); this.ov = null; } if (this.claim) { this.claim.release(); this.claim = null; if (Game.state === 'playing') Game.captureMouse(); } },
  _render() {
    const d = this.data, tabs = [['ancient', 'Ancient'], ['ww2', 'Wartime'], ['modern', 'Modern'], ['moon', 'Selene'], ['gear', 'Gear'], ['ach', 'Achievements']];
    let body = '';
    if (this.tab === 'gear') body = `<div class="bxs-grid"><div class="bxs-it" data-a="ammo"><b>Ammunition</b>Refill the held weapon<em>60</em></div><div class="bxs-it" data-a="armor"><b>Plate armour</b>25% less damage for two rounds${this.armor ? ' (worn)' : ''}<em>400</em></div><div class="bxs-it" data-a="med"><b>Field dressing</b>Back to full health<em>150</em></div></div>`;
    else if (this.tab === 'ach') body = `<div class="bxs-ach">${ACHIEVEMENTS.map(([id, n, desc]) => `<div class="${d.ach[id] ? 'got' : ''}"><b>${n}</b><br>${desc}</div>`).join('')}</div><p class="sub">${this.cheating ? 'Achievements are paused while cheats are on.' : ''}</p>`;
    else body = `<div class="bxs-grid">${Weapons.ERAS[this.tab].map((k) => { const w = WEAPONS[k], own = d.owned.includes(k); return `<div class="bxs-it ${own ? 'own' : d.money < w.price ? 'no' : ''} ${d.pick === k ? 'pick' : ''}" data-a="w" data-k="${k}"><img src="${Icons.get(k)}"><b>${w.name}</b>${own ? 'Owned · click to take one' : ''}<em>${own ? (d.pick === k ? 'In your loadout' : 'Right click: add to loadout') : w.price}</em></div>`; }).join('')}</div>`;
    this.card.innerHTML = `<div class="bxs-head"><h1>Quartermaster</h1><span class="m">${d.money.toLocaleString()}</span></div><p class="sub">Level ${this.level()} · ${d.xp.toLocaleString()} xp · B closes</p><div class="bxs-tabs">${tabs.map(([k, n]) => `<div class="${this.tab === k ? 'on' : ''}" data-a="tab" data-k="${k}">${n}</div>`).join('')}</div>${body}<div class="row"><button data-a="close">Close</button></div>`;
    this.card.oncontextmenu = (e) => { e.preventDefault(); const el = e.target.closest('[data-k]'); if (el && el.dataset.a === 'w' && d.owned.includes(el.dataset.k)) { d.pick = el.dataset.k; this.save(); this._render(); } };
  },
  _click(e) {
    const el = e.target.closest('[data-a]'); if (!el) return;
    const a = el.dataset.a;
    if (a === 'tab') this.tab = el.dataset.k;
    else if (a === 'close') { this.close(); return; }
    else if (a === 'w') { if (this.buy(el.dataset.k)) { if (Audio.ready) Audio.play('pickup', 0.6); } else if (Audio.ready) WAudio.click(); }
    else if (a === 'ammo') this.buyAmmo(); else if (a === 'armor') this.buyArmor(); else if (a === 'med') this.buyMedkit();
    this._render();
  },
};
BX.register(Shop);

// ================================================================ cheat registry shared with the cheat console
const CheatRegistry = (() => {
  const prev = BX.cheats && BX.cheats.list instanceof Map ? BX.cheats : null;
  const C = prev || { list: new Map(), flags: {} };
  if (!C.flags) C.flags = {};
  if (!C.add) C.add = function (name, desc, fn) { this.list.set(name.toLowerCase(), { desc, fn }); return this; };
  if (!C.run) C.run = function (line) {
    const parts = String(line || '').trim().split(/\s+/); const name = (parts.shift() || '').toLowerCase();
    const c = this.list.get(name); if (!c) return 'Unknown cheat: ' + name;
    let r; try { r = c.fn(parts, Game); } catch (e) { r = 'Cheat failed: ' + e.message; }
    BX.emit('cheat', name, parts, r);
    return r;
  };
  BX.cheats = C;
  window.CHEATS = C; window.CHEAT = C.flags;
  return C;
})();
{
  const flag = (k, label) => (args) => { const f = BX.cheats.flags; f[k] = args[0] === 'off' ? false : args[0] === 'on' ? true : !f[k]; return label + (f[k] ? ' on' : ' off'); };
  CheatRegistry.add('god', 'Toggle god mode (no damage)', flag('god', 'God mode'));
  CheatRegistry.add('ammo', 'Toggle infinite ammo', flag('ammo', 'Infinite ammo'));
  CheatRegistry.add('bigboom', 'Toggle giant explosions', flag('bigboom', 'Giant explosions'));
  CheatRegistry.add('money', 'Add money (default 5000)', (args) => { const n = Math.max(0, Math.min(1e7, parseInt(args[0], 10) || 5000)); Shop.data.money += n; Shop.save(); BX.cheats.flags.money = true; return 'Money +' + n + ' (now ' + Shop.data.money + ')'; });
  CheatRegistry.add('give', 'Give a weapon: give <name or key>', (args) => {
    const q = args.join(' ').toLowerCase(); if (!q) return 'Weapons: ' + Object.keys(WEAPONS).join(', ');
    const key = WEAPONS[q] ? q : Object.keys(WEAPONS).find((k) => WEAPONS[k].name.toLowerCase().includes(q));
    if (!key) return 'No weapon matches ' + q;
    Weapons.give(key); return 'Gave ' + WEAPONS[key].name;
  });
  CheatRegistry.add('allweapons', 'Give every weapon of the current era (or: allweapons all)', (args) => {
    const keys = args[0] === 'all' ? Object.keys(WEAPONS) : Weapons.ERAS[args[0]] || Weapons.ERAS[Weapons.currentEra()];
    for (const k of keys) Weapons.give(k);
    return 'Gave ' + keys.length + ' weapons';
  });
  CheatRegistry.add('bots', 'Spawn AI soldiers: bots <n> [team 1|2]', (args) => { const n = clamp(parseInt(args[0], 10) || 4, 1, 32), team = args[1] === '1' ? 1 : 2; Battle.addBots(n, team); return 'Spawned ' + n + ' soldiers for ' + BX.teams[team].name; });
  CheatRegistry.add('battle', 'Start a battle here: battle [conquest|tdm] [per side]', (args) => { const m = args[0] === 'tdm' ? 'tdm' : 'conquest'; const per = parseInt(args[1], 10) || undefined; return Battle.start(m, { perTeam: per }) ? 'Battle started: ' + m : 'Could not start a battle'; });
  CheatRegistry.add('endbattle', 'Leave the current battle', () => { Battle.stop(); return 'Battle ended'; });
  CheatRegistry.add('pvp', 'Player versus player in online creative: pvp on | off', (args) => { const f = BX.cheats.flags; f.nopvp = args[0] === 'off' ? true : args[0] === 'on' ? false : !f.nopvp; return 'Creative player versus player ' + (f.nopvp ? 'off' : 'on'); });
  CheatRegistry.add('difficulty', 'AI difficulty: easy, normal, hard, veteran', (args) => { if (AI_DIFF[args[0]]) Soldiers.difficulty = args[0]; return 'AI difficulty ' + Soldiers.difficulty; });
}
