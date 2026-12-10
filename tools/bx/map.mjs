// ascii map of biomes / areas: node tools/bx/map.mjs [seed] [half] [step]
import S from './load.mjs';
const seed = +(process.argv[2] || 4242), half = +(process.argv[3] || 3000), step = +(process.argv[4] || 60);
const g = new S.WorldGen(seed, {});
const ch = '~rbmfgdMtsP';
let out = '';
const t0 = Date.now();
for (let z = -half; z <= half; z += step) {
  let row = '';
  for (let x = -half; x <= half; x += step) {
    const c = g.column(x, z, {});
    let k = ch[c.biome];
    if (c.river > 0.5) k = '=';
    if (S.areaAt) { const a = S.areaAt(x, z, seed); if (a && a.edge < 0.06 && a.id !== 'heartlands') k = '#'; }
    if (Math.abs(x) < step / 2 && Math.abs(z) < step / 2) k = '@';
    row += k;
  }
  out += row + '\n';
}
console.log(out);
console.log('ms', Date.now() - t0);
