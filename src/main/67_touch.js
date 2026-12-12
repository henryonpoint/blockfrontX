// ================================================================ touch controls for phones and tablets (iPhone, iPad, Android)
// Shown only on touch devices (see Touch.detect) or with ?touch=1; ?touch=0 turns them off.
// Layout (landscape): a floating move stick wherever the left thumb lands, look by dragging anywhere on the right, a big
// fire button under the right thumb with AIM (or PLACE), JUMP, DUCK, RELOAD and SWAP in a small arc, a context button that
// shows up only when it means something (ENTER near a vehicle, USE on a block you can use, START in a build phase), and a
// compact row of chips in the top left corner (MENU, PACK, MAP, MORE). MORE opens the rest: shop, console, chat, scores...
// In a vehicle the buttons follow the vehicle class (VEH.keyMap): planes THR UP and THR DOWN, things that climb UP and DOWN,
// cars GAS, BRAKE, HANDBRAKE, BOOST. Everything respects the safe areas (notch, rounded corners, home bar).
// On foot with a block in hand: a quick tap on the right side places or uses, a long press mines, drag looks.
// Aim assist is gentle: while firing a weapon the view drifts toward an enemy that is already close to the crosshair.
// Menus: touch mode makes every screen large and leavable (44 px targets, a bar with Split, Quick and Recipes on the inventory
// style screens, long press for the right click action, double tap to travel on the world map).
// The controls drive the same state as the keyboard (Player.keys, Player.mouse) and mirror into BX.input, so every system works.
// API (window.Touch): Touch.active, Touch.enable(bool), Touch.vibrate(ms), Touch.device (profile), Touch.sens (look sensitivity)
const TouchDevice = (() => {
  const ua = navigator.userAgent || '', plat = navigator.platform || '', mtp = navigator.maxTouchPoints || 0;
  const iPhone = /iPhone|iPod/.test(ua);
  // iPadOS reports itself as a Mac, so a Mac with touch points is an iPad
  const iPad = /iPad/.test(ua) || (plat === 'MacIntel' && mtp > 1) || (/Macintosh/.test(ua) && mtp > 1);
  const android = /Android/i.test(ua);
  const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const anyCoarse = !!(window.matchMedia && matchMedia('(any-pointer: coarse)').matches);
  return { iPhone, iPad, ios: iPhone || iPad, android, coarse, anyCoarse, mtp, mobileUA: /Mobile|Tablet|Silk|Kindle/i.test(ua) };
})();

