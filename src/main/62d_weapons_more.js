// ================================================================ more weapons: a Blockfront sized roster with special handling
/*
  WMore API (window.WMore)
    New weapons are ordinary WEAPONS entries (defWeapon), so the hotbar, ammo HUD, shop, give cheat and icons all
    work. A definition with fire(d, player, eye, look) replaces the plain projectile of a 'gun' (magazines, reload
    and rate of fire still come from Weapons). Specials:
      mortar        thudder: a high arc that lands where the crosshair points (range readout on the HUD)
      flamethrower  scorch: a short cone of flame, singes targets (never civilians), lights flammable blocks
                    through Fire.ignite and leaves short lived burning patches; no gore
      guided        pathfinder: aim at a vehicle to lock (about a second), the missile then steers into it
      grapple       tether: hook any block within 70 m, reel in fast and hang there; Space lets go with a hop
      sling         shepherd's sling: a slinged stone with drop; javelin: a thrown spear that sticks
      firepot       an ancient clay fire pot: bursts into a patch of flame
    WMore.burn(pos, seconds, radius, src)   a burning patch (flames, light singeing, ignites flammable blocks)
    WMore.grapple                            { active, anchor, mode: 'pull' | 'hang' } for the local player
    WMore.lock                               { target vehicle or null, t, locked }
  Soldiers draw from LOADOUT_ALTS for variety (a soldier of a class picks one of the listed primaries).
*/
// ---------------------------------------------------------------- the roster
// WW2 and the Cold War edge of Frostspire
defWeapon('brennick', { name: 'Brennick Carbine', era: 'ww2', model: 'carbine', dmg: 36, rpm: 420, mag: 15, reserve: 90, reload: 1.9, speed: 600, spread: [0.028, 0.003], recoil: 0.016, zoom: 1.35, price: 650, range: 70, sound: 'rifle' });
defWeapon('ridgeline', { name: 'Ridgeline Service Rifle', era: 'ww2', model: 'service', dmg: 90, rpm: 52, mag: 5, reserve: 40, reload: 2.6, speed: 800, spread: [0.05, 0.0012], recoil: 0.045, zoom: 1.6, price: 600, range: 120, sound: 'sniper', boltAction: true, pen: 2 });
defWeapon('tamper', { name: 'Tamper Drum Gun', era: 'ww2', model: 'drumsmg', dmg: 23, rpm: 700, auto: true, mag: 50, reserve: 200, reload: 3.2, speed: 380, spread: [0.04, 0.013], recoil: 0.012, zoom: 1.25, price: 1100, range: 38, sound: 'smg' });
defWeapon('grummet', { name: 'Grummet Belt Gun', era: 'ww2', model: 'beltmg', dmg: 34, rpm: 560, auto: true, mag: 100, reserve: 200, reload: 5.2, speed: 760, spread: [0.07, 0.022], recoil: 0.015, zoom: 1.25, price: 2000, range: 85, sound: 'lmg', heavy: true });
defWeapon('coachgun', { name: 'Two-Bore Coach Gun', era: 'ww2', model: 'dbarrel', dmg: 15, pellets: 10, rpm: 240, mag: 2, reserve: 30, reload: 2.2, speed: 380, spread: [0.09, 0.06], recoil: 0.07, zoom: 1.15, price: 700, range: 16, sound: 'shotgun' });
defWeapon('thudder', { name: 'Thudder Mortar', era: 'ww2', model: 'mortar', proj: 'shell40', dmg: 140, power: 1.7, rpm: 40, mag: 1, reserve: 12, reload: 1.6, speed: 40, spread: [0.01, 0.01], recoil: 0.03, zoom: 1.1, price: 1800, range: 160, sound: 'thump', heavy: true, mortar: true });
defWeapon('scorch', { name: 'Scorchwind Flamethrower', era: 'ww2', model: 'flamer', proj: 'flame', dmg: 7, rpm: 900, auto: true, mag: 120, reserve: 240, reload: 3.4, speed: 14, spread: [0.06, 0.06], recoil: 0.002, zoom: 1.05, price: 1900, range: 9, sound: 'flame', heavy: true, flamer: true });
defWeapon('trenchknife', { name: 'Trench Knife', era: 'ww2', kind: 'melee', model: 'knife', dmg: 70, reach: 2.0, rpm: 150, price: 120, range: 2, sound: 'swing' });
defWeapon('haftbomb', { name: 'Haft Grenade', era: 'ww2', kind: 'throw', model: 'haft', proj: 'grenade', power: 1.3, fuse: 4.2, mag: 1, reserve: 2, price: 170, range: 32, sound: 'throw' });
defWeapon('vigil', { name: 'Vigil Battle Rifle', era: 'ww2', model: 'battle', dmg: 44, rpm: 600, auto: true, mag: 20, reserve: 120, reload: 2.6, speed: 820, spread: [0.034, 0.003], recoil: 0.022, zoom: 1.5, price: 1500, range: 100, sound: 'rifle', pen: 2 });
// modern
defWeapon('warden', { name: 'Warden Sidearm', era: 'modern', model: 'mpistol', dmg: 28, rpm: 480, mag: 15, reserve: 75, reload: 1.4, speed: 380, spread: [0.022, 0.008], recoil: 0.026, zoom: 1.15, price: 300, range: 32, sound: 'pistol' });
defWeapon('mantis', { name: 'Mantis Bullpup', era: 'modern', model: 'bullpup', dmg: 29, rpm: 820, auto: true, mag: 30, reserve: 180, reload: 2.5, speed: 900, spread: [0.028, 0.003], recoil: 0.011, zoom: 1.8, price: 1800, range: 90, sound: 'rifle' });
defWeapon('hornet', { name: 'Hornet Defence Gun', era: 'modern', model: 'pdw', dmg: 21, rpm: 950, auto: true, mag: 40, reserve: 200, reload: 2.0, speed: 600, spread: [0.032, 0.01], recoil: 0.009, zoom: 1.4, price: 1300, range: 45, sound: 'smg' });
defWeapon('sentinel', { name: 'Sentinel Marksman Rifle', era: 'modern', model: 'dmr', dmg: 70, rpm: 220, mag: 10, reserve: 60, reload: 2.6, speed: 920, spread: [0.04, 0.0008], recoil: 0.04, zoom: 4, scope: true, price: 2000, range: 160, sound: 'sniper', pen: 2 });
defWeapon('stormcrow', { name: 'Stormcrow Auto Shotgun', era: 'modern', model: 'autoshot', dmg: 12, pellets: 8, rpm: 260, auto: true, mag: 12, reserve: 48, reload: 2.8, speed: 420, spread: [0.08, 0.055], recoil: 0.05, zoom: 1.2, price: 2100, range: 20, sound: 'shotgun' });
defWeapon('pathfinder', { name: 'Pathfinder Guided Launcher', era: 'modern', model: 'rocketguided', proj: 'rocket', dmg: 700, power: 2.1, rpm: 30, mag: 1, reserve: 5, reload: 3.4, speed: 70, grav: 0.02, spread: [0.01, 0.002], recoil: 0.06, zoom: 1.8, price: 3200, range: 250, sound: 'launcher', antiVehicle: true, guided: true });
defWeapon('tether', { name: 'Tether Grapple', era: 'modern', model: 'grapple', proj: 'none', dmg: 0, rpm: 200, mag: 1, reserve: 9999, reload: 0.2, speed: 0, spread: [0, 0], recoil: 0.01, zoom: 1.0, price: 900, range: 70, sound: 'thump', grapple: true });
defWeapon('combatknife', { name: 'Combat Knife', era: 'modern', kind: 'melee', model: 'knife:modern', dmg: 75, reach: 2.0, rpm: 160, price: 200, range: 2, sound: 'swing' });
// ancient
defWeapon('sling', { name: 'Shepherd’s Sling', era: 'ancient', model: 'sling', proj: 'stone', dmg: 48, rpm: 75, mag: 1, reserve: 40, reload: 0.7, speed: 44, grav: 1, spread: [0.02, 0.008], recoil: 0.01, zoom: 1.1, price: 120, range: 45, sound: 'sling', pen: 0 });
defWeapon('warhatchet', { name: 'Bronze War Axe', era: 'ancient', kind: 'melee', model: 'axe', dmg: 65, reach: 2.6, rpm: 85, price: 250, range: 2.5, sound: 'swing' });
defWeapon('javelin', { name: 'Olive Javelin', era: 'ancient', model: 'javelin', proj: 'javelin', dmg: 95, rpm: 50, mag: 1, reserve: 5, reload: 1.1, speed: 34, grav: 1, spread: [0.015, 0.006], recoil: 0.02, zoom: 1.15, price: 300, range: 40, sound: 'swing', pen: 0 });
defWeapon('firepot', { name: 'Fire Pot', era: 'ancient', kind: 'throw', model: 'firepot', proj: 'firepot', power: 0.5, fuse: 30, mag: 1, reserve: 2, price: 200, range: 22, sound: 'throw' });
// the Moon and the rifts
defWeapon('flare', { name: 'Flare Energy Pistol', era: 'moon', model: 'epistol', proj: 'energy', dmg: 30, rpm: 400, mag: 18, reserve: 120, reload: 1.3, speed: 1100, grav: 0, spread: [0.02, 0.006], recoil: 0.02, zoom: 1.2, price: 900, range: 50, sound: 'energy' });
defWeapon('lancer', { name: 'Lancer Rail Rifle', era: 'moon', model: 'rail', proj: 'energy', dmg: 150, rpm: 45, mag: 4, reserve: 24, reload: 3.0, speed: 2200, grav: 0, spread: [0.06, 0.0002], recoil: 0.07, zoom: 7, scope: true, price: 3000, range: 260, sound: 'plasma', pen: 4 });
defWeapon('scatter', { name: 'Scatter Emitter', era: 'moon', model: 'scatter', proj: 'energy', dmg: 13, pellets: 9, rpm: 110, mag: 8, reserve: 48, reload: 2.4, speed: 900, grav: 0, spread: [0.085, 0.06], recoil: 0.05, zoom: 1.2, price: 1800, range: 20, sound: 'energy' });

