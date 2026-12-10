// Send one command to the vehicle lab (tools/tests/veh_lab.mjs) and print its answer.
// node tools/tests/veh_lab_send.mjs file.js     or     node tools/tests/veh_lab_send.mjs -e "return VEH.list.length"
import fs from 'node:fs';
const DIR = '/tmp/vehlab';
const a = process.argv.slice(2);
const body = a[0] === '-e' ? a.slice(1).join(' ') : fs.readFileSync(a[0], 'utf8');
const name = Date.now() + '_' + Math.floor(Math.random() * 1e4) + '.js';
if (!fs.existsSync(DIR + '/ready')) { console.log('lab is not running'); process.exit(1); }
fs.writeFileSync(DIR + '/in/' + name + '.tmp', body); fs.renameSync(DIR + '/in/' + name + '.tmp', DIR + '/in/' + name);
const out = DIR + '/out/' + name + '.txt';
const t0 = Date.now();
while (!fs.existsSync(out)) { if (Date.now() - t0 > 400000) { console.log('no answer'); process.exit(1); } await new Promise((r) => setTimeout(r, 150)); }
await new Promise((r) => setTimeout(r, 50));
console.log(fs.readFileSync(out, 'utf8')); fs.unlinkSync(out);
