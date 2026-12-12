// Weapon lab: loads the real gun kit and view model code in Node (no browser, no GPU) and draws pictures and masks
// with a small software rasteriser, so models and poses can be checked in seconds.
//   node tools/vmlab.mjs cover [keys]        coverage numbers for hip, aim, reload and sprint (prints, writes shots/lab_cover.json)
//   node tools/vmlab.mjs view [keys]         shaded first person pictures, hip and aim side by side: shots/lab_view.png
//   node tools/vmlab.mjs side [keys]         shaded side views of the bare models: shots/lab_side.png
//   node tools/vmlab.mjs zoom [keys]         the aim picture around the screen centre, enlarged: shots/lab_zoom.png
//   node tools/vmlab.mjs tp [keys]           third person meshes (GK.thirdPerson) side views: shots/lab_tp.png
// keys: comma separated weapon keys (default: all). The pictures are previews: flat studio light, approximate
// material colours (texture layers are not synthesised here). The game itself is the judge of the final look.
import * as THREE from 'three';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');

// ---------------------------------------------------------------- load the game code in a sandbox
function deepStub(name = 'stub') {
  const cache = {};
  const f = function () {};
  return new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'then' || k === Symbol.iterator) return undefined;
      if (k === 'toString' || k === 'valueOf') return () => '';
      if (!(k in cache)) cache[k] = deepStub(name + '.' + String(k));
      return cache[k];
    },
    set(t, k, v) { cache[k] = v; return true; },
    apply() { return deepStub(name + '()'); },
    construct() { return deepStub('new ' + name); },
  });
}
function autoUniforms() {
  const u = { uBones: { value: Array.from({ length: 24 }, () => new THREE.Matrix4()) } };
  return new Proxy(u, { get(t, k) { if (!(k in t)) t[k] = { value: 0 }; return t[k]; } });
}
export function loadLab() {
  const blocks = read('shared/blocks.js');
  const parts = [
    read('shared/noise.js'),
    blocks.slice(0, blocks.indexOf('// ---------------------------------------------------------------- blocks')),
    read('shared/mesher.js').match(/const FACES = \[[\s\S]*?\n\];/)[0],
    'const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); const V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);',
    'const ITEMS = {}; function defItem(key, name, o = {}) { ITEMS[key] = Object.assign({ key, name }, o); }',
    'const PROJ = {};',
  ];
  const files = fs.readdirSync(path.join(ROOT, 'src/main')).filter((f) => /^(45_models|62_weapons|62c_gunkit|62d_weapons_more|62e_gunmodels)\.js$/.test(f)).sort();
  for (const f of files) parts.push(read('main/' + f));
  const win = {};
  const env = {
    THREE, window: win, perObjectLight() {}, makeModelMaterial: () => ({ uniforms: autoUniforms() }), makeModelShadowMaterial: () => ({ uniforms: autoUniforms() }),
    Settings: { bob: true }, U: { uRain: { value: 0 } },
    Pipeline: { scenes: { view: new THREE.Group(), gbuf: new THREE.Group() }, camera: new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 1000), vmCamera: new THREE.PerspectiveCamera(56, 16 / 9, 0.02, 20) },
    Game: { clock: 0, state: 'playing', world: { getLight: () => [0.6, 0.6, 0.6, 1] }, env: { enclosed: 0 } },
    innerWidth: 1600, innerHeight: 900,
  };
  const envProxy = new Proxy(env, {
    has(t, k) { if (typeof k !== 'string') return false; if (k in t) return true; return !(k in globalThis); },
    get(t, k) { if (k === Symbol.unscopables) return undefined; if (!(k in t)) t[k] = deepStub(String(k)); return t[k]; },
  });
  const body = parts.join('\n;\n') + '\n;return { GK, WEAPONS, Weapons, ModelBuilder, mbAppend, gkMatrix, mbBounds, LAYER };';
  const fn = new Function('__env', `with (__env) { return (function () {\n${body}\n})(); }`);
  const lab = fn(envProxy);
  lab.env = env;
  // the state Weapons.init would make, without the HUD
  const W = lab.Weapons;
  W.root = new THREE.Group(); W.gunMat = env.makeModelMaterial(); W.skinMat = env.makeModelMaterial(); W.light = new THREE.Vector4(0.6, 0.6, 0.6, 1);
  W.flashGeo = lab.GK.muzzleFlashGeometry();
  W.st = { cd: 0, reloadT: -1, boltT: -1, draw: 0, cookT: -1, spin: 0, swingT: -1, swingHit: false, shells: 0, recoilT: 1, fireAnim: 0 };
  if (W.labInit) W.labInit();
  const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, bobAmt: 0, bobPhase: 0, landOff: 0, lookDX: 0, lookDY: 0, sprinting: false, crouching: false, onGround: true, dead: false, mouse: { left: false, right: false }, heldDef: null, inventory: { slots: [] } };
  env.Game.player = player;
  lab.player = player;
  lab.pose = (key, name, o = {}) => {
    player.heldDef = { type: 'weapon', weapon: key };
    const d = lab.WEAPONS[key];
    if (W.curKey !== key) { W.curKey = key; }
    W.equipT = 1; Object.assign(W.st, { reloadT: -1, boltT: -1, swingT: -1, cookT: -1, fireAnim: 0, draw: 0, spin: 0 });
    W.kick = 0; W.kickYaw = 0; W.shakeAmt = 0; W.flashT = 0; W._sx = 0; W._sy = 0; W._spr = 0; W.blocking = false;
    player.bobAmt = 0; player.landOff = 0; player.sprinting = false; player.lookDX = 0; player.lookDY = 0;
    W.aimT = name === 'ads' ? 1 : 0;
    if (W._resetSprings) W._resetSprings();
    if (name === 'reload') W.st.reloadT = d.reload * (o.t === undefined ? 0.35 : o.t);
    if (name === 'sprint') { W._spr = 1; player.sprinting = true; }
    if (name === 'fire') W.st.fireAnim = 1;
    if (name === 'fire' && W.recoilKick) { W._lastFA = 1; W.recoilKick(d); for (let i = 0; i < (o.t === undefined ? 2 : o.t); i++) W.viewmodel(player, 1 / 60); }
    if (name === 'block') { W.blocking = true; }
    if (name === 'bolt') W.st.boltT = (o.t === undefined ? 0.4 : o.t) * (d.pump ? 0.5 : 0.95);
    if (name === 'swing') W.st.swingT = (o.t === undefined ? 0.3 : o.t) * Math.min(0.42, 60 / d.rpm);
    if (name === 'cook') W.st.cookT = 0.5;
    if (name === 'draw') W.st.draw = o.t === undefined ? 1 : o.t;
    if (name === 'sprint') W._spr = 1;
    W.viewmodel(player, 0);
    const vm = W.vms.get(key);
    return vm;
  };
  return lab;
}

