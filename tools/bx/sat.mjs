// top-down render of generated voxel chunks: node tools/bx/sat.mjs out.png cx cz halfChunks [seed]
// (cx, cz in world metres; the moon world with MOON=1)
import S from './load.mjs';
import { writePNG } from './png.mjs';
const [out, wx, wz, hc, seed = 4242] = process.argv.slice(2).map((v, i) => (i ? +v : v));
const g = new S.WorldGen(seed, process.env.MOON ? { world: 'moon' } : {});
const cols = [];
for (let i = 0; i < S.LAYER_COUNT; i++) cols[i] = S.generateLayer(i, 16).avg;
const n = hc * 2 * 16, top = new Int16Array(n * n), col = new Uint8Array(n * n * 3);
const ccx = Math.floor(wx / 16) - hc, ccz = Math.floor(wz / 16) - hc;
let t0 = Date.now(), cnt = 0, worst = 0;
for (let j = 0; j < hc * 2; j++) for (let i = 0; i < hc * 2; i++) {
  const t1 = Date.now();
  const { blocks } = g.generate(ccx + i, ccz + j);
  worst = Math.max(worst, Date.now() - t1); cnt++;
  for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
    let y = 255, id = 0;
    for (; y > 0; y--) { id = blocks[S.bidx(lx, y, lz)] & 255; if (id && S.T_KIND[id] !== 3) break; }
    const px = i * 16 + lx, pz = j * 16 + lz, o = pz * n + px;
    top[o] = y;
    const b = S.BLOCKS[id];
    const c = id === S.B.water ? [40, 80, 110] : cols[b.layers[0]] || [255, 0, 255];
    col.set(c.map((v) => (id === S.B.grass || S.T_KIND[id] === 2 ? v * (id === S.B.grass ? [0.75, 1.0, 0.55] : [0.6, 0.9, 0.5])[0] : v)), o * 3);
    if (id === S.B.grass || S.T_KIND[id] === 2) { col[o * 3] = c[0] * 0.55; col[o * 3 + 1] = c[1] * 0.85; col[o * 3 + 2] = c[2] * 0.45; }
  }
}
const rgb = Buffer.alloc(n * n * 3);
for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
  const o = z * n + x;
  const hx = top[z * n + Math.min(n - 1, x + 1)] - top[z * n + Math.max(0, x - 1)], hz = top[Math.min(n - 1, z + 1) * n + x] - top[Math.max(0, z - 1) * n + x];
  const sh = Math.max(0.35, Math.min(1.5, 1 - (hx - hz) * 0.12)) * (0.75 + top[o] / 512);
  for (let c = 0; c < 3; c++) rgb[o * 3 + c] = Math.min(255, col[o * 3 + c] * sh);
}
writePNG(out, n, n, rgb);
console.log('chunks', cnt, 'avg ms', ((Date.now() - t0) / cnt).toFixed(1), 'worst', worst);
