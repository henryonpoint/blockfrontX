// ---------------------------------------------------------------- BX: era materials (same PBR channels as ASHLAR's layers)
// v runs up the block on side faces; every recipe tiles seamlessly over its texture span.

function bxConcrete(m, s, base, o = {}) {
  const lifts = o.lifts || 3;
  m.each((u, v, i) => {
    const mott = pfbm(u, v, 4, 4, 5, s) * 0.6 + pfbm(u, v, 13, 13, 3, s + 1) * 0.25;
    const fine = pnoise(u * 180, v * 180, 180, 180, s + 2);
    m.col(i, base, 0.93 + mott * 0.22 + fine * 0.05);
    // aggregate peeking through the skin
    const ag = pworley(u, v, 70, 70, s + 3, 0.95);
    const k = idr(ag.id, 1);
    if (k < 0.18) { const t = sstep(0.42, 0.18, ag.f1) * 0.5; m.mix(i, k < 0.07 ? [96, 92, 86] : [176, 170, 160], t); }
    let hh = 0.6 + mott * 0.06 + fine * 0.01;
    // bug holes: small air voids
    const bh = pworley(u, v, 30, 30, s + 4, 0.9);
    if (idr(bh.id, 2) < 0.08 && bh.f1 < 0.18) { const t = sstep(0.18, 0.06, bh.f1); hh -= t * 0.16; m.mul(i, 1 - t * 0.35); }
    // formwork lifts and board grain
    const fv = v * lifts, lf = fv - Math.floor(fv);
    const seam = sstep(0.025, 0.0, Math.min(lf, 1 - lf));
    hh -= seam * 0.05; m.mul(i, 1 - seam * 0.12);
    if (o.boards) { const bg = pnoise(u * 4, v * 90, 4, 90, s + 5); hh += bg * 0.008; m.mul(i, 1 + bg * 0.03); }
    // tie-rod holes in each lift
    if (o.ties) for (const tu of [0.25, 0.75]) { const d = Math.hypot(((u - tu + 1.5) % 1) - 0.5, (lf - 0.5) / lifts); if (d < 0.012) { hh -= 0.12; m.mul(i, 0.6); } else if (d < 0.02) m.mul(i, 0.92); }
    // water streaks and grime
    const streak = sstep(0.1, 0.7, pfbm(u * 0.5, v, 3, 1, 3, s + 6) + pnoise(u * 41, v * 2, 41, 2, s + 7) * 0.5) * (o.streak === undefined ? 0.28 : o.streak);
    m.mix(i, [base[0] * 0.55, base[1] * 0.56, base[2] * 0.55], streak);
    const rust = o.rust ? sstep(0.62, 0.8, pfbm(u, v, 9, 9, 3, s + 8)) * o.rust : 0;
    if (rust > 0) m.mix(i, [118, 78, 48], rust);
    m.h[i] = hh; m.ro[i] = 0.88 + fine * 0.05 - streak * 0.1;
  });
  txCracks(m, s + 20, o.crackF || 3, 0.016, 0.1, 0.32, o.crackMask === undefined ? 0.28 : o.crackMask);
}

function bxAsphalt(m, s, o = {}) {
  m.each((u, v, i) => {
    const mott = pfbm(u, v, 3, 3, 5, s) * 0.7 + pfbm(u, v, 11, 11, 3, s + 1) * 0.3;
    const wear = sstep(-0.3, 0.5, pfbm(u, v, 2, 2, 3, s + 9));
    const base = lerp(44, 64, wear);
    m.col(i, [base * 1.0, base * 0.99, base * 0.97], 0.9 + mott * 0.26);
    const g1 = pworley(u, v, 140, 140, s + 2, 0.95), g2 = pworley(u, v, 60, 60, s + 3, 0.95);
    let hh = 0.5 + mott * 0.03;
    const k1 = idr(g1.id, 1), k2 = idr(g2.id, 1);
    if (k1 < 0.45) { const t = sstep(0.5, 0.2, g1.f1); m.mix(i, k1 < 0.2 ? [118, 114, 108] : k1 < 0.32 ? [86, 82, 78] : [30, 29, 28], t * (0.4 + wear * 0.5)); hh += t * 0.06 * wear; }
    if (k2 < 0.12) { const t = sstep(0.42, 0.15, g2.f1); m.mix(i, [146, 140, 130], t * 0.55 * wear); hh += t * 0.08; }
    // tar sealed cracks
    const w = pworley(u + pfbm(u, v, 4, 4, 3, s + 4) * 0.08, v, 3, 3, s + 5, 1), e = w.f2 - w.f1;
    const crack = sstep(0.022, 0.004, e + pfbm(u, v, 30, 30, 2, s + 6) * 0.01) * sstep(-0.1, 0.25, pfbm(u, v, 3, 3, 2, s + 7));
    if (crack > 0) { m.mix(i, [16, 16, 17], crack * 0.9); hh -= crack * 0.03; }
    // oil and tyre polish
    const oil = sstep(0.45, 0.7, pfbm(u, v, 5, 5, 4, s + 8)) * (o.oil || 0.4);
    m.mul(i, 1 - oil * 0.35);
    m.h[i] = hh; m.ro[i] = 0.88 - oil * 0.25 - crack * 0.25 + (1 - wear) * 0.04;
  });
}

function bxPaintStripe(m, s, along, width, cover) {
  m.each((u, v, i) => {
    const c = along === 'z' ? u : v, l = along === 'z' ? v : u;
    const d = Math.abs(c - 0.5);
    const edgeN = pnoise(l * 40, c * 4, 40, 4, s + 31) * 0.008;
    const inside = width >= 0.5 ? 1 : sstep(width + 0.004, width - 0.004, d + edgeN);
    if (inside <= 0) return;
    const worn = (1 - sstep(0.08, 0.3, pfbm(u, v, 9, 9, 4, s + 32) + cover * 0.3 - 0.1)) * (1 - sstep(0.03, 0.0, Math.abs(pfbm(u, v, 21, 21, 2, s + 33))) * 0.7) * (0.85 + pnoise(u * 120, v * 120, 120, 120, s + 34) * 0.15);
    const k = inside * worn;
    m.mix(i, [214, 212, 200], k * 0.92);
    m.h[i] += k * 0.035; m.ro[i] = lerp(m.ro[i], 0.62, k);
  });
}

function bxRivets(m, pts, r, col) {
  for (const [x, y] of pts) m.splat(x, y, r, r, 0, (i, a, b) => { const d = a * a + b * b; if (d < 1) { m.h[i] = Math.max(m.h[i], 0.62 + Math.sqrt(1 - d) * 0.12); if (col) m.col(i, col, 0.9 + (1 - d) * 0.2); } });
}