// ---------------------------------------------------------------- tiny software rasteriser
const LAYER_RGB = {
  iron: [0.55, 0.55, 0.56], oak_planks: [0.62, 0.45, 0.29], birch_planks: [0.78, 0.68, 0.52], pine_planks: [0.72, 0.56, 0.38], leather: [0.42, 0.33, 0.27],
  cloth: [0.7, 0.68, 0.64], skin: [0.86, 0.68, 0.58], hull_panel: [0.82, 0.82, 0.82], clay: [0.72, 0.56, 0.46], terracotta: [0.75, 0.5, 0.36], stone: [0.55, 0.55, 0.53], glass: [0.6, 0.65, 0.66],
};
function layerName(lab, i) { for (const k in lab.LAYER) if (lab.LAYER[k] === i) return k; return ''; }
export class Raster {
  constructor(w, h, bg = [0.16, 0.2, 0.25]) { this.w = w; this.h = h; this.rgb = new Float32Array(w * h * 3); this.z = new Float32Array(w * h).fill(Infinity); this.cover = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { const t = Math.floor(i / w) / h; this.rgb[i * 3] = bg[0] * (1 - t * 0.4); this.rgb[i * 3 + 1] = bg[1] * (1 - t * 0.4); this.rgb[i * 3 + 2] = bg[2] * (1 - t * 0.4); } }
  // draw a geometry (BufferGeometry with aMat/aTint) with model matrix M (to view space), projection P (view to clip)
  draw(lab, g, M, P, opts = {}) {
    const pos = g.attributes.position.array, nrm = g.attributes.normal.array, tint = g.attributes.aTint ? g.attributes.aTint.array : null, mat = g.attributes.aMat ? g.attributes.aMat.array : null;
    const bone = opts.bones && g.attributes.aBone ? g.attributes.aBone.array : null;
    const n = pos.length / 3, sx = new Float32Array(n), sy = new Float32Array(n), sz = new Float32Array(n), col = new Float32Array(n * 3), ok = new Uint8Array(n);
    const v = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3(), va = new THREE.Vector3(), vb = new THREE.Vector3(), Mb = new THREE.Matrix4();
    const L = new THREE.Vector3(-0.4, 0.75, 0.55).normalize(), L2 = new THREE.Vector3(0.6, 0.2, 0.4).normalize();
    const lname = {};
    for (let i = 0; i < n; i++) {
      v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); nn.set(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]);
      if (bone) { const b0 = opts.bones[Math.round(bone[i * 4])], b1 = opts.bones[Math.round(bone[i * 4 + 1])], w = bone[i * 4 + 2]; if (w > 0.001) { va.copy(v).applyMatrix4(b0); vb.copy(v).applyMatrix4(b1); v.copy(va.multiplyScalar(1 - w).addScaledVector(vb, w)); } else v.applyMatrix4(b0); nn.applyMatrix3(nm.getNormalMatrix(b0)); }
      v.applyMatrix4(M); nn.applyMatrix3(nm.getNormalMatrix(M)).normalize();
      if (v.z > -0.015) continue;
      const vz = v.z; v.applyMatrix4(P);
      ok[i] = 1; sx[i] = (v.x * 0.5 + 0.5) * this.w; sy[i] = (1 - (v.y * 0.5 + 0.5)) * this.h; sz[i] = -vz;
      // shade
      let base = [0.7, 0.7, 0.7], metal = 0, rough = 0.6, emis = 0;
      if (mat) { const li = mat[i * 4]; if (li >= 0) { const k = lname[li] || (lname[li] = layerName(lab, Math.round(li))); base = LAYER_RGB[k] || [0.6, 0.6, 0.6]; } rough = mat[i * 4 + 1] < 0 ? 0.6 : mat[i * 4 + 1]; metal = Math.max(0, mat[i * 4 + 2]); emis = mat[i * 4 + 3]; }
      const t = tint ? [tint[i * 4], tint[i * 4 + 1], tint[i * 4 + 2], tint[i * 4 + 3]] : [1, 1, 1, 1];
      const alb = [base[0] * t[0], base[1] * t[1], base[2] * t[2]];
      const d1 = Math.max(0, nn.dot(L)), d2 = Math.max(0, nn.dot(L2)), amb = 0.28 + 0.14 * nn.y;
      const hv = new THREE.Vector3(L.x, L.y, L.z + 1).normalize(), spec = Math.pow(Math.max(0, nn.dot(hv)), 4 + (1 - rough) * 60) * (0.08 + metal * 0.9) * (1.2 - rough);
      const fres = Math.pow(1 - Math.max(0, nn.z), 3) * 0.25;
      const diffK = (1 - metal * 0.75);
      for (let c = 0; c < 3; c++) {
        let o = alb[c] * (d1 * 1.0 + d2 * 0.35 + amb) * diffK * t[3] + (spec + fres * (0.3 + metal)) * (metal > 0.5 ? alb[c] * 1.4 + 0.1 : 1) * t[3];
        if (emis > 0.5) o = Math.min(1.6, alb[c] * (1 + emis * 0.06));
        col[i * 3 + c] = o;
      }
    }
    const idx = g.index.array, W = this.w, H = this.h;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (!ok[a] || !ok[b] || !ok[c]) continue;
      const x0 = Math.max(0, Math.floor(Math.min(sx[a], sx[b], sx[c]))), x1 = Math.min(W - 1, Math.ceil(Math.max(sx[a], sx[b], sx[c])));
      const y0 = Math.max(0, Math.floor(Math.min(sy[a], sy[b], sy[c]))), y1 = Math.min(H - 1, Math.ceil(Math.max(sy[a], sy[b], sy[c])));
      const ar = (sx[b] - sx[a]) * (sy[c] - sy[a]) - (sx[c] - sx[a]) * (sy[b] - sy[a]); if (Math.abs(ar) < 1e-12) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((sx[b] - px) * (sy[c] - py) - (sx[c] - px) * (sy[b] - py)) / ar, w1 = ((sx[c] - px) * (sy[a] - py) - (sx[a] - px) * (sy[c] - py)) / ar, w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = 1 / (w0 / sz[a] + w1 / sz[b] + w2 / sz[c]);
        const pi = y * W + x;
        this.cover[pi] = 1;
        if (z >= this.z[pi]) continue;
        this.z[pi] = z;
        for (let k = 0; k < 3; k++) this.rgb[pi * 3 + k] = col[a * 3 + k] * w0 + col[b * 3 + k] * w1 + col[c * 3 + k] * w2;
      }
    }
  }
  // downsample by s and return 8 bit RGB, filmic tone map
  pixels(s = 1) {
    const w = this.w / s | 0, h = this.h / s | 0, out = new Uint8Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let v = 0; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) v += this.rgb[((y * s + j) * this.w + x * s + i) * 3 + c];
      v /= s * s; v = v / (1 + v * 0.45) * 1.25; out[(y * w + x) * 3 + c] = Math.max(0, Math.min(255, Math.round(Math.pow(Math.max(0, v), 1 / 2.2) * 255)));
    }
    return { w, h, data: out };
  }
}
// ---------------------------------------------------------------- PNG writer and a sheet with labels (5x7 font)
function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
export function writePNG(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
const FONT = (() => {
  const s = {
    a: '01110,00001,01111,10001,01111', b: '10000,10000,11110,10001,11110', c: '01110,10000,10000,10000,01110', d: '00001,00001,01111,10001,01111', e: '01110,10001,11111,10000,01110', f: '00110,01000,11100,01000,01000', g: '01111,10001,01111,00001,01110', h: '10000,10000,11110,10001,10001', i: '00100,00000,01100,00100,01110', j: '00010,00000,00010,10010,01100', k: '10000,10010,11100,10010,10001', l: '01100,00100,00100,00100,01110', m: '11010,10101,10101,10101,10001', n: '11110,10001,10001,10001,10001', o: '01110,10001,10001,10001,01110', p: '11110,10001,11110,10000,10000', q: '01111,10001,01111,00001,00001', r: '10110,11000,10000,10000,10000', s: '01111,10000,01110,00001,11110', t: '01000,11100,01000,01001,00110', u: '10001,10001,10001,10011,01101', v: '10001,10001,10001,01010,00100', w: '10001,10101,10101,10101,01010', x: '10001,01010,00100,01010,10001', y: '10001,10001,01111,00001,01110', z: '11111,00010,00100,01000,11111',
    0: '01110,10011,10101,11001,01110', 1: '00100,01100,00100,00100,01110', 2: '11110,00001,01110,10000,11111', 3: '11110,00001,00110,00001,11110', 4: '10010,10010,11111,00010,00010', 5: '11111,10000,11110,00001,11110', 6: '01110,10000,11110,10001,01110', 7: '11111,00010,00100,01000,01000', 8: '01110,10001,01110,10001,01110', 9: '01110,10001,01111,00001,01110', '.': '00000,00000,00000,00000,00100', ' ': '00000,00000,00000,00000,00000', '_': '00000,00000,00000,00000,11111', ':': '00000,00100,00000,00100,00000', '-': '00000,00000,01110,00000,00000',
  };
  return s;
})();
function text(img, w, x, y, str, col = [255, 230, 80]) {
  for (const ch of String(str).toLowerCase()) { const g = FONT[ch] || FONT[' ']; const rows = g.split(','); for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (rows[j][i] === '1') for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) { const px = x + i * 2 + sx, py = y + j * 2 + sy; const o = (py * w + px) * 3; if (px < w && o >= 0 && o < img.length) { img[o] = col[0]; img[o + 1] = col[1]; img[o + 2] = col[2]; } } x += 12; }
}
export function sheet(file, tiles, cols, label = true) {
  const tw = tiles[0].w, th = tiles[0].h + (label ? 14 : 0), rows = Math.ceil(tiles.length / cols);
  const W = tw * cols, H = th * rows, img = new Uint8Array(W * H * 3).fill(18);
  tiles.forEach((t, i) => {
    const x0 = (i % cols) * tw, y0 = Math.floor(i / cols) * th + (label ? 14 : 0);
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) for (let c = 0; c < 3; c++) img[((y0 + y) * W + x0 + x) * 3 + c] = t.data[(y * t.w + x) * 3 + c];
    if (label) text(img, W, x0 + 3, y0 - 12, t.label || '', t.bad ? [255, 90, 90] : [255, 230, 80]);
  });
  writePNG(file, W, H, img);
}
function mark(t, x, y, r, col) { for (let a = 0; a < 64; a++) { const px = Math.round(x + Math.cos(a / 64 * 6.283) * r), py = Math.round(y + Math.sin(a / 64 * 6.283) * r); if (px >= 0 && py >= 0 && px < t.w && py < t.h) { const o = (py * t.w + px) * 3; t.data[o] = col[0]; t.data[o + 1] = col[1]; t.data[o + 2] = col[2]; } } }

