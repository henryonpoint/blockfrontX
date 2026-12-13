// ================================================================ BX: every world kept, each one resumable
// Each world you play (new games, and online games you host or join) has its own id and its own save, kept in the
// browser's IndexedDB (room for big worlds; localStorage only held one). A small list of the worlds (name, area,
// mode, day, when last played, online or not) sits in localStorage for the title screen. The old single save is
// moved into the list the first time. Leaving the page writes the latest save to localStorage at once, because a
// database write may not finish while the page closes; it is moved into the database on the next visit.

const WORLDS_KEY = 'bfx.worlds', WORLDS_PENDING = 'bfx.worlds.pending';
const AREA_TITLES = { heartlands: 'The Heartlands', harbor: 'Harbor City', ironcoast: 'Iron Coast', atoll: 'The Atoll', dynasty: 'The Sun Dynasty', frostspire: 'Frostspire', fareast: 'The Far East', moon: 'Selene Base' };
const Worlds = {
  _db: null,
  db() {
    if (this._db) return this._db;
    this._db = new Promise((res, rej) => {
      const r = indexedDB.open('blockfrontx', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('worlds');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return this._db;
  },
  async _tx(mode, fn) { const db = await this.db(); return new Promise((res, rej) => { const t = db.transaction('worlds', mode), st = t.objectStore('worlds'); const q = fn(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); },
  put(id, data) { return this._tx('readwrite', (s) => s.put(data, id)); },
  get(id) { return this._tx('readonly', (s) => s.get(id)); },
  del(id) { return this._tx('readwrite', (s) => s.delete(id)); },
  list() { try { const l = JSON.parse(localStorage.getItem(WORLDS_KEY) || '[]'); return Array.isArray(l) ? l.sort((a, b) => (b.last || 0) - (a.last || 0)) : []; } catch (e) { return []; } },
  _setList(l) { try { localStorage.setItem(WORLDS_KEY, JSON.stringify(l)); } catch (e) { /* storage unavailable */ } },
  meta(id) { return this.list().find((w) => w.id === id) || null; },
  newId() { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },
  // what the list shows for a save
  describe(id, d, extra) {
    const s = d.session || {}, old = this.meta(id) || {};
    return Object.assign({ id, name: old.name || this.defaultName(s), created: old.created || Date.now() }, old, {
      area: s.area || 'heartlands', match: s.netMatch || s.match || 'sandbox', mode: d.player && d.player.mode, day: d.day, last: Date.now(), online: !!s.online || !!old.online, host: !!s.host || !!old.host, room: s.room || old.room,
    }, extra || {});
  },
  defaultName(s) { const n = (AREA_TITLES[s.area] || 'World') + (s.online ? ' (online)' : ''); const same = this.list().filter((w) => w.name.startsWith(n)).length; return same ? n + ' ' + (same + 1) : n; },
  async save(id, d) {
    const m = this.describe(id, d);
    const l = this.list().filter((w) => w.id !== id); l.push(m); this._setList(l);
    try { await this.put(id, d); return true; } catch (e) { console.warn('[worlds] could not save', e); return false; }
  },
  rename(id, name) { const l = this.list(); const w = l.find((q) => q.id === id); if (w) { w.name = String(name).slice(0, 40) || w.name; this._setList(l); } },
  async remove(id) { this._setList(this.list().filter((w) => w.id !== id)); try { await this.del(id); } catch (e) { /* gone already */ } },
  // the page is closing: a synchronous copy that the next visit files away
  saveNow(id, d) { try { localStorage.setItem(WORLDS_PENDING, JSON.stringify({ id, d })); } catch (e) { /* too big for localStorage: the last autosave stands */ } const l = this.list().filter((w) => w.id !== id); l.push(this.describe(id, d)); this._setList(l); },
  async init() {
    try {
      const p = JSON.parse(localStorage.getItem(WORLDS_PENDING) || 'null');
      if (p && p.id && p.d) { await this.put(p.id, p.d); }
      localStorage.removeItem(WORLDS_PENDING);
    } catch (e) { /* keep it for next time */ }
    // the single save from before becomes the first world in the list
    try {
      const old = localStorage.getItem(SAVE_KEY);
      if (old && !localStorage.getItem('bfx.worlds.migrated')) {
        const d = JSON.parse(old);
        if (d && d.v === 1) { const id = this.newId(); await this.save(id, d); }
        localStorage.setItem('bfx.worlds.migrated', '1');
      }
    } catch (e) { /* nothing to move */ }
    if (Game.state === 'title' && UI.screen !== 'newgame') UI.showTitle(Game); // the list may have grown
  },
  // the title screen's list of worlds
  show(game) {
    UI._bxStyle && UI._bxStyle();
    UI.screen = 'worlds'; UI.clearLayer(); UI.layer.classList.add('dim');
    const p = el('div', 'panel bx-new worlds', UI.layer);
    el('h2', null, p, 'Your worlds');
    const list = this.list();
    el('div', 'lead', p, list.length ? 'Every world you have played, newest first. Online worlds can be played on your own or hosted again.' : 'No worlds yet. Start a new game or play online and it will be kept here.');
    const box = el('div', 'worlds-list', p);
    for (const w of list) {
      const row = el('div', 'world-row', box);
      const t = el('div', 'world-info', row);
      el('b', null, t, w.name);
      const when = new Date(w.last || w.created || Date.now());
      el('span', null, t, [AREA_TITLES[w.area] || w.area, w.mode === 'creative' ? 'creative' : 'survival', w.match && w.match !== 'sandbox' ? w.match : null, 'day ' + (w.day || 1), w.online ? (w.host ? 'online, you hosted' : 'online, joined') : null, when.toLocaleDateString() + ' ' + when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })].filter(Boolean).join('  ·  '));
      const b = el('div', 'world-btns', row);
      UI.button(b, 'Play', () => game.continueGame(w.id), 'primary');
      if (window.Lobby && Lobby.open) UI.button(b, 'Host online', () => this.hostOnline(w.id));
      UI.button(b, 'Rename', () => { const n = prompt('Name this world', w.name); if (n && n.trim()) { this.rename(w.id, n.trim()); this.show(game); } });
      const del = UI.button(b, 'Delete', () => { if (del.dataset.sure) { this.remove(w.id).then(() => this.show(game)); } else { del.dataset.sure = '1'; del.textContent = 'Delete for good?'; } });
    }
    const foot = el('div', 'world-foot', p);
    UI.button(foot, 'New game', () => UI.showNewGame(game), list.length ? '' : 'primary');
    UI.button(foot, 'Back', () => game.showTitle());
  },
  // open a room that plays this saved world: same seed, area and mode, its edits, and your own place and things
  async hostOnline(id) {
    let d = null; try { d = await this.get(id); } catch (e) { d = null; }
    if (!d) { UI.toast('That world could not be read'); return; }
    const s = d.session || {}, m = this.meta(id) || {};
    NetSync.resumeData = d; NetSync.resumeId = id;
    // straight into a room for this world: its seed, area and mode; no new world form
    Lobby.open();
    Lobby.form = Object.assign(Lobby.form || { max: 8, pub: false, cheats: true }, { name: (m.name || 'My world').slice(0, 24), area: s.area || 'heartlands', mode: d.player && d.player.mode === 'creative' ? 'creative' : 'survival', match: s.netMatch && s.netMatch !== 'sandbox' ? s.netMatch : 'free' });
    if (Lobby.form.max === undefined) Lobby.form.max = 8;
    await Lobby.hostNow();
    if (NET.active) UI.toast('Hosting ' + (m.name || 'your world') + ': everything you built comes with it. Press Start when your friends are in.');
  },
};
window.Worlds = Worlds;

// the host's room starts from the saved world, and once in, you are back where you were with your things
BX.on('netstart', () => {
  const d = NetSync.resumeData; if (!d || !NetSync.isHost) return;
  NetSync.resumeData = null;
  Game.worldId = NetSync.resumeId;
  try {
    Game.player.load(d.player); Game.mode = d.player.mode; Game.time = d.time; Game.day = d.day; Game.stats = d.stats || Game.stats;
    if (window.Signs) Signs.load(d.signs);
    for (const [k, slots] of d.chests || []) { const inv = new Inventory(27); inv.load(slots); Game.chests.set(k, inv); }
  } catch (e) { console.warn('[worlds] could not restore the player', e); }
});
BX.register({ name: 'worlds', init() { Worlds.init(); } });
