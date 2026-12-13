// ================================================================ BX: signs and dyes
// A sign is a block (on a post, or hung on a wall) that you write up to four short lines on. Place one and a box
// opens to type the text; right click it later to change it. Hold a dye and right click a sign to colour its text.
// The words are drawn as small flat pieces on the board (one mesh for all the nearby signs), so they are lit like
// everything else. Sign text is saved with the world, and online it goes through the host to everyone (message 52)
// and the host sends every sign to a player who joins.

const SIGN_LINES = 4, SIGN_CHARS = 18;
const DYES = [
  ['black', 'Black Dye', [0.06, 0.05, 0.05]], ['white', 'White Dye', [0.95, 0.95, 0.93]], ['red', 'Red Dye', [0.78, 0.1, 0.08]],
  ['yellow', 'Yellow Dye', [0.95, 0.78, 0.1]], ['blue', 'Blue Dye', [0.1, 0.25, 0.8]], ['green', 'Green Dye', [0.12, 0.5, 0.14]],
  ['orange', 'Orange Dye', [0.95, 0.45, 0.06]], ['purple', 'Purple Dye', [0.45, 0.14, 0.65]], ['pink', 'Pink Dye', [0.96, 0.5, 0.68]],
  ['cyan', 'Cyan Dye', [0.1, 0.65, 0.72]], ['glow', 'Glow Ink', [1.0, 0.85, 0.45]],
];
for (const [k, name] of DYES) defItem('dye_' + k, name);
// dyes from flowers and the like; mixing two dyes makes two of a new one
shapeless(['flower_red'], 'dye_red', 2); shapeless(['flower_yellow'], 'dye_yellow', 2); shapeless(['flower_blue'], 'dye_blue', 2);
shapeless(['flower_white'], 'dye_white', 2); shapeless(['coal'], 'dye_black', 2); shapeless(['cactus'], 'dye_green', 2); shapeless(['fern'], 'dye_green', 1);
shapeless(['berries'], 'dye_purple', 1); shapeless(['dye_red', 'dye_yellow'], 'dye_orange', 2); shapeless(['dye_red', 'dye_blue'], 'dye_purple', 2);
shapeless(['dye_red', 'dye_white'], 'dye_pink', 2); shapeless(['dye_blue', 'dye_green'], 'dye_cyan', 2); shapeless(['lantern_shard'], 'dye_glow', 2);
shaped(['PPP', 'PPP', ' S '], { P: 'planks', S: 'stick' }, 'sign', 3);
BOOK_FIND.dye_red = 'craft from an Emberbell (red flower)'; BOOK_FIND.dye_black = 'craft from coal';

