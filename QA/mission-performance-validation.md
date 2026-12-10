# Mission 1 and 2 performance pass (2026-12-10)

Measured with `QA/mission-perf-profile.cjs` in headless Chromium: 640x360 viewport, Volt idle and invincible, stand-in city
(the private city kit is not in this checkout, so the real city will have more buildings and sections). Headless Chromium
renders through SwiftShader, so FPS and GPU time are meaningless. The numbers below are JS time per frame and
deterministic render load. Physical phone FPS and thermals have not been measured.

## Changes with no gameplay or graphics change

| Change | File | Why it is exact |
| --- | --- | --- |
| Dreadnought hull-vs-building checks start with a bounding-box gap test | `dreadnought.js` | The box gap is a lower bound on the polygon gap. Results matched the full test in 200,000 random cases (0 mismatches). |
| Combat drone static parts with plain opaque materials merge into one vertex-coloured mesh per part group | `combat-drone-model.js` | Same colours, baked per vertex. Engine casings stay separate because they flash per engine. Pixel comparison: 2 of 4 views identical; the other 2 differ in 3 pixels each at coplanar seams. |
| Pyroclast/Titan/Dreadnought ground decals reuse one mesh and material per kind | `pyroclast-fx.js` | Same shader, geometry, uniforms and placement. Disposing each decal's material released the shader program, so the next explosion recompiled it mid-fight. |
| Effect point lights are hidden by the light pool as soon as they join the scene | `effect-light-pool.js` | The pool already proxied them within 1 s. In that window the extra visible light changed the light count, and every lit material in view recompiled. Mission 2 hit this about 18 s in. |
| Culled destructible shadow casters carry a constant instance colour | `spatial-chunk-batch.js` | The depth shader never reads colour. Without it, the zero-instance colour draw flipped every city material between two program variants twice a frame. |
| Closed Dreadnought VLS cells and hangar bay skip their draw | `dreadnought-model.js` | Their additive glow multiplies colour and alpha by `level`. At level 0 the draw adds exactly nothing. |

`QA/shader-churn-test.mjs` covers the decal pool, light claiming, the caster colour buffer and the hatch/bay visibility.

## Before and after (same run settings, 10 s warm-up, 15 s measured)

| | Mission 1 before | Mission 1 after | Mission 2 before | Mission 2 after |
| --- | --- | --- | --- | --- |
| JS frame median (ms) | 18.8 | 17.3 | 11.4 | 9.9 |
| JS frame mean (ms) | 19.5 | 18.8 | 16.8 | 10.8 |
| JS frame p95 (ms) | 29.7 | 29.2 | 21.5 | 17.5 |
| Render submission (ms) | 11.3 | 10.8 | 12.9 | 7.8 |
| Draw calls | 683 | 613 | 530 | 519 |
| Visible meshes | 2270 | 2062 | 2389 | 2414 |
| Shadow casters | 1389 | 1253 | 807 | 807 |
| Shader program lookups per frame | 81 | 13 | 82 | 13 |
| Programs compiled at end | 121 | 121 | 164 | 142 |

In Mission 2, after the Dreadnoughts engage, the Dreadnought update fell from 8.4 ms to 3.0 ms per frame (in an earlier
36 s run). The 15 s window above ends before the full fight, so it shows less of that. Mission 2's before-run includes
the light-count recompile storm. That is most of its mean and p95 gap.

## Remaining no-trade-off opportunities (not done)

- Precompile mission shaders at load (`renderer.compileAsync`). About 18 first-use compiles still land during Mission 2, and about 6 in Mission 1.
- Merge same-material Dreadnought turret and hull parts (about 103 visible meshes per ship, 4 ships).
- Draw Dreadnought smoke as one instanced mesh per ship instead of 220 sprites with their own materials (880 sprites in Mission 2).
- Share one fire/spark kit across the four Dreadnoughts. Each ship builds its own Titan/Pyroclast FX with a 900-spark pool.
- Apply the drone part merge to Bruisers and the allied army (in Mission 1 these issue about 135 colour and 125 shadow draws).
- Keep the 961 static city chunk bodies out of the physics step while wrecks are dynamic (2.7–3 ms per frame while debris moves).

## Trade-offs that would change gameplay or graphics

Ordered by likely gain on a phone GPU, largest first.

