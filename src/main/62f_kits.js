// ================================================================ starter kits: every sandbox game begins armed for its era
/*
  Kits API (window.Kits)
    Kits.AREA[areaId]        weapon keys for a new sandbox game in that area (missing keys are skipped)
    Kits.starter(player, mode, session)   fill the hotbar: up to five era weapons, a pick, then building blocks.
                             Called once when a new sandbox game starts (Game.startNew is wrapped, no core edit).
                             Saved games keep whatever the player carried.
  Hotbar layout: slots 1 to 5 weapons, 6 a pick, 7 to 9 blocks (torches, planks and an era block in survival; the
  creative palette blocks in creative). Anything that was on the hotbar moves to the backpack.
*/
const Kits = {
  name: 'kits', order: 41,
  AREA: {
    dynasty: ['longbow', 'reedspear', 'kopis', 'sling', 'firepot'],
    heartlands: ['talbot', 'pell', 'corran', 'pinefrag', 'brakehorn'],
    ironcoast: ['talbot', 'pell', 'corran', 'pinefrag', 'brakehorn'],
    atoll: ['ridgeline', 'tamper', 'corran', 'pinefrag', 'brakehorn'],
    frostspire: ['vigil', 'pell', 'corran', 'pinefrag', 'brakehorn'],
    harbor: ['kestrel', 'breaker', 'warden', 'skybolt', 'modfrag'],
    moon: ['lumen', 'flare', 'corona', 'solace', 'modfrag'],
  },
  BLOCKS: { dynasty: 'mudbrick', harbor: 'concrete', moon: 'hull_panel', frostspire: 'stone_bricks' },
  init() {
    window.Kits = this;
    const start0 = Game.startNew;
    Game.startNew = async function (seedText, mode, session) {
      const r = await start0.call(this, seedText, mode, session);
      try { if (this.player && this.session && (this.session.match || 'sandbox') === 'sandbox') Kits.starter(this.player, mode, this.session); } catch (e) { console.error('kits', e); }
      return r;
    };
  },
  starter(p, mode, session) {
    const area = (session && session.area) || 'heartlands';
    const inv = p.inventory;
    const old = inv.slots.slice(0, 9).filter(Boolean);
    for (let i = 0; i < 9; i++) inv.slots[i] = null;
    let keys = (this.AREA[area] || this.AREA.heartlands).filter((k) => WEAPONS[k]);
    if (keys.length < 3) keys = (LOADOUTS[Weapons.currentEra()] || LOADOUTS.ww2).assault.filter((k) => WEAPONS[k]);
    keys.slice(0, 5).forEach((k, i) => Weapons.give(k, i));
    const pick = mode === 'creative' ? 'iron_pick' : 'stone_pick';
    if (ITEMS[pick]) inv.slots[5] = { k: pick, n: 1, d: ITEMS[pick].durability };
    const era = this.BLOCKS[area] || 'sandbags';
    const blocks = mode === 'creative' ? ['stone_bricks', 'oak_planks', 'glass'] : [['torch', 8], ['oak_planks', 24], [era, 16]];
    blocks.forEach((b, i) => { const [k, n] = Array.isArray(b) ? b : [b, 64]; if (ITEMS[k]) inv.slots[6 + i] = { k, n }; });
    // whatever was on the hotbar goes to the backpack
    for (const s of old) { if (inv.slots.some((x) => x && x.k === s.k)) continue; const j = inv.slots.findIndex((x, i) => i >= 9 && !x); if (j >= 0) inv.slots[j] = s; }
    inv.version++; p.selected = 0;
  },
};
BX.register(Kits);
