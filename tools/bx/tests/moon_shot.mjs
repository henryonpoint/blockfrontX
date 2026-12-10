// Moon look: start on the Moon, screenshots toward the Earth and over the base. Q='test=1&preset=low&play=creative&area=moon&seed=4242'
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url()); await ready();
  await page.waitForFunction(() => window.__ashlar.Game.state === 'playing', null, { timeout: 240000 });
  await page.waitForTimeout(15000);
  await run(`A.UI.setHUD(false); BX.hud.root.style.display = 'none';`);
  await shot('moon_earth');
  await run(`const p = G.player; p.yaw = p.camYaw = p.yaw + 2.4; p.pitch = p.camPitch = -0.1;`);
  await page.waitForTimeout(9000);
  await shot('moon_base');
  console.log(JSON.stringify(await run(`return { moon: Areas.isMoon, err: window.__lastError || null, sky: A.U.uMoonSky.value, light: A.U.uLightColor.value.toArray().map(v=>+v.toFixed(2)) };`)));
  await check();
};
