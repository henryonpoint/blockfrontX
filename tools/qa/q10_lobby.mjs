// QA: the online lobby through the real UI in two pages (?net=local): host, join by typed code, ready, start
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const B = await page.context().newPage();
  B.on('pageerror', (e) => logs.push('[B pageerror] ' + e.message));
  const q = 'test=1&preset=low&net=local';
  const rd = (pg) => pg.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: 300000 });
  await page.goto(url(q)); await rd(page); await B.goto(url(q)); await rd(B);
  await page.click('button:has-text("Play online")'); await sleep(1500);
  await shot('q10_lobby');
  await page.click('button:has-text("Host game")');
  await page.waitForFunction(() => document.querySelector('.bxl-code'), null, { timeout: 60000 });
  const code = await page.evaluate(() => document.querySelector('.bxl-code').textContent);
  console.log('room code', code);
  await shot('q10_room');
  await B.click('button:has-text("Play online")'); await sleep(1500);
  await B.fill('input[placeholder="ABCD"]', code); await B.click('button.go:has-text("Join")');
  await sleep(6000);
  console.log('B state', await B.evaluate(() => (() => { const NET = window.__ashlar.NET; return JSON.stringify({ code: NET.code, active: NET.active, peers: NET.peers.size, msg: (document.querySelector(".bxl-msg") || {}).textContent }); })()));
  await B.screenshot({ path: 'shots/q10_joined.png' });
  console.log('A peers', await page.evaluate(() => window.__ashlar.NET.peers.size));
  await B.click('button.go:has-text("Ready")'); // the host starts ready
  await sleep(1500);
  await page.click('button:has-text("Start the match")');
  const t0 = Date.now();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 200000 }).catch(() => {});
  await B.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 200000 }).catch(() => {});
  console.log('both playing after', (Date.now() - t0) / 1000, await page.evaluate(() => window.__ashlar.Game.state), await B.evaluate(() => window.__ashlar.Game.state));
  await sleep(5000);
  await shot('q10_hostgame');
  console.log('errors', await page.evaluate(() => window.__lastError || null), await B.evaluate(() => window.__lastError || null));
  await check();
};
