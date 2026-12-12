import { startCreative } from './_start.mjs';
// Animation as frame strips: drives a Puppet with set states (idle, walk, run, sprint, crouch walk, strafe, turn on
// the spot, aim, reload, throw, swing, jump, death) at 30 frames a second and writes the joint positions of every
// frame to shots/puppet.json; tools/stickstrip.py draws them as side and front stick figure strips.
// Usage: flock /tmp/bfx-browser.lock node tools/play.mjs tools/tests/puppet_strip.mjs --w 320 --h 180
import fs from 'fs';
export default async ({ page, url, ready, run }) => {
  await startCreative({ page, url, ready }, 'test=1&preset=low&play=creative&seed=4242');
  const out = await run(`
    const P = window.Puppet, PM = window.PeopleModels, M = Array.from({ length: 24 }, () => new A.THREE.Matrix4());
    const base = () => ({ vx: 0, vz: 0, speed: 0, crouch: false, aim: 0, pitch: 0, onGround: true, inWater: false, seated: false, fire: 0, reload: -1, throwT: -1, swing: -1, draw: 0, hit: 0, dead: -1, fallDir: Math.PI, grips: PM.grips('talbot'), turn: 0 });
    const clips = {
      idle: (t, s) => {},
      walk: (t, s) => { s.vz = 1.6; s.speed = 1.6; },
      run: (t, s) => { s.vz = 5; s.speed = 5; },
      sprint: (t, s) => { s.vz = 7.5; s.speed = 7.5; },
      crouch: (t, s) => { s.vz = 1.4; s.speed = 1.4; s.crouch = true; },
      strafe: (t, s) => { s.vx = 2; s.speed = 2; s.aim = 1; },
      turn: (t, s) => { s.turn = 2.5; },
      aimwalk: (t, s) => { s.vz = 1.5; s.speed = 1.5; s.aim = 1; s.pitch = 0.2; },
      reload: (t, s) => { s.reload = (t % 2.2) / 2.2; },
      throw: (t, s) => { s.throwT = Math.min(1, t / 0.6); },
      jump: (t, s) => { s.onGround = !(t > 0.2 && t < 0.9); s.vz = 3; s.speed = 3; },
      death: (t, s) => { s.dead = t; },
    };
    const res = {};
    for (const [name, f] of Object.entries(clips)) {
      const pu = new P(7), frames = [];
      for (let i = 0; i < 48; i++) { const s = base(); f(i / 30, s); pu.update(s, 1 / 30, M); if (i % 3 === 0) frames.push(pu.wp.map((v) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)]).concat([[+pu.gunP.x.toFixed(3), +pu.gunP.y.toFixed(3), +pu.gunP.z.toFixed(3)]])); }
      res[name] = frames;
    }
    return res;`);
  fs.mkdirSync('shots', { recursive: true });
  fs.writeFileSync('shots/puppet.json', JSON.stringify(out));
  console.log('clips', Object.keys(out).join(' '));
};
