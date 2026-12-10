// Vehicle lab: one long-lived browser session driven by command files, for fast physics iteration.
// Start:  flock /tmp/bfx-browser.lock node tools/tests/veh_lab.mjs &   (exits after LAB_IDLE seconds idle, default 600)
// Send:   node tools/tests/veh_lab_send.mjs file.js   (or a literal snippet with -e "...")
// A command file is the body of an async function with A, G, wait, pad in scope; its return value is printed.
// Special bodies: "__reload" reloads the page (after node build.mjs), "__quit" ends the session,
// "__shot name" renders one frame and saves shots/name.png.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { serve, EDGE, GPU_ARGS, routeThree } from '../serve.mjs';

const DIR = '/tmp/vehlab';
fs.mkdirSync(DIR + '/in', { recursive: true }); fs.mkdirSync(DIR + '/out', { recursive: true });
for (const f of fs.readdirSync(DIR + '/in')) fs.unlinkSync(DIR + '/in/' + f);
const W = +(process.env.LAB_W || 640), H = +(process.env.LAB_H || 360);
const { server, port } = await serve();
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: GPU_ARGS });
const context = await browser.newContext({ viewport: { width: W, height: H } });
await routeThree(context);
const page = await context.newPage();
let logs = [];
page.on('console', (m) => { const t = m.text(); if (!/X3595|X4000|GPU stall/.test(t)) logs.push(`[${m.type()}] ${t.slice(0, 600)}`); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message + '\n' + (e.stack || '').slice(0, 600)));
const Q = process.env.Q || 'test=1&preset=low&play=creative&seed=4242';
const run = (js) => page.evaluate(`(async()=>{ const A = window.__ashlar; const G = A.Game; const wait=(ms)=>new Promise(r=>setTimeout(r,ms)); const pad = window.__pad; ${js} })()`);

// the lab loads its own copy of the build with a module scope eval hook, so physics can be hot patched
function labPage() {
  const src = fs.readFileSync('frontlines.html', 'utf8');
  fs.writeFileSync('lab.html', src.replace('window.VEH = VEH;', 'window.VEH = VEH; window.__vehEval = (s) => eval(s);'));
}
async function boot() {
  labPage();
  await page.goto(`http://127.0.0.1:${port}/lab.html?${Q}`);
  await page.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: 180000 });
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 180000 });
  await page.waitForFunction(() => { const G = window.__ashlar.Game, p = G.player; return p && G.world.isLoaded(Math.floor(p.pos.x) + 2, Math.floor(p.pos.z)) && G.world.missing < 8; }, null, { timeout: 240000 });
  // stop drawing frames so the session costs little CPU between commands; tests step the simulation themselves
  await run(`G.__render = G.render; G.render = () => {}; A.Creatures && (A.Creatures.enabled = false); return 1`);
  if (fs.existsSync(DIR + '/pad.js')) console.log('pad', await run(fs.readFileSync(DIR + '/pad.js', 'utf8')));
}
await boot();
console.log('lab ready on', port);
fs.writeFileSync(DIR + '/ready', String(Date.now()));
const idle = +(process.env.LAB_IDLE || 600) * 1000;
let lastCmd = Date.now();
for (;;) {
  const files = fs.readdirSync(DIR + '/in').filter((f) => f.endsWith('.js')).sort();
  if (!files.length) { if (Date.now() - lastCmd > idle) break; await new Promise((r) => setTimeout(r, 200)); continue; }
  const f = files[0], body = fs.readFileSync(DIR + '/in/' + f, 'utf8'); fs.unlinkSync(DIR + '/in/' + f);
  lastCmd = Date.now(); logs = [];
  let out;
  const t0 = Date.now();
  try {
    if (body.trim() === '__quit') { fs.writeFileSync(DIR + '/out/' + f + '.txt', 'bye'); break; }
    if (body.trim() === '__reload') { await boot(); out = 'reloaded'; }
    else if (body.trim().startsWith('__shot')) {
      const name = body.trim().split(/\s+/)[1] || 'lab';
      await run(`G.__render(0.016); return 1`);
      await page.screenshot({ path: path.join('shots', name + '.png') }); out = 'shot ' + name;
    } else {
      const r = await Promise.race([run(body), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout 170s')), 170000))]);
      out = typeof r === 'string' ? r : JSON.stringify(r, null, 0);
    }
  } catch (e) { out = 'ERROR ' + String(e.message || e).slice(0, 2000); }
  const err = await page.evaluate(() => { const e = window.__lastError; window.__lastError = null; return e || null; }).catch(() => null);
  if (err) logs.push('[loop error] ' + err);
  fs.writeFileSync(DIR + '/out/' + f + '.txt', out + (logs.length ? '\n--- log ---\n' + [...new Set(logs)].slice(0, 20).join('\n') : '') + `\n(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  lastCmd = Date.now();
}
fs.rmSync(DIR + '/ready', { force: true });
await browser.close(); server.close();
console.log('lab closed');
