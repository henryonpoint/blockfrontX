// title screen and new game screen screenshots: node tools/play.mjs tools/bx/tests/title_shot.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check }) => {
  await page.goto(url(process.env.Q || 'preset=low')); await ready();
  await page.waitForTimeout(12000);
  await shot('bx_title');
  await run(`A.UI.showNewGame(G);`);
  await page.waitForTimeout(800);
  await shot('bx_newgame');
  console.log(JSON.stringify(await run(`return { state: G.state, area: window.Areas && Areas.current(), err: window.__lastError || null, cam: G.world && [Math.round(A.Pipeline.camera.position.x), Math.round(A.Pipeline.camera.position.y), Math.round(A.Pipeline.camera.position.z)] };`)));
  await check();
};
