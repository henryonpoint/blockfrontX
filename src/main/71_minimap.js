// ================================================================ BX: minimap and world map
/*
  Minimap (window.Minimap): a small rounded map in the top right corner.
    Comma toggles it. Settings: Minimap (on/off), Minimap rotates with you (north up when off).
    It is drawn from the loaded chunks: each chunk is coloured once into a 16 by 16 canvas from its top blocks (and
    redrawn when the chunk is remeshed), then the visible chunks are composed into the map four times a second.
    Markers: the player, squadmates and allies, enemies a soldier could spot (close and in the line of sight),
    other online players with names, control points in team colours, vehicles, the area name and a compass.
  WorldMap (window.WorldMap): K opens a full screen map of the continent (or the Moon). Mouse wheel zooms, drag pans.
    Tiles are made by the worker pool from the generator (colour and height), cached by level, drawn coarse first.
    Shows the areas with names, the player, online players, battle points. In creative or when cheats are allowed,
    click an area name to travel there (Areas.travel), or double click the map to teleport (Cheats.teleport).
*/
const MAP_PREFS_KEY = 'bx.minimap';
const MapPrefs = { on: true, rotate: true };
try { Object.assign(MapPrefs, JSON.parse(localStorage.getItem(MAP_PREFS_KEY) || '{}')); } catch (e) { /* storage unavailable */ }
function saveMapPrefs() { try { localStorage.setItem(MAP_PREFS_KEY, JSON.stringify(MapPrefs)); } catch (e) { /* ignore */ } }
const MAP_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const MAP_TEAM = { 0: '#e8e4d8', 1: '#7fb2e6', 2: '#e69a6a' };

// block top colours (sRGB 0..255), one entry per block id, built once from the baked material averages
const MapColors = {
  table: null,
  build() {
    const t = this.table = new Uint8Array(256 * 3);
    for (const b of BLOCKS) {
      const lay = b.layers[0], a = Materials.avg && Materials.avg[lay];
      let c = a ? [a[0], a[1], a[2]] : [128, 128, 128];
      if (b.tint === 1) c = [c[0] * 0.62, c[1] * 0.86, c[2] * 0.48];
      else if (b.tint === 2 || b.kind === 'leaves') c = [c[0] * 0.55, c[1] * 0.75, c[2] * 0.45];
      if (b.id === B.water) c = [42, 92, 112];
      if (b.id === B.lava) c = [230, 110, 30];
      t[b.id * 3] = Math.min(255, c[0]); t[b.id * 3 + 1] = Math.min(255, c[1]); t[b.id * 3 + 2] = Math.min(255, c[2]);
    }
  },
};