function bxCorrugate(m, s, ribs, paint, o = {}) {
  m.each((u, v, i) => {
    const ph = u * ribs, f = ph - Math.floor(ph);
    let prof;
    if (o.trap) { prof = f < 0.3 ? 1 : f < 0.5 ? 1 - (f - 0.3) / 0.2 : f < 0.8 ? 0 : (f - 0.8) / 0.2; }
    else prof = 0.5 + 0.5 * Math.cos(f * 6.2832);
    const big = pfbm(u, v, 4, 4, 4, s), fine = pnoise(u * 150, v * 150, 150, 150, s + 1);
    m.col(i, paint, 0.9 + big * 0.18 + fine * 0.05 + prof * 0.06);
    const rust = sstep(0.18, 0.55, pfbm(u, v * 0.6, 5, 3, 5, s + 2) + (1 - prof) * 0.12 + (o.rustBias || 0)) * (o.rust === undefined ? 0.7 : o.rust);
    const streak = sstep(0.2, 0.75, pnoise(u * ribs, v * 2.5, ribs, 3, s + 3) + pfbm(u, v, 6, 2, 3, s + 4) * 0.6) * (o.streaks === undefined ? 0.5 : o.streaks);
    m.mix(i, [112, 64, 38], clamp(rust * 0.85 + streak * 0.35 * (1 - prof * 0.5), 0, 0.92));
    m.me[i] = (o.metal === undefined ? 0.75 : o.metal) * (1 - rust);
    m.h[i] = 0.3 + prof * 0.5 + fine * 0.01 + rust * 0.02;
    m.ro[i] = lerp(o.rough || 0.45, 0.9, rust) + fine * 0.04;
    // dents
    const dn = pworley(u, v, 3, 3, s + 5, 0.9);
    if (idr(dn.id, 1) < 0.25) { const t = sstep(0.35, 0.0, dn.f1); m.h[i] -= t * 0.12; }
  });
}

function bxBlocks(m, s, rows, cols, o) {
  // generic coursed masonry: returns per-texel stone id via callback for face detail
  m.each((u, v, i) => {
    const row = Math.floor(v * rows), fv = v * rows - row;
    const off = (row % 2) * (o.stagger === undefined ? 0.5 : o.stagger);
    const uu = (u + off / cols) * cols, ci = ((Math.floor(uu) % cols) + cols) % cols, fu = uu - Math.floor(uu);
    const id = ihash(row, ci, s);
    const wear = pfbm(u, v, 16, 16, 4, s + 8) * (o.wear || 0.015);
    const d = Math.min(fu / cols, (1 - fu) / cols, fv / rows, (1 - fv) / rows) + wear;
    const face = sstep(o.joint, o.joint + 0.008, d), bevel = sstep(o.joint, o.joint + (o.bevel || 0.04), d);
    o.paint(i, u, v, fu, fv, id, face, bevel, d);
  });
}

function bxPainted(m, s) {
  // plaster wall: dado band, a field of painted figures, a patterned frieze
  m.each((u, v, i) => {
    const pl = pfbm(u, v, 6, 6, 4, s) * 0.5 + pnoise(u * 120, v * 120, 120, 120, s + 1) * 0.2;
    m.col(i, [222, 206, 172], 0.94 + pl * 0.12);
    m.h[i] = 0.5 + pl * 0.05; m.ro[i] = 0.9;
    let paint = null;
    if (v < 0.16) paint = v < 0.135 ? [150, 62, 40] : [30, 30, 32];
    else if (v > 0.82) {
      const zig = Math.abs(((u * 8 + (v - 0.82) * 6) % 1) - 0.5);
      paint = v > 0.95 ? [36, 80, 120] : v < 0.84 ? [30, 30, 32] : zig < 0.18 ? [44, 112, 100] : zig < 0.3 ? [214, 170, 70] : [200, 70, 46];
    }
    if (paint) m.mix(i, paint, 0.85);
  });
  // figures: three glyph columns of original abstract signs, black outlines with ochre, blue and red fills
  const r = mulberry32(s + 7);
  const glyph = (cx, cy, sz, kind) => {
    const fill = [[178, 70, 44], [42, 92, 128], [196, 150, 60], [52, 120, 90]][kind % 4];
    if (kind % 5 === 0) m.splat(cx, cy, sz, sz, 0, (i, a, b) => { const d = Math.sqrt(a * a + b * b); if (d < 1) m.mix(i, d > 0.78 ? [26, 24, 22] : fill, 0.85); }, false);
    else if (kind % 5 === 1) m.splat(cx, cy, sz * 0.35, sz, 0, (i, a, b) => { m.mix(i, Math.abs(a) > 0.7 || Math.abs(b) > 0.88 ? [26, 24, 22] : fill, 0.85); }, false);
    else if (kind % 5 === 2) { m.stroke([[cx - sz, cy - sz * 0.6], [cx, cy + sz * 0.7], [cx + sz, cy - sz * 0.6]], sz * 0.16, sz * 0.16, (i) => m.mix(i, [26, 24, 22], 0.9), false); }
    else if (kind % 5 === 3) { m.splat(cx, cy + sz * 0.45, sz * 0.4, sz * 0.4, 0, (i, a, b) => { if (a * a + b * b < 1) m.mix(i, fill, 0.85); }, false); m.stroke([[cx, cy + sz * 0.1], [cx, cy - sz]], sz * 0.12, sz * 0.12, (i) => m.mix(i, [26, 24, 22], 0.9), false); m.stroke([[cx - sz * 0.6, cy - sz * 0.25], [cx + sz * 0.6, cy - sz * 0.25]], sz * 0.1, sz * 0.1, (i) => m.mix(i, [26, 24, 22], 0.9), false); }
    else { m.stroke([[cx - sz, cy], [cx - sz * 0.3, cy + sz * 0.5], [cx + sz * 0.4, cy + sz * 0.1], [cx + sz, cy + sz * 0.6]], sz * 0.13, sz * 0.08, (i) => m.mix(i, fill, 0.9), false); }
  };
  for (let c = 0; c < 3; c++) {
    const cx = (c + 0.5) / 3;
    m.stroke([[c / 3, 0.18], [c / 3, 0.8]], 0.004, 0.004, (i) => m.mix(i, [30, 30, 32], 0.8), false);
    for (let k = 0; k < 6; k++) glyph(cx + (r() - 0.5) * 0.05, 0.24 + k * 0.1, 0.03 + r() * 0.012, Math.floor(r() * 50));
  }
  // weathering: flaked paint, dust in the lower half
  m.each((u, v, i) => {
    const fl = pworley(u, v, 14, 14, s + 9, 0.9);
    if (idr(fl.id, 3) < 0.12 && fl.f1 < 0.35) { const t = sstep(0.35, 0.25, fl.f1); m.mix(i, [196, 178, 146], t * 0.8); m.h[i] -= t * 0.04; }
    m.mix(i, [168, 140, 104], sstep(0.4, 0.0, v) * 0.18 * (0.6 + pfbm(u, v, 7, 7, 3, s + 10)));
  });
}

