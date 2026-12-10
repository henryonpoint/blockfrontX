// ---------------------------------------------------------------- BX: The Atoll (set pieces)
// Local frame: a ring of reef and palm motus around a lagoon (radius ~300); the main island faces the Heartlands
// (u -345..-228) with a jungle ridge at its north end and a long airstrip down its middle; a volcanic islet
// stands in the lagoon at (70, -90). Coastal guns watch the outer sea; a pier runs into the lagoon; an old
// freighter lies wrecked on the reef. All voxels.
const AT_H = SEA + 2;
const AT_RW = { u0: -296, u1: -272, v0: -225, v1: 155 };
const AT_GUNS = [[-338, -190, -1], [-338, 10, -1], [-336, 210, -1], [-292, 262, -1]];

Object.assign(WorldGen.prototype, {
  atGroundY(u, v) { return Math.floor(this.column(...areaToWorld(AREA.atoll, u, v), {}).h); },
  atColumn(a, u, v, x, z, set, get, c) {
    if (Math.hypot(u, v) > 380) return;
    const H = AT_H, R = AT_RW;
    const g = Math.floor(c.h);
    // ---- runway: concrete with a centre line, threshold bars and edge lights
    if (u >= R.u0 && u <= R.u1 && v >= R.v0 && v <= R.v1) {
      const cu = (R.u0 + R.u1) / 2;
      let id = B.concrete;
      if (Math.abs(u - cu) < 0.6 && ((v >> 2) & 1) === 0) id = B.paint;
      if ((v < R.v0 + 8 || v > R.v1 - 8) && ((u - R.u0) % 3 === 1)) id = B.paint;
      set(H, id); set(H - 1, B.concrete);
      for (let y = H + 1; y <= H + 6; y++) set(y, 0);
      if ((u === R.u0 || u === R.u1) && ((v % 16) + 16) % 16 === 0) set(H + 1, B.lamp);
      return;
    }
    // taxiway and apron
    const taxi = u >= -264 && u <= -257 && v >= R.v0 + 10 && v <= R.v1 - 6;
    const link = (Math.abs(v - (R.v0 + 14)) <= 3 || Math.abs(v - (R.v1 - 10)) <= 3) && u > R.u1 && u < -257;
    const apron = u > -257 && u <= -232 && v >= 40 && v <= 150;
    if (taxi || link || apron) {
      set(H, apron && ((u + v) % 9 === 0) ? B.paint : B.concrete); set(H - 1, B.concrete);
      for (let y = H + 1; y <= H + 8; y++) set(y, 0);
      if (apron) this.atHangarColumn(u, v, set, H);
      return;
    }
    // control tower and barracks huts beside the apron
    if (Math.abs(u + 240) <= 2 && Math.abs(v - 26) <= 2) {
      const e = Math.abs(u + 240) === 2 || Math.abs(v - 26) === 2;
      for (let y = H; y <= H + 14; y++) {
        let id = 0;
        if (y < H + 10) id = e ? (y % 4 === 2 && !(Math.abs(u + 240) === 2 && Math.abs(v - 26) === 2) ? B.glass : B.concrete) : (y === H || y === H + 5 ? B.concrete : 0);
        else if (y === H + 10) id = B.concrete;
        else if (y < H + 13) id = e ? (Math.abs(u + 240) === 2 && Math.abs(v - 26) === 2 ? B.concrete : B.glass) : 0;
        else id = B.concrete;
        if (!e && u === -241 && v === 25 && y > H && y < H + 10) id = B.ladder | (1 << 8);
        if (e && u === -238 && v === 26 && y > H && y <= H + 2) id = 0;
        set(y, id);
      }
      if (u === -240 && v === 26) { for (let y = H + 15; y <= H + 20; y++) set(y, B.steel_beam); set(H + 21, B.lamp); }
      return;
    }
    for (let k = 0; k < 4; k++) {
      const hv = -10 - k * 16, hu = -238, du = u - hu, dv = v - hv;
      if (Math.abs(du) <= 6 && Math.abs(dv) <= 4) {
        set(H, B.concrete);
        for (let y = H + 1; y <= H + 5; y++) {
          const dd = Math.hypot(dv, y - H);
          set(y, dd < 3.6 ? (Math.abs(du) === 6 ? (dv === 0 && y <= H + 2 ? 0 : B.oak_planks) : 0) : dd < 4.6 ? (Math.abs(du) === 6 ? B.oak_planks : B.corrugated) : 0);
        }
        return;
      }
    }
    // fuel tanks
    for (const [tu, tv] of [[-240, -150], [-240, -136], [-226, -150], [-226, -136]]) {
      const d = Math.hypot(u - tu, v - tv);
      if (d < 4.4) { for (let y = H + 1; y <= H + 6; y++) set(y, d > 3.5 || y === H + 6 ? B.iron_block : 0); set(H, B.concrete); return; }
    }
    // revetments: coral-and-sandbag U shapes opening onto the taxiway
    for (let k = 0; k < 5; k++) {
      const rv = R.v0 + 34 + k * 30, ru = -243;
      const du = u - ru, dv = v - rv;
      if (du >= -10 && du <= 9 && Math.abs(dv) <= 11) {
        if ((du === 9 && Math.abs(dv) <= 11) || (Math.abs(dv) === 11 && du > -8)) { set(g + 1, B.sandbags); set(g + 2, B.sandbags); if (du === 9) set(g + 3, B.sandbags); }
        return;
      }
    }
    // ---- coastal guns: a concrete pit, a heavy gun on its mount, an ammunition bunker behind
    for (const [gu, gv, dir] of AT_GUNS) {
      const du = u - gu, dv = v - gv, d = Math.hypot(du, dv);
      if (d > 12) continue;
      const gy = this.atGroundY(gu, gv);
      if (d < 7) {
        for (let y = gy - 2; y <= gy; y++) set(y, B.concrete);
        for (let y = gy + 1; y <= gy + 4; y++) set(y, d > 6 ? (y <= gy + 2 ? B.concrete : B.sandbags) : 0);
        if (Math.abs(du) <= 1 && Math.abs(dv) <= 1) { set(gy + 1, B.iron_block); set(gy + 2, B.iron_block); }
        if (dv === 0 && du * dir >= 0 && Math.abs(du) <= 6) set(gy + 3, Math.abs(du) <= 1 ? B.iron_block : B.steel_beam);
        return;
      }
      if (dv === 0 && du * dir > 0 && Math.abs(du) <= 12) { set(gy + 3, B.steel_beam); return; }
      if (du * dir < -7 && Math.abs(dv) <= 4 && du * dir > -12) {
        const e = du * dir < -11 || Math.abs(dv) === 4 || du * dir > -8;
        for (let y = gy + 1; y <= gy + 4; y++) set(y, e ? (y <= gy + 2 && dv === 0 && du * dir > -8 ? 0 : B.concrete) : 0);
        set(gy + 5, B.concrete); set(gy + 6, B.sandbags);
        return;
      }
    }
    // the gun on the volcanic islet, aimed out through the lagoon pass
    {
      const du = u - 70, dv = v + 90, d = Math.hypot(du, dv);
      if (d < 8) {
        const gy = this.atGroundY(70, -90) + 1;
        for (let y = gy - 3; y <= gy; y++) set(y, B.concrete);
        for (let y = gy + 1; y <= gy + 6; y++) set(y, 0);
        if (d > 6.6) { set(gy + 1, B.concrete); set(gy + 2, B.sandbags); }
        if (Math.abs(du) <= 1 && Math.abs(dv) <= 1) { set(gy + 1, B.iron_block); set(gy + 2, B.iron_block); }
        if (du === 0 && dv > 1 && dv <= 9) set(gy + 3, B.steel_beam);
        return;
      }
    }
    // ---- the pier into the lagoon
    if (Math.abs(v - 20) <= 2 && u > -232 && u < -186) {
      if (g < SEA + 1) {
        set(SEA + 1, B.oak_planks);
        if (Math.abs(v - 20) === 2 && ((u % 5) + 5) % 5 === 0) for (let y = SEA - 3; y <= SEA; y++) set(y, B.oak_log);
        if (Math.abs(v - 20) === 2 && ((u % 10) + 10) % 10 === 0) set(SEA + 2, B.oak_log);
        if (u > -192 && v === 22) for (let y = SEA + 2; y <= SEA + 9; y++) set(y, B.steel_beam);
      }
      return;
    }
    // ---- a wrecked freighter on the reef: listing hull, broken back, rust
    {
      const du = u + 95, dv = v - 175;
      if (Math.abs(du) <= 6 && Math.abs(dv) <= 30) {
        const prof = 5.5 * Math.sqrt(Math.max(0, 1 - (dv / 31) ** 2));
        if (Math.abs(du) <= prof) {
          const brk = Math.abs(dv - 4) < 2;
          const tilt = Math.round(du * 0.35 + (dv > 4 ? -2 : 0));
          const deck = SEA + 3 + tilt;
          const rim = Math.abs(du) > prof - 1;
          if (!brk) {
            for (let y = SEA - 5; y <= deck; y++) set(y, rim || y === SEA - 5 || y === deck ? (rand01(u, y, v, 72) < 0.15 && y > SEA ? 0 : (y > deck - 2 && rim ? B.steel_beam : B.corrugated)) : (y <= SEA ? B.water : 0));
            if (Math.abs(du) <= 2 && dv > -18 && dv < -6) for (let y = deck + 1; y <= deck + 5; y++) set(y, Math.abs(du) === 2 || dv === -18 || dv === -7 ? (y === deck + 3 ? 0 : B.corrugated) : 0);
            if (du === 0 && (dv === 14 || dv === -12)) for (let y = deck + 1; y <= deck + 9; y++) set(y, B.steel_beam);
          }
        }
        return;
      }
    }
    // ---- beaches: wire, pillboxes facing the sea, palms do the rest
    if (c.island > 0.5 && g >= SEA && g <= SEA + 3 && u < -330 && ((v % 3) + 3) % 3 === 0 && rand01(u, v, 73, this.seed) < 0.6) set(g + 1, B.barbed_wire);
  },
  atHangarColumn(u, v, set, H) {
    for (const hv of [62, 96, 130]) {
      const du = u - (-244), dv = v - hv;
      if (Math.abs(du) <= 12 && Math.abs(dv) <= 11) {
        for (let y = H + 1; y <= H + 11; y++) {
          const dd = Math.hypot(dv, y - H);
          if (dd < 10) set(y, du === 12 ? (Math.abs(dv) <= 7 && y <= H + 8 ? 0 : B.corrugated) : du === -12 ? B.corrugated : 0);
          else if (dd < 11.2) set(y, B.corrugated);
        }
        if (Math.abs(dv) === 0 && ((du + 12) % 6) === 3) set(H + 9, B.lamp);
        return;
      }
    }
  },
  stamp_atoll(a, blocks, x0, z0, cols) {
    this._stampColumns(a, blocks, x0, z0, cols, (u, v, x, z, set, get, c) => this.atColumn(a, u, v, x, z, set, get, c));
  },
  top_atoll(a, u, v) {
    if (Math.abs(u + 240) <= 2 && Math.abs(v - 26) <= 2) return { h: AT_H + 15, layer: LAYER.concrete };
    for (const hv of [62, 96, 130]) if (Math.abs(u + 244) <= 12 && Math.abs(v - hv) <= 11) return { h: AT_H + 1 + Math.sqrt(Math.max(0, 121 - (v - hv) ** 2)), layer: LAYER.corrugated };
    return null;
  },
});