// soldiers of a class pick one of these primaries (the first is LOADOUTS' own)
const LOADOUT_ALTS = {
  ww2: { assault: ['talbot', 'brennick', 'ridgeline', 'vigil'], medic: ['pell', 'tamper'], support: ['hadley', 'grummet'], engineer: ['pell', 'brennick', 'coachgun'], recon: ['varne', 'ridgeline'] },
  modern: { assault: ['kestrel', 'mantis'], medic: ['breaker', 'hornet', 'stormcrow'], support: ['buzzsaw'], engineer: ['kestrel', 'hornet'], recon: ['longreach', 'sentinel'] },
  ancient: { assault: ['kopis', 'warhatchet'], support: ['longbow'], recon: ['longbow'] },
  moon: { assault: ['lumen'], medic: ['lumen', 'scatter'], recon: ['lumen', 'lancer'] },
};

// projectiles of the new weapons
PROJ.stone = { life: 6, mesh: 'stone' };
PROJ.javelin = { life: 8, mesh: 'javelin', stick: true };
PROJ.firepot = { life: 12, mesh: 'firepot', explode: true };

// ---------------------------------------------------------------- models (gun frame: barrel along -Z, grip top at the origin)
Object.assign(GK.models, {
  // WW2 light carbine: short wooden stock, small box magazine
  carbine(P, M) {
    const b = P.body;
    this.prof(b, [[0.4, -0.1], [0.4, 0.03], [0.22, 0.035], [0.1, 0.028], [0.05, 0.015], [0.04, -0.025], [0.025, -0.08], [-0.008, -0.085], [-0.02, -0.02], [-0.09, -0.012], [-0.34, -0.004], [-0.36, 0.02], [-0.34, 0.036], [0.04, 0.04], [0.16, 0.045], [0.4, 0.04]], 0.04, M.walnut, 0, 0.006);
    this.box(b, 0, -0.035, 0.394, 0.02, 0.07, 0.006, M.worn);
    this.rbox(b, -0.11, 0.06, 0.03, 0.07, 0.032, M.blued);
    this.bar(b, -0.11, -0.56, 0.052, 0.0095, 0.008, M.blued);
    this.ring(b, -0.3, 0.045, 0.022, 0.007, M.worn);
    this.box(b, 0, 0.069, -0.2, 0.017, 0.006, 0.12, M.walnut);
    this.box(b, 0, 0.08, 0.04, 0.009, 0.012, 0.01, M.blued); this.box(b, 0, 0.068, -0.55, 0.003, 0.012, 0.004, M.blued);
    this.trigger(b, -0.005);
    this.box(b, 0.021, 0.05, -0.02, 0.003, 0.004, 0.035, M.worn);
    P.mag = new ModelBuilder(); this.rbox(P.mag, -0.065, -0.025, -0.065, 0.03, 0.022, M.dark, 0, 0.003);
    P.bolt = new ModelBuilder(); this.box(P.bolt, 0.022, 0.055, -0.03, 0.005, 0.006, 0.02, M.steel); this.box(P.bolt, 0.03, 0.055, -0.015, 0.008, 0.006, 0.006, M.steel);
    return { muzzle: [0, 0.052, -0.57], sightY: 0.092, sightZ: 0.04, eject: [0.02, 0.07, -0.03], rh: { p: [0, -0.03, 0.03], tilt: 0.55 }, lh: { p: [0, 0.006, -0.25] }, len: 1.0, adsDist: 0.2 };
  },
  // WW2 bolt action service rifle with iron sights and a long hand guard
  service(P, M) {
    const b = P.body;
    this.prof(b, [[0.47, -0.115], [0.47, 0.03], [0.25, 0.036], [0.08, 0.026], [0.05, 0.0], [0.035, -0.07], [0.0, -0.075], [-0.015, -0.02], [-0.1, -0.012], [-0.58, -0.002], [-0.6, 0.02], [-0.58, 0.04], [0.03, 0.04], [0.18, 0.047], [0.47, 0.04]], 0.041, M.walnut, 0, 0.006);
    this.box(b, 0, -0.04, 0.462, 0.021, 0.075, 0.006, M.worn);
    this.box(b, 0, 0.062, -0.3, 0.018, 0.008, 0.25, M.walnut);
    this.bar(b, 0.08, -0.16, 0.052, 0.015, 0.015, M.blued, 16);
    this.bar(b, -0.6, -0.84, 0.052, 0.0095, 0.008, M.blued);
    for (const z of [-0.2, -0.45]) this.ring(b, z, 0.045, 0.024, 0.007, M.blued);
    this.box(b, 0, -0.026, -0.04, 0.016, 0.014, 0.04, M.blued);
    this.trigger(b, 0);
    this.box(b, 0, 0.075, 0.0, 0.012, 0.01, 0.02, M.blued); this.box(b, 0, 0.085, 0.005, 0.009, 0.006, 0.003, M.blued);
    this.box(b, 0, 0.07, -0.82, 0.004, 0.014, 0.004, M.blued); this.ring(b, -0.82, 0.075, 0.012, 0.004, M.blued);
    P.bolt = new ModelBuilder();
    this.bar(P.bolt, 0.1, 0.03, 0.054, 0.0095, 0.0095, M.steel, 12);
    P.bolt.tube([[0.006, 0.054, 0.085], [0.036, 0.04, 0.09], [0.044, 0.026, 0.092]], [0.005, 0.005, 0.0045], 8, M.steel);
    P.bolt.ellipsoid([0.046, 0.024, 0.092], [0.011, 0.011, 0.011], 10, 8, M.walnut);
    P.mag = new ModelBuilder();
    for (let i = 0; i < 5; i++) this.bar(P.mag, 0.0, -0.06, 0.05 + i * 0.0002, 0.0045, 0.003, M.brass, 8, (i - 2) * 0.008);
    return { muzzle: [0, 0.052, -0.85], sightY: 0.088, sightZ: 0.02, eject: [0.02, 0.07, 0.02], rh: { p: [0, -0.03, 0.035], tilt: 0.6 }, lh: { p: [0, 0.01, -0.32] }, len: 1.35, adsDist: 0.22 };
  },
  // WW2 drum fed submachine gun: finned barrel, vertical fore grip, round drum
  drumsmg(P, M) {
    const b = P.body;
    this.rbox(b, -0.2, 0.12, 0.02, 0.075, 0.036, M.blued);
    this.bar(b, -0.2, -0.44, 0.05, 0.012, 0.011, M.blued, 14);
    for (let i = 0; i < 9; i++) this.ring(b, -0.22 - i * 0.022, 0.05, 0.017, 0.004, M.dark);
    this.bar(b, -0.44, -0.48, 0.05, 0.014, 0.014, M.dark, 12);
    this.prof(b, [[0.42, -0.095], [0.42, 0.03], [0.2, 0.04], [0.12, 0.03], [0.12, -0.005], [0.3, -0.03]], 0.036, M.walnut, 0, 0.006);
    this.grip(b, M.walnut, 0.032);
    this.trigger(b, -0.035);
    b.tube([[0, -0.0, -0.26], [0, -0.1, -0.27]], [0.02, 0.018], 12, M.walnut);
    this.box(b, 0, 0.088, 0.1, 0.004, 0.012, 0.006, M.blued); this.box(b, 0, 0.084, -0.42, 0.003, 0.011, 0.003, M.blued);
    this.box(b, 0.032, 0.052, -0.06, 0.006, 0.008, 0.02, M.steel);
    P.mag = new ModelBuilder();
    P.mag.tube([[-0.025, -0.045, -0.12], [0.025, -0.045, -0.12]], [0.068, 0.068], 26, M.dark);
    P.mag.tube([[0.026, -0.045, -0.12], [0.03, -0.045, -0.12]], [0.03, 0.03], 16, M.worn);
    P.bolt = new ModelBuilder(); this.box(P.bolt, 0.03, 0.06, -0.03, 0.006, 0.006, 0.01, M.steel);
    return { muzzle: [0, 0.05, -0.49], sightY: 0.1, sightZ: 0.1, eject: [0.03, 0.07, -0.05], rh: { p: [0, -0.035, 0.0], tilt: 0.32 }, lh: { p: [0, -0.06, -0.265], under: true }, len: 0.95, adsDist: 0.22 };
  },
  // WW2 belt fed machine gun: perforated jacket, bipod, ammo box on the side
  beltmg(P, M) {
    const b = P.body;
    this.rbox(b, -0.18, 0.14, 0.0, 0.085, 0.05, M.dark);
    this.bar(b, -0.18, -0.62, 0.045, 0.03, 0.028, M.olivePaint, 20);
    for (let i = 0; i < 7; i++) for (const a of [0, 2.1, 4.2]) b.ellipsoid([Math.cos(a) * 0.03, 0.045 + Math.sin(a) * 0.03, -0.22 - i * 0.055], [0.007, 0.007, 0.011], 6, 4, M.rubber);
    this.bar(b, -0.62, -0.76, 0.045, 0.011, 0.011, M.blued);
    this.bar(b, -0.76, -0.8, 0.045, 0.02, 0.016, M.dark, 14);
    this.prof(b, [[0.46, -0.09], [0.46, 0.04], [0.14, 0.07], [0.14, 0.01], [0.32, -0.04]], 0.04, M.walnut, 0, 0.006);
    this.grip(b, M.walnut, 0.032);
    this.trigger(b, -0.03);
    for (const s of [-1, 1]) b.tube([[0, 0.02, -0.58], [s * 0.07, -0.16, -0.6]], [0.008, 0.006], 6, M.dark);
    this.box(b, 0, 0.1, -0.05, 0.01, 0.016, 0.03, M.dark); this.box(b, 0, 0.115, -0.05, 0.004, 0.006, 0.003, M.dark);
    this.box(b, 0, 0.08, -0.6, 0.008, 0.006, 0.01, M.dark); this.prof(b, [[-0.608, 0.084], [-0.592, 0.084], [-0.596, 0.118], [-0.604, 0.118]], 0.004, M.dark, 0, 0.001); // BX: front post for the sight line
    P.mag = new ModelBuilder();
    this.rbox(P.mag, -0.12, -0.0, -0.15, -0.0, 0.06, M.olivePaint, -0.07, 0.006);
    for (let i = 0; i < 6; i++) P.mag.tube([[-0.04, -0.01 + i * 0.012, -0.06], [-0.016, 0.02 + i * 0.01, -0.06]], 0.006, 6, M.brass);
    return { muzzle: [0, 0.045, -0.8], sightY: 0.12, sightZ: 0.0, eject: [0.03, 0.04, -0.04], rh: { p: [0, -0.035, 0.03], tilt: 0.32 }, lh: { p: [0, -0.005, -0.3] }, len: 1.3, adsDist: 0.26 };
  },
  // WW2 side by side shotgun: two barrels, rib, walnut stock
  dbarrel(P, M) {
    const b = P.body;
    this.prof(b, [[0.42, -0.1], [0.42, 0.03], [0.2, 0.034], [0.08, 0.02], [0.05, -0.01], [0.03, -0.075], [-0.005, -0.08], [-0.02, -0.015], [-0.06, 0.0], [-0.06, 0.03], [0.06, 0.04], [0.42, 0.04]], 0.04, M.walnut, 0, 0.006);
    this.box(b, 0, -0.035, 0.414, 0.02, 0.068, 0.006, M.darkLeather);
    this.rbox(b, -0.07, 0.07, 0.02, 0.06, 0.04, M.worn);
    for (const s of [-1, 1]) this.bar(b, -0.07, -0.62, 0.05, 0.013, 0.012, M.blued, 14, s * 0.0125);
    this.box(b, 0, 0.064, -0.34, 0.003, 0.003, 0.27, M.blued);
    this.prof(b, [[-0.08, 0.02], [-0.3, 0.032], [-0.3, 0.045], [-0.08, 0.045]], 0.034, M.walnut, 0, 0.004);
    this.trigger(b, -0.01);
    b.ellipsoid([0, 0.066, -0.615], [0.003, 0.003, 0.003], 6, 4, M.brass);
    P.bolt = new ModelBuilder(); for (const s of [-1, 1]) P.bolt.tube([[s * 0.01, 0.06, 0.06], [s * 0.02, 0.075, 0.08]], 0.004, 6, M.steel);
    P.mag = new ModelBuilder(); for (const s of [-1, 1]) this.bar(P.mag, -0.06, -0.12, 0.05, 0.011, 0.011, { layer: LAYER.cloth, color: [0.7, 0.16, 0.1], rough: 0.6, metal: 0 }, 10, s * 0.0125);
    return { muzzle: [0, 0.05, -0.63], sightY: 0.075, sightZ: 0.0, eject: [0.0, 0.05, -0.05], rh: { p: [0, -0.03, 0.03], tilt: 0.55 }, lh: { p: [0, 0.015, -0.2] }, len: 1.05, adsDist: 0.2 };
  },
  // WW2 light mortar carried at the hip: tube, base plate, bipod, sight
  mortar(P, M) {
    const b = P.body;
    this.bar(b, 0.3, -0.42, 0.06, 0.034, 0.034, M.olivePaint, 22);
    this.bar(b, -0.42, -0.45, 0.06, 0.04, 0.038, M.dark, 22);
    this.ring(b, 0.12, 0.06, 0.038, 0.012, M.dark);
    b.tube([[0, 0.06, 0.3], [0, 0.06, 0.36]], [0.06, 0.06], 6, M.dark);
    this.box(b, 0, 0.06, 0.37, 0.09, 0.09, 0.01, M.worn);
    for (const s of [-1, 1]) b.tube([[0, 0.03, -0.18], [s * 0.08, -0.14, -0.1], [s * 0.1, -0.18, -0.06]], [0.008, 0.007, 0.007], 6, M.dark);
    this.grip(b, M.walnut, 0.03);
    this.trigger(b, -0.03);
    this.box(b, -0.04, 0.11, -0.02, 0.008, 0.02, 0.03, M.dark); b.ellipsoid([-0.04, 0.135, -0.02], [0.012, 0.012, 0.004], 10, 6, M.lens);
    P.mag = new ModelBuilder();
    P.mag.tube([[0, 0.06, -0.44], [0, 0.06, -0.5], [0, 0.06, -0.58]], [0.028, 0.03, 0.006], 14, M.olivePaint);
    for (let i = 0; i < 4; i++) P.mag.box([0, 0.06, -0.42 + i * 0.002], [0.002, 0.03, 0.012], M.dark);
    return { muzzle: [0, 0.06, -0.46], sightY: 0.15, sightZ: 0.02, eject: [0, 0, 0], rh: { p: [0, -0.035, 0.0], tilt: 0.25 }, lh: { p: [0, 0.02, -0.25] }, len: 0.95, adsDist: 0.3 };
  },
  // WW2 flamethrower wand: nozzle with a pilot flame, hose, twin grips
  flamer(P, M) {
    const b = P.body;
    this.bar(b, 0.18, -0.4, 0.05, 0.022, 0.02, M.olivePaint, 16);
    this.bar(b, -0.4, -0.5, 0.05, 0.016, 0.022, M.dark, 14);
    for (let i = 0; i < 3; i++) this.ring(b, -0.08 - i * 0.12, 0.05, 0.026, 0.008, M.worn);
    b.tube([[0, 0.02, -0.46], [0, 0.0, -0.48], [0, 0.0, -0.52]], [0.006, 0.006, 0.005], 8, M.brass);
    b.ellipsoid([0, -0.0, -0.525], [0.007, 0.007, 0.009], 8, 6, GK.glow([1.0, 0.55, 0.16], 18));
    this.grip(b, M.walnut, 0.03);
    this.trigger(b, -0.03);
    b.tube([[0, 0.05, -0.28], [0, -0.07, -0.29]], [0.017, 0.016], 12, M.walnut);
    b.tube([[0, 0.05, 0.18], [0.0, 0.0, 0.26], [0.04, -0.12, 0.3], [0.08, -0.3, 0.36]], [0.016, 0.016, 0.018, 0.018], 10, M.rubber);
    this.box(b, 0.03, 0.05, -0.15, 0.008, 0.016, 0.02, M.brass);
    P.mag = new ModelBuilder(); P.mag.tube([[0.03, 0.074, -0.15], [0.03, 0.09, -0.15]], [0.012, 0.012], 10, M.dark);
    return { muzzle: [0, 0.0, -0.53], sightY: 0.1, sightZ: 0.0, eject: [0, 0, 0], rh: { p: [0, -0.035, 0.0], tilt: 0.3 }, lh: { p: [0, -0.05, -0.285], under: true }, len: 0.85, adsDist: 0.3 };
  },
  // knife: blade up the grip axis (Y), guard, grooved grip
  knife(P, M) {
    const b = P.body, modern = P.variant === 'modern';
    const grip = modern ? M.polymer : M.walnut;
    b.tube([[0, -0.06, 0], [0, 0.04, 0]], [0.015, 0.016], 12, grip, 0.85);
    for (let i = 0; i < 4; i++) this.ring(b, 0, -0.045 + i * 0.022, 0.0165, 0.003, modern ? M.rubber : M.darkLeather);
    b.ellipsoid([0, -0.066, 0], [0.018, 0.012, 0.018], 10, 8, modern ? M.dark : M.brass);
    this.box(b, 0, 0.046, 0, 0.012, 0.005, 0.034, modern ? M.dark : M.brass);
    b.extrude([[-0.012, 0.05], [-0.014, 0.16], [-0.008, 0.21], [0, 0.23], [0.013, 0.18], [0.014, 0.05]], 0.004, 0.0035, (p) => [p[2], p[1], p[0]], modern ? M.dark : M.steel);
    return { muzzle: [0, 0.23, 0], sightY: 0.05, sightZ: 0, eject: [0, 0, 0], rh: { p: [0, 0, 0], tilt: 0, axisY: true }, lh: null, len: 0.32, melee: true };
  },
  // haft grenade: tin head on a wooden handle with a pull cord cap
  haft(P, M) {
    const b = P.body;
    b.tube([[0, -0.15, 0], [0, 0.05, 0]], [0.013, 0.014], 12, M.beech, 0.9);
    b.tube([[0, 0.05, 0], [0, 0.13, 0]], [0.034, 0.034], 18, M.olivePaint);
    b.tube([[0, 0.13, 0], [0, 0.138, 0]], [0.034, 0.026], 18, M.olivePaint);
    b.tube([[0, -0.16, 0], [0, -0.15, 0]], [0.015, 0.015], 10, M.worn);
    return { muzzle: [0, 0, 0], sightY: 0.05, eject: [0, 0, 0], rh: { p: [0, -0.06, 0], tilt: 0, axisY: true }, lh: null, len: 0.3, thrown: true };
  },
  // Cold War battle rifle: long receiver, straight magazine, wooden stock and hand guard, carry handle
  battle(P, M) {
    const b = P.body;
    this.rbox(b, -0.14, 0.12, 0.02, 0.075, 0.036, M.dark);
    this.prof(b, [[0.44, -0.1], [0.44, 0.035], [0.12, 0.05], [0.12, 0.0], [0.3, -0.03]], 0.04, M.walnut, 0, 0.006);
    this.rbox(b, -0.42, -0.14, 0.015, 0.07, 0.044, M.walnut, 0, 0.008);
    this.bar(b, -0.42, -0.62, 0.05, 0.01, 0.009, M.dark);
    this.bar(b, -0.62, -0.68, 0.05, 0.014, 0.013, M.dark, 12);
    for (let i = 0; i < 4; i++) this.box(b, 0, 0.05, -0.636 - i * 0.012, 0.0145, 0.003, 0.002, M.polymer);
    this.grip(b, M.walnut, 0.03, 0.105, 0.35);
    this.trigger(b, -0.04);
    this.box(b, 0, 0.1, -0.02, 0.008, 0.014, 0.1, M.dark);
    for (const z of [0.06, -0.1]) this.box(b, 0, 0.088, z, 0.006, 0.01, 0.008, M.dark);
    this.box(b, 0, 0.074, -0.6, 0.004, 0.016, 0.004, M.dark);
    P.mag = new ModelBuilder(); this.rbox(P.mag, -0.1, -0.035, -0.12, 0.02, 0.026, M.dark, 0, 0.003);
    P.bolt = new ModelBuilder(); this.box(P.bolt, 0.03, 0.065, -0.1, 0.008, 0.006, 0.012, M.steel);
    return { muzzle: [0, 0.05, -0.69], sightY: 0.125, sightZ: 0.04, eject: [0.03, 0.07, -0.04], rh: { p: [0, -0.035, 0.03], tilt: 0.35 }, lh: { p: [0, 0.01, -0.3] }, len: 1.15, adsDist: 0.22 };
  },
  // modern polymer pistol: blocky slide, accessory rail
  mpistol(P, M) {
    const b = P.body;
    this.rbox(b, -0.17, 0.02, -0.005, 0.024, 0.028, M.polymer);
    this.prof(b, [[-0.022, 0.004], [0.032, 0.004], [0.04, -0.03], [0.034, -0.115], [-0.014, -0.115], [-0.026, -0.04]], 0.03, M.polymer, 0, 0.005);
    for (let i = 0; i < 5; i++) this.box(b, 0, -0.03 - i * 0.016, 0.034, 0.0155, 0.004, 0.003, M.rubber);
    this.rail(b, -0.01, -0.07, -0.15, M.polymer);
    this.trigger(b, -0.04);
    P.bolt = new ModelBuilder();
    this.rbox(P.bolt, -0.18, 0.03, 0.022, 0.052, 0.029, M.dark);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) this.box(P.bolt, s * 0.0147, 0.038, 0.012 + i * 0.003 - 0.012, 0.0005, 0.01, 0.0007, M.polymer);
    this.box(P.bolt, 0, 0.056, -0.17, 0.003, 0.005, 0.004, M.polymer); P.bolt.box([0, 0.06, -0.17], [0.0015, 0.0015, 0.001], GK.glow([0.6, 1, 0.4], 6));
    for (const s of [-1, 1]) this.box(P.bolt, s * 0.006, 0.056, 0.022, 0.003, 0.005, 0.004, M.polymer);
    P.mag = new ModelBuilder(); this.rbox(P.mag, -0.008, 0.024, -0.125, -0.03, 0.022, M.dark, 0, 0.002);
    return { muzzle: [0, 0.036, -0.19], sightY: 0.062, sightZ: 0.02, eject: [0.02, 0.05, -0.04], rh: { p: [0, -0.045, 0.004], tilt: 0.2 }, lh: null, len: 0.26, adsDist: 0.3, pistol: true };
  },
  // modern bullpup: magazine behind the grip, integral optic, long hand guard
  bullpup(P, M) {
    const b = P.body;
    this.prof(b, [[0.3, -0.1], [0.3, 0.06], [0.08, 0.075], [-0.32, 0.07], [-0.34, 0.02], [-0.1, -0.02], [0.02, -0.02], [0.16, -0.03], [0.3, -0.1]], 0.05, M.olivePaint, 0, 0.01);
    this.grip(b, M.polymer, 0.03, 0.1, 0.25);
    this.trigger(b, -0.04);
    this.box(b, 0, -0.04, -0.12, 0.016, 0.03, 0.06, M.polymer);
    this.bar(b, -0.34, -0.5, 0.045, 0.0085, 0.0085, M.dark);
    this.bar(b, -0.5, -0.55, 0.045, 0.013, 0.013, M.dark, 12);
    this.rbox(b, -0.06, 0.12, 0.08, 0.125, 0.028, M.dark, 0, 0.008);
    this.bar(b, -0.06, -0.08, 0.103, 0.017, 0.019, M.dark, 14); b.ellipsoid([0, 0.103, -0.081], [0.016, 0.016, 0.003], 14, 6, M.lens);
    this.bar(b, 0.12, 0.14, 0.103, 0.015, 0.013, M.dark, 14); b.ellipsoid([0, 0.103, 0.141], [0.012, 0.012, 0.003], 12, 6, M.lens);
    P.mag = new ModelBuilder(); this.prof(P.mag, [[0.1, -0.02], [0.17, -0.02], [0.19, -0.16], [0.13, -0.17]], 0.024, M.polymer, 0, 0.004);
    P.bolt = new ModelBuilder(); this.box(P.bolt, 0.028, 0.04, 0.12, 0.004, 0.006, 0.012, M.steel);
    return { muzzle: [0, 0.045, -0.56], sightY: 0.103, sightZ: 0.05, eject: [0.03, 0.04, 0.12], rh: { p: [0, -0.035, 0.03], tilt: 0.25 }, lh: { p: [0, -0.005, -0.24] }, len: 0.9, adsDist: 0.18 };
  },
  // modern compact defence gun: short barrel, folding wire stock, top magazine
  pdw(P, M) {
    const b = P.body;
    this.rbox(b, -0.2, 0.1, 0.0, 0.07, 0.04, M.polymer, 0, 0.01);
    this.bar(b, -0.2, -0.3, 0.04, 0.009, 0.009, M.dark);
    this.bar(b, -0.3, -0.34, 0.04, 0.016, 0.016, M.dark, 12);
    this.grip(b, M.polymer, 0.03, 0.1, 0.3);
    this.trigger(b, -0.04);
    b.tube([[0, -0.0, -0.14], [0, -0.09, -0.15]], [0.016, 0.014], 10, M.polymer);
    for (const s of [-1, 1]) b.tube([[s * 0.018, 0.03, 0.1], [s * 0.018, 0.03, 0.3]], 0.005, 6, M.dark);
    b.tube([[-0.018, 0.0, 0.3], [-0.018, 0.06, 0.3], [0.018, 0.06, 0.3], [0.018, 0.0, 0.3]], 0.006, 6, M.rubber);
    this.rail(b, 0.074, 0.08, -0.18, M.dark);
    this.rbox(b, -0.05, 0.02, 0.085, 0.115, 0.024, M.dark, 0, 0.006); b.box([0, 0.104, -0.045], [0.0015, 0.0015, 0.001], GK.glow([1, 0.2, 0.15], 8));
    P.mag = new ModelBuilder(); this.rbox(P.mag, -0.16, 0.04, 0.072, 0.086, 0.034, { layer: LAYER.glass, color: [0.6, 0.6, 0.55], rough: 0.2, metal: 0.1, uvScale: 2 }, 0, 0.003);
    P.bolt = new ModelBuilder(); this.box(P.bolt, 0, 0.073, 0.06, 0.006, 0.004, 0.008, M.steel);
    return { muzzle: [0, 0.04, -0.35], sightY: 0.104, sightZ: 0.04, eject: [0.0, -0.02, -0.02], rh: { p: [0, -0.035, 0.0], tilt: 0.3 }, lh: { p: [0, -0.055, -0.145], under: true }, len: 0.7, adsDist: 0.2 };
  },
  // modern marksman rifle: free floated barrel, adjustable stock, scope, folded bipod
  dmr(P, M) {
    const b = P.body;
    this.rbox(b, -0.14, 0.14, 0.02, 0.075, 0.036, M.tan);
    this.rbox(b, -0.48, -0.14, 0.02, 0.075, 0.046, M.tan, 0, 0.008);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) this.box(b, s * 0.023, 0.048, -0.17 - i * 0.042, 0.002, 0.01, 0.012, M.polymer);
    this.bar(b, -0.48, -0.72, 0.05, 0.011, 0.01, M.dark);
    this.bar(b, -0.72, -0.78, 0.05, 0.016, 0.015, M.dark, 12);
    this.prof(b, [[0.47, -0.1], [0.47, 0.04], [0.14, 0.05], [0.14, 0.02], [0.3, -0.02], [0.38, -0.02]], 0.04, M.tan, 0, 0.006);
    this.box(b, 0, -0.035, 0.465, 0.021, 0.07, 0.006, M.rubber);
    this.grip(b, M.polymer, 0.03, 0.105, 0.33);
    this.trigger(b, -0.04);
    this.rail(b, 0.082, 0.13, -0.2, M.dark);
    this.scope(b, 0.12, 0.08, -0.16, 0.017, M.dark);
    for (const z of [0.04, -0.12]) { this.box(b, 0, 0.092, z, 0.013, 0.012, 0.01, M.dark); this.ring(b, z, 0.12, 0.019, 0.008, M.dark); }
    for (const s of [-1, 1]) b.tube([[s * 0.012, 0.01, -0.44], [s * 0.016, 0.01, -0.3]], 0.006, 6, M.dark);
    P.mag = new ModelBuilder(); this.rbox(P.mag, -0.08, -0.02, -0.08, 0.02, 0.028, M.dark, 0, 0.003);
    P.bolt = new ModelBuilder(); this.box(P.bolt, 0.03, 0.06, -0.05, 0.008, 0.006, 0.012, M.steel);
    return { muzzle: [0, 0.05, -0.79], sightY: 0.12, sightZ: 0.08, eject: [0.03, 0.07, -0.04], rh: { p: [0, -0.035, 0.03], tilt: 0.33 }, lh: { p: [0, 0.01, -0.33] }, len: 1.3, adsDist: 0.18, scope: true };
  },
  // modern automatic shotgun: box receiver, drum magazine, heat shield
  autoshot(P, M) {
    const b = P.body;
    this.rbox(b, -0.18, 0.14, 0.01, 0.085, 0.04, M.polymer, 0, 0.01);
    this.bar(b, -0.18, -0.58, 0.055, 0.016, 0.015, M.dark, 14);
    this.rbox(b, -0.56, -0.2, 0.065, 0.085, 0.028, M.dark, 0, 0.004);
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) this.box(b, s * 0.0141, 0.075, -0.23 - i * 0.04, 0.0005, 0.006, 0.01, M.polymer);
    this.prof(b, [[0.44, -0.1], [0.44, 0.035], [0.14, 0.06], [0.14, 0.02], [0.3, -0.03]], 0.04, M.polymer, 0, 0.006);
    this.grip(b, M.polymer, 0.03);
    this.trigger(b, -0.035);
    b.tube([[0, 0.0, -0.3], [0, -0.09, -0.31]], [0.017, 0.015], 10, M.polymer);
    this.rail(b, 0.088, 0.12, -0.1, M.dark);
    this.box(b, 0, 0.1, -0.0, 0.012, 0.012, 0.03, M.dark); b.box([0, 0.112, -0.03], [0.006, 0.006, 0.001], M.lens);
    P.mag = new ModelBuilder(); P.mag.tube([[-0.03, -0.06, -0.09], [0.03, -0.06, -0.09]], [0.06, 0.06], 20, M.dark); P.mag.tube([[0.031, -0.06, -0.09], [0.034, -0.06, -0.09]], [0.025, 0.025], 12, M.polymer);
    return { muzzle: [0, 0.055, -0.59], sightY: 0.115, sightZ: 0.0, eject: [0.03, 0.05, -0.05], rh: { p: [0, -0.035, 0.03], tilt: 0.32 }, lh: { p: [0, -0.06, -0.305], under: true }, len: 1.05, adsDist: 0.22 };
  },
  // modern guided launcher: thick tube, seeker unit and sight box on the side, missile in the mouth
  rocketguided(P, M) {
    const b = P.body;
    this.bar(b, 0.52, -0.62, 0.075, 0.055, 0.055, M.tan, 24);
    this.bar(b, -0.62, -0.68, 0.075, 0.062, 0.06, M.dark, 24);
    this.bar(b, 0.52, 0.58, 0.075, 0.06, 0.066, M.dark, 24);
    for (const z of [-0.25, 0.3]) this.ring(b, z, 0.075, 0.058, 0.012, M.dark);
    this.grip(b, M.polymer, 0.03);
    this.trigger(b, -0.03);
    this.box(b, 0, -0.04, -0.3, 0.014, 0.05, 0.018, M.polymer);
    this.rbox(b, -0.18, 0.06, 0.04, 0.12, 0.05, M.dark, -0.09, 0.01);
    b.ellipsoid([-0.09, 0.08, -0.181], [0.026, 0.026, 0.004], 14, 6, M.lens);
    this.box(b, -0.09, 0.08, 0.07, 0.018, 0.018, 0.008, M.rubber);
    b.box([-0.05, 0.11, -0.05], [0.003, 0.003, 0.003], GK.glow([1, 0.3, 0.15], 8));
    P.mag = new ModelBuilder();
    P.mag.tube([[0, 0.075, -0.6], [0, 0.075, -0.7], [0, 0.075, -0.8]], [0.045, 0.045, 0.01], 18, M.olivePaint);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; P.mag.box([Math.cos(a) * 0.05, 0.075 + Math.sin(a) * 0.05, -0.66], [0.004 + Math.abs(Math.cos(a)) * 0.01, 0.004 + Math.abs(Math.sin(a)) * 0.01, 0.03], M.dark); }
    return { muzzle: [0, 0.075, -0.7], sightY: 0.08, sightZ: -0.03, eject: [0, 0, 0], rh: { p: [0, -0.035, 0.0], tilt: 0.25 }, lh: { p: [0, -0.04, -0.3], under: true }, len: 1.3, adsDist: 0.3, back: [0, 0.075, 0.58] };
  },
  // grapple launcher: pistol grip, cable drum, three pronged hook in the barrel
  grapple(P, M) {
    const b = P.body;
    this.rbox(b, -0.2, 0.04, 0.0, 0.05, 0.036, M.dark, 0, 0.008);
    this.prof(b, [[-0.022, 0.004], [0.03, 0.004], [0.036, -0.03], [0.03, -0.11], [-0.012, -0.11], [-0.022, -0.04]], 0.03, M.polymer, 0, 0.004);
    this.trigger(b, -0.04);
    b.tube([[-0.04, 0.02, -0.06], [0.04, 0.02, -0.06]], [0.04, 0.04], 18, M.olive);
    b.tube([[0.041, 0.02, -0.06], [0.046, 0.02, -0.06]], [0.02, 0.02], 12, M.steel);
    this.bar(b, -0.2, -0.23, 0.025, 0.02, 0.018, M.steel, 12);
    P.mag = new ModelBuilder();
    P.mag.tube([[0, 0.025, -0.22], [0, 0.025, -0.3]], [0.01, 0.009], 8, M.steel);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; P.mag.tube([[0, 0.025, -0.29], [Math.cos(a) * 0.03, 0.025 + Math.sin(a) * 0.03, -0.285], [Math.cos(a) * 0.036, 0.025 + Math.sin(a) * 0.036, -0.26]], [0.005, 0.0045, 0.003], 6, M.steel); }
    return { muzzle: [0, 0.025, -0.3], sightY: 0.07, sightZ: 0.02, eject: [0, 0, 0], rh: { p: [0, -0.045, 0.004], tilt: 0.2 }, lh: null, len: 0.36, adsDist: 0.32, pistol: true };
  },
  // ancient sling: braided cords from the fist down to a leather pouch holding a stone
  sling(P, M) {
    const b = P.body;
    b.tube([[0, -0.03, 0], [0, 0.03, 0]], [0.012, 0.012], 8, M.cord, 0.8);
    for (const s of [-1, 1]) b.tube([[0, -0.03, 0], [s * 0.01, -0.12, -0.02], [s * 0.02, -0.22, -0.04], [s * 0.024, -0.28, -0.05]], [0.003, 0.003, 0.003, 0.0035], 5, M.cord, 0.6);
    b.ellipsoid([0, -0.3, -0.05], [0.032, 0.022, 0.03], 12, 8, M.leather, (d) => (d[1] > 0.2 ? 0.7 : 1));
    P.mag = new ModelBuilder(); P.mag.ellipsoid([0, -0.295, -0.05], [0.022, 0.02, 0.022], 10, 8, { layer: LAYER.stone, color: [0.8, 0.78, 0.74], rough: 0.8, metal: 0, uvScale: 1 });
    return { muzzle: [0, -0.28, -0.05], sightY: 0.05, sightZ: 0.1, eject: [0, 0, 0], rh: { p: [0, 0, 0], tilt: 0, axisY: true }, lh: null, len: 0.4, adsDist: 0.36, pistol: true };
  },
  // ancient war axe: ash haft, crescent bronze head
  axe(P, M) {
    const b = P.body;
    b.tube([[0, -0.2, 0], [0, 0.45, 0]], [0.016, 0.014], 10, M.ash, 0.9);
    b.tube([[0, -0.12, 0], [0, 0.02, 0]], [0.019, 0.019], 10, M.darkLeather, 0.9);
    b.extrude([[0.0, 0.42], [-0.08, 0.44], [-0.14, 0.48], [-0.15, 0.36], [-0.13, 0.26], [-0.07, 0.3], [0.0, 0.34]], 0.012, 0.004, (p) => [p[2], p[1], p[0]], M.bronze);
    b.tube([[0, 0.33, 0], [0, 0.43, 0]], [0.02, 0.02], 10, M.bronze);
    return { muzzle: [0, 0.45, 0], sightY: 0.05, sightZ: 0, eject: [0, 0, 0], rh: { p: [0, -0.12, 0], tilt: 0, axisY: true }, lh: null, len: 0.7, melee: true };
  },
  // ancient javelin: slim shaft, long iron point, a leather throwing loop
  javelin(P, M) {
    const b = P.body;
    b.tube([[0, 0, 0.75], [0, 0, 0.2], [0, 0, -0.6]], [0.011, 0.012, 0.01], 8, M.ash, 0.9);
    b.tube([[0, 0, 0.05], [0, 0, -0.05]], [0.014, 0.014], 8, M.darkLeather, 0.9);
    b.tube([[0, 0, -0.6], [0, 0, -0.7], [0, 0, -0.86]], [0.011, 0.009, 0.0015], 8, M.worn);
    return { muzzle: [0, 0, -0.86], sightY: 0.04, sightZ: 0.0, eject: [0, 0, 0], rh: { p: [0, 0, 0.0], tilt: 0, axisZ: true }, lh: null, len: 1.6, adsDist: 0.4 };
  },
  // ancient fire pot: a clay jar with a burning rag
  firepot(P, M) {
    const b = P.body;
    b.ellipsoid([0, 0, 0], [0.045, 0.05, 0.045], 16, 12, { layer: LAYER.terracotta || LAYER.clay, color: [0.82, 0.5, 0.32], rough: 0.8, metal: 0, uvScale: 2 }, (d) => 1 - Math.max(0, d[1] - 0.6) * 0.8);
    b.tube([[0, 0.04, 0], [0, 0.065, 0]], [0.02, 0.024], 12, { layer: LAYER.terracotta || LAYER.clay, color: [0.8, 0.48, 0.3], rough: 0.8, metal: 0, uvScale: 2 });
    b.tube([[0, 0.06, 0], [0.01, 0.09, 0], [0.02, 0.1, 0.01]], [0.012, 0.01, 0.006], 6, M.cord);
    b.ellipsoid([0.02, 0.105, 0.01], [0.012, 0.016, 0.012], 8, 6, GK.glow([1, 0.5, 0.15], 14));
    return { muzzle: [0, 0, 0], sightY: 0.05, eject: [0, 0, 0], rh: { p: [0, 0, 0], tilt: 0, axisY: true }, lh: null, len: 0.2, thrown: true };
  },
  // future energy pistol: white shell, glowing cell, emitter ring
  epistol(P, M) {
    const b = P.body, glow = GK.glow([1.0, 0.7, 0.3], 9);
    this.prof(b, [[0.03, 0.0], [0.04, 0.05], [-0.1, 0.055], [-0.19, 0.04], [-0.19, 0.015], [-0.06, 0.0]], 0.032, M.hull, 0, 0.008);
    this.prof(b, [[-0.022, 0.004], [0.03, 0.004], [0.036, -0.03], [0.03, -0.11], [-0.012, -0.11], [-0.022, -0.04]], 0.03, M.hullDark, 0, 0.005);
    for (let i = 0; i < 3; i++) this.ring(b, -0.08 - i * 0.03, 0.03, 0.018, 0.006, glow);
    this.ring(b, -0.19, 0.028, 0.014, 0.004, M.hullDark);
    b.ellipsoid([0, 0.028, -0.195], [0.006, 0.006, 0.004], 8, 6, GK.glow([1, 0.8, 0.5], 20));
    this.trigger(b, -0.04);
    P.mag = new ModelBuilder(); this.rbox(P.mag, -0.006, 0.022, -0.12, -0.03, 0.02, M.hullDark, 0, 0.002); P.mag.box([0, -0.1, 0.01], [0.012, 0.012, 0.01], glow);
    return { muzzle: [0, 0.028, -0.2], sightY: 0.065, sightZ: 0.02, eject: [0, 0, 0], rh: { p: [0, -0.045, 0.004], tilt: 0.2 }, lh: null, len: 0.25, adsDist: 0.3, pistol: true, glowColor: [1.0, 0.7, 0.3] };
  },
  // future rail rifle: two long rails with glowing coils between them, scope
  rail(P, M) {
    const b = P.body, glow = GK.glow([0.55, 0.75, 1.0], 10);
    this.prof(b, [[0.46, -0.1], [0.46, 0.05], [0.12, 0.07], [0.0, 0.07], [-0.1, 0.03], [0.1, 0.0], [0.3, -0.02]], 0.044, M.hull, 0, 0.01);
    for (const s of [-1, 1]) this.box(b, s * 0.018, 0.04, -0.46, 0.006, 0.022, 0.36, M.hullDark);
    for (let i = 0; i < 9; i++) this.box(b, 0, 0.04, -0.14 - i * 0.075, 0.012, 0.016, 0.01, glow);
    this.grip(b, M.hullDark, 0.032);
    this.trigger(b, -0.03);
    this.scope(b, 0.115, 0.06, -0.16, 0.017, M.hullDark);
    for (const z of [0.03, -0.12]) this.box(b, 0, 0.09, z, 0.012, 0.016, 0.01, M.hullDark);
    P.mag = new ModelBuilder(); this.rbox(P.mag, 0.08, 0.18, -0.07, 0.0, 0.03, M.hullDark, 0, 0.004); P.mag.box([0, -0.03, 0.13], [0.016, 0.02, 0.04], glow);
    return { muzzle: [0, 0.04, -0.83], sightY: 0.115, sightZ: 0.06, eject: [0, 0, 0], rh: { p: [0, -0.035, 0.03], tilt: 0.32 }, lh: { p: [0, 0.0, -0.3], under: true }, len: 1.3, adsDist: 0.18, scope: true, glowColor: [0.55, 0.75, 1.0] };
  },
  // future scatter emitter: stubby shell with a wide fluted emitter bell
  scatter(P, M) {
    const b = P.body, glow = GK.glow([0.4, 1.0, 0.7], 10);
    this.prof(b, [[0.4, -0.08], [0.4, 0.06], [0.06, 0.085], [-0.2, 0.08], [-0.22, 0.02], [0.0, 0.0], [0.2, -0.01]], 0.06, M.hull, 0, 0.012);
    this.bar(b, -0.22, -0.36, 0.05, 0.03, 0.05, M.hullDark, 18);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; this.bar(b, -0.3, -0.37, 0.05 + Math.sin(a) * 0.04, 0.006, 0.006, glow, 6, Math.cos(a) * 0.04); }
    this.grip(b, M.hullDark, 0.032);
    this.trigger(b, -0.03);
    b.tube([[0, 0.0, -0.18], [0, -0.08, -0.19]], [0.017, 0.015], 10, M.hullDark);
    P.mag = new ModelBuilder(); this.rbox(P.mag, 0.08, 0.16, -0.06, 0.0, 0.03, M.hullDark, 0, 0.004); P.mag.box([0, -0.03, 0.12], [0.016, 0.02, 0.03], glow);
    return { muzzle: [0, 0.05, -0.37], sightY: 0.11, sightZ: 0.0, eject: [0, 0, 0], rh: { p: [0, -0.035, 0.03], tilt: 0.32 }, lh: { p: [0, -0.055, -0.185], under: true }, len: 0.85, adsDist: 0.24, glowColor: [0.4, 1.0, 0.7] };
  },
});

