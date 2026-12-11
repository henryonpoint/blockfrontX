// ================================================================ BX: areas at run time
/*
  Areas API (window.Areas, also window.__ashlar.Areas)
    Areas.current()            id of the area the camera is in ('heartlands', 'harbor', 'ironcoast', 'atoll',
                               'dynasty', 'frostspire', or 'moon' on the Moon world)
    Areas.at(x, z)             { id, name, era, w, def } for a world position (w: 0..1 strength of the area there)
    Areas.list()               the area table (AREA_DEFS with seeded centres): { id, name, era, x, z, radius, ... }
    Areas.def(id)              one entry of that table
    Areas.travel(id)           fast travel: to another area of the continent, or to and from the Moon (a new World
                               built with the moon generator). Returns a promise that resolves true when you arrive.
    Areas.spawnFor(gen, id)    open ground inside an area [x, z] (Game.findSpawn uses it)
    Areas.gravity              1 on Earth, AREA.moon.gravity on the Moon (player, drops and falling blocks use it)
    Areas.isMoon               true while the Moon world is loaded
    Areas.onEnter(fn)          fn(id, prevId) whenever the camera enters a new area
    Areas.fleetAnchors(id)     anchor points kept clear for drivable ships: [{ kind, x, z, y, yaw, dir, depth }]
                               (kind 'battleship', 'carrier', 'destroyer', 'transport', 'landingcraft', 'boat')
    Areas.seaLane(id)          four world corners [x, z] of the deep water lane kept clear for ships, or null
    Areas.battleSpaces(id)     designed Conquest grounds: [{ name, center, bases: [[x, z] x2], points: [[x, z] x5] }]
    Areas.battleHere()         the designed ground the player stands in (within 150 m of its centre, chunks loaded)
    Areas.battleAt(k, match)   travel to ground k of the current area, wait for it to load, start a battle there
  A battle started inside a designed ground (Battle.start, the battle cheat, a conquest session) uses its bases and
  points instead of the generic line through the player; anywhere else Battle places them as before.
  Game.session = { area, match, world }  match: 'sandbox' | 'conquest' | 'tdm' | 'buildbattle'; world: 'earth' | 'moon'
  Each area applies its weather default, fog density and colour grade smoothly as you cross its border.
*/
const AREA_BLURBS = {
  heartlands: { era: 'Frontier', blurb: 'Forests, meadows, rivers and caves. Your homestead and the road to everywhere else.' },
  harbor: { era: 'Modern', blurb: 'A coastal city of glass towers, an elevated highway, a canal and a container port.' },
  ironcoast: { era: '1944', blurb: 'A long landing beach under bunkered bluffs, hedgerow farmland and a ruined old town.' },
  atoll: { era: '1943', blurb: 'A jungle island with a volcano and a waterfall, landing beaches, a fortified airfield and harbor, a lagoon village, and warships off shore.' },
  dynasty: { era: 'Ancient', blurb: 'A walled city on a great river: palace, market and docks, an avenue of lions to the rising pyramid, temples, oases and a granite quarry.' },
  frostspire: { era: 'Cold War', blurb: 'A snowbound pass and its village, a great dam, an upland airstrip, a ski run, a frozen lake, a radar summit and a castle on the peak.' },
  moon: { era: 'Future', blurb: 'Selene Base under a black sky: domes, landing pads, a helium mine, and the Earth overhead.' },
};

