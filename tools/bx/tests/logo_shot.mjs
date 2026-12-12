// load screen and title screen with the logo: node tools/play.mjs tools/bx/tests/logo_shot.mjs --w 1280 --h 720
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url(process.env.Q || 'preset=low'));
  await page.waitForTimeout(2500);
  await shot('logo_load');
  await page.setViewportSize({ width: 420, height: 760 });
  await page.waitForTimeout(500);
  await shot('logo_load_narrow');
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready();
  await page.waitForTimeout(9000);
  await shot('logo_title');
  console.log(JSON.stringify(await page.evaluate(() => ({ icon: (document.querySelector('link[rel=icon]') || {}).href ? 'set' : 'none', err: window.__lastError || null, title: document.title }))));
  await check();
};