// ---------------------------------------------------------------- views
function drawVM(lab, vm, R, P) {
  const W = lab.Weapons;
  vm.group.updateMatrix();
  const M = new THREE.Matrix4();
  for (const m of vm.group.children) {
    if (!m.visible || !m.geometry || m === vm.flash) continue;
    m.updateMatrix(); M.multiplyMatrices(vm.group.matrix, m.matrix);
    R.draw(lab, m.geometry, M, P, { bones: m.material && m.material.uniforms && m.geometry.attributes.aBone ? m.material.uniforms.uBones.value : null });
  }
}
function fpTile(lab, key, pose, w, h, ss, o = {}) {
  const vm = lab.pose(key, pose, o);
  const R = new Raster(w * ss, h * ss);
  const cam = lab.env.Pipeline.vmCamera; cam.aspect = w / h; cam.updateProjectionMatrix();
  if (lab.Weapons.root.visible) drawVM(lab, vm, R, cam.projectionMatrix);
  const t = R.pixels(ss); t.cover = R.cover; t.rw = R.w; t.rh = R.h; t.scoped = !lab.Weapons.root.visible;
  return t;
}
function stats(cover, w, h) {
  let c = 0, cn = 0, up = 0, un = 0, hc = 0, hn = 0, all = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const m = cover[y * w + x], dx = (x + 0.5 - w / 2) / h, dy = (h / 2 - y - 0.5) / h, r = Math.hypot(dx, dy);
    all += m; if (r < 0.04) { cn++; c += m; } if (r < 0.035 && dy > 0.004) { un++; up += m; } if (r < 0.15) { hn++; hc += m; }
  }
  return { c: +(c / cn).toFixed(3), up: +(up / un).toFixed(3), hc: +(hc / hn).toFixed(3), all: +(all / (w * h)).toFixed(3) };
}
function sideTile(lab, geos, w, h, ss, view = 'side') {
  // geos: [{ geometry, matrix }] in the gun frame; frame them in an orthographic like long lens view
  const R = new Raster(w * ss, h * ss, [0.22, 0.24, 0.27]);
  const box = new THREE.Box3();
  for (const g of geos) { g.geometry.computeBoundingBox(); box.union(g.geometry.boundingBox.clone().applyMatrix4(g.matrix)); }
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(8, w / h, 0.1, 200);
  const span = Math.max(s.z, s.y * w / h, s.x * w / h) * 1.12;
  const dist = span / 2 / Math.tan(4 * Math.PI / 180) / (w / h);
  if (view === 'side') cam.position.set(c.x + dist, c.y + dist * 0.06, c.z);
  else cam.position.set(c.x + dist * 0.75, c.y + dist * 0.35, c.z + dist * 0.55);
  cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const M = new THREE.Matrix4();
  for (const g of geos) { M.multiplyMatrices(cam.matrixWorldInverse, g.matrix); R.draw(lab, g.geometry, M, cam.projectionMatrix); }
  return R.pixels(ss);
}

