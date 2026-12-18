# Performance audit and optimizations (2026-12-18)

Measured in headless Chromium (SwiftShader) with `QA/perf-stress.cjs` and the private runtime assets. SwiftShader makes
GPU time and FPS meaningless, so the numbers are game-update CPU time per tick (AI, combat, physics, effects, animation,
matrices) and draw calls per frame. Physical desktop and phone GPUs have not been measured.

## Method

`node QA/perf-stress.cjs --mission N [--stress 1] [--dist <old dist>]` seeds `Math.random`, starts the mission through the
restart path, plays 2,700 fixed 1/60 s ticks (45 s, Mission 1's first force fully engaged) and then times 900 ticks with
rendering replaced by `scene.updateMatrixWorld()`. `--stress 1` also spawns Mission 1's reinforcement force, so both forces
fight at once (26-28 robots, tanks, infantry, helicopters, the Siege Walker and Astra Ronin). Draw calls are the mean of
30 rendered frames spread across 270 ticks. Options: `PROFILE=1` (V8 self time), `CALLERS=fn` (inclusive time by caller),
`ALLOC=1` (allocation sampling, garbage included), `--warmRender N` (shader compiles during play), `--eval file` (probes).

## Results (median of 3 alternating runs per build)

| Scenario | Tick mean (ms) | Tick p95 | Tick p99 | Worst tick | Ticks > 8 ms | Enemy AI stage | Draw calls |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mission 1, first force | 1.95 → 1.74 | 2.7 → 2.2 | 3.7 → 2.8 | 5.5 → 5.5 | 0 → 0 | 0.31 → 0.25 | 399 → 338 |
| Mission 1, both forces | 3.88 → 3.16 | 4.9 → 4.0 | 6.3 → 4.9 | 11.6 → 7.4 | 4 → 0 | 1.75 → 1.07 | 732 → 504 |
| Mission 2 | 3.60 → 2.93 | 4.7 → 3.7 | 6.1 → 4.8 | 9.7 → 9.8 | 7 → 2 | 2.03 → 1.53 | 540 → 486 |
| Mission 3 | 1.11 → 1.08 | 1.4 → 1.5 | 2.0 → 1.9 | 7.3 → 3.7 | 0 → 0 | 0.43 → 0.41 | 284 → 287 |

Run-to-run noise on this machine is about ±15% on the means, which is why three runs per build were alternated. Minor GCs
in the stress window fell from 24 to 17 (Mission 2: 35 to 26). No page errors in any run.

A 2-minute soak of the stress scenario (8 × 900 ticks, GC forced between samples) held the post-GC heap at about 117 MB,
with constant GPU geometries (283), textures (52), shader programs (122), scene objects (about 5,100) and physics bodies.
Mission restarts reload the page, so no state carries across them.

## Bottlenecks found

1. **Draw calls from rigid enemy rigs.** The SpiderBot Bruiser is about 20 rigidly parented part primitives, so each
   Bruiser drew about 21 times per pass (colour and shadow). With both Mission 1 forces alive, Bruisers issued about 196 of
   727 draws and combat drones about 190 (about 26 colour and 22 shadow draws each, because their merged groups move on
   separate nodes).
2. **Enemy target selection.** `EvacRaider.selectTarget` ran a full city line-of-sight ray for every candidate target, for
   every raider, every tick, before sorting. This was 13% of all game-update CPU in the stress scenario.
3. **Line-of-sight rays found the nearest hit.** Yes/no checks used `traceImpact`, which collects every city section along
   the whole ray and tests them all to find the nearest one.
4. **SpiderBot leg IK re-walked parent chains.** Each joint solve called `getWorldPosition`/`getWorldQuaternion` four times,
   and each call recomputes every ancestor's matrix, although the chain had just been refreshed.

Checked and found already efficient or not worth changing: the physics broadphase (custom static grid, steps only while
something is dynamic), the section query grid, shader warm-up (3 to 4 programs compile mid-mission, 10 to 23 ms each in
software GL), the per-frame scene matrix pass (about 0.4 ms for about 3,200 objects in visible roots), DOM work per tick
(about 0.04 ms), and memory (no growth).

## Changes (no gameplay or visual change intended)

| Change | Files | Exactness check |
| --- | --- | --- |
| Rigid part batching: a rig's rigid parts draw as one SkinnedMesh, each part its own bone, one group per material. Sources stay as hidden bones for hit shapes, wrecks, attachments, latch raycasts and material effects. A hidden ancestor collapses that part's bone. | `rigid-batch.js` (new), `spider-robot-model.js`, `combat-drone-model.js`, `combat-drone.js` | `QA/rigid-batch-test.mjs`: batched vertices match their parts within 1.6e-7 m in animated poses, hidden engines collapse, engine debris draws, mirrored winding. `QA/spider-bruiser-test.mjs`: vertices follow the gait. In-game A/B render (same frame, batch on vs off): 1 to 5 of 921,600 pixels differ per close-up view. Damage flash still paints the batch (about 18,000 pixels change on hit). |
| Bruiser: about 21 draws per pass become 3 (Light, Dark, eye). Drone: about 26/22 become 15/11. | | |
| Lazy line of sight in target selection: candidates are cheap-filtered and stably sorted, then tested in order until the first visible one; the current target is tested once. | `evac-raider.js` | `QA/raider-target-los-test.mjs` runs the verbatim original side by side for 24,000 randomized ticks. Target, switch bookkeeping and burst cancels match every tick. |
| `segmentBlocked`: an early-exit yes/no city ray (same candidates, same box test). `SectionQueryGrid.query` takes an optional `stop` callback. It replaces the 10 boolean `traceImpact` call sites: line of sight, open-street and path checks. | `combat-collision.js`, `section-query-grid.js`, `destruction.js`, `battle.js` | `QA/segment-blocked-test.mjs`: agrees with `!!traceImpact` on 30,000 random segments (hidden, disabled, rotated and moved pieces, radii up to 6.5 m). `QA/section-query-grid-test.mjs` passes. |
| SpiderBot IK reads the freshly updated world matrices directly. | `spider-robot-model.js` | Old and new models animated side by side for 900 frames: 12,600 bone quaternion comparisons, maximum difference 0. |

All tags of the changed modules and their importers moved to `perf-1`.

## Test status

292 node tests: 254 pass. The 38 failures also fail on an untouched checkout of `origin/main`. One of them,
`wave-defense-test`, runs out of memory in this container on both builds. Browser suites `wreck-occlusion` and
`dreadnought` pass. `spider-bruiser`, `enemy-damage-flash`, `combat-testing`, `bruiser-model-headshot` and `evac-raider`
fail the same way on `origin/main`. They are stale hooks, not regressions.

## Remaining concerns and next steps

- **GPU cost is unmeasured.** City sections make up about 320,000 of about 556,000 triangles per frame (colour and shadow).
  The shadow pass and bloom are the likely desktop GPU costs. Measure on real hardware with a GPU timer query before
  changing them. The trade-off list in `mission-performance-validation.md` still applies.
- **Siege Walker:** 34 draws per pass. It could use the rigid batch, but its weapon modules flash and break off per part
  through `entity.meshes[part]`. The batch would need to swap per-part materials, so it was left alone.
- **Other rigs:** tanks (4 draws), Dreadnought turrets and hull (about 45 draws per ship), and Bruiser wreck pieces could
  use the same batch helper.
- **Garbage:** about 0.5 MB per tick under stress. The largest sources are hero target lists rebuilt on every
  `raiderHeroTargets()` call, SpiderBot and Siege Walker hit-shape objects, and hero–enemy contact resolution.
  Reusing those objects would cut minor GCs further. Each needs care, because callers keep references to the shapes.
- **Mission 2:** Dreadnought `stationHeight` (about 3.5%) scans every building box for each of about 12 probes per ship
  per tick. A building-box grid would cut that.
- **Fixed timestep:** physics already steps at a fixed 1/60 s. Gameplay uses a clamped variable dt, and the tests run at
  30, 60 and 120 Hz. Moving all gameplay to a fixed step with render interpolation is a large behaviour change and was
  not attempted.
