// ================================================================ weapons: roster, items, the player's gun handling, view models and HUD
/*
  Weapons API (window.Weapons, also window.__ashlar.Weapons)
    WEAPONS[key]                    definition: name, era, kind ('gun' | 'bow' | 'melee' | 'throw' | 'c4'), model, dmg, rpm,
                                    mag, reserve, reload, speed, spread [hip, ads], recoil, proj, power, price, ...
    Weapons.ERAS                    { ancient, ww2, modern, moon } -> weapon keys
    Weapons.eraOf(areaEra)          'Ancient' -> 'ancient', '1943'/'1944'/'Frontier'/'Cold War' -> 'ww2', 'Modern' -> 'modern', 'Future' -> 'moon'
    Weapons.currentEra()            era at the player (Game.session.area or the area under the player)
    Weapons.give(key, toSlot?)      put a weapon in the player's inventory with full ammo; returns true
    Weapons.ammo[key]               { mag, reserve } for the local player
    Weapons.refill(key?)            top up reserve ammo (held weapon when key omitted)
    Weapons.held()                  the held weapon definition or null
    Weapons.shake(amount)           camera shake (explosions call this with distance falloff)
    Weapons.hitMarker(kill, head)   flash the hit marker
  Items: every weapon is ITEMS[key] with type 'weapon', group 'weapons', stack 1, so it sits in the hotbar beside blocks.
  Network: every shot goes through Ballistics.fire, which emits BX 'fire' with a plain shot record (see 62b).
*/
const WEAPONS = {};
function defWeapon(key, o) {
  const d = Object.assign({ key, kind: 'gun', auto: false, pellets: 1, grav: 1, spread: [0.03, 0.004], recoil: 0.015, zoom: 1.3, proj: 'bullet', power: 0, mag: 1, reserve: 0, reload: 2, rpm: 300, speed: 600, dmg: 30, range: 60, price: 500, pen: 1, sound: 'rifle' }, o);
  WEAPONS[key] = d;
  defItem(key, d.name, { type: 'weapon', stack: 1, group: 'weapons', weapon: key, dropScale: 0.72, icon: [0.18, -0.42, 0.42, 1] });
  return d;
}
// ancient
defWeapon('longbow', { name: 'Ashwood Longbow', era: 'ancient', kind: 'bow', model: 'bow', dmg: 75, mag: 1, reserve: 30, reload: 0.55, speed: 58, grav: 1, proj: 'arrow', spread: [0.012, 0.004], zoom: 1.2, price: 400, range: 45, sound: 'bow', pen: 0 });
defWeapon('reedspear', { name: 'Reed Spear', era: 'ancient', kind: 'melee', model: 'spear', dmg: 55, reach: 3.3, rpm: 80, price: 150, range: 3, sound: 'swing' });
defWeapon('kopis', { name: 'Bronze Kopis and Buckler', era: 'ancient', kind: 'melee', model: 'sword', dmg: 45, reach: 2.5, rpm: 110, price: 300, range: 2.4, shield: true, sound: 'swing' });
// ww2
defWeapon('talbot', { name: 'Talbot Self-Loader', era: 'ww2', model: 'semi', dmg: 45, rpm: 300, mag: 8, reserve: 64, reload: 2.2, speed: 760, spread: [0.03, 0.0015], recoil: 0.022, zoom: 1.35, price: 700, range: 90, sound: 'rifle', clip: true });
defWeapon('varne', { name: 'Varne Bolt Rifle', era: 'ww2', model: 'bolt', dmg: 95, rpm: 46, mag: 5, reserve: 30, reload: 3.0, speed: 820, spread: [0.06, 0.0004], recoil: 0.05, zoom: 5, scope: true, price: 1200, range: 160, sound: 'sniper', boltAction: true, pen: 2 });
defWeapon('pell', { name: 'Pell Burst Gun', era: 'ww2', model: 'smg', dmg: 24, rpm: 620, auto: true, mag: 32, reserve: 192, reload: 2.4, speed: 390, spread: [0.035, 0.011], recoil: 0.011, zoom: 1.25, price: 800, range: 40, sound: 'smg' });
defWeapon('hadley', { name: 'Hadley Squad Gun', era: 'ww2', model: 'lmg', dmg: 32, rpm: 520, auto: true, mag: 47, reserve: 188, reload: 4.0, speed: 740, spread: [0.06, 0.016], recoil: 0.016, zoom: 1.3, price: 1400, range: 80, sound: 'lmg', heavy: true });
defWeapon('corran', { name: 'Corran Sidearm', era: 'ww2', model: 'pistol', dmg: 30, rpm: 420, mag: 8, reserve: 48, reload: 1.6, speed: 350, spread: [0.025, 0.009], recoil: 0.032, zoom: 1.15, price: 250, range: 30, sound: 'pistol' });
defWeapon('pinefrag', { name: 'Pinecone Frag Grenade', era: 'ww2', kind: 'throw', model: 'frag', proj: 'grenade', power: 1.15, fuse: 3.4, mag: 1, reserve: 2, price: 150, range: 26, sound: 'throw' });
defWeapon('fogcan', { name: 'Fogcan Smoke Grenade', era: 'ww2', kind: 'throw', model: 'smoke', proj: 'smoke', power: 0, fuse: 1.4, mag: 1, reserve: 1, price: 100, range: 26, sound: 'throw' });
defWeapon('brakehorn', { name: 'Brakehorn Rocket Tube', era: 'ww2', model: 'rocket', proj: 'rocket', dmg: 450, power: 1.6, rpm: 30, mag: 1, reserve: 5, reload: 3.2, speed: 80, grav: 0.22, spread: [0.02, 0.004], recoil: 0.06, zoom: 1.3, price: 1500, range: 70, sound: 'launcher', antiVehicle: true });
// modern
defWeapon('kestrel', { name: 'Kestrel Rifle', era: 'modern', model: 'assault', dmg: 30, rpm: 760, auto: true, mag: 30, reserve: 180, reload: 2.2, speed: 880, spread: [0.03, 0.0035], recoil: 0.012, zoom: 1.6, price: 1600, range: 90, sound: 'rifle' });
defWeapon('breaker', { name: 'Breaker Pump Gun', era: 'modern', model: 'shotgun', dmg: 14, pellets: 9, rpm: 70, mag: 7, reserve: 35, reload: 0.5, perShell: true, speed: 400, spread: [0.075, 0.05], recoil: 0.06, zoom: 1.2, price: 1000, range: 18, sound: 'shotgun', pump: true });
defWeapon('longreach', { name: 'Longreach Heavy Rifle', era: 'modern', model: 'heavy', dmg: 160, rpm: 40, mag: 5, reserve: 25, reload: 3.6, speed: 940, spread: [0.08, 0.0003], recoil: 0.09, zoom: 8, scope: true, price: 2400, range: 220, sound: 'heavy', boltAction: true, pen: 4 });
defWeapon('hailcrack', { name: 'Hailcrack Grenade Launcher', era: 'modern', model: 'glauncher', proj: 'shell40', dmg: 120, power: 1.05, rpm: 95, mag: 6, reserve: 18, reload: 3.8, speed: 62, grav: 1, spread: [0.02, 0.006], recoil: 0.05, zoom: 1.3, price: 1800, range: 55, sound: 'thump' });
defWeapon('skybolt', { name: 'Skybolt Rocket Launcher', era: 'modern', model: 'rocket:modern', proj: 'rocket', dmg: 600, power: 2.0, rpm: 30, mag: 1, reserve: 6, reload: 3.0, speed: 110, grav: 0.08, spread: [0.015, 0.003], recoil: 0.06, zoom: 1.5, price: 2200, range: 90, sound: 'launcher', antiVehicle: true });
defWeapon('buzzsaw', { name: 'Buzzsaw Rotary Gun', era: 'modern', model: 'minigun', dmg: 22, rpm: 1800, auto: true, spin: 0.6, mag: 300, reserve: 600, reload: 5.0, speed: 820, spread: [0.05, 0.04], recoil: 0.005, zoom: 1.08, price: 3000, range: 70, sound: 'minigun', heavy: true });
defWeapon('doorknock', { name: 'Doorknock Charge', era: 'modern', kind: 'c4', model: 'c4', proj: 'c4', power: 2.3, mag: 1, reserve: 2, price: 600, range: 8, sound: 'throw' });
defWeapon('modfrag', { name: 'Shard Frag Grenade', era: 'modern', kind: 'throw', model: 'frag', proj: 'grenade', power: 1.25, fuse: 3.0, mag: 1, reserve: 2, price: 180, range: 28, sound: 'throw' });
// moon
defWeapon('lumen', { name: 'Lumen Rifle', era: 'moon', model: 'energy', proj: 'energy', dmg: 34, rpm: 480, auto: true, mag: 40, reserve: 200, reload: 2.0, speed: 1300, grav: 0, spread: [0.02, 0.003], recoil: 0.008, zoom: 1.6, price: 2500, range: 100, sound: 'energy' });
defWeapon('corona', { name: 'Corona Plasma Launcher', era: 'moon', model: 'plasma', proj: 'plasma', dmg: 160, power: 1.4, rpm: 80, mag: 4, reserve: 16, reload: 3.0, speed: 46, grav: 0.15, spread: [0.015, 0.004], recoil: 0.05, zoom: 1.4, price: 2800, range: 60, sound: 'plasma', antiVehicle: true });
defWeapon('solace', { name: 'Solace Edge', era: 'moon', kind: 'melee', model: 'blade', dmg: 90, reach: 2.8, rpm: 130, price: 2000, range: 2.6, sound: 'hum' });

