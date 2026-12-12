// ================================================================ the Moon has no dangerous creatures
/*
  Nothing hostile lives on the Moon. ASHLAR's night spawner is already off there (48_areas.js); this module covers
  the rest without touching their files: Horde waves on the Moon send enemy soldiers in place of creatures, and
  any hostile creature that turns up on the Moon without a typed cheat (rift, creature) is removed at once. The
  typed cheats still work on the Moon because the player asked for them: they mark their creatures as wanted.
*/
const MoonSafe = {
  name: 'moonsafe', order: 63,
  init() {
    window.MoonSafe = this;
    const isMoon = () => typeof Areas !== 'undefined' && !!Areas.isMoon;
    this.isMoon = isMoon;
    if (typeof HordeMode !== 'undefined' && HordeMode._spawnOne) {
      const one = HordeMode._spawnOne;
      HordeMode._spawnOne = function (q) { if (q && q.kind === 'creature' && isMoon()) q = Object.assign({}, q, { kind: 'soldier' }); return one.call(this, q); };
    }
    // creatures made while a cheat command runs count as asked for
    if (typeof Cheats !== 'undefined' && Cheats.run) { const run = Cheats.run; Cheats.run = function (...a) { MoonSafe.typed = true; try { return run.apply(this, a); } finally { MoonSafe.typed = false; } }; }
    const sp = Creatures.spawn;
    Creatures.spawn = function (...a) { const c = sp.apply(this, a); if (MoonSafe.typed && c) c.wanted = true; return c; };
  },
  fixed() {
    if (!this.isMoon || !this.isMoon() || !Creatures.list.length) return;
    for (let i = Creatures.list.length - 1; i >= 0; i--) {
      const c = Creatures.list[i];
      if (c.spec.hostile && !c.wanted && !c.rift) { c.dispose(); Creatures.list.splice(i, 1); }
    }
  },
};
BX.register(MoonSafe);