function bxWindow(m, s, lit) {
  // an office window bay: concrete sill and jamb, aluminium frame, glass, and the room behind it
  m.each((u, v, i) => {
    const fine = pnoise(u * 160, v * 160, 160, 160, s + 1);
    const jamb = Math.min(u, 1 - u), sill = v;
    let hh = 0.5;
    if (jamb < 0.07 || sill < 0.1 || v > 0.94) {
      // concrete surround
      m.col(i, [150, 148, 142], 0.92 + pfbm(u, v, 8, 8, 3, s) * 0.14 + fine * 0.05);
      m.ro[i] = 0.86; hh = 0.78 - (sill < 0.1 && jamb >= 0.07 ? 0.05 : 0);
      if (sill < 0.1 && jamb >= 0.07) m.mix(i, [80, 78, 74], sstep(0.1, 0.0, sill) * 0.0 + pfbm(u, v, 20, 3, 2, s + 2) * 0.1);
    } else if (jamb < 0.09 || sill < 0.12 || v > 0.92 || Math.abs(u - 0.5) < 0.012 || Math.abs(v - 0.62) < 0.01) {
      // frame
      m.col(i, [96, 98, 100], 0.95 + fine * 0.06); m.me[i] = 0.8; m.ro[i] = 0.38; hh = 0.66;
    } else {
      // the room seen through the glass: ceiling light strips, a far wall, desks and screens
      const gy = (v - 0.12) / 0.8, gx = (u - 0.09) / 0.82;
      let room = [58, 54, 50];
      let em = 0;
      if (gy > 0.82) { room = [150, 146, 136]; const strip = sstep(0.09, 0.05, Math.abs(((gx * 2) % 1) - 0.5)) * sstep(0.84, 0.88, gy); room = strip > 0 ? [255, 244, 214] : room; em = 0.35 + strip * 0.65; }
      else if (gy > 0.28) { room = [118, 108, 92]; em = 0.32 + gy * 0.1; const shelf = sstep(0.02, 0.0, Math.abs(gy - 0.55)) ; room = shelf > 0 ? [70, 60, 50] : room; const art = sstep(0.12, 0.1, Math.abs(gx - 0.7)) * sstep(0.1, 0.08, Math.abs(gy - 0.68)); if (art > 0) { room = [150, 80, 60]; em = 0.3; } }
      else { room = [64, 60, 58]; em = 0.16; const desk = sstep(0.03, 0.0, Math.abs(gy - 0.24)); if (desk > 0) { room = [130, 120, 104]; em = 0.4; } const scr = sstep(0.06, 0.05, Math.abs(gx - 0.32)) * sstep(0.08, 0.06, Math.abs(gy - 0.3)); if (scr > 0) { room = [120, 170, 220]; em = 0.75; } }
      // blinds pulled half down on the right pane
      if (u > 0.5 && gy > 0.6) { const sl = (gy * 30) % 1; room = sl < 0.25 ? [70, 66, 60] : [196, 188, 170]; em *= 0.8; }
      const refl = 0.35 + 0.25 * sstep(0.2, 1.0, gy);
      const glass = [52, 68, 80];
      m.col(i, [lerp(room[0] * 0.5, glass[0], refl), lerp(room[1] * 0.5, glass[1], refl), lerp(room[2] * 0.5, glass[2], refl)]);
      if (lit) { m.em[i] = em; m.mix(i, room, 0.25); }
      m.me[i] = 0.3; m.ro[i] = 0.06 + fine * 0.01; hh = 0.56 + pfbm(u, v, 2, 3, 2, s + 4) * 0.01;
    }
    m.h[i] = hh;
  });
}