const CLASSES = {
  assault: { name: 'Assault', desc: 'Rifle and grenades. Takes the point.', hp: 100 },
  medic: { name: 'Medic', desc: 'Fast firing close guns. Heals nearby teammates.', hp: 100 },
  engineer: { name: 'Engineer', desc: 'Rockets for vehicles. Repairs friendly vehicles.', hp: 100 },
  support: { name: 'Support', desc: 'Heavy guns and smoke. Resupplies ammo.', hp: 110 },
  recon: { name: 'Recon', desc: 'Long rifles and scopes. Spots from afar.', hp: 90 },
};
// loadouts: [primary, secondary, extra...] per era and class
const LOADOUTS = {
  ancient: { assault: ['kopis', 'reedspear'], medic: ['reedspear', 'kopis'], engineer: ['reedspear', 'longbow'], support: ['longbow', 'kopis'], recon: ['longbow', 'reedspear'] },
  ww2: { assault: ['talbot', 'corran', 'pinefrag'], medic: ['pell', 'corran', 'fogcan'], engineer: ['pell', 'brakehorn', 'pinefrag'], support: ['hadley', 'corran', 'fogcan'], recon: ['varne', 'corran', 'pinefrag'] },
  modern: { assault: ['kestrel', 'corran', 'modfrag'], medic: ['breaker', 'corran', 'fogcan'], engineer: ['kestrel', 'skybolt', 'doorknock'], support: ['buzzsaw', 'hailcrack', 'fogcan'], recon: ['longreach', 'corran', 'modfrag'] },
  moon: { assault: ['lumen', 'solace', 'modfrag'], medic: ['lumen', 'solace', 'fogcan'], engineer: ['lumen', 'corona', 'doorknock'], support: ['lumen', 'corona', 'fogcan'], recon: ['lumen', 'solace', 'modfrag'] },
};

// ================================================================ gun sound: crack, thump, body and an echo tail, all synthesised
const WAudio = {
  _pos(p) {
    const L = Audio.listener, dx = p.x - L.pos.x, dz = p.z - L.pos.z, d = Math.hypot(dx, dz, p.y - L.pos.y);
    const pan = clamp((dx * Math.cos(L.yaw) - dz * Math.sin(L.yaw)) / (d + 0.001), -1, 1) * 0.8;
    return { d, pan };
  },
  shot(p, kind, local) {
    if (!Audio.ready) return;
    const { d, pan } = local ? { d: 0, pan: 0 } : this._pos(p);
    if (d > 420) return;
    const g = local ? 1 : Math.min(1, 26 / (d + 6));
    const air = clamp(1 - d / 300, 0.1, 1);
    const delay = local ? 0 : d / 343;
    const echo = Game.env.enclosed > 0.4 ? 0.14 : 0.32 + Math.min(0.5, d / 400);
    const B_ = (o) => Audio.burst(Object.assign({ pan, delay }, o, { delay: delay + (o.delay || 0) }));
    const T_ = (o) => Audio.tone(Object.assign({ pan }, o, { delay: delay + (o.delay || 0) }));
    const j = 0.94 + Math.random() * 0.12;
    const K = {
      rifle: [3200, 0.55, 230, 0.75, 95, 0.2], sniper: [3600, 0.7, 180, 1.0, 70, 0.36], heavy: [2600, 0.8, 120, 1.3, 50, 0.5], smg: [2800, 0.42, 300, 0.5, 120, 0.12],
      lmg: [3000, 0.55, 210, 0.8, 90, 0.2], pistol: [3800, 0.45, 340, 0.45, 140, 0.1], shotgun: [2000, 0.6, 140, 1.1, 60, 0.3], minigun: [3400, 0.32, 260, 0.4, 110, 0.08],
    }[kind];
    if (K) {
      B_({ buf: 'white', type: 'highpass', freq: K[0] * j * (0.6 + air * 0.4), gain: K[1] * g * air, attack: 0.001, decay: 0.035 + (1 - air) * 0.03 });
      B_({ buf: 'pink', type: 'bandpass', freq: 900 * j, q: 0.8, gain: K[1] * 0.8 * g, attack: 0.001, decay: 0.07 });
      B_({ buf: 'brown', type: 'lowpass', freq: K[2] * j, gain: K[3] * g, attack: 0.002, decay: 0.22 + K[5] });
      T_({ freq: K[4] * j * 1.6, end: K[4] * j * 0.6, gain: K[3] * 0.5 * g, attack: 0.002, decay: 0.12 + K[5] * 0.5 });
      if (!local || d > 3) for (let i = 0; i < 2; i++) B_({ buf: 'pink', type: 'lowpass', freq: 520 - i * 150, gain: K[3] * 0.18 * g * (1 - i * 0.4), attack: 0.03, decay: 0.5 + i * 0.4, delay: echo + i * 0.37 });
      else B_({ buf: 'pink', type: 'lowpass', freq: 600, gain: K[3] * 0.2, attack: 0.04, decay: 0.7, delay: echo });
      return;
    }
    switch (kind) {
      case 'energy': T_({ type: 'sawtooth', freq: 2100 * j, end: 260, gain: 0.16 * g, attack: 0.002, decay: 0.16, filter: 1800, q: 1.2 }); T_({ freq: 900 * j, end: 1400, gain: 0.1 * g, decay: 0.12 }); B_({ type: 'highpass', freq: 5000, gain: 0.12 * g, decay: 0.05 }); break;
      case 'plasma': T_({ type: 'sawtooth', freq: 160 * j, end: 60, gain: 0.35 * g, attack: 0.01, decay: 0.45, filter: 500, q: 2, vib: 30, vibRate: 24 }); B_({ buf: 'pink', type: 'bandpass', freq: 700, q: 0.7, gain: 0.3 * g, attack: 0.02, decay: 0.4, sweep: 0.3 }); break;
      case 'launcher': B_({ buf: 'pink', type: 'lowpass', freq: 1400, gain: 0.8 * g, attack: 0.004, decay: 0.5, sweep: 0.4 }); B_({ buf: 'brown', type: 'lowpass', freq: 200, gain: 0.8 * g, decay: 0.6 }); B_({ type: 'highpass', freq: 2500, gain: 0.25 * g, attack: 0.05, decay: 0.9 }); break;
      case 'thump': T_({ freq: 140 * j, end: 60, gain: 0.5 * g, decay: 0.18 }); B_({ buf: 'brown', type: 'lowpass', freq: 400, gain: 0.5 * g, decay: 0.15 }); break;
      case 'bow': T_({ type: 'triangle', freq: 210 * j, end: 160, gain: 0.25 * g, decay: 0.25, vib: 12, vibRate: 40 }); B_({ buf: 'pink', type: 'bandpass', freq: 1600, q: 1, gain: 0.15 * g, attack: 0.02, decay: 0.25, sweep: 0.4 }); break;
      case 'swing': B_({ buf: 'pink', type: 'bandpass', freq: 600 * j, q: 1.4, gain: 0.3 * g, attack: 0.06, decay: 0.16, sweep: 3 }); break;
      case 'hum': T_({ type: 'sawtooth', freq: 110 * j, end: 190, gain: 0.18 * g, attack: 0.04, decay: 0.3, filter: 600, q: 3 }); B_({ buf: 'pink', type: 'bandpass', freq: 900, q: 2, gain: 0.25 * g, attack: 0.05, decay: 0.2, sweep: 2.5 }); break;
      case 'throw': B_({ buf: 'pink', type: 'bandpass', freq: 500, q: 1, gain: 0.2 * g, attack: 0.05, decay: 0.15, sweep: 2 }); break;
    }
  },
  click() { if (Audio.ready) { Audio.tone({ freq: 2600, gain: 0.06, decay: 0.03 }); Audio.burst({ type: 'highpass', freq: 3000, gain: 0.05, decay: 0.015 }); } },
  mech(kind) {
    if (!Audio.ready) return;
    const r = () => 0.9 + Math.random() * 0.2;
    if (kind === 'out') { Audio.burst({ type: 'bandpass', freq: 1800 * r(), q: 3, gain: 0.08, decay: 0.04 }); Audio.tone({ freq: 400 * r(), end: 300, gain: 0.04, decay: 0.05 }); }
    else if (kind === 'in') { Audio.burst({ type: 'bandpass', freq: 1300 * r(), q: 3, gain: 0.12, decay: 0.05 }); Audio.tone({ type: 'triangle', freq: 260 * r(), end: 180, gain: 0.07, decay: 0.06 }); }
    else if (kind === 'rack') { Audio.burst({ type: 'bandpass', freq: 2400 * r(), q: 4, gain: 0.1, decay: 0.035 }); Audio.burst({ type: 'bandpass', freq: 1500 * r(), q: 4, gain: 0.1, decay: 0.04, delay: 0.09 }); }
    else if (kind === 'pin') { Audio.tone({ freq: 3200 * r(), gain: 0.05, decay: 0.08 }); Audio.burst({ type: 'highpass', freq: 4000, gain: 0.05, decay: 0.03, delay: 0.05 }); }
    else if (kind === 'draw') Audio.burst({ buf: 'pink', type: 'bandpass', freq: 380 * r(), q: 2, gain: 0.07, attack: 0.25, decay: 0.2 });
    else if (kind === 'spin') Audio.tone({ type: 'sawtooth', freq: 70, end: 260, gain: 0.05, attack: 0.3, decay: 0.3, filter: 900, q: 2 });
    else if (kind === 'beep') Audio.tone({ freq: 1800, gain: 0.06, decay: 0.06 });
  },
  hitTick(kill) { if (!Audio.ready) return; Audio.tone({ freq: kill ? 900 : 1500, gain: kill ? 0.09 : 0.05, decay: kill ? 0.12 : 0.04 }); if (kill) Audio.tone({ freq: 1350, gain: 0.06, decay: 0.12, delay: 0.06 }); },
};

