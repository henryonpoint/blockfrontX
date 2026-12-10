# BlockfrontX team brief (read this first, every agent)

You are one of several agents building BlockfrontX in parallel, each in your own git worktree and branch. Read
`CLAUDE.md` (standing rules) and skim `prompt.md` (the full vision). This file says how the code is laid out and how
we split the work so nobody collides. The lead merges branches into `main` and deploys to GitHub Pages.

## What we are making

ASHLAR (a photoreal voxel sandbox: procedural PBR textures, physically based sky, volumetric clouds, deferred HDR
renderer, water, weather) crossed with Blockfront (a browser war game loved for its open maps, huge vehicle and weapon
roster and its cheat console). One continent of areas (Heartlands, Harbor City, Iron Coast 1944, The Atoll, The Sun
Dynasty, Frostspire) plus the Moon. Players build, fight, drive, fly, cheat and play online.
Beauty and smoothness come first: never make the picture worse or the frame rate lower to add a feature.

## Architecture in one minute

- `src/main/NN_name.js` files are concatenated in name order into ONE ES module with a shared top-level scope.
  A `const Foo` in one file is visible in every other file at run time. three.js is `THREE`.
- `src/shared/*.js` run in workers (world generation, meshing, textures) and are also evaluated on the main thread
  (see `00_core.js`, which lists the exported names). File order is in `build.mjs`.
- Renderer is deferred. Any mesh you draw uses `makeModelMaterial(opts)` (`45_models.js`) and goes into
  `Pipeline.scenes.gbuf` (plus a `makeModelShadowMaterial` twin in `Pipeline.scenes.shadow` to cast sun shadows).
  First-person models go in `Pipeline.scenes.view`. Build geometry with `ModelBuilder` (`45_models.js`): boxes,
  tubes, bevels, per-vertex material layer, roughness, metal, emissive, tint, bones (skinning). Material layers come
  from the texture arrays (`LAYER`, defined in `src/shared/blocks.js`, `texgen.js`, `texgen_bx.js`), so metal, wood,
  cloth and stone look real. `51_creatures.js` (skinned creatures) and `56_vehicle_models.js` are good examples.
- Particles and debris: `Effects` (`52_effects.js`), `Entities.burst` (`50_entities.js`), BX `particles` hook.
- Sound: `Audio` (`80_audio.js`), synthesised WebAudio.
- UI: `UI` (`70_ui.js`). For HUD, use `BX.hud.panel(id)` or your own DOM from your own file. System sans-serif only.

## The BX engine layer (`src/main/41_bx_core.js`): read its header comment fully

- `BX.register({ name, init, fixed(dt), update(dt), camera, lights, particles, viewmodel, itemModel, ... })`.
  `fixed` runs at 30 Hz while simulating (use it for game logic, AI, networking); `update` every rendered frame.
- `BX.input` (action map, keyboard, mouse, gamepad, `claim` to take input from the player), `BX.hud`
  (messages, kill feed, panels), `BX.edit` (ALL world changes go through `BX.edit.set`, logged with a sequence number
  for network sync), teams (`BX.teams`: 1 Larkspur Accord, 2 Cinder Pact), `BX.registerDamageable`, `BX.damage`,
  `BX.raycastTargets`, events (`BX.on('kill'|'explode'|'edit'|...)`), `BX.rng`, `BX.simulate(seconds)` for tests.
- Vehicles: `VEH` (`55_vehicles.js` header): `spawn(type, pos, yaw, opts)`, `types`, `list`, `enter`, `exit`,
  `damageables()`, `hit`, `explode(pos, power, src)`, `raycast`, hooks `onReachOrbit`, `onEnter`, `onExit`,
  `onDestroyed`, `onFire`. E enters and leaves the nearest vehicle.
- Areas: `src/shared/areas.js` (`AREA_DEFS`, `AREA`, `buildAreas(seed)`, `areaLocal`), terrain shaping in
  `areaterrain.js`, voxel set pieces in `setpieces.js` (`stamp_<areaId>` per chunk). Areas are regions of one
  seeded continent around the Heartlands; the Moon is a separate world (`world: 'moon'`).
