// ================================================================ BX: Heartlands gateways at run time
/*
  Gateways API (window.Gateways)
    Gateways.info()        { spawn, sign, runway: { from, to, len }, pad } from the shared set piece (sp_gateways.js)
    The Skyward rocket is parked on the launch pad once per sandbox game (solo or host) when the pad's chunk is loaded.
    Standing by the signpost at the home spawn shows every area's name, direction and distance.
*/
const Gateways = {
  name: 'gateways', order: 21,
  _key: null, _rocket: null,
  init() { window.Gateways = this; if (window.__ashlar) window.__ashlar.Gateways = this; this._css(); },
  info() { const w = Game.world; if (!w || !w.gen || !w.gen.hlGateInfo || (window.Areas && Areas.isMoon)) return null; try { return w.gen.hlGateInfo(); } catch (e) { return null; } },
  fixed() {
    const p = Game.player, w = Game.world;
    if (!p || !w || Game.state !== 'playing' || (window.Areas && Areas.isMoon)) return;
    const key = w.seed + ':' + (p.spawn ? Math.round(p.spawn.x) : 0);
    if (this._key !== key) { this._key = key; this._parked = false; this._inf = this.info(); }
    const inf = this._inf; if (!inf) return;
    // park the rocket on the pad in sandbox games
    const match = (Game.session && Game.session.match) || 'sandbox';
    const client = window.NetSync && NetSync.active && !NetSync.isHost;
    if (!this._parked && inf.pad && match === 'sandbox' && !client && window.VEH && VEH.types.rocket) {
      const [x, y, z] = inf.pad;
      if (w.isLoaded(Math.floor(x), Math.floor(z)) && w.isLoaded(Math.floor(x) + 16, Math.floor(z))) {
        this._parked = true;
        const near = VEH.list.find((v) => v.type === 'rocket' && Math.hypot(v.pos.x - x, v.pos.z - z) < 8);
        if (!near) { try { this._rocket = VEH.spawn('rocket', V3(x, y + (VEH.types.rocket.spawnY || 0) + 0.2, z), 0, {}); } catch (e) { console.warn('gateways rocket', e); } }
      }
    }
  },
  update() {
    const p = Game.player, inf = this._inf;
    let show = false;
    if (p && inf && Game.state === 'playing' && !(window.VEH && VEH.seated)) {
      const dx = p.pos.x - inf.sign.x - 0.5, dz = p.pos.z - inf.sign.z - 0.5;
      show = dx * dx + dz * dz < 36;
    }
    if (show !== this._shown) { this._shown = show; if (this.el) this.el.style.display = show ? 'block' : 'none'; if (show) this._fill(); }
    if (show && (this._fillT = (this._fillT || 0) + 1) % 15 === 0) this._fill();
  },
  _fill() {
    if (!this.el) { this.el = BX.hud.panel('bxgw'); this.el.className = 'bxgw'; }
    const p = Game.player, inf = this._inf, rows = [];
    const list = (window.Areas ? Areas.list() : []).filter((a) => a.id !== 'heartlands' && !a.world);
    const arrow = (x, z) => { const a = Math.atan2(-(x - p.pos.x), -(z - p.pos.z)) - p.yaw; const k = Math.round(((a % 6.283) + 6.283) % 6.283 / 0.785) % 8; return ['ahead', 'ahead left', 'left', 'behind left', 'behind', 'behind right', 'right', 'ahead right'][k]; };
    for (const a of list) rows.push(`<tr><td>${a.name}</td><td>${(Math.hypot(a.x - p.pos.x, a.z - p.pos.z) / 1000).toFixed(1)} km</td><td>${arrow(a.x, a.z)}</td></tr>`);
    if (inf.runway) { const r = inf.runway; rows.push(`<tr><td>Airfield</td><td>${Math.round(Math.hypot(r.from[0] - p.pos.x, r.from[2] - p.pos.z))} m</td><td>${arrow((r.from[0] + r.to[0]) / 2, (r.from[2] + r.to[2]) / 2)}</td></tr>`); }
    if (inf.pad) rows.push(`<tr><td>Launch site (to the Moon)</td><td>${Math.round(Math.hypot(inf.pad[0] - p.pos.x, inf.pad[2] - p.pos.z))} m</td><td>${arrow(inf.pad[0], inf.pad[2])}</td></tr>`);
    this.el.innerHTML = `<b>Signpost</b><table>${rows.join('')}</table>`;
  },
  _css() {
    const css = document.createElement('style');
    css.textContent = `.bxgw { position: absolute; right: 22px; top: 120px; padding: 10px 14px; border-radius: 12px; background: rgba(14,18,22,.6); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(6px); color: #eef0ec; font-size: 13.5px; display: none; }
.bxgw b { display: block; font-size: 15px; font-weight: 600; margin-bottom: 4px; color: #f2e2b0; }
.bxgw td { padding: 2px 8px 2px 0; font-variant-numeric: tabular-nums; } .bxgw td:nth-child(3) { color: #aab4b4; }`;
    document.head.appendChild(css);
  },
};
BX.register(Gateways);