// ================================================================ the player's weapons
const Weapons = {
  name: 'weapons', order: 40,
  ammo: {}, state: null, shakeAmt: 0, kick: 0, kickYaw: 0, aimT: 0, flashT: 0, equipT: 1, curKey: '', vms: new Map(),
  trigLatch: false, trigPrev: false, aimHeld: false, reloadLatch: false, rpress: false, rprev: false,
  ERAS: { ancient: [], ww2: [], modern: [], moon: [] },
  eraOf(e) { return e === 'Ancient' ? 'ancient' : e === 'Modern' ? 'modern' : e === 'Future' ? 'moon' : 'ww2'; },
  currentEra() {
    // AREA lives in the worker side source only, so read the era from the run time area table (48_areas.js)
    try {
      const s = Game.session; let id = s && s.area;
      if (!id && window.Areas && Areas.current) id = Areas.current();
      const a = id && typeof AREA_BLURBS !== 'undefined' ? AREA_BLURBS[id] : null;
      return a ? this.eraOf(a.era) : 'ww2';
    } catch (e) { return 'ww2'; }
  },
  held() { const p = Game.player; const it = p && p.heldDef; return it && it.type === 'weapon' ? WEAPONS[it.weapon] : null; },
  ammoOf(key) { let a = this.ammo[key]; if (!a) { const d = WEAPONS[key]; a = this.ammo[key] = { mag: d.mag, reserve: d.reserve }; } return a; },
  give(key, slot) {
    const p = Game.player; if (!p || !WEAPONS[key]) return false;
    const d = WEAPONS[key];
    const inv = p.inventory;
    const have = inv.slots.findIndex((s) => s && s.k === key);
    this.ammo[key] = { mag: d.mag, reserve: d.reserve };
    if (have >= 0) { inv.version++; return true; }
    if (slot !== undefined) { inv.slots[slot] = { k: key, n: 1 }; inv.version++; return true; }
    return inv.add(key, 1) === 0;
  },
  refill(key) { const d = key ? WEAPONS[key] : this.held(); if (!d) return; const a = this.ammoOf(d.key); a.reserve = d.reserve; if (d.kind === 'throw' || d.kind === 'c4') a.mag = 1; },
  // player versus player in online creative: off only if the room says so (NET.room.pvp === false) or the pvp cheat turned it off
  pvpCreative() { const r = window.NET && NET.room; if (r && r.pvp === false) return false; return !(BX.cheats && BX.cheats.flags && BX.cheats.flags.nopvp); },
  shake(a) { this.shakeAmt = Math.min(1.6, Math.max(this.shakeAmt, a)); },

  init() {
    for (const d of Object.values(WEAPONS)) this.ERAS[d.era].push(d.key);
    window.Weapons = this; if (window.__ashlar) { window.__ashlar.Weapons = this; window.__ashlar.WEAPONS = WEAPONS; }
    window.WEAPONS = WEAPONS;
    this.root = new THREE.Group(); this.root.visible = false;
    Pipeline.scenes.view.add(this.root);
    this.gunMat = makeModelMaterial({ viewmodel: true });
    this.skinMat = makeModelMaterial({ viewmodel: true, matClass: 3 });
    this.light = V4(0, 0, 0, 1);
    this.flashGeo = GK.muzzleFlashGeometry();
    this.st = { cd: 0, reloadT: -1, boltT: -1, draw: 0, cookT: -1, spin: 0, swingT: -1, swingHit: false, shells: 0, recoilT: 1, fireAnim: 0 };
    this.c4s = [];
    this._hud();
    // the sword's buckler and armour soak damage aimed at the player
    const pd = BX.player, base = pd.damage;
    pd.damage = function (n, source, kind, info) {
      const W = Weapons;
      if (W.blocking && source && source.pos && Game.player) { const p = Game.player, dx = source.pos.x - p.pos.x, dz = source.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1; const f = (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / l; if (f > 0.3 && kind !== 'blast') { n *= 0.15; Audio.ready && Audio.material('wood', 0.9); } }
      if (window.Shop && Shop.armor > 0 && kind !== 'fall') n *= 0.75;
      // creative online: other players' shots count when the host allows player versus player (on by default);
      // creative alone stays safe, including from your own grenades
      const P = Game.player;
      if (P && P.mode === 'creative' && source && source.remote && Weapons.pvpCreative()) {
        P.mode = 'survival';
        try { return base.call(this, n, source, kind, info); } finally { P.mode = 'creative'; }
      }
      return base.call(this, n, source, kind, info);
    };
    addEventListener('keydown', (e) => { if (e.code === 'KeyR' && Game.state === 'playing' && !BX.input.claimed) this.reloadLatch = true; });
  },

  // ---------------------------------------------------------------- HUD: crosshair, ammo, hit marker, scope
  _hud() {
    const css = document.createElement('style');
    css.textContent = `
.bxw-cross { position: absolute; left: 50%; top: 50%; width: 0; height: 0; transition: opacity .12s; }
.bxw-cross i { position: absolute; background: rgba(240,244,240,.92); box-shadow: 0 0 2px #000c; border-radius: 1px; }
.bxw-cross i.h { width: 9px; height: 2px; top: -1px; } .bxw-cross i.v { width: 2px; height: 9px; left: -1px; }
.bxw-cross b { position: absolute; left: -1.5px; top: -1.5px; width: 3px; height: 3px; border-radius: 50%; background: rgba(240,244,240,.85); }
.bxw-hit { position: absolute; left: 50%; top: 50%; width: 0; height: 0; opacity: 0; }
.bxw-hit i { position: absolute; width: 10px; height: 2px; background: #fff; box-shadow: 0 0 3px #000; left: -5px; top: -1px; }
.bxw-ammo { position: absolute; right: 22px; bottom: 26px; text-align: right; padding: 10px 16px; border-radius: 12px; background: rgba(14,18,22,.55); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(6px); min-width: 150px; }
.bxw-ammo .n { font-size: 13px; color: #b9c4c4; letter-spacing: .02em; }
.bxw-ammo .c { font-size: 34px; font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; }
.bxw-ammo .c small { font-size: 17px; font-weight: 500; color: #9aa6a6; margin-left: 6px; }
.bxw-ammo .r { height: 3px; border-radius: 2px; background: rgba(255,255,255,.12); margin-top: 6px; overflow: hidden; }
.bxw-ammo .r u { display: block; height: 100%; width: 0; background: #e8d9a8; }
.bxw-scope { position: absolute; inset: 0; display: none; background: radial-gradient(circle at 50% 50%, transparent 0, transparent 33vh, rgba(0,0,0,.6) 33.4vh, #000 35vh); }
.bxw-scope::before, .bxw-scope::after { content: ''; position: absolute; background: rgba(10,10,10,.9); }
.bxw-scope::before { left: 50%; top: 15vh; bottom: 15vh; width: 1.5px; margin-left: -0.75px; }
.bxw-scope::after { top: 50%; left: calc(50% - 33vh); right: calc(50% - 33vh); height: 1.5px; margin-top: -0.75px; }
.bxw-scope u { position: absolute; left: 50%; top: 50%; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: rgba(220,40,20,.9); }
.bxw-pop { position: absolute; left: 50%; top: 56%; transform: translateX(-50%); font-size: 15px; font-weight: 600; color: #f2e6b8; text-shadow: 0 1px 3px #000; transition: opacity .4s, transform .4s; white-space: nowrap; }
.bxw-hurt { position: absolute; inset: 0; pointer-events: none; opacity: 0; background: radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(120,20,10,.38) 100%); transition: opacity .2s; }
`;
    document.head.appendChild(css);
    const root = BX.hud.panel('bxw');
    root.style.cssText = 'position:absolute;inset:0;';
    this.scopeEl = document.createElement('div'); this.scopeEl.className = 'bxw-scope'; this.scopeEl.appendChild(document.createElement('u')); root.appendChild(this.scopeEl);
    this.cross = document.createElement('div'); this.cross.className = 'bxw-cross';
    this.ticks = [];
    for (const c of ['h', 'h', 'v', 'v']) { const i = document.createElement('i'); i.className = c; this.cross.appendChild(i); this.ticks.push(i); }
    this.cross.appendChild(document.createElement('b'));
    root.appendChild(this.cross);
    this.hitEl = document.createElement('div'); this.hitEl.className = 'bxw-hit';
    for (const a of [45, 135, 225, 315]) { const i = document.createElement('i'); i.style.transform = `rotate(${a}deg) translateX(9px)`; this.hitEl.appendChild(i); }
    root.appendChild(this.hitEl);
    this.ammoEl = document.createElement('div'); this.ammoEl.className = 'bxw-ammo';
    this.ammoEl.innerHTML = '<div class="n"></div><div class="c"></div><div class="r"><u></u></div>';
    root.appendChild(this.ammoEl);
    this.hurtEl = document.createElement('div'); this.hurtEl.className = 'bxw-hurt'; root.appendChild(this.hurtEl);
    this.hitT = 0; this.hitKill = false;
  },
  hitMarker(kill, head) {
    this.hitT = kill ? 0.45 : 0.2; this.hitKill = kill;
    for (const i of this.hitEl.children) i.style.background = kill ? '#ffb08a' : head ? '#ffe39a' : '#fff';
    WAudio.hitTick(kill);
  },
  popup(text) {
    const root = BX.hud.panels.bxw; if (!root) return;
    const n = document.createElement('div'); n.className = 'bxw-pop'; n.textContent = text;
    n.style.top = (56 + (this._popN = ((this._popN || 0) + 1) % 4) * 3) + '%';
    root.appendChild(n);
    setTimeout(() => { n.style.opacity = '0'; n.style.transform = 'translate(-50%, -14px)'; setTimeout(() => n.remove(), 450); }, 1100);
  },
  // style writes skip unchanged values so the HUD never forces a style or layout pass for nothing
  _css(el, k, v) { const c = el._bxs || (el._bxs = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } },
  _updateHud(dt, d) {
    const show = !!d && !(window.VEH && VEH.seated) && Game.player && !Game.player.dead;
    const S = this._css;
    S(this.ammoEl, 'display', show ? '' : 'none');
    const scoped = show && d.scope && this.aimT > 0.88 && this.st.boltT < 0;
    S(this.scopeEl, 'display', scoped ? 'block' : 'none');
    const crossOn = show && !scoped && (this.aimT < 0.5 || d.pellets > 1) && d.kind !== 'melee';
    S(this.cross, 'opacity', crossOn ? '1' : '0');
    if (show) {
      const a = this.ammoOf(d.key);
      const key = d.key + a.mag + '/' + a.reserve + (BX.cheatFlag('ammo') ? 'i' : '');
      if (!this._ammoN) { this._ammoN = this.ammoEl.querySelector('.n'); this._ammoC = this.ammoEl.querySelector('.c'); this._ammoU = this.ammoEl.querySelector('u'); }
      if (this._ammoKey !== key) {
        this._ammoKey = key;
        this._ammoN.textContent = d.name;
        const c = this._ammoC;
        if (d.kind === 'melee') c.innerHTML = '<small>ready</small>';
        else if (d.kind === 'throw' || d.kind === 'c4') c.innerHTML = `${a.mag + a.reserve}<small>${d.kind === 'c4' ? 'charges' : 'left'}</small>`;
        else c.innerHTML = `${a.mag}<small>/ ${BX.cheatFlag('ammo') ? '∞' : a.reserve}</small>`;
      }
      const r = this.st.reloadT >= 0 ? clamp(this.st.reloadT / (d.perShell ? d.reload : d.reload), 0, 1) : d.kind === 'bow' ? this.st.draw : 0;
      S(this._ammoU, 'width', (r * 100).toFixed(0) + '%');
      // crosshair gap follows the real spread (whole pixels, so it only restyles when it visibly moves)
      const p = Game.player;
      const gap = Math.round(6 + this._spread(d, p) * (innerHeight / (Pipeline.camera.fov * Math.PI / 180)) * 1.0);
      const t = this.ticks;
      S(t[0], 'left', (-gap - 9) + 'px'); S(t[1], 'left', gap + 'px'); S(t[2], 'top', (-gap - 9) + 'px'); S(t[3], 'top', gap + 'px');
    }
    this.hitT -= dt; S(this.hitEl, 'opacity', this.hitT > 0 ? Math.min(1, this.hitT * 8).toFixed(2) : '0');
    const p = Game.player;
    if (p) { const hurt = p.hurtT > 0 ? p.hurtT / 0.55 : 0; S(this.hurtEl, 'opacity', (hurt * 0.9 + (p.health < 7 && !p.dead ? 0.35 + Math.sin(performance.now() / 300) * 0.1 : 0)).toFixed(2)); }
  },
  _spread(d, p) {
    const moving = Math.hypot(p.vel.x, p.vel.z) > 1 ? 1 : 0;
    const base = lerp(d.spread[0], d.spread[1], this.aimT);
    return base * (1 + moving * 0.9 + (p.onGround ? 0 : 1.5)) * (p.crouching ? 0.7 : 1) + this.bloom;
  },
  bloom: 0,

  // ---------------------------------------------------------------- input sampling every frame, simulation at the fixed tick
  update(dt) {
    const p = Game.player, d = this.held();
    if (p && d && Game.state === 'playing' && !BX.input.claimed) {
      if (p.mouse.left && !this._mlPrev) this.trigLatch = true;
      if (p.mouse.right && !this._mrPrev) this.rpress = true;
    }
    this._mlPrev = p ? p.mouse.left : false; this._mrPrev = p ? p.mouse.right : false;
    const aimWanted = !!(p && d && p.mouse.right && Game.state === 'playing' && this.st.reloadT < 0 && this.equipT >= 1 && !(d.kind === 'melee') && !(d.kind === 'c4') && !(d.kind === 'throw') && !p.sprinting && !(d.boltAction && this.st.boltT >= 0));
    this.aimT = clamp(this.aimT + (aimWanted ? dt : -dt) * (d && d.scope ? 4.2 : 6), 0, 1);
    this.blocking = !!(p && d && d.shield && p.mouse.right && this.st.swingT < 0);
    this.flashT -= dt; this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.2);
    this._updateHud(dt, d);
    // C4 blink
    for (const c of this.c4s) c.blink = (c.blink || 0) + dt;
  },
  fixed(dt) {
    const p = Game.player, d = this.held(), st = this.st;
    this.bloom = Math.max(0, this.bloom - dt * 0.25);
    this.kick *= Math.exp(-dt * 10); this.kickYaw *= Math.exp(-dt * 10);
    st.cd -= dt; st.fireAnim = Math.max(0, st.fireAnim - dt * 9);
    const key = d ? d.key : '';
    if (key !== this.curKey) { this.curKey = key; this.equipT = 0; st.reloadT = -1; st.boltT = -1; st.draw = 0; st.cookT = -1; st.spin = 0; st.swingT = -1; this.aimT = 0; if (d) { WAudio.mech('out'); this.ammoOf(key); } }
    this.equipT = Math.min(1, this.equipT + dt / 0.38);
    if (!d || !p || p.dead || (window.VEH && VEH.seated) || Game.state !== 'playing') { this.trigLatch = false; this.reloadLatch = false; this.rpress = false; st.draw = 0; if (st.cookT >= 0 && p && p.dead) st.cookT = -1; return; }
    const a = this.ammoOf(key), inf = BX.cheatFlag('ammo');
    if (p.mode === 'creative' && a.reserve < d.reserve) a.reserve = d.reserve; // creative: endless reserve, magazines still empty and reload
    const trig = p.mouse.left || this.trigLatch, press = this.trigLatch || (p.mouse.left && !this.trigPrev);
    const ready = this.equipT >= 1;
    // reloading
    if (st.reloadT >= 0) {
      st.reloadT += dt;
      if (d.perShell) {
        if (st.reloadT >= d.reload) { st.reloadT = 0; if (a.reserve > 0 || inf) { a.mag++; if (!inf) a.reserve--; WAudio.mech('in'); } if (a.mag >= d.mag || (a.reserve <= 0 && !inf)) { st.reloadT = -1; st.boltT = 0; WAudio.mech('rack'); } }
        if (press && a.mag > 0) st.reloadT = -1;
      } else {
        if (st.reloadT > d.reload * 0.3 && !st._out) { st._out = true; WAudio.mech('out'); }
        if (st.reloadT >= d.reload) { const take = inf ? d.mag - a.mag : Math.min(d.mag - a.mag, a.reserve); a.mag += take; if (!inf) a.reserve -= take; st.reloadT = -1; st._out = false; WAudio.mech('in'); if (d.kind === 'gun') setTimeout(() => WAudio.mech('rack'), 120); }
      }
    }
    if (st.boltT >= 0) { st.boltT += dt; if (st.boltT > 0.18 && !st._rack) { st._rack = true; WAudio.mech('rack'); } if (st.boltT >= (d.pump ? 0.5 : 0.95)) { st.boltT = -1; st._rack = false; } }
    const wantReload = this.reloadLatch && d.kind !== 'melee' && d.kind !== 'throw' && d.kind !== 'c4';
    if (wantReload && st.reloadT < 0 && a.mag < d.mag && (a.reserve > 0 || inf) && d.kind !== 'bow') { st.reloadT = 0; this.aimT = Math.min(this.aimT, 0.3); }
    const eye = p.eyePos(), look = p.lookDir();
    if (d.kind === 'gun') {
      if (d.spin) st.spin = clamp(st.spin + (trig || p.mouse.right ? dt : -dt * 0.6) / d.spin, 0, 1);
      if (d.spin && (trig || p.mouse.right) && st.spin < 0.05 && !this._spinSnd) { this._spinSnd = true; WAudio.mech('spin'); }
      if (!trig) this._spinSnd = false;
      const can = ready && st.cd <= 0 && st.reloadT < 0 && st.boltT < 0 && (!d.spin || st.spin >= 1);
      if (trig && can && (d.auto || press)) {
        if (a.mag > 0) {
          if (!inf) a.mag--;
          st.cd = Math.max(st.cd, -dt) + 60 / d.rpm;
          this._fireGun(d, p, eye, look);
          if (d.boltAction || d.pump) st.boltT = 0;
          if (a.mag === 0 && (a.reserve > 0 || inf) && !d.perShell) st.reloadT = 0;
        } else if (press) { WAudio.click(); if (a.reserve > 0 || inf) st.reloadT = 0; }
      }
      if (st.cd < 0 && !trig) st.cd = 0;
      if (d.perShell && a.mag === 0 && st.reloadT < 0 && (a.reserve > 0 || inf) && st.boltT < 0) st.reloadT = 0;
    } else if (d.kind === 'bow') {
      if (st.reloadT >= 0) { /* nocking */ }
      else if (a.mag <= 0) { if (a.reserve > 0 || inf) { st.reloadT = 0; } }
      else if (ready && p.mouse.left) { if (st.draw === 0) WAudio.mech('draw'); st.draw = Math.min(1, st.draw + dt / 0.75); }
      else if (st.draw > 0) {
        if (st.draw > 0.18) {
          const k = st.draw;
          if (!inf) a.mag--;
          const dir = this._jitter(look, lerp(0.03, d.spread[1], k) * (this.aimT > 0.5 ? 0.5 : 1));
          Ballistics.fire({ pos: eye, dir, speed: d.speed * (0.4 + 0.6 * k), dmg: d.dmg * (0.35 + 0.65 * k), kind: 'arrow', src: BX.player, team: 1, weapon: d.key, grav: 1, muzzle: this._muzzleWorld() });
          WAudio.shot(eye, 'bow', true);
          this.kick += 0.012; st.reloadT = 0;
        }
        st.draw = 0;
      }
    } else if (d.kind === 'melee') {
      if (st.swingT >= 0) {
        st.swingT += dt;
        if (!st.swingHit && st.swingT > 0.14) { st.swingHit = true; this._melee(d, p, eye, look); }
        if (st.swingT > 60 / d.rpm) st.swingT = -1;
      } else if (press && ready && !this.blocking) { st.swingT = 0; st.swingHit = false; WAudio.shot(eye, d.sound, true); }
    } else if (d.kind === 'throw') {
      if (st.cookT >= 0) {
        st.cookT += dt;
        if (st.cookT >= d.fuse && d.proj === 'grenade') { this._throw(d, p, eye, look, 0.5, true); st.cookT = -1; }
        else if (!p.mouse.left && !p.mouse.right) { this._throw(d, p, eye, look, this._under ? 9 : 19, false); st.cookT = -1; }
      } else if (ready && (press || this.rpress) && st.cd <= 0 && (a.mag > 0 || a.reserve > 0 || inf)) { st.cookT = 0; this._under = !press; WAudio.mech('pin'); }
    } else if (d.kind === 'c4') {
      if (press && ready && st.cd <= 0 && (a.mag + a.reserve > 0 || inf) && this.c4s.length < 4) {
        st.cd = 0.6;
        const id = Ballistics.fire({ pos: eye.clone().addScaledVector(look, 0.4), dir: look, speed: 7, dmg: 0, kind: 'c4', src: BX.player, team: 1, weapon: d.key, power: d.power, grav: 1 });
        if (id) this.c4s.push(id);
        if (!inf) { if (a.reserve > 0) a.reserve--; else a.mag = 0; }
        WAudio.shot(eye, 'throw', true);
      }
      if (this.rpress && this.c4s.length) { WAudio.mech('beep'); for (const pr of this.c4s) Ballistics.detonate(pr); this.c4s.length = 0; }
    }
    this.trigPrev = p.mouse.left; this.trigLatch = false; this.reloadLatch = false; this.rpress = false;
    if (inf && d.kind !== 'melee') { if (d.kind === 'throw' || d.kind === 'c4') a.mag = Math.max(a.mag, 1); }
  },
  _jitter(dir, s) {
    if (s <= 0) return dir.clone();
    const u = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * s;
    const side = V3(dir.z, 0, -dir.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
    const up = V3().crossVectors(side, dir);
    return dir.clone().addScaledVector(side, Math.cos(u) * r).addScaledVector(up, Math.sin(u) * r).normalize();
  },
  _muzzleWorld() {
    const vm = this.vms.get(this.curKey);
    if (!vm || !this.root.visible) return null;
    vm.group.updateMatrixWorld(true);
    return V3().fromArray(vm.info.muzzle).applyMatrix4(vm.group.matrixWorld);
  },
  _fireGun(d, p, eye, look) {
    const s = this._spread(d, p);
    const muzzle = this._muzzleWorld();
    for (let i = 0; i < d.pellets; i++) {
      const dir = this._jitter(look, s);
      Ballistics.fire({ pos: eye, dir, speed: d.speed, dmg: d.dmg, kind: d.proj, src: BX.player, team: 1, weapon: d.key, grav: d.grav, power: d.power, pen: d.pen, muzzle, tracer: d.proj === 'bullet' ? (d.pellets > 1 ? i < 2 : true) : true });
    }
    this.bloom = Math.min(0.06, this.bloom + d.recoil * 0.35);
    const k = d.recoil * (1 - this.aimT * 0.45) * (p.crouching ? 0.7 : 1);
    p.pitch = clamp(p.pitch + k, -1.55, 1.55); p.yaw += (Math.random() - 0.5) * k * 0.6;
    this.kick += k * 0.8; this.kickYaw += (Math.random() - 0.5) * k * 0.5;
    this.flashT = 0.055; this.flashRoll = Math.random() * 6.28; this.flashScale = 0.8 + Math.random() * 0.5;
    this.st.fireAnim = 1;
    WAudio.shot(eye, d.sound, true);
    if (d.proj === 'bullet' && !d.shells && muzzle) this._eject(d, p);
    if (d.proj === 'rocket') this.shake(0.25);
  },
  _eject(d, p) {
    const vm = this.vms.get(this.curKey); if (!vm) return;
    const at = V3().fromArray(vm.info.eject).applyMatrix4(vm.group.matrixWorld);
    const right = V3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const l = Game.world.getLight(Math.floor(at.x), at.y, Math.floor(at.z));
    Entities.debris.push({ p: at, v: right.multiplyScalar(2.2 + Math.random()).add(V3(0, 1.8 + Math.random(), 0)).add(p.vel.clone().multiplyScalar(0.8)), r: V3(Math.random() * 6, 0, Math.random() * 6), w: V3((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30), s: 0.022, life: 1.6, age: 0, layer: LAYER.iron, tint: [1.0, 0.78, 0.42], light: l.slice(), leafy: false });
  },
  _melee(d, p, eye, look) {
    const hit = Ballistics.raycastTargets(eye, look, d.reach, BX.player);
    if (hit && hit.target && hit.target.team !== 1) {
      const at = eye.clone().addScaledVector(look, hit.t);
      const killed = Ballistics.applyDamage(hit.target, d.dmg, BX.player, 'melee', { weapon: d.name, from: eye, point: at, dir: look });
      Ballistics.fleshPuff(at, look, hit.target);
      this.hitMarker(killed, false);
      this.shake(0.08);
    } else {
      const w = Game.world, h = w.raycast(eye, look, d.reach);
      if (h) { Audio.material(BLOCKS[h.id].sound, 0.7); Entities.burst(w, V3(h.px, h.py, h.pz), h.id, 4, 0.2, V3(h.nx, h.ny, h.nz)); if (T_KIND[h.id] === KIND.leaves || T_KIND[h.id] === KIND.cross) BX.edit.set(h.x, h.y, h.z, 0, 'melee'); }
    }
  },
  _throw(d, p, eye, look, speed, inHand) {
    const a = this.ammoOf(d.key), inf = BX.cheatFlag('ammo');
    if (!inf) { if (a.reserve > 0) a.reserve--; else a.mag = 0; }
    const dir = look.clone(); dir.y += 0.12; dir.normalize();
    const fuseLeft = Math.max(0.05, d.fuse - this.st.cookT);
    Ballistics.fire({ pos: eye.clone().addScaledVector(look, 0.3), dir, speed: inHand ? 0 : speed, dmg: 0, kind: d.proj, src: BX.player, team: 1, weapon: d.key, power: d.power, fuse: fuseLeft, grav: 1, inherit: p.vel });
    WAudio.shot(eye, 'throw', true);
    this.st.cd = 0.5; this.equipT = 0.35;
    if (a.mag + a.reserve <= 0 && !inf) { const inv = p.inventory, i = inv.slots.findIndex((s) => s && s.k === d.key); if (i >= 0) { inv.slots[i] = null; inv.version++; } }
  },

  // ---------------------------------------------------------------- first person view models
  _vm(key) {
    let vm = this.vms.get(key);
    if (vm) return vm;
    const d = WEAPONS[key], info = GK.build(d.model);
    const style = d.era === 'ancient' ? 'ancient' : d.era === 'modern' ? 'modern' : d.era === 'moon' ? 'moon' : 'ww2';
    const group = new THREE.Group();
    const mk = (mb, mat) => { if (!mb || !mb.n) return null; const m = new THREE.Mesh(mb.geometry(), mat); m.frustumCulled = false; m.userData.light = this.light; perObjectLight(m); group.add(m); return m; };
    const skinny = GK.handStyle(style, 1).skin;
    const armMat = skinny ? this.skinMat : this.gunMat;
    vm = { key, d, info, group, body: mk(info.body, this.gunMat), mag: mk(info.mag, this.gunMat), bolt: mk(info.bolt, this.gunMat), extra: mk(info.extra, this.gunMat) };
    if (d.kind === 'gun') {
      const ads = this._adsLine(vm);
      if (ads.post) { const pm = new ModelBuilder(), q = ads.post; pm.box([q.x, (q.y0 + q.y1) / 2, q.z], [0.0019, (q.y1 - q.y0) / 2, 0.0025], GK.M.blued); vm.post = mk(pm, this.gunMat); }
    }
    // right hand on the grip
    const rh = info.rh, rmb = new ModelBuilder(), lmb = new ModelBuilder();
    if (info.bow) {
      const L = GK.hand(style, [0, 0, 0], [0, 1, 0], [-1, 0, 0.3], [-0.45, -0.35, 0.8], 0.019, 1, true); mbAppend(lmb, L.mb, L.m);
      const R = GK.hand(style, [0, 0.0, 0.03], [0, 1, 0], [1, 0, 0], [0.4, -0.3, 0.85], 0.012, 1); mbAppend(rmb, R.mb, R.m);
    } else {
      const axis = rh.axisY ? [0, 1, 0] : rh.axisZ ? [0, 0, -1] : [0, Math.cos(rh.tilt), -Math.sin(rh.tilt)];
      const R = GK.hand(style, rh.p, axis, rh.axisZ ? [0, -0.4, 0] : [1, 0, 0], rh.axisZ ? [0.35, -0.55, 0.75] : [0.25, -0.6, 0.75], rh.axisZ ? 0.016 : 0.017, 1);
      mbAppend(rmb, R.mb, R.m);
      if (info.lh) {
        const lh = info.lh;
        const L = lh.top ? GK.hand(style, lh.p, [1, 0, 0], [0, 1, 0], [-0.45, -0.25, 0.85], 0.012, 1, true)
          : GK.hand(style, lh.p, [0, 0, -1], [0, -1, 0.15], [-0.35, -0.55, 0.75], lh.pump ? 0.022 : 0.02, 1, true);
        mbAppend(lmb, L.mb, L.m);
      }
    }
    vm.rarm = mk(rmb, armMat); vm.larm = mk(lmb, armMat);
    const f = new THREE.Mesh(this.flashGeo, this.gunMat); f.frustumCulled = false; f.visible = false; f.userData.light = this.light; perObjectLight(f);
    f.position.fromArray(info.muzzle); group.add(f); vm.flash = f;
    group.visible = false;
    this.root.add(group);
    this.vms.set(key, vm);
    return vm;
  },
  // the line of sight for a view model. Iron sights: the line runs a few millimetres over the rear sight, so the
  // rear sight sits low in the picture and the front post rises to the screen centre (a post is added where the
  // model's own front sight is too low). Apertures and reflex sights (parts above the line at the rear sight): the
  // line goes through them as authored. Then it is raised over anything else that would sit in the middle of the view.
  _adsLine(vm) {
    if (vm.ads) return vm.ads;
    const info = vm.info, eyeZ = info.adsDist + 0.16 + info.sightZ, sx = info.sightX || 0;
    const parts = [info.body, info.mag, info.bolt, info.extra].filter((p) => p && p.n && p !== (info.shield ? info.extra : null));
    const each = (f) => { for (const part of parts) { const P = part.pos; for (let i = 0; i < part.n; i++) f(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } };
    let y = info.sightY, aperture = false;
    each((px, py, pz) => { if (Math.abs(px - sx) < 0.004 && pz < info.sightZ + 0.03 && pz > info.sightZ - 0.07 && py > info.sightY + 0.003 && py < info.sightY + 0.06) aperture = true; });
    const iron = !aperture && !info.scope && !info.bow;
    if (iron) y += 0.004;
    const line0 = y;
    each((px, py, pz) => {
      if (pz > info.sightZ - 0.02) return;
      const d = eyeZ - pz;
      if (d < 0.1 || Math.abs(px - sx) / d > 0.02) return;
      if (py > y - 0.0015) y = py + 0.0015;
    });
    // the front sight: the highest point on the sight line in the front third of the gun
    let fy = -1, fz = 0; const front = info.muzzle[2] * 0.62;
    each((px, py, pz) => { if (pz < front && Math.abs(px - sx) < 0.006 && py > fy) { fy = py; fz = pz; } });
    let post = null;
    if (iron && fy > y - 0.07 && fy < y - 0.001) post = { x: sx, z: fz, y0: fy - 0.004, y1: y - 0.0005 };
    vm.ads = { y, z: eyeZ, raised: +(y - line0).toFixed(4), iron, post };
    return vm.ads;
  },
  // BX hook: called by ASHLAR's Viewmodel.update every frame; true hides ASHLAR's own hand
  viewmodel(player, dt) {
    const d = this.held();
    if (!d || player.dead) { this.root.visible = false; Pipeline.vmCamera.fov = 56; return false; }
    const vm = this._vm(d.key), info = vm.info, st = this.st, cam = Pipeline.camera;
    for (const v of this.vms.values()) v.group.visible = v === vm;
    const scoped = d.scope && this.aimT > 0.88 && st.boltT < 0;
    this.root.visible = !scoped;
    this.root.position.copy(cam.position); this.root.quaternion.copy(cam.quaternion);
    const t = Game.clock, a = this.aimT, ae = a * a * (3 - 2 * a);
    const bob = Settings.bob ? player.bobAmt * (1 - ae * 0.85) : 0, ph = player.bobPhase * Math.PI;
    this._sx = lerp(this._sx || 0, clamp(-player.lookDX * 0.0007, -0.05, 0.05), 1 - Math.exp(-dt * 10));
    this._sy = lerp(this._sy || 0, clamp(player.lookDY * 0.0007, -0.04, 0.04), 1 - Math.exp(-dt * 10));
    player.lookDX = 0; player.lookDY = 0;
    // hip and aim poses
    const melee = d.kind === 'melee', thrown = d.kind === 'throw' || d.kind === 'c4';
    let hx = 0.15, hy = -0.165, hz = -0.36, rx = 0, ry = 0.035, rz = 0;
    if (info.pistol) { hx = 0.14; hy = -0.15; hz = -0.42; }
    if (d.heavy) { hx = 0.16; hy = -0.18; hz = -0.34; }
    if (d.model === 'minigun') { hx = 0.16; hy = -0.2; hz = -0.28; ry = 0.06; }
    if (d.model.startsWith('rocket') || d.model === 'plasma') { hx = 0.15; hy = -0.15; hz = -0.3; }
    if (melee) { hx = 0.2; hy = -0.24; hz = -0.4; rx = info.rh.axisZ ? 0.05 : 0.55; ry = info.rh.axisZ ? 0.12 : -0.15; rz = info.rh.axisZ ? 0 : -0.25; }
    if (thrown) { hx = 0.16; hy = -0.17; hz = -0.32; rx = 0.2; }
    if (info.bow) { hx = -0.07; hy = -0.06; hz = -0.62; rz = 0.3; ry = 0.1; }
    // aim down sights: the sight line goes through the screen centre and the pose has no tilt, so the sights sit
    // exactly where the shot goes; nothing of the model may rise above that line in front of the rear sight
    rx *= 1 - ae; ry *= 1 - ae; rz *= info.bow ? 1 - ae * 0.6 : 1 - ae;
    const ads = this._adsLine(vm);
    let ax = -(info.sightX || 0), ay = -ads.y, az = -ads.z;
    // weapons fired from the hip even when aiming (rotary gun, mortar): pull in a little and zoom, never cover the centre
    if (d.mortar || d.model === 'minigun') { ax = hx * 0.8; ay = hy - 0.03; az = hz + 0.02; }
    let x = lerp(hx, ax, ae), y = lerp(hy, ay, ae), z = lerp(hz, az, ae);
    if (info.bow) { x = lerp(hx, -0.085, ae); y = lerp(hy, -0.03, ae); z = lerp(hz, -0.58, ae); }
    x += this._sx * (1 - ae * 0.7) + Math.cos(ph) * 0.012 * bob + Math.sin(t * 1.1) * 0.002 * (1 - ae);
    y += this._sy * (1 - ae * 0.7) - Math.abs(Math.sin(ph)) * 0.012 * bob + Math.sin(t * 1.7) * 0.003 * (1 - ae) - player.landOff * -0.08;
    // sprint carry
    const spr = player.sprinting && Math.hypot(player.vel.x, player.vel.z) > 3 ? 1 : 0;
    this._spr = lerp(this._spr || 0, spr, 1 - Math.exp(-dt * 8));
    x += this._spr * 0.03; y -= this._spr * 0.04; rx -= this._spr * 0.35; ry += this._spr * 0.6;
    // recoil
    const fa = st.fireAnim;
    z += fa * (d.heavy ? 0.03 : 0.045) * (1 - ae * 0.4) + this.kick * 0.6; rx += fa * 0.07 + this.kick * 1.4; y += fa * 0.006;
    // equip raise
    const e = this.equipT, eq = 1 - e * e * (3 - 2 * e);
    y -= eq * 0.3; rx -= eq * 0.6;
    // reload choreography
    const R = st.reloadT >= 0 ? clamp(st.reloadT / d.reload, 0, 1) : -1;
    let magOff = 0, magDown = 0, lhx = 0, lhy = 0, lhz = 0;
    if (R >= 0 && !d.perShell && d.kind !== 'bow') {
      const tilt = Math.sin(Math.min(1, R * 1.25) * Math.PI);
      rz += tilt * 0.45; rx += tilt * 0.12; y -= tilt * 0.03; x -= tilt * 0.02;
      if (R < 0.45) { magDown = sstep(0.1, 0.4, R) * 0.35; } else if (R < 0.8) { magDown = (1 - sstep(0.45, 0.78, R)) * 0.35; } else magDown = 0;
      lhy = -Math.sin(sstep(0.15, 0.85, R) * Math.PI) * 0.12; lhz = Math.sin(sstep(0.15, 0.85, R) * Math.PI) * 0.18; lhx = Math.sin(sstep(0.15, 0.85, R) * Math.PI) * 0.03;
    } else if (R >= 0 && d.perShell) { const c = (st.reloadT % d.reload) / d.reload; rz += 0.3; y -= 0.02; lhy = -Math.sin(c * Math.PI) * 0.06; lhz = Math.sin(c * Math.PI) * 0.12; }
    // melee swing
    if (melee && st.swingT >= 0) {
      const s = clamp(st.swingT / Math.min(0.42, 60 / d.rpm), 0, 1), k = Math.sin(Math.sqrt(s) * Math.PI);
      if (info.rh.axisZ) { z -= k * 0.35; y += k * 0.04; }
      else { x -= k * 0.22; rz += k * 1.2; rx -= k * 0.6; ry += k * 0.5; z -= k * 0.08; }
    }
    if (d.shield && this.blocking) { x -= 0.08; ry += 0.3; }
    // throw windup
    if (thrown && st.cookT >= 0) { z += 0.12; y += 0.06; rx -= 0.6; }
    this.root.updateMatrixWorld();
    const g = vm.group;
    const shk = this.shakeAmt * 0.012;
    g.position.set(x + (Math.random() - 0.5) * shk, y + (Math.random() - 0.5) * shk, z);
    g.rotation.set(rx, ry + this.kickYaw * 0.6, rz, 'YXZ');
    g.scale.setScalar(1);
    // parts
    if (vm.mag) { vm.mag.position.set(0, -magDown, magDown * 0.25); vm.mag.visible = !(info.bow && (st.reloadT >= 0 || this.ammoOf(d.key).mag <= 0)) && !(d.perShell && R < 0); if (d.perShell) vm.mag.position.set(-0.06 + lhx, -0.08 + lhy * 0.5, -0.2 + lhz * 0.3); }
    if (vm.bolt) {
      const b = st.boltT >= 0 ? Math.sin(clamp(st.boltT / (d.pump ? 0.5 : 0.95), 0, 1) * Math.PI) : 0;
      if (d.pump) vm.bolt.position.set(0, 0, b * 0.09);
      else if (d.boltAction) { vm.bolt.position.set(0, 0, b * 0.08); vm.bolt.rotation.set(0, 0, b * 0.9); }
      else if (info.pistol) vm.bolt.position.set(0, 0, fa * 0.03);
      else vm.bolt.position.set(0, 0, fa * 0.04);
    }
    if (vm.larm) { vm.larm.position.set(lhx, lhy, lhz + (d.pump && st.boltT >= 0 ? Math.sin(clamp(st.boltT / 0.5, 0, 1) * Math.PI) * 0.09 : 0)); vm.larm.visible = true; }
    if (info.bow) {
      const dr = st.draw;
      vm.rarm.position.set(0.012, -0.02, 0.05 + dr * 0.43);
      // the string pulls back to a V with the hand: each half turns about its bow tip
      const D = dr * 0.48;
      for (const [mesh, ty] of [[vm.extra, 0.72], [vm.bolt, -0.72]]) {
        if (!mesh) continue;
        const th = ty > 0 ? -Math.atan2(D, 0.72) : Math.atan2(D, 0.72), k = Math.hypot(0.72, D) / 0.72;
        const c = Math.cos(th), sn = Math.sin(th), tz = 0.02;
        mesh.rotation.set(th, 0, 0); mesh.scale.set(1, k, 1);
        mesh.position.set(0, ty - (ty * k * c - tz * sn), tz - (ty * k * sn + tz * c));
      }
      if (vm.mag) vm.mag.position.set(0.012, 0.0, dr * 0.48 + 0.02);
    } else if (vm.extra && info.spinAt) { this._spinA = (this._spinA || 0) + dt * st.spin * 40; vm.extra.position.fromArray(info.spinAt); vm.extra.rotation.set(0, 0, this._spinA); }
    else if (vm.extra && info.shield) { vm.extra.position.set(this.blocking ? -0.14 : -0.5, this.blocking ? -0.1 : -0.3, -0.15); vm.extra.rotation.set(0, this.blocking ? 0.2 : 0.95, 0); } // the buckler rests low at the left edge and only covers the view while blocking
    // muzzle flash
    const flashing = this.flashT > 0 && d.kind === 'gun' && d.proj !== 'rocket';
    vm.flash.visible = flashing;
    if (flashing) { vm.flash.rotation.set(0, 0, this.flashRoll); vm.flash.scale.setScalar(this.flashScale * (d.heavy ? 1.3 : d.pellets > 1 ? 1.5 : info.pistol ? 0.75 : 1)); }
    // lighting at the eye
    const w = Game.world, l = w.getLight(Math.floor(cam.position.x), cam.position.y, Math.floor(cam.position.z)), k = 1 - Math.exp(-dt * 9);
    this.light.x = lerp(this.light.x, l[0], k); this.light.y = lerp(this.light.y, l[1], k); this.light.z = lerp(this.light.z, l[2], k); this.light.w = lerp(this.light.w, l[3], k);
    if (flashing) { this.light.x = Math.min(1, this.light.x + 0.5); this.light.y = Math.min(1, this.light.y + 0.32); this.light.z = Math.min(1, this.light.z + 0.12); }
    this.gunMat.uniforms.uWetness.value = U.uRain.value * 0.5 * l[3]; this.skinMat.uniforms.uWetness.value = this.gunMat.uniforms.uWetness.value;
    Pipeline.vmCamera.fov = lerp(56, d.scope ? 50 : 48, ae);
    return true;
  },
  // ---------------------------------------------------------------- camera: aim zoom, recoil kick, shake
  camera(cam, dt) {
    const d = this.held(), p = Game.player;
    if (d && p && !(window.VEH && VEH.seated)) {
      const a = this.aimT, ae = a * a * (3 - 2 * a);
      const z = d.scope ? (a > 0.88 && this.st.boltT < 0 ? d.zoom : lerp(1, 1.3, ae)) : lerp(1, d.zoom, ae);
      cam.fov = cam.fov / z;
      cam.rotation.x += this.kick * 0.5; cam.rotation.y += this.kickYaw * 0.3;
    }
    if (this.shakeAmt > 0.001) {
      const s = this.shakeAmt * this.shakeAmt * 0.03, t = Game.clock;
      cam.rotation.x += Math.sin(t * 61) * s; cam.rotation.y += Math.sin(t * 47 + 1) * s; cam.rotation.z += Math.sin(t * 53 + 2) * s * 0.6;
      cam.position.y += Math.sin(t * 71) * s * 0.4;
    }
  },
  lights(list) {
    if (this.flashT > 0 && this.root.visible) {
      const m = this._muzzleWorld();
      if (m) list.push({ x: m.x, y: m.y, z: m.z, color: [1, 0.68, 0.34], power: 7, radius: 9, type: 1, held: true, boost: 50 });
    }
  },
  // BX hook: item mesh for icons and drops
  itemModel(mb, key) {
    const it = ITEMS[key]; if (!it || it.type !== 'weapon') return false;
    const d = WEAPONS[it.weapon], g = GK.build(d.model);
    const tmp = new ModelBuilder();
    const I = new THREE.Matrix4();
    for (const part of [g.body, g.mag, g.bolt, g.extra]) if (part && part.n) mbAppend(tmp, part, I);
    const b = mbBounds(tmp);
    const cx = (b.mn[0] + b.mx[0]) / 2, cy = (b.mn[1] + b.mx[1]) / 2, cz = (b.mn[2] + b.mx[2]) / 2;
    const len = Math.max(b.mx[0] - b.mn[0], b.mx[1] - b.mn[1], b.mx[2] - b.mn[2]);
    const s = 0.94 / len;
    // lay the barrel along +X (pointing right) for icons
    const vertical = g.rh && g.rh.axisY;
    const m = vertical ? gkMatrix(0, 0, 0, 0, 0, -0.8, s) : gkMatrix(0, 0, 0, 0, -Math.PI / 2, 0, s);
    m.multiply(new THREE.Matrix4().makeTranslation(-cx, -cy, -cz));
    mbAppend(mb, tmp, m);
    return true;
  },
};
BX.register(Weapons);
