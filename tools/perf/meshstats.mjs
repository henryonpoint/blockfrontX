// Offline mesh census: generates and meshes the chunks around an area spawn in Node (no browser) and reports
// quads per pass, the heaviest block types and the draw calls the chunk meshes would need.
// Usage: node tools/perf/meshstats.mjs [area=harbor] [radius=13] [seedText=qa77]
import fs from 'node:fs';
import vm from 'node:vm';
const [area = 'harbor', R = '13', seedText = 'qa77', cxo = '0', czo = '0'] = process.argv.slice(2);
const src = fs.readFileSync(process.env.SHARED || new URL('../.checkshared.mjs', import.meta.url), 'utf8');
const ctx = vm.createContext({ console, Math, performance });
vm.runInContext(src + '\n;globalThis.__x = { WorldGen, meshChunk, areaSpawn, BLOCKS, B, LAYER, meshLOD: typeof meshLOD !== "undefined" ? meshLOD : null };', ctx);
const { WorldGen, meshChunk, areaSpawn, BLOCKS, LAYER } = ctx.__x;
const LNAME = []; for (const k in LAYER) LNAME[LAYER[k]] = k; const byLayer = new Map(), byKind = new Map();
let seed = 2166136261; for (const ch of seedText) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619); seed >>>= 0;
const gen = new WorldGen(seed, {});
const sp = area === 'heartlands' ? [0, 0] : areaSpawn(area, seed);
const ccx = Math.floor(sp[0] / 16) + +cxo, ccz = Math.floor(sp[1] / 16) + +czo, rad = +R;
const blocks = new Map();
const getB = (cx, cz) => { const k = cx + ',' + cz; let b = blocks.get(k); if (!b) { b = gen.generate(cx, cz).blocks; blocks.set(k, b); } return b; };
const tot = { opaque: 0, deep: 0, cutout: 0, water: 0, glass: 0, grass: 0, chunks: 0, calls: 0 }; let tg = 0, tm = 0, worst = 0;
for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
  if (dx * dx + dz * dz > (rad + 0.5) ** 2) continue;
  const cx = ccx + dx, cz = ccz + dz, nb = [];
  const t0 = performance.now();
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) nb.push(getB(cx + i, cz + j));
  const t1 = performance.now();
  const r = meshChunk(gen, cx, cz, nb, { grass: 1, leafCards: 6 });
  const t2 = performance.now(); tg += t1 - t0; tm += t2 - t1; worst = Math.max(worst, t2 - t1);
  tot.chunks++;
  for (const k of ['opaque', 'deep', 'cutout', 'water', 'glass']) if (r[k]) { tot[k] += r[k].n / 4; tot.calls += k === 'opaque' || k === 'cutout' ? 2 : k === 'deep' ? 0 : 1; }
  if (r.opaque) for (let i = 0; i < r.opaque.n; i += 4) { const l = LNAME[r.opaque.info[i * 4 + 1]] + (r.opaque.info[i * 4 + 2] & 2 ? '*' : ''); byLayer.set(l, (byLayer.get(l) || 0) + 1); }
  if (r.grass) { tot.grass += r.grass.n; tot.calls += 2; }
}
const tris = (tot.opaque + tot.cutout + tot.water + tot.glass) * 2, deepTris = tot.deep * 2;
console.log(JSON.stringify({ area, seed, center: [ccx, ccz], rad, ...tot, tris, deepTris, genMs: Math.round(tg), meshMs: Math.round(tm), worstMeshMs: Math.round(worst), avgMeshMs: +(tm / tot.chunks).toFixed(1) }));
console.log([...byLayer].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => k + ' ' + v).join(', '));
