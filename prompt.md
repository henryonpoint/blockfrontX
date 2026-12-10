Task: FRONTLINES OF THE BLOCK WORLD. Expand a photoreal voxel sandbox into a multi-area adventure and combined-arms war game, in ONE HTML file

You are the sole engineer on this build: you write all the code, run it, test it, render it, play it and fix it. Nobody else will touch the code. This is a long build. Plan for many hours of focused work, keep a playable build at every milestone, and do not stop at a quick version.

## The pitch

Take ASHLAR, an existing ultra-realistic voxel sandbox that already renders a block world like a photograph, and grow it into something much bigger: a block sandbox crossed with Blockfront, a combined-arms battle game. The result is one world where you can chop a tree, build a fort, then defend it from tanks and dive bombers; ride a rocket from a forest meadow to a Moon base; storm a 1944 beach in a landing craft; fly a helicopter between rain-soaked skyscrapers at night; and play all of it with friends online.

Three pillars, equally important:

1. **Worldbuilding and adventure.** A series of distinct, hand-designed areas joined into one journey, with a story, quests, characters, secrets and travel by real vehicles. Building and crafting stay at the heart of it.
2. **Battles.** Blockfront-style control-point warfare with era-correct weapons, ground vehicles, aircraft, ships and spacecraft, AI soldiers, and destruction of the voxel world itself.
3. **Beautiful, photoreal graphics.** Everything ASHLAR does well stays, and every new area must look like a photograph of a real place built from blocks. This is a public showcase. The reaction we want is "this is a block game? in a browser? with multiplayer?"

Invent the game's name, factions, characters, creatures, vehicles' designations, weapons' names, UI and story. Everything must be original.

## Your folder and where it ships

Work ONLY inside {{FOLDER}} (create it if missing). It is a Git repository; commit after each milestone and push so progress is never lost. The game is published on GitHub Pages from the repository root, so the playable single file is also copied to `index.html` at the root on every release. Apart from tool installs and caches, touch nothing outside it. If you need a local HTTP or relay server, use a random high port (4xxxx).

## Starting point: read before you write

Clone these public repositories into {{FOLDER}}/reference/ (shallow clones; skip Git LFS) and study them before you plan:

1. **The base game: ASHLAR.** `https://github.com/henryonpoint/agent-demos`, folder `prompts/ultra-realistic-blockworld/generations/sonnet-5.6-next/`. Read `NOTES.md` end to end, then the source in `source/src/` (about 11,000 lines: `shared/` holds world generation, meshing, level of detail, texture synthesis and the worker; `main/` holds the renderer, sky, water, post-processing, creatures, player, UI, audio and the deterministic film), `source/build.mjs` (assembles `src/` into one HTML file) and `source/tools/` (capture and play-test scripts). Also read `prompts/ultra-realistic-blockworld/prompt.md`: everything that prompt demanded is still demanded here, as the floor, not the ceiling.
2. **The battle game: Blockfront 1.** `https://github.com/henryonpoint/BlockFront`. A browser control-point war game in plain three.js. Study its feature set and designs: weapons (`js/weapons.js`), ground vehicles (`js/gvehicles.js`, `js/vehicles.js`), aircraft and helicopters (`js/specials.js`, `js/planes2.js`, `js/heliboat.js`, `js/b17.js`, `js/cockpits*.js`), warships (`js/ships.js`), the Moon levels (`js/moon*.js`: crater base, rocket launch, orbit, shuttle, low gravity), WWII maps (`js/levels.js`, `js/trenches.js`, `js/bunker.js`, `js/wake.js`, `js/pacific.js`), tunnels, the shop, achievements, AI (`js/ai.js`), touch controls (`js/touch.js`) and online play (`js/peernet.js`, `js/relaynet.js`, `js/lobby.js`, `js/chat.js`). Its players love its vehicle and weapon roster and its silhouettes: keep that spirit and that breadth, rebuilt at photoreal fidelity, with your own original names.
3. **The rebuild in progress: Blockfront 2.** `https://github.com/henryonpoint/blockfront2`. Read `CLAUDE.md` for its standing rules (repeated below) and see how it runs two eras (ancient and 1942) on one map.
4. **The ancient desert look.** In agent-demos, `prompts/giza/` shows the quality bar for an ancient pyramid plateau.