1. **Trim the shadow pass.** In Mission 1 it is about 300 of the roughly 680 draws. Stop small drone and Bruiser parts, allied infantry and debris from casting shadows, and cast unit shadows only within about 40 m. Cut the shadow distance from 120 to 80 on High. *Cost:* fewer and shorter contact shadows.
2. **Render bloom at half resolution, and turn it off on Low.** NeonBloom renders a full-resolution half-float target plus three blur levels. That is fill-rate the phone pays every frame. *Cost:* softer, slightly blockier glow.
3. **Bake or cut the three always-on sign point lights (intensity 210).** Every lit pixel loops over them, plus 2 effect proxies, the sun, fill and hemisphere lights. Bake their light into emissive or ground decals, or keep one. *Cost:* less coloured light spill on the streets.
4. **Lower the AI and animation rate of distant units.** Combat/AI takes 4–5.5 ms per frame across about 30 units, and there are 69 skinned meshes. Update units beyond about 60 m at 10–15 Hz, and animate their skeletons at half rate. *Cost:* distant units react and move a little less smoothly.
5. **Use fewer or shorter-lived debris bodies.** While wrecks are dynamic, cannon steps about 980 bodies (2.7–3 ms). Cut `maxActiveDebris` and debris lifetime, sleep pieces sooner, and use 4 solver iterations instead of 5 on High. *Cost:* rubble settles sooner and stacks less convincingly.
6. **Use smaller Dreadnought effect pools.** 220 smoke sprites and 900 sparks per ship, times 4 ships. Halve them. *Cost:* thinner smoke and sparks on badly damaged ships.
7. **Lower the pixel-ratio cap on phones from 1.15 to 1.0, and let the adaptive drop start sooner.** *Cost:* a slightly softer image.
8. **Use fewer simultaneous enemies or allies** (Mission 1: 4 drones, 5 Bruisers, 6 tanks, 3 helicopters, 9 infantry). *Cost:* a thinner battle.
9. **Shorten the view distance.** Switch to linear fog and cut camera far from 700 to about 350, so distant buildings are culled. *Cost:* a hazier horizon.
10. **Draw additive double-sided effects in one pass.** About 15–20 always-visible transparent effect meshes draw twice, once per face. *Cost:* tiny blending-order differences.

## Test switches (2026-12-10)

Each trade-off above has an owner test switch under **Options → Performance trade-off tests** (title screen and pause
menu). They are off by default and remembered in localStorage (`crossfire.perfTradeoffs`). The FPS readout lists the
ones that are on, e.g. `42 FPS · T1,4,8b`. All of them apply live except 8a, which is read when a mission loads.

| Switch | What it does |
| --- | --- |
| 1 · Trim shadows | Meshes under 0.5 m stop casting; unit meshes more than 40 m from the hero stop casting; shadow distance at most 80 m. |
| 2 · Lighter bloom | Every glow level is blurred at half resolution (1/8, 1/16, 1/32 instead of 1/4, 1/8, 1/16); no bloom on Low quality. |
| 3 · No sign lights | The three point lights that follow the nearest neon signs are hidden. |
| 4 · Distant unit LOD | Enemy drones, Bruisers and Skitters update every 2nd frame beyond 60 m and every 4th beyond 120 m. Skipped time is carried over (at most 0.25 s). |
| 5 · Less debris | At most 40 debris bodies and 60 falling sections; rubble freezes after 3 s instead of 9; at most 4 solver iterations. |
| 6 · Smaller Dreadnought FX | Each Dreadnought uses half its smoke pool and half its sparks. |
| 7 · Pixel-ratio cap 1.0 | Render resolution is capped at 1.0×; the adaptive drop starts after 1 second under 30 FPS (instead of 3 seconds under 25). |
| 8a · Fewer units | About half the Bruisers, drones, tanks, helicopters and soldiers (Mission 2: one Bruiser per hangar). |
| 8b · Shorter view distance | Camera far plane 350 m instead of 700 m; exponential fog thickened to 0.0062 to hide the edge. |

`QA/perf-tradeoffs-test.mjs` covers the switch logic. `node QA/mission-perf-profile.cjs --perf all` (or `--perf shadows,bloom`) profiles a mission with switches on.

## Free wins, second pass (Retag r208x)

Done (no gameplay or graphics change):
- **Dreadnought part merge.** Turret pitch blocks, gatling clusters and mounts that share one material are merged into one mesh, with each part's transform baked into the geometry. Glow parts, shader materials and anything with children stay separate. Result: 103 → 74 visible meshes per ship, about 116 fewer draw calls with all four ships on screen.
- **Shader precompile.** `renderer.compileAsync(scene,camera)` runs as soon as the mission finishes loading, so the first frames don't stall compiling shaders (non-blocking where the browser has parallel shader compile).

Looked at and skipped:
- **Static city bodies out of the physics step.** `CityBroadphase` already indexes static bodies in a spatial grid and only tests moving bodies against them, so there is nothing left to gain.
- **Instanced Dreadnought smoke.** Not exact. The 220 smoke sprites are depth-sorted one by one against the other transparent effects; an instanced mesh sorts as one object, which changes how the layers blend. Hidden sprites already cost nothing.
- **One shared FX kit for all four Dreadnoughts.** Not exact: one shared pool would fill up and recycle effects sooner during simultaneous explosions.
- **Merging Bruiser and allied-unit parts.** Bruisers are a skinned licensed mesh (can't merge). Tanks and helicopters have only 3–4 meshes each, with moving turrets and rotors, so there is almost nothing to merge.

Checks: mission2-test, mission1-flow-test, dreadnought-test, shader-churn-test, perf-tradeoffs-test and mission2-ally-half-test all pass; the load check has 0 errors.