const Minimap = {
  name: 'minimap', order: 85,
  size: 196, range: 118, t: 0, cache: new Map(), queue: [], world: null, img: null, imgData: null,
  init() {
    window.Minimap = this; window.WorldMap = WorldMap; window.MapPrefs = MapPrefs;
    const wrap = this.el = BX.hud.panel('bx-minimap');
    wrap.style.cssText = `position:absolute;right:14px;top:14px;width:${this.size}px;pointer-events:none;font-family:${MAP_FONT};color:#eef0ec;`;
    const frame = this.frame = document.createElement('div');
    frame.style.cssText = `position:relative;width:${this.size}px;height:${this.size}px;border-radius:50%;overflow:hidden;background:rgba(10,14,18,.55);border:2px solid rgba(255,255,255,.22);box-shadow:0 6px 24px rgba(0,0,0,.35);backdrop-filter:blur(6px);`;
    wrap.appendChild(frame);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = Math.round(this.size * dpr);
    this.cv.style.cssText = `width:${this.size}px;height:${this.size}px;display:block;`;
    frame.appendChild(this.cv);
    this.ctx = this.cv.getContext('2d');
    this.label = document.createElement('div');
    this.label.style.cssText = 'margin-top:6px;text-align:center;font-size:13px;font-weight:500;letter-spacing:.02em;text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    wrap.appendChild(this.label);
    this.imgData = new ImageData(16, 16);
    addEventListener('keydown', (e) => {
      if (e.repeat || !Game.player || (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA'))) return;
      if (e.code === 'Comma' && Game.state === 'playing') { this.setOn(!MapPrefs.on); UI.toast(MapPrefs.on ? 'Minimap on (Comma)' : 'Minimap off (Comma)', 1.6); }
      else if (e.code === 'KeyK' && (Game.state === 'playing' || (Game.state === 'screen' && UI.screen === 'worldmap'))) { if (UI.screen === 'worldmap') WorldMap.close(); else WorldMap.open(); e.preventDefault(); }
    });
    this._layout();
  },
  setOn(v) { MapPrefs.on = !!v; saveMapPrefs(); this._layout(); },
  setRotate(v) { MapPrefs.rotate = !!v; saveMapPrefs(); },
  // keep the kill feed and other right side panels clear of the map
  _layout() {
    const vis = MapPrefs.on;
    this.el.style.display = vis ? 'block' : 'none';
    const k = BX.hud.kills; if (k) k.style.top = vis ? (this.size + 48) + 'px' : '';
    const gw = document.querySelector('.bxgw'); if (gw) gw.style.top = vis ? (this.size + 140) + 'px' : '';
  },
  update(dt) {
    const G = Game, p = G.player;
    const show = MapPrefs.on && p && G.world && (G.state === 'playing' || G.state === 'dead' || G.state === 'screen') && !G.hideHud && UI.screen !== 'worldmap';
    this.el.style.display = show ? 'block' : 'none';
    if (!show) return;
    // touch: sit under the touch chips, and a tap on the map opens the world map
    const touch = !!(window.Touch && Touch.active);
    if (touch !== this._touch) {
      this._touch = touch;
      this.el.style.top = touch ? 'calc(3.2vmin + 6.5vmin)' : '14px';
      this.frame.style.pointerEvents = touch ? 'auto' : 'none';
      if (touch && !this._tapBound) { this._tapBound = true; this.frame.addEventListener('click', () => { if (this._touch && Game.state === 'playing') WorldMap.open(); }); }
    }
    if (!MapColors.table) MapColors.build();
    if (this.world !== G.world) { this.world = G.world; this.cache.clear(); }
    // four times a second: colour a few new or changed chunks (nearest first), then compose the map
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25;
    this._bake(8);
    this._draw();
  },
  _bake(budget) {
    const w = this.world, p = Game.player, ccx = Math.floor(p.pos.x) >> 4, ccz = Math.floor(p.pos.z) >> 4, R = Math.ceil(this.range / 16) + 1;
    let done = 0;
    for (let r = 0; r <= R && done < budget; r++) for (let dz = -r; dz <= r && done < budget; dz++) for (let dx = -r; dx <= r && done < budget; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const c = w.chunk(ccx + dx, ccz + dz);
      if (!c || !c.meshed || !c.heightmap) continue;
      let e = this.cache.get(c.key);
      if (e && e.ver === c.version) continue;
      if (!e) { const cv = document.createElement('canvas'); cv.width = cv.height = 16; e = { cv, ctx: cv.getContext('2d'), ver: -1, cx: c.cx, cz: c.cz }; this.cache.set(c.key, e); }
      this._paintChunk(c, e); done++;
    }
    // forget far chunks
    if (this.cache.size > 1400) for (const [k, e] of this.cache) if (Math.abs(e.cx - ccx) > R + 6 || Math.abs(e.cz - ccz) > R + 6) this.cache.delete(k);
  },
  _paintChunk(c, e) {
    const d = this.imgData.data, hm = c.heightmap, T = MapColors.table, bl = c.blocks;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const i = z * 16 + x, top = hm[i], y = Math.max(1, Math.floor(top - 0.01));
      const id = bl ? bl[bidx(x, y, z)] & 255 : 0;
      const hW = x > 0 ? hm[i - 1] : top, hN = z > 0 ? hm[i - 16] : top;
      let sh = 1 + ((top - hW) + (top - hN)) * 0.07 + (top - SEA - 20) * 0.0025;
      if (id === B.water) sh = 1;
      sh = sh < 0.6 ? 0.6 : sh > 1.35 ? 1.35 : sh;
      const o = i * 4;
      d[o] = T[id * 3] * sh; d[o + 1] = T[id * 3 + 1] * sh; d[o + 2] = T[id * 3 + 2] * sh; d[o + 3] = 255;
    }
    e.ctx.putImageData(this.imgData, 0, 0);
    e.ver = c.version;
  },
  // world (x, z) to map pixels; cached rotation
  _xf(x, z, out) {
    const dx = x - this.px, dz = z - this.pz;
    out[0] = this.cxp + (dx * this.ca - dz * this.sa) * this.k; out[1] = this.cyp + (dx * this.sa + dz * this.ca) * this.k;
    return out;
  },
  _draw() {
    const ctx = this.ctx, S = this.cv.width, dpr = this.dpr, p = Game.player;
    const k = (S / 2) / this.range;
    this.k = k; this.px = p.pos.x; this.pz = p.pos.z; this.cxp = S / 2; this.cyp = S / 2;
    // rotating: the view direction points up. Facing (-sin yaw, -cos yaw) must map to screen (0, -1)
    // heading from the camera, so it is right on foot, in a vehicle and in third person
    const cd = this._cd || (this._cd = V3());
    Pipeline.camera.getWorldDirection(cd);
    const yaw = this.yaw = (cd.x * cd.x + cd.z * cd.z > 1e-6) ? Math.atan2(-cd.x, -cd.z) : p.yaw;
    const rot = MapPrefs.rotate ? yaw : 0;
    this.ca = Math.cos(rot); this.sa = Math.sin(rot);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#121820'; ctx.fillRect(0, 0, S, S);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(this.ca * k, this.sa * k, -this.sa * k, this.ca * k, S / 2 - (this.px * this.ca - this.pz * this.sa) * k, S / 2 - (this.px * this.sa + this.pz * this.ca) * k);
    // beyond the loaded chunks: the generator's own map tiles (2 m a pixel), made by the workers once and cached
    if (WorldMap.world !== Game.world) { WorldMap.world = Game.world; WorldMap.tiles.clear(); }
    const span = WorldMap.N * 2, ext = this.range * 1.42;
    for (let tz = Math.floor((p.pos.z - ext) / span); tz <= Math.floor((p.pos.z + ext) / span); tz++) for (let tx = Math.floor((p.pos.x - ext) / span); tx <= Math.floor((p.pos.x + ext) / span); tx++) {
      const t = WorldMap._tile(2, tx, tz, true, 600); // after chunk building
      if (t && t.ready) ctx.drawImage(t.cv, tx * span, tz * span, span + 1, span + 1);
    }
    const ccx = Math.floor(p.pos.x) >> 4, ccz = Math.floor(p.pos.z) >> 4, R = Math.ceil(this.range * 1.42 / 16);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const e = this.cache.get(chunkKey(ccx + dx, ccz + dz));
      if (e && e.ver >= 0) ctx.drawImage(e.cv, (ccx + dx) * 16, (ccz + dz) * 16, 16.05, 16.05);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this._markers(ctx, S, dpr);
    // area name
    const info = window.Areas ? Areas.at(p.pos.x, p.pos.z) : null;
    const name = info ? (Areas.isMoon ? 'Selene Base' : info.name) : '';
    if (this.label.textContent !== name) this.label.textContent = name;
  },
  _markers(ctx, S, dpr) {
    const p = Game.player, q = this._q || (this._q = [0, 0]), R2 = (S / 2 - 6 * dpr) ** 2, me = 1;
    const dot = (x, z, col, r, ring, clampEdge) => {
      this._xf(x, z, q);
      let dx = q[0] - S / 2, dy = q[1] - S / 2;
      const d2 = dx * dx + dy * dy;
      if (d2 > R2) { if (!clampEdge) return false; const f = Math.sqrt(R2 / d2); dx *= f; dy *= f; }
      ctx.beginPath(); ctx.arc(S / 2 + dx, S / 2 + dy, r * dpr, 0, 6.2832); ctx.fillStyle = col; ctx.fill();
      if (ring) { ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = ring; ctx.stroke(); }
      q[0] = S / 2 + dx; q[1] = S / 2 + dy;
      return true;
    };
    // control points
    const Bt = window.Battle;
    if (Bt && Bt.active) {
      ctx.font = `600 ${11 * dpr}px ${MAP_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const pt of Bt.points) {
        if (pt.hidden) continue;
        if (dot(pt.pos.x, pt.pos.z, 'rgba(12,16,20,.75)', 8, MAP_TEAM[pt.owner] || '#fff', true)) { ctx.fillStyle = MAP_TEAM[pt.owner] || '#fff'; ctx.fillText(pt.name, q[0], q[1] + 0.5 * dpr); }
      }
    }
    // vehicles
    if (window.VEH) for (const v of VEH.list) {
      if (!v.pos || (v.dead)) continue;
      this._xf(v.pos.x, v.pos.z, q);
      const dx = q[0] - S / 2, dy = q[1] - S / 2;
      if (dx * dx + dy * dy > R2) continue;
      ctx.fillStyle = v.team ? MAP_TEAM[v.team] : 'rgba(230,226,214,.85)'; ctx.fillRect(q[0] - 3 * dpr, q[1] - 3 * dpr, 6 * dpr, 6 * dpr);
      ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = dpr; ctx.strokeRect(q[0] - 3 * dpr, q[1] - 3 * dpr, 6 * dpr, 6 * dpr);
    }
    // soldiers: allies always, enemies when a soldier could spot them
    if (window.Soldiers) {
      const eye = this._eye || (this._eye = V3()), dir = this._dir || (this._dir = V3());
      eye.copy(p.pos); eye.y += 1.6;
      let rays = 6;
      for (const s of Soldiers.list) {
        if (s.dead || s.civilian) continue;
        if (s.team === me) { dot(s.pos.x, s.pos.z, MAP_TEAM[1], 3, 'rgba(0,0,0,.5)', false); continue; }
        if (!s.team) continue;
        const dx = s.pos.x - p.pos.x, dz = s.pos.z - p.pos.z, d = Math.hypot(dx, dz);
        if (d > 70) continue;
        if (s._mmSeen === undefined || (s._mmT = (s._mmT || 0) - 1) <= 0) {
          if (rays-- <= 0) { if (!s._mmSeen) continue; }
          else {
            dir.set(s.pos.x, s.pos.y + 1.5, s.pos.z).sub(eye); const L = dir.length(); dir.multiplyScalar(1 / L);
            s._mmSeen = d < 12 || !Game.world.raycast(eye, dir, L - 0.5); s._mmT = 3;
          }
        }
        if (s._mmSeen) dot(s.pos.x, s.pos.z, MAP_TEAM[2], 3, 'rgba(0,0,0,.5)', false);
      }
    }
    // other online players, with their names
    if (window.Remotes && Remotes.map.size) {
      ctx.font = `500 ${10 * dpr}px ${MAP_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      for (const r of Remotes.map.values()) {
        if (!r.seen) continue;
        if (dot(r.pos.x, r.pos.z, MAP_TEAM[r.team] || '#f3dfb0', 3.5, '#0b0f13', true)) { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(r.name || 'player', q[0] + dpr, q[1] - 4 * dpr + dpr); ctx.fillStyle = '#f4efe4'; ctx.fillText(r.name || 'player', q[0], q[1] - 4 * dpr); }
      }
    }
    // the player: an arrow pointing where the camera looks
    ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(MapPrefs.rotate ? 0 : -this.yaw);
    ctx.beginPath(); ctx.moveTo(0, -8 * dpr); ctx.lineTo(5.5 * dpr, 6 * dpr); ctx.lineTo(0, 3 * dpr); ctx.lineTo(-5.5 * dpr, 6 * dpr); ctx.closePath();
    ctx.fillStyle = '#f3dfb0'; ctx.fill(); ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = '#0b0f13'; ctx.stroke();
    ctx.restore();
    // compass letters on the rim
    ctx.font = `700 ${11 * dpr}px ${MAP_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const rr = S / 2 - 11 * dpr;
    for (let ci = 0; ci < 4; ci++) {
      const l = 'NESW'[ci], ang = ci * Math.PI / 2;
      // north is world -z: rotate the world direction by the map rotation
      const wx = Math.sin(ang), wz = -Math.cos(ang);
      const sx = wx * this.ca - wz * this.sa, sy = wx * this.sa + wz * this.ca;
      const x = S / 2 + sx * rr, y = S / 2 + sy * rr;
      ctx.fillStyle = 'rgba(8,10,14,.55)'; ctx.beginPath(); ctx.arc(x, y, 8 * dpr, 0, 6.2832); ctx.fill();
      ctx.fillStyle = l === 'N' ? '#f3dfb0' : '#dfe4e6'; ctx.fillText(l, x, y + 0.5 * dpr);
    }
  },
};

// ---------------------------------------------------------------- the full screen world map
const WorldMap = {
  tiles: new Map(), inflight: 0, N: 128, zoom: 0.12, cx: 0, cz: 0, drag: null, el: null, raf: 0, world: null,
  open() {
    const G = Game; if (!G.world || !G.player) return;
    if (this.world !== G.world) { this.world = G.world; this.tiles.clear(); }
    UI.clearLayer(); UI.screen = 'worldmap'; G.state = 'screen'; G.releaseMouse(); G.player.keys.clear();
    UI.layer.classList.add('dim');
    const root = this.el = el('div', null, UI.layer);
    root.style.cssText = `position:absolute;inset:3vh 3vw;border-radius:18px;overflow:hidden;background:#0d1217;border:1px solid rgba(255,255,255,.12);box-shadow:0 24px 70px rgba(0,0,0,.6);font-family:${MAP_FONT};color:#eef0ec;pointer-events:auto;`;
    this.cv = el('canvas', null, root); this.cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;cursor:grab;';
    const head = el('div', null, root);
    head.style.cssText = 'position:absolute;left:0;top:0;right:0;padding:14px 130px 26px 18px;display:flex;align-items:baseline;gap:16px;pointer-events:none;text-shadow:0 1px 3px #000c;z-index:2;background:linear-gradient(rgba(10,14,18,.82),rgba(10,14,18,0));';
    el('div', null, head, Areas.isMoon ? 'The Moon' : 'The continent').style.cssText = 'font-size:22px;font-weight:500;';
    this.hint = el('div', null, head, 'Wheel to zoom, drag to pan, K or Esc to close');
    this.hint.style.cssText = 'font-size:13.5px;color:#c4ccd0;';
    this.travel = el('div', null, root);
    this.travel.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    // BX: the whole continent fits on opening (on Earth), centred on it, with the player marked
    const p = G.player.pos, fit = Math.min(innerWidth * 0.94, innerHeight * 0.94) / (Areas.isMoon ? 3200 : 12400);
    if (Areas.isMoon) { this.cx = p.x; this.cz = p.z; } else { this.cx = 0; this.cz = 0; }
    this.minZoom = fit * 0.85; this.zoom = fit;
    const cv = this.cv;
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; const before = this._toWorld(mx, my); this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.0015), this.minZoom || 0.02, 6); const after = this._toWorld(mx, my); this.cx += before[0] - after[0]; this.cz += before[1] - after[1]; }, { passive: false });
    cv.addEventListener('mousedown', (e) => { this.drag = [e.clientX, e.clientY, this.cx, this.cz]; cv.style.cursor = 'grabbing'; });
    this._up = () => { this.drag = null; if (this.cv) this.cv.style.cursor = 'grab'; };
    this._move = (e) => { if (!this.drag) return; const L = Areas.isMoon ? 1e9 : 7000; this.cx = clamp(this.drag[2] - (e.clientX - this.drag[0]) / this.zoom, -L, L); this.cz = clamp(this.drag[3] - (e.clientY - this.drag[1]) / this.zoom, -L, L); };
    addEventListener('mouseup', this._up); addEventListener('mousemove', this._move);
    cv.addEventListener('dblclick', (e) => {
      if (!this._canTravel() || !window.Cheats || !Cheats.teleport) return;
      const r = cv.getBoundingClientRect(), w = this._toWorld(e.clientX - r.left, e.clientY - r.top);
      this.close(); Cheats.teleport(Math.round(w[0]), Math.round(w[1]));
    });
    // touch: one finger pans, two fingers zoom
    cv.addEventListener('touchstart', (e) => { const t = e.touches; if (t.length === 1) this.drag = [t[0].clientX, t[0].clientY, this.cx, this.cz]; else if (t.length === 2) this.pinch = [Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), this.zoom]; }, { passive: true });
    cv.addEventListener('touchmove', (e) => { const t = e.touches; e.preventDefault(); if (t.length === 1 && this.drag) this._move(t[0]); else if (t.length === 2 && this.pinch) this.zoom = clamp(this.pinch[1] * Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) / this.pinch[0], this.minZoom || 0.02, 6); }, { passive: false });
    cv.addEventListener('touchend', () => { this.drag = null; this.pinch = null; });
    const close = el('button', 'btn', root, 'Close'); close.style.cssText = 'position:absolute;right:16px;top:12px;z-index:3;font-family:' + MAP_FONT + ';font-size:14px;padding:8px 16px;';
    close.addEventListener('click', () => this.close());
    this._buildLabels();
    const loop = () => { if (UI.screen !== 'worldmap' || !this.cv) { this._cleanup(); return; } this._draw(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  },
  // Escape and E go through Game.closeScreen; K and the buttons come here
  close() {
    this._cleanup();
    if (UI.screen === 'worldmap' && Game.state === 'screen') Game.closeScreen();
  },
  _cleanup() {
    cancelAnimationFrame(this.raf);
    if (this._up) { removeEventListener('mouseup', this._up); removeEventListener('mousemove', this._move); this._up = null; }
    this.el = null; this.cv = null; this.drag = null;
  },
  _canTravel() { const p = Game.player; return !!p && (p.mode === 'creative' || !!(window.Cheats && Cheats.allowed && Cheats.allowed())); },
  _toWorld(mx, my) { const W = this.cv.clientWidth, H = this.cv.clientHeight; return [this.cx + (mx - W / 2) / this.zoom, this.cz + (my - H / 2) / this.zoom]; },
  _buildLabels() {
    this.labels = [];
    const can = this._canTravel();
    const list = Areas.isMoon ? [{ id: 'moon', name: 'Selene Base', x: 0, z: 0, era: 'Future' }] : Areas.list().filter((a) => !a.world);
    for (const a of list) {
      const d = el('div', null, this.travel);
      d.style.cssText = 'position:absolute;transform:translate(-50%,-50%);text-align:center;white-space:nowrap;text-shadow:0 1px 4px #000,0 0 12px #000a;pointer-events:auto;';
      el('div', null, d, a.name).style.cssText = 'font-size:16px;font-weight:600;';
      el('div', null, d, (AREA_BLURBS[a.id] || {}).era || a.era || '').style.cssText = 'font-size:11.5px;letter-spacing:.16em;text-transform:uppercase;color:#d9b778;';
      if (can) {
        const b = el('button', 'btn', d, Areas.isMoon ? 'Back to Earth' : 'Travel'); b.style.cssText = `margin-top:6px;font-family:${MAP_FONT};font-size:13px;padding:5px 12px;`;
        b.addEventListener('click', (e) => { e.stopPropagation(); this.close(); Areas.travel(Areas.isMoon ? 'heartlands' : a.id); });
      }
      this.labels.push({ d, x: a.x, z: a.z });
    }
    if (!Areas.isMoon && can) {
      const d = el('button', 'btn', this.travel, 'Travel to the Moon'); d.style.cssText = `position:absolute;right:16px;bottom:16px;font-family:${MAP_FONT};font-size:14px;padding:9px 16px;pointer-events:auto;`;
      d.addEventListener('click', () => { this.close(); Areas.travel('moon'); });
    }
  },
  _level() {
    // world metres per tile sample, so a sample covers about one to two screen pixels
    let step = 1;
    while (step < 64 && step * this.zoom < 1.2) step *= 2;
    return step;
  },
  _tile(step, tx, tz, request, prio = 160) {
    const key = step + ':' + tx + ':' + tz;
    let t = this.tiles.get(key);
    if (t || !request || this.inflight >= 3) return t;
    t = { ready: false }; this.tiles.set(key, t); this.inflight++;
    const N = this.N, x0 = tx * N * step, z0 = tz * N * step;
    Game.world.pool.run({ type: 'map', x0, z0, step, n: N, colors: Materials.avg }, prio).then((r) => {
      this.inflight--;
      const cv = document.createElement('canvas'); cv.width = cv.height = N;
      const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N), d = img.data, hs = r.h;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i, h = hs[k], hW = i > 0 ? hs[k - 1] : h, hN = j > 0 ? hs[k - N] : h;
        const sh = clamp(1 + ((h - hW) + (h - hN)) * 0.09 / Math.sqrt(step), 0.55, 1.4);
        d[k * 4] = r.rgb[k * 3] * sh; d[k * 4 + 1] = r.rgb[k * 3 + 1] * sh; d[k * 4 + 2] = r.rgb[k * 3 + 2] * sh; d[k * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      t.cv = cv; t.ready = true;
      if (this.tiles.size > 600) { let n = 0; for (const [k] of this.tiles) { if (n++ > 150) break; this.tiles.delete(k); } }
    }).catch(() => { this.inflight--; this.tiles.delete(key); });
    return t;
  },
  _draw() {
    const cv = this.cv; if (!cv) return;
    const W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext('2d'), z = this.zoom * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = Areas.isMoon ? '#0d1217' : '#0f2b3a'; ctx.fillRect(0, 0, cv.width, cv.height); // BX: open ocean round the continent
    ctx.imageSmoothingEnabled = this.zoom < 1;
    ctx.setTransform(z, 0, 0, z, cv.width / 2 - this.cx * z, cv.height / 2 - this.cz * z);
    const x0 = this.cx - W / 2 / this.zoom, x1 = this.cx + W / 2 / this.zoom, z0 = this.cz - H / 2 / this.zoom, z1 = this.cz + H / 2 / this.zoom;
    const want = this._level(), N = this.N;
    // coarse levels first, then the wanted one on top
    for (let step = Math.min(64, want * 8); step >= want; step /= 2) {
      const span = N * step;
      for (let tz = Math.floor(z0 / span); tz <= Math.floor(z1 / span); tz++) for (let tx = Math.floor(x0 / span); tx <= Math.floor(x1 / span); tx++) {
        if (!Areas.isMoon && Math.hypot(Math.max(Math.abs((tx + 0.5) * span) - span / 2, 0), Math.max(Math.abs((tz + 0.5) * span) - span / 2, 0)) > 6600) continue; // only ocean out there
        const t = this._tile(step, tx, tz, step === want || step === Math.min(64, want * 8));
        if (t && t.ready) ctx.drawImage(t.cv, tx * span, tz * span, span + step * 0.5, span + step * 0.5);
      }
    }
    // close up, the loaded chunks show what is really built there
    if (this.zoom > 0.7) for (const e of Minimap.cache.values()) if (e.ver >= 0) ctx.drawImage(e.cv, e.cx * 16, e.cz * 16, 16.05, 16.05);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sx = (x) => (x - this.cx) * z + cv.width / 2, sy = (y) => (y - this.cz) * z + cv.height / 2;
    // battle points and online players
    const Bt = window.Battle;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (Bt && Bt.active) for (const pt of Bt.points) {
      if (pt.hidden) continue;
      ctx.beginPath(); ctx.arc(sx(pt.pos.x), sy(pt.pos.z), 10 * dpr, 0, 6.2832); ctx.fillStyle = 'rgba(12,16,20,.8)'; ctx.fill(); ctx.lineWidth = 2 * dpr; ctx.strokeStyle = MAP_TEAM[pt.owner] || '#fff'; ctx.stroke();
      ctx.font = `700 ${12 * dpr}px ${MAP_FONT}`; ctx.fillStyle = MAP_TEAM[pt.owner] || '#fff'; ctx.fillText(pt.name, sx(pt.pos.x), sy(pt.pos.z) + dpr);
    }
    if (window.Remotes) for (const r of Remotes.map.values()) {
      if (!r.seen) continue;
      const x = sx(r.pos.x), y = sy(r.pos.z);
      ctx.beginPath(); ctx.arc(x, y, 5 * dpr, 0, 6.2832); ctx.fillStyle = MAP_TEAM[r.team] || '#f3dfb0'; ctx.fill(); ctx.strokeStyle = '#0b0f13'; ctx.lineWidth = 1.5 * dpr; ctx.stroke();
      ctx.font = `500 ${12 * dpr}px ${MAP_FONT}`; ctx.fillStyle = '#f4efe4'; ctx.fillText(r.name || 'player', x, y - 13 * dpr);
    }
    // the player
    const p = Game.player;
    if (p) {
      ctx.save(); ctx.translate(sx(p.pos.x), sy(p.pos.z)); ctx.rotate(-p.yaw);
      ctx.beginPath(); ctx.moveTo(0, -11 * dpr); ctx.lineTo(7.5 * dpr, 8 * dpr); ctx.lineTo(0, 4 * dpr); ctx.lineTo(-7.5 * dpr, 8 * dpr); ctx.closePath();
      ctx.fillStyle = '#f3dfb0'; ctx.fill(); ctx.strokeStyle = '#0b0f13'; ctx.lineWidth = 2 * dpr; ctx.stroke(); ctx.restore();
    }
    // area labels follow the map
    for (const L of this.labels) { L.d.style.left = (sx(L.x) / dpr) + 'px'; L.d.style.top = (sy(L.z) / dpr) + 'px'; L.d.style.display = this.zoom > 0.6 ? 'none' : 'block'; }
    // scale bar
    const m = [10, 25, 50, 100, 250, 500, 1000, 2500].find((v) => v * this.zoom > 70) || 2500;
    ctx.fillStyle = '#e8e4d8'; ctx.fillRect(18 * dpr, cv.height - 26 * dpr, m * z, 3 * dpr);
    ctx.font = `500 ${12 * dpr}px ${MAP_FONT}`; ctx.textAlign = 'left'; ctx.fillText(m >= 1000 ? (m / 1000) + ' km' : m + ' m', 18 * dpr, cv.height - 38 * dpr);
  },
};
BX.register(Minimap);
