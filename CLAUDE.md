# BlockfrontX: working notes for Claude

BlockfrontX is Henry's remix of ASHLAR (the photoreal voxel sandbox from `henryonpoint/agent-demos`,
`prompts/ultra-realistic-blockworld/generations/sonnet-5.6-next`) with Blockfront (`henryonpoint/BlockFront`):
open worlds, many areas, vehicles, weapons, battles, cheats and multiplayer, with ASHLAR's lighting and textures.
The full brief is `prompt.md`. Read it.

## Standing rules

- Never use em dashes or double dashes in replies, docs, UI text or comments. Plain language.
- Keep ASHLAR's beauty and structure: its renderer, materials, sky, water, lighting and post stack are the core.
  Extend, do not rewrite. Never make the picture worse to add a feature; scale effects down only on Low and Medium.
- Highly playable and smooth: High preset targets 60 fps at 1080p on a desktop GPU.
- No Nazi symbols or real extremist insignia. Invented factions and insignia only.
- Civilians, families and children are scenery and can never be harmed.
- No blood or gore. Hits are dust, sparks, cloth puffs; defeated soldiers break into voxel shards that fade.
- No movie, brand or trademark IP. Vehicles and weapons get invented names (historical silhouettes are fine).
- Vehicles are geometric: flat faceted panels with crisp edges, not smooth curves, so they fit the block world. Use
  `geoSect`, `lineRows`, `fus`, `jBody`, `cBody`; `flatShade` in 56_vehicle_models.js gives each panel one normal.
- UI fonts: system sans-serif only. No blocky, pixel, condensed or typewriter fonts.
- Only runtime dependency: three.js 0.180.0 from jsdelivr via the import map. Everything else generated in code.
- Say plainly what was tested and how. Do not claim a look was checked unless the picture was seen.
- Commit as Henry `<henry@consultonpoint.com>` and end commit messages with the Co-Authored-By line for Claude.

## People and drawing cost

- People are animated film hero style: big head, large eyes, strong brows, chunky hair, broad shoulders, thick boots,
  clean faction colours. All of it is generated in `62d_people_body.js` (three detail levels, one batch per variant).
  Colour detail is painted per pixel in the shader from the resting position, so it costs no textures.
- Faces follow the reference pictures Henry gave (animated film heroes): eyes wide apart at mid head and mostly filled by a
  dark iris (never staring), low small nose, low small mouth, short tapered chin, thick brows, short strong neck. The
  mouth opens (`mouth`), the eyes glance about (`gaze`) and blink; all three travel in the light column of the bone texture.
- Men have square, rectangular military heads: wide jaw corners, low flat chin, hollow cheeks, heavy brow, stubble, short
  hair (Henry asked for more masculine). Women keep the softer face.
- Eyes, lids, lashes, brows, nose, lips and ears are real shapes at the near and middle detail levels; only the far head
  has a painted face. Painted on features looked like stickers and Henry called them weird.
- Motion must stay smooth: poses never snap. Use `pSpring`, `_fade` and the filtered weapon pose in `Puppet`, and check
  changes by measuring the largest jolt of any joint between frames, not only by looking.
- Hands (yours and the soldiers') come from `HandKit` in 62c_gunkit.js: lofted fingers with joints, nails and knuckles, and
  fingerless gloves in the modern era. `GK.holds` measures each gun where it is held (`section`) and fits the hands to it:
  palm under the stock, thumb along the near side, fingers up the far side. Soldiers use the same frames (`handRest`,
  `hold`), so their hands always sit on the gun. Judge hands zoomed in, never from small pictures. Step length grows with speed (`stride` in `Puppet`): about 120 steps a minute
  walking and 200 running, with planted feet that never slide.
- Every pass only draws what it can see: `cullRegions` and `cullLod` in 40_world.js run before the main view and
  before each shadow layer. Anything new that is drawn in the world needs the same treatment.
- Uploads to the GPU are spread over frames (one attribute of a region at a time). Do not merge them back.
- In the lighting shader never use plain `texture()` inside an `if`: at the edge the detail level is undefined and
  gives black dots. Use `textureLod`.

## Layout

- `src/shared/*.js`: worker side (noise, blocks, world generation, mesher, level of detail, texture synthesis).
  Concatenated in the order listed in `build.mjs`.
- `src/main/NN_name.js`: main thread, concatenated in file-name order into one ES module (shared scope).
- `src/page.html`, `src/style.css`: page shell.
- `node build.mjs` writes `frontlines.html` and `index.html` (identical; `index.html` is what GitHub Pages serves).
- `tools/play.mjs script.mjs`: drives the real game in headless Chrome. Scripts export
  `default async ({ page, url, ready, run, shot, check, logs })`. `run(js)` evaluates with `A = window.__ashlar`,
  `G = A.Game`. Env `Q` overrides the query string (default `test=1&preset=low`). Shots go to `shots/`.
- `tools/ashlar-tests/`: ASHLAR's original play-test scripts (examples of how to drive the game).

## Testing in the cloud container

There is no GPU. Chrome falls back to llvmpipe (software): about 1 to 2 fps on Low at 960x540, and screenshots of
the 3D view come out vertically flipped (UI is fine). That flip is a readback quirk of the software path, not a
game bug, unless proven otherwise. So: test logic and gameplay by stepping the simulation through `run()`, keep
screenshot checks few and small, and never judge frame rate here. Real performance is judged on a real GPU.
Only 2 CPU cores: do not run more than one browser at a time if you can avoid it.
