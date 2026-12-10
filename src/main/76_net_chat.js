// ================================================================ networking 4/4: text chat (Enter or T opens it while a room is active)
// NetChat.open() / close() / say(text). Lines from NET 'chat' show in the lower left and fade; the last 40 are kept.
const NetChat = {
  root: null, log: null, input: null, open_: false, wasPlaying: false, lines: [],
  CSS: `
.nc { position: fixed; left: 16px; bottom: 210px; width: min(460px, 70vw); z-index: 8; pointer-events: none; font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #eef0ec; }
.nc-log { display: flex; flex-direction: column; gap: 3px; align-items: flex-start; }
.nc-line { padding: 4px 10px; border-radius: 7px; background: rgba(14, 18, 22, .62); border: 1px solid rgba(255,255,255,.08); font-size: 14px; line-height: 1.35; text-shadow: 0 1px 3px #000a; transition: opacity .6s; word-break: break-word; }
.nc-line b { font-weight: 600; margin-right: 6px; }
.nc-line.old { opacity: 0; }
.nc.open .nc-line.old { opacity: .85; }
.nc-in { display: none; margin-top: 6px; pointer-events: auto; }
.nc.open .nc-in { display: block; }
.nc-in input { width: 100%; padding: 9px 12px; border-radius: 8px; border: 1px solid rgba(217, 183, 120, .7); background: rgba(8, 11, 14, .86); color: #eef0ec; font: 500 14.5px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; outline: none; user-select: text; -webkit-user-select: text; }
`,
  init() {
    const st = document.createElement('style'); st.textContent = this.CSS; document.head.appendChild(st);
    const root = this.root = BX.hud.panel('nc'); root.className = 'nc';
    this.log = document.createElement('div'); this.log.className = 'nc-log'; root.appendChild(this.log);
    const box = document.createElement('div'); box.className = 'nc-in'; root.appendChild(box);
    const inp = this.input = document.createElement('input'); inp.type = 'text'; inp.maxLength = 200; inp.placeholder = 'Say something to the room, Enter to send'; inp.autocomplete = 'off'; box.appendChild(inp);
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = inp.value.trim(); inp.value = ''; if (t) this.say(t); this.close(); }
      else if (e.key === 'Escape') { e.preventDefault(); this.close(); }
    });
    inp.addEventListener('keyup', (e) => e.stopPropagation());
    addEventListener('keydown', (e) => {
      if (!(e.code === 'Enter' || e.code === 'KeyT') || e.repeat || this.open_) return;
      if (!window.NetSync || !NetSync.active || !NetSync.inMatch || !BX.live) return;
      if (Game.state !== 'playing' || (window.VEH && VEH.seated && e.code === 'KeyT')) return;
      const a = document.activeElement; if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return;
      e.preventDefault(); e.stopImmediatePropagation(); this.open();
    }, true);
    NET.on('chat', (m) => this.add(m.name, m.team, m.text, m.id === NET.myId));
    window.NetChat = this;
  },
  add(name, team, text, mine) {
    const d = document.createElement('div'); d.className = 'nc-line';
    const b = document.createElement('b'); b.textContent = name; b.style.color = BX.teams[team] ? BX.teams[team].color : '#d9b778';
    d.appendChild(b); d.appendChild(document.createTextNode(text));
    this.log.appendChild(d);
    while (this.log.children.length > 40) this.log.removeChild(this.log.firstChild);
    setTimeout(() => d.classList.add('old'), 9000);
    if (window.Audio && Audio.play && !mine) { try { Audio.play('click', 0.35); } catch (e) { /* no sound yet */ } }
  },
  say(text) { if (NET.active) NET.chat(text); },
  open() {
    if (this.open_) return;
    this.open_ = true; this.root.classList.add('open');
    this.wasPlaying = Game.state === 'playing';
    if (this.wasPlaying) { Game.state = 'screen'; Game.player.keys.clear(); Game.player.mouse.left = Game.player.mouse.right = false; Game.releaseMouse(); }
    setTimeout(() => this.input.focus(), 0);
  },
  close() {
    if (!this.open_) return;
    this.open_ = false; this.root.classList.remove('open'); this.input.blur();
    if (this.wasPlaying && Game.state === 'screen') { Game.state = 'playing'; Game.captureMouse(); }
  },
};
BX.register({ name: 'netchat', order: 71, init() { NetChat.init(); } });
