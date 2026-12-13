// ================================================================ online lobby: public rooms, host, join by code, teams, ready, start
// Lobby.open()   show the lobby from the title screen (also adds a "Play online" button to the title menu)
// Lobby.close()  Lobby.joinCode(code)  Lobby.state ('menu' | 'room' | 'closed')
// In the pause menu, an "Invite friends" entry shows the room code while a room is active.
const Lobby = {
  state: 'closed', root: null, box: null, rooms: [], listing: false, msg: '', msgBad: false, form: null, rosterT: 0,
  CSS: `
.bxl { position: fixed; inset: 0; z-index: 30; display: none; align-items: center; justify-content: center; background: radial-gradient(120% 100% at 30% 40%, rgba(8, 12, 16, .78), rgba(4, 6, 8, .93)); font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #eef0ec; }
.bxl.show { display: flex; }
.bxl-box { width: min(980px, 96vw); max-height: 92vh; overflow: auto; background: rgba(14, 18, 22, .78); border: 1px solid rgba(255, 255, 255, .11); border-radius: 16px; padding: 22px 26px 24px; backdrop-filter: blur(12px); box-shadow: 0 24px 80px #000a; }
.bxl h1 { font: 600 24px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; letter-spacing: .01em; margin: 0 0 4px; }
.bxl h2 { font: 600 12px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; letter-spacing: .14em; text-transform: uppercase; color: #d9b778; margin: 0 0 10px; }
.bxl .sub { color: #9aa6aa; font-size: 13px; margin-bottom: 14px; }
.bxl-cols { display: grid; grid-template-columns: 1.15fr 1fr; gap: 22px; }
@media (max-width: 760px) { .bxl-cols { grid-template-columns: 1fr; } }
.bxl-card { background: rgba(255, 255, 255, .035); border: 1px solid rgba(255, 255, 255, .08); border-radius: 12px; padding: 14px 16px; margin-bottom: 14px; }
.bxl label { display: block; font-size: 12.5px; color: #aab5ba; margin: 9px 0 4px; }
.bxl input[type=text], .bxl select { width: 100%; padding: 9px 11px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, .16); background: rgba(6, 9, 12, .75); color: #eef0ec; font: 500 14.5px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; outline: none; user-select: text; -webkit-user-select: text; }
.bxl input[type=text]:focus, .bxl select:focus { border-color: #d9b778; }
.bxl select option { background: #12181d; }
.bxl .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.bxl .row > * { flex: 0 0 auto; }
.bxl .grow { flex: 1 1 auto !important; }
.bxl button { font: 600 14px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #eef0ec; background: rgba(40, 50, 62, .85); border: 1px solid rgba(255, 255, 255, .15); border-radius: 9px; padding: 9px 16px; cursor: pointer; transition: background .12s; }
.bxl button:hover { background: rgba(64, 78, 96, .92); }
.bxl button.go { background: linear-gradient(180deg, #d9b778, #b8935a); color: #1a1408; border-color: #e8cf9c; }
.bxl button.go:hover { background: linear-gradient(180deg, #f0d196, #c9a367); }
.bxl button.on { background: rgba(46, 125, 74, .88); border-color: #5fcf8a; }
.bxl button[disabled] { opacity: .45; cursor: default; }
.bxl-rooms { display: flex; flex-direction: column; gap: 6px; min-height: 60px; }
.bxl-room { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 9px; background: rgba(255, 255, 255, .04); border: 1px solid rgba(255, 255, 255, .07); }
.bxl-room b { font-weight: 600; } .bxl-room span { color: #9aa6aa; font-size: 12.5px; }
.bxl-room .grow { min-width: 0; }
.bxl-empty { color: #8a969b; font-size: 13.5px; padding: 8px 2px; }
.bxl-status { margin-top: 10px; font-size: 13px; min-height: 18px; color: #9fe0b0; }
.bxl-status.bad { color: #ffb4a8; }
.bxl-code { font: 700 46px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; letter-spacing: .28em; padding-left: .28em; color: #f3dfb0; }
.bxl-pl { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 9px; background: rgba(255, 255, 255, .04); margin-bottom: 6px; }
.bxl-pl .dot { width: 11px; height: 11px; border-radius: 50%; background: #666; flex: 0 0 auto; }
.bxl-pl .dot.ready { background: #5fcf8a; }
.bxl-pl .nm { flex: 1 1 auto; font-weight: 600; } .bxl-pl .meta { color: #9aa6aa; font-size: 12.5px; }
.bxl-tag { padding: 2px 9px; border-radius: 999px; font-size: 12px; font-weight: 600; border: 1px solid rgba(255,255,255,.2); }
.bxl-chk { display: flex; align-items: center; gap: 8px; margin-top: 10px; font-size: 14px; color: #dfe5e3; cursor: pointer; }
.bxl-chk input { width: 17px; height: 17px; accent-color: #d9b778; }
`,
  init() {
    window.Lobby = this; if (window.__ashlar) window.__ashlar.Lobby = this;
    const st = document.createElement('style'); st.textContent = this.CSS; document.head.appendChild(st);
    this.root = document.createElement('div'); this.root.className = 'bxl';
    this.root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Escape') this.back(); });
    this.root.addEventListener('keyup', (e) => e.stopPropagation());
    this.box = document.createElement('div'); this.box.className = 'bxl-box'; this.root.appendChild(this.box);
    document.body.appendChild(this.root);
    let nm = ''; try { nm = localStorage.getItem('bfx.name') || ''; } catch (e) { /* no storage */ }
    if (!nm) nm = 'Player' + (100 + Math.floor(Math.random() * 900));
    NET.setMe({ name: nm });
    NET.on('roster', () => { if (this.state === 'room') this.renderRoomSoon(); });
    NET.on('status', (s, note) => { if (this.state === 'menu' && this.statusEl && !this.msg) this.statusEl.textContent = note || ''; });
    NET.on('phase', () => { if (this.state === 'room') this.renderRoomSoon(); });
    BX.on('netstart', () => this.close());
    NET.on('left', () => { if (this.state === 'room') { this.state = 'menu'; this.render(); } });
    // a button on the title menu, and an invite entry in the pause menu
    const showTitle0 = UI.showTitle.bind(UI);
    UI.showTitle = (game) => { showTitle0(game); this.addTitleButton(); };
    const showPause0 = UI.showPause.bind(UI);
    UI.showPause = (game) => { showPause0(game); this.addPauseEntry(); };
    if (Game.state === 'title') this.addTitleButton();
  },
  addTitleButton() {
    const menu = UI.layer && UI.layer.querySelector('.title-panel .menu');
    if (!menu || menu.querySelector('.bxl-btn')) return;
    const btns = menu.querySelectorAll('button'), anchor = [...btns].find((b) => /Settings/.test(b.textContent));
    const b = UI.button(menu, 'Play online', () => this.open(), 'bxl-btn');
    if (anchor) menu.insertBefore(b, anchor);
  },
  addPauseEntry() {
    const menu = UI.layer && UI.layer.querySelector('.menu-panel .menu');
    if (!menu || menu.querySelector('.bxl-btn')) return;
    if (!NET.active) return;
    const b = UI.button(menu, 'Invite friends  ·  room ' + NET.code, () => {
      try { navigator.clipboard && navigator.clipboard.writeText(NET.code); } catch (e) { /* ignore */ }
      UI.toast('Room code ' + NET.code + ' (copied). Friends join from Play online.', 4);
    }, 'bxl-btn');
    menu.insertBefore(b, menu.children[1] || null);
  },

  // ---------------------------------------------------------------- show and hide
  open() {
    if (!this.root) return;
    if (Game.state !== 'title') return;
    this.state = NET.active ? 'room' : 'menu'; this.msg = '';
    this.root.classList.add('show'); this.render();
    if (this.state === 'menu') this.refreshRooms();
  },
  close() { this.state = 'closed'; this.root.classList.remove('show'); },
  back() {
    if (this.state === 'room') { NetSync.leave(); this.state = 'menu'; this.msg = ''; this.render(); this.refreshRooms(); }
    else this.close();
  },
  mk(tag, cls, parent, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; },
  setMsg(t, bad) { this.msg = t; this.msgBad = !!bad; if (this.statusEl) { this.statusEl.textContent = t; this.statusEl.classList.toggle('bad', !!bad); } },
  render() { if (this.state === 'room') this.renderRoom(); else this.renderMenu(); },
  // the host repeats the roster every second: rebuild the room only when something visible changed, otherwise just
  // refresh the pings in place (a rebuild every second swallowed clicks on Ready and Start that spanned it)
  _roomSig() { return [NET.phase, NET.code, NET.isHost, NET.team, NET.ready, NetSync.cheatsAllowed, (NET.room || {}).name, ...[...NET.peers.values()].map((p) => p.id + '|' + p.name + '|' + p.team + '|' + p.ready + '|' + p.joinOrder)].join(','); },
  renderRoomSoon() {
    if (this.state === 'room' && this.box && this._sig === this._roomSig()) {
      for (const n of this.box.querySelectorAll('.bxl-pl .meta[data-id]')) { const p = NET.peers.get(+n.dataset.id) || NET.peers.get(n.dataset.id); if (p) n.textContent = (p.ping | 0) + ' ms'; }
      return;
    }
    const now = performance.now(); if (now - this.rosterT < 120) { clearTimeout(this._rt); this._rt = setTimeout(() => this.renderRoom(), 130); return; } this.rosterT = now; this.renderRoom(); },
  areaOptions() { try { const a = areaTable(1234); const out = []; for (const q of a) out.push([q.id, q.name]); return out; } catch (e) { return [['heartlands', 'The Heartlands']]; } },
  matchOptions() {
    const B = window.Battle; let l = B && (B.modes || B.matches);
    if (typeof l === 'function') l = l.call(B);
    const out = [['free', 'Free roam']];
    if (l) { if (Array.isArray(l)) for (const m of l) out.push(typeof m === 'string' ? [m, m] : [m.id, m.name || m.id]); else for (const k of Object.keys(l)) out.push([k, l[k].name || k]); }
    return out;
  },

  // ---------------------------------------------------------------- the first screen
  renderMenu() {
    const box = this.box, mk = this.mk; box.textContent = '';
    const top = mk('div', 'row', box);
    const h = mk('div', 'grow', top); mk('h1', null, h, 'Play online'); mk('div', 'sub', h, 'Host a room for your friends, join one with its 4 character code, or pick a public game.');
    const cl = mk('button', null, top, 'Back'); cl.onclick = () => this.close();
    const cols = mk('div', 'bxl-cols', box), L = mk('div', null, cols), R = mk('div', null, cols);
    // left: name, rooms, code
    let c = mk('div', 'bxl-card', L); mk('h2', null, c, 'Your name');
    const nm = mk('input', null, c); nm.type = 'text'; nm.maxLength = 18; nm.value = NET.name; nm.spellcheck = false;
    nm.onchange = () => { NET.setMe({ name: nm.value }); try { localStorage.setItem('bfx.name', NET.name); } catch (e) { /* ignore */ } nm.value = NET.name; };
    c = mk('div', 'bxl-card', L);
    const hr = mk('div', 'row', c); const hh = mk('h2', 'grow', hr, 'Public games'); hh.style.margin = '0';
    const rf = mk('button', null, hr, 'Refresh'); rf.onclick = () => this.refreshRooms();
    this.roomsEl = mk('div', 'bxl-rooms', c); this.roomsEl.style.marginTop = '10px';
    this.drawRooms();
    c = mk('div', 'bxl-card', L); mk('h2', null, c, 'Join with a code');
    const jr = mk('div', 'row', c);
    const ci = mk('input', 'grow', jr); ci.type = 'text'; ci.maxLength = 4; ci.placeholder = 'ABCD'; ci.style.textTransform = 'uppercase'; ci.style.letterSpacing = '.3em'; ci.style.fontSize = '18px'; ci.spellcheck = false;
    const jb = mk('button', 'go', jr, 'Join'); jb.onclick = () => this.joinCode(ci.value);
    ci.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.joinCode(ci.value); });
    // right: host
    c = mk('div', 'bxl-card', R); mk('h2', null, c, 'Host a game');
    const f = this.form = this.form || { name: '', area: 'heartlands', match: 'free', mode: 'survival', max: 8, pub: true, cheats: true };
    const sel = (label, key, opts) => { mk('label', null, c, label); const s = mk('select', null, c); for (const [v, t] of opts) { const o = mk('option', null, s, t); o.value = v; } s.value = f[key]; s.onchange = () => { f[key] = s.value; }; return s; };
    mk('label', null, c, 'Room name'); const rn = mk('input', null, c); rn.type = 'text'; rn.maxLength = 28; rn.placeholder = NET.name + "'s game"; rn.value = f.name; rn.oninput = () => { f.name = rn.value; };
    sel('Area', 'area', this.areaOptions()); sel('Match', 'match', this.matchOptions());
    sel('World', 'mode', [['survival', 'Survival'], ['creative', 'Creative']]);
    sel('Players (up to)', 'max', [2, 4, 6, 8, 12, 16].map((n) => [n, String(n)]));
    const chk = (label, key) => { const l = mk('label', 'bxl-chk', c); const i = mk('input', null, l); i.type = 'checkbox'; i.checked = f[key]; i.onchange = () => { f[key] = i.checked; }; mk('span', null, l, label); };
    chk('Public game (listed for everyone)', 'pub'); chk('Allow cheats (the ` console)', 'cheats');
    const hb = mk('button', 'go', c, 'Host game'); hb.style.marginTop = '14px'; hb.style.width = '100%';
    hb.onclick = () => this.hostNow();
    this.statusEl = mk('div', 'bxl-status', box, this.msg || (NET.note || ''));
    this.statusEl.classList.toggle('bad', this.msgBad);
    const t = mk('div', 'sub', box, 'Connection: ' + (NET.cfg.transport || (NET.cfg.relay ? 'relay' : 'public MQTT brokers, then WebRTC direct')) + (NET.cfg.simLatency ? '  (simulated ' + NET.cfg.simLatency + ' ms, ' + Math.round(NET.cfg.simLoss * 100) + '% loss)' : '')); t.style.marginTop = '6px';
  },
  async refreshRooms() {
    if (this.listing || this.state !== 'menu') return;
    this.listing = true; this.setMsg('Looking for public games…');
    try { this.rooms = await NET.listRooms(2200); this.setMsg(this.rooms.length ? '' : (NET.status === 'failed' ? NET.note : 'No public games right now. Host one!'), NET.status === 'failed'); } catch (e) { this.setMsg('Could not look for games: ' + e.message, true); }
    this.listing = false;
    if (this.state === 'menu') this.drawRooms();
  },
  drawRooms() {
    const el = this.roomsEl; if (!el) return; el.textContent = '';
    if (!this.rooms.length) { this.mk('div', 'bxl-empty', el, this.listing ? 'Looking…' : 'Nothing listed yet.'); return; }
    for (const r of this.rooms) {
      const d = this.mk('div', 'bxl-room', el), g = this.mk('div', 'grow', d);
      this.mk('b', null, g, r.name); const s = this.mk('div', null, g); s.appendChild(document.createElement('span')).textContent = (this.areaName(r.area)) + '  ·  ' + r.n + ' of ' + r.max + '  ·  host ' + r.host + (r.phase === 'playing' ? '  ·  in progress' : '');
      const b = this.mk('button', 'go', d, 'Join'); b.onclick = () => this.joinCode(r.code);
    }
  },
  areaName(id) { const o = this.areaOptions().find((q) => q[0] === id); return o ? o[1] : id; },
  async hostNow() {
    const f = this.form;
    this.setMsg('Opening the room…');
    try {
      const seed = NetSync.resumeData ? NetSync.resumeData.seed : (Math.random() * 0xffffffff) >>> 0; // BX: a saved world keeps its seed
      await NetSync.hostGame({ name: f.name.trim() || undefined, area: f.area, match: f.match, mode: f.mode, max: +f.max, pub: f.pub, cheats: f.cheats, seed });
      NET.setMe({ team: 1, ready: true });
      this.state = 'room'; this.msg = ''; this.renderRoom();
    } catch (e) { this.setMsg(e.message, true); }
  },
  async joinCode(code) {
    code = NET.cleanCode(code);
    if (code.length !== 4) { this.setMsg('Room codes are 4 letters or numbers.', true); return; }
    this.setMsg('Joining ' + code + '…');
    try {
      await NetSync.join(code);
      const counts = { 1: 0, 2: 0 }; for (const p of NET.peers.values()) if (counts[p.team] !== undefined) counts[p.team]++;
      NET.setMe({ team: counts[1] <= counts[2] ? 1 : 2, ready: false });
      this.state = 'room'; this.msg = ''; this.renderRoom();
    } catch (e) { this.setMsg(e.message, true); }
  },

  // ---------------------------------------------------------------- inside a room
  renderRoom() {
    if (this.state !== 'room') return;
    this._sig = this._roomSig();
    const box = this.box, mk = this.mk; box.textContent = '';
    const room = NET.room || {}, host = NET.isHost;
    const top = mk('div', 'row', box);
    const h = mk('div', 'grow', top); mk('h1', null, h, room.name || 'Room'); mk('div', 'sub', h, this.areaName(room.area) + '  ·  ' + (room.mode === 'creative' ? 'Creative' : 'Survival') + '  ·  ' + (room.pub ? 'public' : 'private') + '  ·  cheats ' + (NetSync.cheatsAllowed ? 'allowed' : 'off'));
    const lv = mk('button', null, top, 'Leave'); lv.onclick = () => this.back();
    const cols = mk('div', 'bxl-cols', box), L = mk('div', null, cols), R = mk('div', null, cols);
    let c = mk('div', 'bxl-card', L); mk('h2', null, c, 'Room code'); mk('div', 'bxl-code', c, NET.code);
    mk('div', 'sub', c, 'Tell your friends: Play online, then type this code.');
    const cp = mk('button', null, c, 'Copy code'); cp.onclick = () => { try { navigator.clipboard.writeText(NET.code); this.setMsg('Code copied'); } catch (e) { this.setMsg('Code is ' + NET.code); } };
    if (host) {
      mk('label', 'bxl-chk', c); const l = c.lastChild; const i = mk('input', null, l); i.type = 'checkbox'; i.checked = NetSync.cheatsAllowed; i.onchange = () => { NetSync.setCheatsAllowed(i.checked); }; mk('span', null, l, 'Allow cheats for everyone');
    }
    c = mk('div', 'bxl-card', L); mk('h2', null, c, 'Your team');
    const tr = mk('div', 'row', c);
    for (const t of [1, 2]) { const b = mk('button', NET.team === t ? 'on' : '', tr, BX.teams[t].name); b.style.borderColor = BX.teams[t].color; b.onclick = () => { NET.setMe({ team: t }); this.renderRoom(); }; }
    const rb = mk('button', NET.ready ? 'on' : 'go', c, NET.ready ? 'Ready (tap to wait)' : 'Ready'); rb.style.marginTop = '10px'; rb.style.width = '100%';
    rb.onclick = () => { NET.setMe({ ready: !NET.ready }); this.renderRoom(); };
    c = mk('div', 'bxl-card', R); mk('h2', null, c, 'Players  ' + NET.peers.size + ' of ' + (room.max || '?'));
    const list = [...NET.peers.values()].sort((a, b) => a.joinOrder - b.joinOrder);
    for (const p of list) {
      const d = mk('div', 'bxl-pl', c); mk('span', 'dot' + (p.ready ? ' ready' : ''), d);
      mk('span', 'nm', d, p.name + (p.id === NET.myId ? '  (you)' : '') + (p.id === NET.hostId ? '  · host' : ''));
      const tg = mk('span', 'bxl-tag', d, p.team && BX.teams[p.team] ? BX.teams[p.team].name : 'No team'); if (BX.teams[p.team]) { tg.style.color = BX.teams[p.team].color; tg.style.borderColor = BX.teams[p.team].color; }
      const me = mk('span', 'meta', d, p.id === NET.myId ? '' : (p.ping | 0) + ' ms'); if (p.id !== NET.myId) me.dataset.id = p.id;
    }
    if (host) {
      const sb = mk('button', 'go', R, 'Start the match'); sb.style.width = '100%'; sb.style.padding = '13px';
      sb.onclick = () => { this.setMsg('Starting…'); NetSync.startMatch(); };
      const waiting = list.filter((p) => !p.ready).length; mk('div', 'sub', R, waiting ? waiting + ' not ready yet. You can start any time.' : 'Everyone is ready.').style.marginTop = '8px';
    } else mk('div', 'sub', R, 'Waiting for the host to start. You can change team and ready up.');
    this.statusEl = mk('div', 'bxl-status', box, this.msg || (NET.transportLabel() + '  ·  ' + (host ? 'you are the host' : 'ping to host ' + NET.pingTo() + ' ms')));
    this.statusEl.classList.toggle('bad', this.msgBad);
  },
  joinFromQuery() {
    const j = QS.get('join'); if (j) setTimeout(() => this.joinCode(j), 0);
  },
};
BX.register({ name: 'lobby', order: 72, init() { Lobby.init(); } });
