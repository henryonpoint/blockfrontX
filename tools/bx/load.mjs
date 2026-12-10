// loads the shared worker source into a node context for quick world-generation checks
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const build = fs.readFileSync(path.join(root, 'build.mjs'), 'utf8');
const list = JSON.parse(build.match(/const shared = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
const src = list.map((f) => fs.readFileSync(path.join(root, 'src/shared', f), 'utf8')).join('\n');
const names = ['WorldGen', 'B', 'BLOCKS', 'BIOME', 'BIOME_NAMES', 'SEA', 'WORLD_H', 'bidx', 'LAYER', 'LAYER_COUNT', 'LAYER_DEFS', 'meshChunk', 'meshLOD', 'generateLayer', 'T_KIND', 'T_SOLID'];
const extra = ['areaAt', 'AREAS', 'buildAreas', 'MoonGen'];
const S = new Function(src + `\nreturn {${names.join(',')}, ${extra.map((n) => `${n}: typeof ${n} !== 'undefined' ? ${n} : null`).join(',')}};`)();
export default S;