// ---------------------------------------------------------------- special handling
const _wm1 = V3(), _wm2 = V3(), _wm3 = V3();
const WMore = {
  name: 'wmore', order: 46,
  burns: [], grapple: { active: false, anchor: V3(), mode: 'pull', speed: 0 }, lock: { target: null, t: 0, locked: false, beepT: 0 },
  init() {
    window.WMore = this; if (window.__ashlar) window.__ashlar.WMore = this;
    // projectile meshes for the stone, the javelin and the fire pot
    const st = new ModelBuilder(); st.ellipsoid([0, 0, 0], [0.04, 0.034, 0.038], 10, 8, { layer: LAYER.stone, color: [0.8, 0.78, 0.74], rough: 0.8, metal: 0, uvScale: 1 }); Ballistics.geos.stone = st.geometry();
    const jv = new ModelBuilder(); mbAppend(jv, GK.build('javelin').body, gkMatrix(0, 0, 0.1)); Ballistics.geos.javelin = jv.geometry();
    Ballistics.geos.firepot = GK.build('firepot').body.geometry();
    // special guns fire through their own function
    const fire0 = Weapons._fireGun;
    Weapons._fireGun = function (d, p, eye, look) { if (d.mortar) return WMore._mortar(d, p, eye, look); if (d.flamer) return WMore._flame(d, p, eye, look); if (d.grapple) return WMore._grapple(d, p, eye, look); if (d.proj === 'stone' || d.proj === 'javelin') return WMore._lob(d, p, eye, look); const r = fire0.call(this, d, p, eye, look); if (d.guided) WMore._guide(); return r; };
    // the fire pot bursts into flame instead of a plain blast
    const ex0 = Ballistics._explodeAt;
    Ballistics._explodeAt = function (pr, at) { if (pr.kind === 'firepot') { Explosions.explode(at.clone(), 0.45, pr.src, { weapon: 'Fire Pot', noCarve: true, noDamage: pr.visual, remote: pr.visual }); if (!pr.visual) WMore.burn(at.clone(), 7, 2.6, pr.src); return; } return ex0.call(this, pr, at); };
    // sounds for the new kinds
    const shot0 = WAudio.shot;
    WAudio.shot = function (pos, kind, local) {
      if (!Audio.ready) return;
      if (kind === 'flame') { const g = local ? 0.5 : 0.25; Audio.burst({ buf: 'brown', type: 'lowpass', freq: 600, gain: g, attack: 0.02, decay: 0.12 }); Audio.burst({ buf: 'pink', type: 'bandpass', freq: 1400, q: 0.6, gain: g * 0.4, attack: 0.02, decay: 0.1 }); return; }
      if (kind === 'sling') { Audio.burst({ buf: 'pink', type: 'bandpass', freq: 900, q: 1.2, gain: 0.3, attack: 0.03, decay: 0.12, sweep: 3 }); Audio.tone({ type: 'triangle', freq: 300, end: 120, gain: 0.06, decay: 0.08 }); return; }
      return shot0.call(this, pos, kind, local);
    };
    // soldiers pick a primary from their class alternatives
    const spawn0 = Soldiers.spawn;
    Soldiers.spawn = function (team, cls, pos, o = {}) {
      if (!o.weapon && !o.remote) { const era = o.era || 'ww2', alts = LOADOUT_ALTS[era] && LOADOUT_ALTS[era][cls]; if (alts && alts.length) { const k = alts[Math.floor(Math.random() * alts.length)]; if (WEAPONS[k]) o = Object.assign({}, o, { weapon: k }); } }
      return spawn0.call(this, team, cls, pos, o);
    };
    this._hud();
  },
  // shared kick, flash and sound for the special guns
  _kick(d, p, flash) {
    const W = Weapons, k = d.recoil * (1 - W.aimT * 0.45);
    p.pitch = clamp(p.pitch + k, -1.55, 1.55); W.kick += k * 0.8;
    if (flash) { W.flashT = 0.055; W.flashRoll = Math.random() * 6.28; W.flashScale = 0.8 + Math.random() * 0.5; }
    W.st.fireAnim = 1;
    WAudio.shot(p.eyePos(), d.sound, true);
  },
  // where the crosshair points, out to a range
  _aimPoint(eye, look, range) {
    const h = Game.world.raycast(eye, look, range);
    if (h) return V3(h.px, h.py, h.pz);
    return eye.clone().addScaledVector(look, range);
  },
  // ---- mortar: a high arc onto the aim point
  _mortar(d, p, eye, look) {
    const g = 9.81 * (window.VEH ? VEH.gravityScale : 1);
    const tgt = this._aimPoint(eye, look, 220);
    const dx = tgt.x - eye.x, dz = tgt.z - eye.z;
    let R = Math.max(14, Math.hypot(dx, dz)); const h = tgt.y - eye.y;
    const hx = Math.hypot(dx, dz) > 0.1 ? dx / Math.hypot(dx, dz) : -Math.sin(p.yaw), hz = Math.hypot(dx, dz) > 0.1 ? dz / Math.hypot(dx, dz) : -Math.cos(p.yaw);
    let th = 1.13, v = 0;
    for (let i = 0; i < 6; i++) { const den = 2 * Math.cos(th) ** 2 * (R * Math.tan(th) - h); if (den > 0.5) { v = Math.sqrt(g * R * R / den); break; } th += 0.06; }
    if (!v) v = 30;
    v = clamp(v, 12, 70) * (1 + (Math.random() - 0.5) * 0.02);
    const dir = V3(hx * Math.cos(th), Math.sin(th), hz * Math.cos(th));
    const muzzle = Weapons._muzzleWorld();
    Ballistics.fire({ pos: eye.clone().add(V3(0, 0.3, 0)), dir, speed: v, dmg: d.dmg, kind: 'shell40', src: BX.player, team: 1, weapon: d.key, grav: 1, power: d.power, muzzle });
    this._kick(d, p, true);
    Weapons.shake(0.18);
    Effects.dust(Game.world, eye.clone().addScaledVector(look, 0.8), [0.5, 0.5, 0.48], 5, 0.5);
  },
  // ---- flamethrower: flame particles, cone damage, fires
  _flame(d, p, eye, look) {
    const w = Game.world, muzzle = Weapons._muzzleWorld() || eye.clone().addScaledVector(look, 0.6).add(V3(0, -0.15, 0));
    if (w.getId(Math.floor(muzzle.x), Math.floor(muzzle.y), Math.floor(muzzle.z)) === B.water) { Effects.dust(w, muzzle, [0.8, 0.8, 0.8], 2, 0.2); return; }
    for (let i = 0; i < 3; i++) {
      const dir = Weapons._jitter(look, 0.09), sp = 11 + Math.random() * 5;
      Effects.parts.push({ type: 1, p: muzzle.clone(), v: dir.multiplyScalar(sp).addScaledVector(p.vel, 0.6), s: 0.05 + Math.random() * 0.04, grow: 0.9, c: [18, 6.5 + Math.random() * 3, 1.4], a: 0.9, life: 0.42 + Math.random() * 0.18, age: 0, rot: Math.random() * 6, g: -1.6 });
    }
    if (Math.random() < 0.3) Effects.parts.push({ type: 0, p: muzzle.clone().addScaledVector(look, 5), v: V3((Math.random() - 0.5) * 0.6, 1.2, (Math.random() - 0.5) * 0.6), s: 0.25, grow: 0.9, c: [0.08, 0.07, 0.065], a: 0.35, life: 1.4, age: 0, rot: Math.random() * 6, g: -0.4 });
    // singe what is in the cone (BX.damage never harms civilians)
    Ballistics._refreshTargets();
    for (const t of Ballistics.targets) {
      if (!t.alive() || t.civilian || t.isPlayer || t.team === 1) continue;
      _wm1.set(t.pos.x - eye.x, t.pos.y + (t.height || 1.6) * 0.5 - eye.y, t.pos.z - eye.z);
      const dist = _wm1.length(); if (dist > d.range || dist < 0.01) continue;
      if (_wm1.dot(look) / dist < 0.9) continue;
      if (vRay(w, eye, _wm1.divideScalar(dist), dist - 0.4)) continue;
      const killed = Ballistics.applyDamage(t, d.dmg, BX.player, 'fire', { weapon: d.name, from: eye.clone() });
      if (Math.random() < 0.2) Weapons.hitMarker(killed, false);
    }
    if (window.VEH) for (const v of VEH.list) { if (v.dead || (VEH.seated && VEH.seated.v === v)) continue; _wm2.subVectors(v.pos, eye); const dist = _wm2.length(); if (dist < d.range && _wm2.dot(look) / dist > 0.85) VEH.hit(v, d.dmg * 0.4, v.pos.clone(), BX.player); }
    // light what it touches
    const h = w.raycast(eye, Weapons._jitter(look, 0.08), d.range);
    if (h && Math.random() < 0.35) { Fire.ignite(h.x, h.y, h.z); if (Math.random() < 0.15) this.burn(V3(h.px, h.py, h.pz), 2.5, 1.2, BX.player); }
    this._kick(d, p, true);
  },
  // ---- sling stone and javelin: a projectile with drop
  _lob(d, p, eye, look) {
    const dir = Weapons._jitter(look, Weapons._spread(d, p)); dir.y += d.proj === 'javelin' ? 0.04 : 0.02; dir.normalize();
    Ballistics.fire({ pos: eye.clone().addScaledVector(look, 0.3), dir, speed: d.speed, dmg: d.dmg, kind: d.proj, src: BX.player, team: 1, weapon: d.key, grav: 1, pen: 0, inherit: p.vel });
    this._kick(d, p, false);
  },
  // ---- guided missile: the last rocket fired gets the lock
  _guide() {
    const L = this.lock;
    const pr = Ballistics.active[Ballistics.active.length - 1];
    if (pr && pr.kind === 'rocket' && pr.src === BX.player && L.locked && L.target && !L.target.dead) { pr.homing = L.target; pr.life = 9; }
    L.t = 0; L.locked = false;
  },
  _updateLock(dt) {
    const L = this.lock, d = Weapons.held(), p = Game.player;
    if (!d || !d.guided || !p || p.dead || !window.VEH || Weapons.aimT < 0.5) { L.target = null; L.t = 0; L.locked = false; return; }
    const eye = p.eyePos(), look = p.lookDir();
    let best = null, ba = 0.09;
    for (const v of VEH.list) {
      if (v.dead || (VEH.seated && VEH.seated.v === v)) continue;
      _wm1.set(v.pos.x - eye.x, v.pos.y + 1 - eye.y, v.pos.z - eye.z);
      const dist = _wm1.length(); if (dist > 300 || dist < 8) continue;
      const a = Math.acos(clamp(_wm1.dot(look) / dist, -1, 1));
      if (a < ba && !vRay(Game.world, eye, _wm1.divideScalar(dist), dist - 3)) { ba = a; best = v; }
    }
    if (best !== L.target) { L.target = best; L.t = 0; L.locked = false; }
    if (best) { L.t += dt; L.beepT -= dt; if (L.beepT <= 0) { L.beepT = L.locked ? 0.12 : 0.3; if (Audio.ready) Audio.tone({ freq: L.locked ? 1800 : 1200, gain: 0.04, decay: 0.05 }); } if (L.t > 0.9) L.locked = true; }
  },
  // ---- grapple
  _grapple(d, p, eye, look) {
    const G = this.grapple, w = Game.world;
    const h = w.raycast(eye, look, d.range);
    if (!h) { Weapons.popup('Too far for the grapple'); WAudio.click(); return; }
    G.active = true; G.mode = 'pull'; G.speed = 8;
    G.anchor.set(h.px + h.nx * 0.45, h.py + h.ny * 0.45, h.pz + h.nz * 0.45);
    p.flying = false;
    this._kick(d, p, false);
    Audio.material('metal', 0.6);
  },
  _updateGrapple(dt) {
    const G = this.grapple, p = Game.player;
    if (!G.active) return;
    if (!p || p.dead || (window.VEH && VEH.seated) || Game.state !== 'playing') { G.active = false; return; }
    if (p.keys.has('Space') && G.mode === 'hang' || (p.keys.has('Space') && G.speed > 20)) { G.active = false; p.vel.y = 7; p.vel.x += -Math.sin(p.yaw) * 3; p.vel.z += -Math.cos(p.yaw) * 3; return; }
    const hold = _wm3.set(G.anchor.x, G.anchor.y - 1.5, G.anchor.z);
    const to = _wm2.subVectors(hold, p.pos), dist = to.length();
    p.peakY = null;
    if (G.mode === 'pull') {
      G.speed = Math.min(34, G.speed + dt * 90);
      if (dist < 0.6) { G.mode = 'hang'; p.vel.set(0, 0, 0); Audio.material('metal', 0.4); }
      else { p.vel.copy(to.divideScalar(dist)).multiplyScalar(Math.min(G.speed, dist / Math.max(dt, 1e-3))); p.onGround = false; }
      // stuck against something on the way: hang where we are
      if ((G.lastD !== undefined && G.lastD - dist < G.speed * dt * 0.05 && G.speed > 20)) { G.mode = 'hang'; G.hold = p.pos.clone(); }
      G.lastD = dist;
    } else {
      if (!G.hold) G.hold = p.pos.clone();
      if (dist < 0.8) G.hold.copy(hold);
      p.pos.copy(G.hold); p.vel.set(0, 0, 0); p.onGround = true;
    }
    if (!G.active || G.mode === 'pull') G.hold = null;
  },
  // ---- burning patches (flamethrower splashes and fire pots)
  burn(pos, seconds, radius, src) {
    this.burns.push({ pos, t: 0, life: seconds, r: radius, src, hitT: 0 });
    if (this.burns.length > 24) this.burns.shift();
    // light flammable blocks around it
    const w = Game.world, R = Math.ceil(radius);
    for (let dx = -R; dx <= R; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -R; dz <= R; dz++) if (dx * dx + dz * dz <= radius * radius && Math.random() < 0.5) Fire.ignite(Math.floor(pos.x) + dx, Math.floor(pos.y) + dy, Math.floor(pos.z) + dz);
  },
  fixed(dt) {
    // guided missiles steer toward their target
    for (const pr of Ballistics.active) {
      if (!pr.active || !pr.homing) continue;
      const t = pr.homing; if (t.dead) { pr.homing = null; continue; }
      const want = _wm1.set(t.pos.x - pr.pos.x, t.pos.y + 1.0 - pr.pos.y, t.pos.z - pr.pos.z).normalize();
      const sp = Math.max(40, pr.vel.length());
      pr.dir.lerp(want, 1 - Math.exp(-dt * 3.2)).normalize();
      pr.vel.copy(pr.dir).multiplyScalar(Math.min(sp, 120));
    }
    for (let i = this.burns.length - 1; i >= 0; i--) {
      const b = this.burns[i]; b.t += dt; b.hitT -= dt;
      if (b.t > b.life) { this.burns.splice(i, 1); continue; }
      if (b.hitT <= 0) {
        b.hitT = 0.5;
        Ballistics._refreshTargets();
        for (const t of Ballistics.targets) { if (!t.alive() || t.civilian) continue; const dx = t.pos.x - b.pos.x, dz = t.pos.z - b.pos.z; if (dx * dx + dz * dz < b.r * b.r && Math.abs(t.pos.y - b.pos.y) < 2) BX.damage(t, t.isPlayer ? 1 : 9, b.src || null, 'fire', { weapon: 'fire' }); }
      }
    }
  },
  update(dt) {
    this._updateGrapple(dt);
    this._updateLock(dt);
    this._updateHud();
  },
  particles(push, dt, t, cam) {
    // flames dancing on burning patches
    for (const b of this.burns) {
      const k = 1 - b.t / b.life, n = Math.ceil(10 * b.r * k);
      for (let i = 0; i < n; i++) {
        const a = rand01(i, Math.floor(b.pos.x), Math.floor(b.pos.z), 11) * 6.283, r = Math.sqrt(rand01(i, 3, Math.floor(b.pos.z), 12)) * b.r;
        const ph = (t * (1.4 + rand01(i, 5, 1, 13)) + rand01(i, 7, 2, 14)) % 1;
        push(1, b.pos.x + Math.cos(a) * r, b.pos.y + 0.05 + ph * 0.9 * k, b.pos.z + Math.sin(a) * r, (0.06 + 0.05 * (1 - ph)) * k + 0.02, 16, 5.5, 1.1, (1 - ph) * Math.min(1, ph * 6), 0, 1, i);
      }
    }
    // the grapple cable
    const G = this.grapple, p = Game.player;
    if (G.active && p) {
      const a = p.eyePos(); a.y -= 0.35; a.x += Math.cos(p.yaw) * 0.2; a.z -= Math.sin(p.yaw) * 0.2;
      const L = a.distanceTo(G.anchor), n = Math.min(160, Math.ceil(L / 0.22));
      for (let i = 1; i <= n; i++) { const f = i / n; push(0, lerp(a.x, G.anchor.x, f), lerp(a.y, G.anchor.y, f) - Math.sin(f * Math.PI) * (G.mode === 'hang' ? 0.03 : 0.1), lerp(a.z, G.anchor.z, f), 0.018, 0.12, 0.12, 0.12, 0.9, 0, 1, i); }
    }
  },
  lights(list) { for (const b of this.burns) if (list.length < 40) list.push({ x: b.pos.x, y: b.pos.y + 0.6, z: b.pos.z, color: [1, 0.5, 0.18], power: 3 * (1 - b.t / b.life), radius: 7, type: 1 }); },
  // ---- HUD: mortar range, missile lock
  _hud() {
    const css = document.createElement('style');
    css.textContent = `
.bxw2 { position: absolute; left: 50%; top: calc(50% + 34px); transform: translateX(-50%); font-size: 13px; color: #eef0ec; text-shadow: 0 1px 3px #000; display: none; text-align: center; font-variant-numeric: tabular-nums; }
.bxw2-lock { position: absolute; left: 50%; top: 50%; width: 64px; height: 64px; margin: -32px; border: 2px solid rgba(255,220,140,.8); border-radius: 6px; display: none; transition: transform .15s; }
.bxw2-lock.on { border-color: #ff6a4a; transform: scale(.7); }
`;
    document.head.appendChild(css);
    this.el = BX.hud.panel('bxw2'); this.el.className = 'bxw2';
    this.lockEl = BX.hud.panel('bxw2-lock'); this.lockEl.className = 'bxw2-lock';
  },
  _updateHud() {
    const d = Weapons.held(), p = Game.player;
    let txt = '';
    if (d && p && !p.dead && Game.state === 'playing') {
      if (d.mortar) { const t = this._aimPoint(p.eyePos(), p.lookDir(), 220); txt = 'Range ' + Math.round(Math.hypot(t.x - p.pos.x, t.z - p.pos.z)) + ' m'; }
      else if (d.guided) txt = this.lock.locked ? 'Locked: ' + ((this.lock.target.def && this.lock.target.def.name) || 'vehicle') : this.lock.target ? 'Locking' : Weapons.aimT > 0.5 ? 'Aim at a vehicle to lock' : 'Right click to aim';
      else if (d.grapple) txt = this.grapple.active ? (this.grapple.mode === 'hang' ? 'Space to let go' : '') : '';
    }
    if (txt !== this._txt) { this._txt = txt; this.el.textContent = txt; this.el.style.display = txt ? 'block' : 'none'; }
    const lk = !!(d && d.guided && this.lock.target);
    this.lockEl.style.display = lk ? 'block' : 'none';
    this.lockEl.classList.toggle('on', lk && this.lock.locked);
  },
};
BX.register(WMore);