const SIGN_MSG = 52;
const Signs = {
  data: new Map(), // "x,y,z" -> { text, color }
  _dirty: true, _mesh: null, _mat: null, _at: null, _sweepT: 0, editing: null,
  clear() { this.data.clear(); this._dirty = true; },
  save() { return [...this.data].map(([k, s]) => [k, s.text, s.color]); },
  load(list) { this.clear(); for (const [k, t, c] of list || []) this.data.set(k, { text: this.clean(t), color: c | 0 }); },
  clean(t) { return String(t || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').split('\n').slice(0, SIGN_LINES).map((l) => l.slice(0, SIGN_CHARS)).join('\n'); },
  online() { return typeof NET !== 'undefined' && NET.active && typeof NetSync !== 'undefined'; },
  // set a sign's text and colour here, and pass it on (clients to the host, the host to everyone)
  set(key, text, color, fromNet) {
    text = this.clean(text); color = clamp(color | 0, 0, DYES.length - 1);
    this.data.set(key, { text, color }); this._dirty = true;
    if (!this.online() || fromNet === 'host') return;
    const [x, y, z] = key.split(',').map(Number), w = new NetW(64).f32(x).f32(y).f32(z).u8(color).str(text);
    if (NetSync.isHost) NET.send(SIGN_MSG, w, { reliable: true }); else NET.send(SIGN_MSG, w, { to: 'host', reliable: true });
  },
  // right click on a sign: a dye in hand colours the text, anything else opens the text box
  use(hit) {
    const key = hit.x + ',' + hit.y + ',' + hit.z, p = Game.player, slot = p.inventory.slots[p.selected];
    const cur = this.data.get(key) || { text: '', color: 0 };
    if (slot && /^dye_/.test(slot.k)) {
      const ci = DYES.findIndex((d) => 'dye_' + d[0] === slot.k);
      if (ci >= 0 && ci !== cur.color) {
        this.set(key, cur.text, ci);
        if (p.mode !== 'creative') { slot.n--; if (slot.n <= 0) p.inventory.slots[p.selected] = null; }
        Audio.play('cloth', 0.6); Viewmodel.swing(); BX.hud.message('Sign text is now ' + DYES[ci][1].replace(/ Dye| Ink/, '').toLowerCase());
      }
      return;
    }
    this.edit(key);
  },
  edit(key) {
    const cur = this.data.get(key) || { text: '', color: 0 };
    const panel = UI._openScreen('sign'); UI.container = []; UI.craftOut = null; UI.craftGrid = []; UI.bookList = null;
    this.editing = key;
    const col = el('div', 'col', panel); col.style.cssText = 'display:flex;flex-direction:column';
    el('h2', null, col, 'Sign');
    el('p', 'sub', col, 'Up to four lines. Hold a dye and right click the sign to colour the words.');
    const ta = el('textarea', 'sign-text', col); ta.rows = SIGN_LINES; ta.maxLength = SIGN_LINES * (SIGN_CHARS + 1); ta.value = cur.text; ta.spellcheck = false;
    const c = DYES[cur.color][2]; ta.style.color = `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && ta.value.split('\n').length >= SIGN_LINES) e.preventDefault(); if (e.key === 'Escape') done(); });
    ta.addEventListener('keyup', (e) => e.stopPropagation());
    ta.addEventListener('input', () => { const t = this.clean(ta.value); if (t !== ta.value) { const pos = ta.selectionStart; ta.value = t; ta.selectionStart = ta.selectionEnd = Math.min(pos, t.length); } });
    const done = () => { if (this.editing === key) { this.set(key, ta.value, (this.data.get(key) || cur).color); this.editing = null; } Game.closeScreen(); };
    const row = el('div', null, col); row.style.cssText = 'display:flex;justify-content:flex-end'; const b = el('button', 'btn', row, 'Done'); b.type = 'button'; b.addEventListener('click', done);
    setTimeout(() => ta.focus(), 30);
    // closing the screen any other way still keeps what was typed
    const prevClose = Game.closeScreen.bind(Game);
    Game.closeScreen = (...a) => { Game.closeScreen = prevClose; if (this.editing === key) { this.set(key, ta.value, (this.data.get(key) || cur).color); this.editing = null; } return prevClose(...a); };
  },
  init() {
    // a sign you just placed opens the text box
    const o = Player.prototype.placeBlock;
    Player.prototype.placeBlock = function (hit, item, game) {
      const r = o.apply(this, arguments);
      if (r && item && item.block === B.sign) {
        let x = hit.x, y = hit.y, z = hit.z; const hd = BLOCKS[hit.id];
        if (!(hd.replaceable && hit.id !== item.block)) { x += hit.nx; y += hit.ny; z += hit.nz; }
        if ((game.world.getId(x, y, z) & 255) === B.sign) setTimeout(() => Signs.edit(x + ',' + y + ',' + z), 0);
      }
      return r;
    };
    if (typeof NET === 'undefined') return;
    NET.on('msg:' + SIGN_MSG, (from, r) => {
      const x = r.f32(), y = r.f32(), z = r.f32(), color = r.u8(), text = r.str(), key = x + ',' + y + ',' + z;
      if (NetSync.isHost) this.set(key, text, color); // the host keeps it and tells everyone
      else this.set(key, text, color, 'host');
    });
    NET.on('peerjoin', (p) => {
      if (!NetSync.isHost || !p || p.id === NET.myId) return;
      for (const [key, s] of this.data) { const [x, y, z] = key.split(',').map(Number); NET.send(SIGN_MSG, new NetW(64).f32(x).f32(y).f32(z).u8(s.color).str(s.text), { to: p.id, reliable: true }); }
    });
  },
  update(dt) {
    const w = Game.world, p = Game.player; if (!w || !p) return;
    // a sign whose block is gone loses its words
    if ((this._sweepT -= dt) <= 0) {
      this._sweepT = 1;
      for (const key of [...this.data.keys()]) { const [x, y, z] = key.split(',').map(Number); if (w.isLoaded(x, z) && (w.getId(x, y, z) & 255) !== B.sign) { this.data.delete(key); this._dirty = true; } }
    }
    if (!this._at || this._dirty || p.pos.distanceToSquared(this._at) > 256) this._build(p.pos);
  },
  // canvas text -> runs of lit pixels -> flat pieces on the board, for every sign within 72 m
  _build(at) {
    this._dirty = false; this._at = (this._at || at.clone()).copy(at);
    if (this._mesh) { Pipeline.scenes.gbuf.remove(this._mesh); this._mesh.geometry.dispose(); this._mesh = null; }
    const mb = new ModelBuilder(), W = 192, H = 96, BW = 0.84, BH = 0.42;
    const cv = this._cv || (this._cv = document.createElement('canvas')); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    let n = 0;
    for (const [key, s] of this.data) {
      if (!s.text.trim()) continue;
      const [x, y, z] = key.split(',').map(Number);
      if ((x + 0.5 - at.x) ** 2 + (z + 0.5 - at.z) ** 2 > 72 * 72) continue;
      const meta = Game.world.getMeta ? Game.world.getMeta(x, y, z) : (Game.world.getBlock(x, y, z) >> 8);
      const f = BED_DIR[meta & 3], wall = (meta & 4) !== 0, F = [f[0], 0, f[1]], S = [f[1], 0, -f[0]];
      const bz = (wall ? -0.455 : 0) + 0.045, by = wall ? 0.5 : 0.78;
      const cx = x + 0.5 + F[0] * bz, cy = y + by, cz = z + 0.5 + F[2] * bz;
      g.clearRect(0, 0, W, H); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const lines = s.text.split('\n'); g.font = '600 19px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const lh = H / SIGN_LINES, y0 = H / 2 - (lines.length - 1) * lh / 2;
      lines.forEach((l, i) => { let fs = 19; while (fs > 10 && g.measureText(l).width > W - 8) { fs--; g.font = `600 ${fs}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; } g.fillText(l, W / 2, y0 + i * lh); g.font = '600 19px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; });
      const px = g.getImageData(0, 0, W, H).data, dye = DYES[s.color] || DYES[0];
      const o = { color: dye[2], rough: 0.75, metal: 0, emissive: dye[0] === 'glow' ? 1.6 : 0 };
      const put = (x0, x1, r0, r1) => { // pixel columns x0..x1, rows r0..r1 (inclusive)
        const a0 = (x0 / W - 0.5) * BW, a1 = ((x1 + 1) / W - 0.5) * BW, h0 = (0.5 - (r1 + 1) / H) * BH, h1 = (0.5 - r0 / H) * BH;
        const P = (a, h) => [cx + S[0] * a, cy + h, cz + S[2] * a];
        mb.quad([P(a0, h0), P(a1, h0), P(a1, h1), P(a0, h1)], [[0, 0], [1, 0], [1, 1], [0, 1]], o, [F, F, F, F]);
      };
      // runs on each row, merged down while the same run continues on the next row
      let open = new Map();
      for (let r = 0; r <= H; r++) {
        const next = new Map();
        if (r < H) for (let c = 0; c < W; c++) { if (px[(r * W + c) * 4 + 3] < 110) continue; const c0 = c; while (c + 1 < W && px[(r * W + c + 1) * 4 + 3] >= 110) c++; const k = c0 * 1000 + c; next.set(k, open.has(k) ? open.get(k) : r); }
        for (const [k, r0] of open) if (!next.has(k) || next.get(k) !== r0) put(Math.floor(k / 1000), k % 1000, r0, r - 1);
        open = next;
      }
      n++;
    }
    this.count = n;
    if (!n) return;
    if (!this._mat) this._mat = makeModelMaterial();
    this._mesh = new THREE.Mesh(mb.geometry(), this._mat); this._mesh.frustumCulled = false;
    Pipeline.scenes.gbuf.add(this._mesh);
  },
  // the item pictures for dyes: a little cloth pouch of colour
  itemModel(mb, key) {
    if (!/^dye_/.test(key)) return false;
    const d = DYES.find((q) => 'dye_' + q[0] === key); if (!d) return false;
    const c = d[2], tie = [0.55, 0.42, 0.28];
    mb.ellipsoid ? mb.ellipsoid([0, -0.08, 0], [0.32, 0.3, 0.32], 12, 8, { color: c, rough: 0.6, emissive: d[0] === 'glow' ? 1 : 0 }) : mb.box([0, -0.08, 0], [0.3, 0.28, 0.3], { color: c, rough: 0.6 });
    mb.box([0, 0.24, 0], [0.12, 0.06, 0.12], { color: c, rough: 0.6 });
    mb.box([0, 0.19, 0], [0.15, 0.03, 0.15], { color: tie, rough: 0.8 });
    return true;
  },
};
window.Signs = Signs;
BX.register({ name: 'signs', init() { Signs.init(); }, update(dt) { Signs.update(dt); }, itemModel(mb, key) { return Signs.itemModel(mb, key); } });