- Networking transport: `NET` (`75_net_transport.js` header): rooms over MQTT, relay, BroadcastChannel, WebRTC.
  `relay.mjs` at the repo root is the zero-dependency relay.
- Test handle: `window.__ashlar` (`A`), `A.Game` (`G`), and `window.BX`, `window.VEH`, `window.NET`.
  Expose your own system on `window` and on `window.__ashlar` in its `init`.
- Lines in ASHLAR files that call into BX or VEH are marked with a `// BX:` comment. Keep that convention for any
  hook line you add to a core file.

## File ownership (stay in your lane)

| Owner | Files |
| --- | --- |
| Lead | `41_bx_core.js` (small additions allowed if you list them), `85_game.js`, `99_main.js`, `build.mjs`, `CLAUDE.md`, `docs/` |
| Combat and battles | `62_weapons.js`, `63_soldiers.js`, `64_battle.js`, `65_shop.js` (more `62x_` to `65x_` fine), weapon hooks in `61_viewmodel.js` and `46_items.js` |
| World and areas | `src/shared/*` (areas, terrain, set pieces, blocks, textures, worldgen, lod), `22_sky.js`, `48_areas.js`, title and new-game screens in `70_ui.js` |
| Vehicles | `55_vehicles.js` to `59_vehicle_types.js` |
| Multiplayer, cheats, touch | `75_net_transport.js`, `76_net_sync.js`, `77_lobby.js`, `66_cheats.js`, `67_touch.js`, `relay.mjs` |

If you must change a file you do not own (one hook line in `85_game.js` or `60_player.js`), keep it tiny, mark it
`// BX:`, and list it in your final report.

## Testing in this container (no GPU, 2 CPU cores)

- Chrome uses llvmpipe software rendering: 1 to 2 fps. Never judge frame rate here. Screenshots of the 3D view come
  out vertically flipped (readback quirk, not a bug). Boot to playing takes about 90 seconds.
- Other agents share the machine. ALWAYS run browsers through the lock, one at a time, short runs:
  `flock /tmp/bfx-browser.lock node tools/play.mjs your-test.mjs --w 960 --h 540`
  `tools/smoke.mjs` and `tools/tests/*.mjs` are working examples. Env `Q` sets the query string.
- Test logic by stepping (`BX.simulate(seconds)`, or your own tick with a fixed dt) inside `run()` rather than
  waiting on real frames. After every run check `window.__lastError` and page errors.
- Your worktree has a `node_modules` symlink. `node build.mjs` then `node --check tools/.check.mjs` and
  `node --check tools/.checkshared.mjs` must pass before every commit.
- Reference code (read only): `/home/claude/blockfrontx/reference/` has `BlockFront/` (Blockfront 1),
  `blockfront2/`, `ashlar/` (the original generation with NOTES.md) and `giza/`.

## Performance budgets (High preset, real GPU, 1080p, 60 fps)

- Instance repeated things (soldiers, bullets, tracers, casings). Merge static geometry. Few draw calls.
- Soldiers: 32 on screen. Shared skinned geometry per soldier type, cheaper animation far away.
- Lights go through the `lights` hook and are capped by `Q.maxLights`; muzzle flashes are short-lived.
- No per-frame allocation in hot loops (reuse vectors). Budget pathfinding and remeshing per frame.
- Scale costly effects with `Q` (the active preset) on Low and Medium only, never cut them on High or Ultra.

## Content rules (from CLAUDE.md, non-negotiable)

Invented factions, insignia, vehicle and weapon names. No Nazi or real extremist symbols. Civilians, families and
children can never be harmed. No blood or gore: dust, sparks, cloth puffs; defeated soldiers break into voxel shards.
No movie, brand or trademark IP. No em dashes or double dashes anywhere (code comments, UI text, docs, commits).

## Git

- Work only in your worktree. Commit often with clear messages; end each with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (author is already Henry). Do not push; the lead merges.

## Your final report

Branch name, files added and changed (and every line changed outside your lane), what works, how you tested it
(stepped simulation, screenshot seen, or not tested), known gaps, and the public API other systems can call.
