// ================================================================ touch controls for phones and tablets
// Shown only on touch devices (a coarse pointer, or the first real touch), or with ?touch=1. Hidden with ?touch=0.
// On foot: a floating move stick on the left half, look by dragging the right half, FIRE, AIM, JUMP, CROUCH, USE
// (enter or leave a vehicle, use a block), tappable hotbar, and small chips for inventory, chat, cheats and pause.
// In a vehicle the buttons follow the vehicle's keys (planes: THR UP and THR DOWN; things that climb: UP and DOWN; cars
// and boats: GAS, BRAKE, HANDBRAKE, BOOST), plus EXIT, VIEW and FIRE; the stick steers or flies; dragging aims.
// The controls drive the same state as the keyboard (Player.keys, Player.mouse) and mirror into BX.input, so every system works.
// API (window.Touch): Touch.active, Touch.enable(bool), Touch.vibrate(ms)
const Touch = {
  active: false, forced: null, root: null, mode: '', stick: { id: null, ox: 0, oy: 0, x: 0, y: 0 }, look: { id: null, x: 0, y: 0 }, held: new Map(), btns: {},
  CSS: `
.bxt { position: fixed; inset: 0; z-index: 7; display: none; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
.bxt.show { display: block; }
.bxt-pad { position: absolute; inset: 0; touch-action: none; }
.bxt-base { position: absolute; width: 22vmin; height: 22vmin; margin: -11vmin 0 0 -11vmin; border-radius: 50%; border: 2px solid rgba(255, 255, 255, .28); background: rgba(255, 255, 255, .06); pointer-events: none; }
.bxt-base.idle { opacity: .55; }
.bxt-knob { position: absolute; left: 50%; top: 50%; width: 9vmin; height: 9vmin; margin: -4.5vmin 0 0 -4.5vmin; border-radius: 50%; background: rgba(255, 255, 255, .26); border: 1px solid rgba(255, 255, 255, .4); }
.bxt-b { position: absolute; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: rgba(18, 24, 30, .42); border: 2px solid rgba(255, 255, 255, .26); color: rgba(255, 255, 255, .88); font-weight: 700; font-size: 2.3vmin; letter-spacing: .06em; text-shadow: 0 1px 3px #000a; touch-action: none; backdrop-filter: blur(3px); }
.bxt-b.down { background: rgba(217, 183, 120, .45); border-color: rgba(243, 223, 176, .8); transform: scale(.94); }
.bxt-b.hide { display: none; }
.bxt-b.chip { border-radius: 999px; width: auto; height: auto; padding: 1.4vmin 2.6vmin; font-size: 2.1vmin; }
.bxt-chips { position: absolute; top: 1.6vmin; right: 1.6vmin; display: flex; gap: 1.2vmin; }
.bxt-chips .bxt-b { position: static; }
`,
  detect() {
    const q = QS.get('touch');
    if (q === '0') return false;
    if (q === '1') return true;
    return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints > 1 && /Android|iPhone|iPad|Mobile|Tablet/i.test(navigator.userAgent));
  },
  enable(on) { this.active = !!on; this.forced = !!on; if (this.root) this.root.classList.toggle('show', this.active && this.visible()); },
  visible() { return this.active && Game.state === 'playing' && !!Game.player && !Game.hideHud; },
  vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not supported */ } },

  init() {
    window.Touch = this; if (window.__ashlar) window.__ashlar.Touch = this;
    this.active = this.detect();
    const st = document.createElement('style'); st.textContent = this.CSS; document.head.appendChild(st);
    const root = this.root = document.createElement('div'); root.className = 'bxt'; document.body.appendChild(root);
    const pad = this.pad = document.createElement('div'); pad.className = 'bxt-pad'; root.appendChild(pad);
    this.base = document.createElement('div'); this.base.className = 'bxt-base idle'; this.knob = document.createElement('div'); this.knob.className = 'bxt-knob'; this.base.appendChild(this.knob); root.appendChild(this.base);
    this.placeBase(0.13 * innerWidth + 8, innerHeight - 0.2 * Math.min(innerWidth, innerHeight) - 8);
    // buttons: name -> [label, css position, size (vmin), kind, key/handler]
    const vm = (v) => v + 'vmin';
    const B = (name, label, pos, size, o) => {
      const e = document.createElement('div'); e.className = 'bxt-b' + (o.cls ? ' ' + o.cls : ''); e.textContent = label;
      if (size) { e.style.width = e.style.height = vm(size); }
      for (const k of Object.keys(pos)) e.style[k] = vm(pos[k]);
      (o.parent || root).appendChild(e); this.btns[name] = e; this.bindButton(e, name, o); return e;
    };
    B('fire', 'FIRE', { right: 3, bottom: 14 }, 17, { mouse: 'left', both: true });
    B('aim', 'AIM', { right: 22, bottom: 8 }, 11, { mouse: 'right' });
    B('jump', 'JUMP', { right: 4, bottom: 33 }, 12, { key: 'Space', foot: true });
    B('crouch', 'DUCK', { right: 19, bottom: 26 }, 10, { key: 'KeyC', foot: true });
    B('use', 'USE', { right: 31, bottom: 14 }, 10, { tap: 'use', foot: true });
    B('gas', 'GAS', { right: 22, bottom: 8 }, 11, { key: 'KeyW', veh: true });
    B('brake', 'BRAKE', { right: 33, bottom: 7 }, 10, { key: 'KeyS', veh: true });
    B('up', 'UP', { right: 4, bottom: 33 }, 11, { key: 'Space', veh: true });
    B('down', 'DOWN', { right: 18, bottom: 28 }, 10, { key: 'KeyC', veh: true });
    B('boost', 'BOOST', { right: 31, bottom: 22 }, 9, { key: 'ShiftLeft', veh: true });
    B('exit', 'EXIT', { right: 33, bottom: 34 }, 9, { tap: 'exit', veh: true });
    const chips = document.createElement('div'); chips.className = 'bxt-chips'; root.appendChild(chips);
    B('view', 'VIEW', {}, 0, { cls: 'chip', parent: chips, tap: 'view', veh: true });
    B('inv', 'PACK', {}, 0, { cls: 'chip', parent: chips, tap: 'inv', foot: true });
    B('chat', 'CHAT', {}, 0, { cls: 'chip', parent: chips, tap: 'chat', net: true });
    B('cheats', 'CHEATS', {}, 0, { cls: 'chip', parent: chips, tap: 'cheats' });
    B('pause', 'MENU', {}, 0, { cls: 'chip', parent: chips, tap: 'pause' });
    for (const b of Object.values(this.btns)) { b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false }); }
    // the stick and the look area
    pad.addEventListener('touchstart', (e) => this.padStart(e), { passive: false });
    pad.addEventListener('touchmove', (e) => this.padMove(e), { passive: false });
    pad.addEventListener('touchend', (e) => this.padEnd(e), { passive: false });
    pad.addEventListener('touchcancel', (e) => this.padEnd(e), { passive: false });
    // the first real touch turns the controls on even where the device says it has a mouse
    addEventListener('touchstart', () => { if (!this.active && this.forced === null) { this.active = true; } }, { passive: true, once: true });
    // tappable hotbar
    if (UI.hotSlots) UI.hotSlots.forEach((s, i) => { s.style.pointerEvents = 'auto'; s.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); if (Game.player) Game.player.selected = i; }, { passive: false }); });
    addEventListener('resize', () => this.placeBase(0.13 * innerWidth + 8, innerHeight - 0.2 * Math.min(innerWidth, innerHeight) - 8));
  },
  placeBase(x, y) { this.base.style.left = x + 'px'; this.base.style.top = y + 'px'; this.knob.style.transform = 'translate(0,0)'; },

  // ---------------------------------------------------------------- buttons
  press(code) {
    const p = Game.player; if (!p) return;
    p.keys.add(code); BX.input.keys.add(code); BX.input.pressedSet.add(code);
    this.vibrate(8);
  },
  release(code) { const p = Game.player; if (p) p.keys.delete(code); BX.input.keys.delete(code); },
  mouse(which, on) {
    const p = Game.player; if (!p) return;
    const code = which === 'left' ? 'Mouse0' : 'Mouse2';
    if (on) { BX.input.keys.add(code); BX.input.pressedSet.add(code); if (which === 'left') p.attackCd = Math.min(p.attackCd, 0.05); else p.useCd = 0; this.vibrate(6); } else BX.input.keys.delete(code);
    p.mouse[which] = on;
  },
  tap(name) {
    const p = Game.player; if (!p) return;
    this.vibrate(10);
    if (name === 'use') { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true })); }
    else if (name === 'exit') { if (window.VEH) VEH.exit(); }
    else if (name === 'view') { if (window.VEH) VEH.cycleView(); } // BX: chase, cockpit, open view
    else if (name === 'inv') { p.keys.clear(); p.mouse.left = p.mouse.right = false; UI.openInventory(); }
    else if (name === 'chat') { if (window.NetChat) NetChat.open(); }
    else if (name === 'cheats') { if (window.Cheats) Cheats.toggle(); }
    else if (name === 'pause') Game.pause();
  },
  bindButton(e, name, o) {
    const id = { v: null }; e._o = o; // BX: vehicle buttons change their key and label per class (touchVehicle)
    e.addEventListener('touchstart', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const t = ev.changedTouches[0]; id.v = t.identifier; e.classList.add('down');
      if (o.key) this.press(o.key);
      if (o.mouse) this.mouse(o.mouse, true);
      if (o.tap) this.tap(o.tap);
      if (o.both) { id.lx = t.clientX; id.ly = t.clientY; }
    }, { passive: false });
    e.addEventListener('touchmove', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      if (!o.both) return;
      for (const t of ev.changedTouches) if (t.identifier === id.v) { this.lookBy(t.clientX - id.lx, t.clientY - id.ly); id.lx = t.clientX; id.ly = t.clientY; }
    }, { passive: false });
    const end = (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      if (id.v === null) return; id.v = null; e.classList.remove('down');
      if (o.key) this.release(o.key);
      if (o.mouse) this.mouse(o.mouse, false);
    };
    e.addEventListener('touchend', end, { passive: false }); e.addEventListener('touchcancel', end, { passive: false });
  },

  // ---------------------------------------------------------------- stick and look
  lookBy(dx, dy) {
    const p = Game.player; if (!p) return;
    if (window.VEH && VEH.seated) { VEH.mdx += dx * 1.5; VEH.mdy += dy * 1.5; }
    else if (BX.input.mouseClaimed) { BX.input.mouseDX += dx * 1.7; BX.input.mouseDY += dy * 1.7; }
    else p.look(dx * 1.7, dy * 1.7);
  },
  padStart(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.42 && this.stick.id === null) {
        const s = this.stick; s.id = t.identifier; s.ox = t.clientX; s.oy = t.clientY; s.x = s.y = 0;
        this.base.classList.remove('idle'); this.placeBase(t.clientX, t.clientY);
      } else if (this.look.id === null) { this.look.id = t.identifier; this.look.x = t.clientX; this.look.y = t.clientY; }
    }
  },
  padMove(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === this.stick.id) {
        const s = this.stick, max = Math.min(innerWidth, innerHeight) * 0.11;
        let dx = t.clientX - s.ox, dy = t.clientY - s.oy; const d = Math.hypot(dx, dy);
        if (d > max) { dx = dx / d * max; dy = dy / d * max; }
        s.x = dx / max; s.y = dy / max; this.knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      } else if (t.identifier === this.look.id) { this.lookBy(t.clientX - this.look.x, t.clientY - this.look.y); this.look.x = t.clientX; this.look.y = t.clientY; }
    }
  },
  padEnd(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === this.stick.id) { const s = this.stick; s.id = null; s.x = s.y = 0; this.base.classList.add('idle'); this.placeBase(0.13 * innerWidth + 8, innerHeight - 0.2 * Math.min(innerWidth, innerHeight) - 8); }
      if (t.identifier === this.look.id) this.look.id = null;
    }
  },
  // the stick presses the movement keys
  applyStick() {
    const p = Game.player; if (!p) return;
    const s = this.stick, dz = 0.28, on = (code, v) => { if (v) { p.keys.add(code); BX.input.keys.add(code); } else if (this._sk.has(code)) { p.keys.delete(code); BX.input.keys.delete(code); } if (v) this._sk.add(code); else this._sk.delete(code); };
    this._sk = this._sk || new Set();
    on('KeyW', s.y < -dz); on('KeyS', s.y > dz); on('KeyA', s.x < -dz); on('KeyD', s.x > dz);
    const veh = !!(window.VEH && VEH.seated);
    on('ShiftLeft', !veh && Math.hypot(s.x, s.y) > 0.95);
  },

  update() {
    const show = this.visible();
    if (show !== this._shown) { this._shown = show; this.root.classList.toggle('show', show); if (!show) this.releaseAll(); }
    if (!show) return;
    const veh = !!(window.VEH && VEH.seated), cls = veh ? this.vehClass() : '', mode = veh ? 'veh:' + cls : 'foot';
    if (mode !== this.mode) { this.releaseAll(); this.mode = mode; if (veh) this.vehButtons(cls); }
    const net = !!(window.NetSync && NetSync.active);
    for (const [name, b] of Object.entries(this.btns)) {
      const o = b.className; // class list is cheap to compare, so only touch it on a change
      let hide = false;
      if (name === 'cheats' || name === 'pause' || name === 'fire') hide = false;
      else if (name === 'aim') hide = veh;
      else if (name === 'chat') hide = !net;
      else if (['jump', 'crouch', 'use', 'inv'].includes(name)) hide = veh;
      else if (['gas', 'brake', 'up', 'down', 'boost'].includes(name)) hide = !veh || !!(b._vhide); // BX: per class
      else if (['exit', 'view'].includes(name)) hide = !veh;
      if (hide !== (b._hide || false)) { b._hide = hide; b.classList.toggle('hide', hide); }
    }
    this.applyStick();
  },
  // BX: the vehicle buttons follow the keys of each class: planes throttle on Shift and C (the stick pitches and
  // turns), things that climb go up on Shift and down on C, cars and boats have gas, brake, handbrake and boost
  vehClass() { const d = VEH.seated.v.def, p = d.phys; return p === 'plane' ? 'plane' : (p === 'heli' || p === 'jetpack' || p === 'airship' || p === 'lander' || (p === 'boat' && d.hull && d.hull.sub)) ? 'climb' : 'drive'; },
  vehButtons(cls) {
    const L = { plane: { gas: ['THR UP', 'ShiftLeft'], brake: ['THR DOWN', 'KeyC'] }, climb: { up: ['UP', 'ShiftLeft'], down: ['DOWN', 'KeyC'] }, drive: { gas: ['GAS', 'KeyW'], brake: ['BRAKE', 'KeyS'], up: ['HANDBRAKE', 'Space'], boost: ['BOOST', 'ShiftLeft'] } }[cls];
    for (const name of ['gas', 'brake', 'up', 'down', 'boost']) {
      const b = this.btns[name]; if (!b) continue;
      const m = L[name]; b._vhide = !m;
      if (m) { if (b._o) b._o.key = m[1]; if (b.textContent !== m[0]) b.textContent = m[0]; }
    }
  },
  releaseAll() {
    const p = Game.player;
    for (const code of ['Space', 'KeyC', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'ArrowUp', 'ArrowDown']) { if (p) p.keys.delete(code); BX.input.keys.delete(code); }
    if (this._sk) this._sk.clear();
    if (p) { p.mouse.left = p.mouse.right = false; }
    BX.input.keys.delete('Mouse0'); BX.input.keys.delete('Mouse2');
    for (const b of Object.values(this.btns)) b.classList.remove('down');
    this.stick.id = null; this.stick.x = this.stick.y = 0; this.look.id = null; this.knob.style.transform = 'translate(0,0)';
  },
};
BX.register({ name: 'touch', order: 80, init() { Touch.init(); }, update() { Touch.update(); } });
