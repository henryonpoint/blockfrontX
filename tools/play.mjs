// Drives the real game in Chrome or Edge. Usage: node tools/play.mjs script.mjs [--w 1600 --h 900]
import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { serve, EDGE, GPU_ARGS, routeThree } from './serve.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const { server, port } = await serve();
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: GPU_ARGS });
// DEVICE=iphone or DEVICE=ipad (landscape) or iphone-p / ipad-p (portrait): touch emulation with an iOS user agent
const DEVS = {
  iphone: { viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1' },
  'iphone-p': { viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1' },
  ipad: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, ua: 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1' },
};
DEVS['ipad-p'] = { ...DEVS.ipad, viewport: { width: 820, height: 1180 } };
const dev = DEVS[process.env.DEVICE];
const context = await browser.newContext(dev ? { viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, userAgent: dev.ua, hasTouch: true, isMobile: true } : { viewport: { width: +opt('w', 1600), height: +opt('h', 900) } });
await routeThree(context);
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { const t = m.text(); if (!/X3595|X4000/.test(t)) logs.push(`[${m.type()}] ${t.slice(0, 900)}`); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message + '\n' + (e.stack || '').slice(0, 900)));
const url = (q = process.env.Q || 'test=1&preset=low') => `http://127.0.0.1:${port}/frontlines.html?${q}`;
const ready = async () => { await page.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: 120000 }); };
const run = (js) => page.evaluate(`(async()=>{ const A = window.__ashlar; const G = A.Game; const wait=(ms)=>new Promise(r=>setTimeout(r,ms)); ${js} })()`);
const shot = (n) => page.screenshot({ path: 'shots/' + n + '.png' });
const check = async () => { const e = await page.evaluate(() => window.__lastError || null); if (e) logs.push('[loop error] ' + e); };
try {
  const mod = await import(pathToFileURL(path.resolve(args[0])).href);
  await mod.default({ page, url, ready, run, shot, check, logs });
} catch (e) { console.log('SCRIPT ERROR', e.message.slice(0, 1500)); }
await check();
if (logs.length) console.log('--- browser log ---\n' + [...new Set(logs)].slice(0, 25).join('\n'));
await browser.close(); server.close();
