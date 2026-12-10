// software render of the distant-terrain (LOD) mesh, to check silhouettes and cracks without a browser:
// node tools/bx/lodview.mjs out.png camX camY camZ yaw pitch [tiles=3 cell=8 w h seed]
import S from './load.mjs';
import { writePNG } from './png.mjs';
const a = process.argv.slice(2);
const [out, X, Y, Z, yaw, pitch] = [a[0], +a[1], +a[2], +a[3], +a[4], +a[5]];
const T = +(a[6] || 3), cell = +(a[7] || 8), W = +(a[8] || 480), H = +(a[9] || 270), seed = +(a[10] || 4242);
const g = new S.WorldGen(seed, process.env.MOON ? { world: 'moon' } : {});
const colors = []; for (let i = 0; i < S.LAYER_COUNT; i++) colors[i] = S.generateLayer(i, 16).avg;
const size = 256, tx0 = Math.floor(X / size), tz0 = Math.floor(Z / size);
const zb = new Float32Array(W * H).fill(1e9), rgb = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) { rgb[i * 3] = 170; rgb[i * 3 + 1] = 190; rgb[i * 3 + 2] = 215; }
const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), f = 1 / Math.tan(35 * Math.PI / 180);
const sun = [-0.6, 0.5, 0.35]; { const l = Math.hypot(...sun); sun.forEach((v, i) => { sun[i] = v / l; }); }
function proj(p) {
  let dx = p[0] - X, dy = p[1] - Y, dz = p[2] - Z;
  const x1 = dx * cy - dz * sy, z1 = dx * sy + dz * cy; // inverse yaw
  const y2 = dy * cp + z1 * sp, z2 = -dy * sp + z1 * cp;
  if (z2 > -0.5) return null;
  return [W / 2 + (x1 / -z2) * f * W / 2, H / 2 - (y2 / -z2) * f * W / 2, -z2];
}
function tri(A, B, C, col) {
  const minX = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
  const minY = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
  const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
  if (Math.abs(area) < 1e-6) return;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w0 = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / area, w1 = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / area, w2 = 1 - w0 - w1;
    if (w0 < 0 || w1 < 0 || w2 < 0) continue;
    const d = w0 * A[2] + w1 * B[2] + w2 * C[2], o = y * W + x;
    if (d >= zb[o]) continue;
    zb[o] = d;
    const fog = 1 - Math.exp(-d / 2500);
    rgb[o * 3] = col[0] + (170 - col[0]) * fog; rgb[o * 3 + 1] = col[1] + (190 - col[1]) * fog; rgb[o * 3 + 2] = col[2] + (215 - col[2]) * fog;
  }
}
let n = 0;
for (let j = -T; j <= T; j++) for (let i = -T; i <= T; i++) {
  const r = S.meshLOD(g, tx0 + i, tz0 + j, size, cell, colors);
  if (!r || !r.n) continue;
  const ox = (tx0 + i) * size, oz = (tz0 + j) * size;
  for (let q = 0; q < r.n; q += 4) {
    const P = [], C = [];
    let shade = 0;
    for (let k = 0; k < 4; k++) {
      const v = q + k;
      P.push(proj([r.pos[v * 3] + ox, r.pos[v * 3 + 1], r.pos[v * 3 + 2] + oz]));
      const nx = r.nrm[v * 4] / 127, ny = r.nrm[v * 4 + 1] / 127, nz = r.nrm[v * 4 + 2] / 127;
      shade += Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2]) * 0.8 + 0.3 + ny * 0.1;
      C.push([r.col[v * 4], r.col[v * 4 + 1], r.col[v * 4 + 2]]);
    }
    if (P.some((p) => !p)) continue;
    shade /= 4;
    const col = [0, 1, 2].map((c) => Math.min(255, (C[0][c] + C[1][c] + C[2][c] + C[3][c]) / 4 * shade));
    tri(P[0], P[1], P[2], col); tri(P[0], P[2], P[3], col); n++;
  }
}
writePNG(out, W, H, rgb);
console.log('quads', n);