function paintLayerBX(name, m, s) {
  const S = m.S;
  switch (name) {
    case 'wool': case 'wool_red': {
      // felted fleece: soft lumps, a fine fibre grain and a few darker matted tufts
      const base = name === 'wool' ? [226, 219, 200] : [168, 38, 36];
      m.each((u, v, i) => {
        const lump = pfbm(u, v, 6, 6, 4, s), fib = pnoise(u * 180, v * 60, 180, 60, s + 1) * 0.5 + pnoise(u * 70, v * 190, 70, 190, s + 2) * 0.5;
        const tuft = sstep(0.35, 0.6, pfbm(u, v, 12, 12, 3, s + 3));
        m.col(i, base, 0.86 + lump * 0.16 + fib * 0.08 - tuft * 0.08);
        m.h[i] = 0.5 + lump * 0.3 + fib * 0.05; m.ro[i] = 0.97;
      });
      return [1.4, 1.0];
    }
    case 'brick': {
      // facade brick in running bond: 16 courses, 4 bricks a course, struck mortar, soot and efflorescence
      bxBlocks(m, s, 16, 4, { joint: 0.0035, bevel: 0.006, wear: 0.004, paint: (i, u, v, fu, fv, id, face, bevel) => {
        const k = (id >>> 0) / 4294967296;
        const col = k < 0.3 ? [138, 60, 42] : k < 0.55 ? [154, 72, 48] : k < 0.75 ? [118, 52, 40] : k < 0.9 ? [164, 92, 62] : [96, 44, 36];
        const grain = pnoise(u * 220, v * 220, 220, 220, s + 2), blot = pfbm(u, v, 12, 12, 3, s + 3);
        const mortar = [150, 144, 132];
        const fire = sstep(0.3, 0.0, Math.min(fu, 1 - fu)) * ((id >> 4) & 1) * 0.25;
        const c = [col[0] * (1 + grain * 0.12 + blot * 0.2 - fire), col[1] * (1 + grain * 0.12 + blot * 0.2 - fire), col[2] * (1 + grain * 0.1 + blot * 0.18 - fire)];
        m.col(i, [lerp(mortar[0], c[0], face), lerp(mortar[1], c[1], face), lerp(mortar[2], c[2], face)], 1 + (1 - face) * pnoise(u * 90, v * 90, 90, 90, s + 4) * 0.12);
        m.h[i] = lerp(0.32 + grain * 0.02, 0.62 + bevel * 0.1 + grain * 0.025 + blot * 0.04, face);
        m.ro[i] = lerp(0.95, 0.84 + grain * 0.04, face);
        const pit = pworley(u, v, 50, 50, s + 5);
        if (idr(pit.id, 1) < 0.07 && pit.f1 < 0.2 && face > 0.5) { m.h[i] -= 0.06; m.mul(i, 0.78); }
      } });
      m.each((u, v, i) => {
        const soot = sstep(0.25, 0.75, pfbm(u, v, 3, 3, 4, s + 6)) * 0.3;
        m.mix(i, [44, 36, 32], soot);
        const eff = sstep(0.55, 0.75, pfbm(u, v, 6, 6, 4, s + 7)) * 0.25;
        m.mix(i, [196, 190, 176], eff);
      });
      return [3.0, 1.5];
    }
    case 'concrete': bxConcrete(m, s, [150, 147, 140], { lifts: 3, ties: true, boards: true }); return [2.4, 1.3];
    case 'asphalt': bxAsphalt(m, s); return [2.2, 1.1];
    case 'lane_z': case 'lane_x': case 'paint': {
      bxAsphalt(m, s - 7 * (name.length), { oil: 0.2 });
      if (name === 'paint') bxPaintStripe(m, s + 3, 'z', 0.5, -0.45);
      else bxPaintStripe(m, s + 3, name === 'lane_z' ? 'z' : 'x', 0.075, 0.35);
      return [2.2, 1.1];
    }
    case 'steel_beam': {
      // riveted, painted plate girder with flanges top and bottom; the paint chips back to rust and bare steel
      m.each((u, v, i) => {
        const big = pfbm(u, v, 4, 4, 4, s), fine = pnoise(u * 170, v * 170, 170, 170, s + 1);
        const flange = v < 0.12 || v > 0.88;
        m.col(i, [92, 98, 92], 0.92 + big * 0.14 + fine * 0.05);
        let hh = flange ? 0.82 : 0.5;
        if (Math.abs(v - 0.12) < 0.012 || Math.abs(v - 0.88) < 0.012) { hh = 0.66; m.mul(i, 0.7); }
        const stiff = Math.abs(u - 0.5) < 0.04 && !flange;
        if (stiff) { hh = 0.72 - sstep(0.03, 0.04, Math.abs(u - 0.5)) * 0.2; m.mul(i, 1.05); }
        const chip = sstep(0.3, 0.55, pfbm(u, v, 7, 7, 5, s + 2) + (flange ? 0.12 : 0));
        m.mix(i, [118, 66, 38], chip * 0.85);
        const bare = chip > 0.8 && pnoise(u * 60, v * 60, 60, 60, s + 3) > 0.25;
        if (bare) { m.col(i, [120, 118, 116]); m.me[i] = 0.9; }
        m.h[i] = hh - chip * 0.015; m.ro[i] = bare ? 0.4 : lerp(0.55, 0.88, chip);
        const streak = sstep(0.3, 0.8, pnoise(u * 23, v * 2, 23, 2, s + 4) + pfbm(u, v, 5, 2, 3, s + 5) * 0.5);
        m.mix(i, [96, 58, 36], streak * 0.3 * (1 - (v > 0.88 ? 1 : 0)));
      });
      const pts = [];
      for (let k = 0; k < 8; k++) { pts.push([(k + 0.5) / 8, 0.06], [(k + 0.5) / 8, 0.94]); }
      for (let k = 0; k < 6; k++) pts.push([0.455, 0.2 + k * 0.12], [0.545, 0.2 + k * 0.12]);
      bxRivets(m, pts, 0.014, [96, 96, 90]);
      return [3.0, 1.2];
    }
    case 'glass_curtain': case 'glass_gold': case 'glass_teal': case 'glass_silver': case 'glass_noir': {
      const gc = name === 'glass_gold' ? [104, 82, 46] : name === 'glass_teal' ? [40, 92, 88] : name === 'glass_silver' ? [118, 128, 136] : name === 'glass_noir' ? [16, 18, 24] : [44, 62, 72];
      // one tinted, coated glass panel per block between slim aluminium mullions; faint roller wave in the glass
      m.each((u, v, i) => {
        const mul = Math.min(u, 1 - u), tr = Math.min(v, 1 - v);
        const wave = Math.sin(v * 6.2832 * 3 + pfbm(u, v, 2, 2, 2, s) * 2) * 0.004;
        const tint = pfbm(u, v, 2, 2, 3, s + 1);
        if (mul < 0.028 || tr < 0.018) {
          m.col(i, [118, 122, 126], 0.95 + pnoise(u * 90, v * 90, 90, 90, s + 2) * 0.05); m.me[i] = 0.9; m.ro[i] = 0.34;
          m.h[i] = 0.78 - (mul < 0.028 ? sstep(0.0, 0.028, mul) : sstep(0.0, 0.018, tr)) * 0.08;
        } else {
          m.col(i, gc, 0.94 + tint * 0.12);
          m.me[i] = 0.55; m.ro[i] = 0.035 + sstep(0.3, 0.7, pfbm(u, v, 6, 6, 3, s + 3)) * 0.04;
          m.h[i] = 0.55 + wave;
          // spandrel shadow band at the floor line
          if (v < 0.2) { m.mix(i, [24, 30, 34], sstep(0.2, 0.06, v) * 0.6); }
        }
      });
      return [1.2, 0.6];
    }
    case 'lit_window': bxWindow(m, s, true); return [1.6, 0.8];
    case 'sandbags': {
      // four courses of burlap bags, staggered, plump in the middle, tied at the ends
      m.each((u, v, i) => {
        const rows = 4, row = Math.floor(v * rows), fv = v * rows - row;
        const off = (row % 2) * 0.25, uu = (u + off) * 2, ci = Math.floor(uu), fu = uu - ci;
        const id = ihash(row, ci & 1, s);
        const ax = (fu - 0.5) * 2, ay = (fv - 0.5) * 2;
        const sag = 1 - Math.pow(Math.abs(ax), 4);
        const body = Math.max(0, 1 - ay * ay / (0.85 * sag + 0.15)) ;
        const tone = 0.86 + idr(id, 1) * 0.26;
        const weave = Math.abs(Math.sin(u * 6.2832 * 70)) * 0.5 + Math.abs(Math.sin(v * 6.2832 * 70)) * 0.5;
        const dirt = sstep(0.1, 0.7, pfbm(u, v, 6, 6, 4, s + 2) + (1 - fv) * 0.2);
        m.col(i, [150 * tone, 132 * tone, 98 * tone], 0.88 + weave * 0.16);
        m.mix(i, [98, 82, 60], dirt * 0.45);
        let hh = 0.12 + Math.sqrt(body) * 0.72 + weave * 0.012 + pfbm(u, v, 10, 10, 3, s + 3) * 0.05;
        // stitched seam and the tied ear
        if (Math.abs(fu - 0.92) < 0.012) { hh -= 0.03; m.mul(i, 0.8); }
        if (fu > 0.94 && Math.abs(ay) < 0.3) { m.mul(i, 0.85); hh += 0.04; }
        m.h[i] = hh; m.ro[i] = 0.96;
        if (body < 0.02) m.mul(i, 0.55);
      });
      return [3.2, 1.8];
    }
    case 'corrugated': bxCorrugate(m, s, 8, [150, 152, 150], { rust: 0.75 }); return [2.6, 1.3];
    case 'container_red': case 'container_blue': case 'container_green': {
      const paint = name === 'container_red' ? [148, 50, 38] : name === 'container_blue' ? [38, 72, 118] : [50, 96, 64];
      bxCorrugate(m, s, 4, paint, { trap: true, rust: 0.4, rustBias: -0.12, metal: 0.15, rough: 0.6, streaks: 0.4 });
      m.each((u, v, i) => { if (v < 0.035 || v > 0.965) { m.col(i, [paint[0] * 0.7, paint[1] * 0.7, paint[2] * 0.7]); m.h[i] = 0.85; } });
      return [2.6, 1.2];
    }
    case 'sandstone_blocks': {
      // two courses of dressed sandstone, tight joints, each stone dressed with chisel strokes in its own direction
      bxBlocks(m, s, 2, 1, { joint: 0.004, bevel: 0.03, wear: 0.012, paint: (i, u, v, fu, fv, id, face, bevel) => {
        const t = clamp(pfbm(u, v, 3, 6, 4, s + 1) * 1.2 + 0.5, 0, 1);
        const c = [lerp(186, 214, t), lerp(152, 180, t), lerp(106, 128, t)];
        const tone = 0.9 + idr(id, 1) * 0.18;
        const ang = idr(id, 2) * 3.1416, ca = Math.cos(ang), sa = Math.sin(ang);
        const tool = Math.abs(Math.sin((u * ca + v * sa) * 6.2832 * 38 + pnoise(u * 8, v * 8, 8, 8, s + 2) * 2.5));
        const grain = pnoise(u * 200, v * 200, 200, 200, s + 3), lam = pnoise(u * 3, v * 40, 3, 40, s + 4);
        m.col(i, c, tone * (0.94 + tool * 0.06 + grain * 0.07 + lam * 0.05));
        m.h[i] = lerp(0.28, 0.6 + bevel * 0.16 + tool * 0.02 + grain * 0.015, face);
        if (face < 1) m.mix(i, [150, 120, 84], 1 - face);
        m.ro[i] = 0.9;
      } });
      txCracks(m, s + 10, 3, 0.014, 0.1, 0.25, 0.3);
      return [2.6, 1.4];
    }
    case 'painted_plaster': bxPainted(m, s); return [1.6, 1.0];
    case 'plaster': {
      m.each((u, v, i) => {
        const trow = pfbm(u, v, 5, 5, 5, s) * 0.6 + pfbm(u + 0.3, v, 14, 9, 3, s + 1) * 0.25;
        const fine = pnoise(u * 160, v * 160, 160, 160, s + 2);
        m.col(i, [214, 206, 190], 0.94 + trow * 0.12 + fine * 0.04);
        m.h[i] = 0.62 + trow * 0.06 + fine * 0.008; m.ro[i] = 0.9;
        const dirt = sstep(0.1, 0.8, pfbm(u, v, 4, 4, 4, s + 3)) * 0.25;
        m.mix(i, [130, 118, 98], dirt);
        // spalled patches show the stone behind
        const sp = sstep(0.42, 0.5, pfbm(u, v, 4, 4, 5, s + 4));
        if (sp > 0) { const st = pworley(u, v, 9, 7, s + 5); m.mix(i, idr(st.id, 1) < 0.5 ? [124, 116, 104] : [146, 132, 112], sp); m.h[i] -= sp * 0.2 - (sstep(0.0, 0.2, st.f2 - st.f1) * 0.06 * sp); m.ro[i] = 0.95; }
      });
      return [2.4, 1.4];
    }
    case 'mudbrick': {
      bxBlocks(m, s, 6, 3, { joint: 0.007, bevel: 0.02, wear: 0.01, paint: (i, u, v, fu, fv, id, face, bevel) => {
        const tone = 0.92 + idr(id, 1) * 0.14, grain = pnoise(u * 170, v * 170, 170, 170, s + 2);
        m.col(i, [158 * tone, 126 * tone, 88 * tone], 1 + grain * 0.1 + pfbm(u, v, 9, 9, 3, s + 3) * 0.12);
        m.h[i] = lerp(0.42, 0.56 + bevel * 0.08 + grain * 0.03, face);
        if (face < 1) m.mix(i, [146, 120, 86], (1 - face) * 0.85);
        m.ro[i] = 0.96;
      } });
      const r = mulberry32(s + 5);
      for (let k = 0; k < 260; k++) { const x = r(), y = r(), a = r() * 3.14, l = 0.01 + r() * 0.025; m.stroke([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], 0.0016, 0.001, (i) => { m.mix(i, [196, 170, 100], 0.7); }); }
      return [2.6, 1.5];
    }
    case 'gold_leaf': {
      m.each((u, v, i) => {
        const lu = u * 5, lv = v * 5, cu = Math.floor(lu + (Math.floor(lv) % 2) * 0.3), fu = lu + (Math.floor(lv) % 2) * 0.3 - cu, fv = lv - Math.floor(lv);
        const id = ihash(cu, Math.floor(lv), s);
        const wr = pfbm(u, v, 30, 30, 4, s + 1), big = pfbm(u, v, 4, 4, 3, s + 2);
        const seam = sstep(0.025, 0.0, Math.min(fu, fv));
        m.col(i, [255, 196, 92], 0.86 + idr(id, 1) * 0.12 + wr * 0.12 + big * 0.08);
        m.me[i] = 1; m.ro[i] = 0.22 + wr * 0.12 + seam * 0.15;
        m.h[i] = 0.6 + wr * 0.03 + seam * 0.02;
        const loss = sstep(0.5, 0.58, pfbm(u, v, 7, 7, 4, s + 3));
        if (loss > 0) { m.mix(i, [148, 62, 40], loss); m.me[i] *= 1 - loss; m.ro[i] = lerp(m.ro[i], 0.8, loss); m.h[i] -= loss * 0.04; }
      });
      return [1.6, 0.8];
    }
    case 'regolith': {
      // fine grey dust, darker fresh patches, little craterlets and scattered rock chips
      m.each((u, v, i) => {
        const big = pfbm(u, v, 3, 3, 5, s) * 0.7 + pfbm(u, v, 9, 9, 3, s + 1) * 0.3, fine = pnoise(u * 190, v * 190, 190, 190, s + 2);
        m.col(i, [134, 131, 126], 0.9 + big * 0.2 + fine * 0.06);
        m.h[i] = 0.5 + big * 0.06 + fine * 0.008; m.ro[i] = 0.97;
      });
      const r = mulberry32(s + 3);
      for (let k = 0; k < 60; k++) {
        const cx = r(), cy = r(), rad = 0.01 + Math.pow(r(), 3) * 0.06;
        m.splat(cx, cy, rad * 1.6, rad * 1.6, 0, (i, a, b) => { const d = Math.sqrt(a * a + b * b) * 1.6; if (d > 1.6) return; const bowl = d < 1 ? -(1 - d * d) * 0.12 : Math.max(0, 1 - (d - 1) / 0.6) * 0.035; m.h[i] += bowl * (rad * 18); m.mul(i, d < 1 ? 0.94 : 1.04); });
      }
      txPebbles(m, s + 4, 220, 0.003, 0.016, [[96, 94, 92], [120, 118, 114], [70, 70, 70], [150, 148, 142]], 0.5, 0.2, { dome: 0.16, rough: 0.9 });
      // a trail of boot prints with ribbed treads pressed into the dust
      const fr = mulberry32(s + 9);
      const tx0 = fr(), ty0 = fr(), ta = fr() * 6.283;
      for (let k = 0; k < 7; k++) {
        const side = k & 1 ? 1 : -1, cx = tx0 + Math.cos(ta) * k * 0.085 - Math.sin(ta) * side * 0.022, cy = ty0 + Math.sin(ta) * k * 0.085 + Math.cos(ta) * side * 0.022;
        m.splat(cx, cy, 0.034, 0.014, ta, (i, a, b) => {
          const d = a * a + b * b;
          if (d > 1) return;
          const tread = Math.abs(Math.sin(a * 14)) > 0.55 ? 0.03 : 0;
          m.h[i] = Math.min(m.h[i], 0.4 + tread + (1 - Math.sqrt(1 - d)) * 0.08);
          m.mul(i, 0.9 + tread * 2);
        });
      }
      return [2.6, 1.4];
    }
    case 'lunar_rock': {
      txGranite(m, s, [[62, 61, 60], [96, 94, 92]], { grain: 0.4 });
      m.each((u, v, i) => {
        const ve = pworley(u, v, 26, 26, s + 1, 0.95);
        if (idr(ve.id, 1) < 0.22 && ve.f1 < 0.3) { const t = sstep(0.3, 0.12, ve.f1); m.h[i] -= t * 0.14; m.mul(i, 1 - t * 0.45); }
        const dust = sstep(0.0, 0.4, 0.48 - m.h[i] + pfbm(u, v, 8, 8, 3, s + 2) * 0.2);
        m.mix(i, [128, 126, 120], dust * 0.7); m.ro[i] = lerp(m.ro[i], 0.98, dust);
      });
      txCracks(m, s + 3, 4, 0.02, 0.16, 0.4, 0.0);
      return [3.2, 1.6];
    }
    case 'impact_glass': {
      m.each((u, v, i) => {
        const flow = pfbm(u + pfbm(u, v, 3, 3, 3, s) * 0.3, v, 2, 7, 5, s + 1);
        const band = Math.sin(flow * 14) * 0.5 + 0.5;
        m.col(i, [42, 36, 34], 0.8 + band * 0.35);
        m.mix(i, [70, 58, 44], sstep(0.6, 0.95, band) * 0.4);
        m.h[i] = 0.55 + flow * 0.08; m.ro[i] = 0.12 + band * 0.08; m.me[i] = 0.05;
        const cl = pworley(u, v, 7, 7, s + 2, 0.9);
        if (idr(cl.id, 1) < 0.2 && cl.f1 < 0.3) { const t = sstep(0.3, 0.22, cl.f1); m.mix(i, [118, 114, 108], t); m.ro[i] = lerp(m.ro[i], 0.9, t); m.h[i] += t * 0.08; }
        const bb = pworley(u, v, 40, 40, s + 3);
        if (idr(bb.id, 2) < 0.1 && bb.f1 < 0.2) { m.h[i] -= 0.08; m.mul(i, 0.6); }
      });
      txCracks(m, s + 4, 5, 0.012, 0.12, 0.3, -0.1);
      return [2.0, 1.0];
    }
    case 'hull_panel': {
      // brushed aluminium skin in four panels, riveted seams, faint dents and a few darker anodised panels
      m.each((u, v, i) => {
        const pu = Math.floor(u * 2), pv = Math.floor(v * 2), id = ihash(pu, pv, s);
        const fu = u * 2 - pu, fv = v * 2 - pv;
        const brush = pfbm(u, v, 2, 160, 3, s + 1), big = pfbm(u, v, 4, 4, 4, s + 2);
        const an = idr(id, 1) < 0.2;
        m.col(i, an ? [140, 146, 154] : [196, 198, 202], 0.94 + brush * 0.05 + big * 0.06);
        const seam = sstep(0.012, 0.0, Math.min(fu, 1 - fu, fv, 1 - fv) / 2);
        m.h[i] = 0.6 + brush * 0.006 - seam * 0.2; m.me[i] = 1; m.ro[i] = 0.3 + big * 0.06 + brush * 0.03 + seam * 0.2;
        const dn = pworley(u, v, 5, 5, s + 3, 0.9);
        if (idr(dn.id, 2) < 0.3) m.h[i] -= sstep(0.4, 0.0, dn.f1) * 0.05;
        const grime = sstep(0.2, 0.8, pfbm(u, v, 5, 5, 4, s + 4)) * 0.2;
        m.mix(i, [110, 108, 104], grime); m.ro[i] += grime * 0.3;
      });
      const pts = [];
      for (let k = 0; k < 12; k++) { const t = (k + 0.5) / 12; pts.push([t, 0.03], [t, 0.53], [0.03, t], [0.53, t]); }
      bxRivets(m, pts, 0.008, [170, 172, 176]);
      return [2.4, 1.1];
    }
    case 'solar_panel': {
      m.each((u, v, i) => {
        const edge = Math.min(u, 1 - u, v, 1 - v);
        if (edge < 0.035) { m.col(i, [170, 172, 176]); m.me[i] = 0.9; m.ro[i] = 0.35; m.h[i] = 0.75; return; }
        const cu = (u - 0.035) / 0.93 * 6, cv = (v - 0.035) / 0.93 * 6, fu = cu - Math.floor(cu), fv = cv - Math.floor(cv);
        const gap = Math.min(fu, 1 - fu, fv, 1 - fv) < 0.03;
        const bus = Math.abs(fu - 0.33) < 0.012 || Math.abs(fu - 0.66) < 0.012;
        const cell = pnoise(u * 60, v * 60, 60, 60, s + 1) * 0.08 + pfbm(u, v, 6, 6, 3, s + 2) * 0.08;
        m.col(i, gap ? [200, 204, 210] : bus ? [176, 178, 184] : [26, 36, 70], gap || bus ? 1 : 0.9 + cell);
        m.me[i] = gap || bus ? 0.8 : 0.15; m.ro[i] = gap || bus ? 0.35 : 0.06; m.h[i] = gap ? 0.5 : 0.56;
        const dust = sstep(0.4, 0.8, pfbm(u, v, 4, 4, 4, s + 3)) * 0.2;
        m.mix(i, [130, 128, 124], dust); m.ro[i] += dust * 0.5;
      });
      return [1.2, 0.6];
    }
    case 'packed_snow': {
      m.each((u, v, i) => {
        const big = pfbm(u, v, 4, 4, 5, s), fine = pnoise(u * 170, v * 170, 170, 170, s + 1);
        m.col(i, [226, 232, 240], 0.95 + big * 0.06 + fine * 0.02);
        m.h[i] = 0.55 + big * 0.07 + fine * 0.01; m.ro[i] = 0.62 + big * 0.1;
        const glaze = sstep(0.3, 0.6, pfbm(u, v, 6, 6, 4, s + 2));
        m.mix(i, [196, 214, 230], glaze * 0.4); m.ro[i] = lerp(m.ro[i], 0.2, glaze * 0.6);
        const tread = sstep(0.15, 0.0, Math.abs(Math.sin(u * 6.2832 * 12 + pfbm(u, v, 3, 3, 2, s + 3) * 3))) * sstep(0.2, 0.5, pfbm(u, v, 3, 3, 3, s + 4));
        m.h[i] -= tread * 0.04; m.mix(i, [176, 190, 208], tread * 0.3);
      });
      return [2.0, 1.2];
    }
    case 'rubble': {
      txDirt(m, s, [[104, 98, 90], [132, 126, 116]]);
      txPebbles(m, s + 1, 120, 0.02, 0.09, [[148, 146, 140], [128, 126, 120], [138, 62, 44], [156, 80, 56], [176, 172, 160], [96, 94, 90]], 0.4, 0.3, { dome: 0.22, rough: 0.85 });
      txPebbles(m, s + 2, 300, 0.006, 0.02, [[150, 148, 140], [120, 116, 110], [146, 70, 50]], 0.45, 0.2, { dome: 0.15, rough: 0.9 });
      const r = mulberry32(s + 3);
      for (let k = 0; k < 6; k++) { const x = r(), y = r(), a = r() * 6.28, l = 0.1 + r() * 0.2; const pts = [[x, y], [x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + 0.02], [x + Math.cos(a) * l, y + Math.sin(a) * l]]; m.stroke(pts, 0.005, 0.004, (i) => { m.col(i, [74, 52, 40]); m.me[i] = 0.5; m.ro[i] = 0.6; m.h[i] = Math.max(m.h[i], 0.8); }); }
      return [3.0, 1.7];
    }
    case 'roof_tile': {
      // barrel tiles: four overlapping courses, three tiles across, each course lapping the one below
      m.each((u, v, i) => {
        const rows = 4, row = Math.floor(v * rows), fv = v * rows - row;
        const cols = 3, off = (row % 2) * 0.5, uu = (u * cols + off), ci = Math.floor(uu), fu = uu - ci;
        const id = ihash(row, ((ci % cols) + cols) % cols, s);
        const arch = Math.sin(fu * 3.1416);
        const lap = sstep(0.0, 0.18, fv);
        const tone = 0.84 + idr(id, 1) * 0.3;
        const k = idr(id, 2);
        const col = k < 0.4 ? [168, 86, 56] : k < 0.75 ? [182, 102, 66] : [140, 70, 50];
        const grain = pnoise(u * 150, v * 150, 150, 150, s + 1);
        m.col(i, col, tone * (0.78 + arch * 0.26 + grain * 0.08) * lerp(0.6, 1, lap));
        m.h[i] = 0.18 + arch * 0.5 * (0.6 + 0.4 * fv) + fv * 0.2 + grain * 0.02;
        m.ro[i] = 0.82;
        const lich = sstep(0.35, 0.6, pfbm(u, v, 7, 7, 4, s + 2)) * (1 - arch * 0.5);
        m.mix(i, [120, 126, 84], lich * 0.55);
      });
      return [2.8, 1.6];
    }
    case 'palm_bark': {
      m.each((u, v, i) => {
        const ring = (v * 9 + pfbm(u, v, 3, 2, 3, s) * 0.6) % 1;
        const scar = sstep(0.12, 0.0, Math.min(ring, 1 - ring));
        const fib = pfbm(u, v, 40, 6, 4, s + 1), grit = pnoise(u * 120, v * 120, 120, 120, s + 2);
        m.col(i, [132, 114, 92], 0.85 + fib * 0.2 + grit * 0.1 - scar * 0.3);
        m.h[i] = 0.5 + (1 - scar) * 0.12 * Math.sin(ring * 3.1416) + fib * 0.06 - scar * 0.15;
        m.ro[i] = 0.92;
      });
      return [3.0, 1.4];
    }
    case 'barbed_wire': {
      txClearCard(m, [96, 94, 92]);
      const r = mulberry32(s + 1);
      for (const y0 of [0.22, 0.5, 0.78]) {
        for (const ph of [0, 3.1416]) {
          const pts = []; for (let k = 0; k <= 40; k++) pts.push([k / 40, y0 + Math.sin(k / 40 * 6.2832 * 6 + ph) * 0.006]);
          m.stroke(pts, 0.0045, 0.0045, (i, t, c) => { m.al[i] = 1; m.col(i, [112, 108, 104], 1 - Math.abs(c) * 0.3); m.me[i] = 0.85; m.ro[i] = 0.45; m.h[i] = 0.6 - Math.abs(c) * 0.1; }, true);
        }
        for (let k = 0; k < 5; k++) {
          const x = (k + 0.5) / 5 + (r() - 0.5) * 0.03;
          for (const [dx, dy] of [[0.022, 0.022], [-0.022, 0.022], [0.022, -0.022], [-0.022, -0.022]]) m.stroke([[x, y0], [x + dx, y0 + dy]], 0.003, 0.0015, (i) => { m.al[i] = 1; m.col(i, [104, 98, 92]); m.me[i] = 0.8; m.ro[i] = 0.5; m.h[i] = 0.62; }, true);
        }
      }
      return [1.6, 0.4];
    }
    case 'steel_mat': {
      // pierced steel planking: interlocking planks with rows of punched holes, pressed ribs, worn paint and rust
      m.each((u, v, i) => {
        const rows = 3, row = Math.floor(v * rows), fv = v * rows - row;
        const off = (row % 2) * 0.5, uu = u * 2 + off, fu = uu - Math.floor(uu), pid = ihash(row, Math.floor(uu) & 1, s);
        const big = pfbm(u, v, 4, 4, 4, s), fine = pnoise(u * 170, v * 170, 170, 170, s + 1);
        const tone = 0.9 + idr(pid, 1) * 0.16;
        m.col(i, [96 * tone, 102 * tone, 92 * tone], 0.92 + big * 0.16 + fine * 0.06);
        let hh = 0.62;
        const edge = Math.min(fv, 1 - fv);
        if (edge < 0.06) { hh = 0.5 + edge * 1.5; m.mul(i, 0.85); }
        if (fu < 0.012 || fu > 0.988) { hh = 0.48; m.mul(i, 0.7); }
        // three rows of holes along each plank, with pressed rims
        const hu = (fu * 5) % 1, hv = (fv - 0.5) / 0.3;
        const d = Math.hypot(hu - 0.5, hv);
        if (d < 0.4) {
          if (d < 0.3) { m.col(i, [58, 50, 40], 0.7 + pnoise(u * 40, v * 40, 40, 40, s + 2) * 0.3); hh = 0.08; m.ro[i] = 0.98; m.me[i] = 0; m.h[i] = hh; return; }
          hh += sstep(0.4, 0.3, d) * 0.08;
        }
        const rib = sstep(0.08, 0.0, Math.abs(Math.abs(hv) - 1.15));
        hh += rib * 0.06;
        const rust = sstep(0.25, 0.6, pfbm(u, v, 7, 7, 5, s + 3) + (1 - edge * 4) * 0.08);
        m.mix(i, [112, 70, 44], rust * 0.8);
        m.me[i] = 0.55 * (1 - rust); m.ro[i] = lerp(0.5, 0.88, rust) + fine * 0.04;
        const sand = sstep(0.4, 0.75, pfbm(u, v, 5, 5, 4, s + 4)) * 0.35;
        m.mix(i, [150, 134, 104], sand); m.ro[i] += sand * 0.3;
        m.h[i] = hh + fine * 0.01;
      });
      return [2.4, 1.2];
    }
    case 'red_granite': {
      txGranite(m, s, [[132, 68, 58], [196, 128, 108]], { grain: 1 });
      m.each((u, v, i) => {
        const mica = pworley(u, v, 110, 110, s + 9, 0.95);
        if (idr(mica.id, 2) < 0.1 && mica.f1 < 0.3) { m.mix(i, [34, 30, 30], 0.75); m.ro[i] = 0.45; }
        const fel = pworley(u, v, 46, 46, s + 10, 0.9);
        if (idr(fel.id, 3) < 0.25 && fel.f1 < 0.35) m.mix(i, [214, 150, 128], sstep(0.35, 0.2, fel.f1) * 0.5);
      });
      txCracks(m, s + 11, 3, 0.012, 0.12, 0.3, 0.2);
      return [2.8, 1.5];
    }
    case 'lacquer': {
      // vermilion lacquer over timber: a deep glossy red, the grain just showing through, worn darker at the edges
      m.each((u, v, i) => {
        const grain = pnoise(u * 3, v * 40, 3, 40, s) * 0.5 + pnoise(u * 7, v * 90, 7, 90, s + 1) * 0.25, big = pfbm(u, v, 3, 3, 4, s + 2);
        const edge = sstep(0.06, 0.0, Math.min(u, 1 - u, v, 1 - v));
        m.col(i, [208, 50, 30], 0.94 + grain * 0.08 + big * 0.06);
        m.mix(i, [96, 24, 18], edge * 0.5 + sstep(0.35, 0.7, big) * 0.12);
        m.h[i] = 0.55 + grain * 0.02 - edge * 0.06; m.ro[i] = 0.26 + edge * 0.25 + big * 0.05; m.me[i] = 0;
      });
      return [1.2, 0.8];
    }
    case 'red_wall': {
      // palace wall plaster: a deep matte vermilion, sun faded in patches, hairline cracks and a darker damp foot
      m.each((u, v, i) => {
        const big = pfbm(u, v, 3, 3, 4, s), fine = pnoise(u * 80, v * 80, 80, 80, s + 1);
        m.col(i, [168, 48, 34], 0.92 + big * 0.14 + fine * 0.04);
        m.mix(i, [196, 92, 70], sstep(0.25, 0.7, pfbm(u, v, 5, 5, 3, s + 2)) * 0.25);
        m.h[i] = 0.5 + big * 0.04 + fine * 0.01; m.ro[i] = 0.86; m.me[i] = 0;
      });
      txCracks(m, s + 3, 3, 0.006, 0.06, 0.25, 0.3);
      return [1.4, 0.7];
    }
    case 'led_band': {
      // a dark facade panel crossed by bright LED strips that glow at night
      m.each((u, v, i) => {
        const strip = Math.abs(((v * 4) % 1) - 0.5) < 0.06, dot = Math.abs(((u * 16) % 1) - 0.5) < 0.32;
        if (strip) { m.col(i, dot ? [140, 236, 255] : [60, 120, 140]); m.em[i] = dot ? 0.95 : 0.3; m.h[i] = 0.62; m.ro[i] = 0.2; m.me[i] = 0; }
        else { m.col(i, [26, 30, 36], 0.95 + pnoise(u * 60, v * 60, 60, 60, s) * 0.05); m.em[i] = 0; m.h[i] = 0.5; m.ro[i] = 0.3; m.me[i] = 0.7; }
      });
      return [1.0, 0.6];
    }
    case 'glazed_tile': case 'jade_tile': case 'imperial_tile': {
      // rows of half round glazed tiles: four ridges a block, three courses, shadowed laps, glossy glaze with drips
      const base = name === 'jade_tile' ? [52, 116, 92] : name === 'imperial_tile' ? [214, 158, 36] : [58, 64, 76];
      m.each((u, v, i) => {
        const fu = (u * 4) % 1, cu = Math.floor(u * 4), fv = (v * 3 + (cu & 1) * 0.5) % 1, cv = Math.floor(v * 3 + (cu & 1) * 0.5);
        const ridge = Math.sin(fu * Math.PI), lap = sstep(0.12, 0.0, fv), fine = pnoise(u * 90, v * 90, 90, 90, s);
        const id = ihash(cu, cv, s), tone = 0.9 + idr(id, 1) * 0.16 + pfbm(u, v, 4, 4, 3, s + 1) * 0.08;
        m.col(i, base, tone * (0.62 + ridge * 0.45) * (1 - lap * 0.45));
        m.h[i] = 0.3 + ridge * 0.5 - lap * 0.18 + fine * 0.01;
        m.ro[i] = 0.24 + (1 - ridge) * 0.3 + lap * 0.2; m.me[i] = 0;
      });
      return [2.2, 1.2];
    }
    case 'shoji': {
      // paper screen in a light timber lattice: warm translucent panes that glow faintly from the room behind
      m.each((u, v, i) => {
        const gu = (u * 3) % 1, gv = (v * 4) % 1, bar = Math.min(gu, 1 - gu) < 0.045 || Math.min(gv, 1 - gv) < 0.035 || Math.min(u, 1 - u) < 0.06 || Math.min(v, 1 - v) < 0.06;
        const fib = pnoise(u * 60, v * 60, 60, 60, s) * 0.5 + pnoise(u * 200, v * 30, 200, 30, s + 1) * 0.3;
        if (bar) { m.col(i, [150, 112, 74], 0.92 + fib * 0.1); m.h[i] = 0.75; m.ro[i] = 0.55; m.em[i] = 0; }
        else { m.col(i, [236, 228, 208], 0.96 + fib * 0.05); m.h[i] = 0.5; m.ro[i] = 0.85; m.em[i] = 0.1 + fib * 0.02; }
        m.me[i] = 0;
      });
      return [1.0, 0.6];
    }
    case 'verdigris': {
      // copper skin weathered to a pale blue green: riveted sheets, streaks where the rain runs, darker crevices
      m.each((u, v, i) => {
        const big = pfbm(u, v, 3, 3, 5, s), fine = pnoise(u * 160, v * 160, 160, 160, s + 1);
        const pu = Math.floor(u * 3), pv = Math.floor(v * 4), id = ihash(pu, pv, s);
        const fu = u * 3 - pu, fv = v * 4 - pv, seam = sstep(0.03, 0.0, Math.min(fu, 1 - fu, fv, 1 - fv) / 3);
        m.col(i, [96, 160, 140], 0.9 + big * 0.2 + fine * 0.05 + idr(id, 1) * 0.08);
        const streak = sstep(0.2, 0.8, pnoise(u * 18, v * 2, 18, 2, s + 2) + pfbm(u, v, 5, 2, 3, s + 3) * 0.5);
        m.mix(i, [60, 110, 96], streak * 0.35);
        const bronze = sstep(0.45, 0.7, pfbm(u, v, 6, 6, 4, s + 4)) * 0.4;
        m.mix(i, [112, 86, 56], bronze * (1 - streak * 0.5));
        m.mix(i, [44, 70, 62], seam * 0.6);
        m.h[i] = 0.55 + big * 0.06 + fine * 0.01 - seam * 0.12; m.me[i] = 0.25 * bronze; m.ro[i] = 0.7 - bronze * 0.25;
      });
      const pts = []; for (let k = 0; k < 4; k++) for (let q = 0; q < 6; q++) pts.push([(q + 0.5) / 6, k / 4 + 0.02]);
      bxRivets(m, pts, 0.008, [80, 140, 120]);
      return [2.4, 1.2];
    }
    case 'scorched': {
      // blast-churned soil: charred clods, grey ash, splinters of charcoal and stones thrown up from below
      txDirt(m, s, [[44, 38, 34], [78, 68, 58]]);
      m.each((u, v, i) => {
        const ash = sstep(0.15, 0.55, pfbm(u, v, 5, 5, 4, s + 3));
        m.mix(i, [112, 108, 102], ash * 0.55); m.ro[i] = 0.97;
        const burn = sstep(0.3, 0.7, pfbm(u, v, 9, 9, 3, s + 4));
        m.mul(i, 1 - burn * 0.35);
      });
      txPebbles(m, s + 5, 90, 0.008, 0.04, [[110, 106, 98], [140, 132, 120], [26, 22, 20], [60, 52, 46]], 0.42, 0.18, { dome: 0.16, rough: 0.9 });
      return [2.6, 1.4];
    }
    case 'papyrus': {
      // tall triangular stems, each crowned with a burst of thread-fine rays
      txClearCard(m, [110, 128, 60]);
      const r = mulberry32(s);
      for (let k = 0; k < 7; k++) {
        const x = 0.14 + (k + r() * 0.7) / 7 * 0.72, top = 0.62 + r() * 0.3, lean = (r() - 0.5) * 0.08, br = 0.78 + r() * 0.35;
        m.stroke([[x, 0], [x + lean * 0.5, top * 0.5], [x + lean, top]], 0.006, 0.0035, (i) => { m.col(i, [96 * br, 124 * br, 58 * br]); m.al[i] = 1; m.h[i] = 0.75; m.mk[i] = 0.2; }, false);
        const n = 24;
        for (let j = 0; j < n; j++) {
          const a = 1.5708 + (j / (n - 1) - 0.5) * 2.9 + (r() - 0.5) * 0.12, len = 0.07 + r() * 0.06;
          const ex = x + lean + Math.cos(a) * len, ey = top + Math.sin(a) * len * 0.8 - len * len * 2.2;
          const g = 0.8 + r() * 0.4;
          m.stroke([[x + lean, top], [ex, ey]], 0.0022, 0.001, (i) => { m.col(i, [140 * g, 156 * g, 70 * g]); m.al[i] = 1; m.h[i] = 0.8; m.mk[i] = 0.7; }, false);
        }
      }
      return [2.0, 0.8];
    }
    case 'leaf_palm': {
      txClearCard(m, [92, 110, 52]);
      const r = mulberry32(s + 2);
      for (let f = 0; f < 3; f++) {
        const x0 = 0.18 + f * 0.32, pts = [];
        for (let k = 0; k <= 10; k++) pts.push([x0 + Math.sin(k / 10 * 1.8) * 0.06, 0.02 + k / 10 * 0.95]);
        for (let k = 0; k < 26; k++) {
          const t = k / 26, p = pts[Math.min(10, Math.floor(t * 10))], side = k % 2 ? 1 : -1, len = 0.15 * (1 - t * 0.55) + r() * 0.03;
          const br = 0.78 + r() * 0.4;
          txLeaf(m, r, p[0], p[1], 1.5708 - side * (1.0 + r() * 0.25), len, 0.016, [96 * br, 120 * br, 52 * br], 0.6 + t * 0.2, { mask: 0.8, point: 0.85 });
        }
        m.stroke(pts, 0.007, 0.003, (i) => { m.al[i] = 1; m.col(i, [120, 118, 66]); m.h[i] = 0.7; m.mk[i] = 0.4; });
      }
      return [2.0, 0.8];
    }
  }
  return null;
}
