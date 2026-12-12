import { startCreative } from './_start.mjs';
import fs from 'node:fs';
// View model coverage for every weapon, without waiting on the software renderer: each pose (hip, aim, reload,
// sprint) is posed through the real Weapons.viewmodel and every triangle of the view model is rasterised in
// JavaScript onto a 240 x 135 grid of the screen. Writes shots/cover.json (masks and numbers);
// python3 tools/cover_sheet.py draws the masks as a labelled contact sheet.
// Numbers per pose: c = share of the centre disk (radius 4% of the height) covered, up = share of the disk of
// radius 12% above the centre covered, hc = share of the hip crosshair disk (radius 15%) covered, all = whole screen.
export default async ({ page, url, ready, run, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=creative&seed=4242');
  await run(`A.Creatures.enabled = false; G.player.flying = true; return 1`);
  const keys = process.env.KEYS ? process.env.KEYS.split(',') : await run(`return Object.keys(A.WEAPONS)`);
  const out = {};
  for (const k of keys) {
    await run(`A.Weapons.give('${k}', 0); const si = G.player.inventory.slots.findIndex((s) => s && s.k === '${k}'); G.player.selected = si >= 0 && si < 9 ? si : 0; G.player.mouse.right = false; return 1`);
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) { if (await run(`return A.Weapons.curKey === '${k}'`)) break; await page.waitForTimeout(250); }
    out[k] = await run(`
      const W = A.Weapons, p = G.player, P = A.Pipeline, T = A.THREE;
      const GW = 240, GH = 135;
      const pose = (name) => {
        W.equipT = 1; W.st.reloadT = -1; W.st.boltT = -1; W.st.swingT = -1; W.st.cookT = -1; W.st.fireAnim = 0; W.kick = 0; W.kickYaw = 0; W.shakeAmt = 0;
        W._sx = 0; W._sy = 0; W._spr = 0; p.lookDX = 0; p.lookDY = 0; p.bobAmt = 0; p.landOff = 0; p.sprinting = false;
        W.aimT = name === 'ads' ? 1 : 0;
        const d = W.held();
        if (name === 'reload') W.st.reloadT = d.reload * 0.35;
        if (name === 'sprint') { W._spr = 1; }
        W.viewmodel(p, 0);
        if (name === 'sprint') { W._spr = 1; }
      };
      const raster = () => {
        const cam = P.vmCamera; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
        const pm = cam.projectionMatrix, mask = new Uint8Array(GW * GH);
        const vm = W.vms.get(W.curKey); if (!vm || !W.root.visible) return { mask, scoped: !W.root.visible };
        vm.group.updateMatrix();
        const v = new T.Vector3(), M = new T.Matrix4(), B = new T.Matrix4(), tmp = new T.Matrix4();
        for (const m of vm.group.children) {
          if (!m.visible || !m.geometry || m === vm.flash) continue;
          m.updateMatrix(); M.multiplyMatrices(vm.group.matrix, m.matrix);
          const g = m.geometry, pos = g.attributes.position.array, bone = g.attributes.aBone ? g.attributes.aBone.array : null, bones = bone && m.material.uniforms.uBones ? m.material.uniforms.uBones.value : null;
          const n = pos.length / 3, sx = new Float32Array(n), sy = new Float32Array(n), ok = new Uint8Array(n);
          for (let i = 0; i < n; i++) {
            v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
            if (bones) { const b0 = bones[Math.round(bone[i * 4])], b1 = bones[Math.round(bone[i * 4 + 1])], w = bone[i * 4 + 2]; const a = v.clone().applyMatrix4(b0), b = v.clone().applyMatrix4(b1); v.copy(a.multiplyScalar(1 - w).addScaledVector(b, w)); }
            v.applyMatrix4(M);
            if (v.z > -0.02) continue;
            v.applyMatrix4(pm); ok[i] = 1; sx[i] = (v.x * 0.5 + 0.5) * GW; sy[i] = (v.y * 0.5 + 0.5) * GH;
          }
          const idx = g.index.array;
          for (let t = 0; t < idx.length; t += 3) {
            const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (!ok[a] || !ok[b] || !ok[c]) continue;
            const x0 = Math.max(0, Math.floor(Math.min(sx[a], sx[b], sx[c]))), x1 = Math.min(GW - 1, Math.ceil(Math.max(sx[a], sx[b], sx[c])));
            const y0 = Math.max(0, Math.floor(Math.min(sy[a], sy[b], sy[c]))), y1 = Math.min(GH - 1, Math.ceil(Math.max(sy[a], sy[b], sy[c])));
            const ar = (sx[b] - sx[a]) * (sy[c] - sy[a]) - (sx[c] - sx[a]) * (sy[b] - sy[a]); if (Math.abs(ar) < 1e-9) continue;
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
              const px = x + 0.5, py = y + 0.5;
              const w0 = (sx[b] - px) * (sy[c] - py) - (sx[c] - px) * (sy[b] - py), w1 = (sx[c] - px) * (sy[a] - py) - (sx[a] - px) * (sy[c] - py), w2 = (sx[a] - px) * (sy[b] - py) - (sx[b] - px) * (sy[a] - py);
              if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) mask[y * GW + x] = 1;
            }
          }
        }
        return { mask, scoped: false };
      };
      const stats = (mask) => {
        let c = 0, cn = 0, up = 0, un = 0, hc = 0, hn = 0, all = 0;
        for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
          const m = mask[y * GW + x], dx = (x + 0.5 - GW / 2) / GH, dy = (y + 0.5 - GH / 2) / GH, r = Math.hypot(dx, dy);
          all += m;
          if (r < 0.04) { cn++; c += m; }
          if (r < 0.12 && dy > 0.012) { un++; up += m; }
          if (r < 0.15) { hn++; hc += m; }
        }
        return { c: +(c / cn).toFixed(3), up: +(up / un).toFixed(3), hc: +(hc / hn).toFixed(3), all: +(all / (GW * GH)).toFixed(3) };
      };
      const res = { kind: W.held().kind };
      const poses = ['hip', 'ads', 'reload', 'sprint'];
      for (const name of poses) {
        if (name === 'ads' && !(res.kind === 'gun' || res.kind === 'bow')) continue;
        if (name === 'reload' && res.kind !== 'gun') continue;
        pose(name); const r = raster();
        let s = ''; for (let i = 0; i < r.mask.length; i++) s += r.mask[i];
        res[name] = Object.assign(stats(r.mask), { scoped: r.scoped, mask: s });
      }
      const vm = W.vms.get(W.curKey);
      res.draws = vm ? vm.group.children.filter((m) => m.geometry).length : 0;
      res.tris = vm ? vm.group.children.reduce((a, m) => a + (m.geometry && m.geometry.index ? m.geometry.index.count / 3 : 0), 0) : 0;
      if (vm && vm.ads) res.adsInfo = { raised: vm.ads.raised, iron: vm.ads.iron };
      W.aimT = 0;
      return res;`);
    const r = out[k];
    const f = (o) => o ? `c ${o.c} up ${o.up} hc ${o.hc} all ${o.all}${o.scoped ? ' scoped' : ''}` : '';
    console.log(k.padEnd(12), 'hip', f(r.hip), '| ads', f(r.ads), '| draws', r.draws, 'tris', r.tris);
  }
  fs.mkdirSync('shots', { recursive: true });
  fs.writeFileSync('shots/cover.json', JSON.stringify(out));
  await check();
};