const Touch = {
  active: false, forced: null, root: null, mode: '', device: TouchDevice, sens: 1,
  stick: { id: null, ox: 0, oy: 0, x: 0, y: 0 }, look: { id: null, x: 0, y: 0, x0: 0, y0: 0, t0: 0, moved: 0, mining: false },
  btns: {}, slotBtns: [], chips: {}, u: 64, phone: true, _hot: null,
  CSS: `
html.bxtouch, html.bxtouch body { overscroll-behavior: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
html.bxtouch input, html.bxtouch textarea { -webkit-user-select: text; user-select: text; font-size: 16px; }
html.bxtouch select { font-size: 16px; }
html.bxtouch canvas#view { touch-action: none; }
.bxt { position: fixed; inset: 0; z-index: 7; display: none; pointer-events: none; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
.bxt.show { display: block; }
.bxt-pad { position: absolute; inset: 0; pointer-events: auto; touch-action: none; }
.bxt-base { position: absolute; border-radius: 50%; border: 2px solid rgba(255, 255, 255, .26); background: rgba(255, 255, 255, .05); pointer-events: none; opacity: 0; transition: opacity .15s; }
.bxt-base.on { opacity: 1; }
.bxt-base.idle { opacity: .22; }
.bxt-knob { position: absolute; left: 50%; top: 50%; border-radius: 50%; background: rgba(255, 255, 255, .24); border: 1px solid rgba(255, 255, 255, .4); }
.bxt-b { position: absolute; display: flex; align-items: center; justify-content: center; text-align: center; border-radius: 50%; background: rgba(18, 24, 30, .36); border: 2px solid rgba(255, 255, 255, .24); color: rgba(255, 255, 255, .9); font-weight: 700; letter-spacing: .05em; text-shadow: 0 1px 3px #000a; touch-action: none; pointer-events: auto; -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); line-height: 1.05; }
.bxt-b.down { background: rgba(217, 183, 120, .45); border-color: rgba(243, 223, 176, .85); transform: scale(.94); }
.bxt-b.hide { display: none; }
.bxt-b.pill { border-radius: 999px; }
.bxt-b.chip { position: static; border-radius: 12px; min-width: 44px; min-height: 44px; padding: 0 12px; background: rgba(14, 18, 22, .5); }
.bxt-chips { position: absolute; display: flex; gap: 8px; flex-wrap: wrap; pointer-events: none; }
.bxt-more { position: absolute; display: none; flex-direction: column; gap: 6px; padding: 8px; border-radius: 14px; background: rgba(14, 18, 22, .86); border: 1px solid rgba(255, 255, 255, .14); pointer-events: auto; -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); max-height: 80vh; overflow: auto; }
.bxt-more.open { display: flex; }
.bxt-more .bxt-b { position: static; justify-content: flex-start; border-radius: 10px; min-height: 44px; padding: 0 16px; min-width: 150px; font-size: 14px; letter-spacing: .04em; }
.bxt-turn { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); padding: 8px 16px; border-radius: 999px; background: rgba(14, 18, 22, .78); border: 1px solid rgba(255, 255, 255, .18); color: #f3dfb0; font-size: 14px; font-weight: 600; pointer-events: none; display: none; white-space: nowrap; }
.bxt-bar { position: fixed; left: 50%; transform: translateX(-50%); z-index: 12; display: flex; gap: 8px; padding: 8px; border-radius: 14px; background: rgba(14, 18, 22, .88); border: 1px solid rgba(255, 255, 255, .16); font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
.bxt-bar button { min-height: 44px; min-width: 76px; padding: 0 16px; border-radius: 10px; border: 1px solid rgba(255, 255, 255, .22); background: rgba(36, 44, 54, .85); color: #eef0ec; font: 600 14px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; touch-action: manipulation; }
.bxt-bar button.on { background: rgba(217, 183, 120, .55); border-color: #f3dfb0; color: #fff; }
html.bxtouch .btn, html.bxtouch .panel button, html.bxtouch .panel .btn { min-height: 48px; font-size: 17px; }
html.bxtouch .panel.wide, html.bxtouch .panel.inv, html.bxtouch .palette, html.bxtouch .book-list { -webkit-overflow-scrolling: touch; touch-action: pan-y; overscroll-behavior: contain; }
html.bxtouch .grid .slot, html.bxtouch .palette .slot { touch-action: manipulation; }
html.bxtouch .hud-bottom { bottom: calc(6px + env(safe-area-inset-bottom, 0px)); }
html.bxtouch.bxt-phone { --slot: 42px; }
html.bxtouch.bxt-phone .panel.inv { --slot: 44px; }
html.bxtouch.bxt-phone .vitals { transform: scale(.82); transform-origin: bottom center; }
html.bxtouch.bxt-recipes .col.book { display: block !important; }
html.bxtouch .layer .panel.inv { padding-bottom: 78px; }
html.bxtouch .inv-close { top: 6px; right: 6px; }
html.bxtouch #bx-minimap { right: calc(8px + env(safe-area-inset-right, 0px)) !important; top: calc(8px + env(safe-area-inset-top, 0px)) !important; transform: scale(.8); transform-origin: top right; }
html.bxtouch.bxt-phone #bx-minimap { transform: scale(.5); }
html.bxtouch.bxt-phone #bx-minimap > div:nth-child(2) { display: none; }
`,

  // detection
  detect() {
    const q = QS.get('touch');
    if (q === '0') return false;
    if (q === '1') return true;
    const d = TouchDevice;
    if (d.iPhone || d.iPad) return true;                         // iPadOS shows up as a Mac with touch points, handled in TouchDevice
    if (d.android && (d.coarse || d.anyCoarse || d.mtp > 0)) return true;
    return d.coarse && d.mtp > 0 && d.mobileUA;                  // a touch laptop with a mouse keeps the keyboard layout
  },
  enable(on) { this.active = !!on; this.forced = !!on; this.apply(); },
  visible() { return this.active && Game.state === 'playing' && !!Game.player && !Game.hideHud; },
  vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not supported */ } },
  // pointers that count as fingers (a mouse counts only when the controls were forced on, for desktop testing)
  ok(e) { return e.pointerType === 'touch' || e.pointerType === 'pen' || (this.forced === true && e.pointerType === 'mouse'); },

  init() {
    window.Touch = this; if (window.__ashlar) window.__ashlar.Touch = this;
    try { const s = JSON.parse(localStorage.getItem('bfx.touch') || '{}'); if (s.sens) this.sens = clamp(+s.sens || 1, 0.3, 3); } catch (e) { /* storage unavailable */ }
    this.active = this.detect();
    const st = document.createElement('style'); st.textContent = this.CSS; document.head.appendChild(st);
    const root = this.root = document.createElement('div'); root.className = 'bxt'; document.body.appendChild(root);
    const pad = this.pad = document.createElement('div'); pad.className = 'bxt-pad'; root.appendChild(pad);
    this.base = document.createElement('div'); this.base.className = 'bxt-base idle'; this.knob = document.createElement('div'); this.knob.className = 'bxt-knob'; this.base.appendChild(this.knob); root.appendChild(this.base);
    const mk = (cls, parent) => { const e = document.createElement('div'); e.className = cls; (parent || root).appendChild(e); return e; };
    // seven round buttons whose meaning depends on the mode (on foot, per vehicle class), and a context pill
    for (let i = 0; i < 7; i++) { const e = mk('bxt-b'); this.slotBtns.push(e); this.bindButton(e, { slot: i }); }
    this.ctx = mk('bxt-b pill'); this.bindButton(this.ctx, { ctx: true });
    // chips in the top left corner
    this.chipBox = mk('bxt-chips');
    const chip = (name, label, fn, o = {}) => { const e = mk('bxt-b chip', this.chipBox); e.textContent = label; this.chips[name] = e; this.bindButton(e, Object.assign({ fn }, o)); return e; };
    chip('pause', 'MENU', () => Game.pause());
    chip('pack', 'PACK', () => { const p = Game.player; p.keys.clear(); p.mouse.left = p.mouse.right = false; UI.openInventory(); });
    chip('map', 'MAP', () => { if (window.WorldMap) WorldMap.open(); });
    chip('view', 'VIEW', () => { if (window.VEH) VEH.cycleView(); });
    chip('more', 'MORE', () => this.toggleMore());
    // the MORE list
    this.more = mk('bxt-more');
    const item = (label, fn, o) => { const e = mk('bxt-b', this.more); e.textContent = label; this.bindButton(e, Object.assign({ fn: () => { this.toggleMore(false); fn(); } }, o || {})); e._when = (o && o.when) || null; return e; };
    this.moreItems = [
      item('Shop', () => this.key('KeyB')),
      item('Cheat console', () => { if (window.Cheats) Cheats.toggle(); }),
      item('Chat', () => { if (window.NetChat) NetChat.open(); }, { when: () => !!(window.NetSync && NetSync.active) }),
      item('Vehicles menu', () => this.key('KeyH'), { when: () => !!(window.VEH && VEH.canSpawnMenu && VEH.canSpawnMenu()) && !VEH.seated }),
      item('Minimap on or off', () => this.key('Comma')),
      item('Drop item', () => this.key('KeyQ'), { when: () => !(window.VEH && VEH.seated) }),
      item('Hints', () => this.key('KeyH'), { when: () => !!(window.VEH && VEH.seated) }),
      item('Lights', () => this.key('KeyL'), { when: () => !!(window.VEH && VEH.seated) }),
      item('Full screen', () => this.fullscreen(), { when: () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) && !(document.fullscreenElement || document.webkitFullscreenElement) }),
    ];
    // a scoreboard button that is held (Battle) and a start button for the build phases
    this.scores = mk('bxt-b chip'); this.scores.textContent = 'SCORES'; this.scores.style.position = 'absolute'; this.bindButton(this.scores, { key: 'Tab' });
    this.go = mk('bxt-b pill'); this.bindButton(this.go, { fn: () => this.key('KeyN') });
    this.turn = mk('bxt-turn'); this.turn.textContent = 'Turn your phone sideways for the best view';
    // the look and stick area
    pad.addEventListener('pointerdown', (e) => this.padDown(e));
    pad.addEventListener('pointermove', (e) => this.padMove(e));
    pad.addEventListener('pointerup', (e) => this.padUp(e));
    pad.addEventListener('pointercancel', (e) => this.padUp(e));
    pad.addEventListener('lostpointercapture', (e) => this.padUp(e));
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
    // the first real touch turns the controls on even where the device says it has a mouse
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !this.active && this.forced === null) { this.active = true; this.apply(); } }, { passive: true, capture: true });
    // no page zoom, no scroll bounce, no selection while playing
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => { if (this.active) e.preventDefault(); }, { passive: false });
    document.addEventListener('touchmove', (e) => { if (!this.active) return; if (Game.state === 'playing' || e.touches.length > 1) { if (!e.target.closest || !e.target.closest('.panel, .palette, .book-list, .bxt-more, canvas')) e.preventDefault(); else if (e.touches.length > 1 && !(e.target.closest && e.target.closest('canvas'))) e.preventDefault(); } }, { passive: false });
    document.addEventListener('dblclick', (e) => { if (this.active && e.target.tagName !== 'INPUT') e.preventDefault(); }, { passive: false });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('resize', () => this.layout());
    addEventListener('orientationchange', () => setTimeout(() => this.layout(), 250));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    this.hookMenus();
    this.apply();
  },
  // turn the touch mode on or off for the page and the game
  apply() {
    const on = this.active;
    const h = document.documentElement; h.classList.toggle('bxtouch', on);
    this.layout();
    if (on && window.Game && !Game._captureOrig) { Game._captureOrig = Game.captureMouse; Game.captureMouse = function () { /* no pointer lock on touch screens */ }; }
    else if (!on && window.Game && Game._captureOrig) { Game.captureMouse = Game._captureOrig; Game._captureOrig = null; }
    if (this.root) this.root.classList.toggle('show', this.visible());
    if (window.UI && UI.hint) UI.hint.textContent = UI.hint.textContent;
  },
  // sizes follow the short side of the screen: phones get smaller buttons than tablets
  layout() {
    if (!this.root) return;
    const w = innerWidth, h = innerHeight, mn = Math.min(w, h), mx = Math.max(w, h);
    this.phone = mn < 560 || (TouchDevice.iPhone && mn < 700);
    const u = this.u = Math.round(clamp(mn * (this.phone ? 0.2 : 0.14), 56, 104));
    document.documentElement.classList.toggle('bxt-phone', this.active && this.phone);
    const portrait = h > w;
    this.portrait = portrait;
    const S = (side) => 'env(safe-area-inset-' + side + ', 0px)';
    // thumb arc: positions are [right edge, bottom edge, size] in units of u
    const A = [
      [0.30, 0.50, 1.18],   // 0 main (FIRE, GAS, THR UP, UP)
      [1.62, 0.36, 0.84],   // 1 second (AIM or PLACE, BRAKE, THR DOWN, DOWN)
      [0.42, 1.78, 0.78],   // 2 JUMP (HANDBRAKE, GEAR)
      [1.50, 1.42, 0.62],   // 3 DUCK (BOOST)
      [2.62, 0.52, 0.64],   // 4 RELOAD (FIRE in a vehicle with guns)
      [2.52, 1.30, 0.62],   // 5 SWAP (LIGHTS)
      [0, 0, 0],            // 6 spare
    ];
    this.slotBtns.forEach((e, i) => {
      const a = A[i]; const sz = Math.round(a[2] * u);
      e.style.width = e.style.height = sz + 'px'; e.style.fontSize = Math.max(11, Math.round(u * (i === 0 ? 0.2 : 0.17))) + 'px';
      e.style.right = 'calc(' + Math.round(a[0] * u) + 'px + ' + S('right') + ')'; e.style.bottom = 'calc(' + Math.round(a[1] * u + (portrait ? u * 0.4 : 0)) + 'px + ' + S('bottom') + ')';
    });
    const c = this.ctx; c.style.width = Math.round(1.5 * u) + 'px'; c.style.height = Math.round(0.62 * u) + 'px'; c.style.fontSize = Math.round(u * 0.19) + 'px';
    c.style.right = 'calc(' + Math.round(3.5 * u) + 'px + ' + S('right') + ')'; c.style.bottom = 'calc(' + Math.round(0.58 * u + (portrait ? u * 0.4 : 0)) + 'px + ' + S('bottom') + ')';
    const cb = this.chipBox; cb.style.left = 'calc(10px + ' + S('left') + ')'; cb.style.top = 'calc(8px + ' + S('top') + ')'; cb.style.maxWidth = Math.round(mx * 0.5) + 'px';
    for (const e of Object.values(this.chips)) e.style.fontSize = (this.phone ? 12 : 14) + 'px';
    this.more.style.left = 'calc(10px + ' + S('left') + ')'; this.more.style.top = 'calc(' + (this.phone ? 62 : 66) + 'px + ' + S('top') + ')';
    this.scores.style.left = 'calc(10px + ' + S('left') + ')'; this.scores.style.top = 'calc(' + (this.phone ? 116 : 124) + 'px + ' + S('top') + ')'; this.scores.style.fontSize = (this.phone ? 12 : 14) + 'px';
    this.go.style.left = '50%'; this.go.style.transform = 'translateX(-50%)'; this.go.style.top = 'calc(60px + ' + S('top') + ')'; this.go.style.height = '44px'; this.go.style.padding = '0 20px'; this.go.style.fontSize = (this.phone ? 13 : 15) + 'px';
    const bs = Math.round(u * 2.2); this.base.style.width = this.base.style.height = bs + 'px'; this.base.style.margin = (-bs / 2) + 'px 0 0 ' + (-bs / 2) + 'px';
    const ks = Math.round(u * 0.9); this.knob.style.width = this.knob.style.height = ks + 'px'; this.knob.style.margin = (-ks / 2) + 'px 0 0 ' + (-ks / 2) + 'px';
    this.placeIdle();
    this._mode = null; // buttons are assigned again on the next update
  },
  placeIdle() { if (this.stick.id === null) this.placeBase(Math.max(this.u * 1.7, innerWidth * 0.14), innerHeight - this.u * 1.6 - (this.portrait ? this.u * 0.4 : 0), false); },
  placeBase(x, y, on) { this.base.style.left = x + 'px'; this.base.style.top = y + 'px'; this.base.classList.toggle('on', !!on); this.base.classList.toggle('idle', !on); this.knob.style.transform = 'translate(0,0)'; },
  toggleMore(on) { const open = on === undefined ? !this.more.classList.contains('open') : !!on; this.more.classList.toggle('open', open); this.chips.more.classList.toggle('down', open); },
  fullscreen() { const d = document.documentElement; try { (d.requestFullscreen || d.webkitRequestFullscreen).call(d); if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* refused */ } },

  // keys and buttons
  press(code) {
    const p = Game.player; if (!p) return;
    p.keys.add(code); BX.input.keys.add(code); BX.input.pressedSet.add(code);
  },
  release(code) { const p = Game.player; if (p) p.keys.delete(code); BX.input.keys.delete(code); },
  // a tap of a key the keyboard layout uses (reload, shop, map...): the same events a real key would make
  key(code) {
    const k = { KeyB: 'b', KeyH: 'h', KeyN: 'n', KeyQ: 'q', KeyL: 'l', KeyE: 'e', KeyR: 'r', KeyV: 'v', KeyG: 'g', KeyF: 'f', Comma: ',', Tab: 'Tab' }[code] || '';
    dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, key: k, bubbles: true }));
  },
  mouse(which, on) {
    const p = Game.player; if (!p) return;
    const code = which === 'left' ? 'Mouse0' : 'Mouse2';
    if (on) { BX.input.keys.add(code); BX.input.pressedSet.add(code); if (which === 'left') p.attackCd = Math.min(p.attackCd, 0.05); else p.useCd = 0; } else BX.input.keys.delete(code);
    p.mouse[which] = on;
  },
  // press for a moment (placing a block, using a door)
  pulse(which, ms) { this.mouse(which, true); setTimeout(() => { if (!this.held(which)) this.mouse(which, false); }, ms || 110); },
  held(which) { for (const e of this.slotBtns) if (e._down && e._o && e._o.mouse === which) return true; return false; },
  // one handler for every button: o = { slot } | { ctx } | { fn } | { key } | { mouse } and the action the mode gave it
  bindButton(e, o) {
    e._b = o; e._id = null;
    e.addEventListener('pointerdown', (ev) => {
      if (!this.ok(ev) || e._id !== null) return;
      ev.preventDefault(); ev.stopPropagation();
      try { e.setPointerCapture(ev.pointerId); } catch (x) { /* not capturable */ }
      e._id = ev.pointerId; e._down = true; e.classList.add('down'); e._lx = ev.clientX; e._ly = ev.clientY;
      this.vibrate(8);
      const a = e._act || o;
      if (a.key) this.press(a.key);
      if (a.mouse) this.mouse(a.mouse, true);
      if (a.fn) a.fn();
      if (a.keytap) this.key(a.keytap);
      if (a.tap) this.tap(a.tap);
    });
    e.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== e._id) return;
      ev.preventDefault();
      const a = e._act || o;
      if (a.look) { this.lookBy(ev.clientX - e._lx, ev.clientY - e._ly); e._lx = ev.clientX; e._ly = ev.clientY; }
    });
    const end = (ev) => {
      if (ev.pointerId !== e._id) return;
      e._id = null; e._down = false; e.classList.remove('down');
      const a = e._act || o;
      if (a.key) this.release(a.key);
      if (a.mouse) this.mouse(a.mouse, false);
      if (a.up) a.up();
    };
    e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end); e.addEventListener('lostpointercapture', end);
    e.addEventListener('contextmenu', (ev) => ev.preventDefault());
  },
  tap(name) {
    if (name === 'exit') { if (window.VEH) VEH.exit(); }
    else if (name === 'enter') this.key('KeyE');
    else if (name === 'swap') { const p = Game.player; if (p) p.selected = (p.selected + 1) % 9; }
  },

  // stick and look
  // look by a drag of dx, dy screen pixels
  lookBy(dx, dy) {
    const p = Game.player; if (!p) return;
    const k = 2.1 * this.sens;
    if (window.VEH && VEH.seated) { VEH.mdx += dx * 1.5 * this.sens; VEH.mdy += dy * 1.5 * this.sens; }
    else if (BX.input.mouseClaimed) { BX.input.mouseDX += dx * k; BX.input.mouseDY += dy * k; }
    else p.look(dx * k, dy * k);
    this._lookT = performance.now();
  },
  hitRect(el, x, y) { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; },
  padDown(e) {
    if (!this.ok(e)) return;
    e.preventDefault();
    const x = e.clientX, y = e.clientY;
    // the hotbar and the minimap sit under the pad, so a touch on them is handled here
    if (UI.hotSlots && !(window.VEH && VEH.seated)) { for (let i = 0; i < 9; i++) if (this.hitRect(UI.hotSlots[i], x, y)) { Game.player.selected = i; this.vibrate(6); return; } }
    if (window.Minimap && this.hitRect(Minimap.frame, x, y) && Minimap.frame.offsetParent) { this.toggleMore(false); if (window.WorldMap) WorldMap.open(); return; }
    this.toggleMore(false);
    try { this.pad.setPointerCapture(e.pointerId); } catch (x2) { /* not capturable */ }
    if (x < innerWidth * 0.42 && this.stick.id === null) {
      const s = this.stick; s.id = e.pointerId; s.ox = x; s.oy = y; s.x = s.y = 0;
      this.placeBase(x, y, true);
    } else if (this.look.id === null) {
      const l = this.look; l.id = e.pointerId; l.x = l.x0 = x; l.y = l.y0 = y; l.t0 = performance.now(); l.moved = 0; l.mining = false;
    }
  },
  padMove(e) {
    if (e.pointerId === this.stick.id) {
      e.preventDefault();
      const s = this.stick, max = this.u * 0.95;
      let dx = e.clientX - s.ox, dy = e.clientY - s.oy; const d = Math.hypot(dx, dy);
      if (d > max) { dx = dx / d * max; dy = dy / d * max; }
      s.x = dx / max; s.y = dy / max; this.knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    } else if (e.pointerId === this.look.id) {
      e.preventDefault();
      const l = this.look;
      l.moved = Math.max(l.moved, Math.hypot(e.clientX - l.x0, e.clientY - l.y0));
      this.lookBy(e.clientX - l.x, e.clientY - l.y); l.x = e.clientX; l.y = e.clientY;
    }
  },
  padUp(e) {
    if (e.pointerId === this.stick.id) { const s = this.stick; s.id = null; s.x = s.y = 0; this.placeIdle(); }
    else if (e.pointerId === this.look.id) {
      const l = this.look; l.id = null;
      if (l.mining) { l.mining = false; this.mouse('left', false); }
      else if (e.type === 'pointerup' && l.moved < 14 && performance.now() - l.t0 < 260 && this.canPlace()) this.pulse('right', 120); // a quick tap places or uses
    }
  },
  // on foot with something that is not a weapon: tap to place, hold to mine
  canPlace() {
    if (Game.state !== 'playing' || !Game.player || (window.VEH && VEH.seated)) return false;
    return !this.weapon();
  },
  weapon() { try { return window.Weapons && Weapons.held ? Weapons.held() : null; } catch (e) { return null; } },
  // the stick presses the movement keys
  applyStick() {
    const p = Game.player; if (!p) return;
    const s = this.stick, dz = 0.3;
    const sk = this._sk || (this._sk = new Set());
    const on = (code, v) => { if (v) { p.keys.add(code); BX.input.keys.add(code); sk.add(code); } else if (sk.has(code)) { p.keys.delete(code); BX.input.keys.delete(code); sk.delete(code); } };
    on('KeyW', s.y < -dz); on('KeyS', s.y > dz); on('KeyA', s.x < -dz); on('KeyD', s.x > dz);
    on('ShiftLeft', !(window.VEH && VEH.seated) && Math.hypot(s.x, s.y) > 0.97);
  },

  // per frame
  update(dt) {
    this.menuUpdate();
    const show = this.visible();
    if (show !== this._shown) { this._shown = show; this.root.classList.toggle('show', show); if (!show) { this.releaseAll(); this.toggleMore(false); } }
    if (!show) return;
    const now = performance.now();
    const veh = !!(window.VEH && VEH.seated), cls = veh ? this.vehClass() : '';
    const wp = veh ? null : this.weapon();
    const seat = veh ? VEH.seated.seat : null, gun = !!(seat && seat.weapons && seat.weapons.length), gun2 = !!(gun && seat.weapons[1]);
    const mode = veh ? 'veh:' + cls + (gun ? 'g' : '') + (gun2 ? '2' : '') + (VEH.seated.v.def.phys === 'plane' ? 'p' : '') : (wp ? 'foot:weapon' : 'foot:block');
    if (mode !== this._mode) { this.releaseAll(); this._mode = mode; this.assign(veh, cls, wp, gun, gun2); }
    // the look pad: a held touch that has not moved starts mining
    const l = this.look;
    if (l.id !== null && !l.mining && l.moved < 14 && now - l.t0 > 340 && this.canPlace()) { l.mining = true; this.mouse('left', true); this.vibrate(12); }
    // context, chips and the rest, a few times a second
    if (now - (this._ctxT || 0) > 220) { this._ctxT = now; this.context(veh); }
    this.applyStick();
    this.assist(dt, veh, wp);
  },
  // give each round button its job for this mode
  assign(veh, cls, wp, gun, gun2) {
    const S = this.slotBtns;
    const set = (i, label, act) => { const e = S[i]; e._act = act; if (act) { if (e.textContent !== label) e.textContent = label; e.classList.remove('hide'); } else e.classList.add('hide'); e.classList.remove('down'); e._down = false; };
    if (!veh) {
      if (wp) { set(0, 'FIRE', { mouse: 'left', look: true }); set(1, 'AIM', { mouse: 'right' }); }
      else { set(0, 'MINE', { mouse: 'left', look: true }); set(1, 'PLACE', { mouse: 'right' }); }
      set(2, 'JUMP', { key: 'Space' }); set(3, 'DUCK', { key: 'KeyC' });
      set(4, 'RELOAD', wp ? { keytap: 'KeyR' } : null); set(5, 'SWAP', { tap: 'swap' }); set(6, '', null);
    } else {
      const plane = VEH.seated.v.def.phys === 'plane';
      const L = {
        plane: [['THR UP', { key: 'ShiftLeft' }], ['THR DOWN', { key: 'KeyC' }], ['GEAR', { keytap: 'KeyG' }], ['FLAPS', { keytap: 'KeyF' }]],
        climb: [['UP', { key: 'ShiftLeft' }], ['DOWN', { key: 'KeyC' }], null, null],
        drive: [['GAS', { key: 'KeyW' }], ['BRAKE', { key: 'KeyS' }], ['HAND BRAKE', { key: 'Space' }], ['BOOST', { key: 'ShiftLeft' }]],
      }[cls];
      for (let i = 0; i < 4; i++) set(i, L[i] ? L[i][0] : '', L[i] ? L[i][1] : null);
      set(4, 'FIRE', gun ? { mouse: 'left', look: true } : null);
      set(5, gun2 ? 'ALT' : '', gun2 ? { mouse: 'right' } : null);
      set(6, '', null);
      void plane;
    }
    this._ctxMode = null;
  },
  // the context pill: ENTER near a vehicle, EXIT in one, USE on a usable block; the chips that depend on the situation
  context(veh) {
    const p = Game.player; let label = '', act = null;
    if (veh) { label = 'EXIT'; act = { tap: 'exit' }; }
    else {
      let near = null;
      if (window.VEH && VEH.list.length) { let best = 6.5; const ex = p.pos.x, ez = p.pos.z; for (const v of VEH.list) { if (v.dead) continue; const d = Math.hypot(v.pos.x - ex, v.pos.z - ez); if (d < best && Math.abs(v.pos.y - p.pos.y) < 8) { best = d; near = v; } } }
      if (near) { label = 'ENTER'; act = { tap: 'enter' }; }
      else if (p.target && BLOCKS[p.target.id] && BLOCKS[p.target.id].use && !this.weapon()) { label = 'USE'; act = { mouse: 'right' }; }
    }
    if (label !== this._ctxLabel) { this._ctxLabel = label; this.ctx.textContent = label; this.ctx.classList.toggle('hide', !label); this.ctx._act = act; this.ctx.classList.remove('down'); }
    const net = !!(window.NetSync && NetSync.active);
    const battle = !!(window.Battle && Battle.active);
    const bb = window.BuildBattle && BuildBattle.active && BuildBattle.phase === 'build';
    const hd = window.HordeMode && HordeMode.active && HordeMode.state === 'build';
    this.chips.pack.classList.toggle('hide', veh); this.chips.view.classList.toggle('hide', !veh);
    this.scores.classList.toggle('hide', !battle);
    const gl = bb ? 'START THE BATTLE' : hd ? 'CALL THE NEXT WAVE' : '';
    this.go.classList.toggle('hide', !gl); if (gl && this.go.textContent !== gl) this.go.textContent = gl;
    for (const it of this.moreItems) it.classList.toggle('hide', !!(it._when && !it._when()));
    void net;
    const turn = this.phone && this.portrait && Game.state === 'playing' && !this._turnSeen;
    if (turn !== this._turnOn) { this._turnOn = turn; this.turn.style.display = turn ? 'block' : 'none'; if (turn) setTimeout(() => { this._turnSeen = true; this.turn.style.display = 'none'; this._turnOn = false; }, 6000); }
  },
  // the vehicle class that decides the buttons (the same split as VEH.keyMap)
  vehClass() { const d = VEH.seated.v.def, p = d.phys; return p === 'plane' ? 'plane' : (p === 'heli' || p === 'jetpack' || p === 'airship' || p === 'lander' || (p === 'boat' && d.hull && d.hull.sub)) ? 'climb' : 'drive'; },

  // gentle aim assist: while a weapon is firing, the view drifts toward an enemy that is already near the crosshair
  assist(dt, veh, wp) {
    const p = Game.player;
    if (veh || !wp || !p.mouse.left || p.dead) { this._tgt = null; return; }
    const now = performance.now();
    if (now - (this._aT || 0) > 160) {
      this._aT = now; this._tgt = null;
      const eye = p.eyePos(), dir = p.lookDir(); let best = 0.1; // radians, about 6 degrees
      for (const d of BX.damageables()) {
        if (d.isPlayer || d.civilian || !d.alive()) continue;
        if (d.team && d.team === BX.player.team) continue;
        const dx = d.pos.x - eye.x, dy = d.pos.y + (d.height || 1.6) * 0.62 - eye.y, dz = d.pos.z - eye.z, dist = Math.hypot(dx, dy, dz);
        if (dist < 2 || dist > 70) continue;
        const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / dist, ang = Math.acos(clamp(dot, -1, 1));
        if (ang < best) { best = ang; this._tgt = d; }
      }
    }
    const t = this._tgt; if (!t || !t.alive() || now - (this._lookT || 0) < 140) return; // the player's own drag always wins
    const eye = p.eyePos(), dx = t.pos.x - eye.x, dy = t.pos.y + (t.height || 1.6) * 0.62 - eye.y, dz = t.pos.z - eye.z;
    const wantYaw = Math.atan2(-dx, -dz), wantPitch = Math.asin(clamp(dy / Math.hypot(dx, dy, dz), -1, 1));
    let dyaw = wantYaw - p.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const k = Math.min(1, dt * 2.2), cap = 0.5 * dt;
    p.yaw += clamp(dyaw * k, -cap, cap); p.pitch = clamp(p.pitch + clamp((wantPitch - p.pitch) * k, -cap, cap), -1.553, 1.553);
  },

  releaseAll() {
    const p = Game.player;
    for (const code of ['Space', 'KeyC', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'ArrowUp', 'ArrowDown', 'Tab']) { if (p) p.keys.delete(code); BX.input.keys.delete(code); }
    if (this._sk) this._sk.clear();
    if (p) { p.mouse.left = p.mouse.right = false; }
    BX.input.keys.delete('Mouse0'); BX.input.keys.delete('Mouse2');
    for (const b of [...this.slotBtns, this.ctx]) { b.classList.remove('down'); b._down = false; b._id = null; }
    this.stick.id = null; this.stick.x = this.stick.y = 0; this.look.id = null; this.look.mining = false; this.knob.style.transform = 'translate(0,0)';
    if (this.base) this.placeIdle();
  },

  // menus and screens
  hookMenus() {
    // the settings screen gets a look sensitivity slider for touch
    const ss0 = UI.showSettings.bind(UI);
    UI.showSettings = (game, back) => {
      ss0(game, back);
      if (!this.active) return;
      const g = UI.layer.querySelector('.form'); if (!g) return;
      const lab = document.createElement('label'); lab.textContent = 'Touch look speed';
      const c = document.createElement('div'); c.className = 'ctl';
      const i = document.createElement('input'); i.type = 'range'; i.min = 0.3; i.max = 3; i.step = 0.05; i.value = this.sens;
      const out = document.createElement('output'); out.textContent = this.sens.toFixed(2) + 'x';
      i.addEventListener('input', () => { this.sens = +i.value; out.textContent = this.sens.toFixed(2) + 'x'; try { localStorage.setItem('bfx.touch', JSON.stringify({ sens: this.sens })); } catch (e) { /* storage unavailable */ } });
      c.appendChild(i); c.appendChild(out); g.appendChild(lab); g.appendChild(c);
    };
    // the world map: double tap travels (a double click on a mouse), and the hint says so
    if (typeof WorldMap !== 'undefined') {
      const open0 = WorldMap.open.bind(WorldMap);
      WorldMap.open = () => {
        open0();
        if (UI.screen !== 'worldmap') return;
        if (!this.active || !WorldMap.cv) return;
        const cv = WorldMap.cv; let last = null;
        cv.addEventListener('pointerup', (e) => {
          if (e.pointerType !== 'touch') return;
          const now = performance.now();
          if (last && now - last.t < 380 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 36) { cv.dispatchEvent(new MouseEvent('dblclick', { clientX: e.clientX, clientY: e.clientY, bubbles: true })); last = null; }
          else last = { t: now, x: e.clientX, y: e.clientY };
        });
        if (WorldMap.hint) WorldMap.hint.textContent = 'Pinch to zoom, drag to pan, double tap to travel' + (WorldMap._canTravel() ? '' : ' (needs cheats or creative)');
      };
    }
  },
  // inventory style screens: a bar with Split, Quick move and Recipes, and a long press for the right click action
  menuUpdate() {
    const kinds = ['craft', 'chest', 'furnace', 'creative'];
    const want = this.active && Game.state === 'screen' && kinds.includes(UI.screen);
    if (want && !this._bar) this.buildBar();
    else if (!want && this._bar) this.dropBar();
    if (this._bar) { const b = Math.max(10, Math.round(innerHeight * 0.02)); this._bar.style.bottom = 'calc(' + b + 'px + env(safe-area-inset-bottom, 0px))'; }
  },
  buildBar() {
    const bar = this._bar = document.createElement('div'); bar.className = 'bxt-bar';
    const mk = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); bar.appendChild(b); return b; };
    this._split = this._quick = false;
    const split = mk('Split', () => { this._split = !this._split; this._quick = false; split.classList.toggle('on', this._split); quick.classList.remove('on'); });
    const quick = mk('Quick move', () => { this._quick = !this._quick; this._split = false; quick.classList.toggle('on', this._quick); split.classList.remove('on'); });
    if (UI.screen === 'craft') mk('Recipes', () => document.documentElement.classList.toggle('bxt-recipes'));
    document.body.appendChild(bar);
    // slots: taps carry the Split or Quick mode, a long press is the right click
    const layer = UI.layer;
    let press = null;
    this._slotDown = (e) => {
      const slot = e.target.closest && e.target.closest('.slot'); if (!slot || e.pointerType === 'mouse') return;
      press = { slot, x: e.clientX, y: e.clientY, long: false, timer: setTimeout(() => { if (press) { press.long = true; this.slotClick(slot, 2, false); this.vibrate(14); } }, 420) };
    };
    this._slotMove = (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) { clearTimeout(press.timer); press = null; } };
    this._slotUp = (e) => {
      if (!press) return; clearTimeout(press.timer); const p = press; press = null;
      if (e.type === 'pointercancel') return;
      if (p.long) { e.preventDefault(); this._swallow = performance.now(); return; }
      if (this._split || this._quick) { this.slotClick(p.slot, this._split ? 2 : 0, this._quick); e.preventDefault(); this._swallow = performance.now(); }
    };
    // a tap also makes a mouse event after the pointer events; swallow it when the pointer handlers already acted
    this._swallowMouse = (e) => { if (performance.now() - (this._swallow || 0) < 600 && e.target.closest && e.target.closest('.slot')) { e.stopImmediatePropagation(); e.preventDefault(); } };
    layer.addEventListener('pointerdown', this._slotDown, true); layer.addEventListener('pointermove', this._slotMove, true);
    layer.addEventListener('pointerup', this._slotUp, true); layer.addEventListener('pointercancel', this._slotUp, true);
    layer.addEventListener('mousedown', this._swallowMouse, true);
    this._barLayer = layer;
  },
  slotClick(slot, button, shift) { slot.dispatchEvent(new MouseEvent('mousedown', { button, shiftKey: !!shift, bubbles: true, cancelable: true })); },
  dropBar() {
    const l = this._barLayer;
    if (l) { l.removeEventListener('pointerdown', this._slotDown, true); l.removeEventListener('pointermove', this._slotMove, true); l.removeEventListener('pointerup', this._slotUp, true); l.removeEventListener('pointercancel', this._slotUp, true); l.removeEventListener('mousedown', this._swallowMouse, true); }
    if (this._bar) this._bar.remove();
    this._bar = null; this._barLayer = null; this._split = this._quick = false; document.documentElement.classList.remove('bxt-recipes');
  },
};
BX.register({ name: 'touch', order: 80, init() { Touch.init(); }, update(dt) { Touch.update(dt); } });
