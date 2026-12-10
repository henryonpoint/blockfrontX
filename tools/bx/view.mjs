// CPU voxel ray caster for quick looks at set pieces without a browser:
// node tools/bx/view.mjs out.png x y z yaw pitch [w h fov seed]   (MOON=1 for the Moon; yaw 0 looks toward -z)
// Lambert sun with hard shadows, sky light by up-facing normals, distance haze. Not the game's renderer.
import S from './load.mjs';
import { writePNG } from './png.mjs';
const a = process.argv.slice(2);
const [out, X, Y, Z, yaw, pitch] = [a[0], +a[1], +a[2], +a[3], +a[4], +a[5]];
const W = +(a[6] || 480), H = +(a[7] || 270), fov = +(a[8] || 70) * Math.PI / 180, seed = +(a[9] || 4242);
const g = new S.WorldGen(seed, process.env.MOON ? { world: 'moon' } : {});
const cols = []; for (let i = 0; i < S.LAYER_COUNT; i++) cols[i] = S.generateLayer(i, 16).avg;
const chunks = new Map();
const get = (x, y, z) => {
  if (y < 0) return 1; if (y >= 256) return 0;
  const cx = x >> 4, cz = z >> 4, k = cx + ',' + cz;
  let c = chunks.get(k);
  if (!c) { c = g.generate(cx, cz).blocks; chunks.set(k, c); }
  return c[S.bidx(x & 15, y, z & 15)] & 255;
};
const sun = process.env.MOON ? [0.55, 0.35, 0.3] : [-0.6, 0.45, 0.35];
{ const l = Math.hypot(...sun); sun[0] /= l; sun[1] /= l; sun[2] /= l; }
const solid = (id) => id && id !== S.B.water && S.T_KIND[id] !== 3;
function march(ox, oy, oz, dx, dy, dz, maxT, wantWater) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const tdx = Math.abs(1 / dx), tdy = Math.abs(1 / dy), tdz = Math.abs(1 / dz);
  let tx = (sx > 0 ? x + 1 - ox : ox - x) * tdx, ty = (sy > 0 ? y + 1 - oy : oy - y) * tdy, tz = (sz > 0 ? z + 1 - oz : oz - z) * tdz;
  let t = 0, face = 1;
  while (t < maxT) {
    const id = get(x, y, z);
    if (id && (solid(id) || (wantWater && id === S.B.water) || S.T_KIND[id] === 3 && wantWater)) return { id, t, face, x, y, z };
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; face = sx > 0 ? 1 : 0; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; face = sy > 0 ? 3 : 2; }
    else { z += sz; t = tz; tz += tdz; face = sz > 0 ? 5 : 4; }
    if (y < 0 || y > 255) return null;
  }
  return null;
}
const N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const rgb = Buffer.alloc(W * H * 3);
const cy = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
const f = Math.tan(fov / 2);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const px = (i / W * 2 - 1) * f, py = (1 - j / H * 2) * f * H / W;
  // camera: forward (-sin yaw, 0, -cos yaw) pitched
  let dx = px, dy = py, dz = -1;
  const y2 = dy * cp - dz * sp, z2 = dy * sp + dz * cp; dy = y2; dz = z2;
  const x3 = dx * cy + dz * sy_, z3 = -dx * sy_ + dz * cy; dx = x3; dz = z3;
  const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
  const h = march(X, Y, Z, dx, dy, dz, 900, true);
  let c;
  const skyC = process.env.MOON ? [4, 4, 6] : [lerp(190, 110, Math.max(0, dy)), lerp(205, 150, Math.max(0, dy)), lerp(220, 205, Math.max(0, dy))];
  if (!h) c = skyC;
  else {
    const b = S.BLOCKS[h.id];
    const lay = h.face === 2 ? b.layers[0] : h.face === 3 ? b.layers[1] : b.layers[2];
    let base = h.id === S.B.water ? [40, 80, 100] : cols[lay] || [255, 0, 255];
    if (h.id === S.B.grass && h.face === 2 || S.T_KIND[h.id] === 2) base = [base[0] * 0.62, base[1] * 0.9, base[2] * 0.5];
    const n = N[h.face] || [0, 1, 0];
    const hx = X + dx * h.t, hy = Y + dy * h.t, hz = Z + dz * h.t;
    let lit = Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]);
    if (lit > 0 && march(hx + n[0] * 0.01, hy + n[1] * 0.01, hz + n[2] * 0.01, sun[0], sun[1], sun[2], 160, false)) lit = 0;
    const amb = process.env.MOON ? 0.04 + Math.max(0, n[1]) * 0.03 : 0.32 + Math.max(0, n[1]) * 0.18;
    const k = lit * (process.env.MOON ? 1.25 : 0.95) + amb;
    c = [base[0] * k, base[1] * k, base[2] * k];
    if (b.emit) c = c.map((v, q) => v + b.emit[q] * 10);
    const fog = process.env.MOON ? 0 : 1 - Math.exp(-h.t / 900);
    c = c.map((v, q) => lerp(v, skyC[q], fog));
  }
  const o = (j * W + i) * 3;
  rgb[o] = Math.min(255, c[0]); rgb[o + 1] = Math.min(255, c[1]); rgb[o + 2] = Math.min(255, c[2]);
}
function lerp(a, b, t) { return a + (b - a) * t; }
writePNG(out, W, H, rgb);
console.log('chunks', chunks.size);
