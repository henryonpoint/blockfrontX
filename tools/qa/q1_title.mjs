// QA: title, new game, Harbor City conquest via the real UI
export default async ({ page, url, ready, run, shot, check, logs }) => {
  const t0 = Date.now();
  await page.goto(url('test=1&preset=low')); await ready();
  console.log('ready', (Date.now() - t0) / 1000);
  await page.waitForTimeout(3000);
  await shot('q_title');
  await page.click('text=New game');
  await page.waitForTimeout(800);
  await shot('q_newgame');
  await page.click('.bx-card:has-text("Harbor City")');
  await page.click('.bx-seg button:has-text("Conquest")');
  await page.fill('.bx-row input', 'qa77');
  await page.click('.bx-row .btn:has-text("Start")');
  const t1 = Date.now();
  await page.waitForFunction(() => window.__ashlar.Game.state !== 'loading' && window.__ashlar.Game.player, null, { timeout: 180000 });
  console.log('started', (Date.now() - t1) / 1000, await run(`return { st: G.state, s: G.session, scr: A.UI.screen, battle: window.Battle && Battle.state }`));
  await page.waitForTimeout(4000);
  await shot('q_deploy');
  console.log(await run(`return document.body.innerText.slice(0, 1500)`));
  await check();
};