const Areas = {
  name: 'areas', order: 20,
  gravity: 1, isMoon: false, travelling: false,
  _cur: 'heartlands', _pending: null, _pendingT: 0, _enter: [], _look: { w: 0, id: 'heartlands', fog: 1, tint: [1, 1, 1], sat: 1, contrast: 1 }, _fogMul: 1, _bannerT: 0,

  init() {
    window.Areas = this;
    if (window.__ashlar) window.__ashlar.Areas = this;
    if (!Game.session) Game.session = { area: 'heartlands', match: 'sandbox', world: 'earth' };
    // the lighting pass draws the Moon sky (uniforms added before its shader first compiles)
    const lu = Pipeline.lightPass.u;
    lu.uMoonSky = U.uMoonSky; lu.uEarthDir = U.uEarthDir;
    // wrap ASHLAR's environment and weather so areas can tint them without touching their code
    const self = this, env = Game.applyEnvironment, weather = Game.updateWeather;
    Game.applyEnvironment = function (dt, snap) {
      if (self._fogMul > 0) U.uFogDensity.value /= self._fogMul;
      env.call(this, dt, snap);
      self._afterEnvironment(dt, snap);
    };
    Game.updateWeather = function (dt) {
      if (self.isMoon) { const w = this.weather; w.cover = 0; w.rain = 0; w.snow = 0; w.storm = 0; w.wet = 0; w.puddle = 0; w.snowCover = 0; w.wind = 0; return; }
      weather.call(this, dt);
    };
    if (typeof Creatures !== 'undefined' && Creatures.trySpawn) { const ts = Creatures.trySpawn; Creatures.trySpawn = function (...a) { if (self.isMoon) return; return ts.apply(this, a); }; }
    if (typeof VEH !== 'undefined') VEH.onReachOrbit = () => { this.travel(this.isMoon ? 'heartlands' : 'moon'); };
    this._buildBanner();
    this._titleView();
    this._wrapBattle();
  },
  // the live title view looks across the great river at the pyramid in the evening light
  _titleView() {
    try {
      const g = new WorldGen(TITLE_VIEW.seed, {});
      const d = g.areaDefs().find((a) => a.id === 'dynasty');
      const w = (u, v) => [d.x + u * d.dirX - v * d.dirZ, d.z + u * d.dirZ + v * d.dirX];
      const [cx, cz] = w(96, 92), [tx, tz] = w(-140, -30);
      const cy = Math.max(SEA + 2, g.column(cx, cz, {}).h) + 15;
      const dx = tx - cx, dz = tz - cz;
      TITLE_VIEW.pos = [cx, cy, cz];
      TITLE_VIEW.yaw = Math.atan2(-dx, -dz);
      TITLE_VIEW.pitch = Math.atan2(SEA + 26 - cy, Math.hypot(dx, dz));
      TITLE_VIEW.time = 17.25;
    } catch (e) { console.error('title view', e); }
  },

  // ---------------------------------------------------------------- queries
  current() { return this._cur; },
  at(x, z) {
    const g = Game.world && Game.world.gen;
    if (!g || !g.areaInfo) return { id: 'heartlands', name: 'The Heartlands', era: 'Frontier', w: 1, def: null };
    return g.areaInfo(Math.floor(x), Math.floor(z));
  },
  list() { const g = Game.world && Game.world.gen; return g && g.areaDefs ? g.areaDefs() : []; },
  def(id) { return this.list().find((a) => a.id === id) || null; },
  blurb(id) { return AREA_BLURBS[id] || { era: '', blurb: '' }; },
  fleetAnchors(id = 'atoll') { const g = Game.world && Game.world.gen; return g && g.areaFleetAnchors && !this.isMoon ? g.areaFleetAnchors(id) : []; },
  seaLane(id = 'atoll') { const g = Game.world && Game.world.gen; return g && g.areaSeaLane && !this.isMoon ? g.areaSeaLane(id) : null; },
  battleSpaces(id) { const g = Game.world && Game.world.gen; if (!g || !g.areaBattles || this.isMoon) return []; try { return g.areaBattles(id || this.current()); } catch (e) { return []; } },
  battleHere() {
    const p = Game.player, w = Game.world; if (!p || !w) return null;
    let best = null, bd = 150;
    for (const b of this.battleSpaces(this.current())) { const d = Math.hypot(b.center[0] - p.pos.x, b.center[1] - p.pos.z); if (d < bd) { bd = d; best = b; } }
    if (!best) return null;
    for (const q of [...best.bases, ...best.points]) if (!w.isLoaded(Math.floor(q[0]), Math.floor(q[1]))) return null;
    return best;
  },
  async battleAt(k = 0, match = 'conquest') {
    const b = this.battleSpaces(this.current())[k], p = Game.player, w = Game.world;
    if (!b || !p || !w) return false;
    p.pos.copy(Game.safeStand(Math.floor(b.center[0]), Math.floor(b.center[1]))); p.vel.set(0, 0, 0);
    for (let i = 0; i < 400; i++) {
      if ([...b.bases, ...b.points].every((q) => w.isLoaded(Math.floor(q[0]), Math.floor(q[1])))) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    p.pos.copy(Game.safeStand(Math.floor(b.center[0]), Math.floor(b.center[1])));
    return Battle.start(match);
  },
  // Battle.start inside a designed ground: lay the line between its bases, then move the flags to its points
  _wrapBattle() {
    if (typeof Battle === 'undefined' || Battle._areaWrap) return;
    const start0 = Battle.start, self = this;
    Battle._areaWrap = true;
    Battle.start = function (match = 'conquest', o = {}) {
      const b = o.yaw === undefined && !o.noLayout ? self.battleHere() : null;
      if (!b) return start0.call(this, match, o);
      const p = Game.player, keep = p.pos.clone();
      const [b1, b2] = b.bases, fx = b2[0] - b1[0], fz = b2[1] - b1[1], L = Math.hypot(fx, fz);
      p.pos.set(b.center[0], keep.y, b.center[1]);
      let ok;
      try { ok = start0.call(this, match, Object.assign({}, o, { yaw: Math.atan2(-fx / L, -fz / L), distance: L / 2 })); } finally { p.pos.copy(keep); }
      if (!ok || !this.active) return ok;
      if (match === 'conquest') {
        const pts = this.points.filter((q) => !q.hidden), m = b.points.length;
        pts.forEach((pt, i) => {
          const q = b.points[pts.length === 1 ? (m >> 1) : Math.round(i * (m - 1) / (pts.length - 1))];
          const pos = this.ground(q[0], q[1]);
          if (pt.flag) this._removeFlag(pt.flag);
          pt.pos = pos; pt.flag = this._flag(pos, pt.owner, false);
        });
      }
      this.ground0 = b.name;
      if (window.BX && BX.hud) BX.hud.message('Battlefield: ' + b.name, { color: '#e8e0c0', time: 5 });
      return ok;
    };
    if (typeof CheatRegistry !== 'undefined' && CheatRegistry.add) CheatRegistry.add('battlefield', 'Fight on a designed ground of this area: battlefield [number] [conquest|tdm]', (args) => {
      const list = self.battleSpaces(self.current());
      if (!list.length) return 'No designed battlefields here';
      const k = Math.max(0, Math.min(list.length - 1, (parseInt(args[0], 10) || 1) - 1));
      self.battleAt(k, args[1] === 'tdm' ? 'tdm' : 'conquest');
      return 'Heading to ' + list[k].name + ' (' + list.map((q, i) => (i + 1) + ' ' + q.name).join(', ') + ')';
    });
  },
  spawnFor(gen, id) { return gen && gen.areaSpawnSearch ? gen.areaSpawnSearch(id) : null; },
  onEnter(fn) { this._enter.push(fn); },

  // ---------------------------------------------------------------- travel
  async travel(id) {
    const G = Game, p = G.player;
    if (!p || !G.world || this.travelling || !AREA_BLURBS[id]) return false;
    this.travelling = true;
    try {
      if (typeof VEH !== 'undefined' && VEH.seated) VEH.exit(true);
      const toMoon = id === 'moon', fromMoon = !!G.world.gen.isMoon;
      const name = (this.def(id) || { name: id }).name;
      G.releaseMouse(); G.state = 'loading'; UI.showBusy('Travelling to ' + name);
      await sleep(30);
      if (toMoon !== fromMoon) {
        const keep = p, seed = G.world.seed;
        G.createWorld(seed, toMoon ? { world: 'moon' } : undefined);
        G.player = keep;
        this._syncWorld();
      }
      let s = id === 'heartlands' ? null : this.spawnFor(G.world.gen, id);
      if (!s) s = G.findSpawn(G.world.gen);
      await G.enterWorld(s);
      p.pos.copy(G.safeStand(s[0], s[1])); p.vel.set(0, 0, 0);
      if (toMoon !== fromMoon) p.spawn.copy(p.pos);
      p.peakY = null;
      G.session.area = id; G.session.world = toMoon ? 'moon' : 'earth';
      if (toMoon && !fromMoon) G.time = 8.2;
      Pipeline.dirtyHistory = true;
      G.begin();
      this._cur = ''; this._pending = null;
      return true;
    } catch (e) {
      console.error('travel', e); window.__lastError = String(e.stack || e);
      if (G.player) G.begin();
      return false;
    } finally { this.travelling = false; }
  },

  // ---------------------------------------------------------------- per frame
  _syncWorld() {
    if (Game.world !== this._world) { this._world = Game.world; this._cur = ''; this._pending = null; }
    const moon = !!(Game.world && Game.world.gen && Game.world.gen.isMoon);
    if (moon !== this.isMoon || Sky.moon !== moon) {
      this.isMoon = moon;
      Sky.setMoon(moon);
      Pipeline.dirtyHistory = true;
    }
    const a = moon ? this.def('moon') : null;
    this.gravity = moon ? (a && a.gravity) || 0.17 : 1;
  },
  update(dt) {
    if (!Game.world) return;
    this._syncWorld();
    if (Game.state === 'title' || Game.state === 'loading') { this._banner(dt); return; }
    const cam = Pipeline.camera.position;
    const info = this.at(cam.x, cam.z);
    const id = info.id;
    // a new area counts once you have been inside it for a moment (no flicker on the border)
    if (id !== this._cur) {
      if (this._pending !== id) { this._pending = id; this._pendingT = 0; }
      this._pendingT += dt;
      if (this._pendingT > (this._cur ? 0.8 : 0)) this._entered(id, info);
    } else this._pending = null;
    // Harbor City at night: the rain comes in over the towers (wet streets under the lit windows)
    const night = U.uNight.value;
    if (this._cur === 'harbor' && night > 0.6 && !this._harborNight && !this.isMoon) {
      this._harborNight = true;
      if (Game.weather.kind === 'clear' || Game.weather.kind === 'cloudy') Game.setWeather(Math.random() < 0.3 ? 'storm' : 'rain', false);
    } else if (night < 0.2) this._harborNight = false;
    // ASHLAR's biome titles stay quiet inside the areas, which carry their own names
    // (also near an area border, while the area banner shows, and in battles, so the two titles never overlap)
    // (UI is a module constant: it is never on window, so it must not be tested as window.UI)
    if ((id !== 'heartlands' || this.isMoon || info.w > 0.05 || this._bannerT > 0 || (window.Battle && Battle.active))) { UI.lastBiome = Game.biome; UI.biomePending = 0; if (UI.biomeT > 0 && (this.isMoon || this._bannerT > 0)) UI.biomeT = 0; }
    this._banner(dt);
  },
  _entered(id, info) {
    const prev = this._cur;
    this._cur = id; this._pending = null;
    if (Game.session) Game.session.area = id;
    const def = info.def || this.def(id);
    if (prev || id !== 'heartlands') this._showBanner(info.name, (AREA_BLURBS[id] || {}).era || info.era || '');
    // each area brings its own weather
    if (def && Game.player && !this.isMoon) {
      const night = U.uNight.value > 0.5;
      let wk = def.weather === 'snow' ? 'rain' : def.weather === 'none' ? 'clear' : def.weather;
      if (id === 'harbor' && night) wk = 'rain';
      if (id === 'dynasty') wk = 'clear';
      if (WEATHER[wk] && Game.weather.kind !== wk && (prev || wk !== 'clear')) Game.setWeather(wk, !prev);
    }
    // arriving in an area, you face its landmark
    if (!prev && Game.player && Game.world.gen.areaLookPoint) {
      const t = Game.world.gen.areaLookPoint(id), p = Game.player;
      if (t) { p.yaw = p.camYaw = Math.atan2(-(t[0] - p.pos.x), -(t[1] - p.pos.z)); p.pitch = p.camPitch = 0.02; }
    }
    // arriving on the Moon, you look up at the Earth
    if (id === 'moon' && !prev && Game.player) { const p = Game.player; p.yaw = p.camYaw = Math.atan2(-EARTH_DIR.x, -EARTH_DIR.z); p.pitch = p.camPitch = 0.22; }
    for (const fn of this._enter) { try { fn(id, prev); } catch (e) { console.error(e); } }
  },
  // runs right after ASHLAR's applyEnvironment: area fog and grade on top of the hour and the weather
  _afterEnvironment(dt, snap) {
    const L = this._look, cam = Pipeline.camera.position;
    const info = Game.world ? this.at(cam.x, cam.z) : null;
    const def = info && info.def;
    const tw = !info || info.id === 'heartlands' ? 0 : sstep(0.5, 0.9, info.w);
    const k = snap ? 1 : 1 - Math.exp(-dt * 0.7);
    // fade the old area's look out before the new one fades in
    if (def && info.id !== L.id && tw > 0) { if (L.w < 0.02 || snap) L.id = info.id; }
    const target = def && info.id === L.id ? tw : 0;
    L.w = lerp(L.w, target, k);
    const D = this.def(L.id);
    const w = D ? L.w : 0;
    const fog = D ? lerp(1, D.fog.density, w) : 1;
    const tint = D ? D.grade.tint : [1, 1, 1];
    const G = Pipeline.grade;
    G.tint.set(G.tint.x * lerp(1, tint[0], w), G.tint.y * lerp(1, tint[1], w), G.tint.z * lerp(1, tint[2], w));
    if (D) { G.sat *= lerp(1, D.grade.sat, w); G.contrast *= lerp(1, D.grade.contrast, w); }
    // golden hour lingers over the Sun Dynasty; the heat shimmers in the haze
    if (D && L.id === 'dynasty') { U.uHaze.value *= lerp(1, 1.5, w); }
    if (D && L.id === 'frostspire') { G.expComp *= lerp(1, 0.94, w); }
    U.uFogDensity.value *= fog;
    this._fogMul = fog;
    U.uCloudDensity.value = this.isMoon ? 0 : 1;
    if (this.isMoon) {
      // vacuum: no fog, no haze, no volumetric light, hard contrast
      U.uFogDensity.value = 0; this._fogMul = 1; U.uHaze.value = 0; U.uCloudCover.value = 0;
      const v = Pipeline.volPass.u;
      v.uVolDensity.value = 0; v.uForestHaze.value = 0; v.uGlow.value = 0; v.uCaveHaze.value = 0;
      // a camera on the Moon is set like one in full sun on Earth ("sunny sixteen"): the meter, which sees mostly black
      // sky, may only fine tune around the Heartlands daylight exposure, so the regolith reads bright grey and is never
      // blown out or sunk into darkness. At night (earthshine) the range opens so the ground stays dimly readable.
      // Keep bloom small so the bright ground does not wash a glow over the black sky.
      G.tint.set(1, 1, 1.01); G.sat = 0.92; G.contrast = 1.1; G.bloom = 0.01;
      G.expComp = 1; G.lift.set(0, 0, 0);
      const n = U.uNight.value, a = Pipeline.adaptPass.u;
      a.uMinExp.value = 0.62; a.uMaxExp.value = lerp(0.95, 9, n);
      this._moonExp = true;
    } else if (this._moonExp) {
      const a = Pipeline.adaptPass.u; a.uMinExp.value = 0.05; a.uMaxExp.value = 12.5; this._moonExp = false;
    }
  },

  // ---------------------------------------------------------------- the area name banner
  _buildBanner() {
    const p = this.bannerEl = BX.hud.panel('bx-area-banner');
    p.style.cssText = 'position:absolute;left:50%;top:12%;transform:translateX(-50%);text-align:center;pointer-events:none;opacity:0;transition:none;color:#f4efe4;text-shadow:0 2px 18px rgba(0,0,0,.55),0 1px 3px rgba(0,0,0,.5);font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;';
    this.bannerEra = el('div', null, p); this.bannerEra.style.cssText = 'font-size:14px;letter-spacing:.32em;text-transform:uppercase;opacity:.82;margin-bottom:8px;font-weight:500;';
    this.bannerName = el('div', null, p); this.bannerName.style.cssText = 'font-size:44px;font-weight:300;letter-spacing:.04em;line-height:1.1;white-space:nowrap;';
    const rule = el('div', null, p); rule.style.cssText = 'width:120px;height:1px;margin:14px auto 0;background:linear-gradient(90deg,transparent,rgba(244,239,228,.8),transparent);';
  },
  _showBanner(name, era) {
    if (!this.bannerEl) return;
    this.bannerName.textContent = name; this.bannerEra.textContent = name.includes(era) ? '' : era;
    this._bannerT = 5.2;

  },
  _banner(dt) {
    if (!this.bannerEl) return;
    this._bannerT = Math.max(0, this._bannerT - dt);
    const t = this._bannerT, a = t <= 0 ? 0 : Math.min(1, (5.2 - t) / 0.9, t / 1.4);
    const hide = Game.state !== 'playing' && Game.state !== 'screen';
    // in a battle the score panel (and in Build and Battle the build panel) own the top of the screen: the banner
    // shrinks and tucks in under them, well above the crosshair
    const bb = window.BuildBattle && BuildBattle.active && BuildBattle.phase === 'build';
    const top = window.Battle && Battle.active ? (bb ? '204px' : '118px') : '12%', sc = window.Battle && Battle.active ? (bb ? 0.5 : 0.62) : 1;
    if (top !== this._bannerTop) { this._bannerTop = top; this._bannerSc = sc; this.bannerEl.style.top = top; this.bannerEl.style.transformOrigin = '50% 0'; this._bannerOp = null; }
    const op = hide ? '0' : a.toFixed(3);
    if (op === this._bannerOp) return; // nothing to restyle while the banner is hidden or still
    this._bannerOp = op;
    this.bannerEl.style.opacity = op;
    this.bannerEl.style.transform = `translateX(-50%) translateY(${((1 - a) * -6).toFixed(1)}px) scale(${this._bannerSc || 1})`;
  },
};
BX.register(Areas);
