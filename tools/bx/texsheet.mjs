// renders material layers to a contact sheet: node tools/bx/texsheet.mjs out.png size name1 name2 ...
import S from './load.mjs';
import { writePNG } from './png.mjs';
const [out, sizeS, ...names] = process.argv.slice(2);
const size = +sizeS, cols = Math.min(6, names.length), rows = Math.ceil(names.length / cols);
const W = cols * size * 2, H = rows * size;
const rgb = Buffer.alloc(W * H * 3);
names.forEach((n, k) => {
  const t0 = Date.now();
  const r = S.generateLayer(S.LAYER[n], size);
  const ox = (k % cols) * size * 2, oy = Math.floor(k / cols) * size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, a = r.extra[i + 3] / 255;
    // left: albedo lit by the normal map from the upper left; right: roughness (r), metal (g), emission (b)
    const nx = r.normal[i] / 127.5 - 1, ny = r.normal[i + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const l = Math.max(0.15, (-nx * 0.5 + ny * 0.5 + nz * 0.7) / 1.0) * (r.normal[i + 3] / 255);
    const bg = ((x >> 3) + (y >> 3)) & 1 ? 60 : 90;
    const o = ((oy + size - 1 - y) * W + ox + x) * 3;
    for (let c = 0; c < 3; c++) rgb[o + c] = Math.min(255, (r.albedo[i + c] * l + r.extra[i] * 255 * 0.5) * a + bg * (1 - a));
    const o2 = o + size * 3;
    rgb[o2] = r.normal[i + 2]; rgb[o2 + 1] = r.extra[i + 1]; rgb[o2 + 2] = r.extra[i];
  }
  console.log(n, Date.now() - t0, 'ms');
});
writePNG(out, W, H, rgb);