if (process.argv[1] && process.argv[1].endsWith('vmlab.mjs')) {
  const mode = process.argv[2] || 'cover';
  const lab = loadLab();
  const keys = process.argv[3] ? process.argv[3].split(',') : Object.keys(lab.WEAPONS);
  const outDir = path.join(ROOT, 'shots'); fs.mkdirSync(outDir, { recursive: true });
  if (mode === 'cover') {
    const res = {};
    for (const k of keys) {
      const d = lab.WEAPONS[k], r = { kind: d.kind };
      for (const p of ['hip', 'ads', 'reload', 'sprint', 'fire']) {
        if (p === 'ads' && !(d.kind === 'gun' || d.kind === 'bow')) continue;
        if ((p === 'reload' || p === 'fire') && d.kind !== 'gun') continue;
        const t = fpTile(lab, k, p, 240, 135, 1); r[p] = Object.assign(stats(t.cover, 240, 135), { scoped: t.scoped });
      }
      const vm = lab.Weapons.vms.get(k);
      r.draws = vm.group.children.filter((m) => m.geometry && m !== vm.flash).length; r.tris = vm.group.children.reduce((a, m) => a + (m.geometry && m !== vm.flash ? m.geometry.index.count / 3 : 0), 0);
      res[k] = r;
      const f = (o) => o ? `c ${o.c.toFixed(2)} up ${o.up.toFixed(2)} hc ${o.hc.toFixed(2)} all ${o.all.toFixed(2)}${o.scoped ? ' S' : ''}` : ''.padEnd(28);
      const bad = (r.hip.hc > 0.005 ? 'HIP ' : '') + (r.ads && !r.ads.scoped && r.ads.up > 0.0 ? 'ADS ' : '') + (r.reload && r.reload.hc > 0.02 ? 'RELOAD ' : '') + (r.sprint && r.sprint.hc > 0.005 ? 'SPRINT' : '');
      console.log(k.padEnd(12), 'hip', f(r.hip), '| ads', f(r.ads), '| rl', r.reload ? r.reload.hc.toFixed(2) : '  ', 'sp', r.sprint.hc.toFixed(2), '| draws', r.draws, 'tris', r.tris, bad);
    }
    fs.writeFileSync(path.join(outDir, 'lab_cover.json'), JSON.stringify(res));
  } else if (mode === 'view') {
    const tiles = [];
    const poses = (process.env.POSES || 'hip,ads').split(',');
    for (const k of keys) for (const p0 of poses) {
      const [p, pt] = p0.split('@');
      const d = lab.WEAPONS[k]; if (p === 'ads' && !(d.kind === 'gun' || d.kind === 'bow')) { const t = fpTile(lab, k, 'hip', 320, 180, 2); t.data.fill(18); t.label = ''; tiles.push(t); continue; }
      const t = fpTile(lab, k, p, 320, 180, 2, { t: pt === undefined ? undefined : +pt }); const s = stats(t.cover, t.rw, t.rh);
      mark(t, 160, 90, 2, [255, 40, 40]); if (p !== 'ads') mark(t, 160, 90, 27, [255, 210, 0]);
      t.label = `${k} ${p0}${t.scoped ? ' scope' : ''} ${p === 'ads' ? 'c' + s.c + ' u' + s.up : 'h' + s.hc}`; t.bad = p === 'ads' ? !t.scoped && s.up > 0 : s.hc > 0.005;
      tiles.push(t);
    }
    sheet(path.join(outDir, process.env.OUT || 'lab_view.png'), tiles, +(process.env.COLS || 4));
  } else if (mode === 'zoom') {
    const tiles = [];
    for (const k of keys) {
      const d = lab.WEAPONS[k]; if (!(d.kind === 'gun' || d.kind === 'bow')) continue;
      const big = fpTile(lab, k, 'ads', 1600, 900, 1);
      // crop the middle 400 x 300
      const cw = 400, ch = 300, t = { w: cw, h: ch, data: new Uint8Array(cw * ch * 3) };
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) for (let c = 0; c < 3; c++) t.data[(y * cw + x) * 3 + c] = big.data[((y + 450 - ch / 2) * 1600 + x + 800 - cw / 2) * 3 + c];
      mark(t, cw / 2, ch / 2, 2, [255, 40, 40]); mark(t, cw / 2, ch / 2, 36, [255, 40, 40]);
      t.label = k + (big.scoped ? ' scoped' : ''); tiles.push(t);
    }
    sheet(path.join(outDir, process.env.OUT || 'lab_zoom.png'), tiles, 4);
  } else if (mode === 'side' || mode === 'tp') {
    const tiles = [];
    for (const k of keys) {
      const d = lab.WEAPONS[k];
      let geos;
      if (mode === 'tp') { const t = lab.GK.thirdPerson(k); geos = [{ geometry: t.mb.geometry(), matrix: new THREE.Matrix4() }]; }
      else { const g = lab.GK.build(d.model); geos = [g.body, g.mag, g.bolt, g.extra].filter((p) => p && p.n).map((p) => ({ geometry: p.geometry(), matrix: new THREE.Matrix4() })); }
      const t = sideTile(lab, geos, 480, 200, 2, process.env.VIEW || 'side');
      const tris = geos.reduce((a, g) => a + g.geometry.index.count / 3, 0);
      t.label = `${k} ${d.model} ${tris}`; tiles.push(t);
    }
    sheet(path.join(outDir, process.env.OUT || (mode === 'tp' ? 'lab_tp.png' : 'lab_side.png')), tiles, +(process.env.COLS || 3));
  }
}
