import { startCreative } from './_start.mjs';
// New cheats: nuke, airstrike, army, rift, tiny, giant. Stepped, with one picture of the mushroom cloud.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/gp_cheats.mjs --w 960 --h 540
export default async ({ page, url, ready, run, shot, check, logs }) => {
  await startCreative({ page, url, ready }, process.env.Q || 'test=1&preset=low&play=survival&area=heartlands&seed=4242');
  const say = async (line) => console.log(line, '->', JSON.stringify(await run(`return window.CHEATS.run(${JSON.stringify(line)})`)));
  await run(`BX.cheats.flags.god = true; G.player.pitch = -0.02; return 1`);
  await say('army 5');
  console.log('army', JSON.stringify(await run(`G.player.pos.x += 10; BX.simulate(6); return window.CheatsMore.followers.map(s => +s.pos.distanceTo(G.player.pos).toFixed(1))`)));
  await say('rift 6');
  console.log('rift', JSON.stringify(await run(`for (let i = 0; i < 60; i++) { A.Creatures.update(1 / 30, G.clock, G); BX.simulate(1 / 30); } return window.CheatsMore.rifts.map(c => c.state)`)));
  await say('tiny'); console.log('tiny h', await run(`return G.player.height`)); await say('giant'); console.log('giant h', await run(`return G.player.height`)); await say('normal');
  const seq0 = await run(`return BX.edit.seq`);
  await say('airstrike');
  await run(`BX.simulate(6); return 1`);
  console.log('airstrike edits', await run(`return BX.edit.seq - ${seq0}`));
  const seq1 = await run(`return BX.edit.seq`);
  await say('nuke');
  await run(`BX.simulate(2); return 1`);
  console.log('nuke edits', await run(`return BX.edit.seq - ${seq1}`), 'clouds', await run(`return window.CheatsMore.mushrooms.length`));
  await run(`BX.simulate(4); return 1`);
  await page.waitForTimeout(5000);
  await shot('cheat_nuke');
  await check();
};
