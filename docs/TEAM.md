# BlockfrontX team brief (read this first, every agent)

You are one of several agents building BlockfrontX in parallel. Read `CLAUDE.md` (standing rules) and skim `prompt.md`
(the full vision). This file says how we split the work so nobody collides.

## What we are making

ASHLAR (a photoreal voxel sandbox: procedural PBR textures, physically based sky, volumetric clouds, deferred HDR
renderer, water, weather) crossed with Blockfront (a browser war game loved for its open maps, huge vehicle and weapon
roster and its cheat console). Players pick an area and a match type, then build, fight, drive, fly and cheat.
Beauty and smoothness come first: never make the picture worse or the frame rate lower to add a feature.

## Architecture in one minute

- `src/main/NN_name.js` files are concatenated in name order into ONE ES module with a shared top-level scope.
  So a `const Foo = {...}` in `53_weapons.js` is visible in `56_vehicles.js` (as long as you only use it at run time,
  not at load time of an earlier file). three.js is `THREE`.
- `src/shared/*.js` run in workers (world generation, meshing, textures) and are also evaluated on the main thread
  (see `00_core.js`). Order is listed in `build.mjs`.
- Renderer is deferred. Any mesh you draw must use `makeModelMaterial(opts)` (from `45_models.js`) and be added to
  `Pipeline.scenes.gbuf` (plus a `makeModelShadowMaterial` twin in `Pipeline.scenes.shadow` if it should cast sun
  shadows). See how `51_creatures.js` (skinned, procedural models) and `61_viewmodel.js` (first-person hands and
  held items, `Pipeline.scenes.view`) do it. Build geometry with `ModelBuilder` (`45_models.js`): boxes, tubes,
  bevels, per-vertex material layer, roughness, metal, emissive, tint, bones. Material layers come from the texture
  arrays (`LAYER` names in `src/shared/blocks.js` / `texgen.js`), so metal, wood, cloth and stone look real.
- Particles and debris: `Effects` (`52_effects.js`) and `Entities.burst` (`50_entities.js`).
- Sound: `Audio` (`80_audio.js`), synthesised WebAudio.
- UI: `UI` (`70_ui.js`). For new HUD pieces, create your own DOM elements and CSS from your own file rather than
  editing `70_ui.js` heavily. System sans-serif fonts only.

## The Front layer (`src/main/47_front.js`)

All new features plug in through `Front.register({ name, init, reset, start, tick, frame, lights, key, mouse, hud })`.
The game loop calls those hooks; you should rarely need to edit `85_game.js`. Read the comments at the top of
`47_front.js`. Key pieces:

- `Front.possess`: set it to a controller object (a vehicle seat, a turret) and it drives instead of the player
  (`update`, `camera`, `key`, `mouse`, optional `viewmodel`). Clear it to give control back.
- `Front.damageables`: a Set of things that can be hurt `{ pos, radius, team, dead, damage(amount, info) }`.
  Soldiers, vehicles, creatures register here. `Front.damageAt(pos, radius, amount, info)` hurts everything near.
- `Front.explode(pos, power, info)`: carves voxels, throws debris, flashes light, damages. The combat agent owns and
  may improve it (structural collapse, fire, smoke, better sound) but must keep the signature.
- `Front.cheat(name, desc, fn)`: register a cheat command. `Front.flags` holds switches like `god`, `ammo`.
- `Front.areas` / `Front.area`: area registry and current area id.
- `Game.session = { area, match }` is set by `Game.startNew(seed, mode, session)`. `match` is `'sandbox'`,
  `'conquest'`, `'tdm'`, `'buildbattle'`, `'horde'`. Query string for tests: `?test=1&preset=low&play=creative&area=heartlands&match=conquest&seed=4242`.
- Test handle: `window.__ashlar` (`A`) has `Front`, `Game` and the rest. Expose your own system on it too, e.g.
  `window.__ashlar.Battle = Battle` inside your `init()`.

## File ownership (stay in your lane)

| Owner | Files |
| --- | --- |
| Lead (merges) | `47_front.js`, `85_game.js`, `99_main.js`, `build.mjs`, `CLAUDE.md`, `docs/` |
| Combat and battles | `53_weapons.js`, `54_soldiers.js`, `55_battle.js` (more `53x_`/`54x_`/`55x_` files fine), gun parts of `61_viewmodel.js` |
| Vehicles | `56_vehicles.js`, `57_aircraft.js`, `58_naval.js`, `59_space.js` (more `56x_` to `59x_` files fine) |
| Areas and world | `src/shared/worldgen.js`, `src/shared/blocks.js`, `src/shared/texgen.js`, `22_sky.js`, `48_areas.js`, title and menu screens in `70_ui.js` |
| Cheats, multiplayer, touch (second wave) | `62_cheats.js`, `63_net.js`, `64_touch.js`, `tools/relay.mjs` |

If you truly must change a file you do not own (for example one line in `85_game.js` or `60_player.js`), keep the
change tiny, surgical and described in your final report so the lead can merge it.

## Testing in this container (no GPU, 2 CPU cores)

- Chrome uses llvmpipe software rendering: 1 to 2 fps. Never judge frame rate here. Screenshots of the 3D view come out
  vertically flipped (readback quirk, not a bug).
- Other agents share the machine. ALWAYS run browsers through the lock so only one runs at a time:
  `flock /tmp/bfx-browser.lock node tools/play.mjs your-test.mjs --w 960 --h 540`
  Keep each browser run short (a few minutes). `tools/smoke.mjs` is a working example.
- Test logic by stepping the simulation from `run()` (call your system's `tick` with fixed `dt` many times) rather
  than waiting on real frames. Check for `window.__lastError` and page errors after every run.
- If your worktree has no `node_modules`, run `ln -s /home/claude/blockfrontx/node_modules node_modules`.
- `node build.mjs` must pass before every commit (it syntax-checks the bundles).
- Reference code (read only): `/home/claude/blockfrontx/reference/` has `BlockFront/` (Blockfront 1),
  `blockfront2/`, `ashlar/` (the original generation with NOTES.md) and `giza/`.

## Performance budgets (High preset, real GPU, 1080p, 60 fps)

- Instance repeated things (soldiers, bullets, tracers, shell casings). Merge static geometry. Few draw calls.
- Soldiers: aim for 32 on screen. Use one skinned shared geometry per soldier type, cheap animation for far ones.
- Vehicles: one merged geometry per vehicle plus separate meshes only for moving parts.
- Lights: point lights go through `Front.lights` and are capped by `Q.maxLights`; muzzle flashes are short-lived.
- Do no per-frame allocation in hot loops (reuse vectors).
- Scale costly effects with `Q` (the active preset), never cut them on High or Ultra.

## Git

- You work in your own git worktree and branch. Commit often with clear messages (author is already Henry;
  end each message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`). Do not push; the lead merges and deploys.
- No em dashes or double dashes in code comments, UI text, docs or commit messages.

## Your final report

End with: branch name, files added and changed (and any line you changed outside your lane), what works, how you
tested it (stepped simulation, screenshot seen, or not tested), known gaps, and the public API other systems can call.