Then:

- Copy ASHLAR's `source/` into {{FOLDER}}/src-tree/ as your starting code base and keep its build approach (sources assembled into one HTML file). Do not rewrite its renderer from scratch: extend it. Refactor where the new scope needs it (an area system, an entity and networking layer, a vehicle layer).
- Fix ASHLAR's own known weak spots listed in its NOTES.md: the near-black first film frame, stair-stepped distant cliffs, rare streaming hitches, flat birch bark, log ends poking out of canopies, and the fact that no person ever played it.
- Write a short `PLAN.md` before coding: architecture, milestones, budgets, risks. Keep `PROGRESS.md` updated as you go so the build can be resumed after any interruption.

## Hard rules

- **One file to play.** The game ships as `frontlines.html` (you may rename it after your game's name; keep one file). The only external runtime dependency allowed is three.js (core plus examples/jsm addons) from an exact pinned version on jsdelivr or unpkg via an import map. No downloaded models, image textures, HDRIs, sound files or fonts: every texture, material, model, sound, voice, sky and planet is generated in code. Web Workers from Blob URLs are fine. GPU-side texture generation at startup is encouraged. You may keep a source tree and a build script; the delivered game is the single file.
- **The voxel grid is sacred.** Every area is made of 1 m cubes. Every block is minable, placeable and destructible (with sensible exceptions like an indestructible bedrock floor and protected spawn zones). Chunks stream and remesh live. Cities, bunkers, pyramids, Moon domes and dams are all voxels. Realism comes from materials, lighting, detail geometry and post-processing layered on top of the grid, never from replacing terrain or buildings with static meshes. Characters, vehicles, weapons, props and particles are detailed models built in code and may be non-voxel.
- **Original only.** No copyrighted or trademarked names, logos, characters, vehicles' brand or model names, weapons' brand names, movie props or famous block-game assets. Historical silhouettes are fine as inspiration (a 1940s single-engine fighter, a heavy four-engine bomber, a jeep, a medium tank, a carrier); every name, marking and insignia is invented. No energy sword that copies a famous film weapon; design your own.
- **Content rules (carried over from Blockfront 2).** No Nazi symbols or real extremist insignia: the WWII sides are invented factions with invented insignia. Civilians, families and children are scenery only and can never be harmed: shots and blasts pass through or skip them, and they flee or shelter. No blood or gore: hits read as cloth puffs, dust, sparks and a flash; defeated fighters drop, then break apart into small voxel shards that settle and fade. The game must suit a teenage audience: intense and exciting, never gruesome.
- **Clean, readable UI.** Modern, original typography and layout. Do not use blocky, pixel, condensed or typewriter-style fonts anywhere in the UI. Use system UI sans-serif stacks (no font files) with generous size, weight and contrast.
- **Smooth.** The default High preset holds 60 fps at 1080p on a modern desktop GPU in a full battle (see Performance). Low is playable at 30 fps on a laptop with integrated graphics and on a recent phone.

## The world: a journey through areas

The premise is yours to invent, but here is the frame: a world fractured by rifts in time, where whole regions from other eras have bled into a living block world. Your home is a peaceful frontier; beyond it the rift scars hold battlefields from history, a modern city caught mid-storm, an ancient dynasty, and, at the end of the road, a base on the Moon. Your journey is to explore, rebuild, win back each area and close the rifts, or keep them open for war.

**Earth is one continuous, seeded, streaming world.** Areas are laid out across a continent with natural transitions between them (coastlines, mountain passes, rivers), so you can literally drive or fly from one to the next. Each area combines procedural terrain with code-generated, seed-stable set pieces (towns, fortresses, cities, ruins) so every client builds identical geometry. **The Moon is a separate world** reached by rocket. Each area has its own blocks, materials, foliage, weather, music mood, creatures or factions, set pieces, battle maps and story chapter.

Build at least these eight areas. Each must be a place worth visiting with no battle running at all.

1. **The Heartlands (home).** ASHLAR's world, kept and improved: forests, meadows, rivers, mountains, caves, villages, night creatures, survival and creative play. Your homestead and base live here. A rail station, a harbor, an airfield and a launch site are your gateways to the rest of the world. Players can claim land, build, and fortify it.
2. **Harbor City (modern metropolis).** An original coastal city: a downtown grid of voxel skyscrapers with glass curtain walls, lit interiors on enterable floors, rooftops with water towers and helipads, elevated highways, a subway line with stations, a container port with gantry cranes, a stadium, a park, a river with bridges. Living traffic and pedestrians by day (scenery, never harmable), neon, emissive windows and wet reflective streets by night, rain storms with lightning over the towers. Urban battles evacuate the streets.
3. **Iron Coast, 1944.** A WWII front: a long landing beach with obstacles and bunkers on the bluffs, trench lines, hedgerow farmland, a river crossing, a ruined old town with a church tower, an airstrip. Smoke, artillery, tracers at dusk, burning wrecks, craters in the voxels.
4. **The Atoll.** A tropical island chain: reefs and lagoons, jungle, a fortified airfield, coastal guns, an anchored fleet. Naval and air battles, beach assaults from ships, carrier operations.
5. **Frostspire.** A snow mountain range with a fortress on the peak, a huge dam holding a reservoir, cable cars, ice caves, blizzards. Snowmobiles, ski descents, avalanches triggered by explosions (falling snow blocks).
6. **The Sun Dynasty.** An ancient desert on a great river: a pyramid under construction with ramps, sledges and workers, temples, an obelisk quarry, reed marshes, a river port with sailing barges. Ancient-era battles: bows, spears, slings, shields, swords, chariots, siege ladders, fire pots. Golden-hour light and heat haze.
7. **The Deep.** A vast underground network beneath the continent: mines with minecart rails, tunnel quads, lava halls, crystal caverns, flooded galleries, bioluminescent fungi forests, an ancient buried city. Tunnel warfare and a subterranean route between areas.
8. **Selene Base, the Moon.** A crater field under a black sky with the Earth hanging over the horizon (with its own clouds, oceans, night-side city lights and terminator). Low gravity, no air, hard shadows, regolith and glassy impact melt, domes joined by tubes, a helium mine, landing pads, a launch rail on pylons, solar fields. Rovers, lunar landers, jetpacks, space suits, energy weapons. No sound in vacuum except what your suit carries: impacts through your boots, your breathing, radio chatter.

**Travel is part of the adventure.** Trains between stations, ships between harbors, flights between airfields, and the full rocket trip to the Moon: countdown, launch with exhaust plume and shock diamonds, staging, the sky fading to black, an orbit view of the planet, transfer, descent and a powered landing, all in engine. Fast travel between discovered outposts is allowed after you have made the trip once.

## Modes

- **Adventure.** The story campaign across all eight areas: at least 8 chapters, each with a main quest line, side quests, original characters with written dialogue (text, with synthesized vocal murmurs, no recorded voices), a boss or set-piece battle, collectibles and lore, and something to build (a bridge to repair, a fortress to raise, a rocket to assemble from crafted parts). A quest log, map, waypoints and a journal. Chapters can be played solo or co-op.
- **Sandbox.** ASHLAR's survival and creative modes, now across every area, with era blocks and items unlocked as you discover them.
- **Battle.** Blockfront-style combined arms on purpose-built maps inside each area (at least 10 maps total, at least one per area): Conquest (control points and tickets), Team Deathmatch, Capture the Flag, and Assault (attackers push through sectors). Teams of AI soldiers fill every empty slot.
- **Build and Battle.** The signature hybrid mode. A timed build phase where each team gathers, crafts and fortifies (walls, trenches, bunkers, gun emplacements, bridges, traps, ladders), then a battle phase where vehicles, explosives and soldiers tear into what was built. Destruction is real and persistent for the round.
- **Horde.** Co-op survival against waves of the night creatures (and rift creatures you invent), with building between waves.
- **Cheats.** Blockfront's players love cheats, so make them a feature, not a debug leftover. A cheat console (backquote key, and a cheat menu on touch) with typed codes and toggles: god mode, infinite ammo, no reload, fly, noclip, super speed, super jump, moon gravity anywhere, one-hit destruction, giant explosions, spawn any vehicle, spawn any weapon, spawn AI squads for either side, rain of bombs, time of day and weather control, slow motion, instant build, unlimited blocks, teleport to any area, reveal map, money boost, big-head mode, tiny mode. Cheats work solo and in private matches; public matches show which cheats the host has enabled. Achievements are paused while cheats are on.
- **Photo mode.** Free camera, time of day, weather, depth of field, exposure and grade controls. This is a showcase; make it easy to take a beautiful shot.

## Combat

- **Weapons by era.** Each with a modelled first-person viewmodel (hands, sleeves, metal, wood grain, wear), sights, recoil, reload animations, sound, muzzle flash and shell ejection, carried over in spirit from Blockfront 1's roster:
  - Ancient: bow (draw, arc and travel time), spear, sling, sword, shield block, fire pot.
  - WWII: semi-automatic rifle, bolt-action sniper rifle with scope, submachine gun, light machine gun, pistol, shotgun, grenades (frag and smoke), anti-tank rocket tube, mortar, knife, flamethrower.
  - Modern: assault rifle, carbine, marksman rifle, heavy sniper, shotgun, pistol, grenade launcher, rocket launcher, guided missile launcher, minigun, C4, mines, drone.
  - Moon and rift: energy rifle, energy pistol, plasma launcher, an original energy blade, grapple, jetpack.
  - Tools double as weapons: pickaxe, axe, shovel.
- **Ballistics.** Real projectiles with travel time and drop, penetration that depends on the material (glass, planks, leaves and sand let rounds through, stone and metal stop them), ricochets and impact effects per material. Explosions break voxels with a blast radius scaled by block hardness, throw lit debris, leave scorched craters and start fires that spread through flammable blocks.
- **Structural destruction.** Blocks with no support collapse: when a blast or a pickaxe cuts a structure free, find the loose cluster (budgeted flood fill), turn it into a falling rigid body that breaks into debris on impact, and remesh. Bridges, towers and church spires should fall in a satisfying way. Destruction must stay network-consistent.
- **Soldiers.** Classes (assault, medic, engineer, support, recon, pilot) with loadouts; health, armor, reviving, resupply, spotting. Engineers repair vehicles and build fortifications fast. A shop and progression system as in Blockfront: earn currency and XP in battle and adventure, buy and unlock weapons, vehicles, attachments, outfits and blueprints. Achievements.
- **AI.** Squad-based soldiers that take cover, flank, suppress, capture points, defend, use and crew vehicles, fly aircraft, follow the player's squad orders, and dig in or build in Build and Battle mode. Navigation must understand a world the players are editing (dynamic path graph or flow fields on the voxel grid). AI difficulty settings. Readable, telegraphed behavior, not aimbots.

## Vehicles

Every vehicle has a detailed model built in code (panel lines, rivets, glass, decals, worn paint, dirt and rust in physically based materials), working parts (turrets, suspension, tracks, rotors, propellers, control surfaces, landing gear, doors), interior or cockpit views with working gauges, multiple seats (driver, gunners, passengers), enter and exit, damage states (smoke, fire, disabled parts), destruction into wreckage that stays, and synthesized engine sound tied to rpm and load. Physics: raycast suspension for wheeled vehicles, a track model for tanks, buoyancy and wake for boats, a proper flight model for aircraft (lift, drag, thrust, stall, ground effect), rotor physics for helicopters, rocket staging and thrust for spacecraft. Vehicles collide with and can damage the voxel world (tanks push through thin walls, crashes break blocks).

At minimum, original designs inspired by Blockfront 1's roster:

- **Ground:** jeep, transport truck, half-track, armored car, medium tank, heavy tank, self-propelled artillery, modern infantry carrier, modern main battle tank, motorcycle with sidecar, snowmobile, minecart, tunnel quad, chariot (ancient), war camel or horse (an original animal design is fine).
- **Air:** biplane, single-engine WWII fighter, twin-boom fighter, early jet, heavy four-engine bomber with gunner turrets, dive bomber, transport helicopter, attack helicopter, modern jet fighter, VTOL jet, blimp or airship, hot air balloon.
- **Sea:** speedboat, patrol gunboat, landing craft with a drop ramp, destroyer, submarine (dive and surface), aircraft carrier with working deck operations (takeoff, arrested landing, elevator), river barge (ancient).
- **Space:** multi-stage rocket, orbital shuttle, lunar lander, lunar rover, jetpack.
- **Workshop vehicles.** A Minecraft-meets-Blockfront feature: players build their own vehicles from functional blocks (frame, engine, wheel, track, seat, rudder, wing, propeller, thruster, gun mount, armor plate). A finished build becomes a physics vehicle with handling derived from its parts (mass, center of mass, thrust, lift), can be driven, flown or sailed, and breaks apart block by block when damaged. Blueprints can be saved, shared by code, and spawned in Battle mode if the server allows.

## Multiplayer

- **Online play for up to 16 players** per session (32 if you can hold the frame rate), with AI filling empty slots. Lobby with room codes and a public room list, name tags, team and squad pick, text chat, ping display, host migration if the host leaves.
- **Networking with no third-party libraries.** Use native WebRTC data channels for gameplay. For signaling and as a relay fallback when direct connections fail (school networks, phone data, strict routers), use public MQTT brokers over secure WebSockets with a small hand-written MQTT client, connecting to several brokers at once, as Blockfront 1's `relaynet.js` does. Make ICE and broker lists configurable. Also ship a tiny zero-dependency Node relay (`relay.mjs`) for self-hosting or LAN, and support BroadcastChannel so several tabs on one machine can play each other for testing.
- **Architecture.** Host-authoritative simulation at a fixed tick (30 Hz or better). Client-side prediction and reconciliation for the local player and the vehicle they drive; interpolation for everyone else; lag compensation for hits; delta-compressed snapshots with a bandwidth budget; ordered, acknowledged voxel edit and destruction events with late-join catch-up (chunk diffs from the seed); anti-desync checks (periodic hashes of game state and edited chunks).
- **Co-op building and adventure** work online too: shared worlds, shared chests, shared quests.
- **Touch controls** for phones and tablets (move stick, look drag, fire, aim, jump, vehicle controls) and gamepad support, alongside keyboard and mouse.

## Graphics: keep everything, then go further

Everything ASHLAR's prompt demanded still applies to every area: procedural PBR texture arrays with parallax, bevels and stochastic tiling, leaf cards with translucency, instanced grass in a wind field, a physically based sky with LUTs, raymarched volumetric clouds, cascaded shadows with contact shadows, GTAO, voxel sky and block light with bounce, shadowed volumetric fog and god rays, Gerstner water with reflections, refraction and caustics, wet weather, eye adaptation, AgX or ACES tone mapping, bloom, TAA with sharpening, deterministic film rendering. New work for the new areas:

- **Materials for every era:** brick, concrete with stains and rebar, asphalt with tar seams and lane paint, steel I-beams, glass curtain wall with reflections of the sky and neighbors, sandbags, corrugated iron, barbed wire, sandstone with tool marks, plaster and painted temple walls, gold leaf, regolith with footprints, aluminum hull panels, solar cells, ice.
- **Light for every mood:** city night (thousands of emissive windows, neon signs with your own invented brands, sodium and LED street lights with a budgeted, culled light system, headlight cones in rain), WWII dusk with tracer light and muzzle flash lighting, burning wrecks with smoke columns lit from within, explosions as volumetric fireballs and shock waves that light the world for a moment, desert heat haze and dust storms, Moon light with no atmosphere (no fog, no scattering, pitch shadows, earthshine fill, the Sun as a harsh disc in a black sky with stars).
- **The planet from space:** a believable Earth in the orbit sequence and the Moon sky: atmosphere rim, clouds, specular oceans, city lights on the night side.
- **Effects:** smoke you can hide in, persistent scorch decals, tire and track marks in mud, sand and snow, wakes and spray behind boats, rotor wash flattening grass and kicking up dust, contrails at altitude, flak bursts, falling debris that is lit and shadowed, splashes, sparks, embers.
- **Characters:** original soldier and civilian designs in a stylized blocky form that fits the world but with photoreal materials (woven cloth with folds, leather, webbing, helmets with chipped paint, visors with reflections), procedural animation (locomotion, aiming, reloading, climbing, swimming, vehicle poses) and readable team identification at distance.
- **Scale:** generous view distance in every area: far city skylines, a coastline seen from a bomber at altitude, the full crater field from a lander. Use ASHLAR's level-of-detail rings and extend them to set pieces.

## Sound

Synthesized WebAudio throughout, with convolution reverb that matches the space (street canyon, cathedral, bunker, cave, open desert, the inside of a space suit). Weapons with distance-based crack and thump and echo off terrain; engines for every vehicle; propeller and rotor beat; jet roar with a Doppler shift; artillery whistle; ship horns; city ambience; desert wind; jungle insects; the Moon's silence with suit-borne sound. A dynamic, original procedural music system that shifts between calm exploration, tension and battle. Footsteps per material remain.

## Performance

- Default **High: 60 fps at 1080p** on a modern desktop GPU in a full Conquest battle with 32 soldiers and 12 active vehicles in view, explosions and destruction included. Measure it and report it.
- **Ultra** may go further for screenshots and the film. **Low** must run at 30 fps on integrated graphics and on a recent phone.
- Instanced, skinned characters with animation level of detail; vehicle level of detail; budgets for lights, particles, debris bodies and remeshes per frame; area streaming that preloads the destination before a transition; off-thread meshing and world generation; no frame over 33 ms while streaming at vehicle speed (measure flying a fast jet across new terrain and driving across a city, report percentiles).

## Cinematic and video

`frontlines.html?demo=1` runs a scripted cinematic on the Ultra preset and exposes `window.renderAt(t)` (t in seconds) that poses camera, sun, clouds, weather, water, wind, foliage, soldiers, vehicles, projectiles, explosions, destruction and particles for time t and renders exactly one frame, with no dependence on wall-clock time. Re-rendering a frame gives the identical image. Temporal effects converge deterministically (a fixed number of jittered sub-frames per output frame). Destruction in the film must also be deterministic (seeded, replayed from t).

The film is **60.0 s**, a trailer for the whole game, and it must show off both the world and the war:

1. Dawn over the Heartlands: mist in the valleys, a homestead, volumetric clouds catching first light.
2. A time-lapse of a fortress being built block by block, then its defenders taking position.
3. A convoy rolling out across a river bridge toward the coast.
4. Iron Coast: landing craft hitting the beach under smoke, a bunker blown apart into falling voxel debris, fighters screaming low overhead.
5. A dogfight above the clouds at golden hour with a bomber formation and flak.
6. Harbor City at night in the rain: a helicopter weaving between lit towers, reflections in wet streets, a tower section collapsing.
7. The Sun Dynasty at sunset: chariots racing along the river past the pyramid under construction.
8. The rocket launch: plume, staging, the sky going black, the Earth falling away.
9. Selene Base: a lander touching down, rovers and suited soldiers in a firefight among the domes, Earth hanging over the crater rim.
10. End on a quiet, beautiful frame worthy of a poster.

Slow, confident camera moves with easing, no clipping, no UI or text in frame.

Deliver `frontlines.mp4`: 1920x1080, 60 fps, exactly 60.0 s (3600 frames), H.264 High, yuv420p, CRF 18 or lower, `-movflags +faststart`, no audio. Capture frame by frame through `renderAt` with a locally installed playwright-core or puppeteer-core driving the machine's Chrome or Edge, piped into ffmpeg; never screen-record. WebGL must run on the real GPU (`WEBGL_debug_renderer_info` must not report SwiftShader; on Windows use `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`, or run headed). Render supersampled (2x) and downscale. Verify with ffprobe. If the master is over 100 MB, also produce a two-pass copy under 95 MB for GitHub, as ASHLAR did.

Also deliver `stills/`: 8 to 10 PNG frames from the film, one per area at least, plus 6 real gameplay screenshots with the HUD (a Conquest battle, flying a fighter, driving a tank through a town, a Build and Battle fortress under attack, Harbor City at night, the Moon on foot).

## Testing: play it like a player, break it like a tester

- **Play every mode yourself** through the browser with real keyboard and mouse events: an adventure chapter start to finish, a full Conquest battle, a Build and Battle round, a Horde night, a sandbox session in every area, every vehicle type driven, flown or sailed, the rocket trip to the Moon and back. Fix every bug you find. Say plainly in your notes what you tested by playing and what only by script.
- **Multiplayer for real.** Run at least four browser instances in one match over the relay path and over direct WebRTC, with simulated latency (150 ms) and packet loss (5 percent). Check that movement, shooting, vehicles, voxel edits and collapses stay in sync (compare state hashes), that late joiners get the edited world, and that host migration works. Report the numbers.
- **Balance.** Run seeded AI-versus-AI battles headless on every battle map and check that neither side wins every time and that vehicles live long enough to matter. Blockfront 2 found one side winning far too often on a map; watch for that.
- **Look at your renders** (open the PNGs with your image-reading tool) again and again and critique them like a lead graphics engineer at a AAA studio judging photorealism: does this look like a photograph? Hunt for anything that betrays "game": flat or plastic materials, obvious tiling, banding, shadow acne, peter-panning, light leaks, chunk seams, z-fighting, shimmering, flat lighting, blown or crushed highlights, oversaturation, fog that looks like a wall, cardboard foliage, toy-like vehicles, characters that slide instead of walk, explosions that look like sprites. Fix and re-render. Check every area, by day and by night.
- **Before calling it done**, extract and review frames from the finished MP4 (start, every 3 s, end, and both sides of every cut).

## Milestones (keep a playable build at each)

1. ASHLAR running from your source tree, its weak spots fixed, the area system in place with the Heartlands and one new area.
2. Soldiers, weapons, ballistics, destruction and collapse, AI, one Conquest map. Playable battle.
3. Ground vehicles, aircraft, boats. Multiplayer core with prediction, voxel sync and the lobby.
4. All eight areas with their set pieces, materials, weather and lighting; travel and the rocket trip.
5. Adventure chapters, Build and Battle, Horde, workshop vehicles, shop and progression, touch controls.
6. Performance pass, multiplayer hardening, balance, the film, stills, notes.

Do not cut scope or settle for a quick version. If something must be simplified for performance, keep it on Ultra and scale it down only in lower presets.

## Deliverables in {{FOLDER}}

- `frontlines.html`: the whole game, one file.
- `frontlines.mp4` (and a GitHub-sized copy if needed).
- `stills/`.
- `relay.mjs`: the optional zero-dependency relay.
- `src-tree/`: sources, build script, capture and test tools.
- `NOTES.md`: what you built, every area and mode, controls (keyboard and mouse, gamepad, touch), the multiplayer setup and how to host, key rendering and networking techniques, measured performance and network results, what was tested by playing versus by script, known weak spots, the exact render command, and how long it took.

## Final reply

Absolute paths to the game file and the MP4; the ffprobe stats (resolution, fps, frame count, duration, file size); the controls; how to start an online match with friends; the total build time; and a 3 to 5 line summary of what makes it look realistic and what makes it play like a real game.
