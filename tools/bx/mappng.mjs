// shaded height + biome map: node tools/bx/mappng.mjs out.png [seed] [cx] [cz] [half] [px]
import S from './load.mjs';
import { writePNG } from './png.mjs';
const [out = 'shots/map.png', seed = 4242, cx = 0, cz = 0, half = 3000, px = 600] = process.argv.slice(2).map((v, i) => i ? +v : v);
const g = new S.WorldGen(seed, process.env.MOON ? { world: 'moon' } : {});
const step = (half * 2) / px, rgb = Buffer.alloc(px * px * 3);
const hs = new Float32Array(px * px);
const top = (x, z) => (g.structTop ? Math.max(g.column(x, z, {}).h, g.structTop(x, z) || 0) : g.column(x, z, {}).h);
for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) hs[j * px + i] = top(cx - half + i * step, cz - half + j * step);
const BC = [[40, 70, 120], [40, 140, 150], [220, 200, 150], [120, 160, 70], [60, 110, 50], [170, 170, 110], [225, 190, 120], [190, 110, 70], [210, 220, 225], [80, 100, 60], [150, 150, 150]];
for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
  const x = cx - half + i * step, z = cz - half + j * step, c = g.column(x, z, {});
  const h = hs[j * px + i];
  let col = h < S.SEA ? [30, 60 + Math.max(0, 40 + (h - S.SEA) * 3), 110 + Math.max(0, (h - S.SEA) * 4)] : BC[c.biome] || [255, 0, 255];
  if (c.urban > 0.5) col = [150, 140, 150];
  if (c.wl && h < c.wl) col = [40, 90, 140];
  const hx = (hs[j * px + Math.min(px - 1, i + 1)] - hs[j * px + Math.max(0, i - 1)]) / (2 * step), hz = (hs[Math.min(px - 1, j + 1) * px + i] - hs[Math.max(0, j - 1) * px + i]) / (2 * step);
  const sh = h < S.SEA ? 1 : Math.max(0.35, Math.min(1.35, 1 - (hx - hz) * 0.9));
  const o = (j * px + i) * 3;
  rgb[o] = Math.min(255, col[0] * sh); rgb[o + 1] = Math.min(255, col[1] * sh); rgb[o + 2] = Math.min(255, col[2] * sh);
}
writePNG(out, px, px, rgb);
if (S.AREAS) for (const a of S.AREAS) console.log(a.id, a.x, a.z, a.radius);
